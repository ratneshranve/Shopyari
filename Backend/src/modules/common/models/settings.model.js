import mongoose from "mongoose";

const vehicleDocumentRequirementSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      enum: [
        "rc",
        "drivingLicense",
        "insurance",
        "puc",
        "vehiclePermit",
        "fitnessCertificate",
        "aadhaar",
        "pan",
        "profilePhoto",
        "bankDetails",
      ],
    },
    required: { type: Boolean, default: true },
  },
  { _id: false },
);

const vehicleConfigurationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, trim: true, uppercase: true, default: "" },
    category: { type: String, trim: true, default: "" },
    seats: { type: Number, min: 1 },
    displayOrder: { type: Number, default: 0 },
    icon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
    documents: {
      type: [vehicleDocumentRequirementSchema],
      default: [],
    },
  },
  { timestamps: true },
);

const globalSettingsSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: true, default: "Appzeto" },
    email: { type: String, required: true, default: "admin@appzeto.com" },
    phone: {
      countryCode: { type: String, default: "+91" },
      number: { type: String, default: "" },
    },
    address: { type: String, default: "" },
    state: { type: String, default: "" },
    pincode: { type: String, default: "" },
    region: { type: String, default: "India" },
    adminLogo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    adminFavicon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    userLogo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    userFavicon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    deliveryLogo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    deliveryFavicon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    restaurantLogo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    restaurantFavicon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    sellerLogo: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    sellerFavicon: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    loginBanner: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    sellerLoginBanner: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
      active: { type: Boolean, default: true },
    },
    restaurantLoginBanner: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
      active: { type: Boolean, default: true },
    },
    themeColor: { type: String, default: "#0a0a0a" },
    /**
     * Per-app look set from Admin → Global Settings → Customization → App Theme.
     * `{ [appKey]: { colors, fonts, weights, radius, customCss } }` — only the fields
     * an admin changed are stored; apps fall back to their built-in look for the rest.
     * Shape is enforced by services/appTheme.service.js.
     */
    appThemes: { type: mongoose.Schema.Types.Mixed, default: {} },
    imageStorageProvider: {
      type: String,
      enum: ["cloudinary", "local"],
      default: "cloudinary",
    },
    /** Pocket wallet every driver must keep to receive food/taxi/porter jobs. 0 = disabled. */
    minWalletToReceiveOrders: { type: Number, min: 0 },
    modules: {
      food: { type: Boolean, default: true },
      quickCommerce: { type: Boolean, default: true },
      porter: { type: Boolean, default: true },
      taxi: { type: Boolean, default: true },
      serviceProvider: { type: Boolean, default: true },
      /**
       * Construction ships OFF and stays off until the module passes acceptance.
       * Turning it off later blocks NEW enquiries and funding only — open
       * projects must still complete, approve stages and release held money,
       * because a construction project runs for months, not minutes.
       */
      construction: { type: Boolean, default: false },
      /** QR Security. Turning it off stops new assets, invites and duty starts;
       *  owners can still read alerts, pause tags and revoke drivers. */
      security: { type: Boolean, default: true },
      /** Zomzo Hotel (hotel & villa stays, ported from OviStays). */
      hotel: { type: Boolean, default: true },
    },
    /**
     * Which module switches the ADMIN panel's Modules page shows: { taxi: false } hides Taxi there (its on/off state is kept
     * and only the developer panel can change it). A module not listed is shown. Written only from the developer panel.
     */
    /** Default font for every app (one of appTheme.service FONT_OPTIONS); an app's own App Theme font wins. '' = built-in. */
    fontFamily: { type: String, default: "" },
    /** Font of the app name where it is shown as the logo (wordmark). Same list as fontFamily. '' = built-in. */
    brandFontFamily: { type: String, default: "" },
    adminModuleVisibility: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    vehicleConfigurations: {
      type: [vehicleConfigurationSchema],
      default: [],
    },
    moduleVehicleMappings: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true },
);

// We keep the collection name the same if we want to preserve data,
// or rename it if we want a fresh start.
// Given the user wants to "move" them, keeping data is likely preferred.
export const GlobalSettings = mongoose.model(
  "GlobalSettings",
  globalSettingsSchema,
  "common_global_settings",
);
