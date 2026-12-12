// The "Verified" badge for a villa. Three proofs are needed: the host's self-declaration video, the electricity bill and a
// property paper. When all three are there the host can send the villa to the Zomzo Hotel team, who approve or reject it.

export const VERIFICATION_STATUSES = ['None', 'Pending', 'Verified', 'Rejected']

/** What is there and what is still missing. `ready` = the host may ask for the badge. */
export function proofsOf(villa) {
  const video = Boolean(villa?.hostVideo)
  const bill = (villa?.electricityBills || []).length > 0
  const paper = (villa?.propertyPapers || []).length > 0
  const missing = [!video && 'the self-declaration video', !bill && 'an electricity bill', !paper && 'a property paper'].filter(Boolean)
  return { video, bill, paper, missing, ready: missing.length === 0 }
}

// A short text that changes when any of the three proofs changes
export const proofsFingerprint = (villa) => JSON.stringify([villa?.hostVideo || '', (villa?.electricityBills || []).map((x) => x.url), (villa?.propertyPapers || []).map((x) => x.url)])

/** What the host sees about their villa's verification. */
export function verificationView(villa) {
  const v = villa?.verification || {}
  const proofs = proofsOf(villa)
  return {
    status: v.status || 'None',
    verified: v.status === 'Verified',
    rejectionReason: v.status === 'Rejected' ? v.rejectionReason || '' : '',
    submittedAt: v.submittedAt || null,
    reviewedAt: v.reviewedAt || null,
    proofs: { video: proofs.video, bill: proofs.bill, paper: proofs.paper },
    missing: proofs.missing,
    canSubmit: proofs.ready && ['None', 'Rejected'].includes(v.status || 'None'),
  }
}
