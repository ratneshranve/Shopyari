import crypto from 'crypto';
import { securityConfig } from '../security.config.js';

/**
 * Tag codes, hashing, and the rotating driver pass.
 *
 * A tag code is a random lookup key and nothing else. It never encodes an id,
 * a phone number or a signature, so a printed sticker leaks nothing even if the
 * database it points at is later changed.
 */

// Crockford base32: no I, L, O or U, so a code read aloud or typed from a
// damaged sticker is not ambiguous.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const TAG_CODE_LENGTH = 12; // 60 bits of entropy

export const INVITE_CODE_LENGTH = 8; // 40 bits, single-use, 24 h, rate-limited

/** 256 is a multiple of 32, so masking each byte with 31 is unbiased. */
const randomCode = (length) => {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] & 31];
  return out;
};

export const generateTagCode = () => randomCode(TAG_CODE_LENGTH);
export const generateInviteCode = () => randomCode(INVITE_CODE_LENGTH);

export const isWellFormedInviteCode = (code) =>
  code.length === INVITE_CODE_LENGTH && [...code].every((ch) => ALPHABET.includes(ch));

/** Accepts what a person might type: lower case, dashes, spaces, O for 0, I/L for 1. */
export const normalizeTagCode = (raw) =>
  String(raw || '')
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/U/g, 'V');

export const isWellFormedTagCode = (code) =>
  code.length === TAG_CODE_LENGTH && [...code].every((ch) => ALPHABET.includes(ch));

/** "7K2M9XPAQ3TD" → "7K2M-9XPA-Q3TD", the form printed under the QR. */
export const formatTagCode = (code) => String(code || '').replace(/(.{4})(?=.)/g, '$1-');

export const hashValue = (value) =>
  crypto
    .createHash('sha256')
    .update(`${securityConfig.hashSalt}|${String(value || '')}`)
    .digest('hex')
    .slice(0, 32);

/** Indian mobile → its last 10 digits, the form the user collection mostly holds. */
export const normalizePhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

export const phoneVariants = (ten) => (ten ? [ten, `91${ten}`, `+91${ten}`, `0${ten}`] : []);

// ---------- Driver pass secret, encrypted at rest ----------

export const generatePassSecret = () => crypto.randomBytes(32).toString('base64');

export const encryptSecret = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', securityConfig.passKey, iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, data].map((b) => b.toString('base64')).join('.');
};

export const decryptSecret = (stored) => {
  const [iv, tag, data] = String(stored || '').split('.').map((p) => Buffer.from(p, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', securityConfig.passKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
};

// ---------- Rotating pass (TOTP-style) ----------

export const PASS_STEP_MS = 30 * 1000;
export const currentPassStep = (now = Date.now()) => Math.floor(now / PASS_STEP_MS);

const signPass = (secret, linkId, step) =>
  crypto
    .createHmac('sha256', secret)
    .update(`${linkId}|${step}`)
    .digest('base64url')
    .slice(0, 16);

export const buildPassToken = (secret, linkId, step) => `${linkId}.${step}.${signPass(secret, linkId, step)}`;

export const parsePassToken = (token) => {
  const [linkId, stepRaw, sig] = String(token || '').split('.');
  const step = Number(stepRaw);
  if (!/^[a-f0-9]{24}$/i.test(linkId || '') || !Number.isInteger(step) || !sig) return null;
  return { linkId, step, sig };
};

/**
 * Accepts the current step and one either side (≈ ±30 s) to absorb clock skew
 * and the moment between rendering and scanning. A screenshot is useless after
 * about a minute.
 */
export const verifyPassSignature = (secret, { linkId, step, sig }, now = Date.now()) => {
  const current = currentPassStep(now);
  if (Math.abs(current - step) > 1) return false;
  const expected = Buffer.from(signPass(secret, linkId, step));
  const given = Buffer.from(String(sig));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};
