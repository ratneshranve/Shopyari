import React, { useMemo, useState, useEffect, useCallback } from "react";
import {
  Plus, Search, Ticket, Eye, Pencil, Trash2, Percent, IndianRupee, Upload, Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  PageHeader, SectionCard, StatCard, AdminTable, FilterBar,
  FormLayout, FormSection, FormRow, FormField, StatusBadge,
} from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import porterAdminApi from "../services/adminApi";
import { formatCurrency, formatDateTime } from "../utils/porterTableHelpers";

const DISCOUNT_TYPES = ["percentage", "flat"];
const ZONE_OPTIONS = ["All Zones"];

function getCouponSummary(coupons = []) {
  const active = coupons.filter((c) => c.status === "active").length;
  const expired = coupons.filter((c) => c.status === "expired").length;
  const scheduled = coupons.filter((c) => c.status === "scheduled").length;
  return {
    totalCoupons: coupons.length,
    activeCoupons: active,
    expiredCoupons: expired,
    scheduledCoupons: scheduled,
    totalRedemption: coupons.reduce((s, c) => s + Number(c.usedCount || 0), 0),
    totalDiscountGiven: coupons.reduce((s, c) => s + Number(c.totalDiscountGiven || 0), 0),
    campaignRevenue: coupons.reduce((s, c) => s + Number(c.campaignRevenue || 0), 0),
  };
}

const EMPTY_COUPON = {
  code: "", name: "", description: "", discountType: "percentage", discountValue: 10,
  maxDiscount: 100, minOrderValue: 100, maxUses: 1000, perUserLimit: 1,
  validFrom: "", validUntil: "", firstOrderOnly: false, newCustomerOnly: false,
  active: true, autoApply: false, zones: ["All Zones"], vehicleTypes: ["All"],
  customerSegment: "All Customers", status: "active",
  image: null, banner: null, usedCount: 0, campaignRevenue: 0, totalDiscountGiven: 0,
};

const Coupons = () => {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sortKey, setSortKey] = useState("code");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => getCouponSummary(coupons), [coupons]);

  const fetchCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const result = await porterAdminApi.getCoupons({
        page,
        limit: pageSize,
        search: search.trim() || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        discountType: typeFilter !== "all" ? typeFilter : undefined,
        sortBy: sortKey,
        sortOrder: sortDir,
      });
      setCoupons(result.records || []);
      setTotal(result.total || 0);
      setTotalPages(result.pages || 1);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load coupons");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, statusFilter, typeFilter, sortKey, sortDir]);

  useEffect(() => {
    fetchCoupons();
  }, [fetchCoupons]);

  const pageItems = coupons;

  const openForm = (row = null) => {
    setEditing(row);
    setForm(row ? { ...row, validFrom: row.validFrom?.slice(0, 16) || "", validUntil: row.validUntil?.slice(0, 16) || "" } : EMPTY_COUPON);
    setErrors({});
    setFormOpen(true);
  };

  const openDetail = (row) => {
    setDetail(row);
    setDetailOpen(true);
  };

  const validate = () => {
    const e = {};
    if (!form.code.trim()) e.code = "Coupon code is required";
    if (!form.name.trim()) e.name = "Coupon name is required";
    if (!form.discountValue || Number(form.discountValue) <= 0) e.discountValue = "Valid discount required";
    if (!form.validFrom) e.validFrom = "Start date required";
    if (!form.validUntil) e.validUntil = "End date required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        discountValue: Number(form.discountValue),
        maxDiscount: Number(form.maxDiscount),
        minOrderValue: Number(form.minOrderValue),
        maxUses: Number(form.maxUses),
        perUserLimit: Number(form.perUserLimit),
        validFrom: new Date(form.validFrom).toISOString(),
        validUntil: new Date(form.validUntil).toISOString(),
      };
      if (editing?.id) {
        await porterAdminApi.updateCoupon(editing.id, payload);
        toast.success("Coupon updated successfully");
      } else {
        await porterAdminApi.createCoupon(payload);
        toast.success("Coupon created successfully");
      }
      setFormOpen(false);
      fetchCoupons();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save coupon");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this coupon?")) return;
    try {
      await porterAdminApi.deleteCoupon(id);
      toast.success("Coupon removed");
      fetchCoupons();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete coupon");
    }
  };

  const detailUsage = [];

  const columns = [
    { key: "code", header: "Coupon Code", cell: (row) => <span className="font-mono font-semibold text-primary">{row.code}</span> },
    { key: "name", header: "Coupon Name", cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: "discountType", header: "Discount Type", cell: (row) => <StatusBadge status={row.discountType === "percentage" ? "info" : "primary"} label={row.discountType} /> },
    { key: "discountValue", header: "Discount Value", cell: (row) => row.discountType === "percentage" ? `${row.discountValue}%` : formatCurrency(row.discountValue) },
    { key: "minOrderValue", header: "Min Order", cell: (row) => formatCurrency(row.minOrderValue) },
    { key: "maxDiscount", header: "Max Discount", cell: (row) => formatCurrency(row.maxDiscount) },
    { key: "maxUses", header: "Usage Limit", cell: (row) => row.maxUses.toLocaleString() },
    { key: "usedCount", header: "Used", cell: (row) => row.usedCount.toLocaleString() },
    { key: "remaining", header: "Remaining", cell: (row) => Math.max(0, row.maxUses - row.usedCount).toLocaleString() },
    { key: "validFrom", header: "Valid From", cell: (row) => formatDateTime(row.validFrom) },
    { key: "validUntil", header: "Valid Until", cell: (row) => formatDateTime(row.validUntil) },
    { key: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
    {
      key: "actions", header: "Actions", align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="ghost" size="sm" onClick={() => openDetail(row)}><Eye size={14} /></Button>
          <Button variant="ghost" size="sm" onClick={() => openForm(row)}><Pencil size={14} /></Button>
          <Button variant="ghost" size="sm" onClick={() => handleDelete(row.id)}><Trash2 size={14} className="text-red-500" /></Button>
        </div>
      ),
    },
  ];

  const selectCls = "w-full h-10 px-3 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:border-red-500 focus:ring-4 focus:ring-red-500/10";

  return (
    <div className="just-order-theme-scope space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <PageHeader
        title="Coupons & Offers"
        description="Create and manage discount coupons, track redemptions and campaign performance"
        actions={<Button onClick={() => openForm()}><Plus size={16} className="mr-1" /> Create Coupon</Button>}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <StatCard title="Total Coupons" value={String(summary.totalCoupons)} icon={<Ticket size={18} />} />
        <StatCard title="Active" value={String(summary.activeCoupons)} />
        <StatCard title="Expired" value={String(summary.expiredCoupons)} />
        <StatCard title="Scheduled" value={String(summary.scheduledCoupons)} />
        <StatCard title="Total Redemption" value={summary.totalRedemption.toLocaleString()} />
        <StatCard title="Discount Given" value={formatCurrency(summary.totalDiscountGiven)} icon={<Percent size={18} />} />
        <StatCard title="Campaign Revenue" value={formatCurrency(summary.campaignRevenue)} icon={<IndianRupee size={18} />} />
      </div>

      <SectionCard title="Coupon Management" flush>
        <div className="p-4 space-y-4">
          <FilterBar
            start={
              <>
                <div className="relative min-w-[220px] flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-9" placeholder="Search coupons..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
                </div>
                <select className={selectCls + " w-auto"} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="expired">Expired</option>
                  <option value="inactive">Inactive</option>
                </select>
                <select className={selectCls + " w-auto"} value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
                  <option value="all">All Types</option>
                  <option value="percentage">Percentage</option>
                  <option value="flat">Flat Amount</option>
                </select>
              </>
            }
          />
          <AdminTable columns={columns} data={pageItems} getRowId={(r) => r.id} loading={loading}
            pagination={{ page, totalPages, total, pageSize, onPageChange: setPage, onPageSizeChange: (s) => { setPageSize(s); setPage(1); } }}
          />
        </div>
      </SectionCard>

      {/* Create/Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="just-order-theme-scope sm:max-w-[700px] p-0">
          <DialogHeader className="px-6 py-4 border-b"><DialogTitle>{editing ? "Edit Coupon" : "Create Coupon"}</DialogTitle></DialogHeader>
          <div className="px-6 py-4 max-h-[70vh] overflow-y-auto">
            <FormLayout>
              <FormSection title="Basic Details">
                <FormRow>
                  <FormField label="Coupon Code" required error={errors.code}>
                    <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="SAVE50" />
                  </FormField>
                  <FormField label="Coupon Name" required error={errors.name}>
                    <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                  </FormField>
                </FormRow>
                <FormField label="Description">
                  <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </FormField>
              </FormSection>
              <FormSection title="Discount Configuration">
                <FormRow>
                  <FormField label="Discount Type">
                    <select className={selectCls} value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}>
                      {DISCOUNT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </FormField>
                  <FormField label="Discount Value" required error={errors.discountValue}>
                    <Input type="number" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} />
                  </FormField>
                </FormRow>
                <FormRow>
                  <FormField label="Maximum Discount"><Input type="number" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} /></FormField>
                  <FormField label="Minimum Order Value"><Input type="number" value={form.minOrderValue} onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })} /></FormField>
                </FormRow>
                <FormRow>
                  <FormField label="Maximum Uses"><Input type="number" value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} /></FormField>
                  <FormField label="Per User Limit"><Input type="number" value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })} /></FormField>
                </FormRow>
              </FormSection>
              <FormSection title="Validity & Rules">
                <FormRow>
                  <FormField label="Valid From" required error={errors.validFrom}><Input type="datetime-local" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} /></FormField>
                  <FormField label="Valid To" required error={errors.validUntil}><Input type="datetime-local" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} /></FormField>
                </FormRow>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.firstOrderOnly} onChange={(e) => setForm({ ...form, firstOrderOnly: e.target.checked })} /> First Order Only</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.newCustomerOnly} onChange={(e) => setForm({ ...form, newCustomerOnly: e.target.checked })} /> New Customer Only</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Active</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.autoApply} onChange={(e) => setForm({ ...form, autoApply: e.target.checked })} /> Auto Apply</label>
                </div>
              </FormSection>
              <FormSection title="Applicability">
                <FormField label="Applicable Zones">
                  <select className={selectCls} multiple value={form.zones} onChange={(e) => setForm({ ...form, zones: Array.from(e.target.selectedOptions, (o) => o.value) })}>
                    {ZONE_OPTIONS.map((z) => <option key={z} value={z}>{z}</option>)}
                  </select>
                </FormField>
                <FormField label="Status">
                  <select className={selectCls} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </FormField>
              </FormSection>
              <FormSection title="Coupon Preview">
                <div className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4">
                  <p className="font-mono text-lg font-bold text-primary">{form.code || "CODE"}</p>
                  <p className="font-semibold mt-1">{form.name || "Coupon Name"}</p>
                  <p className="text-sm text-muted-foreground mt-1">{form.description || "Description"}</p>
                  <p className="text-sm mt-2 font-medium">
                    {form.discountType === "percentage" ? `${form.discountValue || 0}% off` : `${formatCurrency(form.discountValue || 0)} off`}
                    {form.minOrderValue ? ` · Min order ${formatCurrency(form.minOrderValue)}` : ""}
                  </p>
                </div>
              </FormSection>
            </FormLayout>
          </div>
          <div className="px-6 py-4 border-t flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? <><Loader2 size={14} className="animate-spin mr-1" /> Saving...</> : "Save Coupon"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Details Drawer (Dialog) */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="just-order-theme-scope sm:max-w-[650px] p-0">
          <DialogHeader className="px-6 py-4 border-b"><DialogTitle>Coupon Details — {detail?.code}</DialogTitle></DialogHeader>
          {detail && (
            <div className="px-6 py-4 max-h-[70vh] overflow-y-auto space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-xs text-muted-foreground">Name</p><p className="font-semibold">{detail.name}</p></div>
                <div><p className="text-xs text-muted-foreground">Status</p><StatusBadge status={detail.status} /></div>
                <div><p className="text-xs text-muted-foreground">Discount</p><p className="font-semibold">{detail.discountType === "percentage" ? `${detail.discountValue}%` : formatCurrency(detail.discountValue)}</p></div>
                <div><p className="text-xs text-muted-foreground">Used / Limit</p><p className="font-semibold">{detail.usedCount} / {detail.maxUses}</p></div>
                <div><p className="text-xs text-muted-foreground">Campaign Revenue</p><p className="font-semibold">{formatCurrency(detail.campaignRevenue)}</p></div>
                <div><p className="text-xs text-muted-foreground">Total Discount Given</p><p className="font-semibold">{formatCurrency(detail.totalDiscountGiven)}</p></div>
              </div>
              <SectionCard title="Usage History" flush>
                <div className="p-4">
                  {detailUsage.length > 0 ? (
                    <table className="w-full text-sm">
                      <thead><tr className="border-b text-left text-muted-foreground"><th className="pb-2">Order</th><th className="pb-2">Customer</th><th className="pb-2">Discount</th><th className="pb-2">Date</th></tr></thead>
                      <tbody>
                        {detailUsage.map((u) => (
                          <tr key={u.id} className="border-b last:border-0">
                            <td className="py-2 font-mono">{u.orderId}</td>
                            <td className="py-2">{u.customer}</td>
                            <td className="py-2">{formatCurrency(u.discount)}</td>
                            <td className="py-2 text-muted-foreground">{formatDateTime(u.usedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-4">No usage recorded yet for this coupon.</p>
                  )}
                </div>
              </SectionCard>
              <SectionCard title="Campaign Performance">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Redemption Rate</p><p className="text-lg font-bold">{((detail.usedCount / detail.maxUses) * 100).toFixed(1)}%</p></div>
                  <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">Avg Order Value</p><p className="text-lg font-bold">{detail.usedCount ? formatCurrency(Math.round(detail.campaignRevenue / detail.usedCount)) : "—"}</p></div>
                  <div className="rounded-lg bg-muted/50 p-3"><p className="text-xs text-muted-foreground">ROI</p><p className="text-lg font-bold">{detail.totalDiscountGiven ? ((detail.campaignRevenue / detail.totalDiscountGiven) * 100).toFixed(0) + "%" : "—"}</p></div>
                </div>
              </SectionCard>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Coupons;
