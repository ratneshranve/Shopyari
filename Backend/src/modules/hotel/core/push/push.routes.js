import { Router } from 'express5'
import { badRequest } from '../../utils/httpError.js'
import { pushConfigured } from './fcm.js'
import { registerToken, removeToken } from './push.service.js'

// Routes a signed-in guest (USER), host (OWNER) or admin uses to turn push on or off for the device they are on.
// The person always comes from the login token, never from the request. There is no "test notification": people only get real news.
const cleanToken = (value) => {
  const token = String(value || '').trim()
  if (token.length < 20 || token.length > 4096 || /\s/.test(token)) throw badRequest('This device token is not valid')
  return token
}

export function pushRouter(ownerType) {
  const router = Router()
  const who = (req) => ({ ownerType, ownerId: req.auth.id })

  // Body: { token, platform } — platform 'mobile' (the app) saves into fcmTokenMobile, anything else ('web') into fcmTokens
  router.post('/token', async (req, res) => {
    await registerToken({ ...who(req), token: cleanToken(req.body?.token), platform: req.body?.platform, sid: req.auth.sid, userAgent: req.headers['user-agent'] })
    res.json({ success: true, data: { configured: pushConfigured() } })
  })

  router.delete('/token', async (req, res) => {
    await removeToken({ ...who(req), token: cleanToken(req.body?.token) })
    res.json({ success: true })
  })

  return router
}
