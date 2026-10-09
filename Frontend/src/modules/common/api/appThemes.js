import apiClient from "@/services/api";

const BASE_PATH = "/common/settings";

const unwrap = (response) => response?.data?.data || response?.data || {};

/** All saved app themes, keyed by app (see shared/theme/appThemes.js). */
export const getAppThemes = async () =>
  unwrap(await apiClient.get(BASE_PATH, { contextModule: "admin" })).appThemes || {};

/** Save one app's theme; resolves to all app themes. */
export const saveAppTheme = async (appKey, theme) =>
  unwrap(
    await apiClient.put(`${BASE_PATH}/app-themes/${appKey}`, { theme }, { contextModule: "admin" }),
  ).appThemes || {};

/** Put one app back to its built-in look; resolves to all app themes. */
export const resetAppTheme = async (appKey) =>
  unwrap(await apiClient.delete(`${BASE_PATH}/app-themes/${appKey}`, { contextModule: "admin" }))
    .appThemes || {};
