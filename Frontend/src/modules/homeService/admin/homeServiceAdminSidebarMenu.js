/**
 * SMSPRO admin-sidebar menu for the Home Service module (Doormeets admin pages, normal-service
 * scope). Rendered by SMSPRO's own AdminSidebar whenever the URL is under /admin/home-service.
 */
const P = '/admin/home-service';

export const homeServiceAdminSidebarMenu = [
  {
    type: 'section',
    title: 'Overview',
    permissionKey: 'overview',
    items: [{ type: 'link', label: 'Dashboard', icon: 'LayoutDashboard', path: `${P}/dashboard`, permissionKey: 'list' }],
  },
  {
    type: 'section',
    title: 'Catalog',
    permissionKey: 'catalog',
    items: [
      {
        type: 'link',
        label: 'Normal Service Catalog',
        icon: 'FolderTree',
        path: `${P}/user-categories/templates/NORMAL_SERVICE/manage`,
        permissionKey: 'list',
      },
      {
        type: 'expandable',
        label: 'Home Management',
        icon: 'LayoutGrid',
        permissionKey: 'home',
        subItems: [
          { label: 'Banners & Home Sections', path: `${P}/user-categories/home`, permissionKey: 'list' },
          { label: 'Combined Categories', path: `${P}/user-categories/combined-categories`, permissionKey: 'list' },
          { label: 'Professions', path: `${P}/user-categories/professions`, permissionKey: 'list' },
          { label: 'Provider Privacy Policy', path: `${P}/user-categories/vendor-privacy-policy`, permissionKey: 'list' },
        ],
      },
    ],
  },
  {
    type: 'section',
    title: 'Zones',
    permissionKey: 'zones',
    items: [
      { type: 'link', label: 'Zone Management', icon: 'MapPin', path: `${P}/zone`, permissionKey: 'list' },
      { type: 'link', label: 'Coverage Heatmap', icon: 'Globe', path: `${P}/heatmap`, permissionKey: 'list' },
    ],
  },
  {
    type: 'section',
    title: 'Service Providers',
    permissionKey: 'providers',
    items: [
      {
        type: 'expandable',
        label: 'Service Providers',
        icon: 'Briefcase',
        permissionKey: 'list',
        subItems: [
          { label: 'All Providers', path: `${P}/vendors/all`, permissionKey: 'list' },
          { label: 'Provider Bookings', path: `${P}/vendors/bookings`, permissionKey: 'list' },
          { label: 'Provider Analytics', path: `${P}/vendors/analytics`, permissionKey: 'list' },
          { label: 'Provider Payments', path: `${P}/vendors/payments`, permissionKey: 'list' },
          { label: 'Provider Wallets', path: `${P}/vendor-wallets`, permissionKey: 'list' },
        ],
      },
<<<<<<< HEAD
      { type: 'link', label: 'Offline Requests', icon: 'Calendar', path: `${P}/provider-offline-requests`, permissionKey: 'list' },
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
      { type: 'link', label: 'Category Requests', icon: 'FolderPlus', path: `${P}/vendor-requests`, permissionKey: 'list' },
      { type: 'link', label: 'Provider App Dashboard', icon: 'Smartphone', path: `${P}/vendor-dashboard`, permissionKey: 'list' },
    ],
  },
  {
    type: 'section',
    title: 'Bookings',
    permissionKey: 'bookings',
    items: [
      {
        type: 'expandable',
        label: 'Bookings',
        icon: 'Receipt',
        permissionKey: 'list',
        subItems: [
          { label: 'All Bookings', path: `${P}/bookings`, permissionKey: 'list' },
          { label: 'Create Booking', path: `${P}/bookings/create-self`, permissionKey: 'list' },
          { label: 'Booking Tracking', path: `${P}/bookings/tracking`, permissionKey: 'list' },
          { label: 'Reassignments', path: `${P}/bookings/reassignments`, permissionKey: 'list' },
        ],
      },
      {
        type: 'expandable',
        label: 'Customers',
        icon: 'Users',
        permissionKey: 'customers',
        subItems: [
          { label: 'All Customers', path: `${P}/users/all`, permissionKey: 'list' },
          { label: 'Customer Bookings', path: `${P}/users/bookings`, permissionKey: 'list' },
        ],
      },
      { type: 'link', label: 'Reviews', icon: 'MessageSquare', path: `${P}/reviews`, permissionKey: 'list' },
    ],
  },
  {
    type: 'section',
    title: 'Finance',
    permissionKey: 'finance',
    items: [
      {
        type: 'expandable',
        label: 'Payments',
        icon: 'CreditCard',
        permissionKey: 'payments',
        subItems: [
          { label: 'Payment Overview', path: `${P}/payments/overview`, permissionKey: 'list' },
          { label: 'Customer Payments', path: `${P}/payments/users`, permissionKey: 'list' },
          { label: 'Provider Payments', path: `${P}/payments/vendors`, permissionKey: 'list' },
          { label: 'Admin Revenue', path: `${P}/payments/revenue`, permissionKey: 'list' },
          { label: 'Tax / GST', path: `${P}/payments/gst`, permissionKey: 'list' },
          { label: 'Payment Reports', path: `${P}/payments/reports`, permissionKey: 'list' },
        ],
      },
      {
        type: 'expandable',
        label: 'Settlements',
        icon: 'PiggyBank',
        permissionKey: 'settlements',
        subItems: [
          { label: 'Pending', path: `${P}/settlements/pending`, permissionKey: 'list' },
          { label: 'Withdrawals', path: `${P}/settlements/withdrawals`, permissionKey: 'list' },
          { label: 'Providers with Due', path: `${P}/settlements/vendors`, permissionKey: 'list' },
          { label: 'History', path: `${P}/settlements/history`, permissionKey: 'list' },
        ],
      },
      { type: 'link', label: 'Financial', icon: 'IndianRupee', path: `${P}/settings/financial`, permissionKey: 'list' },
      { type: 'link', label: 'Reports', icon: 'FileText', path: `${P}/reports`, permissionKey: 'list' },
    ],
  },
  {
    type: 'section',
    title: 'Marketing',
    permissionKey: 'marketing',
    items: [
      { type: 'link', label: 'Offer Banners', icon: 'Image', path: `${P}/offer-banners`, permissionKey: 'list' },
      { type: 'link', label: 'Promo Codes', icon: 'Ticket', path: `${P}/promos`, permissionKey: 'list' },
      { type: 'link', label: 'Notifications', icon: 'Bell', path: `${P}/notifications`, permissionKey: 'list' },
    ],
  },
  {
    type: 'section',
    title: 'Configuration',
    permissionKey: 'settings',
    items: [
      { type: 'link', label: 'Settings', icon: 'Settings', path: `${P}/settings`, permissionKey: 'list' },
      { type: 'link', label: 'About Page', icon: 'FileText', path: `${P}/settings/about`, permissionKey: 'list' },
    ],
  },
];
