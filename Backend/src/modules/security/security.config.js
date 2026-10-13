import crypto from 'crypto';
import { config } from '../../config/env.js';

/**
 * QR Security settings that come from the environment rather than the admin
 * panel: secrets, provider credentials, and the public URL printed on stickers.
 *
 * Everything optional degrades gracefully. With no SMS or WhatsApp credentials
 * the alert still reaches the owner by push, inbox and socket; the channel is
 * simply recorded as `skipped`.
 */

const trimSlash = (value) => String(value || '').trim().replace(/\/+$/, '');

export const securityConfig = {
  /**
   * The base of every printed QR. Keep it SHORT — a shorter URL makes a less
   * dense QR, which scans more reliably from a dirty windscreen. Changing it
   * after stickers are printed breaks those stickers, so set it once per env.
   */
  scanBaseUrl:
    trimSlash(process.env.SECURITY_SCAN_BASE_URL) ||
    trimSlash(process.env.FRONTEND_URL) ||
    'http://localhost:5173',

  /** Key that encrypts each driver pass secret at rest (AES-256-GCM). */
  passKey: crypto
    .createHash('sha256')
    .update(String(process.env.SECURITY_PASS_KEY || config.jwtAccessSecret || 'security-dev-pass-key'))
    .digest(),

  /** Salt for hashing scanner IPs and user agents. Hashes are for abuse detection only. */
  hashSalt: String(process.env.SECURITY_HASH_SALT || config.jwtAccessSecret || 'security-dev-salt'),

  sms: {
    // A separate DLT template from the OTP one: TRAI rejects any text that does
    // not match the registered template exactly.
    templateId: process.env.SECURITY_SMS_DLT_TEMPLATE_ID || '',
    apiKey: config.smsApiKey,
    senderId: config.smsSenderId,
    username: config.smsIndiaHubUsername,
  },

  whatsapp: {
    // Meta WhatsApp Cloud API. A BSP (Gupshup, Interakt…) can be swapped in
    // behind sendWhatsApp() without touching callers.
    token: process.env.WHATSAPP_CLOUD_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    alertTemplate: process.env.WHATSAPP_SECURITY_ALERT_TEMPLATE || '',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  },
};

export const isSmsConfigured = () =>
  Boolean(securityConfig.sms.templateId && securityConfig.sms.apiKey && securityConfig.sms.senderId);

export const isWhatsAppConfigured = () =>
  Boolean(securityConfig.whatsapp.token && securityConfig.whatsapp.phoneNumberId && securityConfig.whatsapp.alertTemplate);
