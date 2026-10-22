import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/**
 * Round back button pinned to the top-left of a partner app's login page.
 * Always returns to the partner app picker (/all/vendorapps), not browser history,
 * so it works even when the login page was opened directly.
 */
export default function BackToVendorAppsButton() {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      aria-label="Back to partner apps"
      onClick={() => navigate("/all/vendorapps")}
      className="fixed left-3 top-3 z-50 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md transition hover:scale-105 active:scale-95"
    >
      <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
    </button>
  );
}
