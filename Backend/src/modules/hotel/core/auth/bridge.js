import mongoose from 'mongoose'
import crypto from 'node:crypto'
import { verifyAccessToken as verifyHotelToken } from './token.util.js'
import { verifyAccessToken as verifyShopyariToken } from '../../../../core/auth/token.util.js'
import { FoodUser } from '../../../../core/users/user.model.js'
import { FoodAdmin } from '../../../../core/admin/admin.model.js'
import { ROLES } from '../roles/roles.js'

/** Hotel-side profiles created on first use for Shopyari accounts, cached briefly so every request does not hit the database. */
const ensured = new Map() // `${kind}:${id}` -> expiry ms
const FRESH_MS = 5 * 60 * 1000
const seen = (key) => (ensured.get(key) || 0) > Date.now()
const remember = (key, ms = FRESH_MS) => ensured.set(key, Date.now() + ms)

async function ensureGuest(userId) {
  const key = `user:${userId}`
  if (seen(key)) return
  const { default: HotelUser } = await import('../../modules/user/models/User.model.js')
  const exists = await HotelUser.exists({ _id: userId })
  if (!exists) {
    const u = await FoodUser.findById(userId).select('name phone email isActive').lean()
    if (!u || u.isActive === false) throw Object.assign(new Error('Account not active'), { status: 401 })
    await HotelUser.create({
      _id: userId,
      name: u.name || 'Guest',
      phone: String(u.phone || '').replace(/\D/g, '').slice(-10),
      phoneVerified: true,
      email: u.email || '',
    })
  }
  remember(key)
}

/**
 * Shopyari employee role key (`hotel::<section>::<page>`, see Frontend hotelAdminSidebarMenu.js) -> the hotel API's
 * page permissions (modules/admin/routes). A role grants a page when that key, or its section, has `view`.
 */
const HOTEL_PERMISSIONS = {
  'hotel::bookings': ['bookings'],
  'hotel::villas::list::approvals': ['villas.approvals'],
  'hotel::villas::list::owners': ['villas.owners'],
  'hotel::villas::list::all': ['villas.all'],
  'hotel::villas::list::suspended': ['villas.all'],
  'hotel::villas::amenities': ['villas.amenities'],
  'hotel::villas::locations': ['villas.locations'],
  'hotel::villas::property_types': ['villas.property_types'],
  'hotel::villas::group_types': ['villas.group_types'],
  'hotel::villas::add_ons': ['villas.add_ons'],
  'hotel::customers::customers': ['customers.customers'],
  'hotel::customers::reviews': ['customers.reviews'],
  'hotel::promotions::coupons': ['promotions.coupons'],
  'hotel::promotions::banners': ['promotions.banners'],
  'hotel::reports::overview': ['reports.overview', 'reports.bookings', 'reports.cancellations'],
  'hotel::reports::transactions': ['reports.transactions'],
  'hotel::reports::commission': ['reports.commission'],
  'hotel::reports::partners': ['reports.partners'],
  'hotel::reports::customers': ['reports.customers'],
  'hotel::transactions::payments': ['transactions.payments'],
  'hotel::transactions::withdrawals': ['transactions.withdrawals'],
  'hotel::support::tickets': ['support.tickets'],
  'hotel::support::chat_flags': ['support.tickets'],
  'hotel::settings::home_page': ['home_management.home_page'],
  'hotel::settings::booking_rules': ['system_settings.booking_rules'],
  'hotel::settings::business': ['system_settings.business'],
  'hotel::settings::broadcast': ['system_settings.broadcast'],
  'hotel::settings::partner_signups': ['system_settings.partner_signups'],
  'hotel::pages::terms': ['pages_social_media.terms'],
  'hotel::pages::privacy': ['pages_social_media.privacy'],
  'hotel::pages::refund': ['pages_social_media.refund'],
  'hotel::pages::cancellation': ['pages_social_media.cancellation'],
}

/** Hotel page permissions an employee role grants, or [] when the role has no hotel access. */
export function hotelPermissionsFromRole(rolePermissions) {
  const perms = rolePermissions instanceof Map ? Object.fromEntries(rolePermissions) : rolePermissions || {}
  const viewable = Object.keys(perms).filter((k) => k.startsWith('hotel::') && perms[k]?.view === true)
  const granted = new Set()
  for (const [key, hotelPerms] of Object.entries(HOTEL_PERMISSIONS)) {
    // the key itself, a parent section (hotel::villas grants every villa page) or a child (hotel::bookings::pending)
    if (viewable.some((v) => v === key || key.startsWith(`${v}::`) || v.startsWith(`${key}::`))) {
      hotelPerms.forEach((p) => granted.add(p))
    }
  }
  return [...granted]
}

/**
 * The hotel-side admin record for a Shopyari admin or employee, created on first use and kept in step with
 * Shopyari: the main admin is the hotel super admin; an employee is a hotel sub admin whose permissions come from
 * their Shopyari role (Employees & Roles), so access is managed in one place.
 */
async function ensureAdmin(adminId, shopyariRole) {
  const key = `admin:${adminId}`
  const { default: HotelAdmin } = await import('../../modules/admin/models/Admin.model.js')
  if (seen(key)) {
    const doc = await HotelAdmin.findById(adminId).select('status sessionVersion role').lean()
    if (doc) return doc
  }
  const a = await FoodAdmin.findById(adminId).select('name email phone isActive role adminRoleId').lean()
  if (!a || a.isActive === false) throw Object.assign(new Error('Admin account is not active'), { status: 401 })

  let role = 'ADMIN'
  let permissions = []
  if (shopyariRole === 'EMPLOYEE') {
    role = 'SUB_ADMIN'
    const { getCachedRolePermissions } = await import('../../../../core/auth/auth.middleware.js')
    const rolePermissions = a.adminRoleId ? await getCachedRolePermissions(a.adminRoleId) : null
    permissions = hotelPermissionsFromRole(rolePermissions)
    if (!permissions.length && !hasHotelRoot(rolePermissions)) {
      throw Object.assign(new Error('Your role does not include Zomzo Hotel'), { status: 403 })
    }
  }

  const doc = await HotelAdmin.findOneAndUpdate(
    { _id: adminId },
    {
      $set: { name: a.name || 'Admin', email: a.email, phone: a.phone || '', role, permissions, status: 'Active' },
      // sign-in happens in Shopyari; this password is never used
      $setOnInsert: { passwordHash: crypto.randomBytes(24).toString('hex'), sessionVersion: 0 },
    },
    { upsert: true, new: true, projection: { status: 1, sessionVersion: 1, role: 1 } },
  ).lean()
  remember(key, 30 * 1000) // a role edited in Employees & Roles applies within half a minute
  return doc
}

const hasHotelRoot = (rolePermissions) => {
  const perms = rolePermissions instanceof Map ? Object.fromEntries(rolePermissions) : rolePermissions || {}
  return perms.hotel?.view === true || perms['hotel::dashboard']?.view === true
}

/** { id, role, sid?, sv?, bridged? } for a token, or null. */
export async function resolveClaims(token) {
  let claims = null
  try { claims = verifyShopyariToken(token) } catch { /* not a Shopyari token */ }
  if (claims?.userId && mongoose.isValidObjectId(claims.userId)) {
    if (claims.role === 'USER') {
      await ensureGuest(claims.userId)
      return { id: String(claims.userId), role: ROLES.USER, bridged: true, exp: claims.exp }
    }
    if (claims.role === 'ADMIN' || claims.role === 'EMPLOYEE') {
      const admin = await ensureAdmin(claims.userId, claims.role)
      return { id: String(claims.userId), role: ROLES.ADMIN, sv: admin.sessionVersion || 0, bridged: true, exp: claims.exp }
    }
    return null
  }
  try {
    const own = verifyHotelToken(token)
    return own?.role === ROLES.HOTEL ? own : null
  } catch {
    return null
  }
}
