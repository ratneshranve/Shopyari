import React, { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Loader from "@/modules/Food/components/Loader";
import amcAdminApi from "../services/amcAdminApi";

const Services = React.lazy(() => import("../pages/Services"));
const Packages = React.lazy(() => import("../pages/Packages"));
// The request and quotation screens are the Construction ones, pointed at the AMC API.
const PackageRequests = React.lazy(() => import("@/modules/construction/admin/pages/PackageRequests"));
const PackageQuotations = React.lazy(() => import("@/modules/construction/admin/pages/PackageQuotations"));

/** AMC admin routes, mounted at /admin/amc. */
export default function AmcAdminRoutes() {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route index element={<Navigate to="packages" replace />} />
        <Route path="packages" element={<Packages />} />
        <Route path="services" element={<Services />} />
        <Route path="requests" element={<PackageRequests key="amc" segment="amc" api={amcAdminApi} />} />
        <Route path="quotations" element={<PackageQuotations key="amc" segment="amc" api={amcAdminApi} />} />
        <Route path="*" element={<Navigate to="/admin/amc/packages" replace />} />
      </Routes>
    </Suspense>
  );
}
