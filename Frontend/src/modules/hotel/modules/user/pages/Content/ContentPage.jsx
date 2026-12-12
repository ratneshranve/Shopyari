import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import { HomeNavbar, BottomNav } from '../../components/home/HomeNav.jsx'
import { C } from '../../components/home/homeUi.jsx'
import { LiveRefundPolicy } from '@hotelapp/shared/components/RefundPolicy.jsx'

const ALLOWED = ['terms', 'terms_hotel', 'privacy', 'privacy_hotel', 'refund', 'cancellation']

function DefaultPrivacyPolicy() {
  return (
    <div className="legal-preview text-sm lg:text-base space-y-3">
      <p className="text-xs text-slate-500">Last updated: November 2026</p>
      <p>
        Welcome to <strong>Zomzo Hotel</strong>. Your privacy is important to us. This Privacy Policy explains how Zomzo Hotel
        collects, uses, stores, and protects your personal information when you use our mobile application, website,
        and villa booking services.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account Information:</strong> Name, phone number, email address, and profile details you provide during registration or booking.</li>
        <li><strong>Booking &amp; Guest Details:</strong> Check-in/check-out dates, villa preferences, number of guests, saved guest names, and special requests.</li>
        <li><strong>Payment Information:</strong> Transaction references and payment status processed securely through our third-party payment partners (we do not store full card or UPI credentials on our servers).</li>
        <li><strong>Location &amp; Device Data:</strong> Approximate location (when permitted) to show nearby villas, along with basic device/browser data and notification tokens for booking alerts.</li>
      </ul>

      <h2>2. How We Use Your Information</h2>
      <ul>
        <li>To process and confirm your villa bookings, cancellations, and refunds.</li>
        <li>To send booking updates, OTP verification codes, check-in details, and customer support responses.</li>
        <li>To share necessary guest arrival details (such as guest name, count, and contact info) with the respective property host/caretaker for check-in.</li>
        <li>To improve app performance, prevent fraud, and comply with legal obligations.</li>
      </ul>

      <h2>3. Data Sharing &amp; Third-Party Services</h2>
      <p>
        We do not sell your personal information. We only share relevant information with verified villa hosts for
        fulfilling your stay, payment gateways for processing transactions, and service providers (such as SMS/push
        notification and map providers) strictly required to operate Zomzo Hotel.
      </p>

      <h2>4. Data Security &amp; Retention</h2>
      <p>
        We use industry-standard encryption (HTTPS/TLS) and access controls to safeguard your data. Your account and
        booking records are retained as long as your account is active or as required by applicable tax and legal regulations.
      </p>

      <h2>5. Your Rights &amp; Account Deletion</h2>
      <p>
        You can view, update, or request deletion of your personal information at any time from your Profile settings or
        by contacting our support team through the app&apos;s Help &amp; Support section.
      </p>

      <h2>6. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy from time to time. Any updates will be published on this public page with the
        revised effective date.
      </p>

      <h2>7. Contact Us</h2>
      <p>
        If you have questions or concerns about this Privacy Policy or your personal data, please reach out via the{' '}
        <Link to="/hotel/support" className="text-[#003B97] font-semibold underline">Help &amp; Support</Link> page.
      </p>
    </div>
  )
}

// Terms, privacy, refund and cancellation text written in Admin > Pages & Social Media.
// The server escapes the text before turning it into HTML, so it is safe to render as is.
export default function ContentPage({ pageKey, portal = 'user' }) {
  const params = useParams()
  const key = pageKey || params.key
  const navigate = useNavigate()
  const [page, setPage] = useState(null)
  const [missing, setMissing] = useState(!ALLOWED.includes(key))
  const isHotel = portal === 'hotel'

  useEffect(() => {
    if (!ALLOWED.includes(key)) {
      setMissing(true)
      return
    }
    let alive = true
    setPage(null)
    setMissing(false)
    api.get(`/pages/${key}`)
      .then((res) => alive && setPage(res.data.data))
      .catch(() => {
        if (!alive) return
        if (key === 'privacy' || key === 'privacy_hotel') setPage({ key, title: 'Privacy Policy', html: '' })
        else setMissing(true)
      })
    return () => { alive = false }
  }, [key])

  const fallbackHome = isHotel ? '/hotel-partner/profile' : '/hotel'
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(fallbackHome))

  return (
    <div className={`min-h-screen antialiased ${isHotel ? 'bg-slate-50 text-slate-900 pb-12' : 'pb-24 md:pb-0'}`} style={isHotel ? undefined : { background: C.cream, color: C.ink }}>
      {!isHotel && <HomeNavbar />}
      <main className={`max-w-[860px] mx-auto px-4 md:px-6 ${isHotel ? 'pt-6 md:pt-10' : 'pt-11 md:pt-10'}`}>
        <button type="button" onClick={back} className={`inline-flex items-center gap-1 text-sm font-semibold cursor-pointer ${isHotel ? 'text-sky-700' : ''}`} style={isHotel ? undefined : { color: C.primaryDark }}>
          <ChevronLeft className="w-4 h-4" /> Back
        </button>

        {missing ? (
          <div className="py-20 text-center">
          <h1 className="app-heading">Page not found</h1>
            <Link to={fallbackHome} className="inline-block mt-5 rounded-full px-6 py-2.5 text-sm font-semibold text-white" style={{ background: C.primary }}>Go Back</Link>
          </div>
        ) : !page ? (
          <div className="mt-6 space-y-3 animate-pulse">
            <div className="h-8 w-1/2 rounded bg-[#E5EEFF]" />
            <div className="h-4 rounded bg-[#E5EEFF]" />
            <div className="h-4 w-5/6 rounded bg-[#E5EEFF]" />
          </div>
        ) : (
          <article className="mt-4 bg-white rounded-2xl border p-5 md:p-8 shadow-[0_6px_20px_rgba(0, 59, 151,0.06)]" style={{ borderColor: '#DCE5F3' }}>
            <h1 className="app-heading mb-4">{page.title}</h1>
            {key === 'refund' && <LiveRefundPolicy />}
            {page.html ? (
              <div className="legal-preview text-sm lg:text-base" dangerouslySetInnerHTML={{ __html: page.html }} />
            ) : key === 'privacy' || key === 'privacy_hotel' ? (
              <DefaultPrivacyPolicy />
            ) : key === 'refund' ? null : (
              <p className="text-sm" style={{ color: C.muted }}>This page has not been written yet.</p>
            )}
          </article>
        )}
      </main>
      {!isHotel && <BottomNav />}
    </div>
  )
}
