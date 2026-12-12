import { Navigate, Outlet, useLocation } from "react-router-dom"
import { useAuthStore } from "@hotelapp/core/auth/auth.store.js"
import { hasPermission, permissionForPath } from "../constants/permissions.js"

// superAdminOnly: requires the main ADMIN account (sub admins sent to dashboard).
// permission: requires the given permission if user is a sub-admin.
// byPath: picks the permission from the current URL (see constants/permissions.js). The server enforces the same rules.
export default function ProtectedRoute({ superAdminOnly = false, permission = null, byPath = false }) {
  const { token, role, user } = useAuthStore()
  const location = useLocation()

  if (!token || role !== "admin") {
    return <Navigate to="/admin/hotel/login" replace state={{ from: location.pathname }} />
  }
  if (superAdminOnly && user?.role !== "ADMIN") {
    return <Navigate to="/admin/hotel" replace />
  }
  const needed = permission || (byPath ? permissionForPath(location.pathname) : null)
  if (!hasPermission(user, needed)) {
    return <Navigate to="/admin/hotel" replace />
  }
  return <Outlet />
}
