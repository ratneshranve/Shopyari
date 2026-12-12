import { Navigate, useLocation } from 'react-router-dom'

/** Guests sign in with their Shopyari account and come back to the page they wanted. */
export function ShopyariLogin({ to }) {
  const { state } = useLocation()
  const back = to || state?.from || '/hotel'
  return <Navigate to={`/user/auth/login?redirect=${encodeURIComponent(back)}`} replace />
}

/** Hotel admins sign in with their Shopyari admin account. */
export function ShopyariAdminLogin() {
  return <Navigate to="/admin/login" replace state={{ from: '/admin/hotel' }} />
}
