/* eslint-disable react-refresh/only-export-components */
/**
 * Home Service ⇄ SMSPRO URL adapter.
 *
 * The Home Service screens (ported from Doormeets) were written for an app where the customer
 * lives at /user/*, the service provider at /vendor/* and the admin at /admin/*. Inside SMSPRO
 * those paths belong to other modules, so the real URLs are:
 *
 *   /user/*    →  /services/*            (customer)
 *   /vendor/*  →  /service-provider/*    (service provider)
 *   /admin/*   →  /admin/home-service/*  (admin panel)
 *
 * Every Home Service file imports react-router-dom through this module. Outgoing navigation
 * (navigate / Link / NavLink / Navigate) is translated to the real URL, and useLocation()
 * reports the path in the original form, so the ported code works unchanged.
 */
import { forwardRef, useCallback, useMemo } from 'react';
import * as RR from 'react-router-dom';

export * from 'react-router-dom';

// SMSPRO owns sign-in for customers and admins.
const SPECIAL = {
  '/user/login': '/user/auth/login',
  '/user/signup': '/user/auth/login',
  '/user/welcome': '/user/auth/login',
  '/admin/login': '/admin/login',
  '/': '/services/home',
  '/Home': '/services/home',
};

const RULES = [
  ['/admin/home-service', '/admin/home-service'], // already outer form
  ['/service-provider', '/service-provider'],
  ['/services', '/services'],
  ['/user', '/services'],
  ['/vendor', '/service-provider'],
  ['/worker', '/service-provider'],
  ['/admin', '/admin/home-service'],
];

const swapPrefix = (pathname, from, to) => {
  if (pathname === from) return to;
  if (pathname.startsWith(`${from}/`)) return `${to}${pathname.slice(from.length)}`;
  return null;
};

/** Inner (Doormeets) path → real SMSPRO URL. Leaves relative paths and anything else alone. */
export const toOuterPath = (pathname) => {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return pathname;
  const [path, rest = ''] = pathname.split(/(?=[?#])/);
  if (SPECIAL[path]) return SPECIAL[path] + rest;
  for (const [from, to] of RULES) {
    const swapped = swapPrefix(path, from, to);
    if (swapped !== null) return swapped + rest;
  }
  return pathname;
};

/** Real SMSPRO URL → inner (Doormeets) path. */
export const toInnerPath = (pathname) => {
  if (typeof pathname !== 'string') return pathname;
  return (
    swapPrefix(pathname, '/admin/home-service', '/admin')
    ?? swapPrefix(pathname, '/service-provider', '/vendor')
    ?? swapPrefix(pathname, '/services', '/user')
    ?? pathname
  );
};

const mapTo = (to) => {
  if (typeof to === 'string') return toOuterPath(to);
  if (to && typeof to === 'object' && typeof to.pathname === 'string') {
    return { ...to, pathname: toOuterPath(to.pathname) };
  }
  return to;
};

export function useNavigate() {
  const navigate = RR.useNavigate();
  return useCallback((to, options) => (typeof to === 'number' ? navigate(to) : navigate(mapTo(to), options)), [navigate]);
}

export function useLocation() {
  const location = RR.useLocation();
  return useMemo(() => ({ ...location, pathname: toInnerPath(location.pathname) }), [location]);
}

export const Link = forwardRef(function HomeServiceLink({ to, ...props }, ref) {
  return <RR.Link ref={ref} to={mapTo(to)} {...props} />;
});

export const NavLink = forwardRef(function HomeServiceNavLink({ to, ...props }, ref) {
  return <RR.NavLink ref={ref} to={mapTo(to)} {...props} />;
});

export function Navigate({ to, ...props }) {
  return <RR.Navigate to={mapTo(to)} {...props} />;
}

/** For plain (non-React) code that sets window.location directly. */
export const goTo = (path, { replace = false } = {}) => {
  const target = toOuterPath(path);
  if (replace) window.location.replace(target);
  else window.location.href = target;
};

/** The current page path in inner (Doormeets) form, for plain JS outside components. */
export const currentInnerPath = () => toInnerPath(window.location.pathname);
