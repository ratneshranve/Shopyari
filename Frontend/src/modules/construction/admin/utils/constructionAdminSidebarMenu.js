export const constructionAdminSidebarMenu = [
  {
    type: "section",
    title: "Overview",
    permissionKey: "reports",
    items: [
      {
        type: "link",
        label: "Dashboard",
        icon: "LayoutDashboard",
        path: "/admin/construction/dashboard",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "End to End Services",
    permissionKey: "settings",
    items: [
      {
        type: "expandable",
        label: "Residential",
        icon: "Building2",
        permissionKey: "list",
        subItems: [
          {
            label: "Packages",
            path: "/admin/construction/end-to-end/residential/packages",
            permissionKey: "list",
          },
          {
            label: "Requests",
            path: "/admin/construction/end-to-end/residential/requests",
            permissionKey: "list",
          },
          {
            label: "Quotations",
            path: "/admin/construction/end-to-end/residential/quotations",
            permissionKey: "list",
          },
        ],
      },
      {
        type: "expandable",
        label: "Commercial",
        icon: "Briefcase",
        permissionKey: "list",
        subItems: [
          {
            label: "Packages",
            path: "/admin/construction/end-to-end/commercial/packages",
            permissionKey: "list",
          },
          {
            label: "Requests",
            path: "/admin/construction/end-to-end/commercial/requests",
            permissionKey: "list",
          },
          {
            label: "Quotations",
            path: "/admin/construction/end-to-end/commercial/quotations",
            permissionKey: "list",
          },
        ],
      },
    ],
  },
  {
    type: "section",
    title: "Budget Friendly Services",
    permissionKey: "settings",
    items: [
      {
        type: "link",
        label: "Services",
        icon: "Receipt",
        path: "/admin/construction/budget-friendly",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Requests",
        icon: "ClipboardList",
        path: "/admin/construction/budget-friendly/requests",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Quotations",
        icon: "FileSignature",
        path: "/admin/construction/budget-friendly/quotations",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Material Services",
    permissionKey: "settings",
    items: [
      {
        type: "link",
        label: "Materials",
        icon: "Package",
        path: "/admin/construction/materials",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Requests",
        icon: "ClipboardList",
        path: "/admin/construction/material-requests",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Projects",
    permissionKey: "projects",
    items: [
      {
        type: "link",
        label: "Project Register",
        icon: "ClipboardList",
        path: "/admin/construction/projects",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Disputes",
    permissionKey: "disputes",
    items: [
      {
        type: "link",
        label: "Dispute Queue",
        icon: "Scale",
        path: "/admin/construction/disputes",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Payment",
    permissionKey: "payments",
    items: [
      {
        type: "link",
        label: "User Payment",
        icon: "Wallet",
        path: "/admin/construction/payments/user",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Contractor Payment",
        icon: "HardHat",
        path: "/admin/construction/payments/contractor",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Contractor Commission",
        icon: "Receipt",
        path: "/admin/construction/payments/commission",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Records",
    permissionKey: "reports",
    items: [
      {
        type: "link",
        label: "Reports",
        icon: "BarChart3",
        path: "/admin/construction/reports",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Activity Record",
        icon: "History",
        path: "/admin/construction/activity",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Contractors",
    permissionKey: "contractors",
    items: [
      {
        type: "link",
        label: "Approval Queue",
        icon: "UserCheck",
        path: "/admin/construction/contractors",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Catalogue",
    permissionKey: "settings",
    items: [
      {
        type: "link",
        label: "Categories",
        icon: "FolderTree",
        path: "/admin/construction/categories",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Services",
        icon: "HardHat",
        path: "/admin/construction/services",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Banners",
        icon: "Image",
        path: "/admin/construction/banners",
        permissionKey: "list",
      },
    ],
  },
  {
    type: "section",
    title: "Configuration",
    permissionKey: "settings",
    items: [
      {
        type: "link",
        label: "Module Settings",
        icon: "SlidersHorizontal",
        path: "/admin/construction/settings",
        permissionKey: "list",
      },
      {
        type: "link",
        label: "Dev Settings",
        icon: "Database",
        path: "/admin/construction/dev-settings",
        permissionKey: "list",
      },
    ],
  },
];
