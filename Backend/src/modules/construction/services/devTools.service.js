import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { PlatformAuditLog } from '../../../core/audit/auditLog.model.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { cancelHold, reconcileHold } from '../../../core/wallet/hold.service.js';
import { WalletHold } from '../../../core/wallet/models/walletHold.model.js';
import { FoodUserWallet } from '../../food/user/models/userWallet.model.js';
import { FoodNotification } from '../../../core/notifications/models/notification.model.js';
import { logger } from '../../../utils/logger.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { StageSubmission } from '../models/stageSubmission.model.js';
import { ProjectDispute } from '../models/projectDispute.model.js';
import { ProjectDocument } from '../models/projectDocument.model.js';
import { ProjectMessage } from '../models/projectMessage.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { MaterialRequest } from '../models/materialRequest.model.js';
import { CashPaymentRequest } from '../models/cashPaymentRequest.model.js';
import { ConstructionPaymentLedger } from '../models/paymentLedger.model.js';

export const CLEAR_CONFIRMATION = 'CLEAR ALL DATA';

/**
 * What "clear all data" wipes: the day-to-day records people create by using the app, plus
 * this module's own activity record.
 *
 * What it never touches: settings, the catalogue (packages, budget services, materials,
 * categories, services, banners), contractor accounts (profiles, documents, portfolio,
 * scores), and the platform wallet/transaction history that other modules share.
 *
 * The activity record (`platform_audit_logs`) is shared with every other module, so only rows
 * with `module: 'construction'` are removed — food, bike-rent etc. keep theirs. That collection
 * is deliberately append-only (see its model) precisely so nothing in the app can quietly erase
 * what happened to someone's money; bypassing it here, for construction rows only, is a
 * conscious exception for wiping test data, not a loophole left open by accident.
 */
const GROUPS = [
  { key: 'requests', label: 'Requests, site visits & quotations', model: PackageRequest },
  { key: 'materials', label: 'Material orders', model: MaterialRequest },
  { key: 'projects', label: 'Projects', model: ConstructionProject },
  { key: 'stages', label: 'Stages & submitted work', models: [ProjectStage, StageSubmission] },
  { key: 'cash', label: 'Cash payment requests', model: CashPaymentRequest },
  { key: 'paymentLedger', label: 'Payment ledger entries (online & cash)', model: ConstructionPaymentLedger },
  { key: 'disputes', label: 'Disputes', model: ProjectDispute },
  { key: 'documents', label: 'Project documents', model: ProjectDocument },
  { key: 'messages', label: 'Project messages', model: ProjectMessage },
];

/** Notification types that only make sense next to the records above. */
const NOTIFICATION_SOURCES = [
  'NEW_LEAD', 'SITE_VISIT_REMINDER', 'QUOTATION_RECEIVED', 'STAGE_SUBMITTED', 'STAGE_APPROVED',
  'PAYMENT_RELEASED', 'STAGE_DELAYED', 'PROJECT_STATUS', 'MATERIAL_DELIVERY',
];

const models = (g) => g.models || [g.model];

const assertAllowed = () => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_DATA_CLEAR !== 'true') {
    throw new ValidationError(
      'Clearing data is switched off on a production server. Set ALLOW_DEV_DATA_CLEAR=true on the server to allow it.',
    );
  }
};

const activeHoldFilter = { module: 'construction', status: 'active' };

/**
 * Close one hold and give the customer their locked money back.
 *
 * The normal path (`cancelHold`) refuses when the customer's wallet lock no longer matches the
 * hold — which is what test data ends up with after wallets are edited by hand or a run is
 * interrupted. For a dev clear that is not a reason to stop: repair the hold from its ledger,
 * try again, and if the wallet still disagrees, unlock whatever the wallet actually has locked
 * (never more) and close the hold.
 */
const releaseHoldForClear = async (hold, performer) => {
  const args = {
    holdId: hold._id,
    reference: `dev_clear_${hold._id}`,
    reason: 'Construction data cleared by an admin',
    performedBy: performer,
  };
  try {
    await cancelHold(args);
    return 'released';
  } catch (first) {
    logger.warn(`[construction] clear-data: hold ${hold._id} needs repair (${first.message})`);
  }

  await reconcileHold(hold._id, { repair: true }).catch(() => {});
  try {
    await cancelHold(args);
    return 'repaired';
  } catch (second) {
    logger.warn(`[construction] clear-data: forcing hold ${hold._id} closed (${second.message})`);
  }

  const fresh = await WalletHold.findById(hold._id).lean();
  const outstanding = Math.max(
    0,
    (Number(fresh?.amountHeld) || 0) - (Number(fresh?.amountReleased) || 0) - (Number(fresh?.amountRefunded) || 0),
  );
  const wallet = await FoodUserWallet.findOne({ userId: fresh.userId }).select('lockedAmount').lean();
  const unlock = Math.min(outstanding, Math.max(0, Number(wallet?.lockedAmount) || 0));
  if (unlock > 0) {
    await FoodUserWallet.updateOne({ userId: fresh.userId }, { $inc: { lockedAmount: -unlock } });
  }
  await WalletHold.updateOne(
    { _id: hold._id },
    {
      $set: {
        status: 'cancelled',
        closedAt: new Date(),
        meta: { ...(fresh.meta || {}), forceClosedByDevClear: true, unlocked: unlock, outstandingAtClose: outstanding },
      },
    },
  );
  return 'forced';
};

/** How much there is to clear — shown to the admin before they confirm. */
export const getDevDataSummary = async () => {
  const groups = await Promise.all(GROUPS.map(async (g) => {
    const counts = await Promise.all(models(g).map((m) => m.estimatedDocumentCount()));
    return { key: g.key, label: g.label, count: counts.reduce((a, b) => a + b, 0) };
  }));
  const [holds, notifications, activityRecords] = await Promise.all([
    WalletHold.countDocuments(activeHoldFilter),
    FoodNotification.countDocuments({ source: { $in: NOTIFICATION_SOURCES } }),
    PlatformAuditLog.countDocuments({ module: 'construction' }),
  ]);
  return {
    groups,
    activeHolds: holds,
    notifications,
    activityRecords,
    allowed: !(process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_DATA_CLEAR !== 'true'),
    confirmation: CLEAR_CONFIRMATION,
  };
};

/**
 * Wipe the construction module's operational data.
 *
 * Customer money still locked against projects is unlocked first (returned to their wallet)
 * so deleting a project never strands anyone's balance. Wallet transaction history is left as
 * it is — it is a financial record shared with the other modules.
 */
export const clearOperationalData = async ({ confirm, reqUser = null } = {}) => {
  assertAllowed();
  if (String(confirm || '').trim() !== CLEAR_CONFIRMATION) {
    throw new ValidationError(`Type "${CLEAR_CONFIRMATION}" to confirm`);
  }
  const performer = extractPerformer(reqUser);

  // 1. Give back any money still locked against a construction project.
  const holds = await WalletHold.find(activeHoldFilter).select('_id').lean();
  let holdsReleased = 0;
  let holdsForced = 0;
  for (const h of holds) {
    const how = await releaseHoldForClear(h, performer);
    holdsReleased += 1;
    if (how === 'forced') holdsForced += 1;
  }

  // 2. Delete the records.
  const deleted = {};
  for (const g of GROUPS) {
    let n = 0;
    for (const m of models(g)) {
      // `.collection.deleteMany` goes straight to MongoDB, bypassing Mongoose middleware —
      // deliberately, for ProjectMessage: its `deleteMany` hook refuses to delete messages in
      // normal use (BRD C20 — a permanent record), which is exactly right for the app but
      // exactly wrong for wiping test data.
      const res = await m.collection.deleteMany({});
      n += res.deletedCount || 0;
    }
    deleted[g.key] = n;
  }
  const notif = await FoodNotification.deleteMany({ source: { $in: NOTIFICATION_SOURCES } });
  deleted.notifications = notif.deletedCount || 0;

  // Construction's own activity record, including every entry this clear itself is made of up
  // to this point. `.collection.deleteMany` is required — the model refuses this call directly,
  // on purpose, everywhere else. One fresh row is written right after, so there is still a
  // record that a wipe happened, even though the history before it is gone.
  const activityRes = await PlatformAuditLog.collection.deleteMany({ module: 'construction' });
  deleted.activityRecords = activityRes.deletedCount || 0;

  await recordAudit({
    module: 'construction',
    entityType: 'dev_tools',
    entityId: null,
    action: 'dev.clear_all_data',
    after: { deleted, holdsReleased, holdsForced },
    performedBy: performer,
  });
  logger.warn(`[construction] operational data cleared: ${JSON.stringify({ deleted, holdsReleased, holdsForced })}`);

  return { deleted, holdsReleased, holdsForced };
};
