import { Routes, Route, Navigate } from 'react-router-dom'
import OwnerLayout from './components/OwnerLayout.jsx'
import OwnerAuth from './pages/Auth.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Villas from './pages/Villas.jsx'
import VillaForm from './pages/VillaForm.jsx'
import CalendarPage from './pages/CalendarPage.jsx'
import CalendarSyncPage, { CalendarExportPage, CalendarImportPage } from './pages/CalendarSyncPage.jsx'
import Bookings from './pages/Bookings.jsx'
import BookingPage from './pages/BookingPage.jsx'
import CheckInOut from './pages/CheckInOut.jsx'
import AddOnOrders from './pages/AddOnOrders.jsx'
import Wallet from './pages/Wallet.jsx'
import Reviews from './pages/Reviews.jsx'
import Notifications from './pages/Notifications.jsx'
import Messages from './pages/Messages.jsx'
import MessageThread from './pages/MessageThread.jsx'
import Profile from './pages/Profile.jsx'
import KycPage from './pages/KycPage.jsx'
import AddressPage from './pages/AddressPage.jsx'
import SignaturePage from './pages/SignaturePage.jsx'
import SupportPage from './pages/SupportPage.jsx'
import AboutPage from './pages/AboutPage.jsx'
import ContentPage from '@hotelapp/modules/user/pages/Content/ContentPage.jsx'

// Villa owner panel, mounted at /hotel
export default function HotelRoutes() {
  return (
    <Routes>
      {/* Sign-in is the shared vendor login; new partners register here */}
      <Route path="login" element={<Navigate to="/vendor/login?role=hotel" replace />} />
      <Route path="signup" element={<OwnerAuth />} />
      <Route path="privacy-policy" element={<ContentPage pageKey="privacy_hotel" portal="hotel" />} />
      <Route path="privacy" element={<ContentPage pageKey="privacy_hotel" portal="hotel" />} />
      <Route path="terms" element={<ContentPage pageKey="terms_hotel" portal="hotel" />} />
      <Route element={<OwnerLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="villas" element={<Villas />} />
        <Route path="villas/new" element={<VillaForm />} />
        <Route path="villas/:id" element={<VillaForm />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="calendar-sync" element={<CalendarSyncPage />} />
        <Route path="calendar-sync/import" element={<CalendarImportPage />} />
        <Route path="calendar-sync/export" element={<CalendarExportPage />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="bookings/:id" element={<BookingPage />} />
        <Route path="checkin" element={<CheckInOut />} />
        <Route path="add-ons" element={<AddOnOrders />} />
        <Route path="earnings" element={<Navigate to="/hotel-partner/wallet?tab=earnings" replace />} />
        <Route path="wallet" element={<Wallet />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="messages" element={<Messages />} />
        <Route path="messages/:id" element={<MessageThread />} />
        <Route path="profile" element={<Profile />} />
        <Route path="kyc" element={<KycPage />} />
        <Route path="address" element={<AddressPage />} />
        <Route path="signature" element={<SignaturePage />} />
        <Route path="support" element={<SupportPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<Navigate to="/hotel-partner" replace />} />
      </Route>
    </Routes>
  )
}
