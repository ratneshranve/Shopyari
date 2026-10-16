import { useState, useEffect, useMemo } from "react"
import { NavLink, useLocation, useNavigate, matchPath } from "react-router-dom"
import {
  Search, X, Menu, Bell, User, LogOut, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@food/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { enableAdminPoppins } from "@/shared/utils/adminFont"

/*
 * Partner panel chrome (seller + restaurant), styled to match the admin panel:
 * Food/components/admin/AdminLayout.jsx, AdminSidebar.jsx and AdminNavbar.jsx.
 * Keep the colours and spacing here in step with those files.
 *
 * navGroups: [{ label, items: [{ label, icon, path, end?, badge? }] }]
 * Items with `badge: true` show `badgeCount`.
 */

const isPathActive = (item, pathname) =>
  Boolean(matchPath({ path: item.path, end: Boolean(item.end) }, pathname))

const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).map((part) => part[0]).join("").toUpperCase().slice(0, 2) || "P"

const readCollapsed = (storageKey) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}").isCollapsed === true
  } catch {
    return false
  }
}

export default function PartnerShell({
  panelLabel,
  logoUrl,
  faviconUrl,
  brandName,
  navGroups,
  badgeCount = 0,
  bottomTabs,
  userName,
  userSubtitle,
  userImage,
  profilePath,
  notificationsPath,
  unreadCount = 0,
  onSearch,
  searchPlaceholder = "Search",
  headerExtra,
  onLogout,
  storageKey,
  children,
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(() => readCollapsed(storageKey))
  const [menuQuery, setMenuQuery] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Same typeface as the admin panel (Poppins on <html>, so portals get it too).
  useEffect(() => enableAdminPoppins(), [])

  useEffect(() => {
    setSidebarOpen(false)
  }, [pathname])

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ isCollapsed }))
    } catch {}
  }, [isCollapsed, storageKey])

  const filteredGroups = useMemo(() => {
    const q = menuQuery.trim().toLowerCase()
    if (!q) return navGroups
    return navGroups
      .map((group) => ({ ...group, items: group.items.filter((item) => item.label.toLowerCase().includes(q)) }))
      .filter((group) => group.items.length > 0)
  }, [menuQuery, navGroups])

  const submitSearch = (e) => {
    e.preventDefault()
    const q = searchQuery.trim()
    if (q) onSearch?.(q)
  }

  // Collapsing only applies to the desktop sidebar; the mobile drawer is always full width.
  const collapsed = isCollapsed && !sidebarOpen

  const renderItem = (item) => {
    const Icon = item.icon
    const active = isPathActive(item, pathname)
    const count = item.badge ? badgeCount : 0
    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.end}
        title={collapsed ? item.label : undefined}
        className={cn(
          "relative flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all duration-300 ease-out text-sm text-left group",
          active
            ? "bg-[#FFF3EB] text-[#FF6A00] border border-[#FFF3EB]/30 font-semibold shadow-xs"
            : "text-gray-300 hover:bg-[#111111]",
          collapsed && "justify-center px-2",
        )}
      >
        <Icon
          className={cn(
            "w-4 h-4 shrink-0 transition-all duration-300",
            active ? "text-[#FF6A00] scale-110" : "text-gray-300",
          )}
        />
        {!collapsed && (
          <div className="flex-1 flex items-center justify-between overflow-hidden">
            <span className="text-left truncate font-semibold">{item.label}</span>
            {count > 0 && (
              <span className="shrink-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </div>
        )}
        {collapsed && count > 0 && (
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-600 rounded-full border-2 border-neutral-950" />
        )}
      </NavLink>
    )
  }

  return (
    <div className="h-screen bg-[#EDE8E0] flex overflow-hidden">
      <style>{`
        .partner-sidebar-scroll {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
        }
        .partner-sidebar-scroll::-webkit-scrollbar { width: 2px; }
        .partner-sidebar-scroll:hover::-webkit-scrollbar { width: 6px; }
        .partner-sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
        .partner-sidebar-scroll::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.15); border-radius: 10px; }
      `}</style>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-gray-900/50 z-[90] lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* ── Sidebar ── */}
      <aside
        className={cn(
          "bg-black text-slate-50 border-r border-[#262626] h-screen fixed left-0 top-0 z-[100] flex flex-col overflow-hidden shadow-xs",
          "transform transition-all duration-300 ease-in-out lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
          collapsed ? "w-20" : "w-80",
        )}
      >
        {/* Logo + panel label + menu search */}
        <div className="shrink-0 px-3 py-3 border-b border-[#262626]">
          <div className="flex items-center justify-between mb-3">
            {!collapsed ? (
              <div className="w-48 h-16 rounded-lg flex items-center justify-start pl-2">
                {logoUrl ? (
                  <img src={logoUrl} alt={brandName} className="w-44 h-14 object-contain" />
                ) : (
                  <span className="text-sm font-bold text-gray-300 px-2 truncate">{brandName}</span>
                )}
              </div>
            ) : (
              <div className="w-full flex items-center justify-center">
                <div className="w-12 h-12 rounded-lg bg-neutral-100 flex items-center justify-center shadow-md ring-1 ring-neutral-200">
                  {faviconUrl || logoUrl ? (
                    <img src={faviconUrl || logoUrl} alt={brandName} className="w-10 h-10 object-contain" />
                  ) : (
                    <span className="text-xs font-bold text-[#1A1A1A] uppercase">{(brandName || "P")[0]}</span>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsCollapsed((prev) => !prev)}
                className="hidden lg:block text-gray-300 hover:text-white transition-all duration-200 hover:scale-110 p-1.5 rounded-lg hover:bg-[#111111]"
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
              <button
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden text-gray-300 hover:text-white transition-all duration-200 hover:scale-110"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!collapsed && (
            <>
              <h2 className="mb-3 text-xs font-bold text-gray-300 uppercase tracking-wider text-left">
                {panelLabel}
              </h2>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search Menu..."
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  className={cn(
                    "w-full pl-9 py-2 bg-[#111111] border border-[#262626] rounded-lg text-sm text-slate-50 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]/40 focus:border-[#FF6A00]/40 transition-all duration-200",
                    menuQuery ? "pr-9" : "pr-3",
                  )}
                />
                {menuQuery && (
                  <button
                    onClick={() => setMenuQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-white"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Navigation */}
        <nav data-lenis-prevent className="partner-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-3 space-y-2">
          {filteredGroups.length === 0 ? (
            <div className="px-3 py-12">
              <p className="text-gray-300 text-sm font-medium">No menu items found</p>
              <p className="text-neutral-400 text-sm mt-2">Try a different search term</p>
            </div>
          ) : (
            filteredGroups.map((group, index) => (
              <div key={group.label} className={index > 0 ? "mt-2 pt-2 border-t border-[#262626]" : ""}>
                {!collapsed && (
                  <div className="px-3 py-1 mb-1">
                    <span className="text-gray-300 font-bold text-[10px] uppercase tracking-wider">{group.label}</span>
                  </div>
                )}
                <div className="space-y-1">{group.items.map(renderItem)}</div>
              </div>
            ))
          )}
        </nav>

        {/* Logout */}
        <div className="shrink-0 border-t border-[#262626] p-3">
          <button
            onClick={onLogout}
            title={collapsed ? "Logout" : undefined}
            className={cn(
              "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-semibold text-gray-300 hover:bg-[#111111] hover:text-red-400 transition-colors",
              collapsed && "justify-center px-2",
            )}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* ── Main column ── */}
      <div
        className={cn(
          "flex-1 flex min-h-0 flex-col transition-all duration-300 ease-in-out min-w-0",
          isCollapsed ? "lg:ml-20" : "lg:ml-80",
        )}
      >
        {/* Navbar */}
        <header className="sticky top-0 z-50 bg-[#ffffffcc] border-b border-[#EDE8E0] shadow-xs">
          <div className="flex items-center justify-between gap-2 px-4 md:px-6 py-3">
            <button
              onClick={() => setSidebarOpen((open) => !open)}
              className="lg:hidden p-2 -ml-2 rounded-md text-[#5C5247] hover:bg-[#FFF3EB] hover:text-[#FF6A00] transition-colors"
              aria-label="Toggle menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {onSearch ? (
              <form onSubmit={submitSearch} className="flex-1 flex justify-center max-w-md mx-2 md:mx-8">
                <label className="flex items-center gap-2 w-full px-4 py-2 rounded-full bg-white border border-[#EDE8E0] focus-within:border-[#FF6A00]/50 transition-colors">
                  <Search className="w-4 h-4 shrink-0 text-[#9E8F7E]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="flex-1 min-w-0 bg-transparent text-sm text-[#1A1A1A] placeholder:text-[#9E8F7E] outline-none"
                  />
                </label>
              </form>
            ) : (
              <div className="flex-1" />
            )}

            <div className="flex items-center gap-2 md:gap-3">
              {headerExtra}

              {notificationsPath && (
                <button
                  type="button"
                  onClick={() => navigate(notificationsPath)}
                  className="relative h-11 w-11 rounded-full border border-[#EDE8E0] bg-white flex items-center justify-center hover:bg-[#FFF3EB] transition-colors group"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5 text-[#5C5247] group-hover:text-[#FF6A00]" />
                  {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 min-w-4 h-4 rounded-full bg-[#FF6A00] text-white text-[10px] font-bold flex items-center justify-center px-1">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <div className="flex items-center gap-2 pl-3 border-l border-[#EDE8E0] cursor-pointer hover:bg-[#FFF3EB]/80 rounded-md px-2 py-1 transition-colors">
                    <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center overflow-hidden border border-neutral-300 shrink-0">
                      {userImage ? (
                        <img src={userImage} alt={userName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs font-semibold text-neutral-600">{initialsOf(userName)}</span>
                      )}
                    </div>
                    <div className="hidden md:block min-w-0 max-w-[180px]">
                      <p className="text-sm font-medium text-neutral-900 truncate">{userName}</p>
                      {userSubtitle && <p className="text-xs text-neutral-500 truncate">{userSubtitle}</p>}
                    </div>
                    <ChevronDown className="w-4 h-4 text-neutral-700 hidden md:block" />
                  </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-64 bg-white border border-[#EDE8E0] rounded-lg shadow-lg z-50 text-neutral-900"
                >
                  <div className="p-4 border-b border-[#EDE8E0]">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-neutral-100 flex items-center justify-center overflow-hidden border border-neutral-300 shrink-0">
                        {userImage ? (
                          <img src={userImage} alt={userName} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-lg font-semibold text-neutral-600">{initialsOf(userName)}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-neutral-900 truncate">{userName}</p>
                        {userSubtitle && <p className="text-xs text-neutral-500 truncate">{userSubtitle}</p>}
                      </div>
                    </div>
                  </div>
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="cursor-pointer hover:bg-[#FFF3EB] hover:text-[#FF6A00] focus:bg-[#FFF3EB] focus:text-[#FF6A00]"
                      onClick={() => navigate(profilePath)}
                    >
                      <User className="mr-2 w-4 h-4" />
                      <span>Profile</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator className="bg-[#EDE8E0]" />
                  <DropdownMenuItem
                    className="cursor-pointer hover:bg-[#FFF3EB] hover:text-[#FF6A00] focus:bg-[#FFF3EB] focus:text-[#FF6A00]"
                    onClick={onLogout}
                  >
                    <LogOut className="mr-2 w-4 h-4" />
                    <span>Logout</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main
          className={cn(
            "flex-1 min-h-0 w-full max-w-full overflow-x-hidden overflow-y-auto bg-[#ffffffcc]",
            bottomTabs && "pb-16 lg:pb-0",
          )}
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom tabs — "More" opens the sidebar */}
      {bottomTabs && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 flex items-center px-2 bg-white border-t border-[#EDE8E0] shadow-xs">
          {[...bottomTabs, { label: "More", icon: MoreHorizontal, path: null }].map((tab) => {
            const Icon = tab.icon
            const isMore = tab.path === null
            const active = isMore ? sidebarOpen : isPathActive(tab, pathname)
            return (
              <button
                key={tab.label}
                type="button"
                onClick={() => (isMore ? setSidebarOpen(true) : navigate(tab.path))}
                className={cn(
                  "flex-1 flex flex-col items-center justify-center gap-1 h-full relative transition-colors",
                  active ? "text-[#FF6A00]" : "text-[#5C5247]",
                )}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {tab.badge && badgeCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-600 border-2 border-white" />
                  )}
                </div>
                <span className="text-[10px] font-semibold leading-none">{tab.label}</span>
                {active && <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-[#FF6A00]" />}
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}
