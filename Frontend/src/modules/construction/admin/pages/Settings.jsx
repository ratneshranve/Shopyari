import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Save } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import Input from "@/shared/components/ui/Input";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS, CN_ADMIN_SELECT_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** Explains what a setting decides, so an admin is not guessing at consequences. */
function Hint({ children }) {
  return (
    <p className="mt-1.5 flex gap-1.5 text-xs leading-relaxed text-gray-500">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-gray-400" />
      <span>{children}</span>
    </p>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint ? <Hint>{hint}</Hint> : null}
    </label>
  );
}

function Toggle({ label, checked, onChange, disabled, hint }) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-[#FF6A00] focus:ring-[#FF6A00]/30"
        />
        <span className="text-sm font-medium text-gray-700">{label}</span>
      </label>
      {hint ? <Hint>{hint}</Hint> : null}
    </div>
  );
}

export default function Settings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      setSettings(await constructionAdminApi.getSettings());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load settings"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const setIn = (section, key, value) => {
    setSettings((prev) => ({
      ...prev,
      [section]: { ...(prev?.[section] || {}), [key]: value },
    }));
  };

  /** Each card saves only its own section — a partial patch never blanks the rest. */
  const saveSection = async (section, label) => {
    setSavingSection(section);
    try {
      const next = await constructionAdminApi.updateSettings({ [section]: settings[section] });
      setSettings(next);
      toast.success(`${label} saved`);
    } catch (error) {
      toast.error(errorMessage(error, `Could not save ${label.toLowerCase()}`));
    } finally {
      setSavingSection(null);
    }
  };

  const SaveButton = ({ section, label }) => (
    <Button
      size="sm"
      isLoading={savingSection === section}
      disabled={Boolean(savingSection) && savingSection !== section}
      onClick={() => saveSection(section, label)}
    >
      <Save className="mr-1.5 h-3.5 w-3.5" /> Save
    </Button>
  );

  if (loading || !settings) {
    return (
      <div className={CN_ADMIN_PAGE_CLASS}>
        <PageHeader eyebrow="Construction" title="Module Settings" />
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-40 animate-pulse rounded-xl border border-gray-200 bg-gray-50" />
          ))}
        </div>
      </div>
    );
  }

  const st = settings.stages || {};
  const mt = settings.matching || {};
  const mn = settings.money || {};

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Construction"
        title="Module Settings"
        description="Only settings the platform actually uses are listed here."
      />

      {/* ---------- Stages & approval ---------- */}
      <SectionCard
        title="Stage approval"
        subtitle="Who confirms a stage is genuinely done, and what happens when the customer goes quiet."
        action={<SaveButton section="stages" label="Stage settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Who approves a completed stage"
            hint="Customer-only lets a difficult customer withhold a contractor's payment indefinitely. The escalation option keeps the customer in control but stops the abuse."
          >
            <select
              className={CN_ADMIN_SELECT_CLASS}
              value={st.stageApprovalMode || "customer_or_supervisor"}
              onChange={(e) => setIn("stages", "stageApprovalMode", e.target.value)}
            >
              <option value="customer_only">Customer only</option>
              <option value="customer_or_supervisor">Customer, escalating to your supervisor</option>
              <option value="supervisor_required">Your supervisor must approve</option>
            </select>
          </Field>

          <Input
            label="Escalate to supervisor after (days)"
            type="number"
            min={1}
            max={90}
            value={st.approvalEscalationDays ?? 7}
            onChange={(e) => setIn("stages", "approvalEscalationDays", e.target.value)}
          />
          <Input
            label="Auto-approve after (days, 0 = never)"
            type="number"
            min={0}
            max={365}
            value={st.autoApproveAfterDays ?? 0}
            onChange={(e) => setIn("stages", "autoApproveAfterDays", e.target.value)}
          />
        </div>
      </SectionCard>

      {/* ---------- Matching ---------- */}
      <SectionCard
        title="Site visit dispatch"
        subtitle="How a paid site visit request (package, budget-friendly) reaches contractors."
        action={<SaveButton section="matching" label="Dispatch settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Shortlist size"
            type="number"
            min={1}
            max={20}
            value={mt.shortlistSize ?? 5}
            onChange={(e) => setIn("matching", "shortlistSize", e.target.value)}
            hint="How many nearby contractors are offered the request at once."
          />
          <Input
            label="Reassign if no answer in (hours)"
            type="number"
            min={1}
            max={336}
            value={mt.leadResponseHours ?? 24}
            onChange={(e) => setIn("matching", "leadResponseHours", e.target.value)}
          />
        </div>
      </SectionCard>

      {/* ---------- Money ---------- */}
      <SectionCard
        title="Money held and released"
        subtitle="Retention held back after handover, and the fee a contractor pays to accept a site visit."
        action={<SaveButton section="money" label="Money settings" />}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Retention held after handover (%)"
            type="number"
            min={0}
            max={25}
            value={mn.retentionPercent ?? 5}
            onChange={(e) => setIn("money", "retentionPercent", e.target.value)}
          />
          <Input
            label="Defect liability period (days)"
            type="number"
            min={0}
            max={1095}
            value={mn.defectLiabilityDays ?? 90}
            onChange={(e) => setIn("money", "defectLiabilityDays", e.target.value)}
          />
        </div>

        <div className="mt-4 space-y-3">
          <Toggle
            label="Charge the contractor to accept a site visit"
            checked={mn.siteVisitAcceptanceFeeEnabled === true}
            onChange={(v) => setIn("money", "siteVisitAcceptanceFeeEnabled", v)}
            hint="A minimum amount taken from the contractor's wallet the moment they accept a site visit request. If their balance is too low it goes negative and is recovered from their next payout, so it never blocks a new contractor's first job."
          />
          {mn.siteVisitAcceptanceFeeEnabled ? (
            <div className="grid gap-4 pl-6 sm:grid-cols-2">
              <Input
                label="Site visit acceptance fee (₹)"
                type="number"
                min={1}
                value={mn.siteVisitAcceptanceFee ?? 0}
                onChange={(e) => setIn("money", "siteVisitAcceptanceFee", e.target.value)}
              />
            </div>
          ) : null}
        </div>
      </SectionCard>

    </div>
  );
}
