import { adminAPI } from "../services/adminAPI.js"
import { useAuthStore } from "@hotelapp/core/auth/auth.store.js"

// Page definitions only: columns, filters and form fields. All data comes from the API.
const t = (key, label, type) => ({ key, label, type })
const ID = t("refId", "ID")
const STATUS = t("status", "Status", "status")

const BOOKING_STATUSES = ["Pending", "Requested", "Awaiting Payment", "Confirmed", "Checked In", "Checked Out", "Cancelled", "Rejected", "Expired", "Payment Failed", "No Show", "Refunded"]
const HOTEL_STATUSES = ["Active", "Inactive", "Pending", "Suspended"]
const ACTIVE = ["Active", "Inactive"]

// ---------- Bookings (one page per status) ----------
const bookingColumns = [
  ID, t("guestName", "Guest"), t("hotelName", "Villa"), t("mode", "Type"),
  t("checkIn", "Start", "datetime"), t("checkOut", "End", "datetime"), t("amount", "Amount", "money"), STATUS, t("payment", "Plan", "status"), t("paymentStatus", "Payment", "status"),
  t("cashAddOns", "Add-ons (paid at villa)"),
]

const bookingPage = (title, fixedStatus) => ({
  title,
  subtitle: fixedStatus ? `Bookings with status "${fixedStatus}"` : "All villa bookings",
  endpoint: "bookings",
  columns: bookingColumns,
  fixedStatus,
  statusOptions: BOOKING_STATUSES,
  statusEditable: false,
  rowActions: [{ label: "Cancel", modal: "cancel", when: (r) => ["Requested", "Awaiting Payment", "Confirmed", "Checked In"].includes(r.status) }],
})

const hotelColumns = [ID, t("coverImage", "Photo", "image"), t("name", "Name"), t("city", "City"), t("owner", "Owner"), t("bedrooms", "Rooms"), t("rating", "Rating", "stars"), STATUS]

// Keys are the URL paths under /admin
export const listConfigs = {
  "bookings/all": bookingPage("All Bookings"),
  // Requests the owner has not answered yet, and accepted ones waiting for the guest to pay
  "bookings/pending": { ...bookingPage("Pending Requests", "Requested,Awaiting Payment"), subtitle: "Waiting for the owner to reply, or for the guest to pay" },
  "bookings/confirmed": bookingPage("Confirmed Bookings", "Confirmed"),
  "bookings/checked-in": bookingPage("Checked In", "Checked In"),
  "bookings/checked-out": bookingPage("Checked Out", "Checked Out"),
  "bookings/cancelled": bookingPage("Cancelled Bookings", "Cancelled"),

  "hotels/all": {
    title: "All Villas", subtitle: "Every villa registered on Zomzo Hotel", endpoint: "hotels",
    addLabel: "Add Villa", addPath: "/admin/hotel/hotels/add", addPermission: "villas.owners",
    columns: hotelColumns, statusOptions: HOTEL_STATUSES, statusEditable: true,
    rowActions: [
      { label: "Deactivate", patch: { status: "Inactive" }, tone: "danger", when: (r) => r.status === "Active" },
      { label: "Activate", patch: { status: "Active" }, when: (r) => r.status === "Inactive" },
      { label: "Edit details", to: (row) => `/admin/hotel/hotels/${row._id}/details` },
    ],
  },
  "hotels/suspended": {
    title: "Suspended Villas", subtitle: "Villas currently blocked from receiving bookings", endpoint: "hotels",
    columns: hotelColumns, fixedStatus: "Suspended", statusOptions: HOTEL_STATUSES, statusEditable: true,
    rowActions: [{ label: "Reactivate", patch: { status: "Active" } }],
  },

  "property-types": {
    title: "Property Types", subtitle: "Tags a host picks for a villa (Farmhouse, Resort, Private Villa...). Guests see the tag on the villa.", endpoint: "property-types",
    columns: [ID, t("name", "Tag"), t("villas", "Villas"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add Property Type",
    addFields: [{ name: "name", label: "Tag name", required: true, placeholder: "e.g. Farmhouse" }],
    // Renaming a tag renames it on every villa that wears it
    editTitleKey: "name",
    editFields: [{ name: "name", label: "Tag name", required: true }],
  },
  "group-types": {
    title: "Group Types", subtitle: "Who can stay at a villa (Family, Friends group, Couples...). Hosts tick the groups they welcome; guests pick theirs when booking.", endpoint: "group-types",
    columns: [ID, t("name", "Group"), t("villas", "Villas"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add Group Type",
    addFields: [{ name: "name", label: "Group name", required: true, placeholder: "e.g. Family" }],
    // Renaming a group renames it on every villa and booking that uses it
    editTitleKey: "name",
    editFields: [{ name: "name", label: "Group name", required: true }],
  },
  "add-ons": {
    title: "Add-ons", subtitle: "Paid extras a villa can offer (Bonfire, Kitchen use, Cook...). Hosts pick the ones they offer and set their own price; guests tick them when booking.", endpoint: "add-ons",
    columns: [ID, t("name", "Add-on"), t("gstRate", "GST %"), t("villas", "Villas"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add Add-on",
    addFields: [
      { name: "name", label: "Add-on name", required: true, placeholder: "e.g. Bonfire" },
      { name: "description", label: "Details shown to guests", full: true, placeholder: "e.g. Wood and setup for an evening bonfire" },
      { name: "gstRate", label: "GST % (leave empty for no GST)", type: "number", placeholder: "e.g. 12" },
    ],
    // Renaming an add-on renames it on every villa that offers it
    editTitleKey: "name",
    editFields: [
      { name: "name", label: "Add-on name", required: true },
      { name: "description", label: "Details shown to guests", full: true },
      { name: "gstRate", label: "GST % (leave empty for no GST)", type: "number" },
    ],
  },
  "rooms/amenities": {
    title: "Amenities", subtitle: "Facilities villas can attach to rooms", endpoint: "amenities",
    columns: [ID, t("name", "Amenity"), t("category", "Category"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add Amenity",
    addFields: [
      { name: "name", label: "Amenity Name", required: true },
      { name: "category", label: "Category", type: "select", options: ["Basic", "Comfort", "Wellness", "Dining"] },
    ],
  },
  locations: {
    title: "Locations", subtitle: "States where Zomzo Hotel operates. Owners add villas, and guests book them, only in these states.", endpoint: "locations",
    columns: [ID, t("image", "Image", "image"), t("state", "State"), t("hotels", "Villas"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add State",
    addFields: [
      { name: "state", label: "State", required: true, placeholder: "e.g. Rajasthan" },
      { name: "image", label: "State image (shown on the app home page)", type: "image", preset: "misc", full: true },
    ],
    // The state name cannot change: villas are linked to their state by name
    editTitleKey: "state",
    editFields: [
      { name: "image", label: "State image (shown on the app home page)", type: "image", preset: "misc", full: true },
    ],
  },

  customers: {
    title: "Customers", subtitle: "Registered guests", endpoint: "customers",
    columns: [ID, t("name", "Name"), t("email", "Email"), t("phone", "Phone"), t("bookings", "Bookings"), STATUS],
    statusOptions: ACTIVE, statusEditable: true,
  },
  reviews: {
    title: "Reviews & Ratings", subtitle: "Guest feedback on villas", endpoint: "reviews",
    columns: [ID, t("guestName", "Guest"), t("hotelName", "Villa"), t("rating", "Rating", "stars"), t("comment", "Comment"), STATUS],
    statusOptions: ["Published", "Pending", "Hidden"], statusEditable: true, addLabel: "Add Review",
    addFields: [
      { name: "hotel", label: "Villa", type: "select", optionsFrom: "hotels", required: true, full: true },
      { name: "guestName", label: "Guest name", required: true },
      { name: "rating", label: "Rating (1 to 5)", type: "number", required: true },
      { name: "comment", label: "Review", type: "textarea", full: true },
      { name: "status", label: "Status", type: "select", options: ["Published", "Pending", "Hidden"] },
    ],
  },

  coupons: {
    title: "Coupons", subtitle: "Discount codes for guests", endpoint: "coupons",
    columns: [ID, t("couponCode", "Code"), t("discount", "Discount"), t("validTill", "Valid till"), t("usedCount", "Used"), STATUS],
    statusOptions: ["Active", "Inactive", "Expired"], statusEditable: true, addLabel: "Add Coupon",
    addFields: [
      { name: "couponCode", label: "Coupon Code", required: true },
      { name: "discountType", label: "Discount type", type: "select", options: ["percent", "flat"], required: true },
      { name: "discountValue", label: "Discount value", type: "number", required: true },
      { name: "validTill", label: "Valid till", type: "date", required: true },
    ],
  },
  banners: {
    title: "Banners", subtitle: "Promotional banners shown in the app", endpoint: "banners",
    columns: [ID, t("imageUrl", "Image", "image"), t("title", "Title"), t("position", "Position"), t("validTill", "Valid till"), STATUS],
    statusOptions: ["Active", "Draft"], statusEditable: true, addLabel: "Add Banner",
    addFields: [
      { name: "title", label: "Title", required: true, full: true },
      { name: "imageUrl", label: "Banner image (1600 x 600 works best)", type: "image", preset: "banner", full: true },
      { name: "position", label: "Position", type: "select", options: ["Home Top", "Home Middle", "Search Page"] },
      { name: "validTill", label: "Valid till", type: "date" },
    ],
  },

  payments: {
    title: "Payments", subtitle: "All booking payments", endpoint: "payments",
    columns: [ID, t("bookingCode", "Booking"), t("guestName", "Guest"), t("method", "Method"), t("amount", "Amount", "money"), STATUS],
    // Shown in the View window only: the whole money picture of the booking behind the payment
    details: [
      t("kindLabel", "Payment type"),
      t("bookingTotal", "Booking total", "money"),
      t("paidOnline", "Paid online", "money"),
      t("cashCollected", "Cash collected by host", "money"),
      t("balanceDue", "Balance still due", "money"),
      t("walletUsed", "Paid from wallet", "money"),
      t("refunded", "Refunded", "money"),
      t("hostShare", "Host share", "money"),
      t("platformShare", "Platform share", "money"),
      t("paidAt", "Paid at", "datetime"),
      t("provider", "Gateway"),
      t("gatewayPaymentId", "Gateway payment id"),
    ],
    // Read only: a payment changes only through the payment gateway, never by hand
    statusOptions: ["Paid", "Pending", "Failed", "Refunded"], statusEditable: false, deletable: false,
  },
  "support-tickets": {
    title: "Support Tickets", subtitle: "Issues raised by guests and villa owners", endpoint: "support-tickets",
    columns: [ID, t("subject", "Subject"), t("raisedBy", "Raised by"), t("role", "Role"), t("priority", "Priority"), STATUS],
    // Shown in the View window only: the full problem and how to reach the person
    details: [t("description", "Problem"), t("phone", "Phone"), t("email", "Email")],
    extraFilter: { key: "role", all: "All roles", options: [{ value: "user", label: "Users" }, { value: "partner", label: "Partners" }] },
    statusOptions: ["Open", "In Progress", "Resolved", "Closed"], statusEditable: true,
  },
  "chat-flags": {
    title: "Flagged Chats", subtitle: "Messages blocked for sharing phone numbers or other contact details", endpoint: "chat-flags",
    columns: [t("createdAt", "When", "datetime"), t("sender", "Sent by"), t("guest", "Guest"), t("host", "Host"), t("villaName", "Villa"), t("text", "Blocked message"), t("rule", "Rule"), t("muteLabel", "Action")],
    // Read only: a record of what was blocked
    statusEditable: false, deletable: false,
  },
  "sub-admins": {
    title: "Sub Admins", subtitle: "Team members with limited admin access", endpoint: "sub-admins",
    columns: [ID, t("name", "Name"), t("email", "Email"), t("phone", "Phone"), t("role", "Role"), STATUS],
    statusOptions: ACTIVE, statusEditable: true, addLabel: "Add Sub Admin",
    rowActions: [
      { label: "Reset Password", modal: "reset-password" },
    ],
    addFields: [
      { name: "name", label: "Name", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "phone", label: "Phone Number", type: "tel" },
      { name: "designation", label: "Role", type: "select", options: ["Support", "Finance", "Content", "Operations"], required: true },
      { name: "permissions", label: "Module Permissions", type: "permissions", full: true },
      { name: "password", label: "Password (min 8 characters)", type: "password", required: true, full: true },
    ],
    editFields: [
      { name: "name", label: "Name", required: true },
      { name: "phone", label: "Phone Number", type: "tel" },
      { name: "designation", label: "Role", type: "select", options: ["Support", "Finance", "Content", "Operations"], required: true },
      { name: "status", label: "Status", type: "select", options: ["Active", "Inactive"] },
      { name: "permissions", label: "Module Permissions", type: "permissions", full: true },
    ],
    editTitleKey: "name",
  },
}

// ---------- Form pages ----------
export const formConfigs = {
  settings: {
    title: "Business Setup", subtitle: "Company and platform settings", keepEmpty: true,
    successMessage: "Settings saved",
    load: () => adminAPI.getSettings(),
    save: (values) => adminAPI.saveSettings(values),
    sections: [
      {
        title: "Company",
        fields: [
          { name: "companyName", label: "Company Name" },
          { name: "email", label: "Support Email", type: "email" },
          { name: "phone", label: "Support Phone" },
          { name: "address", label: "Address", type: "textarea", full: true },
        ],
      },
      {
        title: "Pricing & tax",
        fields: [
          { name: "currency", label: "Currency", type: "select", options: ["INR"] },
          { name: "commissionRate", label: "Villa commission (%)", type: "number" },
          { name: "platformFee", label: "Platform fee per booking", type: "number" },
          { name: "gstRate", label: "GST (%)", type: "number" },
        ],
      },
    ],
  },

  // Images and texts of the user Welcome, Login, Signup and OTP pages
  "home-management/auth-pages": {
    title: "Auth Pages", subtitle: "Images and texts shown on the Welcome, Login, Signup and OTP pages", keepEmpty: true,
    successMessage: "Auth pages updated",
    load: () => adminAPI.getAuthPages(),
    save: (values) => adminAPI.saveAuthPages(values),
    sections: [
      {
        title: "Welcome page images",
        fields: [
          { name: "welcomeTravelerImage", label: "Main image (transparent cutout works best)", type: "image", preset: "misc" },
          { name: "welcomeCard1", label: "Card image 1", type: "image", preset: "misc" },
          { name: "welcomeCard2", label: "Card image 2", type: "image", preset: "misc" },
          { name: "welcomeCard3", label: "Card image 3", type: "image", preset: "misc" },
        ],
      },
      {
        title: "Login, Signup & OTP images",
        fields: [
          { name: "authHeroBanner", label: "Hero banner image (villa photo)", type: "image", preset: "banner" },
        ],
      },
      {
        title: "Texts",
        fields: [
          { name: "tagText", label: "Badge text (e.g. #Luxury)", full: true },
          { name: "welcomeSubtitle", label: "Welcome page subtitle", type: "textarea", full: true },
          { name: "authTagline", label: "Login, Signup & OTP tagline", full: true },
          { name: "authSubtagline", label: "Login, Signup & OTP subtagline", type: "textarea", full: true },
        ],
      },
    ],
  },

  profile: {
    title: "Profile", subtitle: "Your admin account", keepEmpty: true,
    successMessage: "Profile updated",
    resetOnSave: { currentPassword: "", newPassword: "" },
    load: () => adminAPI.me(),
    save: async ({ name, email, phone, currentPassword, newPassword }) => {
      const user = await adminAPI.updateProfile({ name, email, phone })
      useAuthStore.getState().setUser(user)
      if (newPassword) await adminAPI.changePassword({ currentPassword, newPassword })
    },
    sections: [
      {
        title: "Account",
        fields: [
          { name: "name", label: "Full Name", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          { name: "phone", label: "Phone" },
        ],
      },
      {
        title: "Change password (leave blank to keep the current one)",
        fields: [
          { name: "currentPassword", label: "Current Password", type: "password" },
          { name: "newPassword", label: "New Password (min 8 characters)", type: "password" },
        ],
      },
    ],
  },
}
