import {
  HiOutlineSquares2X2,
  HiOutlineCube,
  HiOutlineCurrencyDollar,
  HiOutlineUser,
  HiOutlineTruck,
  HiOutlineArchiveBox,
  HiOutlineChartBarSquare,
  HiOutlineCreditCard,
  HiOutlineMapPin,
  HiOutlineTag,
  HiOutlineQuestionMarkCircle,
  HiOutlineBell,
} from "react-icons/hi2";

/** Seller panel sections — drives the sidebar, the mobile Explore sheet and page header icons. */
export const sellerNavItems = [
  { label: "Dashboard", path: "/seller", icon: HiOutlineSquares2X2, end: true },
  { label: "Products", path: "/seller/products", icon: HiOutlineCube },
  { label: "Stock", path: "/seller/inventory", icon: HiOutlineArchiveBox },
  { label: "Orders", path: "/seller/orders", icon: HiOutlineTruck },
  { label: "Returns", path: "/seller/returns", icon: HiOutlineArchiveBox },
  { label: "Track Orders", path: "/seller/tracking", icon: HiOutlineMapPin },
  {
    label: "Sales Reports",
    path: "/seller/analytics",
    icon: HiOutlineChartBarSquare,
  },
  {
    label: "Money Request",
    path: "/seller/withdrawals",
    icon: HiOutlineCurrencyDollar,
  },
  {
    label: "Payment History",
    path: "/seller/transactions",
    icon: HiOutlineCreditCard,
  },
  {
    label: "Coupons",
    path: "/seller/coupons",
    icon: HiOutlineTag,
  },
  {
    label: "Earnings",
    path: "/seller/earnings",
    icon: HiOutlineCurrencyDollar,
  },
  { label: "Profile", path: "/seller/profile", icon: HiOutlineUser },
  { label: "Notifications", path: "/seller/notifications", icon: HiOutlineBell },
  { label: "Help Center", path: "/seller/support", icon: HiOutlineQuestionMarkCircle },
];

const SECTION_PATHS = [
  ["Operations", ["/seller", "/seller/orders", "/seller/returns", "/seller/tracking"]],
  ["Catalog", ["/seller/products", "/seller/inventory", "/seller/coupons"]],
  ["Finance", ["/seller/earnings", "/seller/analytics", "/seller/transactions", "/seller/withdrawals"]],
  ["Account", ["/seller/profile", "/seller/notifications", "/seller/support"]],
];

/** The same sections grouped for the sidebar; Orders carries the pending-orders badge. */
export const sellerNavGroups = SECTION_PATHS.map(([label, paths]) => ({
  label,
  items: paths
    .map((path) => sellerNavItems.find((item) => item.path === path))
    .filter(Boolean)
    .map((item) => (item.path === "/seller/orders" ? { ...item, badge: true } : item)),
}));
