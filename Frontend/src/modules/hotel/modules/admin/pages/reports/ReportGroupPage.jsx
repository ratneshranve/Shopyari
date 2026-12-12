import { useSearchParams } from "react-router-dom"
import ReportPage from "../../components/reports/ReportPage.jsx"
import { reportConfigs } from "./reportConfigs.jsx"

const GROUPS = {
  payments: {
    title: "Payments",
    subtitle: "Every payment, what Zomzo Hotel earns and the tax, in one place",
    tabs: [
      ["transactions", "Transactions"],
      ["admin-earnings", "Admin Earnings"],
      ["tax", "Tax Details"],
    ],
  },
  partners: {
    title: "Hosts & Payouts",
    subtitle: "How each villa performs, and what each host has earned and been paid",
    tabs: [
      ["hotels", "Villa Performance"],
      ["hotel-payouts", "Host Payouts"],
    ],
  },
  customers: {
    title: "Customers",
    subtitle: "Guests ranked by how much they have spent",
    tabs: [
      ["customers", "Top Customers"],
    ],
  },
}

export default function ReportGroupPage({ group }) {
  const config = GROUPS[group]
  const [params, setParams] = useSearchParams()
  const requested = params.get("tab")
  const activeKey = config.tabs.some(([key]) => key === requested) ? requested : config.tabs[0][0]
  const activeConfig = reportConfigs[activeKey]

  const selectTab = (key) => {
    const next = new URLSearchParams(params)
    if (key === config.tabs[0][0]) next.delete("tab")
    else next.set("tab", key)
    setParams(next)
  }

  return (
    <div className="bg-slate-50 min-h-full">
      <div className="px-2 pt-2 lg:px-3 lg:pt-3">
        <section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
          <h1 className="app-heading app-heading--compact">{config.title}</h1>
          <p className="text-[11px] text-slate-500">{config.subtitle}</p>
          <div className="mt-3 flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {config.tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => selectTab(key)}
                aria-selected={activeKey === key}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${activeKey === key ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-white hover:text-slate-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>
      </div>
      <ReportPage key={`${group}-${activeKey}`} config={activeConfig} />
    </div>
  )
}
