import { useLocation } from "react-router-dom";
import constructionApi from "./services/api";

/**
 * Where the customer pages that follow a Construction booking (site visit, quotation, project) live and which API
 * they call. Kept as a lookup so those pages stay independent of the exact paths.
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
};

// eslint-disable-next-line no-unused-vars
export const flavorForPath = (pathname = "") => FLAVORS.construction;

export const useFlavor = () => flavorForPath(useLocation().pathname);
