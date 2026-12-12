import { Routes, Route, Navigate } from "react-router-dom"
import Dashboard from "./pages/Dashboard.jsx"
import ListPage from "./pages/ListPage.jsx"
import BusinessSetup from "./pages/BusinessSetup.jsx"
import LegalPage from "./pages/content/LegalPage.jsx"
import BroadcastNotification from "./pages/settings/BroadcastNotification.jsx"
import PartnerSignups from "./pages/settings/ToggleManagement.jsx"
import ReportPage from "./components/reports/ReportPage.jsx"
import DailySales from "./pages/reports/DailySales.jsx"
import ReportGroupPage from "./pages/reports/ReportGroupPage.jsx"
import { reportConfigs } from "./pages/reports/reportConfigs.jsx"
import { listConfigs } from "./constants/pageConfigs.js"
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
  { id: "user", label: "Guest", key: "terms" },
  { id: "hotel", label: "Hotel Partner", key: "terms_hotel" },
]
const PRIVACY_ROLES = [
  { id: "user", label: "Guest", key: "privacy" },
  { id: "hotel", label: "Hotel Partner", key: "privacy_hotel" },
]

// Pages Shopyari already manages for every module, so the hotel section does not repeat them:
// module on/off (Global Settings > Modules), sub admins (Employees & Roles), admin profile, brand/logo,
// environment and developer tools (developer panel), and the OviStays sign-in screens (Shopyari signs everyone in).
const SHARED_ELSEWHERE = new Set(["sub-admins"])
const OLD_REPORT_PATHS = ["transactions", "admin-earnings", "tax", "hotels", "hotel-payouts", "customers", "feedback"]

/**
 * Zomzo Hotel admin pages, mounted at /admin/hotel inside Shopyari's admin layout (shared sidebar, navbar and
 * module switcher), the same way Food, Quick, Taxi and Security are. The sidebar menu is hotelAdminSidebarMenu.js.
 */
export default function HotelAdminPages() {
  return (
    <Routes>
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
      <Route path="broadcast-notification" element={<BroadcastNotification />} />
      <Route path="partner-signups" element={<PartnerSignups />} />
      <Route path="toggle-management" element={<Navigate to="/admin/hotel/partner-signups" replace />} />

      <Route path="reports" element={<Navigate to="/admin/hotel/reports/overview" replace />} />
      <Route path="reports/overview" element={<DailySales />} />
      <Route path="reports/daily-sales" element={<DailySales />} />
      <Route path="reports/payments" element={<ReportGroupPage group="payments" />} />
      <Route path="reports/partners" element={<ReportGroupPage group="partners" />} />
      <Route path="reports/customers-reviews" element={<ReportGroupPage group="customers" />} />
      <Route path="reports/transactions" element={<ReportGroupPage group="payments" />} />
      <Route path="reports/admin-earnings" element={<Navigate to="/admin/hotel/reports/transactions?tab=admin-earnings" replace />} />
      <Route path="reports/tax" element={<Navigate to="/admin/hotel/reports/transactions?tab=tax" replace />} />
      <Route path="reports/hotels" element={<ReportGroupPage group="partners" />} />
      <Route path="reports/hotel-payouts" element={<Navigate to="/admin/hotel/reports/hotels?tab=hotel-payouts" replace />} />
      <Route path="reports/customers" element={<ReportGroupPage group="customers" />} />
      <Route path="reports/feedback" element={<Navigate to="/admin/hotel/reports/customers?tab=feedback" replace />} />
      {Object.entries(reportConfigs).filter(([path]) => !OLD_REPORT_PATHS.includes(path)).map(([path, config]) => (
        <Route key={path} path={`reports/${path}`} element={<ReportPage key={path} config={config} />} />
      ))}

      <Route path="pages-social-media/terms" element={<LegalPage title="Terms and Conditions" description="Terms for hotel guests and for Hotel Partners" roles={ROLES} pageKey="terms" />} />
      <Route path="pages-social-media/privacy" element={<LegalPage title="Privacy Policy" description="Privacy policy for hotel guests and for Hotel Partners" roles={PRIVACY_ROLES} pageKey="privacy" />} />
      <Route path="pages-social-media/refund" element={<LegalPage title="Refund Policy" description="Refund policy for hotel bookings" pageKey="refund" />} />
      <Route path="pages-social-media/cancellation" element={<LegalPage title="Cancellation Policy" description="Cancellation policy for hotel bookings" pageKey="cancellation" />} />

      {Object.entries(listConfigs).filter(([path]) => !SHARED_ELSEWHERE.has(path)).map(([path, config]) => (
        <Route key={path} path={path} element={<ListPage key={path} config={config} />} />
      ))}

      <Route path="*" element={<Navigate to="/admin/hotel" replace />} />
    </Routes>
  )
}
