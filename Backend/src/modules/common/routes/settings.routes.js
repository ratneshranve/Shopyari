import express from 'express';
import * as settingsController from '../controllers/settings.controller.js';
import { upload } from '../../../middleware/upload.js';
import { authMiddleware } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import * as vehicleConfigurationController from '../controllers/vehicleConfiguration.controller.js';
import { requireDeveloper, verifyDeveloperIfPresent } from '../../../core/developer/developer.middleware.js';

const router = express.Router();

// Public endpoint for app logo/theme
router.get('/public', settingsController.getGlobalSettings);
router.get(
    '/driver-onboarding-config',
    async (req, res, next) => {
        try {
            const { getPublicDriverOnboardingConfig } =
                await import('../services/driverOnboardingConfig.service.js');
            const { sendResponse } = await import('../../../utils/response.js');
            const data = await getPublicDriverOnboardingConfig();
            return sendResponse(res, 200, 'Driver onboarding configuration fetched', data);
        } catch (error) {
            next(error);
        }
    },
);

// Protected endpoints. Logo, app settings, customization, modules and toggles live in the developer panel, so a DEVELOPER
// token is accepted here; an ADMIN may still save the fields of the pages left in Global Settings (see updateGlobalSettings).
const developerOnly = [authMiddleware, requireRoles('DEVELOPER'), requireDeveloper];

router.get('/', authMiddleware, requireRoles('ADMIN', 'EMPLOYEE', 'DEVELOPER'), verifyDeveloperIfPresent, settingsController.getGlobalSettings);
router.patch('/', authMiddleware, requireRoles('ADMIN', 'DEVELOPER'), verifyDeveloperIfPresent, upload.fields([
    { name: 'adminLogo', maxCount: 1 },
    { name: 'adminFavicon', maxCount: 1 },
    { name: 'userLogo', maxCount: 1 },
    { name: 'userFavicon', maxCount: 1 },
    { name: 'deliveryLogo', maxCount: 1 },
    { name: 'deliveryFavicon', maxCount: 1 },
    { name: 'restaurantLogo', maxCount: 1 },
    { name: 'restaurantFavicon', maxCount: 1 },
    { name: 'sellerLogo', maxCount: 1 },
    { name: 'sellerFavicon', maxCount: 1 },
    { name: 'loginBanner', maxCount: 1 },
    { name: 'sellerLoginBanner', maxCount: 1 },
    { name: 'restaurantLoginBanner', maxCount: 1 }
]), settingsController.updateGlobalSettings);

// Per-app themes (Customization → App Theme). Read publicly via GET /public (appThemes).
router.put('/app-themes/:appKey', ...developerOnly, settingsController.updateAppTheme);
router.delete('/app-themes/:appKey', ...developerOnly, settingsController.deleteAppTheme);

router.post(
    '/reset-operational-data',
    ...developerOnly,
    settingsController.resetOperationalData,
);

router.get(
    '/vehicle-configurations',
    authMiddleware,
    requireRoles('ADMIN', 'EMPLOYEE', 'DEVELOPER'),
    verifyDeveloperIfPresent,
    vehicleConfigurationController.getConfiguration
);
router.post(
    '/vehicle-configurations',
    ...developerOnly,
    upload.single('icon'),
    vehicleConfigurationController.createVehicle
);
router.patch(
    '/vehicle-configurations/:id',
    ...developerOnly,
    upload.single('icon'),
    vehicleConfigurationController.updateVehicle
);
router.patch(
    '/vehicle-configurations/:id/status',
    ...developerOnly,
    vehicleConfigurationController.setVehicleStatus
);
router.delete(
    '/vehicle-configurations/:id',
    ...developerOnly,
    vehicleConfigurationController.deleteVehicle
);
router.put(
    '/module-vehicle-mappings',
    ...developerOnly,
    vehicleConfigurationController.updateMappings
);

export default router;
