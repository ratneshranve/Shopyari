import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CalendarCheck, Check, ClipboardList, MapPin, ShieldCheck, UserCheck, Wallet } from "lucide-react";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState, SectionLabel } from "@/modules/construction/user/components/ui";
import { serviceIcon, tierTheme } from "../../shared/serviceIcons";

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const STEPS = [
  { icon: ClipboardList, title: "Pick a plan", text: "Choose the maintenance package that suits your home." },
  { icon: Wallet, title: "Pay the visit fee", text: "A small fee books a contractor to inspect your property." },
  { icon: UserCheck, title: "Contractor visits", text: "A nearby contractor accepts, visits and sends a report." },
  { icon: CalendarCheck, title: "Get your quote", text: "We send you the yearly price. Accept it and cover begins." },
];

function PlanCard({ plan, onBook }) {
  const theme = tierTheme(plan.tier);
  const [open, setOpen] = useState(false);
  const shown = open ? plan.services : plan.services.slice(0, 4);

  return (
    <article className={`overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ${theme.ring}`}>
      <div className={`bg-gradient-to-br ${theme.head} px-4 py-4 text-white`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
              {theme.label}
            </span>
            <h3 className="mt-2 text-lg font-extrabold leading-tight">{plan.name}</h3>
            {plan.tagline ? <p className="mt-0.5 text-xs font-medium text-white/85">{plan.tagline}</p> : null}
          </div>
          {plan.badge ? (
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[10px] font-extrabold text-slate-800">
              {plan.badge}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-xs font-medium text-white/85">
          {plan.durationMonths} months cover ·{" "}
          {plan.price != null ? <b className="text-sm text-white">from {rupees(plan.price)}/yr</b> : <b className="text-white">priced after inspection</b>}
        </p>
      </div>

      <div className="space-y-3 px-4 py-4">
        {plan.description ? <p className="text-[13px] leading-relaxed text-slate-600">{plan.description}</p> : null}

        {plan.services.length ? (
          <ul className="space-y-2">
            {shown.map((s) => {
              const Icon = serviceIcon(s.icon);
              return (
                <li key={s.id} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-900">{s.name}</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {s.visitsPerYear > 0 ? `${s.visitsPerYear} scheduled visit${s.visitsPerYear === 1 ? "" : "s"} a year` : "On call whenever needed"}
                      {s.note ? ` · ${s.note}` : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {plan.services.length > 4 ? (
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs font-bold text-slate-600 underline">
            {open ? "Show less" : `Show all ${plan.services.length} services`}
          </button>
        ) : null}

        {plan.features.length ? (
          <ul className="space-y-1 border-t border-slate-100 pt-3">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-xs font-medium text-slate-600">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> {f}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Inspection visit</p>
            <p className="text-sm font-extrabold text-slate-900">{plan.visitingFee > 0 ? rupees(plan.visitingFee) : "Free"}</p>
          </div>
          <button
            type="button"
            onClick={() => onBook(plan)}
            className={`rounded-xl px-5 py-2.5 text-sm font-extrabold text-white transition-colors ${theme.button}`}
          >
            Book inspection
          </button>
        </div>
      </div>
    </article>
  );
}

/** The AMC landing page: the plans the office has published, and how a plan gets started. */
export default function AmcHome() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    amcApi
      .getPackages()
      .then((rows) => { if (!cancelled) setPlans(rows); })
      .catch((e) => { if (!cancelled) toast.error(e?.response?.data?.message || "Could not load the plans"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  return (
    <ConstructionPageShell>
      <ConstructionPageHeader title="Home AMC" subtitle="Annual maintenance for your home" backTo="/modules" />

      <div className="space-y-7 px-4 py-5">
        <section className="rounded-2xl bg-slate-900 px-4 py-5 text-white">
          <ShieldCheck className="h-7 w-7 text-amber-400" />
          <h2 className="mt-3 text-xl font-extrabold leading-tight">One plan. A year of worry-free upkeep.</h2>
          <p className="mt-1.5 text-[13px] font-medium leading-relaxed text-slate-300">
            Plumbing, leakage, plaster, painting and more — handled by verified contractors near you.
          </p>
        </section>

        <section>
          <SectionLabel>Choose your plan</SectionLabel>
          {loading ? (
            <div className="space-y-3">
              {[0, 1].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-200/80" />)}
            </div>
          ) : plans.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No plans available yet"
              detail="Maintenance plans will appear here as soon as they are published."
            />
          ) : (
            <div className="space-y-4">
              {plans.map((plan) => (
                <PlanCard key={plan.id} plan={plan} onBook={(p) => navigate(`/amc/book/${p.id}`)} />
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionLabel>How it works</SectionLabel>
          <ol className="space-y-3">
            {STEPS.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{index + 1}. {title}</p>
                  <p className="text-xs font-medium leading-relaxed text-slate-500">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="flex items-center justify-center gap-1.5 pb-2 text-[11px] font-medium text-slate-400">
          <MapPin className="h-3 w-3" /> Contractors are matched to your city and area.
        </p>
      </div>
    </ConstructionPageShell>
  );
}
