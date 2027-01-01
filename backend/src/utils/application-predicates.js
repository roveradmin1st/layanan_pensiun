// Batal adalah lapisan di atas tahap asli: pemulihan tidak merekonstruksi transaksi.
export const isCancelledApp = (a) => Boolean(a?.cancelled_at);
export const isDraftApp = (a) => a?.is_draft === true || a?.pending?.type === "draft";
export const isRejectedApp = (a) => a?.rejected === true || a?.stage === "ditolak";
export const isBookingLiveApp = (a) => a?.stage === "booking_live" &&
  !isCancelledApp(a) && !isDraftApp(a) && !isRejectedApp(a);

export function effectiveStage(a) {
  if (isCancelledApp(a)) return "cancelled";
  if (isRejectedApp(a)) return "ditolak";
  return isDraftApp(a) ? "draft" : a.stage;
}

export function syncApplicationLead(store, leadId, now) {
  if (!leadId) return;
  const lead = store.leads.find((l) => l.id === leadId);
  if (!lead) return;
  const apps = store.applications.filter((a) => a.lead_id === leadId && !isCancelledApp(a));
  let status = lead.status;
  if (apps.some(isBookingLiveApp)) status = "berhasil";
  else if (apps.some((a) => !isRejectedApp(a) && !isDraftApp(a))) status = "proses";
  else if (apps.some(isRejectedApp)) status = "gagal";
  else if (apps.length) status = ["follow_up", "tertarik"].includes(status) ? status : "tertarik";
  else if (!["baru", "follow_up", "tertarik"].includes(status)) {
    status = lead.follow_up_date || lead.activities?.some((entry) => entry.type === "follow_up") ? "follow_up" : "baru";
  }
  if (lead.status !== status) {
    lead.status = status;
    lead.updated_at = now;
  }
}
