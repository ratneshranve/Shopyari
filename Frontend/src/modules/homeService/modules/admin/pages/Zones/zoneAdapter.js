/**
 * Zone API adapter for the Home Service zone screens.
 *
 * The screens are the same ones Food uses (Zone Setup / Add Zone / View Zone), so they expect
 * Food's data shape: `{ data: { success, data: { zones | zone } } }` with a zone's boundary as a flat
 * list of `{ latitude, longitude }`. Home Service stores a zone as a GeoJSON polygon
 * (`coordinates: [[ [lng, lat], … ]]`), so this converts both ways around the Home Service API.
 */
import api from '../../../../services/api';

const toFlat = (coordinates) => {
  const ring = coordinates?.coordinates?.[0] || coordinates?.[0] || [];
  const points = Array.isArray(ring) ? ring : [];
  // GeoJSON rings repeat the first point at the end — the editor wants it once.
  const open = points.length > 1
    && points[0][0] === points[points.length - 1][0]
    && points[0][1] === points[points.length - 1][1]
    ? points.slice(0, -1)
    : points;
  return open.map(([lng, lat]) => ({ latitude: lat, longitude: lng }));
};

const toZone = (zone) => ({
  ...zone,
  id: zone._id,
  zoneName: zone.name,
  country: 'India',
  unit: zone.unit === 'mile' ? 'miles' : 'kilometer',
  serviceLocation: '',
  coordinates: toFlat(zone.coordinates),
});

const toGeoJson = (flat) => {
  const ring = (flat || []).map((p) => [Number(p.longitude), Number(p.latitude)]);
  if (ring.length) ring.push([...ring[0]]);
  return [ring];
};

// Unit + centre-radius settings the editor owns.
const radiusFields = (zoneData) => ({
  unit: zoneData.unit === 'miles' ? 'mile' : 'kilometer',
  radiusEnabled: Boolean(zoneData.radiusEnabled),
  radius: zoneData.radiusEnabled ? Number(zoneData.radius) : null,
  center: zoneData.radiusEnabled ? zoneData.center : null,
});

// Status (Active / Deactive / Coming soon) and the "pause new orders" switch.
const statusFields = (zoneData) => ({
  isActive: zoneData.isActive !== false,
  isComingSoon: Boolean(zoneData.isComingSoon),
  comingSoonImage: String(zoneData.comingSoonImage || ''),
  isOrderingPaused: Boolean(zoneData.isOrderingPaused),
  pausedMessage: zoneData.isOrderingPaused ? String(zoneData.pausedMessage || '').trim() : '',
});

const wrap = (data) => ({ data: { success: true, data } });

export const adminAPI = {
  async getZones() {
    const res = await api.get('/admin/zones');
    return wrap({ zones: (res.data?.zones || []).map(toZone) });
  },
  async getZoneById(id) {
    const res = await api.get(`/admin/zones/${id}`);
    return wrap({ zone: toZone(res.data?.zone || {}) });
  },
  async createZone(zoneData) {
    const res = await api.post('/admin/zones', {
      name: zoneData.name,
      coordinates: toGeoJson(zoneData.coordinates),
      ...statusFields(zoneData),
      ...radiusFields(zoneData),
    });
    return wrap({ zone: res.data?.zone });
  },
  async updateZone(id, zoneData) {
    // Only what the editor owns — coming-soon / paused flags already on the zone are left alone.
    const res = await api.put(`/admin/zones/${id}`, {
      name: zoneData.name,
      coordinates: toGeoJson(zoneData.coordinates),
      ...statusFields(zoneData),
      ...radiusFields(zoneData),
    });
    return wrap({ zone: res.data?.zone });
  },
  /** Partial update (status / coming soon / ordering pause) without touching the boundary. */
  async patchZone(id, fields) {
    const res = await api.put(`/admin/zones/${id}`, fields);
    return wrap({ zone: res.data?.zone });
  },
  async deleteZone(id) {
    const res = await api.delete(`/admin/zones/${id}`);
    return res;
  },
};
