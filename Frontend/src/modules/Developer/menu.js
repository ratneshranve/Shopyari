import { Car, Image, KeyRound, LayoutDashboard, LayoutGrid, Palette, Settings, Truck, Users, Zap } from "lucide-react"

/**
 * The sidebar and the header search both read this. Logo, App Settings, Customization and Toggles were in the admin
 * panel's Global Settings; they live only here now (the backend accepts only a developer session for them). Modules is in
 * both: here every module plus which ones the admin's Modules page shows.
 */
export const MENU = [
  { items: [{ to: "/developer", label: "Dashboard", icon: LayoutDashboard, end: true }] },
  {
    section: "APP SETTINGS",
    items: [
      { to: "/developer/logo", label: "Logo", icon: Image },
      { to: "/developer/app-settings", label: "App Settings", icon: Settings },
    ],
  },
  {
    section: "CUSTOMIZATION",
    items: [
      { to: "/developer/app-theme", label: "App Theme", icon: Palette },
      { to: "/developer/vehicle-configuration", label: "Vehicle Configuration", icon: Truck },
      { to: "/developer/module-vehicle-mapping", label: "Module Vehicle Mapping", icon: Car },
    ],
  },
  {
    section: "PLATFORM",
    items: [
      { to: "/developer/toggles", label: "Toggles", icon: Zap },
      { to: "/developer/modules", label: "Modules & Admin Visibility", icon: LayoutGrid },
    ],
  },
  { section: "CONFIGURATION", items: [{ to: "/developer/keys", label: "Environment & Keys", icon: KeyRound }] },
  { section: "ACCESS", items: [{ to: "/developer/accounts", label: "Developers", icon: Users }] },
]

export const searchMenu = (query) => {
  const q = query.trim().toLowerCase()
  return MENU.map((group) => ({ ...group, items: group.items.filter((i) => !q || `${group.section || ""} ${i.label}`.toLowerCase().includes(q)) }))
    .filter((group) => group.items.length)
}
