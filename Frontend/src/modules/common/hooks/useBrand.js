import { useEffect, useState } from "react";
import {
  getBrandLogo,
  getCachedSettings,
  getCompanyName,
  getSupportEmail,
  getSupportPhone,
  loadBusinessSettings,
} from "@/modules/common/utils/businessSettings";
import { getImageUrl } from "@/shared/utils/getImageUrl";

const read = (appType) => {
  const logo = getBrandLogo(appType);
  return {
    name: getCompanyName(),
    logo: logo ? getImageUrl(logo) : "",
    email: getSupportEmail(),
    phone: getSupportPhone(),
    font: String(getCachedSettings()?.fontFamily || ""),
  };
};

/**
 * The app's name, logo, support contacts and font, as set in the developer panel (App Settings / Logo).
 * Re-renders when they change, in this tab or after a fresh load of the settings.
 */
export default function useBrand(appType = "user") {
  const [brand, setBrand] = useState(() => read(appType));

  useEffect(() => {
    let live = true;
    const update = () => { if (live) setBrand(read(appType)); };
    loadBusinessSettings().then(update).catch(() => {});
    window.addEventListener("businessSettingsUpdated", update);
    return () => {
      live = false;
      window.removeEventListener("businessSettingsUpdated", update);
    };
  }, [appType]);

  return brand;
}
