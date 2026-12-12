import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { parse } from 'dotenv'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// Values exactly as written in the .env file, so an override saved from the admin panel can be undone.
export const fileEnv = (() => {
  try {
    return parse(fs.readFileSync(path.join(backendRoot, '.env')))
  } catch {
    return {}
  }
})()

const read = () => ({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || process.env.MONGODB_URI || '', // Shopyari's connection is used; kept for scripts
  // Hotel Partner tokens use their own keys (derived from Shopyari's), so they are never accepted by Shopyari routes
  jwtAccessSecret: `${process.env.JWT_ACCESS_SECRET || 'dev-access-secret'}::zomzo-hotel-partner`,
  jwtRefreshSecret: `${process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret'}::zomzo-hotel-partner`,
  // Keeps the public "approximate" villa location stable but unguessable; set it in production
  locationSecret: process.env.LOCATION_SECRET || process.env.JWT_ACCESS_SECRET || 'dev-location-secret',
  corsOrigin: process.env.FRONTEND_URL || 'http://localhost:5173',
  // demo = fixed code, real = random code sent by SMS. Follows Shopyari's USE_DEFAULT_OTP unless OTP_MODE is set.
  otpMode: (process.env.OTP_MODE || (process.env.USE_DEFAULT_OTP === 'true' ? 'demo' : 'real')) === 'real' ? 'real' : 'demo',
  // Calendar sync: the public address of this API (used to build the iCal export link), the on/off switch and the sync interval
  publicApiUrl: process.env.PUBLIC_API_URL || `http://localhost:${Number(process.env.PORT) || 5000}`,
  calendarSyncEnabled: process.env.CALENDAR_SYNC_ENABLED !== 'false',
  calendarSyncIntervalMs: Math.max(60_000, Number(process.env.CALENDAR_SYNC_INTERVAL_MS) || 5 * 60 * 1000),
})

export const env = read()

// Re-reads process.env into `env`. Called after values are changed from the admin panel.
export const refreshEnv = () => Object.assign(env, read())
