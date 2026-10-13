/**
 * AMC admin sidebar. Section `permissionKey`s mirror the backend's `amc::*` keys
 * (core/constants/permissions.js), so an employee's role filters this menu the
 * same way it gates the API.
 */
export const amcAdminSidebarMenu = [
  {
    type: "section",
    title: "Catalogue",
    permissionKey: "catalog",
    items: [
      { type: "link", label: "Plans", icon: "Package", path: "/admin/amc/packages", permissionKey: "list" },
      { type: "link", label: "Services", icon: "ClipboardList", path: "/admin/amc/services", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Site visits",
    permissionKey: "requests",
    items: [
      { type: "link", label: "Requests", icon: "ClipboardCheck", path: "/admin/amc/requests", permissionKey: "list" },
    ],
  },
  {
    type: "section",
    title: "Quotations",
    permissionKey: "quotations",
    items: [
      { type: "link", label: "Quotations", icon: "FileText", path: "/admin/amc/quotations", permissionKey: "list" },
    ],
  },
];
