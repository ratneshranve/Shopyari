import { Routes, Route, Navigate, useLocation, Outlet } from 'react-router-dom'
import useAppThemeSync from '@/shared/theme/useAppThemeSync'
import { Suspense, lazy, useEffect } from 'react'
import {
  AppShellSkeleton,
  AuthPortalSkeleton,
  ContentPageSkeleton,
} from '@food/components/ui/loading-skeletons'

import ProtectedRoute from '@core/guards/ProtectedRoute'
import { ProfileProvider } from '@food/context/ProfileContext'
import RoleGuard from '@core/guards/RoleGuard'
import { AuthPageGuard } from '@core/guards/RouteGuard'
import { UserRole } from '@core/constants/roles'
import SellerAuthPage from '../modules/seller/pages/Auth'
import ModuleAccessGuard from '@/modules/common/components/ModuleAccessGuard'
import ModuleSelectionScreen from '@/modules/common/pages/ModuleSelectionScreen'
import VendorAppsScreen from '@/modules/common/pages/VendorAppsScreen'
import GlobalProfileRedirect from '@/modules/common/components/GlobalProfileRedirect'
import { useEnabledModules } from '@/modules/common/hooks/useEnabledModules'
import { getFirstEnabledModulePath } from '@/modules/common/utils/enabledModules'
import { registerWebPushForCurrentModule } from '@food/utils/firebaseMessaging'
import { SERVICE_TYPE_ROUTES, SELECT_PACKAGE_PATH, SELECT_SERVICE_PATH, MATERIAL_CHECKOUT_PATH } from '../modules/construction/user/serviceTypes'
// Home Service (Doormeets) provider session = its own provider token.
const hasServiceProviderSession = () => {
  try {
    return Boolean(localStorage.getItem('vendorAccessToken') || sessionStorage.getItem('vendorAccessToken'))
  } catch {
    return false
  }
}

const NATIVE_LAST_ROUTE_KEY = 'native_last_route'

// Lazy load the Food service module (Quick-spicy app)
const FoodApp = lazy(() => import('../modules/Food/routes'))
const AuthApp = lazy(() => import('../modules/auth/routes'))
const QuickCommerceApp = lazy(() => import('../modules/quickCommerce/routes'))
const PorterApp = lazy(() => import('../modules/porter/routes'))
const TaxiApp = lazy(() => import('../modules/taxi/routes'))
const ConstructionHome = lazy(() => import('../modules/construction/user/pages/Home'))
const ConstructionRequirementBuilder = lazy(() => import('../modules/construction/user/pages/RequirementBuilder'))
const ConstructionBudgetServiceBooking = lazy(() => import('../modules/construction/user/pages/BudgetServiceBooking'))
const ConstructionMaterialsCheckout = lazy(() => import('../modules/construction/user/pages/MaterialsCheckout'))
const ConstructionMyQuotes = lazy(() => import('../modules/construction/user/pages/MyQuotes'))
const ConstructionMySiteVisits = lazy(() => import('../modules/construction/user/pages/MySiteVisits'))
const ConstructionSiteVisitDetail = lazy(() => import('../modules/construction/user/pages/SiteVisitDetail'))
const ConstructionMyMaterialRequests = lazy(() => import('../modules/construction/user/pages/MyMaterialRequests'))
const ConstructionMaterialRequestDetail = lazy(() => import('../modules/construction/user/pages/MaterialRequestDetail'))
const ConstructionSiteQuotationDetail = lazy(() => import('../modules/construction/user/pages/SiteQuotationDetail'))
const ConstructionMyProjects = lazy(() => import('../modules/construction/user/pages/MyProjects'))
const ConstructionProjectDetail = lazy(() => import('../modules/construction/user/pages/ProjectDetail'))
const ContractorApp = lazy(() => import('../modules/construction/contractor/routes'))
// AMC: its own home and booking pages; following a booking reuses the Construction pages, which
// pick their addresses and API from the /amc prefix (see construction/user/flavor.js).
const AmcHome = lazy(() => import('../modules/amc/user/pages/AmcHome'))
const AmcBooking = lazy(() => import('../modules/amc/user/pages/AmcBooking'))

const AmcGate = ({ children }) => (
  <ModuleAccessGuard moduleKey="amc">
    <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
      {children}
    </ProtectedRoute>
  </ModuleAccessGuard>
)
const SecurityApp = lazy(() => import('../modules/security/routes'))
const SecurityScanPage = lazy(() => import('../modules/security/public/ScanPage'))
const SecurityVerifyDriver = lazy(() => import('../modules/security/public/VerifyDriver'))
const SellerApp = lazy(() => import('../modules/seller/routes'))


const FoodUserLayout = lazy(() => import('../modules/Food/components/user/UserLayout'))
const HomeServiceUserApp = lazy(() => import('../modules/homeService/HomeServiceApp').then((m) => ({ default: m.HomeServiceUserApp })))
const HomeServiceProviderApp = lazy(() => import('../modules/homeService/HomeServiceApp').then((m) => ({ default: m.HomeServiceProviderApp })))
const FoodHomePage = lazy(() => import('../modules/Food/pages/user/Home'))
const GlobalCartPage = lazy(() => import('../modules/Food/pages/user/cart/Cart'))
const GlobalCheckoutPage = lazy(() => import('../modules/Food/pages/user/cart/Checkout'))
const GlobalSelectAddressPage = lazy(() => import('../modules/Food/pages/user/cart/SelectAddress'))
const GlobalAddressSelectorPage = lazy(() => import('../modules/Food/pages/user/cart/AddressSelectorPage'))
// The single customer profile, reached from the service picker (Food keeps its own inside /food/user).
const GlobalProfilePage = lazy(() => import('../modules/common/pages/GlobalProfile'))
// The profile sub-pages read the customer through Food's ProfileProvider, which the Food layout
// used to supply; they now live outside it, so they bring their own.
const ProfileScope = ({ children }) => <ProfileProvider>{children}</ProfileProvider>
const SharedProfileEditPage = lazy(() => import('../modules/Food/pages/user/profile/EditProfile'))
const SharedProfileSupportPage = lazy(() => import('../modules/Food/pages/user/profile/Support'))
const SharedProfileCouponsPage = lazy(() => import('../modules/Food/pages/user/profile/Coupons'))
const SharedProfileAboutPage = lazy(() => import('../modules/Food/pages/user/profile/About'))
const SharedProfileTermsPage = lazy(() => import('../modules/Food/pages/user/profile/Terms'))
const SharedProfilePrivacyPage = lazy(() => import('../modules/Food/pages/user/profile/Privacy'))
const SharedProfileRefundPage = lazy(() => import('../modules/Food/pages/user/profile/Refund'))
const SharedProfileShippingPage = lazy(() => import('../modules/Food/pages/user/profile/Shipping'))
const SharedProfileCancellationPage = lazy(() => import('../modules/Food/pages/user/profile/Cancellation'))
const SharedFavoritesPage = lazy(() => import('../modules/Food/pages/user/profile/Favorites'))

const RouteAwarePageLoader = () => {
  const location = useLocation()
  const pathname = location.pathname || ''

  if (pathname.startsWith('/user/auth')) {
    return <AuthPortalSkeleton />
  }



  if (pathname.startsWith('/admin')) {
    return <ContentPageSkeleton hero={false} />
  }

  return <AppShellSkeleton />
}

const FoodAppWrapper = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <FoodApp />
    </Suspense>
  )
}

const SharedFoodHomeRoute = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <FoodUserLayout>
        <FoodHomePage />
      </FoodUserLayout>
    </Suspense>
  )
}

const DefaultUserLanding = () => {
  const location = useLocation()
  const { loading } = useEnabledModules()

  if (hasServiceProviderSession()) {
    return <Navigate to={`/service-provider/dashboard${location.search || ''}`} replace />
  }

  if (loading) {
    return <AppShellSkeleton />
  }

  return <ModuleSelectionScreen />
}

const RedirectToFood = () => {
  const location = useLocation();
  // We safely replace the exact current pathname with a /food prefixed pathname
  // This effectively catches programmatic navigation to absolute paths like '/restaurant/login'
  // and turns them into '/food/restaurant/login'
  return <Navigate to={`/food${location.pathname}${location.search}`} replace />;
};

const RedirectLegacyQuickCommerce = () => {
  const location = useLocation();
  const suffix = location.pathname
    .replace(/^\/quick-commerce(?:\/user)?/, '');
  const normalizedSuffix = suffix && suffix !== '/' ? suffix : '';
  return (
    <Navigate
      to={`/quick${normalizedSuffix}${location.search}`}
      replace
    />
  );
};

const SellerAuthEntry = () => {
  return <SellerAuthPage />
}

const SellerAppWrapper = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <ProtectedRoute>
        <RoleGuard allowedRoles={[UserRole.SELLER]}>
          <SellerApp />
        </RoleGuard>
      </ProtectedRoute>
    </Suspense>
  )
}

const AdminRouter = lazy(() => import('../modules/Food/components/admin/AdminRouter'))
const DeveloperApp = lazy(() => import('../modules/Developer/DeveloperApp'))

const AppRoutes = () => {
  const location = useLocation()
  // Admin-set per-app theme (Global Settings → Customization → App Theme).
  useAppThemeSync()

  useEffect(() => {
    // Eagerly prefetch the quick commerce routes and user app routes chunk after initial mount
    const prefetchTimeout = setTimeout(() => {
      import('../modules/quickCommerce/routes').catch(() => {});
      import('../modules/Food/routes').catch(() => {});
    }, 2000);

    return () => clearTimeout(prefetchTimeout);
  }, []);

  useEffect(() => {
    registerWebPushForCurrentModule(location.pathname).catch(() => {});
  }, [location.pathname])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const protocol = String(window.location?.protocol || '').toLowerCase()
    const userAgent = String(window.navigator?.userAgent || '').toLowerCase()
    const isNativeLikeShell =
      Boolean(window.flutter_inappwebview) ||
      Boolean(window.ReactNativeWebView) ||
      protocol === 'file:' ||
      userAgent.includes(' wv') ||
      userAgent.includes('; wv')

    if (!isNativeLikeShell) return

    const route = `${location.pathname || ''}${location.search || ''}`
    if (
      route.startsWith('/food/') ||
      route.startsWith('/admin') ||
      route === '/quick' ||
      route.startsWith('/quick/') ||
      route === '/porter' ||
      route.startsWith('/porter/') ||
      route === '/taxi' ||
      route.startsWith('/taxi/')
    ) {
      localStorage.setItem(NATIVE_LAST_ROUTE_KEY, route)
    }
  }, [location.pathname, location.search])

  return (
    <Routes>
        {/* Root lands on Module Selection Screen */}
        <Route path="/" element={<DefaultUserLanding />} />
        <Route path="/modules" element={<ModuleSelectionScreen />} />
        <Route path="/select-module" element={<ModuleSelectionScreen />} />
        {/* Partner app picker: restaurant / seller / vendor / contractor logins; their logouts land here */}
        <Route path="/all/vendorapps" element={<VendorAppsScreen />} />
        {/* The one customer profile. Outside the Food layout on purpose, so it carries no Food chrome. */}
        <Route path="/profile" element={<ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><GlobalProfilePage /></ProtectedRoute>} />
        {/* Profile sub-pages: global chrome too, so none of them sit inside the Food header and bottom bar. */}
        <Route path="/profile/edit" element={<ProfileScope><ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><SharedProfileEditPage /></ProtectedRoute></ProfileScope>} />
        <Route path="/profile/support" element={<ProfileScope><ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><SharedProfileSupportPage /></ProtectedRoute></ProfileScope>} />
        <Route path="/profile/coupons" element={<ProfileScope><ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><SharedProfileCouponsPage /></ProtectedRoute></ProfileScope>} />
        <Route path="/profile/favorites" element={<ProfileScope><ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><SharedFavoritesPage /></ProtectedRoute></ProfileScope>} />
        <Route path="/profile/about" element={<ProfileScope><SharedProfileAboutPage /></ProfileScope>} />
        <Route path="/profile/terms" element={<ProfileScope><SharedProfileTermsPage /></ProfileScope>} />
        <Route path="/profile/privacy" element={<ProfileScope><SharedProfilePrivacyPage /></ProfileScope>} />
        <Route path="/profile/refund" element={<ProfileScope><SharedProfileRefundPage /></ProfileScope>} />
        <Route path="/profile/shipping" element={<ProfileScope><SharedProfileShippingPage /></ProfileScope>} />
        <Route path="/profile/cancellation" element={<ProfileScope><SharedProfileCancellationPage /></ProfileScope>} />

        {/* Auth Module */}
        <Route
          path="/user/auth/*"
          element={
            <AuthPageGuard module="user" home="/food/user">
              <AuthApp />
            </AuthPageGuard>
          }
        />
        <Route path="/portal" element={<DefaultUserLanding />} />
        <Route path="/login" element={<Navigate to={`/user/auth/login${location.search}`} replace />} />

        {/* Food Module */}
        <Route path="/food/*" element={<FoodAppWrapper />} />

        {/* Contractor surface — its own login and screens, same app (BRD Q19).
            Outside ModuleAccessGuard on purpose: a contractor whose registration
            is mid-review must still be able to sign in and see their status even
            if the module is briefly switched off. The API still enforces the flag. */}
        <Route path="/contractor/*" element={<ContractorApp />} />

        {/* QR Security public pages — what a stranger's phone opens after scanning
            a sticker or a driver's pass. No login, no module guard, no app chrome:
            a printed sticker must always land somewhere sensible, even when the
            module is switched off (the API then answers "unavailable"). */}
        <Route path="/s/d/:token" element={<Suspense fallback={null}><SecurityVerifyDriver /></Suspense>} />
        <Route path="/s/:code" element={<Suspense fallback={null}><SecurityScanPage /></Suspense>} />

        {/* QR Security owner + driver app */}
        <Route
          path="/security/*"
          element={
            <ModuleAccessGuard moduleKey="security">
              <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                <Suspense fallback={<PageLoader />}>
                  <SecurityApp />
                </Suspense>
              </ProtectedRoute>
            </ModuleAccessGuard>
          }
        />

        {/* Public Customer Storefront Layout (Some routes inside are protected) */}
        <Route
          element={
            <Outlet />
          }
        >
          {/* Shared home entry so /food/user <-> /quick doesn't remount through different app trees */}
          <Route
            path="/food/user"
            element={
              <ModuleAccessGuard moduleKey="food">
                <SharedFoodHomeRoute />
              </ModuleAccessGuard>
            }
          />

          {/* Quick storefront landing goes directly to the quick app (own header), not the embedded food home */}
          <Route
            path="/quick"
            element={
              <ModuleAccessGuard moduleKey="quickCommerce">
                <Suspense fallback={<PageLoader />}>
                  <QuickCommerceApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />

          {/* Porter landing keeps the shared food layout (embedded Porter home via tab) */}
          <Route
            path="/porter"
            element={
              <ModuleAccessGuard moduleKey="porter">
                <SharedFoodHomeRoute />
              </ModuleAccessGuard>
            }
          />

          {/* Taxi landing keeps the shared food layout (embedded Taxi home via tab) */}
          <Route
            path="/taxi"
            element={
              <ModuleAccessGuard moduleKey="taxi">
                <SharedFoodHomeRoute />
              </ModuleAccessGuard>
            }
          />

          {/* Global shared cart */}
          <Route
            element={
              <Suspense fallback={<PageLoader />}>
                <FoodUserLayout />
              </Suspense>
            }
          >
            <Route path="/cart" element={<GlobalCartPage />} />
            <Route path="/cart/checkout" element={<ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><GlobalCheckoutPage /></ProtectedRoute>} />
            <Route path="/cart/select-address" element={<ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><GlobalSelectAddressPage /></ProtectedRoute>} />
            <Route path="/cart/address-selector" element={<ProtectedRoute requiredRole="user" loginPath="/user/auth/login"><GlobalAddressSelectorPage /></ProtectedRoute>} />
            {/* Construction (BRD C1, C2). Unlike /services, even the browse screen
                sits behind ProtectedRoute: BRD Rule 5 makes construction a protected
                service, so there is no anonymous browsing of it at all. */}
            <Route
              path="/construction"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionHome />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            {/* The three sections of the construction home screen each have their own
                address, so a section can be linked to, refreshed, and left with the back
                button. They render the same screen as /construction, told which one to open. */}
            {SERVICE_TYPE_ROUTES.map(({ id, path }) => (
              <Route
                key={id}
                path={path}
                element={
                  <ModuleAccessGuard moduleKey="construction">
                    <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                      <ConstructionHome serviceType={id} />
                    </ProtectedRoute>
                  </ModuleAccessGuard>
                }
              />
            ))}
            <Route
              path={`${SELECT_PACKAGE_PATH}/:packageId?`}
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionRequirementBuilder />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path={`${SELECT_SERVICE_PATH}/:serviceId`}
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionBudgetServiceBooking />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path={MATERIAL_CHECKOUT_PATH}
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMaterialsCheckout />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/site-visits"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMySiteVisits />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/material-requests"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMyMaterialRequests />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/material-requests/:id"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMaterialRequestDetail />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/quotations/visit/:id"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionSiteQuotationDetail />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/site-visits/:id"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionSiteVisitDetail />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/quotations"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMyQuotes />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            {/* Projects and staged payment (BRD C14-C17, C21-C23). Real money
                moves on these screens, so they carry the same guards as the
                rest of the module - never looser. */}
            <Route
              path="/construction/projects"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionMyProjects />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/projects/:id"
              element={
                <ModuleAccessGuard moduleKey="construction">
                  <ProtectedRoute requiredRole="user" loginPath="/user/auth/login">
                    <ConstructionProjectDetail />
                  </ProtectedRoute>
                </ModuleAccessGuard>
              }
            />
            <Route
              path="/construction/profile"
              element={<GlobalProfileRedirect source="construction" />}
            />

            {/* AMC (yearly home maintenance plans). Protected like Construction: it takes
                payments and sends people into homes, so there is no anonymous browsing. */}
            <Route path="/amc" element={<AmcGate><AmcHome /></AmcGate>} />
            <Route path="/amc/book/:packageId" element={<AmcGate><AmcBooking /></AmcGate>} />
            <Route path="/amc/visits" element={<AmcGate><ConstructionMySiteVisits /></AmcGate>} />
            <Route path="/amc/visits/:id" element={<AmcGate><ConstructionSiteVisitDetail /></AmcGate>} />
            <Route path="/amc/quotes" element={<AmcGate><ConstructionMyQuotes /></AmcGate>} />
            <Route path="/amc/quotes/:id" element={<AmcGate><ConstructionSiteQuotationDetail /></AmcGate>} />
            <Route path="/amc/projects" element={<AmcGate><ConstructionMyProjects /></AmcGate>} />
            <Route path="/amc/projects/:id" element={<AmcGate><ConstructionProjectDetail /></AmcGate>} />
            <Route path="/amc/profile" element={<GlobalProfileRedirect source="amc" />} />
          </Route>

          {/* Home Service (Doormeets) — customer app */}
          <Route
            path="/services/*"
            element={
              <ModuleAccessGuard moduleKey="serviceProvider">
                <Suspense fallback={<PageLoader />}>
                  <HomeServiceUserApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />

          {/* Quick storefront */}
          <Route
            path="/quick/*"
            element={
              <ModuleAccessGuard moduleKey="quickCommerce">
                <Suspense fallback={<PageLoader />}>
                  <QuickCommerceApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />
          <Route path="/quick-commerce/*" element={<RedirectLegacyQuickCommerce />} />
          <Route path="/qc/*" element={<Navigate to="/quick" replace />} />

          {/* Porter storefront (parcel delivery booking flow) */}
          <Route
            path="/porter/*"
            element={
              <ModuleAccessGuard moduleKey="porter">
                <Suspense fallback={<PageLoader />}>
                  <PorterApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />

          {/* Taxi storefront */}
          <Route
            path="/taxi/*"
            element={
              <ModuleAccessGuard moduleKey="taxi">
                <Suspense fallback={<PageLoader />}>
                  <TaxiApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />

          {/* Service Provider — provider-facing dashboard (own sidebar shell, nested for consistent chrome like Bike Rent Vendor) */}
          <Route
            path="/service-provider/*"
            element={
              <ModuleAccessGuard moduleKey="serviceProvider">
                <Suspense fallback={<PageLoader />}>
                  <HomeServiceProviderApp />
                </Suspense>
              </ModuleAccessGuard>
            }
          />

          {/* Dynamic intercept redirects for bare paths (accessed programmatically) */}
          <Route path="/user/*" element={<RedirectToFood />} />
          <Route path="/restaurant/*" element={<RedirectToFood />} />
          <Route path="/delivery/*" element={<RedirectToFood />} />
          <Route path="/usermain/*" element={<RedirectToFood />} />
          <Route path="/profile/*" element={<Navigate to="/profile" replace />} />
          <Route path="/orders/*" element={<RedirectToFood />} />
        </Route>

        {/* Seller Module */}
        <Route path="/seller" element={<SellerAppWrapper />} />
        {/* Seller auth — redirect to /seller if already logged in */}
        <Route
          path="/seller/auth"
          element={
            <AuthPageGuard module="seller" home="/seller">
              <SellerAuthEntry />
            </AuthPageGuard>
          }
        />
        <Route path="/seller/*" element={<SellerAppWrapper />} />

        {/* Global Admin Portal - wrap lazy router in Suspense to avoid blank/crash on direct admin URLs */}
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<PageLoader />}>
              <AdminRouter />
            </Suspense>
          }
        />

        {/* Developer panel: its own sign-in and session (Backend core/developer) */}
        <Route
          path="/developer/*"
          element={
            <Suspense fallback={<PageLoader />}>
              <DeveloperApp />
            </Suspense>
          }
        />

        {/* RoleGuard redirects here on a role mismatch — without this route it 404s into the catch-all below */}
        <Route
          path="/unauthorized"
          element={<div className="flex h-screen items-center justify-center font-outfit">Unauthorized Access</div>}
        />

        {/* Fallback 404 */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
  )
}

const PageLoader = () => <RouteAwarePageLoader />

export default AppRoutes
