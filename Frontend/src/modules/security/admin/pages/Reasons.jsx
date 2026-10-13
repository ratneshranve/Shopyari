import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, SEVERITY_LABEL, SEVERITY_TONE, Table, btnOutline, btnPrimary, inputCls } from "../adminUi";

const TYPES = [
  { value: "vehicle", label: "Vehicle" },
  { value: "person", label: "Family" },
  { value: "item", label: "Item" },
  { value: "self", label: "Personal" },
];
const EMPTY = { key: "", label: "", hint: "", emoji: "", assetTypes: ["vehicle"], severity: "low", noteRequired: false, active: true, order: 50 };

export default function SecurityAdminReasons() {
  const [rows, setRows] = useState(null);
  const [editing, setEditing] = useState(null); // null | {…form, id?}
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await securityAdminApi.reasons());
    } catch (e) {
      toast.error(adminErrorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const { id, ...body } = editing;
      if (id) {
        delete body.key;
        await securityAdminApi.updateReason(id, body);
      } else {
        await securityAdminApi.createReason(body);
      }
      toast.success("Saved — the scan page uses it right away");
      setEditing(null);
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (r) => {
    try {
      await securityAdminApi.updateReason(r._id, { active: !r.active });
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete "${r.label}"? Past alerts keep their text.`)) return;
    try {
      await securityAdminApi.deleteReason(r._id);
      toast.success("Deleted");
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    }
  };

  return (
    <AdminPage>
      <AdminHeader
        title="Alert reasons"
        subtitle="The buttons a stranger sees after scanning. Urgency decides how the owner is told."
        actions={
          <button type="button" className={btnPrimary} onClick={() => setEditing({ ...EMPTY })}>
            <Plus className="h-4 w-4" /> Add reason
          </button>
        }
      />
      <div className="grid gap-2 rounded-xl border border-gray-200 bg-white p-4 text-xs text-gray-600 sm:grid-cols-3">
        <p><Badge tone="gray">Info</Badge> → app push only</p>
        <p><Badge tone="amber">Important</Badge> → push + WhatsApp</p>
        <p><Badge tone="red">Urgent</Badge> → push + WhatsApp + SMS</p>
      </div>

      <Table
        loading={!rows}
        rowKey={(r) => r._id}
        rows={rows || []}
        columns={[
          { key: "order", label: "#", className: "w-12 text-gray-400" },
          {
            key: "label",
            label: "Reason",
            render: (r) => (
              <div className="flex items-start gap-2">
                <span className="text-lg leading-none">{r.emoji}</span>
                <div>
                  <p className="font-medium">{r.label}</p>
                  <p className="text-xs text-gray-500">
                    {r.hint} {r.noteRequired ? "· note required" : ""}
                  </p>
                </div>
              </div>
            ),
          },
          { key: "types", label: "Shown for", render: (r) => r.assetTypes.map((t) => TYPES.find((x) => x.value === t)?.label).join(", ") },
          { key: "severity", label: "Urgency", render: (r) => <Badge tone={SEVERITY_TONE[r.severity]}>{SEVERITY_LABEL[r.severity]}</Badge> },
          {
            key: "active",
            label: "Live",
            render: (r) => (
              <button type="button" onClick={() => toggleActive(r)} className="text-xs font-semibold">
                {r.active ? <Badge tone="green">On</Badge> : <Badge tone="gray">Off</Badge>}
              </button>
            ),
          },
          {
            key: "a",
            label: "",
            className: "text-right",
            render: (r) => (
              <div className="flex justify-end gap-1.5">
                <button type="button" aria-label="Edit" className={`${btnOutline} h-8 w-8 p-0`} onClick={() => setEditing({ ...EMPTY, ...r, id: r._id })}>
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {r.key !== "other" ? (
                  <button type="button" aria-label="Delete" className={`${btnOutline} h-8 w-8 p-0 text-rose-700`} onClick={() => remove(r)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ),
          },
        ]}
      />

      {editing ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="text-base font-bold">{editing.id ? "Edit reason" : "New reason"}</h2>
              <button type="button" aria-label="Close" onClick={() => setEditing(null)} className="rounded p-1 hover:bg-gray-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-sm">
              <div className="grid grid-cols-[72px_1fr] gap-3">
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-700">Emoji</span>
                  <input className={`${inputCls} w-full text-center`} maxLength={8} value={editing.emoji} onChange={(e) => setEditing((x) => ({ ...x, emoji: e.target.value }))} />
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-700">Button text</span>
                  <input className={`${inputCls} w-full`} maxLength={80} value={editing.label} onChange={(e) => setEditing((x) => ({ ...x, label: e.target.value }))} placeholder="Vehicle is blocking my gate" />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block font-medium text-gray-700">Hint under the button</span>
                <input className={`${inputCls} w-full`} maxLength={120} value={editing.hint} onChange={(e) => setEditing((x) => ({ ...x, hint: e.target.value }))} />
              </label>
              {!editing.id ? (
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-700">Key (permanent)</span>
                  <input className={`${inputCls} w-full font-mono`} value={editing.key} onChange={(e) => setEditing((x) => ({ ...x, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") }))} placeholder="gate_blocked" />
                </label>
              ) : null}
              <div>
                <span className="mb-1 block font-medium text-gray-700">Shown for</span>
                <div className="flex flex-wrap gap-2">
                  {TYPES.map((t) => {
                    const on = editing.assetTypes.includes(t.value);
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setEditing((x) => ({ ...x, assetTypes: on ? x.assetTypes.filter((v) => v !== t.value) : [...x.assetTypes, t.value] }))}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${on ? "border-gray-900 bg-gray-900 text-white" : "border-gray-300 bg-white text-gray-700"}`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-700">Urgency</span>
                  <select className={`${inputCls} w-full`} value={editing.severity} onChange={(e) => setEditing((x) => ({ ...x, severity: e.target.value }))}>
                    <option value="low">Info — push</option>
                    <option value="high">Important — + WhatsApp</option>
                    <option value="critical">Urgent — + SMS</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-700">Order</span>
                  <input type="number" min={0} max={999} className={`${inputCls} w-full`} value={editing.order} onChange={(e) => setEditing((x) => ({ ...x, order: Number(e.target.value) }))} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-gray-700">
                <input type="checkbox" checked={editing.noteRequired} onChange={(e) => setEditing((x) => ({ ...x, noteRequired: e.target.checked }))} />
                Scanner must write a note
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">
              <button type="button" className={btnOutline} onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" className={btnPrimary} disabled={saving} onClick={save}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AdminPage>
  );
}
