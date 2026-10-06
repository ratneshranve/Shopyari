/**
 * Helpers for shared platform wallet when opened with ?from=<module>.
 * One wallet balance; module-scoped history filtering.
 */

const FROM_MODULE = {
  porter: "porter",
  taxi: "taxi",
  quick: "quick",
  food: "food",
  services: "services",
  service_provider: "services",
  "service-provider": "services",
};

export function resolveWalletFrom(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return FROM_MODULE[key] || null;
}

function txnHaystack(transaction) {
  const meta = transaction?.metadata || {};
  return [
    meta.source,
    meta.module,
    meta.service,
    meta.kind,
    meta.initiatedFrom,
    meta.orderId,
    meta.refundTransactionId,
    meta.referenceId,
    transaction?.source,
    transaction?.description,
    transaction?.reason,
  ]
    .map((part) => String(part || "").toLowerCase())
    .join(" ");
}

export function isModuleWalletTransaction(transaction, moduleKey) {
  // Default Food wallet (no ?from=): Food + top-ups + referrals, exclude other services.
  if (!moduleKey || moduleKey === "food") {
    if (isModuleWalletTransaction(transaction, "taxi")) return false;
    if (isModuleWalletTransaction(transaction, "porter")) return false;
    if (isModuleWalletTransaction(transaction, "quick")) return false;
    if (isModuleWalletTransaction(transaction, "services")) return false;
    return true;
  }

  const meta = transaction?.metadata || {};
  const haystack = txnHaystack(transaction);
  const source = String(meta.source || meta.module || transaction?.source || "").toLowerCase();

  if (moduleKey === "porter") {
    return haystack.includes("porter") || source.includes("porter");
  }
  if (moduleKey === "taxi") {
    return haystack.includes("taxi") || haystack.includes("ride") || source.includes("taxi");
  }
  if (moduleKey === "quick") {
    return haystack.includes("quick") || haystack.includes("qc") || source.includes("quick");
  }
  if (moduleKey === "services") {
    return haystack.includes("service_provider") || source.includes("service_provider");
  }
  return true;
}

export function walletModuleTitle(moduleKey) {
  if (moduleKey === "porter") return "Porter";
  if (moduleKey === "taxi") return "Taxi";
  if (moduleKey === "quick") return "Quick Commerce";
  if (moduleKey === "services") return "Home Services";
  return "Wallet";
}

export function walletSourceModuleForApi(moduleKey) {
  if (moduleKey === "porter") return "PORTER";
  if (moduleKey === "taxi") return "TAXI";
  if (moduleKey === "quick") return "QUICK_COMMERCE";
  if (moduleKey === "food") return "FOOD";
  if (moduleKey === "services") return "SERVICE_PROVIDER";
  return null;
}
