import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { adminSidebarMenu } from "@food/utils/adminSidebarMenu";
import { quickAdminSidebarMenu } from "@food/utils/quickAdminSidebarMenu";

import { commonAdminSidebarMenu } from "@food/utils/commonAdminSidebarMenu";
import { porterAdminSidebarMenu } from "@/modules/porter/admin/utils/porterAdminSidebarMenu";
import { taxiAdminSidebarMenu } from "@/modules/taxi/admin/utils/taxiAdminSidebarMenu";
import { homeServiceAdminSidebarMenu as serviceProviderAdminSidebarMenu } from "@/modules/homeService/admin/homeServiceAdminSidebarMenu";
import { constructionAdminSidebarMenu } from "@/modules/construction/admin/utils/constructionAdminSidebarMenu";
import { securityAdminSidebarMenu } from "@/modules/security/admin/securityAdminSidebarMenu";
import { hotelAdminSidebarMenu } from "@hotelapp/hotelAdminSidebarMenu";
import {
  Search,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link as LinkIcon,
  UtensilsCrossed,
  Building2,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  LayoutDashboard,
  Gift,
  IndianRupee,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Car,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  PiggyBank,
  Lock,
  ClipboardCheck,
  ClipboardList,
  CircleHelp,
  MessageCircle,
  Share2,
  Smartphone,
  Monitor,
  Briefcase,
  Ticket,
  UserPlus,
  FolderPlus,
  ChevronDown as ChevronDownIcon,
  LayoutGrid,
} from "lucide-react";
import { cn } from "@food/utils/utils";
import { Input } from "@food/components/ui/input";
import {
  getCachedSettings,
  loadBusinessSettings,
  getCompanyName,
  getAppLogo,
  getAppFavicon,
  updateBrowserFavicon,
} from "@common/utils/businessSettings";
import { normalizeEnabledModules } from "@common/utils/enabledModules";
import { adminAPI } from "@food/api";
import { getCurrentUser } from "@food/utils/auth";
import { useAuth } from "@core/context/AuthContext";
import {
  extractAdminPermissions,
  extractAdminRoleId,
  fetchAdminRolePermissions,
  getFirstAccessibleAdminPath,
  hasAnyRootAccess,
} from "@food/utils/adminPermissions";

const debugLog = (...args) => {};
const debugWarn = (...args) => {};
const debugError = (...args) => {};

// Default enable-state used before settings load.
const DEFAULT_ENABLED_MODULES = {
  food: true,
  quickCommerce: true,
  porter: true,
  taxi: true,
  serviceProvider: true,
};

// Icon mapping
const iconMap = {
  LayoutDashboard,
  UtensilsCrossed,
  Building2,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link: LinkIcon,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  Gift,
  IndianRupee,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Car,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,

  PiggyBank,
  Lock,

  ClipboardCheck,
  ClipboardList,
  CircleHelp,
  MessageCircle,
  Share2,
  Smartphone,
  Monitor,
  Briefcase,

  X,
  LayoutGrid,
  Ticket,
  UserPlus,
  FolderPlus,
};

export default function AdminSidebar({
  isOpen = false,
  onClose,
  onCollapseChange,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [badges, setBadges] = useState({});
  const [enabledModules, setEnabledModules] = useState(() =>
    normalizeEnabledModules(getCachedSettings()?.modules),
  );

  useEffect(() => {
    const fetchBadges = async () => {
      try {
        const res = await adminAPI.getSidebarBadges();
        if (res?.data?.success) {
          setBadges(res.data.counts || {});
        }
      } catch (error) {
        debugError("Error fetching sidebar badges:", error);
      }
    };
    fetchBadges();
    const timer = setInterval(fetchBadges, 60000);
    return () => clearInterval(timer);
  }, []);

  const getBadgeCount = (label = "", path = "") => {
    const l = label.toLowerCase();
    const p = path?.toLowerCase() || "";

    if (l.includes("menu approval") || l.includes("food approval"))
      return badges.foodApprovals;
    if (l === "menus" || l === "foods") return badges.foods;
    if (l === "restaurants" || l.includes("new joining request"))
      return badges.restaurants;
    if (l.includes("restaurant complaints")) return badges.restaurantComplaints;
    if (p.includes("orders/pending")) return badges.orders;
    if (p.includes("offline-payments")) return badges.offlinePayments;
    if (l.includes("support tickets"))
      return l.includes("delivery")
        ? badges.deliverySupportTickets
        : badges.userSupportTickets;
    if (l.includes("withdrawal"))
      return l.includes("delivery")
        ? badges.deliveryWithdrawals
        : badges.restaurantWithdrawals;
    if (l.includes("emergency help")) return badges.emergencyHelp;
    if (l.includes("earning addon history")) return badges.earningAddons;
    if (l.includes("safety emergency reports")) return badges.safetyReports;
    if (l === "deliveryman" && !p.includes("join-request"))
      return badges.deliveryPartners; // expandable parent
    if (l.includes("join request") || p.includes("join-request"))
      return badges.deliveryPartners;
    return 0;
  };
  const [logoUrl, setLogoUrl] = useState(() => getAppLogo("admin"));
  const [faviconUrl, setFaviconUrl] = useState(() => getAppFavicon("admin"));
  const [companyName, setCompanyName] = useState(() => getCompanyName());

  // Load business settings logo
  useEffect(() => {
    const loadLogo = async () => {
      try {
        // First check cache
        let cached = getCachedSettings();
        if (cached) {
          const adminLogo = getAppLogo("admin");
          if (adminLogo) {
            setLogoUrl(adminLogo);
          }
          const adminFav = getAppFavicon("admin");
          if (adminFav) {
            updateBrowserFavicon(adminFav);
            setFaviconUrl(adminFav);
          }
          if (cached.companyName) {
            setCompanyName(cached.companyName);
          }
        }

        // Always try to load fresh data to ensure we have the latest
        const settings = await loadBusinessSettings();
        if (settings) {
          const adminLogo = getAppLogo("admin");
          if (adminLogo) {
            setLogoUrl(adminLogo);
          }
          const adminFav = getAppFavicon("admin");
          if (adminFav) {
            updateBrowserFavicon(adminFav);
            setFaviconUrl(adminFav);
          }
          if (settings.companyName) {
            setCompanyName(settings.companyName);
          }
        }
      } catch (error) {
        debugError("Error loading logo:", error);
      }
    };

    // Load immediately
    loadLogo();

    // Also try after a small delay to ensure DOM is ready
    const timeoutId = setTimeout(() => {
      loadLogo();
    }, 100);

    // Listen for business settings updates
    const handleUpdate = (e) => {
      const settings = e?.detail || getCachedSettings();
      if (settings) {
        const adminLogo = getAppLogo("admin");
        if (adminLogo) {
          setLogoUrl(adminLogo);
        }
        const adminFav = getAppFavicon("admin");
        if (adminFav) {
          updateBrowserFavicon(adminFav);
          setFaviconUrl(adminFav);
        }
        if (settings.companyName) {
          setCompanyName(settings.companyName);
        }
        if (settings.modules) {
          setEnabledModules(normalizeEnabledModules(settings.modules));
        }
      }
    };
    window.addEventListener("businessSettingsUpdated", handleUpdate);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("businessSettingsUpdated", handleUpdate);
    };
  }, []);

  // Get initial states from consolidated admin_sidebar_state
  const getInitialStates = () => {
    try {
      const saved = localStorage.getItem("admin_sidebar_state");
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      debugError("Error loading sidebar state:", e);
    }
    return { isCollapsed: false, expandedSections: {} };
  };

  const [isCollapsed, setIsCollapsed] = useState(
    () => getInitialStates().isCollapsed,
  );
  const [expandedSections, setExpandedSections] = useState(() => {
    const initialState = getInitialStates().expandedSections;
    if (Object.keys(initialState || {}).length > 0) return initialState;

    // Generate defaults if empty
    const state = {};
    adminSidebarMenu.forEach((item) => {
      if (item.type === "section") {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable") {
            state[subItem.label.toLowerCase().replace(/\s+/g, "")] = false;
          }
        });
      }
    });
    return state;
  });

  // Save states to consolidated localStorage and notify parent
  useEffect(() => {
    try {
      const currentState = JSON.parse(
        localStorage.getItem("admin_sidebar_state") || "{}",
      );
      localStorage.setItem(
        "admin_sidebar_state",
        JSON.stringify({
          ...currentState,
          isCollapsed,
        }),
      );
      if (onCollapseChange) {
        onCollapseChange(isCollapsed);
      }
    } catch (e) {
      debugError("Error saving sidebar collapsed state:", e);
    }
  }, [isCollapsed, onCollapseChange]);

  // Notify parent on initial load
  useEffect(() => {
    if (onCollapseChange) {
      onCollapseChange(isCollapsed);
    }
  }, []);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  const getExpandableSectionKeys = (menuData = []) => {
    const keys = [];
    menuData.forEach((item) => {
      if (item.type === "section" && Array.isArray(item.items)) {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable" && subItem.label) {
            keys.push(subItem.label.toLowerCase().replace(/\s+/g, ""));
          }
        });
      }
    });
    return keys;
  };

  const isQuickAdmin = location.pathname.startsWith("/admin/quick-commerce");
  const isCommonAdmin = location.pathname.startsWith("/admin/global-settings");
  const isPorterAdmin = location.pathname.startsWith("/admin/porter");
  const isTaxiAdmin = location.pathname.startsWith("/admin/taxi");
  const isServiceProviderAdmin = location.pathname.startsWith("/admin/home-service");
  const isConstructionAdmin = location.pathname.startsWith("/admin/construction");
  const isSecurityAdmin = location.pathname.startsWith("/admin/security");
  const isHotelAdmin = location.pathname.startsWith("/admin/hotel");

  const { user: authUser } = useAuth();
  const user = useMemo(() => authUser || getCurrentUser("admin"), [authUser]);
  const [resolvedPermissions, setResolvedPermissions] = useState({});

  useEffect(() => {
    let isMounted = true;

    const resolvePermissions = async () => {
      if (!user || user.role === "ADMIN") {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      const existingPermissions = extractAdminPermissions(user);
      if (Object.keys(existingPermissions).length > 0) {
        if (isMounted) setResolvedPermissions(existingPermissions);
        return;
      }

      const roleId = extractAdminRoleId(user);
      if (!roleId) {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      try {
        const rolePermissions = await fetchAdminRolePermissions(roleId);
        if (isMounted) setResolvedPermissions(rolePermissions);
      } catch {
        if (isMounted) setResolvedPermissions({});
      }
    };

    resolvePermissions();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const activeMenuData = useMemo(() => {
    let menu = adminSidebarMenu;
    let rootKey = "food";
    if (isQuickAdmin) {
      menu = quickAdminSidebarMenu;
      rootKey = "quick";
    } else if (isCommonAdmin) {
      menu = commonAdminSidebarMenu;
      rootKey = "global";
    } else if (isPorterAdmin) {
      menu = porterAdminSidebarMenu;
      rootKey = "porter";
    } else if (isTaxiAdmin) {
      menu = taxiAdminSidebarMenu;
      rootKey = "taxi";
    } else if (isServiceProviderAdmin) {
      menu = serviceProviderAdminSidebarMenu;
      rootKey = "serviceProvider";
    } else if (isConstructionAdmin) {
      menu = constructionAdminSidebarMenu;
      rootKey = "construction";
    } else if (isSecurityAdmin) {
      menu = securityAdminSidebarMenu;
      rootKey = "security";
    } else if (isHotelAdmin) {
      menu = hotelAdminSidebarMenu;
      rootKey = "hotel";
    } else {
      menu = adminSidebarMenu;
      rootKey = "food";
    }

    // Special case for the "Module Switcher" or shared links if they exist
    // But since we are filtering the WHOLE menu based on the active admin context:
    if (isQuickAdmin && !enabledModules.quickCommerce) return [];
    if (isPorterAdmin && !enabledModules.porter) return [];
    if (isTaxiAdmin && !enabledModules.taxi) return [];
    if (isServiceProviderAdmin && !enabledModules.serviceProvider) return [];
    if (isConstructionAdmin && !enabledModules.construction) return [];
    if (isSecurityAdmin && enabledModules.security === false) return [];
    if (isHotelAdmin && enabledModules.hotel === false) return [];

    if (
      !isQuickAdmin &&
      !isCommonAdmin &&
      !isPorterAdmin &&
      !isTaxiAdmin &&
      !isServiceProviderAdmin &&
      !isConstructionAdmin &&
      !isSecurityAdmin &&
      !isHotelAdmin &&
      !enabledModules.food
    )
      return [];

    // Filter by permissions if employee
    if (user && user.role !== "ADMIN") {
      const permissions = resolvedPermissions;
      const filterMenuByPermissions = (menuList, parentKey) => {
        return menuList
          .map((item) => {
            if (!item.permissionKey) return null;
            const currentKey = `${parentKey}::${item.permissionKey}`;
            const hasView = permissions[currentKey]?.view === true;
            if (item.type === "section" && item.items) {
              if (!hasView) return null;
              const filteredItems = filterMenuByPermissions(
                item.items,
                currentKey,
              );
              if (filteredItems.length === 0) return null;
              return { ...item, items: filteredItems };
            }

            if (item.type === "expandable" && item.subItems) {
              if (!hasView) return null;
              const filteredSubItems = filterMenuByPermissions(
                item.subItems,
                currentKey,
              );
              if (filteredSubItems.length === 0) return null;
              return { ...item, subItems: filteredSubItems };
            }

            if (!hasView) return null;

            return item;
          })
          .filter(Boolean);
      };
      return filterMenuByPermissions(menu, rootKey);
    }

    return menu;
  }, [
    isQuickAdmin,
    isCommonAdmin,
    isPorterAdmin,
    isTaxiAdmin,
    isServiceProviderAdmin,
    isConstructionAdmin,
    isSecurityAdmin,
    isHotelAdmin,
    enabledModules,
    resolvedPermissions,
    user,
  ]);

  // Ensure expandable keys exist for whichever admin module is active (food/quick)
  useEffect(() => {
    const activeKeys = getExpandableSectionKeys(activeMenuData);
    setExpandedSections((prev) => {
      const next = { ...prev };
      activeKeys.forEach((key) => {
        if (typeof next[key] !== "boolean") {
          next[key] = false;
        }
      });
      return next;
    });
  }, [activeMenuData]);

  const canAccessFoodModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "food");
  const canAccessQuickModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "quick");
  const canAccessGlobalModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "global");
  const canAccessPorterModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "porter");
  const canAccessTaxiModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "taxi");
  const canAccessServiceProviderModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "serviceProvider");
  const canAccessConstructionModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "construction");
  const canAccessSecurityModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "security");
  const canAccessHotelModule =
    user?.role === "ADMIN" || hasAnyRootAccess(resolvedPermissions, "hotel");

  const switchAdminModule = (target) => {
    if (target === "quick") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/quick-commerce"
          : getFirstAccessibleAdminPath(
              quickAdminSidebarMenu,
              resolvedPermissions,
              "quick",
            ) || "/admin/quick-commerce";
      navigate(targetPath);
    } else if (target === "common") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/global-settings"
          : getFirstAccessibleAdminPath(
              commonAdminSidebarMenu,
              resolvedPermissions,
              "global",
            ) || "/admin/global-settings";
      navigate(targetPath);
    } else if (target === "porter") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/porter"
          : getFirstAccessibleAdminPath(
              porterAdminSidebarMenu,
              resolvedPermissions,
              "porter",
            ) || "/admin/porter";
      navigate(targetPath);
    } else if (target === "taxi") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/taxi"
          : getFirstAccessibleAdminPath(
              taxiAdminSidebarMenu,
              resolvedPermissions,
              "taxi",
            ) || "/admin/taxi";
      navigate(targetPath);
    } else if (target === "serviceProvider") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/home-service"
          : getFirstAccessibleAdminPath(
              serviceProviderAdminSidebarMenu,
              resolvedPermissions,
              "serviceProvider",
            ) || "/admin/home-service";
      navigate(targetPath);
    } else if (target === "hotel") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/hotel"
          : getFirstAccessibleAdminPath(hotelAdminSidebarMenu, resolvedPermissions, "hotel") || "/admin/hotel";
      navigate(targetPath);
    } else if (target === "security") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/security"
          : getFirstAccessibleAdminPath(securityAdminSidebarMenu, resolvedPermissions, "security") || "/admin/security";
      navigate(targetPath);
    } else if (target === "construction") {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/construction"
          : getFirstAccessibleAdminPath(
              constructionAdminSidebarMenu,
              resolvedPermissions,
              "construction",
            ) || "/admin/construction";
      navigate(targetPath);
    } else {
      const targetPath =
        user?.role === "ADMIN"
          ? "/admin/food"
          : getFirstAccessibleAdminPath(
              adminSidebarMenu,
              resolvedPermissions,
              "food",
            ) || "/admin/food";
      navigate(targetPath);
    }
    if (window.innerWidth < 1024 && onClose) {
      onClose();
    }
  };

  // Filter menu items based on search query
  const filteredMenuData = useMemo(() => {
    if (!searchQuery.trim()) {
      return activeMenuData;
    }

    const query = searchQuery.toLowerCase().trim();
    const filtered = [];

    activeMenuData.forEach((item) => {
      if (item.type === "link") {
        if (item.label.toLowerCase().includes(query)) {
          filtered.push(item);
        }
      } else if (item.type === "section") {
        const filteredItems = [];

        item.items.forEach((subItem) => {
          if (subItem.type === "link") {
            if (subItem.label.toLowerCase().includes(query)) {
              filteredItems.push(subItem);
            }
          } else if (subItem.type === "expandable") {
            const matchesLabel = subItem.label.toLowerCase().includes(query);
            const matchingSubItems =
              subItem.subItems?.filter((si) =>
                si.label.toLowerCase().includes(query),
              ) || [];

            if (matchesLabel || matchingSubItems.length > 0) {
              filteredItems.push({
                ...subItem,
                subItems: matchesLabel ? subItem.subItems : matchingSubItems,
              });
            }
          }
        });

        if (filteredItems.length > 0) {
          filtered.push({
            ...item,
            items: filteredItems,
          });
        }
      }
    });

    return filtered;
  }, [searchQuery, activeMenuData]);

  // Auto-expand sections with matches when searching
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();

      setExpandedSections((prev) => {
        const newExpandedState = { ...prev };

        activeMenuData.forEach((item) => {
          if (item.type === "section") {
            item.items.forEach((subItem) => {
              if (subItem.type === "expandable") {
                const matchesLabel = subItem.label
                  .toLowerCase()
                  .includes(query);
                const hasMatchingSubItems = subItem.subItems?.some((si) =>
                  si.label.toLowerCase().includes(query),
                );

                if (matchesLabel || hasMatchingSubItems) {
                  const sectionKey = subItem.label
                    .toLowerCase()
                    .replace(/\s+/g, "");
                  newExpandedState[sectionKey] = true;
                }
              }
            });
          }
        });

        return newExpandedState;
      });
    }
  }, [searchQuery, activeMenuData]);

  const isActive = (path, allPaths = []) => {
    const currentPath = location.pathname.replace(/\/+$/, "") || "/";
    const targetPath = String(path || "").replace(/\/+$/, "") || "/";
    const matchesPath = (candidatePath) =>
      currentPath === candidatePath ||
      currentPath.startsWith(`${candidatePath}/`);

    if (targetPath === "/admin" || targetPath === "/admin/food" || targetPath === "/admin/hotel") {
      return currentPath === targetPath;
    }

    // For subItems, check if this is the most specific match
    if (allPaths.length > 0) {
      // Sort paths by length (longest first) to find most specific match
      const sortedPaths = [...allPaths].sort((a, b) => b.length - a.length);
      const bestMatch = sortedPaths.find((candidatePath) =>
        matchesPath(String(candidatePath || "").replace(/\/+$/, "") || "/"),
      );
      return (
        (String(bestMatch || "").replace(/\/+$/, "") || "/") === targetPath
      );
    }

    return matchesPath(targetPath);
  };

  useEffect(() => {
    try {
      const currentState = JSON.parse(
        localStorage.getItem("admin_sidebar_state") || "{}",
      );
      localStorage.setItem(
        "admin_sidebar_state",
        JSON.stringify({
          ...currentState,
          expandedSections,
        }),
      );
    } catch (e) {
      debugError("Error saving sidebar state:", e);
    }
  }, [expandedSections]);

  const toggleSection = (sectionKey) => {
    setExpandedSections((prev) => {
      const isCurrentlyOpen = Boolean(prev[sectionKey]);
      const keys = Array.from(new Set([...Object.keys(prev), sectionKey]));

      // Accordion behavior:
      // 1) If current section is open -> close it.
      // 2) If current section is closed -> open it and close all others.
      if (isCurrentlyOpen) {
        return {
          ...prev,
          [sectionKey]: false,
        };
      }

      const next = {};
      keys.forEach((key) => {
        next[key] = key === sectionKey;
      });
      return next;
    });
  };

  const renderMenuItem = (item, index, isInSection = false) => {
    if (item.type === "link") {
      const Icon = iconMap[item.icon] || Utensils;
      return (
        <Link
          key={index}
          to={item.path}
          onClick={() => {
            if (window.innerWidth < 1024 && onClose) {
              onClose();
            }
          }}
          className={cn(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg transition-all duration-300 ease-out menu-item-animate text-left group",
            isInSection ? "text-sm font-semibold" : "text-sm",
            isActive(item.path)
              ? "bg-[#FFF3EB] text-[#FF6A00] border border-[#FFF3EB]/30 font-semibold shadow-xs"
              : "text-[#5C5247] hover:bg-[#FAF7F2] hover:text-[#1A1A1A]",
            isCollapsed && "justify-center px-2",
          )}
          style={{ animationDelay: `${index * 0.05}s` }}
          title={isCollapsed ? item.label : undefined}
        >
          <Icon
            className={cn(
              "shrink-0 transition-all duration-300 text-left",
              isInSection ? "w-4 h-4" : "w-4 h-4",
              isActive(item.path)
                ? "text-[#FF6A00] scale-110"
                : "text-[#5C5247] group-hover:text-[#1A1A1A]",
            )}
          />
          {!isCollapsed && (
            <div className="flex-1 flex items-center justify-between overflow-hidden">
              <span
                className={cn(
                  "text-left truncate",
                  isInSection ? "font-semibold" : "font-medium",
                )}
              >
                {item.label}
              </span>
              {getBadgeCount(item.label, item.path) > 0 && (
                <span className="shrink-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                  {getBadgeCount(item.label, item.path) > 99
                    ? "99+"
                    : getBadgeCount(item.label, item.path)}
                </span>
              )}
            </div>
          )}
          {isCollapsed && getBadgeCount(item.label, item.path) > 0 && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-600 rounded-full border-2 border-neutral-950" />
          )}
        </Link>
      );
    }

    if (item.type === "expandable") {
      const Icon = iconMap[item.icon] || Utensils;
      const sectionKey = item.label.toLowerCase().replace(/\s+/g, "");
      const isExpanded = expandedSections[sectionKey] || false;

      if (isCollapsed) {
        return (
          <div
            key={index}
            className="menu-item-animate"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <button
              onClick={() => toggleSection(sectionKey)}
              className={cn(
                "w-full flex items-center justify-center px-2 py-2 rounded-lg transition-all duration-300 ease-out text-sm font-medium",
                "text-[#5C5247] hover:bg-[#FAF7F2] hover:text-[#1A1A1A]",
              )}
              title={item.label}
            >
              <div className="relative">
                <Icon className="w-4 h-4 shrink-0 text-[#5C5247] transition-transform duration-300" />
                {getBadgeCount(item.label, item.path) > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-600 rounded-full border-2 border-neutral-950" />
                )}
              </div>
            </button>
          </div>
        );
      }

      return (
        <div
          key={index}
          className="menu-item-animate"
          style={{ animationDelay: `${index * 0.05}s` }}
        >
          <button
            onClick={() => toggleSection(sectionKey)}
            className={cn(
              "w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg transition-all duration-300 ease-out text-sm font-medium text-left",
              "text-[#5C5247] hover:bg-[#FAF7F2] hover:text-[#1A1A1A]",
            )}
          >
            <div className="flex items-center gap-2.5 text-left flex-1 min-w-0">
              <Icon className="w-4 h-4 shrink-0 text-[#5C5247] transition-transform duration-300" />
              <span className="font-medium text-left truncate">
                {item.label}
              </span>
              {getBadgeCount(item.label, item.path) > 0 && (
                <span className="shrink-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                  {getBadgeCount(item.label, item.path) > 99
                    ? "99+"
                    : getBadgeCount(item.label, item.path)}
                </span>
              )}
            </div>
            <div
              className="transition-transform duration-300 shrink-0"
              style={{
                transform: isExpanded ? "rotate(0deg)" : "rotate(-90deg)",
              }}
            >
              <ChevronDown className="w-4 h-4 shrink-0 text-[#5C5247]" />
            </div>
          </button>
          {isExpanded && item.subItems && (
            <div className="ml-5 mt-1 space-y-1 border-neutral-800/60 pl-3 submenu-animate overflow-hidden">
              {item.subItems.map((subItem, subIndex) => {
                const allSubPaths = item.subItems.map((si) => si.path);
                const subItemLabel =
                  subItem.label ||
                  subItem.title ||
                  subItem.name ||
                  (subItem.permissionKey === "modules" ? "Modules" : "");
                return (
                  <Link
                    key={subIndex}
                    to={subItem.path}
                    onClick={() => {
                      if (window.innerWidth < 1024 && onClose) {
                        onClose();
                      }
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-1.5 rounded-md transition-all duration-300 ease-out text-sm font-normal text-left",
                      isActive(subItem.path, allSubPaths)
                        ? "bg-[#FFF3EB] text-[#FF6A00] font-semibold shadow-xs"
                        : "text-[#5C5247] hover:bg-[#FAF7F2] hover:text-[#1A1A1A]",
                    )}
                    style={{ animationDelay: `${subIndex * 0.03}s` }}
                    title={subItemLabel}
                  >
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full shrink-0 transition-all duration-300",
                        isActive(subItem.path, allSubPaths)
                          ? "bg-[#FF6A00] scale-125"
                          : "bg-[#5C5247]",
                      )}
                    ></span>
                    <span className="block min-w-[120px] text-left text-sm font-medium leading-5 text-current">
                      {subItemLabel}
                    </span>
                    {getBadgeCount(subItemLabel, subItem.path) > 0 && (
                      <span className="shrink-0 bg-red-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-1 min-w-[18px] text-center">
                        {getBadgeCount(subItemLabel, subItem.path) > 99
                          ? "99+"
                          : getBadgeCount(subItemLabel, subItem.path)}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  // Tab order matches the service picker.
  const moduleTabs = [
    {
      key: "construction",
      label: "Construction",
      enabled: enabledModules.construction,
      visible: canAccessConstructionModule,
      active: isConstructionAdmin,
      onClick: () => switchAdminModule("construction"),
    },
    {
      key: "security",
      label: "Security",
      enabled: enabledModules.security !== false,
      visible: canAccessSecurityModule,
      active: isSecurityAdmin,
      onClick: () => switchAdminModule("security"),
    },
    {
      key: "serviceProvider",
      label: "Home Service",
      enabled: enabledModules.serviceProvider,
      visible: canAccessServiceProviderModule,
      active: isServiceProviderAdmin,
      onClick: () => switchAdminModule("serviceProvider"),
    },
    {
      key: "hotel",
      label: "Hotel",
      enabled: enabledModules.hotel !== false,
      visible: canAccessHotelModule,
      active: isHotelAdmin,
      onClick: () => switchAdminModule("hotel"),
    },
    {
      key: "food",
      label: "Food",
      enabled: enabledModules.food,
      visible: canAccessFoodModule,
      active:
        !isQuickAdmin &&
        !isCommonAdmin &&
        !isPorterAdmin &&
        !isTaxiAdmin &&
        !isServiceProviderAdmin &&
        !isConstructionAdmin &&
        !isSecurityAdmin &&
        !isHotelAdmin,
      onClick: () => switchAdminModule("food"),
    },
    {
      key: "quick",
      label: "Quick",
      enabled: enabledModules.quickCommerce,
      visible: canAccessQuickModule,
      active: isQuickAdmin,
      onClick: () => switchAdminModule("quick"),
    },
    {
      key: "taxi",
      label: "Taxi",
      enabled: enabledModules.taxi,
      visible: canAccessTaxiModule,
      active: isTaxiAdmin,
      onClick: () => switchAdminModule("taxi"),
    },
    {
      key: "porter",
      label: "Porter",
      enabled: enabledModules.porter,
      visible: canAccessPorterModule,
      active: isPorterAdmin,
      onClick: () => switchAdminModule("porter"),
    },
  ];

  const visibleModuleTabs = moduleTabs.filter(
    (tab) => tab.enabled && tab.visible,
  );

  const moduleTabColors = {
    food: "bg-orange-500 shadow-orange-500/30",
    quick: "bg-green-500 shadow-green-500/30",
    porter: "bg-[#3B82F6] shadow-[#3B82F6]/30",
    taxi: "bg-red-500 shadow-red-500/30",
    serviceProvider: "bg-violet-500 shadow-violet-500/30",
    construction: "bg-amber-500 shadow-amber-500/30",
    security: "bg-[#A97E2C] shadow-[#A97E2C]/30",
    hotel: "bg-[#003B97] shadow-[#003B97]/30",
  };

  return (
    <>
      <style>{`
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateX(-10px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        
        @keyframes expandDown {
          from {
            opacity: 0;
            max-height: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            max-height: 500px;
            transform: translateY(0);
          }
        }
        
        .menu-item-animate {
          animation: slideIn 0.3s ease-out forwards;
        }
        
        .submenu-animate {
          animation: expandDown 0.3s ease-out forwards;
        }
        
        .admin-sidebar-scroll {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue', sans-serif;
        }
        
        .admin-sidebar-scroll::-webkit-scrollbar {
          width: 2px;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(0, 0, 0, 0.1);
          border-radius: 10px;
          transition: background 0.2s ease;
        }
        .admin-sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(0, 0, 0, 0.2);
        }
        .admin-sidebar-scroll:hover::-webkit-scrollbar {
          width: 6px;
        }
        .admin-sidebar-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(0, 0, 0, 0.15) transparent;
        }
        
        .admin-sidebar-responsive-bg {
          background-color: #000000 !important;
          color: #f8fafc;
          border-color: #262626 !important;
        }
        @media (min-width: 1024px) {
          .admin-sidebar-responsive-bg {
            background-color: #000000 !important;
          }
        }

        .admin-sidebar-responsive-bg [class*="text-[#5C5247]"],
        .admin-sidebar-responsive-bg [class*="text-[#7C7062]"],
        .admin-sidebar-responsive-bg [class*="text-[#1A1A1A]"] {
          color: #d1d5db !important;
        }

        .admin-sidebar-responsive-bg [class*="border-[#EDE8E0]"],
        .admin-sidebar-responsive-bg [class*="border-[#D4CBBF]"] {
          border-color: #262626 !important;
        }

        .admin-sidebar-responsive-bg [class*="bg-[#ffffffcc]"],
        .admin-sidebar-responsive-bg [class*="bg-[#FAF7F2]"] {
          background-color: #111111 !important;
        }

        .admin-sidebar-responsive-bg input {
          background-color: #111111 !important;
          border-color: #262626 !important;
          color: #f8fafc !important;
        }

        .admin-sidebar-responsive-bg input::placeholder {
          color: #9ca3af !important;
        }
      `}</style>
      <div
        className={cn(
          "admin-sidebar-responsive-bg backdrop-blur-md border-r border-[#EDE8E0] h-screen fixed left-0 top-0 z-[100] flex flex-col overflow-hidden shadow-xs",
          "transform transition-all duration-300 ease-in-out",
          "lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
          isCollapsed ? "w-20" : "w-80",
        )}
      >
        {/* Header with Logo and Brand */}
        <div className="shrink-0 px-3 py-3 border-b border-[#EDE8E0] bg-transparent animate-[fadeIn_0.4s_ease-out]">
          <div className="flex items-center justify-between mb-3">
            {!isCollapsed && (
              <div className="flex items-center gap-2 animate-[slideIn_0.3s_ease-out]">
                <div className="w-48 h-16 rounded-lg flex items-center justify-start pl-2 shadow-black/20">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={companyName || getCompanyName()}
                      className="w-44 h-14 object-contain"
                      loading="lazy"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  ) : (
                    <span className="brand-wordmark text-sm font-bold text-[#1A1A1A] px-2 truncate">
                      {companyName || getCompanyName()}
                    </span>
                  )}
                </div>
              </div>
            )}
            {isCollapsed && (
              <div className="w-full flex items-center justify-center">
                <div className="w-12 h-12 rounded-lg bg-neutral-100 flex items-center justify-center shadow-md shadow-neutral-200/50 ring-1 ring-neutral-200">
                  {faviconUrl ? (
                    <img
                      src={faviconUrl}
                      alt={companyName || getCompanyName()}
                      className="w-10 h-10 object-contain"
                      loading="lazy"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  ) : (
                    <span className="text-xs font-bold text-[#1A1A1A] uppercase">
                      {(companyName || getCompanyName())[0]}
                    </span>
                  )}
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={toggleCollapse}
                className="text-[#5C5247] hover:text-[#1A1A1A] transition-all duration-200 hover:scale-110 p-1.5 rounded-lg hover:bg-neutral-100"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={onClose}
                className="lg:hidden text-[#5C5247] hover:text-[#1A1A1A] transition-all duration-200 hover:scale-110"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Admin Panel Label */}
          {!isCollapsed && (
            <div className="mb-3 animate-[slideIn_0.4s_ease-out_0.1s_both] bg-transparent">
              <h2 className="text-xs font-bold text-[#5C5247] uppercase tracking-wider text-left">
                Admin Panel
              </h2>
              <div className="mt-2 space-y-2">
                <div
                  className="grid gap-0.5 rounded-lg border border-[#EDE8E0] bg-[#ffffffcc] p-0.5"
                  style={{
                    // Wrap module tabs into rows so labels stay readable.
                    gridTemplateColumns: `repeat(${Math.min(Math.max(visibleModuleTabs.length, 1), 3)}, minmax(0, 1fr))`,
                  }}
                  role="tablist"
                  aria-label="Switch admin module"
                >
                  {visibleModuleTabs.map((tab) => (
                    <button
                      key={`${tab.key}-module-btn`}
                      type="button"
                      role="tab"
                      aria-selected={tab.active}
                      title={tab.comingSoon ? `${tab.label} (coming soon)` : tab.label}
                      disabled={tab.comingSoon}
                      onClick={tab.onClick}
                      className={cn(
                        "min-w-0 h-5 min-h-0 rounded-md px-0.5 py-0 text-[8px] font-bold uppercase leading-none transition-all whitespace-normal",
                        // A long label such as "Construction" needs tighter spacing to fit its third of the row.
                        tab.label.length > 8 ? "tracking-tighter" : "tracking-wide",
                        tab.comingSoon
                          ? "cursor-not-allowed text-gray-600"
                          : tab.active
                            ? cn("text-white shadow-[0_3px_8px_rgba(0,0,0,0.25)]", moduleTabColors[tab.key] || "bg-gray-600")
                            : "text-gray-300 hover:text-white hover:bg-white/10",
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {canAccessGlobalModule && (
                  <button
                    key="global-settings-btn"
                    type="button"
                    onClick={() => switchAdminModule("common")}
                    className={cn(
                      "flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold transition-all",
                      isCommonAdmin
                        ? "border-[#FF6A00] bg-[#FFF4EC] text-[#FF6A00]"
                        : "border-[#EDE8E0] bg-transparent text-[#7C7062] hover:border-[#D4CBBF] hover:bg-[#ffffffcc] hover:text-[#1A1A1A]",
                    )}
                  >
                    <Settings className="h-3.5 w-3.5 shrink-0" />
                    <span>Global Settings</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Search Bar */}
          {!isCollapsed && (
            <div className="relative animate-[slideIn_0.4s_ease-out_0.2s_both]">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[#5C5247] w-4 h-4 z-10 transition-colors duration-200" />
              <Input
                type="text"
                placeholder="Search Menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  "w-full pl-9 py-2 bg-[#ffffffcc] border border-[#EDE8E0] rounded-lg text-sm text-[#1A1A1A] placeholder:text-[#7C7062] focus:outline-none focus:ring-2 focus:ring-[#FF6A00]/40 focus:border-[#FF6A00]/40 transition-all duration-200 text-left",
                  searchQuery ? "pr-9" : "pr-3",
                )}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-[#5C5247] hover:text-[#1A1A1A] transition-all duration-200 hover:scale-110 z-10"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav className="admin-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-3 space-y-2">
          {filteredMenuData.length === 0 && searchQuery.trim() ? (
            <div className="px-3 py-12 text-left animate-[fadeIn_0.4s_ease-out]">
              <p className="text-[#5C5247] text-sm font-medium text-left">
                No menu items found
              </p>
              <p className="text-neutral-400 text-sm mt-2 text-left">
                Try a different search term
              </p>
            </div>
          ) : (
            filteredMenuData.map((item, index) => {
              if (item.type === "link") {
                return renderMenuItem(item, index);
              }

              if (item.type === "section") {
                return (
                  <div
                    key={index}
                    className={cn(
                      index > 0 ? "mt-2 pt-2 border-t border-[#EDE8E0]" : "",
                      "animate-[fadeIn_0.4s_ease-out]",
                    )}
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    {!isCollapsed && (item.label || item.title) && (
                      <div className="px-3 py-1 mb-1">
                        <span className="text-[#5C5247] font-bold text-[10px] uppercase tracking-wider text-left">
                          {item.label || item.title}
                        </span>
                      </div>
                    )}
                    <div className="space-y-1">
                      {item.items.map((subItem, subIndex) =>
                        renderMenuItem(subItem, `${index}-${subIndex}`, true),
                      )}
                    </div>
                  </div>
                );
              }

              return null;
            })
          )}
        </nav>
      </div>
    </>
  );
}
