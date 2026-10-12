import API from './api';

import { hsLocal } from '../lib/storage';

const userBannerService = {
  getActiveBanners: async () => {
    try {
      // Same zone-resolution inputs used by publicCatalogService.getHomeData — without these
      // the backend has no way to tell which zone's banners to return and falls back to
      // global-only.
      const zoneId = hsLocal.getItem('user_zone_id');
      const lat = hsLocal.getItem('user_lat');
      const lng = hsLocal.getItem('user_lng');

      const queryParams = new URLSearchParams();
      if (zoneId) queryParams.append('zoneId', zoneId);
      if (lat && lng) {
        queryParams.append('lat', lat);
        queryParams.append('lng', lng);
      }
      const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';

      const response = await API.get(`/public/banners/active${queryString}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  }
};

export default userBannerService;
