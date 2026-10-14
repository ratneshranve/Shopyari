import { Navigate, useSearchParams } from "react-router-dom";

// Module key (as stored in `selected_module`) → the profile's `?from=` value.
const SOURCE_BY_MODULE_KEY = {
  food: "food",
  quickCommerce: "quick",
  taxi: "taxi",
  porter: "porter",
  serviceProvider: "services",
  construction: "construction",
  amc: "amc",
  security: "security",
};

const selectedModuleSource = () => {
  try {
    return SOURCE_BY_MODULE_KEY[localStorage.getItem("selected_module")] || null;
  } catch {
    return null;
  }
};

/**
 * Stands in for a module's old profile page: every module opens the one global
 * profile (/profile), which lists the module it came from first.
 *
 * `source` names the module; when a route serves several modules (Food's profile also
 * opens from the Taxi and Porter tabs), leave it out and the last module the user
 * picked is used.
 */
export default function GlobalProfileRedirect({ source }) {
  const [searchParams] = useSearchParams();
  const from = source || searchParams.get("from") || selectedModuleSource() || "food";
  return <Navigate to={`/profile?from=${encodeURIComponent(from)}`} replace />;
}
