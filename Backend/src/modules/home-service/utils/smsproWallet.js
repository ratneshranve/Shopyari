/**
 * Home Service ↔ SMSPRO wallet bridge.
 *
 * A customer has ONE wallet — SMSPRO's central wallet (core/wallet). The Home Service
 * customer profile keeps a `wallet.balance` field only as a mirror, because the original
 * Doormeets business logic reads and adjusts it in many places. Every change to that mirror
 * is turned into a real credit/debit on the SMSPRO wallet (see the hooks in models/User.js),
 * and the mirror is then re-synced from SMSPRO, so SMSPRO always stays the source of truth.
 */
const SOURCE = 'HOME_SERVICE';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Lazy so this CommonJS module never forces SMSPRO's ES modules to load during model setup.
const wallet = () => require('../../../core/wallet/centralWallet.service.js');

/** Current SMSPRO wallet balance for a customer. */
const getBalance = async (userId) => {
  const result = await wallet().getWalletBalance(userId);
  return round2(result?.balance);
};

/**
 * Apply a +/- amount to the customer's SMSPRO wallet. Debits fail (throw) when the balance is
 * not enough — the SMSPRO wallet enforces that atomically, so a Home Service payment can never
 * overdraw it. Returns the new balance.
 */
const applyDelta = async (userId, delta, { reason, referenceId } = {}) => {
  const amount = round2(delta);
  if (!amount) return getBalance(userId);
  const payload = {
    userId,
    amount: Math.abs(amount),
    source: SOURCE,
    reason: reason || (amount > 0 ? 'Home Service refund / credit' : 'Home Service payment'),
    referenceId: referenceId || '',
    metadata: { module: SOURCE },
  };
  const result = amount > 0 ? await wallet().addWalletCredit(payload) : await wallet().deductWalletAmount(payload);
  return round2(result?.wallet?.balance);
};

module.exports = { SOURCE, round2, getBalance, applyDelta };
