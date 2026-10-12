import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import axiosInstance from '@core/api/axios';
import { getWithDedupe } from '@core/api/dedupe';
import { isTokenExpired } from '@core/utils/token';
import { MODULE_LOGIN_PATHS } from '@core/utils/sessionExpiry';
import { useAuthStore } from '../auth/auth.store';

const AuthContext = createContext(undefined);

const ROLE_STORAGE_KEYS = {
    customer: 'auth_customer',
    seller: 'auth_seller',
    admin: 'auth_admin',
    delivery: 'auth_delivery'
};

const LEGACY_ROLE_STORAGE_KEYS = {
    customer: ['user_accessToken', 'accessToken'],
    seller: ['seller_accessToken'],
    admin: ['admin_accessToken'],
    delivery: ['delivery_accessToken']
};

const extractProfilePayload = (response) => {
    const raw = response?.data?.result ?? response?.data?.data ?? null;
    if (raw && typeof raw === 'object' && raw.user) {
        return raw.user;
    }
    return raw;
};

const getProfileEndpoint = (role) => {
    if (role === 'seller') return '/seller/profile';
    return '/auth/me';
};

export const AuthProvider = ({ children }) => {
    // Current role based on URL
    const getCurrentRoleFromUrl = (path) => {
        if (path.startsWith('/seller')) return 'seller';
        if (path.startsWith('/admin')) return 'admin';
        if (path.startsWith('/delivery')) return 'delivery';
        // The Home Service provider app signs in with its own provider token (own API client),
        // so there is no SMSPRO customer profile to load there — asking /auth/me with a stale
        // customer token only produced 401s and a redirect loop.
        if (path.startsWith('/service-provider')) return 'service_provider';
        return 'customer';
    };

    const getSafeToken = (key) => {
        const val = localStorage.getItem(ROLE_STORAGE_KEYS[key]);
        const fallbackVal =
            val ||
            LEGACY_ROLE_STORAGE_KEYS[key]?.map((storageKey) => localStorage.getItem(storageKey)).find(Boolean) ||
            null;
        if (!fallbackVal) return null;
        const normalizedVal = fallbackVal;
        if (normalizedVal.startsWith('{')) {
            try { return JSON.parse(normalizedVal).token; } catch { return normalizedVal; }
        }
        return normalizedVal;
    };

    const [currentPath, setCurrentPath] = useState(window.location.pathname);

    const [authData, setAuthData] = useState({
        customer: getSafeToken('customer'),
        seller: getSafeToken('seller'),
        admin: getSafeToken('admin'),
        delivery: getSafeToken('delivery'),
    });

    const currentRole = getCurrentRoleFromUrl(currentPath);
    const [user, setUser] = useState(null);
    const token = authData[currentRole];
    const [isLoading, setIsLoading] = useState(Boolean(authData[currentRole]));
    const isAuthenticated = !!token && !isTokenExpired(token);
    const bootstrappedRolesRef = useRef(new Set());

    // Sync auth tokens on custom login events or cross-tab/storage changes, and track URL path changes since Provider is mounted outside Router
    useEffect(() => {
        const syncAuthData = () => {
            setAuthData({
                customer: getSafeToken('customer'),
                seller: getSafeToken('seller'),
                admin: getSafeToken('admin'),
                delivery: getSafeToken('delivery'),
            });
        };

        const handlePathChange = () => {
            setCurrentPath(window.location.pathname);
        };

        // Custom events sent from login pages
        window.addEventListener('storage', syncAuthData);
        window.addEventListener('userAuthChanged', syncAuthData);
        window.addEventListener('restaurantAuthChanged', syncAuthData);
        window.addEventListener('adminAuthChanged', syncAuthData);
        window.addEventListener('deliveryAuthChanged', syncAuthData);
        window.addEventListener('sellerAuthChanged', syncAuthData);

        // Track navigation changes reactively
        window.addEventListener('popstate', handlePathChange);
        window.addEventListener('hashchange', handlePathChange);

        const originalPushState = window.history.pushState;
        const originalReplaceState = window.history.replaceState;

        window.history.pushState = function (...args) {
            originalPushState.apply(this, args);
            handlePathChange();
        };

        window.history.replaceState = function (...args) {
            originalReplaceState.apply(this, args);
            handlePathChange();
        };

        return () => {
            window.removeEventListener('storage', syncAuthData);
            window.removeEventListener('userAuthChanged', syncAuthData);
            window.removeEventListener('restaurantAuthChanged', syncAuthData);
            window.removeEventListener('adminAuthChanged', syncAuthData);
            window.removeEventListener('deliveryAuthChanged', syncAuthData);
            window.removeEventListener('sellerAuthChanged', syncAuthData);

            window.removeEventListener('popstate', handlePathChange);
            window.removeEventListener('hashchange', handlePathChange);

            window.history.pushState = originalPushState;
            window.history.replaceState = originalReplaceState;
        };
    }, []);

    // Fetch user profile on mount or token change.
    // Only block the UI on the first bootstrap for a role — never on silent token/profile refreshes.
    useEffect(() => {
        let cancelled = false;

        const fetchProfile = async () => {
            if (token) {
                const alreadyBootstrapped = bootstrappedRolesRef.current.has(currentRole);
                if (!alreadyBootstrapped) {
                    setIsLoading(true);
                }
                try {
                    // Use deduplicated fetch to avoid multiple simultaneous profile calls
                    const requestConfig = { ttl: 5000, contextModule: currentRole };
                    if (token) {
                        requestConfig.headers = { Authorization: `Bearer ${token}` };
                    }
                    const response = await getWithDedupe(
                        getProfileEndpoint(currentRole),
                        {},
                        requestConfig
                    );
                    if (cancelled) return;
                    const payload = extractProfilePayload(response);
                    setUser(payload);
                    useAuthStore.getState().setAuth(payload, token, currentRole);
                    bootstrappedRolesRef.current.add(currentRole);
                } catch (error) {
                    console.error('Failed to fetch profile:', error);
                    // If 401, axios interceptor will handle it
                } finally {
                    if (!cancelled) setIsLoading(false);
                }
            } else {
                setUser(null);
                bootstrappedRolesRef.current.delete(currentRole);
                setIsLoading(false);
            }
        };

        fetchProfile();
        return () => {
            cancelled = true;
        };
    }, [token, currentRole]);

    const login = (userData) => {
        const role = userData.role?.toLowerCase() || 'customer';
        const storageKey = ROLE_STORAGE_KEYS[role];

        if (storageKey && userData.token) {
            // Save ONLY the token string as requested by the user
            localStorage.setItem(storageKey, userData.token);

            setAuthData(prev => ({ ...prev, [role]: userData.token }));
            setUser(userData); // Set full data initially
            bootstrappedRolesRef.current.add(role);
            setIsLoading(false);
        } else {
            console.error('Invalid role or missing token for login:', role);
        }
    };

    const logout = () => {
        // Clear all role-specific tokens from localStorage
        Object.values(ROLE_STORAGE_KEYS).forEach(key => {
            localStorage.removeItem(key);
        });
        Object.values(LEGACY_ROLE_STORAGE_KEYS).flat().forEach(key => {
            localStorage.removeItem(key);
        });

        const path = window.location.pathname;

        // Also clear common/compat keys used by older module code.
        localStorage.removeItem('token');
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminInfo');
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        ['admin', 'seller', 'delivery', 'user', 'restaurant'].forEach((module) => {
            localStorage.removeItem(`${module}_accessToken`);
            localStorage.removeItem(`${module}_refreshToken`);
            localStorage.removeItem(`${module}_authenticated`);
            localStorage.removeItem(`${module}_user`);
        });

        // Seller onboarding draft is browser-local and must not survive logout
        // into a different phone / account.
        try {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i += 1) {
                const key = localStorage.key(i);
                if (
                    key === 'sellerOnboardingDraft' ||
                    (key && key.startsWith('sellerOnboardingDraft:v2:'))
                ) {
                    keysToRemove.push(key);
                }
            }
            keysToRemove.forEach((key) => localStorage.removeItem(key));
            sessionStorage.removeItem('sellerReonboard');
        } catch {
            // ignore storage errors
        }

        // Reset auth state for all roles to null
        setAuthData({
            customer: null,
            seller: null,
            admin: null,
            delivery: null,
        });

        // Clear the current user profile from memory
        setUser(null);
        bootstrappedRolesRef.current.clear();
        setIsLoading(false);

        // Final fallback: redirect based on current path if needed
        // (ProtectedRoute usually handles this, but explicit navigation is safer for some UI edge cases)
        if (path.startsWith('/admin')) window.location.href = MODULE_LOGIN_PATHS.admin;
        else if (path.startsWith('/seller')) window.location.href = MODULE_LOGIN_PATHS.seller;
        else if (path.startsWith('/delivery')) window.location.href = MODULE_LOGIN_PATHS.delivery;
        else window.location.href = MODULE_LOGIN_PATHS.user;
    };

    const refreshUser = useCallback(async () => {
        if (token) {
            try {
                const response = await axiosInstance.get(getProfileEndpoint(currentRole));
                const payload = extractProfilePayload(response);
                setUser(payload);
                useAuthStore.getState().setAuth(payload, token, currentRole);
                bootstrappedRolesRef.current.add(currentRole);
                return payload;
            } catch (error) {
                console.error('Failed to refresh profile:', error);
            }
        }
    }, [token, currentRole]);

    return (
        <AuthContext.Provider value={{
            user,
            token, // Added token to context
            role: currentRole,
            isAuthenticated,
            isLoading,
            authData,
            login,
            logout,
            refreshUser
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
