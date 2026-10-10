import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getCachedSettings, loadBusinessSettings } from "@/modules/common/utils/businessSettings";
import { applyAppTheme, resolveAppKey } from "./appThemes";

/**
 * Keeps the open app's admin-set theme applied to the document. Re-runs on every
 * navigation (switching Food → Porter swaps the theme) and whenever settings change
 * (an admin save in this tab fires `businessSettingsUpdated`).
 */
export default function useAppThemeSync() {
  const location = useLocation();
  const [appThemes, setAppThemes] = useState(() => getCachedSettings()?.appThemes || {});

  useEffect(() => {
    let cancelled = false;
    loadBusinessSettings()
      .then((settings) => {
        if (!cancelled && settings) setAppThemes(settings.appThemes || {});
      })
      .catch(() => {});
    const onUpdate = (event) => setAppThemes(event.detail?.appThemes || {});
    window.addEventListener("businessSettingsUpdated", onUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener("businessSettingsUpdated", onUpdate);
    };
  }, []);

  useEffect(() => {
    const appKey = resolveAppKey(location.pathname, location.search);
    applyAppTheme(appKey, appKey ? appThemes?.[appKey] : null);
  }, [location.pathname, location.search, appThemes]);
}
