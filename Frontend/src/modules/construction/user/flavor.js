import { useLocation } from "react-router-dom";
import constructionApi from "./services/api";
import amcApi from "@/modules/amc/user/services/api";

/**
 * Construction and AMC share one booking engine, so the customer pages that follow a
 * booking (site visit, quotation, project) serve both. The only differences are where
 * they live and which API gate they call, and both follow from the URL: anything under
 * /amc is AMC, everything else is Construction.
 */
const FLAVORS = {
  construction: {
    key: "construction",
    home: "/construction",
    visits: "/construction/site-visits",
    visitPath: (id) => `/construction/site-visits/${id}`,
    quotes: "/construction/quotations",
    quotePath: (id) => `/construction/quotations/visit/${id}`,
    projects: "/construction/projects",
    projectPath: (id) => `/construction/projects/${id}`,
    profile: "/construction/profile",
    api: constructionApi,
    visitNoun: "site visit",
    projectsQuery: {},
  },
  amc: {
    key: "amc",
    home: "/amc",
    visits: "/amc/visits",
    visitPath: (id) => `/amc/visits/${id}`,
    quotes: "/amc/quotes",
    quotePath: (id) => `/amc/quotes/${id}`,
    projects: "/amc/projects",
    projectPath: (id) => `/amc/projects/${id}`,
    profile: "/amc/profile",
    // Booking-following calls go through /amc; project calls are the shared ones.
    api: {
      ...constructionApi,
      listMySiteVisits: amcApi.listMySiteVisits,
      getMySiteVisit: amcApi.getMySiteVisit,
      regenerateVisitOtp: amcApi.regenerateVisitOtp,
      acceptSiteVisitContract: amcApi.acceptSiteVisitContract,
      declineSiteVisitContract: amcApi.declineSiteVisitContract,
    },
    visitNoun: "inspection visit",
    projectsQuery: { segment: "amc" },
  },
};

export const flavorForPath = (pathname = "") => (
  pathname === "/amc" || pathname.startsWith("/amc/") ? FLAVORS.amc : FLAVORS.construction
);

export const useFlavor = () => flavorForPath(useLocation().pathname);
