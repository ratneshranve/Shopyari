import { lazy } from 'react'

const AdminRoutes = lazy(() => import('@hotelapp/modules/admin/routes.jsx'))
const UserRoutes = lazy(() => import('@hotelapp/modules/user/routes.jsx'))
const HotelRoutes = lazy(() => import('@hotelapp/modules/hotel/routes.jsx'))

// Each module owns its own routes; the app only mounts them by prefix.
export const moduleRoutes = [
  { path: '/admin/hotel/*', element: <AdminRoutes /> },
  { path: '/hotel-partner/*', element: <HotelRoutes /> },
  { path: '/*', element: <UserRoutes /> },
]
