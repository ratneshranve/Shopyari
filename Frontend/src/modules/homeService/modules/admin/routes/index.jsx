import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from '../../../lib/router';
import AdminLayout from '../components/layout/AdminLayout';
import ProtectedRoute from '../../../components/auth/ProtectedRoute';
import PublicRoute from '../../../components/auth/PublicRoute';
import SuperAdminRoute from '../components/auth/SuperAdminRoute';
import useAppNotifications from '../../../hooks/useAppNotifications.jsx';
import LogoLoader from '../../../components/common/LogoLoader';

// Login page (not lazy loaded for faster initial access)
import Login from '../pages/login';

// Lazy load admin pages for code splitting
const Workers = lazy(() => import('../pages/Workers'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Settings = lazy(() => import('../pages/Settings'));
// Sections relocated out of the Settings page's card-grid into their own sidebar entries — see
// adminMenu.json. Each is an exact lift of that view's old JSX/state/handlers.
const FinancialInfo = lazy(() => import('../pages/Settings/FinancialInfo'));
const CreditPackagesPage = lazy(() => import('../pages/Settings/CreditPackagesPage'));
const LevelSettings = lazy(() => import('../pages/Settings/LevelSettings'));
const UserTicketsSettings = lazy(() => import('../pages/Settings/UserTicketsSettings'));
const DeletedAccountsPage = lazy(() => import('../pages/Settings/DeletedAccountsPage'));
const AboutPageSettings = lazy(() => import('../pages/Settings/AboutPageSettings'));
const CancellationPolicySettings = lazy(() => import('../pages/Settings/CancellationPolicySettings'));
const PrivacySettings = lazy(() => import('../pages/Settings/PrivacySettings'));
const UserCategories = lazy(() => import('../pages/UserCategories'));
const Users = lazy(() => import('../pages/Users'));
const Vendors = lazy(() => import('../pages/Vendors'));
<<<<<<< HEAD
const ZoneSetup = lazy(() => import('../pages/Zones/ZoneSetup'));
const AddZone = lazy(() => import('../pages/Zones/AddZone'));
const ViewZone = lazy(() => import('../pages/Zones/ViewZone'));
=======
const VendorsZone = lazy(() => import('../pages/VendorsZone'));
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
const CoverageHeatmap = lazy(() => import('../pages/Heatmap'));
const Bookings = lazy(() => import('../pages/Bookings'));
const BookingDetails = lazy(() => import('../pages/Bookings/BookingDetails'));
const BookingManage = lazy(() => import('../pages/Bookings/BookingManage'));
const AdminCreateSelfBooking = lazy(() => import('../pages/Bookings/AdminCreateSelfBooking'));
const AdminCreateSelfCart = lazy(() => import('../pages/Bookings/AdminCreateSelfCart'));
const AdminCreateSelfCheckout = lazy(() => import('../pages/Bookings/AdminCreateSelfCheckout'));
const AdminAssignWorker = lazy(() => import('../pages/Bookings/AdminAssignWorker'));
const BookingTracking = lazy(() => import('../pages/Bookings/Tracking'));
const BookingNotifications = lazy(() => import('../pages/Bookings/BookingNotifications'));
const InstantBookingSettings = lazy(() => import('../pages/Bookings/InstantBookingSettings'));
const BookingReassignments = lazy(() => import('../pages/Bookings/Reassignments'));
const Payments = lazy(() => import('../pages/Payments'));
const Reports = lazy(() => import('../pages/Reports'));
const Notifications = lazy(() => import('../pages/Notifications'));
const AdminSupport = lazy(() => import('../pages/Support/index'));
const HelpCategories = lazy(() => import('../pages/HelpCategories'));
const SOSAlerts = lazy(() => import('../pages/SOSAlerts'));
const OfferBanners = lazy(() => import('../pages/OfferBanners'));
const Plans = lazy(() => import('../pages/Plans/Plans'));
const Settlements = lazy(() => import('../pages/Settlements'));
const Reviews = lazy(() => import('../pages/Reviews'));
const VendorSubscriptionManagement = lazy(() => import('../pages/VendorSubscriptions/SubscriptionManagement'));
const Training = lazy(() => import('../pages/Training'));
const VendorRequests = lazy(() => import('../pages/VendorRequests'));
const VendorOfflineRequests = lazy(() => import('../pages/VendorOfflineRequests'));
const AdminManagement = lazy(() => import('../pages/AdminManagement'));
const Commission = lazy(() => import('../pages/Commission'));
const PromoManagement = lazy(() => import('../pages/PromoManagement'));
const VoucherManagement = lazy(() => import('../pages/VoucherManagement'));
const PackageBased = lazy(() => import('../pages/PackageBased'));
const PaintBrandsPage = lazy(() => import('../pages/Painting/PaintBrandsPage'));
const PaintProductsPage = lazy(() => import('../pages/Painting/PaintProductsPage'));
const PaintingConfigPage = lazy(() => import('../pages/Painting/PaintingConfigPage'));
const VendorWallets = lazy(() => import('../pages/VendorWallets'));
const ShopOwners = lazy(() => import('../pages/ShopOwners/index'));
const WebsiteManagement = lazy(() => import('../pages/WebsiteManagement'));
const VendorDashboardManager = lazy(() => import('../pages/VendorDashboard'));
const DeveloperSettings = lazy(() => import('../pages/DeveloperSettings'));




// Loading fallback component
const LoadingFallback = () => (
  <LogoLoader />
);

const AdminRoutes = () => {
  // Enable global notifications for admin
  // Global notifications are now handled by SocketProvider at App level
  // useAppNotifications('admin');

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        {/* Login route - outside of layout (public) */}

        {/* Protected routes - inside layout */}
        <Route path="/" element={
          <ProtectedRoute userType="admin">
            <AdminLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="users/*" element={<Users />} />
          <Route path="vendors/*" element={<Vendors />} />
<<<<<<< HEAD
          <Route path="zone" element={<ZoneSetup />} />
          <Route path="zone/add" element={<AddZone />} />
          <Route path="zone/edit/:id" element={<AddZone />} />
          <Route path="zone/view/:id" element={<ViewZone />} />
          <Route path="vendors-zone" element={<Navigate to="/admin/zone" replace />} />
=======
          <Route path="zone" element={<VendorsZone />} />
          <Route path="vendors-zone" element={<VendorsZone />} />
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
          <Route path="heatmap" element={<CoverageHeatmap />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="bookings/reassignments" element={<BookingReassignments />} />
          <Route path="bookings/tracking" element={<BookingTracking />} />
          <Route path="bookings/notifications" element={<BookingNotifications />} />
          <Route path="bookings/create-self" element={<AdminCreateSelfBooking />} />
          <Route path="bookings/create-self/cart" element={<AdminCreateSelfCart />} />
          <Route path="bookings/create-self/checkout" element={<AdminCreateSelfCheckout />} />
          <Route path="bookings/instant" element={<InstantBookingSettings />} />
          <Route path="bookings/:id/manage" element={<BookingManage />} />
          <Route path="bookings/:id" element={<BookingDetails />} />
          <Route path="user-categories/*" element={<UserCategories />} />
          <Route path="payments/*" element={<Payments />} />
          <Route path="reports/*" element={<Reports />} />
          <Route path="notifications/*" element={<Notifications />} />
          <Route path="reviews" element={<Reviews />} />
          <Route path="settlements/*" element={<Settlements />} />
          <Route path="settings/*" element={<Settings />} />
          {/* Static segments rank above the "settings/*" wildcard above regardless of
              declaration order (React Router v6), so these always win for their own paths. */}
          <Route path="settings/financial" element={<SuperAdminRoute permissionKey="view_financial_info"><FinancialInfo /></SuperAdminRoute>} />
          <Route path="settings/about" element={<SuperAdminRoute permissionKey="manage_about_page"><AboutPageSettings /></SuperAdminRoute>} />
          <Route path="settings/cancellation-policy" element={<SuperAdminRoute permissionKey="manage_cancellation_policy"><CancellationPolicySettings /></SuperAdminRoute>} />
          <Route path="settings/privacy" element={<SuperAdminRoute permissionKey="manage_privacy_policy"><PrivacySettings /></SuperAdminRoute>} />
          <Route path="offer-banners" element={<OfferBanners />} />
          <Route path="vendor-requests" element={<VendorRequests />} />
<<<<<<< HEAD
          <Route path="provider-offline-requests" element={<VendorOfflineRequests />} />
          <Route path="vendor-offline-requests" element={<Navigate to="/admin/provider-offline-requests" replace />} />
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
          <Route path="promos" element={<PromoManagement />} />

          <Route path="commission" element={<Commission />} />
          <Route path="vendor-wallets" element={<VendorWallets />} />
          <Route path="vendor-dashboard" element={<VendorDashboardManager />} />
          {/* Approval Dashboard was a duplicate of Admin Management's "Pending Proposals" tab —
              consolidated into one place. Redirect any old bookmarks/links there. */}
        </Route>
      </Routes>
    </Suspense>
  );
};

export default AdminRoutes;

