import { Routes, Route, Navigate } from "react-router-dom"
import { ShopyariAdminLogin } from '@hotelapp/ShopyariLogin.jsx'
import ProtectedRoute from "./components/ProtectedRoute.jsx"
import AdminLayout from "./components/AdminLayout.jsx"
import Login from "./pages/Login.jsx"
import Dashboard from "./pages/Dashboard.jsx"
import ListPage from "./pages/ListPage.jsx"
import FormPage from "./pages/FormPage.jsx"
import BusinessSetup from "./pages/BusinessSetup.jsx"
import LegalPage from "./pages/content/LegalPage.jsx"
import AboutUs from "./pages/content/AboutUs.jsx"
import SocialMedia from "./pages/content/SocialMedia.jsx"
import BroadcastNotification from "./pages/settings/BroadcastNotification.jsx"
import ToggleManagement from "./pages/settings/ToggleManagement.jsx"
import ReportPage from "./components/reports/ReportPage.jsx"
import DailySales from "./pages/reports/DailySales.jsx"
import ReportGroupPage from "./pages/reports/ReportGroupPage.jsx"
import { reportConfigs } from "./pages/reports/reportConfigs.jsx"
import EnvManagements from "./pages/developer/EnvManagements.jsx"
import ImageSetting from "./pages/developer/ImageSetting.jsx"
import DeveloperSettings from "./pages/developer/DeveloperSettings.jsx"
import { listConfigs, formConfigs } from "./constants/pageConfigs.js"
import HomeDesign from "./pages/HomeDesign.jsx"
import HotelDetailsEdit from "./pages/HotelDetailsEdit.jsx"
import Withdrawals from "./pages/Withdrawals.jsx"
import Commission from "./pages/Commission.jsx"
import AddOnOrders from "./pages/AddOnOrders.jsx"
import Owners from "./pages/marketplace/Owners.jsx"
import VillaApprovals from "./pages/marketplace/VillaApprovals.jsx"
import AddVilla from "./pages/marketplace/AddVilla.jsx"
import BookingRules from "./pages/marketplace/BookingRules.jsx"

// Terms and privacy have one version per audience
const ROLES = [
  { id: "user", label: "User", key: "terms" },
  { id: "hotel", label: "Villa", key: "terms_hotel" },
]
const PRIVACY_ROLES = [
  { id: "user", label: "User", key: "privacy" },
  { id: "hotel", label: "Villa", key: "privacy_hotel" },
]

// Every sidebar path is registered from its config. `key` resets page state when switching pages.
export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="login" element={<ShopyariAdminLogin />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route element={<ProtectedRoute byPath />}>
          <Route index element={<Dashboard />} />
          <Route path="settings" element={<BusinessSetup />} />
          <Route path="home-management/home-page" element={<HomeDesign />} />
          <Route path="hotels/:id/details" element={<HotelDetailsEdit />} />
          <Route path="withdrawals" element={<Withdrawals />} />
          <Route path="commission" element={<Commission />} />
          <Route path="addon-orders" element={<AddOnOrders />} />
          <Route path="hotels/approvals" element={<VillaApprovals />} />
          <Route path="hotels/add" element={<AddVilla />} />
          <Route path="owners" element={<Owners />} />
          <Route path="booking-rules" element={<BookingRules />} />
          <Route path="reports/overview" element={<DailySales />} />
          <Route path="reports/daily-sales" element={<DailySales />} />
          <Route path="reports/payments" element={<ReportGroupPage group="payments" />} />
          <Route path="reports/partners" element={<ReportGroupPage group="partners" />} />
          <Route path="reports/customers-reviews" element={<ReportGroupPage group="customers" />} />
          {/* Keep old report URLs working while the sidebar uses the simpler grouped pages. */}
          <Route path="reports/transactions" element={<ReportGroupPage group="payments" />} />
          <Route path="reports/admin-earnings" element={<Navigate to="/admin/hotel/reports/transactions?tab=admin-earnings" replace />} />
          <Route path="reports/tax" element={<Navigate to="/admin/hotel/reports/transactions?tab=tax" replace />} />
          <Route path="reports/hotels" element={<ReportGroupPage group="partners" />} />
          <Route path="reports/hotel-payouts" element={<Navigate to="/admin/hotel/reports/hotels?tab=hotel-payouts" replace />} />
          <Route path="reports/customers" element={<ReportGroupPage group="customers" />} />
          <Route path="reports/feedback" element={<Navigate to="/admin/hotel/reports/customers?tab=feedback" replace />} />
          {Object.entries(reportConfigs).filter(([path]) => !['transactions', 'admin-earnings', 'tax', 'hotels', 'hotel-payouts', 'customers', 'feedback'].includes(path)).map(([path, config]) => (
            <Route key={path} path={`reports/${path}`} element={<ReportPage key={path} config={config} />} />
          ))}
          <Route path="reports" element={<Navigate to="/admin/hotel/reports/overview" replace />} />
          <Route path="broadcast-notification" element={<BroadcastNotification />} />
          
          <Route path="pages-social-media/about" element={<AboutUs />} />
          <Route path="pages-social-media/terms" element={<LegalPage title="Terms and Conditions" description="Manage Terms and Conditions content for guests and villas" roles={ROLES} pageKey="terms" />} />
          <Route path="pages-social-media/privacy" element={<LegalPage title="Privacy Policy" description="Manage Privacy Policy content for guests and villas" roles={PRIVACY_ROLES} pageKey="privacy" />} />
          <Route path="pages-social-media/refund" element={<LegalPage title="Refund Policy" description="Manage your Refund Policy content" pageKey="refund" />} />
          <Route path="pages-social-media/cancellation" element={<LegalPage title="Cancellation Policy" description="Manage your Cancellation Policy content" pageKey="cancellation" />} />
          <Route path="pages-social-media/social" element={<SocialMedia />} />
          {Object.entries(listConfigs).filter(([path]) => path !== "sub-admins").map(([path, config]) => (
            <Route key={path} path={path} element={<ListPage key={path} config={config} />} />
          ))}
          {Object.entries(formConfigs).map(([path, config]) => (
            <Route key={path} path={path} element={<FormPage key={path} config={config} />} />
          ))}
          <Route element={<ProtectedRoute superAdminOnly />}>
            {listConfigs["sub-admins"] && (
              <Route path="sub-admins" element={<ListPage config={listConfigs["sub-admins"]} />} />
            )}
            <Route path="toggle-management" element={<ToggleManagement />} />
            <Route path="developer/env"element={<EnvManagements />} />
            <Route path="developer/image-setting" element={<ImageSetting />} />
            <Route path="developer/settings" element={<DeveloperSettings />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin/hotel" replace />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}
