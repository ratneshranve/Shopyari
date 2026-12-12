// Permission keys are "<module>.<page>" (one per sidebar page). A bare module key such as "villas" (older
// sub admins) still grants every page of that module. The server applies the same rules.
export const PERMISSION_GROUPS = [
  { key: "bookings", label: "BOOKING MANAGEMENT", items: [{ value: "bookings", label: "Bookings (All, Pending, Confirmed, Checked In/Out, Cancelled)" }] },
  {
    key: "villas", label: "VILLA MANAGEMENT",
    items: [
      { value: "villas.approvals", label: "Villa Approvals" },
      { value: "villas.owners", label: "Villa Owners (KYC)" },
      { value: "villas.all", label: "All Villas & Suspended" },
      { value: "villas.amenities", label: "Amenities" },
      { value: "villas.locations", label: "Locations" },
      { value: "villas.property_types", label: "Property Types" },
      { value: "villas.group_types", label: "Group Types" },
      { value: "villas.add_ons", label: "Add-ons" },
    ],
  },
  {
    key: "customers", label: "CUSTOMER MANAGEMENT",
    items: [
      { value: "customers.customers", label: "Customers" },
      { value: "customers.reviews", label: "Reviews & Ratings" },
    ],
  },
  {
    key: "promotions", label: "PROMOTION MANAGEMENT",
    items: [
      { value: "promotions.coupons", label: "Coupons" },
      { value: "promotions.banners", label: "Banners" },
    ],
  },
  {
    key: "reports", label: "REPORT MANAGEMENT",
    items: [
      { value: "reports.overview", label: "Money Summary" },
      { value: "reports.transactions", label: "Payments" },
      { value: "reports.commission", label: "Commission & Cash" },
      { value: "reports.cancellations", label: "Cancellation & Refunds" },
      { value: "reports.partners", label: "Hosts & Payouts" },
      { value: "reports.customers", label: "Customers" },
    ],
  },
  {
    key: "transactions", label: "TRANSACTION MANAGEMENT",
    items: [
      { value: "transactions.payments", label: "Payments" },
      { value: "transactions.withdrawals", label: "Withdrawal Requests" },
    ],
  },
  {
    key: "support", label: "HELP & SUPPORT",
    items: [
      { value: "support.tickets", label: "Support Tickets" },
    ],
  },
  {
    key: "home_management", label: "HOME MANAGEMENT",
    items: [
      { value: "home_management.auth_pages", label: "Auth Pages" },
      { value: "home_management.home_page", label: "Home Page Design" },
    ],
  },
  {
    key: "system_settings", label: "SYSTEM SETTINGS",
    items: [
      { value: "system_settings.broadcast", label: "Broadcast Notification" },
      { value: "system_settings.business", label: "Business Setup" },
      { value: "system_settings.booking_rules", label: "Booking & Refund Rules" },
    ],
  },
  {
    key: "pages_social_media", label: "PAGES & SOCIAL MEDIA",
    items: [
      { value: "pages_social_media.about", label: "About Us" },
      { value: "pages_social_media.terms", label: "Terms & Conditions" },
      { value: "pages_social_media.privacy", label: "Privacy Policy" },
      { value: "pages_social_media.refund", label: "Refund Policy" },
      { value: "pages_social_media.cancellation", label: "Cancellation Policy" },
      { value: "pages_social_media.social", label: "Social Media" },
    ],
  },
]

// Turns older module keys ("villas") into the page keys they stand for
export const expandPermissions = (value) => {
  const have = new Set(Array.isArray(value) ? value : [])
  for (const g of PERMISSION_GROUPS) {
    if (have.has(g.key) && !g.items.some((i) => i.value === g.key)) {
      have.delete(g.key)
      g.items.forEach((i) => have.add(i.value))
    }
  }
  return [...have]
}

// Longest matching prefix wins. A list means "any one of these".
const PATH_RULES = [
  ["bookings", "bookings"],
  ["hotels/approvals", "villas.approvals"],
  ["hotels/all", "villas.all"],
  ["hotels/suspended", "villas.all"],
  ["hotels/add", "villas.owners"],
  ["hotels", ["villas.approvals", "villas.all"]],
  ["owners", "villas.owners"],
  ["rooms/amenities", "villas.amenities"],
  ["locations", "villas.locations"],
  ["property-types", "villas.property_types"],
  ["group-types", "villas.group_types"],
  ["add-ons", "villas.add_ons"],
  ["addon-orders", "bookings"],
  ["customers", "customers.customers"],
  ["reviews", "customers.reviews"],
  ["coupons", "promotions.coupons"],
  ["banners", "promotions.banners"],
  ["reports/overview", "reports.overview"],
  ["reports/daily-sales", "reports.overview"],
  ["reports/bookings", "reports.bookings"],
  ["reports/transactions", "reports.transactions"],
  ["reports/payments", "reports.transactions"],
  ["reports/admin-earnings", "reports.transactions"],
  ["reports/tax", "reports.transactions"],
  ["reports/cancellations", "reports.cancellations"],
  ["reports/hotels", "reports.partners"],
  ["reports/partners", "reports.partners"],
  ["reports/hotel-payouts", "reports.partners"],
  ["reports/customers", "reports.customers"],
  ["reports/customers-reviews", "reports.customers"],
  ["reports/feedback", "reports.customers"],
  ["reports", "reports.overview"],
  ["payments", "transactions.payments"],
  ["withdrawals", "transactions.withdrawals"],
  ["commission", "reports.commission"],
  ["support-tickets", "support.tickets"],
  ["chat-flags", "support.tickets"],
  ["home-management/auth-pages", "home_management.auth_pages"],
  ["home-management/home-page", "home_management.home_page"],
  ["broadcast-notification", "system_settings.broadcast"],
  ["settings", "system_settings.business"],
  ["booking-rules", "system_settings.booking_rules"],
  ["pages-social-media/about", "pages_social_media.about"],
  ["pages-social-media/terms", "pages_social_media.terms"],
  ["pages-social-media/privacy", "pages_social_media.privacy"],
  ["pages-social-media/refund", "pages_social_media.refund"],
  ["pages-social-media/cancellation", "pages_social_media.cancellation"],
  ["pages-social-media/social", "pages_social_media.social"],
].sort((a, b) => b[0].length - a[0].length)

// Permission needed for a URL like "/admin/owners"; null means every admin may open it
export const permissionForPath = (pathname = "") => {
  const rest = pathname.replace(/^\/admin\/?/, "").replace(/\/+$/, "")
  const rule = PATH_RULES.find(([p]) => rest === p || rest.startsWith(`${p}/`))
  return rule ? rule[1] : null
}

export const hasPermission = (user, required) => {
  if (!required || user?.role === "ADMIN") return true
  const perms = user?.permissions || []
  if (perms.includes("*")) return true
  return [].concat(required).some((r) => perms.includes(r) || perms.includes(r.split(".")[0]))
}
