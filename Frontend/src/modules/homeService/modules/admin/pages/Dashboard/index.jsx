import { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@food/components/ui/select";
import {
  PageHeader,
  SectionCard,
  StatCard,
  EmptyState,
  KpiGridSkeleton,
  JUST_ORDER_CHART,
} from "@/shared/components/admin";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ShoppingBag,
  CreditCard,
  Truck,
  Receipt,
  IndianRupee,
  Store,
  UserCheck,
  Package,
  UserCircle,
  Clock,
  CheckCircle,
  XCircle,
  Percent,
  FileText,
  TrendingDown,
} from "lucide-react";
import { getDashboardStats, getRevenueAnalytics } from "../../../../services/adminDashboardService";
import api from "../../../../services/api";
import { categoryService } from "../../../../services/catalogService";
import { useAuth } from "@core/context/AuthContext";
import { getCurrentUser } from "@food/utils/auth";
import {
  canAccessAdminPath,
  extractAdminPermissions,
  extractAdminRoleId,
  fetchAdminRolePermissions,
} from "@food/utils/adminPermissions";

const INR_SYMBOL = "\u20B9";

function formatCurrency(amount, options = {}) {
  const numericAmount = Number(amount || 0);
  const formattedAmount = numericAmount.toLocaleString("en-IN", options);
  return `${INR_SYMBOL}${formattedAmount}`;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const user = useMemo(() => authUser || getCurrentUser("admin"), [authUser]);
  const [selectedZone, setSelectedZone] = useState("all");
  const [selectedPeriod, setSelectedPeriod] = useState("overall");
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);
  const [revenueAnalyticsData, setRevenueAnalyticsData] = useState([]);
  const [zones, setZones] = useState([]);
  const [totalServicesCount, setTotalServicesCount] = useState(0);
  const [resolvedPermissions, setResolvedPermissions] = useState({});

  // Permissions resolving (matching AdminHome)
  useEffect(() => {
    let isMounted = true;

    const resolvePermissions = async () => {
      if (!user || user.role === "ADMIN") {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      const existingPermissions = extractAdminPermissions(user);
      if (Object.keys(existingPermissions).length > 0) {
        if (isMounted) setResolvedPermissions(existingPermissions);
        return;
      }

      const roleId = extractAdminRoleId(user);
      if (!roleId) {
        if (isMounted) setResolvedPermissions({});
        return;
      }

      try {
        const rolePermissions = await fetchAdminRolePermissions(roleId);
        if (isMounted) setResolvedPermissions(rolePermissions);
      } catch {
        if (isMounted) setResolvedPermissions({});
      }
    };

    resolvePermissions();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const canAccessPath = useCallback(
    (path) => canAccessAdminPath(user, resolvedPermissions, path),
    [user, resolvedPermissions]
  );

  // Fetch zones for Home Service filter
  useEffect(() => {
    const fetchZones = async () => {
      try {
        const res = await api.get("/admin/zones");
        const list =
          res.data?.data?.zones ||
          res.data?.zones ||
          (Array.isArray(res.data) ? res.data : []);
        setZones(Array.isArray(list) ? list : []);
      } catch (err) {
        console.warn("Error fetching zones:", err);
        setZones([]);
      }
    };

    fetchZones();
  }, []);

  // Fetch catalog / categories count
  useEffect(() => {
    const fetchCatalogCount = async () => {
      try {
        const res = await categoryService.getAll();
        const list =
          res?.data?.categories ||
          res?.categories ||
          (Array.isArray(res?.data) ? res.data : []);
        setTotalServicesCount(Array.isArray(list) ? list.length : 0);
      } catch {
        setTotalServicesCount(0);
      }
    };

    fetchCatalogCount();
  }, []);

  // Fetch dashboard stats from backend when filters change
  useEffect(() => {
    let isMounted = true;

    const fetchStats = async () => {
      try {
        setIsLoading(true);

        let apiPeriod = "monthly";
        let startDate = new Date();
        let endDate = new Date().toISOString();

        if (selectedPeriod === "today") {
          apiPeriod = "daily";
          startDate.setHours(0, 0, 0, 0);
        } else if (selectedPeriod === "week") {
          apiPeriod = "daily";
          const day = startDate.getDay();
          const diff = startDate.getDate() - day + (day === 0 ? -6 : 1);
          startDate = new Date(startDate.setDate(diff));
          startDate.setHours(0, 0, 0, 0);
        } else if (selectedPeriod === "month") {
          apiPeriod = "daily";
          startDate = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
          startDate.setHours(0, 0, 0, 0);
        } else if (selectedPeriod === "year") {
          apiPeriod = "monthly";
          startDate = new Date(startDate.getFullYear(), 0, 1);
          startDate.setHours(0, 0, 0, 0);
        } else if (selectedPeriod === "overall") {
          apiPeriod = "monthly";
          startDate = null;
        }

        const params = {
          ...(startDate ? { startDate: startDate.toISOString() } : {}),
          ...(endDate && selectedPeriod !== "overall" ? { endDate } : {}),
          ...(selectedZone !== "all" ? { zoneId: selectedZone } : {}),
        };

        const [statsRes, revRes] = await Promise.allSettled([
          getDashboardStats(params),
          getRevenueAnalytics({ period: apiPeriod, ...params }),
        ]);

        if (isMounted) {
          if (statsRes.status === "fulfilled" && statsRes.value?.success) {
            setDashboardData(statsRes.value.data);
          } else {
            setDashboardData(null);
          }

          if (revRes.status === "fulfilled" && revRes.value?.success) {
            const raw = revRes.value.data?.revenueData || [];
            const sorted = [...raw].sort(
              (a, b) => new Date(a._id || a.date) - new Date(b._id || b.date)
            );
            setRevenueAnalyticsData(sorted);
          } else {
            setRevenueAnalyticsData([]);
          }
        }
      } catch (err) {
        if (isMounted) {
          setDashboardData(null);
          setRevenueAnalyticsData([]);
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchStats();
    return () => {
      isMounted = false;
    };
  }, [selectedZone, selectedPeriod]);

  // Extract core metrics
  const stats = dashboardData?.stats || {};
  const recentBookingsList = dashboardData?.recentBookings || [];

  const revenueTotal = stats.totalRevenue || 0;
  const totalBookingsCount = stats.totalBookings || 0;
  const activeBookingsTotal = stats.pendingBookings || 0;
  const completedBookings = stats.completedBookings || 0;
  const cancelledBookings = stats.cancelledBookings || 0;
  const pendingBookings = stats.pendingBookings || 0;

  const totalUsers = stats.totalUsers || 0;
  const totalVendors = stats.totalVendors || 0;
  const pendingVendors = stats.pendingVendors || 0;

  const finance = stats.finance || {};
  const platformFeeTotal = finance.platformGross || 0;
  const partnerNetPayout = finance.partnerNetPayout || 0;
  const partnerGross = finance.partnerGross || 0;
  const partnerTaxable = finance.partnerTaxable || 0;
  const partnerGst = finance.partnerGst || 0;
  const platformTaxable = finance.platformTaxable || 0;
  const platformGst = finance.platformGst || 0;
  const vendorCommission = finance.vendorCommission || 0;
  const bookingCollections = finance.bookingCollections || revenueTotal;
  const gstTotal = (platformGst || 0) + (partnerGst || 0);
  const totalAdminEarnings = platformFeeTotal;

  const pendingWithdrawals = stats.pendingWithdrawals || 0;
  const pendingWithdrawalAmount = stats.pendingWithdrawalAmount || 0;
  const pendingSettlements = stats.pendingSettlements || 0;
  const pendingSettlementAmount = stats.pendingSettlementAmount || 0;

  // Monthly data formatted for recharts
  const monthlyData = useMemo(() => {
    if (!revenueAnalyticsData || revenueAnalyticsData.length === 0) {
      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
      ];
      return monthNames.map((month) => ({ month, revenue: 0, orders: 0 }));
    }

    return revenueAnalyticsData.map((item) => {
      let label = item.date || item._id || "";
      if (label.includes("-")) {
        const parts = label.split("-");
        if (parts.length === 2) {
          const monthIndex = parseInt(parts[1], 10) - 1;
          const monthNames = [
            "Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
          ];
          label = monthNames[monthIndex] || label;
        } else if (parts.length === 3) {
          const monthIndex = parseInt(parts[1], 10) - 1;
          const monthNames = [
            "Jan", "Feb", "Mar", "Apr", "May", "Jun",
            "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
          ];
          label = `${parts[2]} ${monthNames[monthIndex] || ""}`;
        }
      }
      return {
        month: label,
        revenue: item.revenue || 0,
        orders: item.bookings || item.orders || 0,
      };
    });
  }, [revenueAnalyticsData]);

  // Booking stats for Donut & States
  const bookingStats = useMemo(() => {
    return [
      { label: "Completed", value: completedBookings, color: JUST_ORDER_CHART.success },
      { label: "Active", value: activeBookingsTotal, color: JUST_ORDER_CHART.info },
      { label: "Cancelled", value: cancelledBookings, color: JUST_ORDER_CHART.danger },
      { label: "Pending", value: pendingBookings, color: JUST_ORDER_CHART.warning },
    ];
  }, [completedBookings, activeBookingsTotal, cancelledBookings, pendingBookings]);

  const pieData = useMemo(() => {
    return bookingStats.map((item) => ({
      name: item.label,
      value: item.value,
      fill: item.color,
    }));
  }, [bookingStats]);

  const periodLabel =
    selectedPeriod === "overall"
      ? "Overall"
      : selectedPeriod === "today"
      ? "Today's"
      : `This ${selectedPeriod}'s`;

  const totalRevenueHelper = [
    `Platform: ${formatCurrency(platformFeeTotal)}`,
    `GST: ${formatCurrency(gstTotal)}`,
    `Partner Net: ${formatCurrency(partnerNetPayout)}`,
  ].join(" + ");

  const showInitialSkeleton = isLoading && !dashboardData;

  const bookingRoutes = {
    Completed: "/admin/home-service/bookings",
    Active: "/admin/home-service/bookings",
    Cancelled: "/admin/home-service/bookings",
    Pending: "/admin/home-service/bookings",
  };

  // Live signals activity feed from recent bookings
  const activityFeed = useMemo(() => {
    if (!recentBookingsList || recentBookingsList.length === 0) return [];
    return recentBookingsList.slice(0, 15).map((b) => {
      const isCompleted = b.status === "completed";
      const isCancelled = b.status === "cancelled";
      const isPending = b.status === "pending" || b.status === "requested";
      const type = isCompleted
        ? "order_delivered"
        : isCancelled
        ? "order_cancelled"
        : isPending
        ? "order_pending"
        : "service";
      const timeStr = b.createdAt
        ? new Date(b.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "Recent";

      return {
        title: `Booking #${b.id || b._id?.slice?.(-6) || "N/A"} - ${
          b.serviceType || "Home Service"
        }`,
        detail: `Customer: ${b.user?.name || "Customer"} • ${formatCurrency(
          b.price || 0
        )} • Status: ${b.status || "Active"}`,
        time: timeStr,
        type,
        bookingId: b._id || b.id,
      };
    });
  }, [recentBookingsList]);

  return (
    <div className="just-order-theme-scope min-h-full bg-background">
      <div className="mx-auto w-full px-4 py-6 sm:px-6 lg:px-8 max-w-[1600px]">
        <div className="space-y-6">
          <PageHeader
            eyebrow="Admin Overview"
            title="Operations Command"
            description={`${periodLabel} performance across your service network`}
            actions={
              <>
                {isLoading && (
                  <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
                    <span className="h-2 w-2 animate-ping rounded-full bg-primary/70" />
                    Updating metrics…
                  </span>
                )}
                <Select value={selectedZone} onValueChange={setSelectedZone}>
                  <SelectTrigger className="h-10 min-w-[160px] rounded-xl border-border bg-card text-foreground shadow-sm">
                    <SelectValue placeholder="All zones" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-card text-foreground">
                    <SelectItem value="all">All zones</SelectItem>
                    {zones.map((zone) => (
                      <SelectItem
                        key={zone._id || zone.id}
                        value={zone._id || zone.id}
                      >
                        {zone.zoneName || zone.name || "Unnamed Zone"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                  <SelectTrigger className="h-10 min-w-[140px] rounded-xl border-border bg-card text-foreground shadow-sm">
                    <SelectValue placeholder="Overall" />
                  </SelectTrigger>
                  <SelectContent className="border-border bg-card text-foreground">
                    <SelectItem value="overall">Overall</SelectItem>
                    <SelectItem value="today">Today</SelectItem>
                    <SelectItem value="week">This week</SelectItem>
                    <SelectItem value="month">This month</SelectItem>
                    <SelectItem value="year">This year</SelectItem>
                  </SelectContent>
                </Select>
              </>
            }
          />

          {/* Main KPI Grid */}
          {showInitialSkeleton ? (
            <KpiGridSkeleton count={8} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                title="Gross revenue"
                value={formatCurrency(revenueTotal)}
                helper={`${periodLabel} transaction volume`}
                icon={<ShoppingBag className="h-5 w-5" />}
                to="/admin/home-service/reports"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Bookings processed"
                value={activeBookingsTotal.toLocaleString("en-IN")}
                helper="Bookings currently being processed"
                icon={<Activity className="h-5 w-5" />}
                to="/admin/home-service/bookings"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Platform fee"
                value={formatCurrency(platformFeeTotal)}
                helper={`Platform service fees: ${periodLabel}`}
                icon={<CreditCard className="h-5 w-5" />}
                to="/admin/home-service/payments/revenue"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Partner payouts"
                value={formatCurrency(partnerNetPayout)}
                helper={`Net payout to partners: ${periodLabel}`}
                icon={<Truck className="h-5 w-5" />}
                to="/admin/home-service/settlements"
                canAccess={canAccessPath}
              />
              <StatCard
                title="GST"
                value={formatCurrency(gstTotal)}
                helper={`Total tax collected: ${periodLabel}`}
                icon={<Receipt className="h-5 w-5" />}
                to="/admin/home-service/payments/gst"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Platform Total"
                value={formatCurrency(totalAdminEarnings, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
                helper={totalRevenueHelper}
                icon={<IndianRupee className="h-5 w-5" />}
                to="/admin/home-service/payments/revenue"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Total service providers"
                value={totalVendors.toLocaleString("en-IN")}
                helper="Approved service partners"
                icon={<Store className="h-5 w-5" />}
                to="/admin/home-service/vendors/all"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Provider request pending"
                value={pendingVendors.toLocaleString("en-IN")}
                helper="Awaiting approval"
                icon={<UserCheck className="h-5 w-5" />}
                to="/admin/home-service/vendors/all"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Pending withdrawals"
                value={formatCurrency(pendingWithdrawalAmount)}
                helper={`${pendingWithdrawals} requests awaiting review`}
                icon={<Clock className="h-5 w-5" />}
                to="/admin/home-service/settlements/withdrawals"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Pending settlements"
                value={formatCurrency(pendingSettlementAmount)}
                helper={`${pendingSettlements} requests awaiting review`}
                icon={<CreditCard className="h-5 w-5" />}
                to="/admin/home-service/settlements/pending"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Total services"
                value={totalServicesCount.toLocaleString("en-IN")}
                helper="Active service categories"
                icon={<Package className="h-5 w-5" />}
                to="/admin/home-service/user-categories/templates/NORMAL_SERVICE/manage"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Total customers"
                value={totalUsers.toLocaleString("en-IN")}
                helper="Registered users"
                icon={<UserCircle className="h-5 w-5" />}
                to="/admin/home-service/users/all"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Pending bookings"
                value={pendingBookings.toLocaleString("en-IN")}
                helper="Bookings awaiting processing"
                icon={<Clock className="h-5 w-5" />}
                to="/admin/home-service/bookings"
                canAccess={canAccessPath}
              />
              <StatCard
                title="Completed bookings"
                value={completedBookings.toLocaleString("en-IN")}
                helper="Successfully fulfilled"
                icon={<CheckCircle className="h-5 w-5" />}
                to="/admin/home-service/bookings"
                canAccess={canAccessPath}
              />
            </div>
          )}

          {/* Revenue trajectory + Booking mix */}
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard
              className="lg:col-span-2"
              title="Revenue trajectory"
              subtitle="Commission and gross revenue with monthly booking volume"
            >
              <div className="h-80 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart
                    data={monthlyData}
                    margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                        <stop
                          offset="5%"
                          stopColor={JUST_ORDER_CHART.primary}
                          stopOpacity={0.22}
                        />
                        <stop
                          offset="95%"
                          stopColor={JUST_ORDER_CHART.primary}
                          stopOpacity={0}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke={JUST_ORDER_CHART.grid}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke={JUST_ORDER_CHART.axis}
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                    />
                    <YAxis
                      stroke={JUST_ORDER_CHART.axis}
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={48}
                    />
                    <Tooltip
                      cursor={JUST_ORDER_CHART.tooltip.cursor}
                      contentStyle={JUST_ORDER_CHART.tooltip.contentStyle}
                      labelStyle={JUST_ORDER_CHART.tooltip.labelStyle}
                      itemStyle={JUST_ORDER_CHART.tooltip.itemStyle}
                    />
                    <Legend iconType="circle" formatter={legendFormatter} />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke={JUST_ORDER_CHART.primary}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#revFill)"
                      name="Gross revenue"
                    />
                    <Bar
                      dataKey="orders"
                      fill={JUST_ORDER_CHART.info}
                      radius={[6, 6, 0, 0]}
                      name="Bookings"
                      barSize={10}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Booking mix"
              subtitle="Distribution by state"
              action={
                <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                  {bookingStats.reduce((s, o) => s + o.value, 0)} bookings
                </span>
              }
            >
              <div className="h-72 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={4}
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={index} fill={entry.fill} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={JUST_ORDER_CHART.tooltip.contentStyle}
                      labelStyle={JUST_ORDER_CHART.tooltip.labelStyle}
                      itemStyle={JUST_ORDER_CHART.tooltip.itemStyle}
                    />
                    <Legend iconType="circle" formatter={legendFormatter} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {bookingStats.map((item) => (
                  <div
                    key={item.label}
                    onClick={() =>
                      navigate(
                        bookingRoutes[item.label] ||
                          "/admin/home-service/bookings"
                      )
                    }
                    className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-3 py-2 transition-all hover:border-primary/30 hover:bg-secondary/60"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full transition-transform group-hover:scale-125"
                        style={{ background: item.color }}
                      />
                      <p className="text-sm text-foreground">{item.label}</p>
                    </div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          {/* Momentum + Live signals + Booking states */}
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard
              title="Momentum snapshot"
              action={
                <span className="text-xs text-muted-foreground">
                  Summary: {totalBookingsCount} Bookings
                </span>
              }
            >
              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={monthlyData.slice(-6)}
                    margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="4 4"
                      stroke={JUST_ORDER_CHART.grid}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke={JUST_ORDER_CHART.axis}
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                    />
                    <YAxis
                      stroke={JUST_ORDER_CHART.axis}
                      tickLine={false}
                      axisLine={false}
                      fontSize={12}
                      width={40}
                    />
                    <Tooltip
                      cursor={JUST_ORDER_CHART.tooltip.cursor}
                      contentStyle={JUST_ORDER_CHART.tooltip.contentStyle}
                      labelStyle={JUST_ORDER_CHART.tooltip.labelStyle}
                      itemStyle={JUST_ORDER_CHART.tooltip.itemStyle}
                    />
                    <Legend iconType="circle" formatter={legendFormatter} />
                    <Bar
                      dataKey="orders"
                      fill={JUST_ORDER_CHART.primary}
                      radius={[8, 8, 0, 0]}
                      name="Bookings"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>

            <SectionCard
              title="Live signals"
              subtitle="Ops notes and service health"
              flush
            >
              <div className="just-order-scroll h-[300px] space-y-3 overflow-y-auto p-5">
                {activityFeed.length === 0 ? (
                  <EmptyState
                    icon={<Activity className="h-10 w-10" />}
                    title="No recent signals"
                    description="Live operational updates will appear here as they happen."
                  />
                ) : (
                  activityFeed.map((item, idx) => {
                    const getIcon = (type) => {
                      switch (type) {
                        case "order_pending":
                          return (
                            <Clock className="h-4 w-4 text-[var(--just-order-warning)]" />
                          );
                        case "order_delivered":
                          return (
                            <CheckCircle className="h-4 w-4 text-[var(--just-order-success)]" />
                          );
                        case "order_cancelled":
                          return (
                            <XCircle className="h-4 w-4 text-[var(--just-order-danger)]" />
                          );
                        default:
                          return (
                            <Activity className="h-4 w-4 text-muted-foreground" />
                          );
                      }
                    };

                    return (
                      <div
                        key={idx}
                        onClick={() => navigate("/admin/home-service/bookings")}
                        className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-3 py-3 transition-all hover:border-primary/30 hover:bg-secondary/50"
                      >
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                          {getIcon(item.type)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {item.title}
                            </p>
                            <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                              {item.time}
                            </span>
                          </div>
                          <p className="line-clamp-1 text-xs text-muted-foreground">
                            {item.detail}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </SectionCard>

            <SectionCard
              title="Booking states"
              subtitle="Quick glance by status"
            >
              <div className="grid gap-3">
                {bookingStats.map((item) => (
                  <div
                    key={item.label}
                    onClick={() =>
                      navigate(
                        bookingRoutes[item.label] ||
                          "/admin/home-service/bookings"
                      )
                    }
                    className="group flex cursor-pointer items-center justify-between rounded-xl border border-border bg-card px-3 py-3 transition-all hover:border-primary/30 hover:bg-secondary/50"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold transition-transform group-hover:scale-110"
                        style={{
                          background: `${item.color}1A`,
                          color: item.color,
                        }}
                      >
                        {item.label.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <p className="text-sm text-foreground group-hover:font-medium">
                          {item.label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Tracked in {selectedPeriod}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-foreground">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          {/* Service Provider & Platform Finance Breakdown */}
          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard
              title="Service Provider / Partner Finance"
              subtitle="Partner gross, taxable amount, GST, and payouts"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatCard
                  title="Partner Gross"
                  value={formatCurrency(partnerGross)}
                  helper="Base earnings"
                  icon={<Store className="h-4 w-4" />}
                  to="/admin/home-service/payments/vendors"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Partner Taxable"
                  value={formatCurrency(partnerTaxable)}
                  helper="Taxable base"
                  icon={<FileText className="h-4 w-4" />}
                  to="/admin/home-service/payments/taxes"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Partner GST"
                  value={formatCurrency(partnerGst)}
                  helper="Tax deducted"
                  icon={<Percent className="h-4 w-4" />}
                  to="/admin/home-service/payments/gst"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Partner Net Payout"
                  value={formatCurrency(partnerNetPayout)}
                  helper="Disbursable"
                  icon={<TrendingDown className="h-4 w-4" />}
                  to="/admin/home-service/settlements/withdrawals"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Commission Deducted"
                  value={formatCurrency(vendorCommission)}
                  helper="Platform fees"
                  icon={<Percent className="h-4 w-4" />}
                  to="/admin/home-service/commission"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Pending Withdrawals"
                  value={formatCurrency(pendingWithdrawalAmount)}
                  helper={`${pendingWithdrawals} requests`}
                  icon={<Clock className="h-4 w-4" />}
                  to="/admin/home-service/settlements/withdrawals"
                  canAccess={canAccessPath}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="Admin Platform Finance"
              subtitle="Collections, platform margins, GST, and pending settlements"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatCard
                  title="Collections"
                  value={formatCurrency(bookingCollections)}
                  helper="Gross collections"
                  icon={<CreditCard className="h-4 w-4" />}
                  to="/admin/home-service/payments/overview"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Platform Fee"
                  value={formatCurrency(platformFeeTotal)}
                  helper="Admin margin"
                  icon={<IndianRupee className="h-4 w-4" />}
                  to="/admin/home-service/payments/revenue"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Platform Taxable"
                  value={formatCurrency(platformTaxable)}
                  helper="Net taxable"
                  icon={<FileText className="h-4 w-4" />}
                  to="/admin/home-service/payments/revenue"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Platform GST"
                  value={formatCurrency(platformGst)}
                  helper="Tax payable"
                  icon={<Percent className="h-4 w-4" />}
                  to="/admin/home-service/payments/gst"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Pending Settlements"
                  value={formatCurrency(pendingSettlementAmount)}
                  helper={`${pendingSettlements} requests`}
                  icon={<Clock className="h-4 w-4" />}
                  to="/admin/home-service/settlements/pending"
                  canAccess={canAccessPath}
                />
                <StatCard
                  title="Total Margin Net"
                  value={formatCurrency(totalAdminEarnings)}
                  helper="Net admin earnings"
                  icon={<IndianRupee className="h-4 w-4" />}
                  to="/admin/home-service/reports"
                  canAccess={canAccessPath}
                />
              </div>
            </SectionCard>
          </div>
        </div>
      </div>
    </div>
  );
}

function legendFormatter(value) {
  return <span style={{ color: "#1A1A1A", fontSize: 12 }}>{value}</span>;
}
