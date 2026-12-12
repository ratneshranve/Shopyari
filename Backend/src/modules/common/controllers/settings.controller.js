import { GlobalSettings } from "../models/settings.model.js";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/response.js";
import {
  uploadImageBufferDetailed,
  invalidateImageStorageProviderCache,
} from "../../../services/cloudinary.service.js";
import { ValidationError } from "../../../core/auth/errors.js";
import { FONT_OPTIONS as BRAND_FONTS } from "../services/appTheme.service.js";
import { invalidateBrand } from "../../../core/brand/brand.service.js";
import {
  assertAtLeastOneModuleEnabled,
  cleanModulesForResponse,
  getAllowedModuleKeys,
  mergeModuleSettings,
  sanitizeIncomingModules,
} from "../utils/moduleSettings.js";

// Deliberately explicit: this reset must never delete users, catalogues,
// wallets, settings, admins, or any other non-operational data.
const RESETTABLE_OPERATIONAL_COLLECTIONS = [
  "food_orders",
  "food_order_events",
  "food_transactions",
  "quick_seller_orders",
  "quick_seller_transactions",
  "quick_seller_returns",
  "quick_payment_intents",
  "service_provider_bookings",
  "taxi_rides",
  "taxi_ride_events",
  "porter_trips",
  // Paid site-visit bookings (what contractors see under /contractor/package-requests).
  "construction_package_requests",
  "payments",
  "transactions",
  "settlements",
  "refunds",
];

export async function resetOperationalData(req, res, next) {
  try {
    if (req.body?.confirmation !== "RESET_OPERATIONAL_DATA") {
      return res.status(400).json({
        success: false,
        message: "Confirmation text does not match",
      });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, message: "Database is not connected" });
    }

    const deleted = {};
    let totalDeleted = 0;
    for (const collectionName of RESETTABLE_OPERATIONAL_COLLECTIONS) {
      const result = await mongoose.connection.db.collection(collectionName).deleteMany({});
      deleted[collectionName] = result.deletedCount || 0;
      totalDeleted += result.deletedCount || 0;
    }

    return sendResponse(res, 200, "Operational data reset completed", {
      collections: RESETTABLE_OPERATIONAL_COLLECTIONS,
      deleted,
      totalDeleted,
    });
  } catch (error) {
    next(error);
  }
}

/** Clears the cached public settings so apps pick up a change straight away. */
async function invalidateSettingsCache() {
  try {
    const { invalidateCache } = await import("../../../middleware/cache.js");
    const { INVALIDATION_GROUPS } = await import("../../../config/cacheKeys.js");
    await invalidateCache(INVALIDATION_GROUPS.SETTINGS);
  } catch {
    /* best-effort; the cache TTL is the backstop */
  }
}

/** PUT /common/settings/app-themes/:appKey — save one app's theme. */
export async function updateAppTheme(req, res, next) {
  try {
    const { setAppTheme } = await import("../services/appTheme.service.js");
    const appThemes = await setAppTheme(req.params.appKey, req.body?.theme ?? req.body);
    await invalidateSettingsCache();
    return sendResponse(res, 200, "App theme saved", { appThemes });
  } catch (error) {
    if (error instanceof ValidationError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
}

/** DELETE /common/settings/app-themes/:appKey — back to the app's built-in look. */
export async function deleteAppTheme(req, res, next) {
  try {
    const { resetAppTheme } = await import("../services/appTheme.service.js");
    const appThemes = await resetAppTheme(req.params.appKey);
    await invalidateSettingsCache();
    return sendResponse(res, 200, "App theme reset to default", { appThemes });
  } catch (error) {
    if (error instanceof ValidationError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
}

export async function getGlobalSettings(req, res, next) {
  try {
    let settings = await GlobalSettings.findOne();
    if (!settings) {
      // Create default settings if none exist
      settings = await GlobalSettings.create({
        companyName: "Shopyari",
        email: "",
      });
    }

    // Cleanup any extra modules that might be in the DB (taxi, hotel, etc.)
    const rawSettings = settings.toObject();
    if (!req.user) delete rawSettings.adminModuleVisibility; // panel-only setting, not for the public endpoint
    const allowedModules = getAllowedModuleKeys(GlobalSettings);
    rawSettings.modules = cleanModulesForResponse(
      rawSettings.modules,
      allowedModules,
    );

    try {
      const { getMinWalletToReceiveOrders } = await import(
        "../../../core/wallet/driverMinWallet.service.js"
      );
      rawSettings.minWalletToReceiveOrders = await getMinWalletToReceiveOrders();
    } catch {
      rawSettings.minWalletToReceiveOrders =
        Number(rawSettings.minWalletToReceiveOrders) || 0;
    }

    return sendResponse(
      res,
      200,
      "Global settings fetched successfully",
      rawSettings,
    );
  } catch (error) {
    next(error);
  }
}

/**
 * Fields an ADMIN token may save: Global Settings > Modules (only the modules the developer shows to the admin) and
 * Finance > Driver Min Wallet. Everything else is developer-only.
 */
const ADMIN_EDITABLE_SETTINGS = new Set(["minWalletToReceiveOrders", "modules"]);

/** Modules the developer hid from the admin panel: { taxi: false } -> ['taxi']. */
const hiddenFromAdmin = (settings) =>
  Object.entries(settings?.adminModuleVisibility || {})
    .filter(([, visible]) => visible === false)
    .map(([key]) => key);

export async function updateGlobalSettings(req, res, next) {
  try {
    let data = {};
    if (req.body.data) {
      try {
        data =
          typeof req.body.data === "string"
            ? JSON.parse(req.body.data)
            : req.body.data;
      } catch (e) {
        console.error("Error parsing settings data:", e);
        data = req.body;
      }
    } else {
      data = req.body;
    }

    // Logo, app settings, customization, modules and toggles are edited in the developer panel. The admin panel may still
    // save the settings of the pages left in Global Settings; anything else from an ADMIN token is refused.
    if (req.user?.role !== "DEVELOPER") {
      const blocked = [
        ...Object.keys(data || {}).filter((k) => !ADMIN_EDITABLE_SETTINGS.has(k)),
        ...Object.keys(req.files || {}),
      ];
      if (blocked.length) {
        return res.status(403).json({
          success: false,
          message: `Only the developer panel can change: ${blocked.join(", ")}`,
        });
      }
      // A module hidden from the admin keeps its state: the full map the Modules page sends may carry it, unchanged.
      if (data?.modules && typeof data.modules === "object") {
        const current = (await GlobalSettings.findOne().select("modules adminModuleVisibility").lean()) || {};
        const changedHidden = hiddenFromAdmin(current).filter(
          (key) =>
            data.modules[key] !== undefined &&
            Boolean(data.modules[key]) !== (current.modules?.[key] !== false),
        );
        if (changedHidden.length) {
          return res.status(403).json({
            success: false,
            message: `Only the developer panel can change: ${changedHidden.join(", ")}`,
          });
        }
      }
    }

    const {
      companyName,
      email,
      phoneCountryCode,
      phoneNumber,
      address,
      state,
      pincode,
      region,
      adminLogoUrl,
      adminFaviconUrl,
      userLogoUrl,
      userFaviconUrl,
      deliveryLogoUrl,
      deliveryFaviconUrl,
      restaurantLogoUrl,
      restaurantFaviconUrl,
      sellerLogoUrl,
      sellerFaviconUrl,
      loginBannerUrl,
      sellerLoginBannerUrl,
      restaurantLoginBannerUrl,
      sellerLoginBannerActive,
      restaurantLoginBannerActive,
      themeColor,
      imageStorageProvider,
      modules,
      minWalletToReceiveOrders,
    } = data;

    console.log("Updating global settings with data:", data);

    // Validation
    if (
      companyName !== undefined &&
      (!companyName ||
        companyName.trim().length < 2 ||
        companyName.trim().length > 50)
    ) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Company name must be between 2 and 50 characters",
        });
    }

    if (
      email &&
      (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid email address" });
    }

    if (phoneNumber && !/^\d{7,15}$/.test(phoneNumber.trim())) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Invalid phone number (7-15 digits required)",
        });
    }

    let settings = await GlobalSettings.findOne();
    if (!settings) {
      settings = new GlobalSettings();
    }

    if (companyName) settings.companyName = companyName;
    if (email) settings.email = email;
    if (phoneCountryCode || phoneNumber) {
      settings.phone = {
        countryCode: phoneCountryCode || settings.phone?.countryCode || "+91",
        number: phoneNumber || settings.phone?.number || "",
      };
    }
    if (address !== undefined) settings.address = address;
    if (state !== undefined) settings.state = state;
    if (pincode !== undefined) settings.pincode = pincode;
    if (region) settings.region = region;

    // Update URLs if provided
    const mediaFields = [
      "adminLogo",
      "adminFavicon",
      "userLogo",
      "userFavicon",
      "deliveryLogo",
      "deliveryFavicon",
      "restaurantLogo",
      "restaurantFavicon",
      "sellerLogo",
      "sellerFavicon",
      "loginBanner",
      "sellerLoginBanner",
      "restaurantLoginBanner",
    ];
    mediaFields.forEach((field) => {
      const urlKey = `${field}Url`;
      if (data[urlKey] !== undefined) {
        settings[field] = {
          url: String(data[urlKey] || "").trim(),
          publicId: settings[field]?.publicId || "",
          active:
            settings[field]?.active !== undefined
              ? settings[field].active
              : true,
        };
        settings.markModified(field);
      }
    });

    if (sellerLoginBannerActive !== undefined) {
      settings.sellerLoginBanner = {
        url: settings.sellerLoginBanner?.url || "",
        publicId: settings.sellerLoginBanner?.publicId || "",
        active: !!sellerLoginBannerActive,
      };
      settings.markModified("sellerLoginBanner");
    }
    if (restaurantLoginBannerActive !== undefined) {
      settings.restaurantLoginBanner = {
        url: settings.restaurantLoginBanner?.url || "",
        publicId: settings.restaurantLoginBanner?.publicId || "",
        active: !!restaurantLoginBannerActive,
      };
      settings.markModified("restaurantLoginBanner");
    }

    if (minWalletToReceiveOrders !== undefined) {
      const nextMinWallet = Math.max(0, Number(minWalletToReceiveOrders) || 0);
      if (!Number.isFinite(nextMinWallet) || nextMinWallet < 0) {
        return res.status(400).json({
          success: false,
          message: "Minimum wallet amount must be a number (>= 0)",
        });
      }
      settings.minWalletToReceiveOrders = nextMinWallet;
      try {
        const { syncMinWalletToReceiveOrders } = await import(
          "../../../core/wallet/driverMinWallet.service.js"
        );
        await syncMinWalletToReceiveOrders(nextMinWallet);
      } catch {
        /* cash-limit mirror is best-effort */
      }
    }

    if (themeColor !== undefined) {
      const normalizedThemeColor = String(themeColor || "").trim();
      if (
        normalizedThemeColor &&
        !/^#[0-9a-fA-F]{6}$/.test(normalizedThemeColor)
      ) {
        return res
          .status(400)
          .json({
            success: false,
            message: "Theme color must be a valid hex value (e.g. #FF6A00)",
          });
      }
      settings.themeColor = normalizedThemeColor || "#0a0a0a";
    }

    if (imageStorageProvider !== undefined) {
      const normalizedProvider = String(imageStorageProvider).trim().toLowerCase();
      if (!['cloudinary', 'local'].includes(normalizedProvider)) {
        return res.status(400).json({
          success: false,
          message: "Image storage provider must be cloudinary or local",
        });
      }
      settings.imageStorageProvider = normalizedProvider;
    }

    for (const field of ["fontFamily", "brandFontFamily"]) {
      if (data[field] === undefined) continue;
      const font = String(data[field] || "").trim();
      if (font && !BRAND_FONTS.includes(font)) {
        return res.status(400).json({ success: false, message: `Font must be one of: ${BRAND_FONTS.join(", ")}` });
      }
      settings[field] = font;
    }

    if (data.adminModuleVisibility !== undefined) {
      const incoming = data.adminModuleVisibility;
      if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) {
        return res.status(400).json({ success: false, message: "adminModuleVisibility must be an object" });
      }
      const allowedModules = getAllowedModuleKeys(GlobalSettings);
      const next = { ...(settings.adminModuleVisibility || {}) };
      for (const [key, visible] of Object.entries(incoming)) {
        if (!allowedModules.includes(key)) continue;
        next[key] = visible !== false;
      }
      settings.adminModuleVisibility = next;
      settings.markModified("adminModuleVisibility");
    }

    const hasModuleUpdate = modules !== undefined || data.modules !== undefined;
    if (hasModuleUpdate) {
      const allowedModules = getAllowedModuleKeys(GlobalSettings);
      const incomingModules = sanitizeIncomingModules(
        modules ?? data.modules,
        allowedModules,
      );
      settings.modules = mergeModuleSettings({
        allowedKeys: allowedModules,
        currentModules: settings.modules || {},
        incomingModules,
      });

      try {
        assertAtLeastOneModuleEnabled(settings.modules, allowedModules);
      } catch (validationError) {
        return res.status(400).json({
          success: false,
          message: validationError.message || "Invalid module configuration",
        });
      }

      settings.markModified("modules");
    }

    // Handle file uploads
    if (req.files) {
      const mediaUploadFields = [
        { name: "adminLogo", folder: "business/logos/admin" },
        { name: "adminFavicon", folder: "business/favicons/admin" },
        { name: "userLogo", folder: "business/logos/user" },
        { name: "userFavicon", folder: "business/favicons/user" },
        { name: "deliveryLogo", folder: "business/logos/delivery" },
        { name: "deliveryFavicon", folder: "business/favicons/delivery" },
        { name: "restaurantLogo", folder: "business/logos/restaurant" },
        { name: "restaurantFavicon", folder: "business/favicons/restaurant" },
        { name: "sellerLogo", folder: "business/logos/seller" },
        { name: "sellerFavicon", folder: "business/favicons/seller" },
        { name: "loginBanner", folder: "business/banners/login" },
        { name: "sellerLoginBanner", folder: "business/banners/seller_login" },
        {
          name: "restaurantLoginBanner",
          folder: "business/banners/restaurant_login",
        },
      ];

      for (const field of mediaUploadFields) {
        if (req.files[field.name] && req.files[field.name][0]) {
          const result = await uploadImageBufferDetailed(
            req.files[field.name][0].buffer,
            field.folder,
          );
          settings[field.name] = {
            url: result.secure_url,
            publicId: result.public_id,
            active:
              settings[field.name]?.active !== undefined
                ? settings[field.name].active
                : true,
          };
          settings.markModified(field.name);
        }
      }
    }

    await settings.save();
    invalidateImageStorageProviderCache();
    invalidateBrand();

    try {
      const { invalidateModuleEnabledCache } = await import(
        "../../../core/modules/moduleEnabled.service.js"
      );
      invalidateModuleEnabledCache();
    } catch {
      /* optional during boot */
    }

    // /common/settings and /food/admin/business-settings/public are cached, so the
    // admin's own save would otherwise appear to do nothing until the TTL lapsed.
    try {
      const { invalidateCache } = await import("../../../middleware/cache.js");
      const { INVALIDATION_GROUPS } = await import("../../../config/cacheKeys.js");
      await invalidateCache(INVALIDATION_GROUPS.SETTINGS);
    } catch (err) {
      /* cache invalidation is best-effort; TTL is the backstop */
    }

    const responsePayload = settings.toObject();
    responsePayload.modules = cleanModulesForResponse(
      responsePayload.modules,
      getAllowedModuleKeys(GlobalSettings),
    );

    return sendResponse(
      res,
      200,
      "Global settings updated successfully",
      responsePayload,
    );
  } catch (error) {
    next(error);
  }
}
