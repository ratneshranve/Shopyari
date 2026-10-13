/**
 * Flat service-provider payout.
 *
 * One admin-set percentage (Settings.providerPayoutPercent, Admin → Financial) decides how every
 * booking's money is shared: the provider gets that % of what the customer pays, the platform
 * keeps the rest. No per-service payout, no provider SGST/CGST, no level commission, no
 * acceptance fee — so a service only needs a price.
 *
 * Every settlement path (commissionService, bills, cash collection, promos) already reads the
 * provider's cut from PricingConfig.vendorPayoutBase, so that field is derived from the price and
 * this percentage whenever a price row is saved, and re-derived for all rows when the percentage
 * changes (recomputeAllPricing).
 */
const DEFAULT_PAYOUT_PERCENT = 80;

const r2 = (n) => parseFloat((Number(n) || 0).toFixed(2));

const clampPercent = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_PAYOUT_PERCENT;
  return Math.min(100, Math.max(0, n));
};

const getProviderPayoutPercent = async () => {
  const Settings = require('../models/Settings');
  const settings = await Settings.findOne({ type: 'global' }).select('providerPayoutPercent').lean();
  return settings && settings.providerPayoutPercent !== undefined && settings.providerPayoutPercent !== null
    ? clampPercent(settings.providerPayoutPercent)
    : DEFAULT_PAYOUT_PERCENT;
};

/** The provider's share of `price` at `percent`. */
const providerShareOf = (price, percent) => r2((Number(price) || 0) * clampPercent(percent) / 100);

/** Re-derive every money field on a PricingConfig document from its price + the payout %. */
const applyFlatPayout = (pricing, percent) => {
  pricing.vendorPayoutBase = providerShareOf(pricing.customerPrice, percent);
  pricing.vendorPayoutExtra = pricing.pricePerMinute ? providerShareOf(pricing.pricePerMinute, percent) : 0;
  pricing.platformCommission = 0;
  pricing.commissionPercentage = r2(100 - clampPercent(percent));
  pricing.l1Commission = 0;
  pricing.l2Commission = 0;
  pricing.l3Commission = 0;
  pricing.vendorSgstPercentage = 0;
  pricing.vendorCgstPercentage = 0;
  pricing.vendorTdsPercentage = 0;
  pricing.vendorAcceptanceFee = 0;
  pricing.codAdvanceAmount = 0;
};

/** Re-save every price row so payouts follow a changed percentage (save() keeps the legacy table in sync). */
const recomputeAllPricing = async () => {
  const PricingConfig = require('../models/PricingConfig');
  const percent = await getProviderPayoutPercent();
  const rows = await PricingConfig.find({});
  for (const row of rows) {
    applyFlatPayout(row, percent);
    await row.save();
  }
  return rows.length;
};

module.exports = {
  DEFAULT_PAYOUT_PERCENT,
  clampPercent,
  getProviderPayoutPercent,
  providerShareOf,
  applyFlatPayout,
  recomputeAllPricing
};
