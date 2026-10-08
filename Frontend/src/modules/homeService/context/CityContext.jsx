import React, { createContext, useState, useContext, useEffect } from 'react';
import api from '../services/api';
import { apiCache } from '../utils/apiCache';

import { hsLocal } from '../lib/storage';

const CityContext = createContext();

export const useCity = () => useContext(CityContext);

export const CityProvider = ({ children }) => {
  const [currentCity, setCurrentCity] = useState(null);
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);

  // Load cities and restore selection on mount
  useEffect(() => {
    const initCity = async () => {
      try {
        setLoading(true);

        const CITY_CACHE_KEY = 'public:cities';
        let fetchedCities = apiCache.get(CITY_CACHE_KEY);

        // Home Service in SMSPRO is zone-only (no cities) — never call the old cities API.
        if (!fetchedCities && import.meta.env.VITE_HOME_SERVICE_CITIES === 'true') {
          // Fetch active cities from public API
          const response = await api.get('/public/cities');
          if (response.data.success && response.data.cities.length > 0) {
            fetchedCities = response.data.cities;
            apiCache.set(CITY_CACHE_KEY, fetchedCities, 300); // Cache 5 minutes
          }
        }

        if (fetchedCities && fetchedCities.length > 0) {
          setCities(fetchedCities);

          // Check if user has a saved city
          const savedCityId = hsLocal.getItem('selectedCityId');
          let selected = null;

          if (savedCityId) {
            selected = fetchedCities.find(c => c._id === savedCityId || c.id === savedCityId);
          }

          // If no active saved city, fallback to default or first active
          if (!selected) {
            selected = fetchedCities.find(c => c.isDefault) || fetchedCities[0];
          }

          setCurrentCity(selected);
          if (selected) {
            hsLocal.setItem('selectedCityId', selected._id || selected.id);
          }
        }
      } catch (error) {
        console.error('Failed to load cities:', error);
      } finally {
        setLoading(false);
      }
    };

    initCity();
  }, []);

  const selectCity = (city) => {
    setCurrentCity(city);
    if (city) {
      hsLocal.setItem('selectedCityId', city._id || city.id);
    } else {
      hsLocal.removeItem('selectedCityId');
    }
  };

  const value = {
    currentCity,
    cities,
    selectCity,
    loading
  };

  return (
    <CityContext.Provider value={value}>
      {children}
    </CityContext.Provider>
  );
};
