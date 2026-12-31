import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Users
} from "lucide-react";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { fmtDateTime, ROLE_LABEL } from "../lib/format";
import { PageHeader } from "../components/common";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";

const WA_GROUP_RE = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{10,64}\/?$/;

function todayWibInputValue() {
  const wibMs = Date.now() + 7 * 60 * 60 * 1000;
  return new Date(wibMs).toISOString().slice(0, 10);
}

function cleanBulletsFromText(raw) {
  return String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[•*\-–—]+)\s*/, "").trim())
    .filter(Boolean);
}

function bulletsToTextarea(list) {
  if (!Array.isArray(list) || list.length === 0) return "";
  return list.join("\n");
}

function buildClientWaPreview({ dateLabel, adminName, areaLabel, metrics, kendalaText, tindakText }) {
  const kendala = cleanBulletsFromText(kendalaText);
  const tindak = cleanBulletsFromText(tindakText);
  const kItems = kendala.length > 0 ? kendala : ["Tidak ada kendala operasional"];
  const tItems = tindak.length > 0 ? tindak : ["Monitoring simulasi masuk dan koordinasi pengajuan tim lapangan"];
  const m = metrics || {};

  return [
    "📊 DAILY REPORT ADMIN",
    "LAYANAN PENSIUNAN",
    "",
    `🗓️ Tanggal : ${dateLabel || "-"}`,
    `👤 Nama Admin : ${adminName || "-"}`,
    `📍 Area : ${areaLabel || "-"}`,
    "",
    "1. AKTIVITAS PORTAL",
    ` • Simulasi By Admin : ${m.simulasi_by_admin ?? 0}`,
    ` • Simulasi Mandiri : ${m.simulasi_mandiri ?? 0}`,
    ` • Pengajuan By Admin : ${m.pengajuan_by_admin ?? 0}`,
    ` • Pengajuan Mandiri : ${m.pengajuan_mandiri ?? 0}`,
    "",
    "2. HASIL PENGAJUAN",
    ` • Reguler (All Produk) : ${m.reguler_all_produk ?? 0}`,
    ` • Platinum (All Produk) : ${m.platinum_all_produk ?? 0}`,
    ` • Total Pengajuan : ${m.total_pengajuan ?? 0}`,
    ` • Total Approved : ${m.total_approved ?? 0}`,
    ` • Total Akad/Booking : ${m.total_akad_booking ?? 0}`,
    "",
    "3. KENDALA",
    ...kItems.map((item) => ` • ${item}`),
    "",
    "4. TINDAK LANJUT",
    ...tItems.map((item) => ` • ${item}`),
    "",
    "_____________________________",
    "*LAYANAN PENSIUNAN*",
    "_Amanah-Terpercaya-Dekat dengan Anda_"
  ].join("\n").normalize("NFC");
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallback below */
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

export default function AdminAutoReport() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const isBranchAdmin = user?.role === "admin_branch";

  const [reportDate, setReportDate] = useState(todayWibInputValue);
  const [periodMode, setPeriodMode] = useState("daily");
  const [selectedAdminId, setSelectedAdminId] = useState(user?.id || "");
  const [selectedArea, setSelectedArea] = useState(isBranchAdmin ? (user?.branch || "") : "ALL");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [payload, setPayload] = useState(null);
  const [history, setHistory] = useState([]);

  const [kendalaText, setKendalaText] = useState("");
  const [tindakText, setTindakText] = useState("");

  const [editingGroupLink, setEditingGroupLink] = useState(false);
  const [groupLinkDraft, setGroupLinkDraft] = useState("");
  const [savingLink, setSavingLink] = useState(false);

  const loadReport = useCallback(async (opts = {}) => {
    const targetDate = opts.date ?? reportDate;
    const targetPeriod = opts.period ?? periodMode;
    const targetAdmin = opts.adminId ?? selectedAdminId;
    const targetArea = opts.area ?? selectedArea;

    setLoading(true);
    try {
      const params = { date: targetDate, period: targetPeriod };
      if (isSuperAdmin && targetAdmin) params.admin_id = targetAdmin;
      if (!isBranchAdmin && targetArea) params.area = targetArea;

      const [{ data }, histRes] = await Promise.all([
        api.get("/admin-reports/generate", { params }),
        api.get("/admin-reports/history", { params: { limit: 15 } })
      ]);

      setPayload(data);
      setKendalaText(bulletsToTextarea(data.report?.kendala || data.report?.auto_kendala || []));
      setTindakText(bulletsToTextarea(data.report?.tindak_lanjut || data.report?.auto_tindak_lanjut || []));
      setGroupLinkDraft(data.settings?.wa_group_invite_url || "");
      setHistory(Array.isArray(histRes.data?.items) ? histRes.data.items : []);
      if (data.report?.area_key && !isBranchAdmin && data.report.area_locked) {
        setSelectedArea(data.report.area_key);
      }
    } catch (err) {
      toast.error(errMsg(err, "Gagal memuat data Daily Report Admin."));
    } finally {
      setLoading(false);
    }
  }, [reportDate, periodMode, selectedAdminId, selectedArea, isSuperAdmin, isBranchAdmin]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const report = payload?.report || null;
  const compliance = payload?.compliance || [];
  const availableAdmins = payload?.available_admins || [];
  const availableAreas = payload?.available_areas || [];
  const groupInviteUrl = payload?.settings?.wa_group_invite_url || "";
  const validGroupUrl = Boolean(groupInviteUrl && WA_GROUP_RE.test(groupInviteUrl));

  const reportedCount = compliance.filter((c) => c.reported_today).length;

  const liveFormattedText = useMemo(() => {
    if (!report) return "";
    return buildClientWaPreview({
      dateLabel: report.date_label,
      adminName: report.admin_name,
      areaLabel: report.area_label,
      metrics: report.metrics,
      kendalaText,
      tindakText
    });
  }, [report, kendalaText, tindakText]);

  const persistReport = async (sentChannel) => {
    if (!report) return null;
    const body = {
      report_date: reportDate,
      period_mode: periodMode,
      sent_channel: sentChannel,
      kendala: cleanBulletsFromText(kendalaText),
      tindak_lanjut: cleanBulletsFromText(tindakText)
    };
    if (isSuperAdmin && selectedAdminId) body.admin_id = selectedAdminId;
    if (!isBranchAdmin && selectedArea) body.area = selectedArea;

    const { data } = await api.post("/admin-reports", body);
    setPayload((prev) => prev ? {
      ...prev,
      report: data.report,
      compliance: data.compliance || prev.compliance
    } : prev);
    setKendalaText(bulletsToTextarea(data.report?.kendala || []));
    setTindakText(bulletsToTextarea(data.report?.tindak_lanjut || []));
    try {
      const histRes = await api.get("/admin-reports/history", { params: { limit: 15 } });
      setHistory(Array.isArray(histRes.data?.items) ? histRes.data.items : []);
    } catch {
      /* ignore non-fatal history refresh */
    }
    return data.report;
  };

  const handleSendWhatsAppShare = async () => {
    setSaving("wa_share");
    try {
      const saved = await persistReport("whatsapp_share");
      const finalText = saved?.formatted_text || liveFormattedText;
      const copied = await copyTextSafe(finalText);
      const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(finalText.normalize("NFC"))}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      toast.success(
        copied
          ? "Laporan tersimpan & disalin! Pilih Grup WA Kantor lalu tekan Kirim."
          : "Laporan tersimpan! WhatsApp dibuka dengan format siap kirim."
      );
    } catch (err) {
      toast.error(errMsg(err, "Gagal menyimpan dan membuka WhatsApp."));
    } finally {
      setSaving("");
    }
  };

  const handleCopyAndOpenGroup = async () => {
    if (!validGroupUrl) {
      if (isSuperAdmin) {
        setEditingGroupLink(true);
        toast.info("Masukkan link undangan Grup WA kantor (https://chat.whatsapp.com/...) terlebih dahulu.");
      } else {
        toast.info("Link Grup WA kantor belum disetel oleh CEO. Gunakan tombol hijau 'Kirim ke WhatsApp'.");
      }
      return;
    }
    setSaving("wa_group");
    try {
      const saved = await persistReport("whatsapp_group_link");
      const finalText = saved?.formatted_text || liveFormattedText;
      const copied = await copyTextSafe(finalText);
      window.open(groupInviteUrl, "_blank", "noopener,noreferrer");
      toast.success(
        copied
          ? "Teks tersalin & Grup WA dibuka! Tinggal Tempel (Paste) lalu Kirim."
          : "Laporan tersimpan & Grup WA dibuka. Silakan salin teks manual bila perlu."
      );
    } catch (err) {
      toast.error(errMsg(err, "Gagal membuka Grup WhatsApp."));
    } finally {
      setSaving("");
    }
  };

  const handleCopyOnly = async () => {
    const copied = await copyTextSafe(liveFormattedText);
    if (copied) {
      toast.success("Format laporan WhatsApp berhasil disalin ke clipboard.");
    } else {
      toast.error("Gagal menyalin teks otomatis. Silakan blok teks pratinjau lalu salin.");
    }
  };

  const handleSaveOnly = async () => {
    setSaving("save");
    try {
      await persistReport("portal_save");
      toast.success("Daily Report Admin berhasil disimpan ke riwayat portal.");
    } catch (err) {
      toast.error(errMsg(err, "Gagal menyimpan laporan harian."));
    } finally {
      setSaving("");
    }
  };

  const handleResetAutoDraft = () => {
    if (!report) return;
    setKendalaText(bulletsToTextarea(report.auto_kendala || []));
    setTindakText(bulletsToTextarea(report.auto_tindak_lanjut || []));
    toast.info("Kendala & Tindak Lanjut dikembalikan ke draf otomatis sistem.");
  };

  const handleSaveGroupLink = async () => {
    const trimmed = groupLinkDraft.trim();
    if (trimmed && !WA_GROUP_RE.test(trimmed)) {
      toast.error("Link Grup WA harus diawali https://chat.whatsapp.com/...");
      return;
    }
    setSavingLink(true);
    try {
      const { data } = await api.put("/admin-reports/settings", {
        wa_group_invite_url: trimmed
      });
      setPayload((prev) => prev ? {
        ...prev,
        settings: {
          ...prev.settings,
          wa_group_invite_url: data.wa_group_invite_url,
          updated_by_name: data.updated_by_name,
          updated_at: data.updated_at
        }
      } : prev);
      setEditingGroupLink(false);
      toast.success(data.wa_group_invite_url ? "Link Grup WhatsApp berhasil disimpan." : "Link Grup WhatsApp dikosongkan.");
    } catch (err) {
      toast.error(errMsg(err, "Gagal menyimpan link grup WhatsApp."));
    } finally {
      setSavingLink(false);
    }
  };

  const handleSelectAdminPill = (adminObj) => {
    setSelectedAdminId(adminObj.id);
    if (adminObj.role === "admin_branch") {
      setSelectedArea(adminObj.branch);
    } else if (selectedArea && adminObj.id !== "ALL_ADMINS") {
      setSelectedArea("ALL");
    }
  };

  return (
    <div className="space-y-6 pb-8" data-testid="admin-auto-report-page">
      <PageHeader
        eyebrow="OTOMATISASI PELAPORAN OPERASIONAL • ZONA WAKTU WIB"
        title="Daily Report Admin (Generator Grup WhatsApp)"
        desc="Rekap otomatis aktivitas simulasi, hasil pengajuan, serta draf kendala & tindak lanjut sesuai peran dan cakupan masing-masing Admin."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() => loadReport()}
            disabled={loading}
            className="border-slate-300 text-slate-700"
            data-testid="admin-report-refresh-btn"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang Data
          </Button>
        }
      />

      {/* CEO / Super Admin Compliance Tracker */}
      {isSuperAdmin && compliance.length > 0 && (
        <section
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm"
          data-testid="admin-report-compliance-bar"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#351080]" />
                <h2 className="text-sm font-bold text-[#17223B]">
                  Pantauan Kepatuhan Laporan Harian ({reportedCount}/{compliance.length} Admin Sudah Lapor)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik nama Admin untuk meninjau angka otomatis maupun arsip laporan tanggal {report?.date_label || reportDate}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {compliance.map((item) => {
                const isSelected = selectedAdminId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectAdminPill(item)}
                    data-testid={`compliance-admin-${item.id}`}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      item.reported_today
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    } ${isSelected ? "ring-2 ring-[#351080] ring-offset-1" : ""}`}
                  >
                    {item.reported_today ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    )}
                    <span>
                      {item.name}
                      {item.bank_scope === "bsi_only" ? " • BSI" : ""}
                    </span>
                    <span className="hidden sm:inline text-[11px] font-medium opacity-80">
                      ({item.reported_today ? "Sudah Lapor" : "Belum Lapor"})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* LEFT COLUMN: Filter, Metrics & Editable Notes */}
        <section className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#17223B]">
              1. Filter &amp; Ringkasan Angka Otomatis
            </h2>
            {report?.saved_report && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"
                data-testid="admin-report-saved-badge"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tersimpan {fmtDateTime(report.saved_report.updated_at)}
              </span>
            )}
          </div>

          {/* Filter Row */}
          <div className={`grid grid-cols-1 gap-3.5 ${isSuperAdmin ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="ar-date" className="text-xs font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Tanggal (WIB)
                </span>
              </Label>
              <Input
                id="ar-date"
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                data-testid="admin-report-date-input"
                className="bg-slate-50 font-medium text-[#17223B]"
              />
            </div>

            {isSuperAdmin && (
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="ar-admin" className="text-xs font-semibold text-slate-700">Nama Admin</Label>
                <select
                  id="ar-admin"
                  value={selectedAdminId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedAdminId(nextId);
                    const found = availableAdmins.find((a) => a.id === nextId);
                    if (found?.role === "admin_branch") {
                      setSelectedArea(found.branch);
                    } else {
                      setSelectedArea("ALL");
                    }
                  }}
                  data-testid="admin-report-admin-select"
                  className="flex h-10 w-full min-w-0 truncate rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-[#17223B] focus:outline-none focus:ring-2 focus:ring-[#351080]/30"
                >
                  {availableAdmins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}{a.id !== "ALL_ADMINS" ? ` (${ROLE_LABEL[a.role] || a.role})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="ar-area" className="text-xs font-semibold text-slate-700">Area Cakupan</Label>
              {report?.area_locked || isBranchAdmin ? (
                <div
                  className="flex h-10 min-w-0 items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-3 text-sm font-semibold text-slate-700"
                  data-testid="admin-report-area-locked"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#046C4E]" />
                  <span className="truncate">{report?.area_label || user?.branch}</span>
                </div>
              ) : (
                <select
                  id="ar-area"
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  data-testid="admin-report-area-select"
                  className="flex h-10 w-full min-w-0 truncate rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-[#17223B] focus:outline-none focus:ring-2 focus:ring-[#351080]/30"
                >
                  {availableAreas.map((a) => (
                    <option key={a.key} value={a.key}>{a.label}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <Label htmlFor="ar-period" className="text-xs font-semibold text-slate-700">Periode Hasil</Label>
              <select
                id="ar-period"
                value={periodMode}
                onChange={(e) => setPeriodMode(e.target.value)}
                data-testid="admin-report-period-select"
                className="flex h-10 w-full min-w-0 truncate rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-[#17223B] focus:outline-none focus:ring-2 focus:ring-[#351080]/30"
              >
                <option value="daily">Harian (Tanggal Ini)</option>
                <option value="mtd">Akumulasi Bulan (MTD)</option>
              </select>
            </div>
          </div>

          {/* 6 KPI Metric Cards */}
          {loading && !report ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-20 rounded-xl lp-skeleton" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" data-testid="admin-report-metrics-grid">
              <div className="rounded-xl border border-[#351080]/15 bg-[#351080]/[0.04] p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">Simulasi By Admin</p>
                <p className="mt-1 text-2xl font-bold text-[#351080] lp-num" data-testid="metric-sim-admin">
                  {report?.metrics?.simulasi_by_admin ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-[#351080]/15 bg-[#351080]/[0.04] p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">Simulasi Mandiri (SM/Mkt)</p>
                <p className="mt-1 text-2xl font-bold text-[#351080] lp-num" data-testid="metric-sim-mandiri">
                  {report?.metrics?.simulasi_mandiri ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">Pengajuan (Admin / Mandiri)</p>
                <p className="mt-1 text-2xl font-bold text-[#17223B] lp-num" data-testid="metric-app-split">
                  {report?.metrics?.pengajuan_by_admin ?? 0} / {report?.metrics?.pengajuan_mandiri ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">Reguler (All Produk)</p>
                <p className="mt-1 text-2xl font-bold text-[#17223B] lp-num" data-testid="metric-reguler">
                  {report?.metrics?.reguler_all_produk ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-semibold text-slate-700">Platinum (All Produk)</p>
                <p className="mt-1 text-2xl font-bold text-[#17223B] lp-num" data-testid="metric-platinum">
                  {report?.metrics?.platinum_all_produk ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-semibold text-[#046C4E]">Approved / Akad-Booking</p>
                <p className="mt-1 text-2xl font-bold text-[#046C4E] lp-num" data-testid="metric-approved-booking">
                  {report?.metrics?.total_approved ?? 0} / {report?.metrics?.total_akad_booking ?? 0}
                </p>
              </div>
            </div>
          )}

          {/* Editable Auto-Drafts */}
          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#046C4E]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Auto-Draft Aman UU PDP (tanpa NIK/No. HP nasabah)
              </span>
              <button
                type="button"
                onClick={handleResetAutoDraft}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#351080] hover:underline"
                data-testid="reset-autodraft-btn"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset ke Draf Otomatis
              </button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ar-kendala" className="text-xs font-bold text-[#17223B]">
                3. KENDALA (1 baris = 1 poin • bebas diedit)
              </Label>
              <Textarea
                id="ar-kendala"
                rows={3}
                value={kendalaText}
                onChange={(e) => setKendalaText(e.target.value)}
                placeholder="Contoh: 1 berkas menunggu revisi KTP ahli waris dari tim lapangan"
                data-testid="admin-report-kendala-input"
                className="text-sm leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ar-tindak" className="text-xs font-bold text-[#17223B]">
                4. TINDAK LANJUT (1 baris = 1 poin • bebas diedit)
              </Label>
              <Textarea
                id="ar-tindak"
                rows={3}
                value={tindakText}
                onChange={(e) => setTindakText(e.target.value)}
                placeholder="Contoh: Follow-up jadwal akad bank besok pukul 10.00 WIB"
                data-testid="admin-report-tindak-input"
                className="text-sm leading-relaxed"
              />
            </div>
          </div>

          {/* WhatsApp Group Link Setting Box */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-4 w-4 shrink-0 text-[#046C4E]" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#17223B]">Link Grup WhatsApp Kantor</p>
                  <p className="truncate text-[11px] text-slate-600">
                    {validGroupUrl
                      ? "Terhubung — tombol 'Auto-Copy & Buka Grup WA' siap digunakan."
                      : "Belum disetel — tombol hijau 'Kirim ke WhatsApp' tetap langsung berjalan."}
                  </p>
                </div>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setEditingGroupLink((v) => !v)}
                  className="text-xs font-bold text-[#351080] hover:underline shrink-0"
                  data-testid="toggle-group-link-btn"
                >
                  {editingGroupLink ? "Tutup" : validGroupUrl ? "Ubah Link" : "Setel Link"}
                </button>
              )}
            </div>

            {isSuperAdmin && editingGroupLink && (
              <div className="flex flex-col gap-2 sm:flex-row pt-1">
                <Input
                  value={groupLinkDraft}
                  onChange={(e) => setGroupLinkDraft(e.target.value)}
                  placeholder="https://chat.whatsapp.com/XXXXXXXXXXXXXXXXXXXX"
                  data-testid="group-link-input"
                  className="bg-white text-xs"
                />
                <Button
                  type="button"
                  onClick={handleSaveGroupLink}
                  disabled={savingLink}
                  className="bg-[#351080] hover:bg-[#2a0c66] text-white shrink-0"
                  data-testid="save-group-link-btn"
                >
                  {savingLink ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                  Simpan Link
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN: Live WhatsApp Bubble Preview & Action Buttons */}
        <section className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <h2 className="font-display text-base font-bold text-[#17223B]">
            2. Pratinjau Pesan &amp; Kirim ke Grup WhatsApp
          </h2>

          <div className="overflow-hidden rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#128C7E] text-xs font-extrabold">
                LP
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">Grup Operasional Layanan Pensiunan</p>
                <p className="text-[11px] text-emerald-100">Pratinjau Format Otomatis WhatsApp</p>
              </div>
            </div>
            <div className="bg-[#EFEAE2] p-3.5 sm:p-4">
              <pre
                className="whitespace-pre-wrap break-words rounded-xl rounded-tr-sm bg-[#D9FDD3] p-3.5 font-sans text-[13px] leading-relaxed text-[#111B21] shadow-sm"
                data-testid="admin-report-wa-preview"
              >
                {liveFormattedText || "Memuat pratinjau laporan..."}
              </pre>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <Button
              type="button"
              onClick={handleSendWhatsAppShare}
              disabled={loading || !report || Boolean(saving)}
              data-testid="send-wa-share-btn"
              className="w-full min-h-[44px] h-auto py-2.5 px-4 whitespace-normal text-center leading-snug bg-[#046C4E] hover:bg-[#03543F] text-white font-semibold"
            >
              {saving === "wa_share" ? (
                <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4 shrink-0" />
              )}
              Kirim ke WhatsApp &amp; Catat Lapor
            </Button>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                onClick={handleCopyAndOpenGroup}
                disabled={loading || !report || Boolean(saving)}
                data-testid="open-wa-group-btn"
                className="min-h-[40px] h-auto py-2 px-3 whitespace-normal text-center leading-snug bg-[#351080] hover:bg-[#2a0c66] text-white text-xs font-semibold"
              >
                {saving === "wa_group" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                )}
                Salin &amp; Buka Grup WA
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleCopyOnly}
                disabled={loading || !liveFormattedText}
                data-testid="copy-wa-text-btn"
                className="min-h-[40px] h-auto py-2 px-3 whitespace-normal text-center leading-snug border-slate-300 text-slate-700 text-xs font-semibold"
              >
                <Copy className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                Salin Teks Saja
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleSaveOnly}
              disabled={loading || !report || Boolean(saving)}
              data-testid="save-report-only-btn"
              className="w-full border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 font-semibold"
            >
              {saving === "save" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Simpan Laporan ke Riwayat Portal
            </Button>
          </div>
        </section>
      </div>

      {/* History Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm" data-testid="admin-report-history">
        <div className="mb-4">
          <h2 className="font-display text-base font-bold text-[#17223B]">
            Riwayat Laporan Tersimpan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isSuperAdmin
              ? "Arsip laporan harian terbaru dari seluruh Admin."
              : "Arsip laporan harian yang pernah Anda simpan atau kirim."}
          </p>
        </div>

        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            Belum ada laporan harian yang tersimpan. Klik tombol <strong>Kirim ke WhatsApp</strong> atau <strong>Simpan Laporan</strong> untuk mulai mencatat.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-700 font-semibold">
                  <th className="py-2.5 pr-3 font-bold">Tanggal</th>
                  <th className="py-2.5 pr-3 font-bold">Admin</th>
                  <th className="py-2.5 pr-3 font-bold">Area</th>
                  <th className="py-2.5 pr-3 font-bold">Sim (Adm/Mdr)</th>
                  <th className="py-2.5 pr-3 font-bold">Pengajuan / Appr / Akad</th>
                  <th className="py-2.5 pr-3 font-bold">Disimpan</th>
                  <th className="py-2.5 text-right font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-semibold text-[#17223B] whitespace-nowrap">
                      {item.report_date} {item.period_mode === "mtd" ? "(MTD)" : ""}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-700">{item.admin_name}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{item.area_label}</td>
                    <td className="py-2.5 pr-3 lp-num font-bold text-[#351080]">
                      {item.metrics?.simulasi_by_admin ?? 0} / {item.metrics?.simulasi_mandiri ?? 0}
                    </td>
                    <td className="py-2.5 pr-3 lp-num font-semibold text-slate-700">
                      {item.metrics?.total_pengajuan ?? 0} / {item.metrics?.total_approved ?? 0} / {item.metrics?.total_akad_booking ?? 0}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">{fmtDateTime(item.updated_at)}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafe(item.formatted_text);
                          if (ok) toast.success(`Format WA ${item.admin_name} (${item.report_date}) disalin.`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#351080] hover:bg-[#351080]/5"
                      >
                        <Copy className="h-3 w-3" />
                        Salin WA
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
