import { useEffect, useState } from "react"
import { DEFAULT_BRAND_NAME, getCachedSettings, loadBusinessSettings } from "@/modules/common/utils/businessSettings"

const FALLBACK_NAME = DEFAULT_BRAND_NAME

const shape = (s) => ({
  name: String(s?.companyName || "").trim() || FALLBACK_NAME,
  logo: s?.adminLogo?.url || s?.userLogo?.url || "",
})

/** The platform's name and logo, as the admin panel shows them. */
export function useBrand() {
  const [brand, setBrand] = useState(() => shape(getCachedSettings()))
  useEffect(() => {
    let live = true
    Promise.resolve(loadBusinessSettings()).then((s) => { if (live && s) setBrand(shape(s)) }).catch(() => {})
    return () => { live = false }
  }, [])
  return {
    ...brand,
    onLogoError: (event) => { event.target.style.visibility = "hidden" },
  }
}
