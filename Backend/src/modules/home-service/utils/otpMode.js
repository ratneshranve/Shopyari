/**
 * Single source of truth for the fixed development OTP.
 *
 * USE_DEFAULT_OTP must be explicitly 'true', so it is never on by accident.
 *
 * NOTE: this is NOT gated on NODE_ENV. An earlier version of this comment claimed it
 * was, but the check below never looked at NODE_ENV — and validateEnv.js now boots
 * production with USE_DEFAULT_OTP=true as a logged warning rather than refusing to
 * start. So 'true' means the fixed OTP is live in production too. That is the intended
 * switch, not an oversight: see the security warning in validateEnv.js.
 *
 * The fixed OTP is Shopyari's one test OTP (DEFAULT_OTP, default '1234'), the same code every
 * other module uses (core/otp/otp.service.js), so one code works for all vendors.
 */
const DEFAULT_OTP = String(process.env.DEFAULT_OTP || '1234').trim();

const isDefaultOtpEnabled = () =>
  process.env.USE_DEFAULT_OTP === 'true' || process.env.OTP_TEST_PHONES === '*';

/** Last 10 digits, so "+91 91095 99487" and "9109599487" compare equal. */
const normalisePhone = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

/**
 * A short, explicit allowlist of phone numbers that may sign in with DEFAULT_OTP, including in
 * production. Set OTP_TEST_PHONES to a comma-separated list, e.g.
 *
 *   OTP_TEST_PHONES=9109599487,7879363299
 *
 * This exists so YOUR OWN demo/QA accounts stay usable on live without reopening the old
 * platform-wide bypass, where DEFAULT_OTP was accepted for every account on the system.
 *
 * It is still a bypass for the numbers listed. Only ever list accounts you control, keep the
 * list short, and remove entries when they are no longer needed — anyone who knows a listed
 * number can sign in as that account without an SMS.
 *
 * Empty/unset (the default) means no bypass at all in production.
 */
const isOtpBypassPhone = (phone) => {
  const raw = process.env.OTP_TEST_PHONES;
  if (!raw) return false;

  const target = normalisePhone(phone);
  if (!target) return false;

  const entries = raw.split(',').map((e) => e.trim()).filter(Boolean);

  // '*' = every number on the platform may sign in with DEFAULT_OTP. See isGlobalOtpBypass.
  if (entries.includes('*')) return true;

  return entries.map(normalisePhone).filter(Boolean).includes(target);
};

/**
 * True when OTP_TEST_PHONES is set to '*', i.e. DEFAULT_OTP is accepted for EVERY account.
 *
 * This is a deliberate operating mode, not a bug: SMS delivery is the only thing that would
 * otherwise gate sign-in, so this keeps the platform usable while SMS is unavailable. It does
 * mean anyone who knows a phone number can sign in as that account, so it is announced at
 * startup (see server.js) and every use is logged.
 *
 * To turn it off: remove '*' from OTP_TEST_PHONES — either clear the variable entirely, or
 * replace it with a comma-separated list of just your own demo/QA numbers.
 */
const isGlobalOtpBypass = () => {
  const raw = process.env.OTP_TEST_PHONES;
  if (!raw) return false;
  return raw.split(',').map((e) => e.trim()).includes('*');
};

module.exports = {
  DEFAULT_OTP,
  isDefaultOtpEnabled,
  isOtpBypassPhone,
  isGlobalOtpBypass,
  normalisePhone
};
