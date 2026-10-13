import React, { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Loader from "@/modules/Food/components/Loader";

const Dashboard = React.lazy(() => import("./pages/Dashboard"));
const Tags = React.lazy(() => import("./pages/Tags"));
const Alerts = React.lazy(() => import("./pages/Alerts"));
const Abuse = React.lazy(() => import("./pages/Abuse"));
const Reasons = React.lazy(() => import("./pages/Reasons"));
const Settings = React.lazy(() => import("./pages/Settings"));

/**
 * QR Security admin. Every path stays registered under this prefix: the admin
 * router's catch-all redirects unknown paths to /admin/food.
 */
export default function SecurityAdminRoutes() {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route index element={<Navigate to="/admin/security/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="tags" element={<Tags />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="abuse" element={<Abuse />} />
        <Route path="reasons" element={<Reasons />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/admin/security/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
