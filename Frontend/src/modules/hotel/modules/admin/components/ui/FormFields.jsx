import { useEffect, useState } from "react"
import { adminAPI } from "../../services/adminAPI.js"
import ImageUpload from "@hotelapp/shared/components/ImageUpload.jsx"
import { VideoUpload } from "./EditorKit.jsx"
import { PERMISSION_GROUPS, expandPermissions } from "../../constants/permissions.js"

const inputCls =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-black/20 focus:border-black"

// Options can be plain strings or { value, label }
const normalize = (o) => (typeof o === "string" ? { value: o, label: o } : o)

// field: { name, label, type: text|number|email|date|password|textarea|select, options, optionsFrom, required, placeholder, full }
export function Field({ field, value, onChange, options }) {
  const common = {
    id: field.name,
    name: field.name,
    required: field.required,
    placeholder: field.placeholder,
    value: value ?? "",
    onChange: (e) => onChange(field.name, e.target.value),
    className: inputCls,
  }
  return (
    <div className={field.full ? "sm:col-span-2" : ""}>
      <label htmlFor={field.name} className="mb-1 block text-sm font-medium text-neutral-700">
        {field.label}
        {field.required && <span className="text-red-500"> *</span>}
      </label>
      {field.type === "video" ? (
        <VideoUpload value={value} onChange={(url) => onChange(field.name, url)} />
      ) : field.type === "image" ? (
        <ImageUpload id={field.name} value={value} preset={field.preset} onChange={(url) => onChange(field.name, url)} />
      ) : field.type === "textarea" ? (
        <textarea rows={3} {...common} />
      ) : field.type === "select" ? (
        <select {...common}>
          <option value="">Select...</option>
          {(options || []).map(normalize).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : field.type === "permissions" ? (
        <PermissionPicker value={value} onChange={(v) => onChange(field.name, v)} />
      ) : field.type === "checkboxes" ? (
        <div className="mt-1 border border-neutral-200 rounded-lg p-3 bg-neutral-50/60">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-200/80 text-xs">
            <span className="text-neutral-500 font-medium">
              {(Array.isArray(value) ? value.length : 0)} of {(options || []).length} sections selected
            </span>
            <button
              type="button"
              onClick={() => {
                const allVals = (options || []).map(normalize).map((o) => o.value)
                const isAllSelected = Array.isArray(value) && allVals.every((v) => value.includes(v))
                onChange(field.name, isAllSelected ? [] : allVals)
              }}
              className="text-xs font-semibold text-sky-600 hover:text-sky-800 transition-colors"
            >
              {Array.isArray(value) && (options || []).length > 0 && (options || []).map(normalize).every((o) => value.includes(o.value))
                ? "Deselect All"
                : "Select All"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            {(options || []).map(normalize).map((o) => {
              const selected = Array.isArray(value) && value.includes(o.value)
              return (
                <label key={o.value} className="flex items-start gap-2 p-1.5 rounded hover:bg-white text-xs font-medium text-neutral-700 cursor-pointer select-none transition-colors">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={(e) => {
                      const current = Array.isArray(value) ? [...value] : []
                      const updated = e.target.checked
                        ? [...current, o.value]
                        : current.filter((x) => x !== o.value)
                      onChange(field.name, updated)
                    }}
                    className="rounded border-neutral-300 text-blue-600 focus:ring-blue-600 h-4 w-4 mt-0.5 shrink-0"
                  />
                  <span className="leading-tight">{o.label}</span>
                </label>
              )
            })}
          </div>
        </div>
      ) : (
        <input type={field.type || "text"} min={field.type === "number" ? 0 : undefined} {...common} />
      )}
    </div>
  )
}

export function FormGrid({ fields, values, onChange }) {
  // Selects with `optionsFrom` load their choices from the API (e.g. the hotel list)
  const [remote, setRemote] = useState({})
  useEffect(() => {
    let cancelled = false
    fields.filter((f) => f.optionsFrom).forEach((f) => {
      adminAPI.options(f.optionsFrom)
        .then((list) => { if (!cancelled) setRemote((r) => ({ ...r, [f.name]: list })) })
        .catch(() => { })
    })
    return () => { cancelled = true }
  }, [fields])

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {fields.map((f) => (
        <Field key={f.name} field={f} value={values[f.name]} onChange={onChange} options={f.optionsFrom ? remote[f.name] : f.options} />
      ))}
    </div>
  )
}

// Blank inputs are not sent, so optional numbers/dates do not fail validation on the server
export const cleanValues = (values) =>
  Object.fromEntries(Object.entries(values).filter(([, v]) => v !== "" && v != null))

export const buttonPrimary =
  "inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
export const buttonOutline =
  "inline-flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors disabled:opacity-60"

// Module checkbox ticks every page of that module; each page can still be switched on or off on its own
function PermissionPicker({ value, onChange }) {
  const selected = expandPermissions(value)
  const total = PERMISSION_GROUPS.reduce((n, g) => n + g.items.length, 0)
  const allValues = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.value))
  const allOn = selected.length >= total

  const toggleGroup = (g, on) => {
    const vals = g.items.map((i) => i.value)
    onChange(on ? [...new Set([...selected, ...vals])] : selected.filter((v) => !vals.includes(v)))
  }
  const toggleItem = (v, on) => onChange(on ? [...new Set([...selected, v])] : selected.filter((x) => x !== v))

  return (
    <div className="mt-1 border border-neutral-200 rounded-lg p-3 bg-neutral-50/60">
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-neutral-200/80 text-xs">
        <span className="text-neutral-500 font-medium">{selected.length} of {total} pages selected</span>
        <button type="button" onClick={() => onChange(allOn ? [] : allValues)} className="text-xs font-semibold text-sky-600 hover:text-sky-800 transition-colors">
          {allOn ? "Deselect All" : "Select All"}
        </button>
      </div>
      <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
        {PERMISSION_GROUPS.map((g) => {
          const count = g.items.filter((i) => selected.includes(i.value)).length
          const single = g.items.length === 1
          return (
            <div key={g.key}>
              <label className="flex items-center gap-2 text-xs font-bold text-neutral-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={count === g.items.length}
                  ref={(el) => { if (el) el.indeterminate = count > 0 && count < g.items.length }}
                  onChange={(e) => toggleGroup(g, e.target.checked)}
                  className="rounded border-neutral-300 text-blue-600 focus:ring-blue-600 h-4 w-4 shrink-0"
                />
                {g.label}
                {!single && <span className="font-medium text-neutral-400">({count}/{g.items.length})</span>}
              </label>
              {!single && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 mt-1.5 pl-6">
                  {g.items.map((i) => (
                    <label key={i.value} className="flex items-center gap-2 text-xs font-medium text-neutral-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selected.includes(i.value)}
                        onChange={(e) => toggleItem(i.value, e.target.checked)}
                        className="rounded border-neutral-300 text-blue-600 focus:ring-blue-600 h-4 w-4 shrink-0"
                      />
                      {i.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
