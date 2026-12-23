import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  RotateCcw,
  Loader2,
  ShieldCheck,
  Users,
  MapPin,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { KANWIL_BRANCHES } from "../../lib/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Checkbox } from "../ui/checkbox";
import { CtaButton } from "../common";

const TIER_BADGE = {
  top_performer: "bg-emerald-100 text-emerald-800 border-emerald-200",
  productive: "bg-blue-100 text-blue-800 border-blue-200",
  no_data: "bg-purple-100 text-purple-800 border-purple-200",
  unproductive: "bg-amber-100 text-amber-800 border-amber-200"
};

export default function AutoDistributeModal({ open, onOpenChange, onExecuted }) {
  const [modeTab, setModeTab] = useState("distribute"); // "distribute" | "recall"
  const [branch, setBranch] = useState("");
  const [city, setCity] = useState("");
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Distribute Controls
  const [recallFirst, setRecallFirst] = useState(true);
  const [recallScope, setRecallScope] = useState("unproductive_only");
  const [includeFollowup, setIncludeFollowup] = useState(false);
  const [includeTertarik, setIncludeTertarik] = useState(false);
  const [minIdleDays, setMinIdleDays] = useState(0);
  const [targetMode, setTargetMode] = useState("smart_auto"); // "smart_auto" | "selected_targets"
  const [selectedTargets, setSelectedTargets] = useState([]);
  const [maxPerMarketer, setMaxPerMarketer] = useState(15);

  // Recall-only Controls
  const [onlyRecallScope, setOnlyRecallScope] = useState("unproductive_only");

  // Live Auto-Preview & Execution state
  const [previewData, setPreviewData] = useState(null);
  const [busyPreview, setBusyPreview] = useState(false);
  const [busyApply, setBusyApply] = useState(false);
  const previewSeqRef = useRef(0);

  const loadOverview = useCallback(async (targetBranch = branch) => {
    setLoadingOverview(true);
    try {
      const { data } = await api.get("/leads/distribution-overview", {
        params: targetBranch ? { branch: targetBranch } : {}
      });
      setOverview(data);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setLoadingOverview(false);
    }
  }, [branch]);

  useEffect(() => {
    if (!open) return;
    loadOverview(branch);
  }, [open, branch, loadOverview]);

  const fetchPreview = useCallback(
    async ({ silentError = false } = {}) => {
      if (modeTab === "distribute" && targetMode === "selected_targets" && selectedTargets.length === 0) {
        previewSeqRef.current += 1;
        setBusyPreview(false);
        setPreviewData({ kind: "needs_targets" });
        return;
      }

      const seq = ++previewSeqRef.current;
      setBusyPreview(true);
      try {
        if (modeTab === "recall") {
          const { data } = await api.post("/leads/recall", {
            dry_run: true,
            branch,
            city,
            source_scope: onlyRecallScope,
            include_stalled_followup: includeFollowup,
            include_stalled_tertarik: includeTertarik,
            min_idle_days: Number(minIdleDays)
          });
          if (seq !== previewSeqRef.current) return;
          setPreviewData({ kind: "recall", ...data });
        } else {
          const { data } = await api.post("/leads/auto-distribute", {
            dry_run: true,
            branch,
            city,
            recall_first: recallFirst,
            recall_scope: recallScope,
            include_stalled_followup: includeFollowup,
            include_stalled_tertarik: includeTertarik,
            min_idle_days: Number(minIdleDays),
            target_mode: targetMode,
            target_ids: selectedTargets,
            max_per_marketer: Number(maxPerMarketer)
          });
          if (seq !== previewSeqRef.current) return;
          setPreviewData({ kind: "distribute", ...data });
        }
      } catch (err) {
        if (seq !== previewSeqRef.current) return;
        setPreviewData(null);
        if (!silentError) toast.error(errMsg(err));
      } finally {
        if (seq === previewSeqRef.current) {
          setBusyPreview(false);
        }
      }
    },
    [
      modeTab,
      branch,
      city,
      recallFirst,
      recallScope,
      includeFollowup,
      includeTertarik,
      minIdleDays,
      targetMode,
      selectedTargets,
      maxPerMarketer,
      onlyRecallScope
    ]
  );

  // Auto-Preview otomatis (Live Dry-Run) dengan debounce 200ms & pembatalan stale request
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => {
      fetchPreview({ silentError: true });
    }, 200);
    return () => {
      clearTimeout(timer);
    };
  }, [open, fetchPreview]);

  const toggleTarget = (id) => {
    setSelectedTargets((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runExecute = async () => {
    if (modeTab === "distribute" && targetMode === "selected_targets" && selectedTargets.length === 0) {
      toast.error("Pilih minimal 1 Tim SM atau Marketing pada daftar di atas terlebih dahulu.");
      return;
    }

    setBusyApply(true);
    try {
      if (modeTab === "recall") {
        const { data } = await api.post("/leads/recall", {
          dry_run: false,
          branch,
          city,
          source_scope: onlyRecallScope,
          include_stalled_followup: includeFollowup,
          include_stalled_tertarik: includeTertarik,
          min_idle_days: Number(minIdleDays)
        });
        toast.success(
          `${data.recalled_count} data berhasil ditarik & dikumpulkan ke Pool Terpusat (${data.protected_skipped_count} data aktif tetap terlindungi).`
        );
        await loadOverview(branch);
        await fetchPreview({ silentError: true });
        if (onExecuted) onExecuted();
      } else {
        const { data } = await api.post("/leads/auto-distribute", {
          dry_run: false,
          branch,
          city,
          recall_first: recallFirst,
          recall_scope: recallScope,
          include_stalled_followup: includeFollowup,
          include_stalled_tertarik: includeTertarik,
          min_idle_days: Number(minIdleDays),
          target_mode: targetMode,
          target_ids: selectedTargets,
          max_per_marketer: Number(maxPerMarketer)
        });
        toast.success(
          `Distribusi Otomatis selesai: ${data.distributed_count} data tersebar ke ${data.recipients?.length || 0} penerima (${data.city_matched_count} cocok domisili kota).`
        );
        if (onExecuted) onExecuted();
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusyApply(false);
    }
  };

  const availableCities = overview?.pool_cities || [];
  const marketers = overview?.marketers || [];
  const salesManagers = overview?.sales_managers || [];

  const needsManualTargets =
    modeTab === "distribute" && targetMode === "selected_targets" && selectedTargets.length === 0;
  const recallCount = previewData?.kind === "recall" ? Number(previewData.recalled_count || 0) : 0;
  const distCount = previewData?.kind === "distribute" ? Number(previewData.distributed_count || 0) : 0;
  const distRecalled = previewData?.kind === "distribute" ? Number(previewData.recall_summary?.recalled_count || 0) : 0;
  const effectiveDistActionCount = distCount > 0 ? distCount : distRecalled;

  const isZeroResult =
    !busyPreview &&
    !needsManualTargets &&
    ((previewData?.kind === "recall" && recallCount === 0) ||
      (previewData?.kind === "distribute" && distCount === 0 && distRecalled === 0));

  const executeDisabled =
    busyApply ||
    busyPreview ||
    (!needsManualTargets && (!previewData || isZeroResult));

  const executeLabel =
    modeTab === "recall"
      ? recallCount > 0
        ? `Tarik ${recallCount} Data ke Pool Sekarang`
        : "Tarik Data ke Pool"
      : effectiveDistActionCount > 0
      ? `Sebarkan ${effectiveDistActionCount} Data Sekarang`
      : "Sebarkan Data Sekarang";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-3xl flex-col gap-0 overflow-hidden bg-white p-0 sm:w-full"
        data-testid="auto-distribute-modal"
      >
        {/* 1. HEADER TETAP (STICKY) */}
        <div className="shrink-0 border-b border-slate-100 px-4 pt-4 pb-3 sm:px-6">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#351080] text-white shadow-sm">
                <ArrowLeftRight className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="font-display text-base font-bold text-slate-900 sm:text-lg">
                  Tarik Data &amp; Distribusi Otomatis
                </DialogTitle>
                <DialogDescription className="text-[11px] text-slate-500 sm:text-xs">
                  Kumpulkan data mengendap ke Pool atau sebarkan otomatis ke tim produktif sesuai Cabang &amp; Kota.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Segmented Switcher Netral (Bukan Mirip Tombol CTA) */}
          <div
            className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
            role="tablist"
            aria-label="Mode pengelolaan distribusi leads"
          >
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === "distribute"}
              onClick={() => setModeTab("distribute")}
              data-testid="autodist-tab-distribute"
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-bold transition sm:text-xs ${
                modeTab === "distribute"
                  ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[#351080]" />
              <span className="truncate">Distribusi Otomatis</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={modeTab === "recall"}
              onClick={() => setModeTab("recall")}
              data-testid="autodist-tab-recall"
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-bold transition sm:text-xs ${
                modeTab === "recall"
                  ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              <span className="truncate">Tarik Data ke Pool</span>
            </button>
          </div>
        </div>

        {/* 2. BODY SCROLLABLE */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 space-y-3.5 sm:px-6">
          {/* Kartu Ringkasan 3 Angka */}
          <div className="grid grid-cols-3 gap-2">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 sm:p-3">
              <p className="text-[10px] font-semibold leading-tight text-slate-500 sm:text-[11px]">
                Stok Pool Siap
              </p>
              <p className="mt-0.5 text-lg font-bold text-[#351080] lp-num sm:text-xl" data-testid="overview-pool-count">
                {loadingOverview ? "..." : (overview?.total_pool ?? 0)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-amber-200 bg-amber-50/60 p-2.5 sm:p-3">
              <p className="text-[10px] font-semibold leading-tight text-amber-800 sm:text-[11px]">
                Endapan Pasif
              </p>
              <p className="mt-0.5 text-lg font-bold text-amber-700 lp-num sm:text-xl" data-testid="overview-unproductive-count">
                {loadingOverview ? "..." : (overview?.recallable_unproductive_count ?? 0)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 sm:p-3">
              <p className="flex items-center gap-1 text-[10px] font-semibold leading-tight text-emerald-800 sm:text-[11px]">
                <ShieldCheck className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                <span className="truncate">Terkunci Aman</span>
              </p>
              <p className="mt-0.5 text-lg font-bold text-emerald-700 lp-num sm:text-xl" data-testid="overview-protected-count">
                {loadingOverview ? "..." : (overview?.protected_leads_count ?? 0)}
              </p>
            </div>
          </div>

          {/* Filter Cakupan Cabang & Kota */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <Label className="text-xs font-semibold text-slate-700">Cakupan Kantor Cabang</Label>
              <select
                value={branch}
                onChange={(e) => { setBranch(e.target.value); setCity(""); }}
                className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                data-testid="autodist-branch-select"
              >
                <option value="">Seluruh Cabang Nasional</option>
                {KANWIL_BRANCHES.map((k) => (
                  <optgroup key={k.code} label={`${k.code} — ${k.name}`}>
                    {k.branches.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <Label className="text-xs font-semibold text-slate-700">Filter Kota / Daerah (Opsional)</Label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                data-testid="autodist-city-select"
              >
                <option value="">Semua Kota di Cakupan Ini</option>
                {availableCities.map((c) => (
                  <option key={`${c.branch}-${c.value}`} value={c.value}>
                    {c.city} ({c.branch} • {c.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {modeTab === "distribute" ? (
            <div className="space-y-3.5">
              {/* Opsi Tarik Otomatis Sebelum Sebar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <Checkbox
                    checked={recallFirst}
                    onCheckedChange={(v) => setRecallFirst(Boolean(v))}
                    data-testid="autodist-recall-first-checkbox"
                    className="mt-0.5 shrink-0"
                  />
                  <div className="min-w-0 text-xs">
                    <span className="font-bold text-slate-900">
                      Tarik otomatis data mengendap sebelum disebar ke tim produktif
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Data berstatus Dalam Proses, Berhasil, atau yang memiliki Pengajuan Berkas &amp; Klaim terkunci aman 100%.
                    </p>
                  </div>
                </label>

                {recallFirst && (
                  <div className="grid gap-3 pt-1 sm:grid-cols-3">
                    <div className="min-w-0">
                      <Label className="text-[11px] font-semibold text-slate-600">Sumber Data Ditarik</Label>
                      <select
                        value={recallScope}
                        onChange={(e) => setRecallScope(e.target.value)}
                        className="mt-1 h-8 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                        data-testid="autodist-recall-scope"
                      >
                        <option value="unproductive_only">Dari Akun Kurang Produktif</option>
                        <option value="all_assigned">Kumpulkan Semua Data Baru</option>
                      </select>
                    </div>
                    <div className="min-w-0">
                      <Label className="text-[11px] font-semibold text-slate-600">Minimal Mengendap</Label>
                      <select
                        value={minIdleDays}
                        onChange={(e) => setMinIdleDays(Number(e.target.value))}
                        className="mt-1 h-8 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                        data-testid="autodist-idle-days"
                      >
                        <option value={0}>Semua Data Baru (0+ Hari)</option>
                        <option value={3}>Mengendap &ge; 3 Hari</option>
                        <option value={7}>Mengendap &ge; 7 Hari</option>
                        <option value={14}>Mengendap &ge; 14 Hari</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-end gap-1.5 pb-0.5">
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <Checkbox
                          checked={includeFollowup}
                          onCheckedChange={(v) => setIncludeFollowup(Boolean(v))}
                          data-testid="autodist-include-followup"
                        />
                        <span className="truncate">Sertakan Follow-up macet</span>
                      </label>
                      <label className="flex items-center gap-2 text-[11px] text-sky-900 cursor-pointer">
                        <Checkbox
                          checked={includeTertarik}
                          onCheckedChange={(v) => setIncludeTertarik(Boolean(v))}
                          data-testid="autodist-include-tertarik"
                        />
                        <span className="truncate" title="Hanya menarik Leads Tertarik tanpa tindak lanjut minimal 14 hari">
                          Leads Tertarik (&ge;14 hr)
                        </span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Opsi Mode Sasaran & Kuota */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="min-w-0 sm:col-span-2">
                  <Label className="text-xs font-semibold text-slate-700">Strategi Tujuan Distribusi</Label>
                  <select
                    value={targetMode}
                    onChange={(e) => setTargetMode(e.target.value)}
                    className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                    data-testid="autodist-target-mode"
                  >
                    <option value="smart_auto">⚡ Otomatis Cerdas (Cabang &amp; Kota Domisili)</option>
                    <option value="selected_targets">🎯 Pilih Manual Tim SM / Marketing</option>
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {targetMode === "smart_auto"
                      ? "Otomatis mencocokkan Cabang & Kota Domisili ke Marketing belum dapat data & tim produktif (melewati akun pasif)."
                      : "Centang langsung satu atau beberapa Tim SM / Marketing tujuan pada peta tim di bawah."}
                  </p>
                </div>
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-slate-700">Maks. Data / Marketing</Label>
                  <select
                    value={maxPerMarketer}
                    onChange={(e) => setMaxPerMarketer(Number(e.target.value))}
                    className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                    data-testid="autodist-max-per-marketer"
                  >
                    <option value={5}>Maks. 5 Data / Orang</option>
                    <option value={10}>Maks. 10 Data / Orang</option>
                    <option value={15}>Maks. 15 Data / Orang</option>
                    <option value={25}>Maks. 25 Data / Orang</option>
                    <option value={50}>Maks. 50 Data / Orang</option>
                  </select>
                </div>
              </div>

              {/* Tabel Indikator Produktivitas Tim */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 border-b border-slate-200">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 shrink-0 text-[#351080]" />
                    <span className="truncate">
                      Peta Produktivitas Tim ({marketers.length} Mkt, {salesManagers.length} SM)
                    </span>
                  </span>
                  {targetMode === "selected_targets" && (
                    <span className="shrink-0 text-[11px] text-[#351080]">{selectedTargets.length} dipilih</span>
                  )}
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {salesManagers.map((sm) => {
                    const smKey = `sm:${sm.id}`;
                    const checked = selectedTargets.includes(smKey);
                    return (
                      <div key={smKey} className="flex items-center justify-between gap-2 px-3 py-2 bg-purple-50/30">
                        <label className="flex min-w-0 flex-1 items-center gap-2 cursor-pointer">
                          {targetMode === "selected_targets" && (
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleTarget(smKey)}
                              data-testid={`select-target-${smKey}`}
                              className="shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#351080]">👔 Tim SM: {sm.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {sm.branch} • {sm.productive_team_count}/{sm.team_count} aktif • Cair: {sm.team_booking_count}
                            </p>
                          </div>
                        </label>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_BADGE[sm.tier] || ""}`}>
                          {sm.tier_label}
                        </span>
                      </div>
                    );
                  })}
                  {marketers.map((m) => {
                    const checked = selectedTargets.includes(m.id);
                    return (
                      <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50">
                        <label className="flex min-w-0 flex-1 items-center gap-2 cursor-pointer">
                          {targetMode === "selected_targets" && (
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => toggleTarget(m.id)}
                              data-testid={`select-target-${m.id}`}
                              className="shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{m.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {m.branch}
                              {m.domicile_city ? ` (${m.domicile_city})` : ""}
                              {` • Pegang: ${m.active_leads} (${m.untouched_baru} baru) • Sim: ${m.simulations_count} • Cair: ${m.booking_count}`}
                            </p>
                          </div>
                        </label>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_BADGE[m.tier] || ""}`}>
                          {m.tier_label}
                        </span>
                      </div>
                    );
                  })}
                  {!marketers.length && !salesManagers.length && (
                    <p className="py-5 text-center text-slate-400">Tidak ada tim aktif pada filter cabang ini.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Tab 2: Tarik Data Saja ke Pool Terpusat */
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-3">
              <p className="text-xs font-semibold text-amber-950 leading-relaxed">
                Kumpulkan kembali database yang mengendap menjadi 1 di Pool Terpusat agar Admin Operasional &amp; Super Admin dapat mengarahkannya dengan bersih ke tim yang produktif.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-slate-700">Target Akun yang Ditarik</Label>
                  <select
                    value={onlyRecallScope}
                    onChange={(e) => setOnlyRecallScope(e.target.value)}
                    className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                    data-testid="recall-only-scope"
                  >
                    <option value="unproductive_only">Dari Akun Kurang Produktif</option>
                    <option value="all_assigned">Semua Data Mengendap (Ngumpul 1)</option>
                  </select>
                </div>
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-slate-700">Minimal Mengendap</Label>
                  <select
                    value={minIdleDays}
                    onChange={(e) => setMinIdleDays(Number(e.target.value))}
                    className="mt-1 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                    data-testid="recall-only-idle-days"
                  >
                    <option value={0}>Semua Data Baru (0+ Hari)</option>
                    <option value={3}>Mengendap &ge; 3 Hari</option>
                    <option value={7}>Mengendap &ge; 7 Hari</option>
                    <option value={14}>Mengendap &ge; 14 Hari</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end gap-1.5 pb-0.5">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <Checkbox
                      checked={includeFollowup}
                      onCheckedChange={(v) => setIncludeFollowup(Boolean(v))}
                      data-testid="recall-only-include-followup"
                    />
                    <span className="truncate">Sertakan Follow-up macet</span>
                  </label>
                  <label className="flex items-center gap-2 text-[11px] font-medium text-sky-900 cursor-pointer">
                    <Checkbox
                      checked={includeTertarik}
                      onCheckedChange={(v) => setIncludeTertarik(Boolean(v))}
                      data-testid="recall-only-include-tertarik"
                    />
                    <span className="truncate" title="Hanya menarik Leads Tertarik tanpa tindak lanjut minimal 14 hari">
                      Leads Tertarik (&ge;14 hr)
                    </span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Rincian Penerima / Sumber Hasil Auto-Preview (jika ada data) */}
          {previewData && previewData.kind === "distribute" && previewData.recipients?.length > 0 && (
            <div className="rounded-xl border border-[#078D67]/25 bg-[#078D67]/5 p-3 space-y-2 text-xs" data-testid="autodist-preview-box">
              <p className="flex items-center gap-1.5 font-bold text-[#078D67]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Rincian Rencana Penerima ({previewData.recipients.length} Akun)
              </p>
              <div className="max-h-32 overflow-y-auto rounded-lg border bg-white divide-y divide-slate-100">
                {previewData.recipients.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px]">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900">{r.name}</span>
                      <span className="ml-1 text-slate-500">
                        ({r.branch}{r.domicile_city ? ` • ${r.domicile_city}` : ""})
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {r.city_matched_count > 0 && (
                        <span className="hidden sm:inline-flex items-center gap-0.5 text-[#078D67] font-semibold">
                          <MapPin className="h-3 w-3" /> {r.city_matched_count}
                        </span>
                      )}
                      <span className="rounded bg-[#351080]/10 px-2 py-0.5 font-bold text-[#351080]">
                        +{r.allocated_count}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {previewData && previewData.kind === "recall" && previewData.from_users?.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2 text-xs" data-testid="autodist-preview-box">
              <p className="flex items-center gap-1.5 font-bold text-amber-900">
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                Sumber Penarikan ({previewData.from_users.length} Akun)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {previewData.from_users.slice(0, 8).map((u) => (
                  <span key={u.id} className="rounded-md bg-white border border-amber-200 px-2 py-0.5 text-[11px] text-slate-700">
                    {u.name}: <b>{u.count}</b>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3. FOOTER STICKY (BAR STATUS LIVE + TOMBOL EKSEKUSI 1-KLIK) */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-2.5 sm:px-6">
          {/* Bar Status Simulasi Otomatis */}
          <div
            data-testid="autodist-live-status"
            className={`rounded-lg border px-3 py-2 text-[11px] leading-snug sm:text-xs ${
              busyPreview
                ? "border-slate-200 bg-white text-slate-600"
                : needsManualTargets || isZeroResult
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50/90 text-emerald-900"
            }`}
          >
            {busyPreview ? (
              <span className="flex items-center gap-1.5 font-medium">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#351080]" />
                Menghitung simulasi data...
              </span>
            ) : needsManualTargets ? (
              <span className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                Pilih minimal 1 SM/Marketing pada daftar di atas untuk menyebarkan data.
              </span>
            ) : isZeroResult ? (
              <span className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                0 data memenuhi filter saat ini — coba ubah Minimal Mengendap ke 0+ Hari atau ganti cabang.
              </span>
            ) : previewData?.kind === "recall" ? (
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  Siap menarik <b>{recallCount} data</b> ke Pool Terpusat (
                  <b>{previewData.protected_skipped_count || 0}</b> pengajuan aktif terkunci aman).
                </span>
              </span>
            ) : previewData?.kind === "distribute" ? (
              <span className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>
                  {distRecalled > 0 ? `Tarik ${distRecalled} endapan & ` : ""}
                  Siap menyebarkan <b>{distCount} data</b> ke{" "}
                  <b>{previewData.recipients?.length || 0} penerima</b> (
                  <b>{previewData.city_matched_count || 0}</b> cocok kota domisili).
                </span>
              </span>
            ) : (
              <span>Siap menjalankan simulasi distribusi.</span>
            )}
          </div>

          {/* Baris Tombol Aksi */}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-9 flex-1 text-xs sm:flex-none"
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busyPreview || busyApply}
                onClick={() => fetchPreview({ silentError: false })}
                className="h-9 flex-1 border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold sm:flex-none"
                data-testid="autodist-preview-btn"
              >
                {busyPreview ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Hitung Ulang
              </Button>
            </div>

            <CtaButton
              type="button"
              disabled={executeDisabled}
              onClick={runExecute}
              className="h-10 w-full text-xs sm:w-auto sm:text-sm"
              data-testid="autodist-execute-btn"
            >
              {busyApply ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : modeTab === "recall" ? (
                <RotateCcw className="mr-1.5 h-4 w-4" />
              ) : (
                <ArrowLeftRight className="mr-1.5 h-4 w-4" />
              )}
              {executeLabel}
            </CtaButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
