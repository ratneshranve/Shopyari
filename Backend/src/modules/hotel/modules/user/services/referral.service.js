import crypto from 'crypto'
import mongoose from 'mongoose'
import User from '../models/User.model.js'
import UserWalletTransaction from '../../../models/UserWalletTransaction.model.js'
import Settings from '../../../models/Settings.model.js'
import { creditReferral } from './userWallet.service.js'
import { notifyUser } from '../../../core/notifications/notify.service.js'

// Refer & earn. Every guest gets a short code; a friend who signs up through the share link (or types the code) is linked
// to them. As soon as the friend verifies their phone number (sign-up complete), both get wallet money, once. The OTP check
// means each reward needs a real, new phone number.

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O or 1/I, so a code read out loud is not mistyped
const CODE = /^[A-Z0-9]{4,16}$/

const randomCode = () => 'OVI' + Array.from(crypto.randomBytes(5), (b) => ALPHABET[b % ALPHABET.length]).join('')
export const cleanCode = (code) => String(code || '').trim().toUpperCase().replace(/\s/g, '')
const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'A friend'

/** The guest's code, made the first time it is needed. */
export async function ensureReferralCode(userId) {
  const user = await User.findById(userId).select('referralCode').lean()
  if (!user) return ''
  if (user.referralCode) return user.referralCode
  for (let i = 0; i < 5; i++) {
    const code = randomCode()
    try {
      const saved = await User.findOneAndUpdate({ _id: userId, referralCode: { $exists: false } }, { referralCode: code }, { returnDocument: 'after' }).select('referralCode').lean()
      if (saved) return saved.referralCode
      return (await User.findById(userId).select('referralCode').lean())?.referralCode || '' // made by a request running at the same time
    } catch (err) {
      if (err.code !== 11000) throw err // same code taken by someone else: try another
    }
  }
  throw new Error('Could not make a referral code')
}

/** The guest who owns this code, if it is real and their account is active. */
export async function findReferrer(code) {
  const clean = cleanCode(code)
  if (!CODE.test(clean)) return null
  return User.findOne({ referralCode: clean, status: 'Active' }).select('name referralCode').lean()
}

/**
 * Links a new sign-up to the guest who invited them. Only for an account that is not verified yet (a real new sign-up),
 * never to itself, and never changed once set. A wrong code is ignored so it never blocks the sign-up.
 */
export async function attachReferrer(user, code) {
  if (user.phoneVerified || user.referredBy) return false
  const settings = await Settings.get()
  if (settings.referralEnabled === false) return false
  const referrer = await findReferrer(code)
  if (!referrer || (user._id && String(referrer._id) === String(user._id))) return false
  user.referredBy = referrer._id
  return true
}

/** Pays the reward when the invited guest completes sign-up (phone verified). Safe to call many times: it pays once. */
export async function rewardReferral(userId) {
  const settings = await Settings.get()
  if (settings.referralEnabled === false) return false
  const claimed = await User.findOneAndUpdate(
    { _id: userId, referredBy: { $exists: true, $ne: null }, referralRewardedAt: { $exists: false } },
    { referralRewardedAt: new Date() },
    { returnDocument: 'after' }
  ).select('name referredBy').lean()
  if (!claimed) return false

  const referrerPaise = Math.round((settings.referrerReward || 0) * 100)
  const refereePaise = Math.round((settings.refereeReward || 0) * 100)
  const friend = firstName(claimed.name)
  const referrer = await User.findById(claimed.referredBy).select('name status').lean()

  if (referrer && referrer.status === 'Active' && referrerPaise > 0) {
    const fresh = await creditReferral({ userId: referrer._id, amountPaise: referrerPaise, key: `referral:referrer:${userId}`, description: `Referral reward: ${friend} joined Zomzo Hotel with your invite` })
    if (fresh) notifyUser(referrer._id, { title: 'You earned a referral reward', message: `${friend} joined Zomzo Hotel with your invite. ${rupees(referrerPaise)} is added to your wallet.`, link: '/refer', event: 'referral_reward' })
  }
  if (refereePaise > 0) {
    const fresh = await creditReferral({ userId, amountPaise: refereePaise, key: `referral:referee:${userId}`, description: `Welcome reward for joining with ${firstName(referrer?.name)}'s invite` })
    if (fresh) notifyUser(userId, { title: 'Welcome reward added', message: `${rupees(refereePaise)} is added to your wallet for joining with an invite. Use it on your first booking.`, link: '/wallet', event: 'referral_reward' })
  }
  return true
}

// Shows "Rahul S." instead of the full name of the friend
const shortName = (name) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'Guest'
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0]
}

/** Everything the Refer & earn page shows. */
export async function referralSummary(userId) {
  const [code, settings, friends] = await Promise.all([
    ensureReferralCode(userId),
    Settings.get(),
    User.find({ referredBy: userId, phoneVerified: true }).select('name createdAt referralRewardedAt').sort({ createdAt: -1 }).limit(100).lean(),
  ])
  const earned = await UserWalletTransaction.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(String(userId)), type: 'referral_credit', key: /^referral:referrer:/ } },
    { $group: { _id: null, total: { $sum: '$amountPaise' } } },
  ])
  return {
    enabled: settings.referralEnabled !== false,
    code,
    referrerRewardPaise: Math.round((settings.referrerReward || 0) * 100),
    refereeRewardPaise: Math.round((settings.refereeReward || 0) * 100),
    earnedPaise: earned[0]?.total || 0,
    joined: friends.length,
    completed: friends.filter((f) => f.referralRewardedAt).length,
    friends: friends.map((f) => ({ name: shortName(f.name), joinedAt: f.createdAt, status: f.referralRewardedAt ? 'Rewarded' : 'Joined' })),
  }
}
