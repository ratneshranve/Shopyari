import api from './api';
import { registerFCMToken, removeFCMToken } from './pushNotificationService';

import { hsLocal, hsSession } from '../lib/storage';

/**
 * Notify Flutter WebView about successful login
 * This directly calls Flutter's captureLoginResponse handler
 * @param {object} responseData - The login response data containing accessToken and user/vendor/worker info
 */
function notifyFlutterLogin(responseData) {
  try {
    if (window.flutter_inappwebview && window.flutter_inappwebview.callHandler) {
      window.flutter_inappwebview.callHandler('captureLoginResponse', JSON.stringify({
        url: '/auth/login',
        body: responseData
      }));
    }
  } catch (e) {
    console.error('[AUTH] Error notifying Flutter:', e);
  }
}

/**
 * Get the current platform type (web or mobile)
 * @returns {'web' | 'mobile'}
 */
function getPlatformType() {
  return (window.flutter_inappwebview && window.flutter_inappwebview.callHandler) ? 'mobile' : 'web';
}

/**
 * User Authentication Service
 */
export const userAuthService = {
  // Check User Status & Passcode Existence
  checkStatus: async (phone) => {
    const response = await api.post('/users/auth/check-status', { phone });
    return response.data;
  },

  // Send OTP
  sendOTP: async (phone, email = null) => {
    const response = await api.post('/users/auth/send-otp', { phone, email });
    return response.data;
  },

  // Login with Passcode
  loginWithPasscode: async (data) => {
    const response = await api.post('/users/auth/login-with-passcode', data);
    if (response.data.success && response.data.accessToken) {
      hsLocal.setItem('accessToken', response.data.accessToken);
      hsLocal.setItem('refreshToken', response.data.refreshToken);
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
      notifyFlutterLogin(response.data);
      registerFCMToken('user', true).catch(console.error);
    }
    return response.data;
  },

  // Set or Update Passcode
  setPasscode: async (data) => {
    const response = await api.post('/users/auth/set-passcode', data);
    if (response.data.user || response.data.success) {
      const existing = hsLocal.getItem('userData');
      if (existing) {
        try {
          const parsed = JSON.parse(existing);
          hsLocal.setItem('userData', JSON.stringify({ ...parsed, ...(response.data.user || {}), hasPasscode: true }));
        } catch (e) {}
      }
    }
    return response.data;
  },

  // Verify Login (Unified Flow)
  verifyLogin: async (data) => {
    const response = await api.post('/users/auth/verify-login', data);
    if (response.data.success && !response.data.isNewUser && response.data.accessToken) {
      hsLocal.setItem('accessToken', response.data.accessToken);
      hsLocal.setItem('refreshToken', response.data.refreshToken);
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
      notifyFlutterLogin(response.data);
      registerFCMToken('user', true).catch(console.error);
    }
    return response.data;
  },

  // Register
  register: async (data) => {
    const response = await api.post('/users/auth/register', data);
    if (response.data.accessToken) {
      hsLocal.setItem('accessToken', response.data.accessToken);
      hsLocal.setItem('refreshToken', response.data.refreshToken);
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
      notifyFlutterLogin(response.data);
      registerFCMToken('user', true).catch(console.error);
    }
    return response.data;
  },

  // Login
  login: async (data) => {
    const response = await api.post('/users/auth/login', data);
    if (response.data.accessToken) {
      hsLocal.setItem('accessToken', response.data.accessToken);
      hsLocal.setItem('refreshToken', response.data.refreshToken);
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
      notifyFlutterLogin(response.data);
      registerFCMToken('user', true).catch(console.error);
    }
    return response.data;
  },

  // Logout
  logout: async () => {
    // Remove FCM token before logout
    await removeFCMToken('user');
    try {
      await api.post('/users/auth/logout', { platform: getPlatformType() });
    } catch (error) {
      console.error('Logout error:', error);
    }
    hsLocal.removeItem('accessToken');
    hsLocal.removeItem('refreshToken');
    hsLocal.removeItem('userData');
  },

  // Get profile
  getProfile: async () => {
    const response = await api.get('/users/profile');
    if (response.data.user) {
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
    }
    return response.data;
  },

  // Update profile
  updateProfile: async (data) => {
    const response = await api.put('/users/profile', data);
    if (response.data.user) {
      hsLocal.setItem('userData', JSON.stringify(response.data.user));
    }
    return response.data;
  },

  // Get checkout summary data
  getCheckoutData: async () => {
    const response = await api.get('/users/checkout-data');
    return response.data;
  },

  // Get referral details
  getReferralDetails: async () => {
    const response = await api.get('/users/profile/referral/details');
    return response.data;
  },

  // Delete Profile
  deleteProfile: async () => {
    const response = await api.delete('/users/profile');
    return response.data;
  }
};

/**
 * Vendor Authentication Service
 */
export const vendorAuthService = {
  // Send OTP
  sendOTP: async (phone, email = null) => {
    const response = await api.post('/vendors/auth/send-otp', { phone, email });
    return response.data;
  },

  // Verify Login (Unified Flow)
  verifyLogin: async (data) => {
    const response = await api.post('/vendors/auth/verify-login', data);
    if (response.data.success && !response.data.isNewUser && response.data.accessToken) {
      hsLocal.setItem('vendorAccessToken', response.data.accessToken);
      hsLocal.setItem('vendorRefreshToken', response.data.refreshToken);
      hsLocal.setItem('vendorData', JSON.stringify(response.data.vendor));
      notifyFlutterLogin(response.data);
      registerFCMToken('vendor', true).catch(console.error);
    }
    return response.data;
  },

  // Check Vendor Status & Passcode Existence
  checkStatus: async (phone) => {
    const response = await api.post('/vendors/auth/check-status', { phone });
    return response.data;
  },

  // Login with Passcode
  loginWithPasscode: async (data) => {
    const response = await api.post('/vendors/auth/login-with-passcode', data);
    if (response.data.success && response.data.accessToken) {
      hsLocal.setItem('vendorAccessToken', response.data.accessToken);
      hsLocal.setItem('vendorRefreshToken', response.data.refreshToken);
      hsLocal.setItem('vendorData', JSON.stringify(response.data.vendor));
      hsLocal.setItem('role', 'vendor');
      hsLocal.removeItem('workerAccessToken');
      hsLocal.removeItem('workerRefreshToken');
      hsLocal.removeItem('workerData');
      notifyFlutterLogin(response.data);
      registerFCMToken('vendor', true).catch(console.error);
    }
    return response.data;
  },

  // Set or Update Passcode
  setPasscode: async (data) => {
    const response = await api.post('/vendors/auth/set-passcode', data);
    if (response.data.vendor) {
      const existing = hsLocal.getItem('vendorData');
      if (existing) {
        try {
          const parsed = JSON.parse(existing);
          hsLocal.setItem('vendorData', JSON.stringify({ ...parsed, ...response.data.vendor, hasPasscode: true }));
        } catch (e) {}
      }
    }
    return response.data;
  },

  // Register
  register: async (data) => {
    const response = await api.post('/vendors/auth/register', data);
    return response.data;
  },

  // Login
  login: async (data) => {
    // Remove email from login payload if present
    const { email, ...loginData } = data;
    const response = await api.post('/vendors/auth/login', loginData);
    if (response.data.accessToken) {
      hsLocal.setItem('vendorAccessToken', response.data.accessToken);
      hsLocal.setItem('vendorRefreshToken', response.data.refreshToken);
      hsLocal.setItem('vendorData', JSON.stringify(response.data.vendor));
      notifyFlutterLogin(response.data);
      // Register FCM token after successful login
      console.log('[AUTH] Service Provider login successful, registering FCM token...');
      try {
        const fcmToken = await registerFCMToken('vendor', true);
        if (fcmToken) {
          console.log('[AUTH] ✅ Service Provider FCM token registered successfully');
        } else {
          console.log('[AUTH] ⚠️ Service Provider FCM token registration returned null');
        }
      } catch (err) {
        console.error('[AUTH] ❌ Service Provider FCM token registration failed:', err);
      }
    }
    return response.data;
  },

  // Logout
  logout: async () => {
    // Remove FCM token before logout
    await removeFCMToken('vendor');
    try {
      await api.post('/vendors/auth/logout', { platform: getPlatformType() });
    } catch (error) {
      console.error('Logout error:', error);
    }
    hsLocal.removeItem('vendorAccessToken');
    hsLocal.removeItem('vendorRefreshToken');
    hsLocal.removeItem('vendorData');
  },

  // Get profile
  getProfile: async () => {
    const response = await api.get('/vendors/profile');
    if (response.data.vendor) {
      hsLocal.setItem('vendorData', JSON.stringify(response.data.vendor));
    }
    return response.data;
  },

  // Update profile
  updateProfile: async (data) => {
    const response = await api.put('/vendors/profile', data);
    if (response.data.vendor) {
      hsLocal.setItem('vendorData', JSON.stringify(response.data.vendor));
    }
    return response.data;
  },

  // Delete Profile
  deleteProfile: async () => {
    const response = await api.delete('/vendors/profile');
    return response.data;
  }
};

/**
 * Worker Authentication Service
 */
export const workerAuthService = {
  // Send OTP
  sendOTP: async (phone, email = null) => {
    const response = await api.post('/workers/auth/send-otp', { phone, email });
    return response.data;
  },

  // Verify Login (Unified Flow)
  verifyLogin: async (data) => {
    const response = await api.post('/workers/auth/verify-login', data);
    if (response.data.success && !response.data.isNewUser && response.data.accessToken) {
      hsLocal.setItem('workerAccessToken', response.data.accessToken);
      hsLocal.setItem('workerRefreshToken', response.data.refreshToken);
      hsLocal.setItem('workerData', JSON.stringify(response.data.worker));
      notifyFlutterLogin(response.data);
      registerFCMToken('worker', true).catch(console.error);
    }
    return response.data;
  },

  // Register
  register: async (data) => {
    const response = await api.post('/workers/auth/register', data);
    if (response.data.accessToken) {
      hsLocal.setItem('workerAccessToken', response.data.accessToken);
      hsLocal.setItem('workerRefreshToken', response.data.refreshToken);
      hsLocal.setItem('workerData', JSON.stringify(response.data.worker));
      notifyFlutterLogin(response.data);
    }
    return response.data;
  },

  // Login
  login: async (data) => {
    // Remove email from login payload if present
    const { email, ...loginData } = data;
    const response = await api.post('/workers/auth/login', loginData);
    if (response.data.accessToken) {
      hsLocal.setItem('workerAccessToken', response.data.accessToken);
      hsLocal.setItem('workerRefreshToken', response.data.refreshToken);
      hsLocal.setItem('workerData', JSON.stringify(response.data.worker));
      notifyFlutterLogin(response.data);
      registerFCMToken('worker', true).catch(console.error);
    }
    return response.data;
  },

  // Logout
  logout: async () => {
    // Remove FCM token before logout
    await removeFCMToken('worker');
    try {
      await api.post('/workers/auth/logout', { platform: getPlatformType() });
    } catch (error) {
      console.error('Logout error:', error);
    }
    hsLocal.removeItem('workerAccessToken');
    hsLocal.removeItem('workerRefreshToken');
    hsLocal.removeItem('workerData');
  },

  // Get profile
  getProfile: async () => {
    const response = await api.get('/workers/profile');
    if (response.data.worker) {
      hsLocal.setItem('workerData', JSON.stringify(response.data.worker));
    }
    return response.data;
  },

  // Update profile
  updateProfile: async (data) => {
    const response = await api.put('/workers/profile', data);
    if (response.data.worker) {
      hsLocal.setItem('workerData', JSON.stringify(response.data.worker));
    }
    return response.data;
  },

  // Delete Profile
  deleteProfile: async () => {
    const response = await api.delete('/workers/profile');
    return response.data;
  }
};

/**
 * Admin Authentication Service
 */
export const adminAuthService = {
  // Login
  login: async (email, password, rememberMe = false) => {
    const response = await api.post('/admin/auth/login', { email, password });
    if (response.data.accessToken) {
      // Clear any session storage to prevent conflicts
      hsSession.removeItem('adminAccessToken');
      hsSession.removeItem('adminRefreshToken');
      hsSession.removeItem('adminData');

      // Always use hsLocal for consistency
      hsLocal.setItem('adminAccessToken', response.data.accessToken);
      hsLocal.setItem('adminRefreshToken', response.data.refreshToken);
      hsLocal.setItem('adminData', JSON.stringify(response.data.admin));
    }
    return response.data;
  },

  // Logout
  logout: async () => {
    try {
      await api.post('/admin/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    }
    hsLocal.removeItem('adminAccessToken');
    hsLocal.removeItem('adminRefreshToken');
    hsLocal.removeItem('adminData');
  },

  // Get Profile
  getProfile: async () => {
    const response = await api.get('/admin/auth/profile');
    if (response.data.success && response.data.data) {
      hsLocal.setItem('adminData', JSON.stringify(response.data.data));
    }
    return response.data;
  }
};


