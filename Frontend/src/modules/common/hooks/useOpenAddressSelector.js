import { useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { buildAddressSelectorNavigation } from "@food/utils/addressSelectorNavigation";

/**
 * Opens the app-wide address selector (/cart/address-selector) — the one page every
 * module uses to change location. After a pick it returns to `from`, by default the
 * page it was opened from. `module` defaults to the one that page belongs to.
 */
export function useOpenAddressSelector(module) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return useCallback(
    ({ from = `${pathname}${search}`, replace = false } = {}) => {
      const target = buildAddressSelectorNavigation({ from, module });
      navigate(`${target.pathname}${target.search}`, { state: target.state, replace });
    },
    [navigate, pathname, search, module],
  );
}
