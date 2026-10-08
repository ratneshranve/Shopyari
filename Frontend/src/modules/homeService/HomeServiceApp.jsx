/* eslint-disable react-refresh/only-export-components */
/**
 * Home Service (ported Doormeets app) — SMSPRO entry points.
 *
 *   <HomeServiceUserApp />      mounted at /services/*            (customer, SMSPRO login)
 *   <HomeServiceProviderApp />  mounted at /service-provider/*    (service provider, own OTP login)
 *   <HomeServiceAdminApp />     mounted at /admin/home-service/* (inside SMSPRO's admin layout)
 *
 * Each wraps the module's own providers (socket, cart, language, zone) and toast host, and
 * loads the module's scoped stylesheet. Nothing here is global to the rest of SMSPRO.
 */
import { Suspense, lazy, useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import 'swiper/css';
import 'swiper/css/pagination';
import './styles/home-service.css';
import { SocketProvider } from './context/SocketContext';
import { CartProvider } from './context/CartContext';
import { CityProvider } from './context/CityContext';
import { LanguageProvider } from './context/LanguageContext';
import { initializePushNotifications, setupForegroundNotificationHandler } from './services/pushNotificationService';

const UserRoutes = lazy(() => import('./modules/user/routes'));
const ProviderRoutes = lazy(() => import('./modules/vendor/routes'));
const AdminRoutes = lazy(() => import('./modules/admin/routes'));

function Loader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-orange-500/20 border-t-orange-500" />
    </div>
  );
}

/** The Doormeets UI is designed on a 15px root font size; apply it only while Home Service is open. */
function useHomeServiceRootFont() {
  useEffect(() => {
    const html = document.documentElement;
    const previous = html.style.fontSize;
    html.style.fontSize = window.matchMedia('(min-width: 768px)').matches ? '14px' : '15px';
    return () => {
      html.style.fontSize = previous;
    };
  }, []);
}

function ToastHost() {
  return (
    <Toaster
      position="top-center"
      containerStyle={{ zIndex: 999999 }}
      toastOptions={{
        duration: 2000,
        style: { background: '#333', color: '#fff', borderRadius: '10px', padding: '12px 20px' },
        success: { duration: 1200 },
      }}
    />
  );
}

function Shell({ children, withCart = true, withPush = false }) {
  useHomeServiceRootFont();

  useEffect(() => {
    if (!withPush) return undefined;
    initializePushNotifications();
    setupForegroundNotificationHandler(() => {
      ['vendorJobsUpdated', 'vendorStatsUpdated', 'userBookingsUpdated', 'appNotificationReceived'].forEach((name) =>
        window.dispatchEvent(new Event(name)),
      );
    });
    return undefined;
  }, [withPush]);

  const content = withCart ? <CartProvider>{children}</CartProvider> : children;
  return (
    <LanguageProvider>
      <SocketProvider>
        <CityProvider>
          {content}
          <ToastHost />
        </CityProvider>
      </SocketProvider>
    </LanguageProvider>
  );
}

export function HomeServiceUserApp() {
  return (
    <Shell>
      <div className="hs-root hs-user">
        <Suspense fallback={<Loader />}>
          <UserRoutes />
        </Suspense>
      </div>
    </Shell>
  );
}

export function HomeServiceProviderApp() {
  return (
    <Shell withCart={false} withPush>
      <div className="hs-root hs-provider">
        <Suspense fallback={<Loader />}>
          <ProviderRoutes />
        </Suspense>
      </div>
    </Shell>
  );
}

export function HomeServiceAdminApp() {
  return (
    <Shell withCart={false}>
      <Suspense fallback={<Loader />}>
        <AdminRoutes />
      </Suspense>
    </Shell>
  );
}

export default HomeServiceUserApp;
