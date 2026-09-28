import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Save } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";
import { fullMoney } from "../../shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const MODELS = [
  ["percentage", "Percentage of project cost"],
  ["fixed", "Fixed amount per project"],
  ["none", "No commission"],
];

// A round example so the admin sees the effect of a rule before saving it.
const EXAMPLE_COST = 1000000;
const commissionOn = (rule, cost) => {
  const value = Number(rule.value) || 0;
  if (rule.model === "percentage") return Math.round((cost * value) / 100);
  if (rule.model === "fixed") return value;
  return 0;
};

function RuleRow({ title, subtitle, rule, onChange }) {
  const commission = commissionOn(rule, EXAMPLE_COST);
  return (
    <div className="grid gap-3 border-b border-gray-100 py-4 last:border-b-0 sm:grid-cols-[12rem_1fr_1fr_12rem] sm:items-center">
      <div>
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        {subtitle ? <p className="text-xs text-gray-500">{subtitle}</p> : null}
      </div>

      <select
        className={CN_ADMIN_SELECT_CLASS}
        value={rule.model}
        onChange={(e) => onChange({ ...rule, model: e.target.value })}
      >
        {MODELS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>

      {rule.model === "none" ? (
        <p className="text-sm text-gray-400">—</p>
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">{rule.model === "percentage" ? "%" : "₹"}</span>
          <input
            type="number"
            min="0"
            max={rule.model === "percentage" ? 100 : undefined}
            value={rule.value}
            onChange={(e) => onChange({ ...rule, value: e.target.value })}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>
      )}

      <p className="text-xs text-gray-500">
        On a {fullMoney(EXAMPLE_COST)} project the contractor pays{" "}
        <span className="font-semibold text-gray-900">{fullMoney(commission)}</span>
      </p>
    </div>
  );
}

/**
 * Contractor commission — what the platform keeps from the contractor, set per kind of project.
 *
 * The rule is worked out on the project cost, spread across the stages by their size, and taken
 * off the contractor's payout stage by stage. A project keeps the rule it started with, so a
 * change here only affects projects created after it.
 */
export default function ContractorCommission() {
  const [data, setData] = useState(null);
  const [rules, setRules] = useState({});
  const [fallback, setFallback] = useState({ model: "percentage", value: 0 });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await constructionAdminApi.getCommissionRules();
      setData(res);
      setRules(Object.fromEntries((res.rules || []).map((r) => [r.segment, { model: r.model, value: r.value }])));
      setFallback({ model: res.default?.model || "percentage", value: res.default?.value ?? 0 });
    } catch (error) {
      toast.error(errorMessage(error, "Could not load commission rules"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      const res = await constructionAdminApi.setCommissionRules({
        default: fallback,
        rules: (data?.rules || []).map((r) => ({
          segment: r.segment,
          model: rules[r.segment]?.model || "percentage",
          value: Number(rules[r.segment]?.value) || 0,
        })),
      });
      setData(res);
      toast.success("Commission rules saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save commission rules"));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="Payment" title="Contractor Commission" />
        <div className="h-48 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
      </div>
    );
  }

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Payment"
        title="Contractor Commission"
        description="What the platform keeps from the contractor, set for each kind of project."
      />

      <SectionCard
        title="Commission by project type"
        subtitle="Taken from the project cost, deducted from the contractor's payout stage by stage."
        action={(
          <Button size="sm" isLoading={saving} onClick={save}>
            <Save className="mr-1.5 h-3.5 w-3.5" /> Save
          </Button>
        )}
      >
        {(data.rules || []).map((r) => (
          <RuleRow
            key={r.segment}
            title={r.label}
            rule={rules[r.segment] || { model: "percentage", value: 0 }}
            onChange={(next) => setRules((prev) => ({ ...prev, [r.segment]: next }))}
          />
        ))}
        <RuleRow
          title="Anything else"
          subtitle="Used when a project type has no rule above"
          rule={fallback}
          onChange={setFallback}
        />

        <p className="mt-4 flex gap-1.5 text-xs leading-relaxed text-gray-500">
          <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
          <span>
            A project keeps the commission it started with, so changing a rule here only affects
            projects created afterwards. With a fixed amount, the commission is spread across the
            stages by their size. You will see the amount to pay the contractor, after commission
            and retention, on the Payouts due tab.
          </span>
        </p>
      </SectionCard>
    </div>
  );
}
