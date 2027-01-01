import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Search, Loader2, Check, FileUp, FileText, AlertTriangle, AlertCircle, Archive, Plus, Save, FileClock, RotateCcw, Trash2 } from "lucide-react";
import { api, errMsg, openFile, downloadFile } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { fmtDate, fmtDateTime, rp } from "../lib/format";
import { PageHeader, Pager, Empty, DesktopTable, MobileList, ListCard, FilterBar, CtaButton } from "../components/common";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Button } from "../components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import CurrencyInput from "../components/calc/CurrencyInput";
import ApplicationCorrectionDialog from "../components/progress/ApplicationCorrectionDialog";

const STAGE_OPTS = [["", "Semua tahap"], ["draft", "Draft Pengajuan"], ["upload_dokumen", "Upload Dokumen"], ["pengajuan_bank", "Pengajuan ke Bank"], ["verifikasi_bank", "Verifikasi Bank"],
  ["approval_bank", "Approval Bank"], ["penjadwalan_akad", "Penjadwalan Akad"], ["akad_nasabah", "Akad Nasabah"], ["booking_live", "Booking/Live"], ["ditolak", "Ditolak Bank"]];
const isCentral = (user) => ["super_admin", "admin_ops"].includes(user?.role);
const stageFilter = (user, stage) => stage === "cancelled" && !isCentral(user) ? "" : stage || "";
const CORRECTION_LABELS = {
  correct_booking_rejected: "Booking dikoreksi menjadi Ditolak Bank",
  cancel_application: "Pengajuan dibatalkan",
  restore_application: "Pengajuan dipulihkan",
  reopened: "Pengajuan diulangi",
};
const PARTY = {
  marketing: "Marketing",
  admin_ops: "Admin Operasional",
  admin_branch: "Admin Cabang/Mitra",
  sales_manager: "Sales Manager",
  super_admin: "Super Admin"
};
const sel = "h-10 w-full max-w-full rounded-md border border-input bg-white px-3 text-sm sm:w-auto";

function isDirectSmApp(app) {
  if (!app) return false;
  if (app.owner_type === "sales_manager") return true;
  if (app.owner_type === "marketing") return false;
  return Boolean(app.sales_manager_id && (!app.marketing_id || app.marketing_id === app.sales_manager_id));
}

// Data lama dapat menyimpan indeks dan rincian booking setelah status berubah.
function progressStatus(app) {
  const cancelled = Boolean(app.is_cancelled || app.cancelled_at || app.stage === "cancelled");
  const rejected = !cancelled && Boolean(app.is_rejected || app.rejected || app.stage === "ditolak");
  const stopped = cancelled || rejected;
  const draft = !stopped && (app.is_draft ?? (app.pending?.type === "draft"));
  const booking = !stopped && !draft && (app.is_booking_live ?? (app.stage === "booking_live"));
  const note = cancelled ? app.cancellation_reason : rejected ? app.reject_reason : app.pending?.note;
  return { cancelled, rejected, stopped, draft, booking, note };
}

function StageProgress({ app, mobile = false }) {
  const { cancelled, rejected, booking, draft } = progressStatus(app);
  if (cancelled) return <span className="text-xs font-bold text-slate-700">Dibatalkan</span>;
  if (rejected) return <span className="text-xs font-bold text-red-700">Ditolak Bank</span>;
  if (draft) return <span className="text-xs font-bold text-amber-800">Draft Pengajuan</span>;
  const step = booking ? 7 : Math.min(6, app.stage_index + 1);
  const label = app.stages[step - 1]?.label || app.stage;
  return (
    <>
      {mobile ? (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600">Tahap {step} dari 7</span>
          <span className="font-semibold text-[#351080]">{label}</span>
        </div>
      ) : <span className="text-xs font-semibold text-slate-800">{step}/7 • {label}</span>}
      <div className={`mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 ${mobile ? "w-full" : "w-24"}`}>
        <div className={`h-full rounded-full ${booking ? "bg-[#046C4E]" : "bg-[#5720B8]"}`} style={{ width: `${(step / 7) * 100}%` }} />
      </div>
    </>
  );
}

export const PendingBadge = ({ app }) => {
  const { cancelled, rejected, draft, booking } = progressStatus(app);
  if (cancelled) return <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800" data-testid="badge-app-cancelled">DIBATALKAN{app.is_dummy && " • DATA UJI"}</span>;
  if (rejected) return <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">DITOLAK BANK</span>;
  const p = app.pending;
  if (draft) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900"
        data-testid="badge-app-draft"
      >
        <FileClock className="h-3 w-3" />
        DRAFT PENGAJUAN
      </span>
    );
  }
  if (!p && booking) {
    if (app.claim?.status === "PAID") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md bg-[#046C4E] px-2.5 py-0.5 text-xs font-bold text-white shadow-sm" data-testid="badge-booking-paid">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-200" />
          BOOKING • PAID
        </span>
      );
    }
    if (app.claim?.status) {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-[#5720B8] px-2 py-0.5 text-xs font-semibold text-white">
          BOOKING • {app.claim.status}
        </span>
      );
    }
    return <span className="rounded-md bg-[#046C4E] px-2 py-0.5 text-xs font-semibold text-white">BOOKING/LIVE</span>;
  }
  if (!p) return <span className="rounded-md bg-[#046C4E]/10 px-2 py-0.5 text-xs font-semibold text-[#046C4E]">Diproses bank</span>;
  const cls = p.type === "revisi" ? "bg-[#F28A19]/12 text-[#B5620A]" : p.type === "validate" ? "bg-red-50 text-red-700" : "bg-[#5720B8]/10 text-[#5720B8]";
  return <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${cls}`}>{p.type.replace("_", " ").toUpperCase()} • {PARTY[p.party]}</span>;
};

export const StageTracker = ({ app }) => {
  const { cancelled, rejected, stopped, booking, note } = progressStatus(app);
  const normalStages = (app.stages || []).filter((s) => !["ditolak", "cancelled"].includes(s.key));
  return (
    <div className="space-y-3" data-testid="stage-tracker">
      {cancelled && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
          <p className="font-bold">Pengajuan dibatalkan{app.is_dummy && " (data uji)"}</p>
          {note && <p className="mt-1 break-words">{note}</p>}
        </div>
      )}
      {rejected && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <div>
            <p className="font-bold text-red-800">Pengajuan Ditolak Bank</p>
            <p className="mt-0.5 text-red-700">{app.reject_reason || "Tidak ada rincian alasan penolakan."}</p>
          </div>
        </div>
      )}
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {normalStages.map((s, i) => {
          const bookingStep = s.key === "booking_live";
          const done = !stopped && (booking || (!bookingStep && i < app.stage_index));
          const cur = !cancelled && !bookingStep && i === app.stage_index && !done;
          return (
            <li
              key={s.key}
              className={`flex flex-col justify-between rounded-xl border p-2.5 text-xs transition ${
                done
                  ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                  : cur
                  ? rejected
                    ? "border-red-300 bg-red-50 text-red-700"
                    : "border-[#5720B8] bg-[#5720B8]/10 text-[#351080] shadow-sm"
                  : "border-slate-200 bg-slate-50/60 text-slate-600"
              }`}
              data-testid={`stage-${s.key}`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                {done && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                <span className="truncate">{i + 1}. {s.label}</span>
              </div>
              <div className="mt-2 border-t border-slate-100/80 pt-1.5 text-[10px] leading-tight">
                {bookingStep && !booking ? (
                  <p className="text-slate-600">{stopped ? "Tidak aktif" : "Belum diproses"}</p>
                ) : app.stage_data?.[s.key] ? (
                  <>
                    <p className="truncate font-medium text-slate-700" title={app.stage_data[s.key].by_name}>
                      {app.stage_data[s.key].by_name}
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {fmtDate(app.stage_data[s.key].date || app.stage_data[s.key].at)}
                    </p>
                  </>
                ) : (
                  <p className="text-slate-600 font-normal">Belum diproses</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

function DocChecklist({ app, admin, canUpload, onChanged }) {
  const ref = useRef();
  const [target, setTarget] = useState(null);
  const [viewed, setViewed] = useState({});
  const [downloadingZip, setDownloadingZip] = useState(false);
  const { stopped, booking } = progressStatus(app);
  const canReview = admin && !stopped && !booking;

  const viewDocument = async (doc) => {
    try {
      const proof = await openFile(`/applications/${app.id}/documents/${doc.key}`, {
        title: `${doc.label} (${doc.group})`,
        reviewActions: canReview && doc.filename ? {
          onAccept: () => review(doc.key, "diterima"),
          onReject: () => review(doc.key, "ditolak")
        } : null
      });
      if (proof.version !== Math.max(1, doc.versions || 1)) {
        onChanged();
        toast.info("Versi dokumen sudah berubah. Buka kembali berkas terbaru setelah daftar diperbarui.");
        return;
      }
      setViewed((old) => ({ ...old, [doc.key]: proof }));
    } catch (e) { toast.error(errMsg(e)); }
  };

  const upload = async (file) => {
    if (!canUpload || !file) return;
    if (!/\.(pdf|jpg|jpeg|png)$/i.test(file.name)) { toast.error("Format dokumen harus PDF, JPG, atau PNG"); return; }
    const fd = new FormData();
    fd.append("file", file);
    try { await api.post(`/applications/${app.id}/documents/${target}`, fd); toast.success("Dokumen diunggah"); onChanged(); } catch (e) { toast.error(errMsg(e)); } finally { if (ref.current) ref.current.value = ""; }
  };

  const review = async (key, status) => {
    if (!canReview) return;
    const note = status === "ditolak" ? window.prompt("Catatan revisi dokumen (wajib):") : "";
    if (status === "ditolak" && !note) return;
    const doc = app.checklist.find((d) => d.key === key);
    const proof = viewed[key];
    if (status === "diterima" && (!proof?.sha256 || proof.version !== Math.max(1, doc?.versions || 1))) return toast.error("Buka dan periksa berkas terbaru sebelum menyetujui.");
    try { await api.post(`/applications/${app.id}/documents/${key}/review`, { status, note, expected_version: proof?.version || Math.max(1, doc?.versions || 1), expected_sha256: proof?.sha256 }); toast.success(status === "ditolak" ? "Dokumen ditandai perlu revisi" : "Dokumen diterima"); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  };

  const downloadAllZip = async () => {
    setDownloadingZip(true);
    try {
      const cleanLeadName = (app.lead_name || "NASABAH").replace(/[^a-zA-Z0-9_-]/g, "_");
      const cleanAppNo = (app.app_no || "APP").replace(/[^a-zA-Z0-9_-]/g, "_");
      const zipName = `Dokumen_Pengajuan_${cleanLeadName}_${cleanAppNo}.zip`;
      await downloadFile(`/applications/${app.id}/documents-zip`, zipName);
      toast.success("Dokumen pengajuan berhasil diunduh (.zip)");
    } catch (e) {
      toast.error(errMsg(e, "Gagal mengunduh berkas ZIP dokumen."));
    } finally {
      setDownloadingZip(false);
    }
  };

  const totalDocs = app.checklist.length;
  const uploadedDocs = app.checklist.filter((d) => Boolean(d.filename)).length;
  const acceptedDocs = app.checklist.filter((d) => d.status === "diterima").length;
  const rejectedDocs = app.checklist.filter((d) => d.status === "ditolak").length;

  return (
    <div data-testid="doc-checklist">
      {canUpload && <input ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => upload(e.target.files[0])} data-testid="app-doc-file-input" />}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500" data-testid="doc-progress">
          Kelengkapan Berkas: <b className="font-semibold text-slate-800">{uploadedDocs}/{totalDocs}</b> Diunggah • <b className="font-semibold text-[#046C4E]">{acceptedDocs}/{totalDocs}</b> Diterima
          {rejectedDocs > 0 && <span className="ml-2 font-semibold text-red-600">• {rejectedDocs} Perlu Revisi</span>}
        </p>
        {admin && uploadedDocs > 0 && (
          <Button
            size="sm"
            variant="outline"
            disabled={downloadingZip}
            onClick={downloadAllZip}
            data-testid="download-all-zip"
            className="h-8 gap-1.5 border-slate-300 font-semibold text-[#351080] hover:bg-[#351080]/5 text-xs"
          >
            {downloadingZip ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
            <span>Unduh Semua (.zip)</span>
          </Button>
        )}
      </div>

      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {app.checklist.map((d) => (
          <li key={d.key} className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-center sm:justify-between" data-testid={`doc-row-${d.key}`}>
            <div className="min-w-0 flex-1 pr-2">
              <p className="font-semibold text-[#17223B]">
                {d.label} <span className="text-[11px] font-normal text-slate-600">• {d.group}</span>
              </p>
              {d.filename ? (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <button
                    onClick={() => viewDocument(d)}
                    className="flex max-w-[280px] items-center gap-1 truncate font-medium text-[#5720B8] hover:underline"
                    title={d.filename}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{d.filename}</span>
                  </button>
                  <span className="text-slate-600">•</span>
                  <span className="whitespace-nowrap">{fmtDateTime(d.uploaded_at)}</span>
                  {d.versions > 1 && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600">
                      v{d.versions}
                    </span>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-xs text-slate-600">Belum diunggah</p>
              )}
              {d.status === "ditolak" && <p className="mt-1 text-xs font-semibold text-red-600">Revisi: {d.note}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                d.status === "diterima"
                  ? "bg-[#046C4E]/10 text-[#046C4E]"
                  : d.status === "ditolak"
                  ? "bg-red-50 text-red-700"
                  : d.status
                  ? "bg-[#5720B8]/10 text-[#5720B8]"
                  : "bg-slate-100 text-slate-500"
              }`}>
                {d.status ? d.status.toUpperCase() : "KOSONG"}
              </span>
              {canUpload && (
                <Button size="sm" variant="outline" onClick={() => { setTarget(d.key); ref.current.click(); }} data-testid={`upload-${d.key}`} title="Unggah PDF" className="h-8 px-2.5">
                  <FileUp className="h-3.5 w-3.5" />
                </Button>
              )}
              {canReview && d.filename && (
                <>
                  {d.status !== "diterima" && (
                    <Button size="sm" variant="ghost" className="h-8 text-[#046C4E] hover:bg-emerald-50 px-2 font-medium" onClick={() => review(d.key, "diterima")} title="Buka berkas terbaru untuk diperiksa, lalu pilih Terima" data-testid={`accept-${d.key}`}>
                      Terima
                    </Button>
                  )}
                  {d.status !== "ditolak" && (
                    <Button size="sm" variant="ghost" className="h-8 text-red-600 hover:bg-red-50 px-2 font-medium" onClick={() => review(d.key, "ditolak")} data-testid={`reject-${d.key}`}>
                      Tolak
                    </Button>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function todayWibDateInput() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback local calendar date
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function ActionPanel({ app, user, onChanged }) {
  const [v, setV] = useState(() => ({ note: "", process_date: todayWibDateInput(), ref_no: "", booking_date: "", credit_no: "" }));
  const [busy, setBusy] = useState(false);
  const role = user.role, p = app.pending || {};
  const isOpsOrAdmin = ["super_admin", "admin_ops", "admin_branch"].includes(role);
  const isMarketingOrSm = ["marketing", "sales_manager"].includes(role);
  const directSm = isDirectSmApp(app);

  const totalDocs = app.checklist?.length || 0;
  const uploadedDocs = (app.checklist || []).filter((d) => Boolean(d.filename)).length;
  const acceptedDocs = (app.checklist || []).filter((d) => d.status === "diterima").length;
  const rejectedDocs = (app.checklist || []).filter((d) => d.status === "ditolak").length;
  const allUploaded = totalDocs > 0 && uploadedDocs === totalDocs && rejectedDocs === 0;
  const allAccepted = totalDocs > 0 && acceptedDocs === totalDocs;

  const run = async (action, confirmMsg) => {
    if (action === "submit") {
      if (!Number(app.plafond) || Number(app.plafond) <= 0 || !Number(app.tenor) || Number(app.tenor) <= 0) {
        return toast.error("Lengkapi nominal Plafond dan Tenor pada formulir draft pengajuan terlebih dahulu.");
      }
      if (!allUploaded) {
        if (rejectedDocs > 0) {
          return toast.error("Tidak dapat mengajukan: masih ada dokumen berstatus ditolak yang perlu diperbaiki.");
        }
        return toast.error(`Tidak dapat mengajukan: masih ada ${totalDocs - uploadedDocs} dokumen yang belum diunggah.`);
      }
    }
    if (action === "forward" && !allAccepted) {
      return toast.error(`Pengajuan belum dapat diteruskan ke bank: ${totalDocs - acceptedDocs} dari ${totalDocs} dokumen belum disetujui.`);
    }
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusy(true);
    try {
      await api.post(`/applications/${app.id}/action`, { action, ...v });
      toast.success("Status pengajuan diperbarui");
      setV({ ...v, note: "" });
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const acts = [];
  const pre = app.stage === "upload_dokumen";
  const { stopped, booking, draft: isDraftApp } = progressStatus(app);
  if (stopped) return null;
  if (!booking && (pre || p.type === "revisi" || isDraftApp) && ["marketing", "sales_manager"].includes(p.party) && (isMarketingOrSm || isOpsOrAdmin)) {
    acts.push(["submit", "Ajukan untuk Pemeriksaan", "bg-[#351080]"]);
  }
  if (isOpsOrAdmin && !booking && pre && !isDraftApp && !["validate", "pemeriksaan_validate"].includes(p.type)) {
    acts.push(["request_revision", directSm ? "Kembalikan ke Sales Manager (Revisi)" : "Kembalikan ke Marketing (Revisi)", "bg-[#F28A19]"]);
  }
  if (isOpsOrAdmin && !booking && pre && !isDraftApp && p.party === "admin_ops" && p.type === "pemeriksaan") {
    acts.push(["forward", `Teruskan ke ${app.bank_name}`, "bg-[#046C4E]", `Teruskan pengajuan ke ${app.bank_name}?`]);
  }
  if (role === "super_admin" && !["validate", "pemeriksaan_validate"].includes(p.type) && !booking) {
    acts.push(["validate", "Validate (kembalikan ke Admin Ops)", "bg-red-600"]);
  }
  if (role === "admin_ops" && p.type === "validate") {
    acts.push(["resolve_validate", "Tandai Validate Sudah Diperbaiki", "bg-[#351080]"]);
  }
  if (role === "super_admin" && p.type === "pemeriksaan_validate") {
    acts.push(["accept_validate", "Terima Perbaikan Validate", "bg-[#046C4E]"]);
  }
  const nextIdx = app.stage_index + 1;
  if (isOpsOrAdmin && !booking && !isDraftApp && app.stage_index >= 2 && nextIdx < app.stages.length && app.stages[nextIdx].key !== "ditolak" && !app.pending) {
    acts.push(["advance", `Lanjut ke ${app.stages[nextIdx].label}`, "bg-[#5720B8]", `Konfirmasi tahap ${app.stages[nextIdx].label} telah benar-benar terjadi?`]);
    acts.push(["reject_bank", "Ditolak Bank", "bg-red-600", "Tandai pengajuan ditolak bank?"]);
  }
  if (!acts.length) return <p className="text-sm text-slate-500" data-testid="no-actions">{booking ? "Pengajuan telah BOOKING/LIVE." : `Menunggu tindakan ${PARTY[p.party] || "bank"}.`}</p>;
  const showStage = acts.some((a) => a[0] === "advance" || a[0] === "forward");
  return (
    <div className="space-y-3" data-testid="action-panel">
      <div className="space-y-1.5"><Label>Catatan / alasan {acts.some((a) => ["request_revision", "validate", "resolve_validate", "reject_bank"].includes(a[0])) && "(wajib untuk revisi, Validate, penolakan)"}</Label>
        <Textarea value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} data-testid="action-note-input" /></div>
      {showStage && <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>Tanggal proses</Label><Input type="date" value={v.process_date} onChange={(e) => setV({ ...v, process_date: e.target.value })} data-testid="action-date-input" /></div>
        <div className="space-y-1.5"><Label>No. referensi bank</Label><Input value={v.ref_no} onChange={(e) => setV({ ...v, ref_no: e.target.value })} data-testid="action-ref-input" /></div>
        {app.stages[nextIdx]?.key === "booking_live" && <>
          <div className="space-y-1.5"><Label>Tanggal booking *</Label><Input type="date" value={v.booking_date} onChange={(e) => setV({ ...v, booking_date: e.target.value })} data-testid="booking-date-input" /></div>
          <div className="space-y-1.5"><Label>Nomor kredit nasabah *</Label><Input value={v.credit_no} onChange={(e) => setV({ ...v, credit_no: e.target.value })} data-testid="credit-no-input" /></div>
        </>}
      </div>}
      <div className="flex flex-wrap gap-2">
        {acts.map(([a, label, cls, conf]) => <Button key={a} disabled={busy} onClick={() => run(a, conf)} className={`${cls} text-white hover:opacity-90 font-medium`} data-testid={`action-${a}`}>{label}</Button>)}
      </div>
    </div>
  );
}

function DraftFormEditor({ app, banks, onSaved }) {
  const snap = app?.lead_snapshot || {};
  const [form, setForm] = useState({
    lead_name: app.lead_name || snap.name || "",
    mobile_phone: snap.mobile_phone || snap.phone || "",
    telephone: snap.telephone || "",
    city: snap.city || "",
    nopen: snap.nopen || "",
    nip: snap.nip || "",
    birth_date: snap.birth_date ? String(snap.birth_date).slice(0, 10) : "",
    pension_salary: snap.pension_salary || "",
    bank_key: app.bank_key || "ams2",
    dapem: app.dapem || "TASPEN",
    debtor_type: app.debtor_type || "Pensiun",
    plafond: app.plafond || "",
    tenor: app.tenor || "",
    draft_notes: app.draft_notes || ""
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = app?.lead_snapshot || {};
    setForm({
      lead_name: app.lead_name || s.name || "",
      mobile_phone: s.mobile_phone || s.phone || "",
      telephone: s.telephone || "",
      city: s.city || "",
      nopen: s.nopen || "",
      nip: s.nip || "",
      birth_date: s.birth_date ? String(s.birth_date).slice(0, 10) : "",
      pension_salary: s.pension_salary || "",
      bank_key: app.bank_key || "ams2",
      dapem: app.dapem || "TASPEN",
      debtor_type: app.debtor_type || "Pensiun",
      plafond: app.plafond || "",
      tenor: app.tenor || "",
      draft_notes: app.draft_notes || ""
    });
  }, [app.id, app.updated_at, app.plafond, app.tenor, app.draft_notes]);

  const handleSaveDraft = async (e) => {
    e.preventDefault();
    if (!String(form.lead_name || "").trim() || String(form.lead_name).trim().length < 2) {
      return toast.error("Nama calon nasabah minimal 2 karakter.");
    }
    setBusy(true);
    try {
      await api.patch(`/applications/${app.id}/draft`, {
        lead_name: form.lead_name.trim(),
        mobile_phone: form.mobile_phone.trim(),
        telephone: form.telephone.trim(),
        city: form.city.trim(),
        nopen: form.nopen.trim(),
        nip: form.nip.trim(),
        birth_date: form.birth_date || undefined,
        pension_salary: form.pension_salary !== "" ? Number(String(form.pension_salary).replace(/\D/g, "")) : undefined,
        ...(app.sim_id
          ? {}
          : {
              bank_key: form.bank_key,
              dapem: form.dapem,
              debtor_type: form.debtor_type.trim() || "Pensiun",
              plafond: form.plafond !== "" ? Number(String(form.plafond).replace(/\D/g, "")) : 0,
              tenor: form.tenor !== "" ? Number(String(form.tenor).replace(/\D/g, "")) : 0
            }),
        draft_notes: form.draft_notes.trim(),
        mark_as_draft: true
      });
      toast.success("Progres pengajuan berhasil disimpan sebagai Draft (Save as Draft).");
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveDraft}
      className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-4"
      data-testid="app-draft-form"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 font-display text-sm font-bold text-amber-950">
            <FileClock className="h-4 w-4 text-amber-700" />
            Form Data &amp; Catatan Pengajuan (Save as Draft)
          </p>
          <p className="text-[11px] text-amber-800">
            Simpan progres pengisian sementara saat berkas nasabah belum lengkap, lalu lanjutkan kapan saja tanpa input ulang.
          </p>
        </div>
        {app.sim_id && (
          <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
            Terikat Simulasi Final
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Nama Lengkap Calon Nasabah *</Label>
          <Input
            value={form.lead_name}
            onChange={(e) => setForm({ ...form, lead_name: e.target.value })}
            className="h-9 bg-white text-xs"
            data-testid="draft-app-name"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">No. HP / WhatsApp</Label>
          <Input
            value={form.mobile_phone}
            onChange={(e) => setForm({ ...form, mobile_phone: e.target.value })}
            placeholder="0812xxxxxxxx"
            className="h-9 bg-white text-xs"
            data-testid="draft-app-mobile"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Kota / Domisili</Label>
          <Input
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
            placeholder="Contoh: Gunungsitoli / Medan"
            className="h-9 bg-white text-xs"
            data-testid="draft-app-city"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">NOPEN</Label>
          <Input
            value={form.nopen}
            onChange={(e) => setForm({ ...form, nopen: e.target.value })}
            className="h-9 bg-white text-xs"
            data-testid="draft-app-nopen"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">NIP</Label>
          <Input
            value={form.nip}
            onChange={(e) => setForm({ ...form, nip: e.target.value })}
            className="h-9 bg-white text-xs"
            data-testid="draft-app-nip"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tanggal Lahir</Label>
          <Input
            type="date"
            value={form.birth_date}
            onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
            className="h-9 bg-white text-xs"
            data-testid="draft-app-birth"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Gaji Pensiun (Rp)</Label>
          <CurrencyInput
            value={form.pension_salary}
            onChange={(v) => setForm({ ...form, pension_salary: v })}
            className="h-9 bg-white text-xs"
            data-testid="draft-app-salary"
          />
        </div>

        {!app.sim_id && (
          <>
            <div className="space-y-1">
              <Label className="text-xs">Mitra Bank</Label>
              <select
                value={form.bank_key}
                onChange={(e) => setForm({ ...form, bank_key: e.target.value })}
                className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-xs"
                data-testid="draft-app-bank"
              >
                {(banks?.length ? banks : [{ key: form.bank_key, name: app.bank_name || form.bank_key }]).map((b) => (
                  <option key={b.key} value={b.key}>{b.full_name || b.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Dapem &amp; Kategori</Label>
              <div className="flex gap-1.5">
                <select
                  value={form.dapem}
                  onChange={(e) => setForm({ ...form, dapem: e.target.value })}
                  className="h-9 w-28 rounded-md border border-input bg-white px-2 text-xs"
                  data-testid="draft-app-dapem"
                >
                  <option value="TASPEN">TASPEN</option>
                  <option value="ASABRI">ASABRI</option>
                </select>
                <Input
                  value={form.debtor_type}
                  onChange={(e) => setForm({ ...form, debtor_type: e.target.value })}
                  placeholder="Pensiun / Prapensiun"
                  className="h-9 flex-1 bg-white text-xs"
                  data-testid="draft-app-debtor-type"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Rencana Plafond (Rp)</Label>
              <CurrencyInput
                value={form.plafond}
                onChange={(v) => setForm({ ...form, plafond: v })}
                className="h-9 bg-white text-xs"
                data-testid="draft-app-plafond"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Rencana Tenor (Bulan)</Label>
              <Input
                inputMode="numeric"
                value={form.tenor}
                onChange={(e) => setForm({ ...form, tenor: e.target.value.replace(/\D/g, "") })}
                placeholder="Contoh: 120"
                className="h-9 bg-white text-xs"
                data-testid="draft-app-tenor"
              />
            </div>
          </>
        )}

        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">Catatan Kelengkapan / Progres Draft</Label>
          <Textarea
            rows={2}
            value={form.draft_notes}
            onChange={(e) => setForm({ ...form, draft_notes: e.target.value })}
            placeholder="Contoh: Menunggu foto SK Pensiun asli dan buku tabungan dari nasabah besok pagi..."
            className="bg-white text-xs"
            data-testid="draft-app-notes"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <Button
          type="submit"
          disabled={busy}
          className="h-9 bg-amber-600 text-xs font-bold text-white hover:bg-amber-700"
          data-testid="app-save-draft-button"
        >
          {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
          Simpan sebagai Draft
        </Button>
      </div>
    </form>
  );
}

function NewAppDraftDialog({ open, onOpenChange, user, banks, prefillLeadId, onCreated }) {
  const isBsiOnly = String(user?.bank_scope || "").toLowerCase() === "bsi_only";
  const defaultBank = isBsiOnly ? "bsi_prapen" : (banks?.[0]?.key || "ams2");
  const [v, setV] = useState({
    lead_id: "",
    lead_name: "",
    mobile_phone: "",
    city: "",
    nopen: "",
    nip: "",
    birth_date: "",
    pension_salary: "",
    bank_key: defaultBank,
    dapem: "TASPEN",
    debtor_type: "Pensiun",
    plafond: "",
    tenor: "",
    draft_notes: ""
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV((prev) => ({ ...prev, bank_key: isBsiOnly ? "bsi_prapen" : (prev.bank_key || defaultBank) }));
    if (prefillLeadId) {
      api
        .get(`/leads/${prefillLeadId}`)
        .then(({ data }) => {
          setV((prev) => ({
            ...prev,
            lead_id: data.id,
            lead_name: data.name || "",
            mobile_phone: data.mobile_phone || data.phone || "",
            city: data.city || "",
            nopen: data.nopen || "",
            nip: data.nip || "",
            birth_date: data.birth_date ? String(data.birth_date).slice(0, 10) : "",
            pension_salary: data.pension_salary || "",
            draft_notes: prev.draft_notes || "Draft pengajuan dimulai dari data leads (kelengkapan berkas menyusul)."
          }));
        })
        .catch(() => {});
    }
  }, [open, prefillLeadId, isBsiOnly, defaultBank]);

  const submit = async (e) => {
    e.preventDefault();
    if (!v.lead_name.trim() || v.lead_name.trim().length < 2) {
      return toast.error("Minimal Nama Lengkap Calon Nasabah wajib diisi.");
    }
    setBusy(true);
    try {
      const { data } = await api.post("/applications/draft", {
        lead_id: v.lead_id || undefined,
        lead_name: v.lead_name.trim(),
        mobile_phone: v.mobile_phone.trim(),
        city: v.city.trim(),
        nopen: v.nopen.trim(),
        nip: v.nip.trim(),
        birth_date: v.birth_date || undefined,
        pension_salary: v.pension_salary ? Number(String(v.pension_salary).replace(/\D/g, "")) : undefined,
        bank_key: isBsiOnly ? "bsi_prapen" : v.bank_key,
        dapem: v.dapem,
        debtor_type: v.debtor_type.trim() || "Pensiun",
        plafond: v.plafond ? Number(String(v.plafond).replace(/\D/g, "")) : 0,
        tenor: v.tenor ? Number(String(v.tenor).replace(/\D/g, "")) : 0,
        draft_notes: v.draft_notes.trim()
      });
      toast.success(`Draft Pengajuan ${data.app_no} berhasil disimpan. Lanjutkan pengisian atau unggah berkas kapan saja.`);
      setV({
        lead_id: "",
        lead_name: "",
        mobile_phone: "",
        city: "",
        nopen: "",
        nip: "",
        birth_date: "",
        pension_salary: "",
        bank_key: defaultBank,
        dapem: "TASPEN",
        debtor_type: "Pensiun",
        plafond: "",
        tenor: "",
        draft_notes: ""
      });
      onOpenChange(false);
      onCreated(data);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto bg-white p-6" data-testid="new-app-draft-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-base font-bold text-[#17223B]">
            <FileClock className="h-5 w-5 text-amber-600" />
            Buat Pengajuan Baru (Save as Draft)
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            Cukup isi nama calon nasabah dan data yang sudah tersedia saat ini. Sisa data serta 8 dokumen KYC dapat dilengkapi bertahap tanpa input ulang.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs font-semibold">Nama Lengkap Calon Nasabah *</Label>
            <Input
              required
              value={v.lead_name}
              onChange={(e) => setV({ ...v, lead_name: e.target.value })}
              placeholder="Contoh: H. Ahmad Fauzi"
              data-testid="new-draft-name"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">No. HP / WhatsApp</Label>
            <Input
              value={v.mobile_phone}
              onChange={(e) => setV({ ...v, mobile_phone: e.target.value })}
              placeholder="0812xxxxxxxx"
              data-testid="new-draft-phone"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Kota / Domisili</Label>
            <Input
              value={v.city}
              onChange={(e) => setV({ ...v, city: e.target.value })}
              placeholder="Contoh: Gunungsitoli"
              data-testid="new-draft-city"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">NOPEN (Opsional)</Label>
            <Input
              value={v.nopen}
              onChange={(e) => setV({ ...v, nopen: e.target.value })}
              data-testid="new-draft-nopen"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Tanggal Lahir (Opsional)</Label>
            <Input
              type="date"
              value={v.birth_date}
              onChange={(e) => setV({ ...v, birth_date: e.target.value })}
              data-testid="new-draft-birth"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Mitra Bank Target</Label>
            <select
              value={isBsiOnly ? "bsi_prapen" : v.bank_key}
              disabled={isBsiOnly}
              onChange={(e) => setV({ ...v, bank_key: e.target.value })}
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-xs disabled:bg-slate-50"
              data-testid="new-draft-bank"
            >
              {(banks?.length ? banks : [{ key: "ams2", name: "KSP AMS2" }]).map((b) => (
                <option key={b.key} value={b.key}>{b.full_name || b.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Dapem</Label>
            <select
              value={v.dapem}
              onChange={(e) => setV({ ...v, dapem: e.target.value })}
              className="h-10 w-full rounded-md border border-input bg-white px-3 text-xs"
              data-testid="new-draft-dapem"
            >
              <option value="TASPEN">TASPEN</option>
              <option value="ASABRI">ASABRI</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Rencana Plafond (Opsional)</Label>
            <CurrencyInput
              value={v.plafond}
              onChange={(n) => setV({ ...v, plafond: n })}
              data-testid="new-draft-plafond"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Rencana Tenor / Bulan (Opsional)</Label>
            <Input
              inputMode="numeric"
              value={v.tenor}
              onChange={(e) => setV({ ...v, tenor: e.target.value.replace(/\D/g, "") })}
              placeholder="Contoh: 120"
              data-testid="new-draft-tenor"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-xs">Catatan Kelengkapan Dokumen / Progres</Label>
            <Textarea
              rows={2}
              value={v.draft_notes}
              onChange={(e) => setV({ ...v, draft_notes: e.target.value })}
              placeholder="Contoh: Nasabah setuju pengajuan, KTP sudah diterima, SK Pensiun menyusul..."
              data-testid="new-draft-notes"
            />
          </div>
          <DialogFooter className="sm:col-span-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={busy}
              className="bg-amber-600 text-white hover:bg-amber-700 font-bold"
              data-testid="submit-new-app-draft-btn"
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Simpan sebagai Draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AppDetail({ appId, banks, onClose, onChanged, onSelectApp }) {
  const { user } = useAuth();
  const [app, setApp] = useState(null);
  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    if (!appId) return;
    const request = ++latestRequest.current;
    try {
      const { data } = await api.get(`/applications/${appId}`);
      if (request === latestRequest.current) setApp(data);
    } catch (e) {
      if (request === latestRequest.current) { toast.error(errMsg(e)); onClose(); }
    }
  }, [appId, onClose]);
  useEffect(() => {
    setApp(null);
    load();
    return () => { latestRequest.current++; };
  }, [load]);
  const changed = () => { load(); onChanged(); };
  const { stopped, booking, cancelled, rejected } = app ? progressStatus(app) : {};
  const editable = Boolean(app) && !stopped && !booking;
  const canReview = ["super_admin", "admin_ops", "admin_branch"].includes(user?.role);
  const isFieldUploader = ["marketing", "sales_manager"].includes(user?.role);
  const directSm = isDirectSmApp(app);
  const canUpload =
    editable &&
    (
      (canReview && app.stage === "upload_dokumen") ||
      (isFieldUploader && (app.stage === "upload_dokumen" || ["marketing", "sales_manager"].includes(app.pending?.party) || ["revisi", "draft"].includes(app.pending?.type)))
    );
  const canEditDraft =
    editable &&
    app.stage === "upload_dokumen" &&
    !(isFieldUploader && app.pending?.party === "admin_ops" && app.pending?.type === "pemeriksaan");
  return (
    <Dialog open={!!appId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="w-[calc(100%-1.25rem)] max-w-3xl max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xl sm:w-[92vw] sm:p-6"
        data-testid="app-detail-sheet"
      >
        <DialogDescription className="sr-only">
          Detail progres pengajuan, dokumen calon debitur, tindakan tahapan, dan koreksi pengajuan.
        </DialogDescription>
        {!app ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20">
            <DialogHeader className="sr-only">
              <DialogTitle>Memuat detail pengajuan</DialogTitle>
            </DialogHeader>
            <Loader2 className="h-6 w-6 animate-spin text-[#5720B8]" />
            <span className="text-xs text-slate-500">Memuat detail pengajuan…</span>
          </div>
        ) : (
          <div className="space-y-6">
            <DialogHeader className="text-left border-b border-slate-100 pb-4 pr-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#5720B8]">{app.app_no}</span>
                <PendingBadge app={app} />
              </div>
              <DialogTitle className="font-display text-2xl font-bold uppercase text-[#17223B]" data-testid="app-detail-name">
                {app.lead_name}
              </DialogTitle>

              {/* Stat & Info Cards */}
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Plafond Pengajuan</p>
                  <p className="mt-0.5 text-sm font-bold text-[#17223B] lp-num">{rp(app.plafond)}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Tenor Kredit</p>
                  <p className="mt-0.5 text-sm font-bold text-[#17223B]">{app.tenor} Bulan</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">Mitra Pembiayaan</p>
                  <p className="mt-0.5 truncate text-xs font-bold text-slate-800" title={app.bank_name}>{app.bank_name}</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                    {directSm ? "Pemilik Data / Cabang" : "Marketing / Cabang"}
                  </p>
                  <p
                    className="mt-0.5 truncate text-xs font-bold text-slate-800"
                    title={directSm ? `Milik SM: ${app.sales_manager_name || "-"} (${app.branch})` : `${app.marketing_name} (${app.branch})`}
                    data-testid="app-detail-owner"
                  >
                    {directSm
                      ? `Milik SM: ${app.sales_manager_name || "Sales Manager"} • ${app.branch}`
                      : `${app.marketing_name} ${app.sales_manager_name ? `(SM: ${app.sales_manager_name})` : ""} • ${app.branch}`}
                  </p>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                {directSm ? (
                  <span className="rounded-md bg-purple-100 px-2.5 py-1 text-xs font-bold text-[#351080]" data-testid="badge-owner-sm">
                    Milik Sales Manager{app.sales_manager_name ? `: ${app.sales_manager_name}` : ""}
                  </span>
                ) : user?.role === "sales_manager" ? (
                  <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-[#046C4E]" data-testid="badge-sm-team-backup">
                    Milik Tim Marketing: {app.marketing_name}{canUpload && " (SM Dapat Bantu Upload)"}
                  </span>
                ) : null}
                <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {app.debtor_type}
                </span>
                {app.dapem && (
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    Dapem: <b>{app.dapem}</b>
                  </span>
                )}
                {app.reopened_from_app_no && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-[#351080]" data-testid="badge-reopened-from">
                    <RotateCcw className="h-3 w-3" />
                    Pengajuan ulang dari {app.reopened_from_app_no}
                  </span>
                )}
              </div>
            </DialogHeader>

            {rejected && !cancelled && (
              <section
                className="rounded-xl border border-purple-200 bg-purple-50/60 p-4 space-y-3"
                data-testid="reopen-application-card"
              >
                <div className="space-y-1">
                  <p className="font-display text-sm font-bold text-[#17223B]">
                    {app.reopened_to_app_no
                      ? "Pengajuan Ini Sudah Diulangi"
                      : "Pengajuan Ditolak Bank — Ajukan Ulang Tanpa Input Dari Awal"}
                  </p>
                  {app.reject_reason && (
                    <p className="text-xs text-red-800 bg-red-50/90 border border-red-200/80 rounded-lg px-2.5 py-1.5">
                      <b>Alasan penolakan:</b> {app.reject_reason}
                    </p>
                  )}
                  {app.reopened_to_app_no ? (
                    <p className="text-xs text-slate-700">
                      Sudah dibuatkan pengajuan baru dengan nomor <b className="font-mono text-[#351080]">{app.reopened_to_app_no}</b>. Riwayat penolakan ini tetap tersimpan dan tidak dapat diulangi kembali untuk mencegah duplikasi.
                    </p>
                  ) : app.can_reopen ? (
                    <p className="text-xs text-slate-700">
                      Data nasabah dan dokumen yang sudah diunggah akan otomatis disalin ke pengajuan baru di tahap <b>Upload Dokumen</b> sehingga tim bisa langsung melengkapi atau mengganti bank tujuan.
                    </p>
                  ) : (
                    <p className="text-xs text-amber-900">
                      {app.action_protection_reason || "Pengajuan ini saat ini tidak dapat diulangi."}
                    </p>
                  )}
                </div>
                {app.can_reopen && (
                  <div className="flex flex-wrap items-center gap-2">
                    <ApplicationCorrectionDialog
                      key={`${app.id}-${app.correction_state}-reopen_application`}
                      action="reopen_application"
                      app={app}
                      onChanged={() => { setApp(null); changed(); }}
                      onDeleted={() => { onClose(); onChanged(); }}
                      onReopened={(created) => {
                        onChanged();
                        if (created?.id && onSelectApp) onSelectApp(created.id);
                        else { setApp(null); load(); }
                      }}
                    />
                  </div>
                )}
              </section>
            )}

            {!stopped && app.pending?.note && (
              <div className="flex gap-2.5 rounded-xl border border-[#F28A19]/30 bg-[#F28A19]/8 p-3.5 text-sm text-[#9A5200]" data-testid="pending-note">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">{PARTY[app.pending.party] || "Petugas"} perlu menindaklanjuti:</span>
                  <p className="mt-0.5">{app.pending.note}</p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="font-display text-sm font-bold text-[#17223B]">Progres 7 Tahapan Pengajuan</p>
              <StageTracker app={app} />
            </div>

            {booking && app.booking && (
              <div className="space-y-2" data-testid="booking-info">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-900">
                  <div className="rounded-full bg-emerald-200/70 p-1 text-emerald-800 shrink-0 mt-0.5">
                    <Check className="h-4 w-4" />
                  </div>
                  <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Tanggal Booking</span>
                      <b className="mt-0.5 block text-xs font-bold text-emerald-950">{fmtDate(app.booking.date)}</b>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Nomor Kredit Bank</span>
                      <b className="mt-0.5 block font-mono text-xs font-bold text-emerald-950">{app.booking.credit_no}</b>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Dikonfirmasi Oleh</span>
                      <b className="mt-0.5 block truncate text-xs font-bold text-emerald-950" title={app.booking.confirmed_by}>{app.booking.confirmed_by}</b>
                    </div>
                  </div>
                </div>
                {app.claim && (
                  <div className="flex items-center justify-between rounded-lg border border-emerald-100 bg-white px-3 py-2 text-xs">
                    <span className="text-slate-600 font-medium">
                      Status Insentif Marketing:
                    </span>
                    <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                      app.claim.status === "PAID"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-purple-100 text-purple-800"
                    }`}>
                      {app.claim.status === "PAID" ? "LUNAS (PAID)" : app.claim.status} • {app.claim.amount_fixed && app.claim.amount != null ? rp(app.claim.amount) : "Menunggu penetapan Admin"}
                    </span>
                  </div>
                )}
              </div>
            )}

            {canEditDraft && (
              <DraftFormEditor app={app} banks={banks} onSaved={changed} />
            )}

            <div className="space-y-2">
              <p className="font-display text-sm font-bold text-[#17223B]">Dokumen Calon Debitur</p>
              <DocChecklist app={app} admin={canReview} canUpload={canUpload} onChanged={changed} />
            </div>

            {!stopped && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                <p className="font-display text-sm font-bold text-[#17223B]">Tindakan Tahapan</p>
                <ActionPanel app={app} user={user} onChanged={changed} />
              </div>
            )}

            {isCentral(user) && (
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-4" data-testid="application-corrections">
                <div className="space-y-0.5">
                  <h3 className="font-display text-sm font-bold text-[#17223B]">Koreksi & Penghapusan Data Uji</h3>
                  {!cancelled && !app.action_protection_reason && (
                    <p className="text-xs text-slate-600">
                      Untuk menghapus permanen data uji (dummy): klik <b>Batalkan pengajuan</b> dan centang penanda data uji, lalu tombol <b>Hapus permanen</b> akan terbuka.
                    </p>
                  )}
                </div>
                {app.action_protection_reason && <p className="text-sm text-amber-900">{app.action_protection_reason}</p>}
                {cancelled && !app.action_protection_reason && app.delete_protection_reason && (
                  <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                    Penghapusan dibatasi: {app.delete_protection_reason}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {(cancelled ? ["restore_application", "delete_application"] : ["correct_booking_rejected", "cancel_application"]).map((action) => (
                    <ApplicationCorrectionDialog key={`${app.id}-${app.correction_state}-${action}`} action={action} app={app}
                      onChanged={() => { setApp(null); changed(); }} onDeleted={() => { onClose(); onChanged(); }} />
                  ))}
                  {cancelled && !app.can_delete && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled
                      data-testid="action-delete_application-disabled"
                      title={app.delete_protection_reason || "Pengajuan ini dilindungi dan tidak dapat dihapus permanen."}
                      className="h-auto min-h-10 border-slate-200 text-slate-400"
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" />
                      Hapus permanen (Terkunci)
                    </Button>
                  )}
                </div>
              </section>
            )}

            <div className="space-y-2">
              <p className="font-display text-sm font-bold text-[#17223B]">Riwayat Aktivitas</p>
              <ul className="space-y-2.5" data-testid="app-history">
                {[...app.history].reverse().map((h) => (
                  <li key={h.id} className="border-l-2 border-[#5720B8]/40 pl-3 text-sm">
                    <p className="text-[#17223B]">
                      <b className="capitalize font-semibold">{CORRECTION_LABELS[h.action] || h.action.replaceAll("_", " ")}</b>
                      {h.note && ` — ${h.note}`}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {h.user_name} ({PARTY[h.role] || h.role}) • {fmtDateTime(h.at)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Progress() {
  const { user } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [f, setF] = useState({ q: "", stage: stageFilter(user, sp.get("stage")), branch: "", date_from: "", date_to: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [banks, setBanks] = useState([]);
  const [openId, setOpenId] = useState(sp.get("app"));
  const [newDraftOpen, setNewDraftOpen] = useState(Boolean(sp.get("new_draft_lead")));
  const [prefillLeadId, setPrefillLeadId] = useState(sp.get("new_draft_lead") || "");

  useEffect(() => {
    api.get("/banks").then((r) => setBanks((r.data?.banks || []).filter((b) => b.supported !== false))).catch(() => {});
  }, []);

  useEffect(() => {
    const urlStage = stageFilter(user, sp.get("stage"));
    const urlApp = sp.get("app");
    const urlDraftLead = sp.get("new_draft_lead") || "";
    if (urlApp) setOpenId(urlApp);
    if (urlDraftLead) {
      setPrefillLeadId(urlDraftLead);
      setNewDraftOpen(true);
    }
    setF((prev) => (prev.stage === urlStage ? prev : { ...prev, stage: urlStage }));
  }, [sp, user.role]);

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const { data } = await api.get("/applications", { params: { ...f, page, page_size: 10 } });
      if (request !== latestRequest.current) return;
      setData(data);
      if (page > 1 && !data.items.length) setPage(Math.max(1, Math.ceil(data.total / 10)));
    } catch (e) {
      if (request === latestRequest.current) {
        setData(null);
        toast.error(errMsg(e, "Daftar pengajuan gagal dimuat. Muat ulang halaman untuk mencoba lagi."));
      }
    }
  }, [f, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); setPage(1); };
  const close = useCallback(() => setOpenId(null), []);

  return (
    <div>
      <PageHeader
        eyebrow="Pengajuan"
        title="List Progress Leads"
        desc={
          user.bank_scope === "bsi_only"
            ? `Pengajuan pembiayaan khusus Bank Syariah Indonesia (BSI) di Cabang ${user.branch || "Anda"}.`
            : user.role === "marketing"
            ? "Progress pengajuan calon debitur milik Anda."
            : user.role === "sales_manager"
            ? `Progress pengajuan mandiri milik Anda serta tim marketing binaan Anda (${user.name}) di Cabang ${user.branch || "Anda"}.`
            : user.role === "admin_branch"
            ? `Pengajuan seluruh mitra bank di Cabang ${user.branch || "Anda"}.`
            : user.role === "admin_ops"
            ? `Pengajuan operasional seluruh cabang.`
            : "Seluruh pengajuan di semua cabang."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {user.bank_scope === "bsi_only" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#046C4E]" data-testid="scope-badge-bsi">
                <span className="h-2 w-2 rounded-full bg-[#046C4E]" />
                Otoritas: Khusus Bank Syariah Indonesia (BSI)
              </span>
            ) : user.role === "admin_branch" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700" data-testid="scope-badge-all">
                Otoritas: Multi Mitra (All Bank)
              </span>
            ) : null}
            <CtaButton
              type="button"
              onClick={() => { setPrefillLeadId(""); setNewDraftOpen(true); }}
              className="h-10 text-xs"
              data-testid="new-app-draft-button"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Buat Draft Pengajuan
            </CtaButton>
          </div>
        }
      />
      <div className="lp-card overflow-hidden">
        <FilterBar>
          <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
            <Input
              value={f.q}
              onChange={(e) => set("q", e.target.value)}
              placeholder="Cari nama, ID, marketing…"
              className="h-10 pl-9"
              data-testid="progress-search-input"
            />
          </div>
          <select className={sel} value={f.stage} onChange={(e) => set("stage", e.target.value)} aria-label="Tahap pengajuan" data-testid="progress-stage-filter">
            {STAGE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            {isCentral(user) && <option value="cancelled">Dibatalkan</option>}
          </select>
          {["super_admin", "admin_ops"].includes(user.role) && (
            <select className={sel} value={f.branch} onChange={(e) => set("branch", e.target.value)} data-testid="progress-branch-filter">
              <option value="">Semua cabang</option>
              {(data?.branches || []).map((b) => <option key={b}>{b}</option>)}
            </select>
          )}
          <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:flex sm:w-auto">
            <Input type="date" className="h-10 min-w-0 w-full px-2 text-xs sm:w-auto sm:px-3 sm:text-sm" value={f.date_from} onChange={(e) => set("date_from", e.target.value)} aria-label="Dari tanggal" data-testid="progress-date-from" />
            <span className="text-xs text-slate-600">s/d</span>
            <Input type="date" className="h-10 min-w-0 w-full px-2 text-xs sm:w-auto sm:px-3 sm:text-sm" value={f.date_to} onChange={(e) => set("date_to", e.target.value)} aria-label="Sampai tanggal" data-testid="progress-date-to" />
          </div>
        </FilterBar>

        {/* Desktop Table View */}
        <DesktopTable testid="progress-table">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[130px] whitespace-nowrap">ID Pengajuan</TableHead>
                <TableHead className="min-w-[150px]">Calon Nasabah</TableHead>
                <TableHead className="w-[160px] whitespace-nowrap">Tahap Proses</TableHead>
                <TableHead className="w-[140px] whitespace-nowrap">Status</TableHead>
                <TableHead className="w-[140px] whitespace-nowrap">Plafond & Tenor</TableHead>
                <TableHead className="w-[160px]">Bank Mitra</TableHead>
                {user.role !== "marketing" && <TableHead className="w-[140px]">Marketing</TableHead>}
                <TableHead className="w-[110px] whitespace-nowrap">Cabang</TableHead>
                <TableHead className="w-[110px] whitespace-nowrap">Tgl Masuk</TableHead>
                <TableHead className="min-w-[160px]">Catatan / Alasan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.items.map((a) => (
                <TableRow
                  key={a.id}
                  className="cursor-pointer hover:bg-[#5720B8]/[0.03]"
                  onClick={() => setOpenId(a.id)}
                  data-testid={`progress-row-${a.id}`}
                >
                  <TableCell className="whitespace-nowrap font-mono text-xs font-bold text-[#351080]">
                    {a.app_no}
                  </TableCell>
                  <TableCell>
                    <p className="font-bold text-[#17223B] uppercase">{a.lead_name}</p>
                    <p className="text-[11px] text-slate-500 font-normal">{a.debtor_type}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <StageProgress app={a} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <PendingBadge app={a} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <p className="text-xs font-bold text-[#17223B] lp-num">{rp(a.plafond)}</p>
                    <p className="text-[11px] text-slate-500">{a.tenor} Bulan</p>
                  </TableCell>
                  <TableCell className="max-w-[160px]">
                    <span className="block truncate text-xs font-medium text-slate-800" title={a.bank_name}>
                      {a.bank_name}
                    </span>
                  </TableCell>
                  {user.role !== "marketing" && (
                    <TableCell className="max-w-[150px]">
                      {isDirectSmApp(a) ? (
                        <>
                          <span className="inline-flex items-center rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-[#351080]">
                            MILIK SM
                          </span>
                          <span className="mt-0.5 block truncate text-xs font-semibold text-slate-800" title={a.sales_manager_name || "Sales Manager"}>
                            {a.sales_manager_name || "Sales Manager"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="block truncate text-xs font-semibold text-slate-800" title={a.marketing_name}>
                            {a.marketing_name}
                          </span>
                          {a.sales_manager_name && (
                            <span className="block truncate text-[10px] font-medium text-slate-500" title={`SM: ${a.sales_manager_name}`}>
                              SM: {a.sales_manager_name}
                            </span>
                          )}
                        </>
                      )}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap text-xs text-slate-600">
                    {a.branch}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-slate-600 lp-num">
                    {fmtDate(a.created_at)}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate text-xs text-slate-500" title={progressStatus(a).note || ""}>
                    {progressStatus(a).note || "-"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DesktopTable>

        {/* Mobile List View */}
        <MobileList testid="progress-mobile-list">
          {data?.items.map((a) => (
            <ListCard
              key={a.id}
              onClick={() => setOpenId(a.id)}
              testid={`progress-card-${a.id}`}
              title={a.lead_name}
              subtitle={`${a.app_no} • ${a.bank_name}`}
              badge={<PendingBadge app={a} />}
              meta={[
                user.role !== "marketing"
                  ? isDirectSmApp(a)
                    ? `Milik SM: ${a.sales_manager_name || "Sales Manager"} • ${a.branch}`
                    : a.sales_manager_name
                    ? `${a.marketing_name} (SM: ${a.sales_manager_name}) • ${a.branch}`
                    : `${a.marketing_name} (${a.branch})`
                  : a.branch,
                `${rp(a.plafond)} / ${a.tenor} bln`,
                fmtDate(a.created_at)
              ]}
            >
              <div className="mt-2 space-y-1.5">
                <StageProgress app={a} mobile />
                {progressStatus(a).note && (
                  <p className="mt-1 truncate text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                    {progressStatus(a).note}
                  </p>
                )}
              </div>
            </ListCard>
          ))}
        </MobileList>

        {data && !data.items.length && <Empty text="Belum ada pengajuan" />}
        {data && <Pager page={page} pageSize={10} total={data.total} onPage={setPage} testid="progress-pager" />}
      </div>
      <AppDetail appId={openId} banks={banks} onClose={close} onChanged={load} onSelectApp={setOpenId} />
      <NewAppDraftDialog
        open={newDraftOpen}
        onOpenChange={(o) => {
          setNewDraftOpen(o);
          if (!o && sp.has("new_draft_lead")) {
            const nextSp = new URLSearchParams(sp);
            nextSp.delete("new_draft_lead");
            setSp(nextSp, { replace: true });
          }
        }}
        user={user}
        banks={banks}
        prefillLeadId={prefillLeadId}
        onCreated={(created) => {
          load();
          setOpenId(created.id);
        }}
      />
    </div>
  );
}
