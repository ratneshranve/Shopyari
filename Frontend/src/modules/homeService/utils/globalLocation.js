import { loadStoredLocation, saveLocation, hasCoordinates } from '@/core/location/locationService';
import { useOpenAddressSelector as useOpenSharedAddressSelector } from '@/modules/common/hooks/useOpenAddressSelector';
import { hsLocal } from '../lib/storage';
import { apiCache } from './apiCache';

/**
 * Home Service keeps its active address in its own hsLocal keys (currentAddress,
 * user_lat/user_lng, user_zone_*). These helpers keep those keys in step with the
 * app-wide location so every module shows the same address.
 */

// ~50 m — closer than this is the same place, no need to re-resolve the zone.
const SAME_PLACE_DEGREES = 0.0005;

// An adoption whose zone lookup hasn't finished yet.
let inFlightAdoption = null;

const addressText = (loc) =>
  loc.formattedAddress || loc.address || [loc.area, loc.city, loc.state].filter(Boolean).join(', ');

/** Resolve and store the service zone for a point (same keys the Home screen reads). */
export const resolveZoneFor = async (lat, lng) => {
  try {
    const { zoneService } = await import('../services/catalogService');
    const res = await zoneService.resolveByCoordinates(lat, lng);
    if (res.success && res.zone?.id) {
      hsLocal.setItem('user_zone_id', res.zone.id);
      hsLocal.setItem('user_zone_name', res.zone.name);
      hsLocal.removeItem('nearest_zone_info');
      if (res.zone.isComingSoon || res.isComingSoon) {
        hsLocal.setItem('user_zone_coming_soon', 'true');
      } else {
        hsLocal.removeItem('user_zone_coming_soon');
      }
    } else {
      hsLocal.removeItem('user_zone_id');
      hsLocal.removeItem('user_zone_name');
      hsLocal.removeItem('user_zone_coming_soon');
      if (res.nearestZone) {
        hsLocal.setItem('nearest_zone_info', JSON.stringify(res.nearestZone));
      } else {
        hsLocal.removeItem('nearest_zone_info');
      }
    }
  } catch (err) {
    console.error('Zone resolve failed:', err);
  }
  apiCache.invalidatePrefix('public:');
};

/**
 * If the user picked a different address elsewhere in the app, make it Home Service's
 * active address too. The address keys are written synchronously (so mount-time
 * auto-detect sees an address and stays out of the way); the zone lookup is returned
 * as a promise.
 *
 * Returns { address, zoneReady } while an adoption is pending, else null.
 */
export const adoptGlobalLocation = () => {
  const loc = loadStoredLocation();
  if (!hasCoordinates(loc)) return null;
  const address = addressText(loc);
  if (!address) return null;

  const hsLat = Number(hsLocal.getItem('user_lat'));
  const hsLng = Number(hsLocal.getItem('user_lng'));
  const current = hsLocal.getItem('currentAddress');
  const samePlace =
    Number.isFinite(hsLat) &&
    Number.isFinite(hsLng) &&
    Math.abs(hsLat - loc.latitude) < SAME_PLACE_DEGREES &&
    Math.abs(hsLng - loc.longitude) < SAME_PLACE_DEGREES;
  if (samePlace && current && current !== 'Select Location') {
    // Already adopted, but a caller that mounted later still needs to wait for the zone.
    return inFlightAdoption;
  }

  hsLocal.setItem('currentAddress', address);
  hsLocal.setItem('user_lat', String(loc.latitude));
  hsLocal.setItem('user_lng', String(loc.longitude));
  hsLocal.removeItem('currentCity');
  hsLocal.removeItem('selectedCityId');

  const adoption = { address, zoneReady: resolveZoneFor(loc.latitude, loc.longitude) };
  inFlightAdoption = adoption;
  adoption.zoneReady.finally(() => {
    if (inFlightAdoption === adoption) inFlightAdoption = null;
  });
  return adoption;
};

/** Share an address chosen inside Home Service with the rest of the app. */
export const shareLocationGlobally = ({ address, lat, lng, city, state } = {}) => {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
  saveLocation(
    { formattedAddress: address, city, state, latitude, longitude, source: 'manual' },
    { broadcast: true, persistToDb: false },
  );
};

/**
 * Opens the app-wide address selector, returning to Home Service afterwards. Uses the
 * real router (not lib/router), so a `from` passed here is a real /services/* URL.
 */
export const useOpenAddressSelector = () => useOpenSharedAddressSelector('services');
