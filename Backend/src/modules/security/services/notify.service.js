import mongoose from 'mongoose';
import { FoodNotification } from '../../../core/notifications/models/notification.model.js';
import { notifyOwnerSafely } from '../../../core/notifications/firebase.service.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { getIO, rooms } from '../../../config/socket.js';
import { logger } from '../../../utils/logger.js';
import { securityConfig, isSmsConfigured, isWhatsAppConfigured } from '../security.config.js';
import { SecurityAlert } from '../models/securityAlert.model.js';
import { getSettings } from './settings.service.js';
import { brandName } from '../../../core/brand/brand.service.js';

/**
 * QR Security notifications.
 *
 * Every send is best effort and never throws: the alert row is the business
 * event, and a failed SMS must never make the stranger's "Send" fail.
 *
 * Severity decides the channels so SMS money is spent only where it matters:
 *   low → push · high → push + WhatsApp · critical → push + WhatsApp + SMS
 */

const SEVERITY_CHANNELS = {
  low: ['push'],
  high: ['push', 'whatsapp'],
  critical: ['push', 'whatsapp', 'sms'],
};

const stringify = (obj) =>
  Object.fromEntries(Object.entries(obj || {}).map(([k, v]) => [k, v == null ? '' : String(v)]));

/** Inbox row + socket event + push for one user. */
export const notifyUser = async ({ userId, source, title, message, link = '', event = 'security:notification', payload = {} }) => {
  if (!userId) return;
  const metadata = { module: 'security', ...payload };

  try {
    await FoodNotification.create({
      ownerType: 'USER',
      ownerId: userId,
      title,
      message,
      link,
      category: 'security',
      source,
      // Unique index on { broadcastId, ownerType, ownerId } — a fresh id per row
      // or the second notification to the same user is rejected as a duplicate.
      broadcastId: new mongoose.Types.ObjectId(),
      metadata,
    });
  } catch (error) {
    logger.warn(`[security] inbox write failed: ${error.message}`);
  }

  try {
    getIO()?.to(rooms.user(userId)).emit(event, { title, message, link, ...metadata, createdAt: new Date() });
  } catch (error) {
    logger.warn(`[security] socket emit failed: ${error.message}`);
  }

  const push = await notifyOwnerSafely(
    { ownerType: 'USER', ownerId: userId },
    { title, body: message, data: { link, ...stringify(metadata) } },
  );
  return push;
};

// ---------- SMS (SMS India Hub, DLT template) ----------

const sendSms = async (phone, message) => {
  if (!isSmsConfigured()) return { status: 'skipped', reason: 'not_configured' };
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return { status: 'skipped', reason: 'no_phone' };
  const msisdn = digits.length === 10 ? `91${digits}` : digits;

  try {
    const url = new URL('http://cloud.smsindiahub.in/vendorsms/pushsms.aspx');
    url.searchParams.append('APIKey', securityConfig.sms.apiKey);
    url.searchParams.append('sid', securityConfig.sms.senderId);
    url.searchParams.append('msisdn', msisdn);
    url.searchParams.append('msg', message);
    url.searchParams.append('gwid', '2');
    url.searchParams.append('fl', '0');
    if (securityConfig.sms.username) url.searchParams.append('uname', securityConfig.sms.username);
    url.searchParams.append('DLT_TE_ID', securityConfig.sms.templateId);

    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const text = await response.text();
    // SMS India Hub returns 200 even for errors — the body carries the verdict.
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { /* plain text reply */ }
    if (!response.ok || (parsed?.ErrorCode && parsed.ErrorCode !== '000')) {
      return { status: 'failed', reason: parsed?.ErrorMessage || `HTTP ${response.status}` };
    }
    return { status: 'sent' };
  } catch (error) {
    return { status: 'failed', reason: error.message };
  }
};

// ---------- WhatsApp (Meta Cloud API, approved utility template) ----------

const sendWhatsApp = async (phone, params) => {
  if (!isWhatsAppConfigured()) return { status: 'skipped', reason: 'not_configured' };
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return { status: 'skipped', reason: 'no_phone' };
  const to = digits.length === 10 ? `91${digits}` : digits;
  const { token, phoneNumberId, alertTemplate, templateLang } = securityConfig.whatsapp;

  try {
    const response = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: alertTemplate,
          language: { code: templateLang },
          components: [
            { type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text).slice(0, 200) })) },
          ],
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const body = await response.text();
      return { status: 'failed', reason: `HTTP ${response.status} ${body.slice(0, 120)}` };
    }
    return { status: 'sent' };
  } catch (error) {
    return { status: 'failed', reason: error.message };
  }
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/**
 * Fan an alert out to the owner. Push + socket go first so the owner hears
 * about it within a second; WhatsApp and SMS follow and their results are
 * written back onto the alert for the admin delivery report.
 */
export const dispatchAlert = async ({ alert, asset, onDutyDriverIds = [] }) => {
  const channels = SEVERITY_CHANNELS[alert.severity] || SEVERITY_CHANNELS.low;
  const prefs = asset.alertPrefs || {};
  const settings = await getSettings();
  const link = `/security/alerts?focus=${alert._id}`;
  const title = alert.severity === 'critical' ? `🚨 ${alert.reasonLabel}` : alert.reasonLabel;
  const message = `${asset.label}: someone scanned your QR${alert.note ? ` — "${alert.note}"` : ''}`;
  const result = {};
  const now = new Date();

  // 1. Push + inbox + live socket.
  if (prefs.push !== false) {
    const push = await notifyUser({
      userId: alert.ownerId,
      source: 'SECURITY_ALERT',
      title,
      message,
      link,
      event: 'security:alert',
      payload: {
        alertId: String(alert._id),
        assetId: String(asset._id),
        assetType: asset.type,
        reasonKey: alert.reasonKey,
        severity: alert.severity,
      },
    });
    result.push = { status: push?.successCount > 0 ? 'sent' : 'skipped', reason: push?.successCount > 0 ? '' : 'no_device', at: now };
  } else {
    result.push = { status: 'skipped', reason: 'owner_pref', at: now };
    // The socket event still goes out so an open app updates its list.
    getIO()?.to(rooms.user(alert.ownerId)).emit('security:alert', { alertId: String(alert._id), severity: alert.severity });
  }

  // 2. On-duty driver of this vehicle (e.g. "blocking the gate" → driver can move it).
  for (const driverId of onDutyDriverIds) {
    await notifyUser({
      userId: driverId,
      source: 'SECURITY_ALERT',
      title: `${asset.label}: ${alert.reasonLabel}`,
      message: 'Someone scanned the car you are driving.',
      link: '/security/driver',
      event: 'security:alert',
      payload: { alertId: String(alert._id), asDriver: 'true', severity: alert.severity },
    });
  }

  // 3. WhatsApp / SMS for the severities that warrant them.
  const owner = channels.some((c) => c !== 'push')
    ? await FoodUser.findById(alert.ownerId).select('phone name').lean()
    : null;

  if (channels.includes('whatsapp')) {
    if (!settings.channels?.whatsapp) result.whatsapp = { status: 'skipped', reason: 'disabled_by_admin', at: now };
    else if (prefs.whatsapp === false) result.whatsapp = { status: 'skipped', reason: 'owner_pref', at: now };
    else result.whatsapp = { ...(await sendWhatsApp(owner?.phone, [asset.label, alert.reasonLabel, alert.note || '-'])), at: new Date() };
  } else {
    result.whatsapp = { status: 'skipped', reason: 'severity', at: now };
  }

  if (channels.includes('sms')) {
    const sentToday = await SecurityAlert.countDocuments({
      ownerId: alert.ownerId,
      'channels.sms.status': 'sent',
      createdAt: { $gte: startOfToday() },
    });
    if (!settings.channels?.sms) result.sms = { status: 'skipped', reason: 'disabled_by_admin', at: now };
    else if (prefs.sms === false) result.sms = { status: 'skipped', reason: 'owner_pref', at: now };
    else if (sentToday >= (settings.limits?.maxSmsPerOwnerPerDay ?? 10)) result.sms = { status: 'skipped', reason: 'daily_cap', at: now };
    else {
      const text = `Alert from ${settings.publicPage?.brandName || `${brandName()} QR Security`}: your ${asset.label} was scanned - ${alert.reasonLabel}. Open the app for details.`;
      result.sms = { ...(await sendSms(owner?.phone, text)), at: new Date() };
    }
  } else {
    result.sms = { status: 'skipped', reason: 'severity', at: now };
  }

  try {
    await SecurityAlert.updateOne({ _id: alert._id }, { $set: { channels: result } });
  } catch (error) {
    logger.warn(`[security] could not record channel results: ${error.message}`);
  }
  return result;
};
