import { useEffect, useState } from "react";
import useBrand from "@/modules/common/hooks/useBrand";

/**
 * The logo uploaded in the developer panel (Logo) for this panel. Without one, or if the file fails to load, a tile
 * with the app name's first letter, so an old or broken image is never shown.
 */
export default function BrandLogo({ appType = "user", className = "h-10 w-10", imgClassName = "object-contain", alt }) {
  const { name, logo } = useBrand(appType);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [logo]);

  if (logo && !failed) {
    return <img src={logo} alt={alt ?? name} onError={() => setFailed(true)} className={`${className} ${imgClassName}`} />;
  }
  return (
    <span
      role="img"
      aria-label={alt ?? name}
      className={`${className} brand-wordmark inline-flex shrink-0 items-center justify-center rounded-xl bg-[var(--app-primary,#111827)] font-bold text-[var(--app-primary-contrast,#ffffff)]`}
    >
      {String(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
