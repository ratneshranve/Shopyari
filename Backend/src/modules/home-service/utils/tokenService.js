const jwt = require('jsonwebtoken');

/**
 * Home Service token helpers.
 *
 * Tokens are signed with SMSPRO's own JWT secrets (the same ones core/auth/token.util.js
 * uses), so a token minted by SMSPRO for a customer or admin is accepted here as-is, and a
 * service-provider token minted here is a normal SMSPRO token too. One identity system.
 */
const accessSecret = () => process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const refreshSecret = () => process.env.JWT_REFRESH_SECRET;

// Service providers stay signed in like the original Doormeets app (long-lived access token);
// customers/admins keep using SMSPRO's own short-lived tokens + refresh flow.
const PROVIDER_ACCESS_EXPIRES = process.env.HOME_SERVICE_PROVIDER_ACCESS_EXPIRES || '7d';
const PROVIDER_REFRESH_EXPIRES = process.env.HOME_SERVICE_PROVIDER_REFRESH_EXPIRES || '30d';

const generateAccessToken = (payload) => jwt.sign(payload, accessSecret(), { expiresIn: PROVIDER_ACCESS_EXPIRES });

const generateRefreshToken = (payload) => jwt.sign(payload, refreshSecret(), { expiresIn: PROVIDER_REFRESH_EXPIRES });

const generateTokenPair = (payload) => ({
  accessToken: generateAccessToken(payload),
  refreshToken: generateRefreshToken(payload),
});

const verifyAccessToken = (token) => jwt.verify(token, accessSecret());

const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, refreshSecret());
  } catch (error) {
    return null;
  }
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  verifyAccessToken,
  verifyRefreshToken,

  /** Short-lived token proving a phone number was OTP-verified (provider signup flow). */
  generateVerificationToken: (phone) => jwt.sign({ phone, type: 'verification' }, accessSecret(), { expiresIn: '15m' }),

  verifyVerificationToken: (token) => {
    try {
      const decoded = jwt.verify(token, accessSecret());
      if (decoded.type !== 'verification') return null;
      return decoded.phone;
    } catch (error) {
      return null;
    }
  },
};
