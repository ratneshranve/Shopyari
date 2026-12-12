/**
 * Developer panel > Environment & Keys: every key it manages, grouped by service. The groups are also how they are stored in MongoDB:
 *   app_env_settings -> { _id: 'app_env', settings: { razorpay: { RAZORPAY_KEY_ID: '<encrypted>', ... }, sms: {...}, ... } }
 * Only keys the backend reads today are listed, so every value saved here is used.
 */
export const ENV_GROUPS = {
    razorpay: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'],
    otp: [
        'USE_DEFAULT_OTP', 'DEFAULT_OTP',
        'OTP_EXPIRY', 'OTP_EXPIRY_MINUTES', 'OTP_EXPIRY_SECONDS', 'OTP_MAX_ATTEMPTS', 'OTP_RATE_LIMIT', 'OTP_RATE_WINDOW',
    ],
    sms: [
        'SMS_INDIA_HUB_USERNAME', 'SMS_INDIA_HUB_API_KEY', 'SMS_INDIA_HUB_SENDER_ID', 'SMS_INDIA_HUB_DLT_TEMPLATE_ID',
        'SMS_INDIA_HUB_PE_ID', 'SECURITY_SMS_DLT_TEMPLATE_ID',
    ],
    whatsapp: ['WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_SECURITY_ALERT_TEMPLATE', 'WHATSAPP_TEMPLATE_LANG'],
    firebase: [
        'FIREBASE_SERVICE_ACCOUNT', 'FIREBASE_PROJECT_ID', 'VITE_FIREBASE_DATABASE_URL',
        'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_STORAGE_BUCKET',
        'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID', 'VITE_FIREBASE_MEASUREMENT_ID', 'VITE_FIREBASE_VAPID_KEY',
    ],
    googleMaps: ['GOOGLE_MAPS_API_KEY'],
    pexels: ['PEXELS_API_KEY'],
    email: ['EMAIL_HOST', 'EMAIL_PORT', 'EMAIL_USER', 'EMAIL_PASS', 'EMAIL_FROM'],
    cloudinary: ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'CLOUDINARY_FOLDER'],
    security: [
        'RATE_LIMIT_ENABLED', 'RATE_LIMIT_WINDOW', 'RATE_LIMIT_MAX', 'RATE_LIMIT_DEV_MAX',
        'AUTH_RATE_LIMIT_WINDOW', 'AUTH_RATE_LIMIT_MAX', 'REALTIME_RATE_LIMIT_WINDOW', 'REALTIME_RATE_LIMIT_MAX',
        'BCRYPT_SALT_ROUNDS',
    ],
};

/** Every developer-managed key. */
export const ALLOWED_ENV_KEYS = Object.values(ENV_GROUPS).flat();

const GROUP_OF = Object.fromEntries(
    Object.entries(ENV_GROUPS).flatMap(([group, keys]) => keys.map((key) => [key, group])),
);

/** Group a key is stored under, e.g. groupOfKey('EMAIL_PASS') === 'email'. */
export const groupOfKey = (key) => GROUP_OF[key] || null;

/**
 * Panel names that the code also reads under another name. Saving one sets both, so every reader sees the same value
 * (e.g. config/env.js reads FIREBASE_SERVICE_ACCOUNT, config/firebase.js also accepts FIREBASE_SERVICE_ACCOUNT_JSON).
 */
export const ALIASES = {
    FIREBASE_SERVICE_ACCOUNT: 'FIREBASE_SERVICE_ACCOUNT_JSON',
    VITE_FIREBASE_DATABASE_URL: 'FIREBASE_DATABASE_URL',
    VITE_FIREBASE_API_KEY: 'FIREBASE_API_KEY',
    VITE_FIREBASE_AUTH_DOMAIN: 'FIREBASE_AUTH_DOMAIN',
    VITE_FIREBASE_STORAGE_BUCKET: 'FIREBASE_STORAGE_BUCKET',
    VITE_FIREBASE_MESSAGING_SENDER_ID: 'FIREBASE_MESSAGING_SENDER_ID',
    VITE_FIREBASE_APP_ID: 'FIREBASE_APP_ID',
    VITE_FIREBASE_MEASUREMENT_ID: 'FIREBASE_MEASUREMENT_ID',
    VITE_FIREBASE_VAPID_KEY: 'FIREBASE_VAPID_KEY',
    GOOGLE_MAPS_API_KEY: 'GOOGLE_MAP_API_KEY',
};
