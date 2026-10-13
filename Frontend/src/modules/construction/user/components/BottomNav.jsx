import React, { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { ClipboardList, FileText, HardHat, Home, User } from "lucide-react";
import UserBottomNav from "@/shared/layout/UserBottomNav";
import { flavorForPath } from "../flavor";

/**
 * Customer tabs for the Construction apps, and for AMC, which follows the same shape:
 * home, the booked visits, quotations, projects and profile. Which set of addresses
 * applies is decided by where the customer currently is.
 */
const ConstructionBottomNav = () => {
  const location = useLocation();

  const items = useMemo(() => {
    const path = location.pathname;
    const flavor = flavorForPath(path);
    const isAmc = flavor.key === "amc";
    const isHome = path === flavor.home || path === `${flavor.home}/`;
    const isSiteVisits = path.startsWith(flavor.visits);
    const isQuotes = path.startsWith(flavor.quotes);
    const isProjects = path.startsWith(flavor.projects);
    const isProfile = path.startsWith(flavor.profile);

    return [
      { id: "home", label: "Home", icon: Home, to: flavor.home, active: isHome },
      {
        id: "site-visits",
        label: isAmc ? "My Plans" : "Site Visits",
        icon: ClipboardList,
        to: flavor.visits,
        active: isSiteVisits,
        fillWhenActive: false,
      },
      {
        id: "quotes",
        label: "My Quotes",
        icon: FileText,
        to: flavor.quotes,
        active: isQuotes,
        fillWhenActive: false,
      },
      {
        id: "projects",
        label: "Projects",
        icon: HardHat,
        to: flavor.projects,
        active: isProjects,
        fillWhenActive: false,
      },
      {
        id: "profile",
        label: "Profile",
        icon: User,
        to: flavor.profile,
        active: isProfile,
        fillWhenActive: false,
      },
    ];
  }, [location.pathname]);

  return <UserBottomNav items={items} ariaLabel={flavorForPath(location.pathname).key === "amc" ? "AMC navigation" : "Construction navigation"} />;
};

export default React.memo(ConstructionBottomNav);
