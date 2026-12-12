import Settings from '../../../models/Settings.model.js'
import { findReferrer, referralSummary } from '../services/referral.service.js'

// GET /user/referral   the signed-in guest's code, rewards and the friends who joined with it
export async function summary(req, res) {
  res.json({ success: true, data: await referralSummary(req.auth.id) })
}

// GET /user/referral/check/:code   (public) the sign-up page shows who invited the visitor
export async function checkCode(req, res) {
  const settings = await Settings.get()
  const referrer = settings.referralEnabled === false ? null : await findReferrer(req.params.code)
  res.json({
    success: true,
    data: referrer
      ? { valid: true, code: referrer.referralCode, referrerName: String(referrer.name || '').trim().split(/\s+/)[0] || 'A friend', refereeRewardPaise: Math.round((settings.refereeReward || 0) * 100) }
      : { valid: false },
  })
}
