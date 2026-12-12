// Logo, App Settings, Customization and Toggles moved to the developer panel (/developer). Modules shows only the
// modules the developer allows the admin to switch.
export const commonAdminSidebarMenu = [
  {
    type: "section",
    label: "Settings",
    permissionKey: "settings",
    items: [
      {
        type: "link",
        label: "Admin Settings",
        permissionKey: "admin_settings",
        path: "/admin/global-settings/admin",
        icon: "UserCog",
      },
      {
        type: "link",
        label: "Modules",
        permissionKey: "modules",
        path: "/admin/global-settings/modules",
        icon: "LayoutGrid",
      },
    ],
  },
  {
    type: "section",
    label: "Finance",
    permissionKey: "finance",
    items: [
      {
        type: "link",
        label: "DP Withdrawal Requests",
        permissionKey: "dp_withdrawal_requests",
        path: "/admin/global-settings/delivery-withdrawals",
        icon: "Banknote",
      },
      {
        type: "link",
        label: "Driver Min Wallet",
        permissionKey: "driver_min_wallet",
        path: "/admin/global-settings/driver-min-wallet",
        icon: "Wallet",
      },
    ],
  },
];
