/**
 * Zomzo Hotel admin sidebar, shown by the shared admin sidebar under /admin/hotel. `permissionKey`s build the
 * `hotel::<section>::<page>` keys of an employee role; the hotel API maps the same keys to its own page
 * permissions (Backend modules/hotel/core/auth/bridge.js), so a role filters this menu and gates the API alike.
 *
 * Module on/off, employees and roles, admin profile, brand/logo and developer tools are Shopyari-wide pages
 * (Global Settings / developer panel), so they are not repeated here.
 */
export const hotelAdminSidebarMenu = [
  {
    type: "link",
    label: "Dashboard",
    path: "/admin/hotel",
    icon: "LayoutDashboard",
    permissionKey: "dashboard",
  },
  {
    type: "section",
    label: "BOOKING MANAGEMENT",
    permissionKey: "bookings",
    items: [
      {
        type: "expandable",
        label: "Bookings",
        icon: "Calendar",
        permissionKey: "bookings",
        subItems: [
          { label: "All", path: "/admin/hotel/bookings/all", permissionKey: "all" },
          { label: "Pending Requests", path: "/admin/hotel/bookings/pending", permissionKey: "pending" },
          { label: "Confirmed", path: "/admin/hotel/bookings/confirmed", permissionKey: "confirmed" },
          { label: "Checked In", path: "/admin/hotel/bookings/checked-in", permissionKey: "checked_in" },
          { label: "Checked Out", path: "/admin/hotel/bookings/checked-out", permissionKey: "checked_out" },
          { label: "Cancelled", path: "/admin/hotel/bookings/cancelled", permissionKey: "cancelled" },
        ],
      },
      { type: "link", label: "Add-on Orders", path: "/admin/hotel/addon-orders", icon: "Receipt", permissionKey: "addon_orders" },
    ],
  },
  {
    type: "section",
    label: "VILLA MANAGEMENT",
    permissionKey: "villas",
    items: [
      {
        type: "expandable",
        label: "Villas",
        icon: "Building2",
        permissionKey: "list",
        subItems: [
          { label: "Villa Approvals", path: "/admin/hotel/hotels/approvals", permissionKey: "approvals" },
          { label: "Hotel Partners (KYC)", path: "/admin/hotel/owners", permissionKey: "owners" },
          { label: "All Villas", path: "/admin/hotel/hotels/all", permissionKey: "all" },
          { label: "Suspended", path: "/admin/hotel/hotels/suspended", permissionKey: "suspended" },
        ],
      },
      { type: "link", label: "Amenities", path: "/admin/hotel/rooms/amenities", icon: "ClipboardCheck", permissionKey: "amenities" },
      { type: "link", label: "Locations", path: "/admin/hotel/locations", icon: "MapPin", permissionKey: "locations" },
      { type: "link", label: "Property Types", path: "/admin/hotel/property-types", icon: "FolderTree", permissionKey: "property_types" },
      { type: "link", label: "Group Types", path: "/admin/hotel/group-types", icon: "Users", permissionKey: "group_types" },
      { type: "link", label: "Add-ons", path: "/admin/hotel/add-ons", icon: "Plus", permissionKey: "add_ons" },
    ],
  },
  {
    type: "section",
    label: "GUEST MANAGEMENT",
    permissionKey: "customers",
    items: [
      { type: "link", label: "Guests", path: "/admin/hotel/customers", icon: "Users", permissionKey: "customers" },
      { type: "link", label: "Reviews & Ratings", path: "/admin/hotel/reviews", icon: "Award", permissionKey: "reviews" },
    ],
  },
  {
    type: "section",
    label: "PROMOTION MANAGEMENT",
    permissionKey: "promotions",
    items: [
      { type: "link", label: "Coupons", path: "/admin/hotel/coupons", icon: "Gift", permissionKey: "coupons" },
      { type: "link", label: "Banners", path: "/admin/hotel/banners", icon: "Image", permissionKey: "banners" },
    ],
  },
  {
    type: "section",
    label: "REPORTS",
    permissionKey: "reports",
    items: [
      { type: "link", label: "Money Summary", path: "/admin/hotel/reports/daily-sales", icon: "IndianRupee", permissionKey: "overview" },
      { type: "link", label: "Payments Report", path: "/admin/hotel/reports/transactions", icon: "FileText", permissionKey: "transactions" },
      { type: "link", label: "Commission & Cash", path: "/admin/hotel/commission", icon: "Receipt", permissionKey: "commission" },
      { type: "link", label: "Partners & Payouts", path: "/admin/hotel/reports/hotels", icon: "Building2", permissionKey: "partners" },
      { type: "link", label: "Guests Report", path: "/admin/hotel/reports/customers", icon: "Users", permissionKey: "customers" },
    ],
  },
  {
    type: "section",
    label: "TRANSACTIONS",
    permissionKey: "transactions",
    items: [
      { type: "link", label: "Payments", path: "/admin/hotel/payments", icon: "CreditCard", permissionKey: "payments" },
      { type: "link", label: "Withdrawal Requests", path: "/admin/hotel/withdrawals", icon: "Wallet", permissionKey: "withdrawals" },
    ],
  },
  {
    type: "section",
    label: "HELP & SUPPORT",
    permissionKey: "support",
    items: [
      { type: "link", label: "Support Tickets", path: "/admin/hotel/support-tickets", icon: "MessageSquare", permissionKey: "tickets" },
      { type: "link", label: "Flagged Chats", path: "/admin/hotel/chat-flags", icon: "AlertTriangle", permissionKey: "chat_flags" },
    ],
  },
  {
    type: "section",
    label: "HOTEL SETTINGS",
    permissionKey: "settings",
    items: [
      { type: "link", label: "Home Page Design", path: "/admin/hotel/home-management/home-page", icon: "LayoutGrid", permissionKey: "home_page" },
      { type: "link", label: "Booking & Refund Rules", path: "/admin/hotel/booking-rules", icon: "ClipboardList", permissionKey: "booking_rules" },
      { type: "link", label: "Pricing & Tax", path: "/admin/hotel/settings", icon: "Settings", permissionKey: "business" },
      { type: "link", label: "Partner Sign-ups", path: "/admin/hotel/partner-signups", icon: "UserPlus", permissionKey: "partner_signups" },
      { type: "link", label: "Broadcast Notification", path: "/admin/hotel/broadcast-notification", icon: "Bell", permissionKey: "broadcast" },
    ],
  },
  {
    type: "section",
    label: "POLICIES",
    permissionKey: "pages",
    items: [
      { type: "link", label: "Terms & Conditions", path: "/admin/hotel/pages-social-media/terms", icon: "FileText", permissionKey: "terms" },
      { type: "link", label: "Privacy Policy", path: "/admin/hotel/pages-social-media/privacy", icon: "Lock", permissionKey: "privacy" },
      { type: "link", label: "Refund Policy", path: "/admin/hotel/pages-social-media/refund", icon: "Receipt", permissionKey: "refund" },
      { type: "link", label: "Cancellation Policy", path: "/admin/hotel/pages-social-media/cancellation", icon: "X", permissionKey: "cancellation" },
    ],
  },
]
