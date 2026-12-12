// type: "link" | "expandable" | "section". Sections hold links/expandables.
// Icon names are resolved by iconMap in AdminSidebar.jsx.
export const adminSidebarMenu = [
  { type: "link", label: "Dashboard", path: "/admin/hotel", icon: "LayoutDashboard" },
  {
    type: "section",
    label: "BOOKING MANAGEMENT",
    items: [
      {
        type: "expandable",
        label: "Bookings",
        icon: "CalendarCheck",
        subItems: [
          { label: "All", path: "/admin/hotel/bookings/all" },
          { label: "Pending Requests", path: "/admin/hotel/bookings/pending" },
          { label: "Confirmed", path: "/admin/hotel/bookings/confirmed" },
          { label: "Checked In", path: "/admin/hotel/bookings/checked-in" },
          { label: "Checked Out", path: "/admin/hotel/bookings/checked-out" },
          { label: "Cancelled", path: "/admin/hotel/bookings/cancelled" },
        ],
      },
      { type: "link", label: "Add-on Orders", path: "/admin/hotel/addon-orders", icon: "Receipt" },
    ],
  },
  {
    type: "section",
    label: "VILLA MANAGEMENT",
    items: [
      {
        type: "expandable",
        label: "Villas",
        icon: "Building2",
        subItems: [
          { label: "Villa Approvals", path: "/admin/hotel/hotels/approvals" },
          { label: "Villa Owners (KYC)", path: "/admin/hotel/owners" },
          { label: "All Villas", path: "/admin/hotel/hotels/all" },
          { label: "Suspended", path: "/admin/hotel/hotels/suspended" },
        ],
      },
      { type: "link", label: "Amenities", path: "/admin/hotel/rooms/amenities", icon: "Sparkles" },
      { type: "link", label: "Locations", path: "/admin/hotel/locations", icon: "MapPin" },
      { type: "link", label: "Property Types", path: "/admin/hotel/property-types", icon: "Building2" },
      { type: "link", label: "Group Types", path: "/admin/hotel/group-types", icon: "Users" },
      { type: "link", label: "Add-ons", path: "/admin/hotel/add-ons", icon: "Sparkles" },
    ],
  },
  {
    type: "section",
    label: "CUSTOMER MANAGEMENT",
    items: [
      { type: "link", label: "Customers", path: "/admin/hotel/customers", icon: "Users" },
      { type: "link", label: "Reviews & Ratings", path: "/admin/hotel/reviews", icon: "Star" },
    ],
  },
  {
    type: "section",
    label: "PROMOTION MANAGEMENT",
    items: [
      { type: "link", label: "Coupons", path: "/admin/hotel/coupons", icon: "Gift" },
      { type: "link", label: "Banners", path: "/admin/hotel/banners", icon: "Image" },
    ],
  },
  {
    type: "section",
    label: "REPORT MANAGEMENT",
    items: [
      { type: "link", label: "Money Summary", path: "/admin/hotel/reports/daily-sales", icon: "Receipt" },
      { type: "link", label: "Payments", path: "/admin/hotel/reports/transactions", icon: "TrendingUp" },
      { type: "link", label: "Commission & Cash", path: "/admin/hotel/commission", icon: "Receipt" },
      { type: "link", label: "Hosts & Payouts", path: "/admin/hotel/reports/hotels", icon: "Building2" },
      { type: "link", label: "Customers", path: "/admin/hotel/reports/customers", icon: "Users" },
    ],
  },
  {
    type: "section",
    label: "TRANSACTION MANAGEMENT",
    items: [
      { type: "link", label: "Payments", path: "/admin/hotel/payments", icon: "CreditCard" },
      { type: "link", label: "Withdrawal Requests", path: "/admin/hotel/withdrawals", icon: "Wallet" },
    ],
  },
  {
    type: "section",
    label: "HELP & SUPPORT",
    items: [
      { type: "link", label: "Support Tickets", path: "/admin/hotel/support-tickets", icon: "MessageSquare" },
      { type: "link", label: "Flagged Chats", path: "/admin/hotel/chat-flags", icon: "MessageSquare" },
    ],
  },
  {
    type: "section",
    label: "HOME MANAGEMENT",
    items: [
      { type: "link", label: "Auth Pages", path: "/admin/hotel/home-management/auth-pages", icon: "ImageIcon" },
      { type: "link", label: "Home Page Design", path: "/admin/hotel/home-management/home-page", icon: "LayoutDashboard" },
    ],
  },
  {
    type: "section",
    label: "SYSTEM SETTINGS",
    items: [
      { type: "link", label: "Broadcast Notification", path: "/admin/hotel/broadcast-notification", icon: "Bell" },
      { type: "link", label: "Toggle Management", path: "/admin/hotel/toggle-management", icon: "ToggleLeft", superAdminOnly: true },
      { type: "link", label: "Business Setup", path: "/admin/hotel/settings", icon: "Settings" },
      { type: "link", label: "Booking & Refund Rules", path: "/admin/hotel/booking-rules", icon: "Receipt" },
      { type: "link", label: "Sub Admins", path: "/admin/hotel/sub-admins", icon: "UserCog", superAdminOnly: true },
      { type: "link", label: "Profile", path: "/admin/hotel/profile", icon: "User" },
    ],
  },
  {
    type: "section",
    label: "PAGES & SOCIAL MEDIA",
    items: [
      { type: "link", label: "About Us", path: "/admin/hotel/pages-social-media/about", icon: "Globe" },
      { type: "link", label: "Terms & Conditions", path: "/admin/hotel/pages-social-media/terms", icon: "FileText" },
      { type: "link", label: "Privacy Policy", path: "/admin/hotel/pages-social-media/privacy", icon: "Lock" },
      { type: "link", label: "Refund Policy", path: "/admin/hotel/pages-social-media/refund", icon: "Receipt" },
      { type: "link", label: "Cancellation Policy", path: "/admin/hotel/pages-social-media/cancellation", icon: "XCircle" },
      { type: "link", label: "Social Media", path: "/admin/hotel/pages-social-media/social", icon: "Share2" },
    ],
  },
  {
    type: "section",
    label: "DEVELOPER",
    superAdminOnly: true, // hidden from sub admins; the API enforces it as well
    items: [
      { type: "link", label: "Env Managements", path: "/admin/hotel/developer/env", icon: "Database" },
      { type: "link", label: "Image Setting", path: "/admin/hotel/developer/image-setting", icon: "ImageIcon" },
      { type: "link", label: "Developer Settings", path: "/admin/hotel/developer/settings", icon: "Code" },
    ],
  },
]
