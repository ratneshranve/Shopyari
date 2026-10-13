/**
 * QR Security admin sidebar. Section `permissionKey`s mirror the backend's
 * `security::*` keys (core/constants/permissions.js), so an employee's role
 * filters this menu the same way it gates the API.
 */
export const securityAdminSidebarMenu = [
  {
    type: "section",
    title: "Overview",
    permissionKey: "dashboard",
    items: [{ type: "link", label: "Dashboard", icon: "LayoutDashboard", path: "/admin/security/dashboard", permissionKey: "list" }],
  },
  {
    type: "section",
    title: "Operations",
    permissionKey: "tags",
    items: [{ type: "link", label: "Tags & owners", icon: "ClipboardList", path: "/admin/security/tags", permissionKey: "list" }],
  },
  {
    type: "section",
    title: "Alerts",
    permissionKey: "alerts",
    items: [{ type: "link", label: "All alerts", icon: "Bell", path: "/admin/security/alerts", permissionKey: "list" }],
  },
  {
    type: "section",
    title: "Trust & safety",
    permissionKey: "abuse",
    items: [{ type: "link", label: "Abuse reports", icon: "AlertTriangle", path: "/admin/security/abuse", permissionKey: "list" }],
  },
  {
    type: "section",
    title: "Configuration",
    permissionKey: "settings",
    items: [
      { type: "link", label: "Alert reasons", icon: "MessageSquare", path: "/admin/security/reasons", permissionKey: "list" },
      { type: "link", label: "Settings", icon: "Settings", path: "/admin/security/settings", permissionKey: "list" },
    ],
  },
];
