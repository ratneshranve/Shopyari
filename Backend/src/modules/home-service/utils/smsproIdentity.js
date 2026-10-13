const crypto = require('crypto');

/**
 * Bridges SMSPRO's single identity system into Home Service.
 *
 * SMSPRO owns customers (common_users / FoodUser) and admins (common_admins / FoodAdmin).
 * Home Service keeps its own profile documents (HomeServiceCustomer / HomeServiceAdmin) for
 * home-service-only data (saved booking addresses, stats, permissions…), and each one uses the
 * SAME _id as its SMSPRO account. So the `userId` inside an SMSPRO token resolves directly here,
 * and the profile is created automatically the first time someone opens Home Service — the
 * customer never signs up or logs in twice.
 */

// SMSPRO core models are ES modules; Node 22+ can require() them synchronously.
const { FoodUser } = require('../../../core/users/user.model.js');
const { FoodAdmin } = require('../../../core/admin/admin.model.js');
const { FoodUserWallet } = require('../../food/user/models/userWallet.model.js');
const Customer = require('../models/User');
const Admin = require('../models/Admin');

const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

/** Keep the profile's wallet mirror equal to the customer's real SMSPRO wallet balance. */
const syncWalletMirror = async (customer) => {
  if (!customer) return customer;
  const walletDoc = await FoodUserWallet.findOne({ userId: customer._id }).select('balance').lean();
  const truth = Math.round((Number(walletDoc?.balance) || 0) * 100) / 100;
  if (Number(customer.wallet?.balance || 0) !== truth) {
    // Raw collection write: this is a read-sync, not a wallet change, so it must not trigger
    // the credit/debit hooks on the model.
    await Customer.collection.updateOne({ _id: customer._id }, { $set: { 'wallet.balance': truth } });
  }
  return { ...customer, wallet: { ...(customer.wallet || {}), balance: truth } };
};

/** HomeServiceCustomer for an SMSPRO customer id, created on first use. Returns a lean doc or null. */
const ensureCustomer = async (userId) => {
  const existing = await Customer.findById(userId).select('-password').lean();
  if (existing) return syncWalletMirror(existing);

  const account = await FoodUser.findById(userId).select('name phone email profileImage isActive').lean();
  if (!account || account.isActive === false) return null;

  const phone = last10(account.phone);
  if (!phone) return null;

  try {
    await Customer.create({
      _id: account._id,
      name: account.name || 'Customer',
      phone,
      email: account.email || undefined,
      profilePhoto: account.profileImage || undefined,
      isPhoneVerified: true,
    });
  } catch (error) {
    // Another request created it in the meantime (duplicate _id) — just read it back.
    if (error?.code !== 11000) throw error;
    // A stale profile with the same phone but a different id (should not happen) — re-key it.
    const stale = await Customer.findOne({ phone }).lean();
    if (stale && String(stale._id) !== String(account._id)) {
      await Customer.deleteOne({ _id: stale._id });
      await Customer.create({ _id: account._id, name: account.name || 'Customer', phone, email: account.email || undefined, isPhoneVerified: true });
    }
  }
  return syncWalletMirror(await Customer.findById(userId).select('-password').lean());
};

/** HomeServiceAdmin (full access) for an SMSPRO admin/employee id, created on first use. */
const ensureAdmin = async (adminId) => {
  const existing = await Admin.findById(adminId).select('-password').lean();
  if (existing) return existing;

  const account = await FoodAdmin.findById(adminId).select('name email isActive').lean();
  if (!account || account.isActive === false) return null;

  try {
    await Admin.create({
      _id: account._id,
      name: account.name || 'Admin',
      email: (account.email || `${account._id}@admin.smspro.local`).toLowerCase(),
      // Never used to log in — SMSPRO handles admin login. Random so it can't be guessed.
      password: crypto.randomBytes(24).toString('hex'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }
  return Admin.findById(adminId).select('-password').lean();
};

module.exports = { ensureCustomer, ensureAdmin, last10 };
