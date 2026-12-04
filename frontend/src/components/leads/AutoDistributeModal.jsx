import { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  RotateCcw,
  Loader2,
  ShieldCheck,
  Users,
  MapPin,
  CheckCircle2,
  Eye
} from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { KANWIL_BRANCHES } from "../../lib/format";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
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
  const [minIdleDays, setMinIdleDays] = useState(0);
  const [targetMode, setTargetMode] = useState("smart_auto"); // "smart_auto" | "selected_targets"
  const [selectedTargets, setSelectedTargets] = useState([]);
  const [maxPerMarketer, setMaxPerMarketer] = useState(15);

  // Recall-only Controls
  const [onlyRecallScope, setOnlyRecallScope] = useState("unproductive_only");

  // Preview & Execution state
  const [previewData, setPreviewData] = useState(null);
  const [busyPreview, setBusyPreview] = useState(false);
  const [busyApply, setBusyApply] = useState(false);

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
    setPreviewData(null);
    loadOverview(branch);
  }, [open, branch, loadOverview]);

  // Reset preview setiap kali opsi berubah
  useEffect(() => {
    setPreviewData(null);
  }, [modeTab, branch, city, recallFirst, recallScope, includeFollowup, minIdleDays, targetMode, selectedTargets, maxPerMarketer, onlyRecallScope]);

  const toggleTarget = (id) => {
    setSelectedTargets((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runPreview = async () => {
    setBusyPreview(true);
    try {
      if (modeTab === "recall") {
        const { data } = await api.post("/leads/recall", {
          dry_run: true,
          branch,
          city,
          source_scope: onlyRecallScope,
          include_stalled_followup: includeFollowup,
          min_idle_days: Number(minIdleDays)
        });
        setPreviewData({ kind: "recall", ...data });
      } else {
        const { data } = await api.post("/leads/auto-distribute", {
          dry_run: true,
          branch,
          city,
          recall_first: recallFirst,
          recall_scope: recallScope,
          include_stalled_followup: includeFollowup,
          min_idle_days: Number(minIdleDays),
          target_mode: targetMode,
          target_ids: selectedTargets,
          max_per_marketer: Number(maxPerMarketer)
        });
        setPreviewData({ kind: "distribute", ...data });
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusyPreview(false);
    }
  };

  const runExecute = async () => {
    setBusyApply(true);
    try {
      if (modeTab === "recall") {
        const { data } = await api.post("/leads/recall", {
          dry_run: false,
          branch,
          city,
          source_scope: onlyRecallScope,
          include_stalled_followup: includeFollowup,
          min_idle_days: Number(minIdleDays)
        });
        toast.success(
          `${data.recalled_count} data berhasil ditarik & dikumpulkan ke Pool Terpusat (${data.protected_skipped_count} data aktif tetap terlindungi).`
        );
        setPreviewData(null);
        await loadOverview(branch);
        if (onExecuted) onExecuted();
      } else {
        const { data } = await api.post("/leads/auto-distribute", {
          dry_run: false,
          branch,
          city,
          recall_first: recallFirst,
          recall_scope: recallScope,
          include_stalled_followup: includeFollowup,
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto bg-white p-6" data-testid="auto-distribute-modal">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#351080] text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="font-display text-lg font-bold text-slate-900">
                Pusat Tarik Data &amp; Distribusi Otomatis Leads
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Tarik database mengendap menjadi satu di Pool lalu sebarkan otomatis ke SM/Marketing produktif &amp; yang belum dapat data sesuai Cabang &amp; Kota Domisili.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Ringkasan Angka Real-Time */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Stok Pool Siap Sebar</p>
            <p className="mt-0.5 text-xl font-bold text-[#351080] lp-num" data-testid="overview-pool-count">
              {loadingOverview ? "..." : (overview?.total_pool ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <p className="text-[11px] font-semibold text-amber-800">Endapan Kurang Produktif</p>
            <p className="mt-0.5 text-xl font-bold text-amber-700 lp-num" data-testid="overview-unproductive-count">
              {loadingOverview ? "..." : (overview?.recallable_unproductive_count ?? 0)}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" /> Pengajuan Terlindungi
            </p>
            <p className="mt-0.5 text-xl font-bold text-emerald-700 lp-num" data-testid="overview-protected-count">
              {loadingOverview ? "..." : (overview?.protected_leads_count ?? 0)}
            </p>
          </div>
        </div>

        {/* Tab Mode Aksi */}
        <div className="flex gap-2 border-b border-slate-200 pb-2.5">
          <button
            type="button"
            onClick={() => setModeTab("distribute")}
            data-testid="autodist-tab-distribute"
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              modeTab === "distribute"
                ? "bg-[#351080] text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            1. Distribusi Otomatis ke Tim Produktif
          </button>
          <button
            type="button"
            onClick={() => setModeTab("recall")}
            data-testid="autodist-tab-recall"
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              modeTab === "recall"
                ? "bg-[#F28A19] text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            2. Tarik Data ke Pool (Ngumpul Jadi 1)
          </button>
        </div>

        {/* Filter Cakupan Cabang & Kota */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs font-semibold text-slate-700">Cakupan Kantor Cabang</Label>
            <select
              value={branch}
              onChange={(e) => { setBranch(e.target.value); setCity(""); }}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
              data-testid="autodist-branch-select"
            >
              <option value="">⚡ Seluruh Cabang Nasional</option>
              {KANWIL_BRANCHES.map((k) => (
                <optgroup key={k.code} label={`${k.code} — ${k.name}`}>
                  {k.branches.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-slate-700">Filter Kota / Daerah (Opsional)</Label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
              data-testid="autodist-city-select"
            >
              <option value="">Semua Kota di Cakupan Ini</option>
              {availableCities.map((c) => (
                <option key={`${c.branch}-${c.value}`} value={c.value}>
                  {c.city} ({c.branch} • {c.count} Pool)
                </option>
              ))}
            </select>
          </div>
        </div>

        {modeTab === "distribute" ? (
          <div className="space-y-4">
            {/* Opsi Tarik Otomatis Sebelum Sebar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <Checkbox
                  checked={recallFirst}
                  onCheckedChange={(v) => setRecallFirst(Boolean(v))}
                  data-testid="autodist-recall-first-checkbox"
                />
                <div className="text-xs">
                  <span className="font-bold text-slate-900">
                    Tarik otomatis data mengendap sebelum disebar ke tim produktif
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Data berstatus Dalam Proses, Berhasil, atau yang sudah memiliki Pengajuan Berkas &amp; Klaim dijamin terkunci aman dan tidak akan ikut ditarik.
                  </p>
                </div>
              </label>

              {recallFirst && (
                <div className="grid gap-3 pt-1 sm:grid-cols-3">
                  <div>
                    <Label className="text-[11px] font-semibold text-slate-600">Sumber Data Ditarik</Label>
                    <select
                      value={recallScope}
                      onChange={(e) => setRecallScope(e.target.value)}
                      className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      data-testid="autodist-recall-scope"
                    >
                      <option value="unproductive_only">Dari Akun Kurang Produktif</option>
                      <option value="all_assigned">Kumpulkan Semua Data Baru</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-[11px] font-semibold text-slate-600">Minimal Mengendap</Label>
                    <select
                      value={minIdleDays}
                      onChange={(e) => setMinIdleDays(Number(e.target.value))}
                      className="mt-1 h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      data-testid="autodist-idle-days"
                    >
                      <option value={0}>Semua Data Belum Disentuh (0+ Hari)</option>
                      <option value={3}>Mengendap &ge; 3 Hari</option>
                      <option value={7}>Mengendap &ge; 7 Hari</option>
                      <option value={14}>Mengendap &ge; 14 Hari</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <Checkbox
                        checked={includeFollowup}
                        onCheckedChange={(v) => setIncludeFollowup(Boolean(v))}
                        data-testid="autodist-include-followup"
                      />
                      <span>Sertakan Follow-up macet</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Opsi Mode Sasaran & Kuota */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">Strategi Tujuan Distribusi</Label>
                <select
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                  data-testid="autodist-target-mode"
                >
                  <option value="smart_auto">
                    ⚡ Otomatis Cerdas (Cocokkan Cabang + Kota Domisili → Belum Dapat Data &amp; Produktif)
                  </option>
                  <option value="selected_targets">
                    🎯 Arahkan Khusus ke Tim SM / Marketing Produktif Pilihan
                  </option>
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">Maks. Data / Marketing</Label>
                <select
                  value={maxPerMarketer}
                  onChange={(e) => setMaxPerMarketer(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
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

            {/* Tabel Indikator Produktivitas Tim (Bisa Dicentang bila mode selected_targets) */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center justify-between bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 border-b border-slate-200">
                <span className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#351080]" />
                  Peta Produktivitas &amp; Domisili Tim ({marketers.length} Marketing, {salesManagers.length} SM)
                </span>
                {targetMode === "selected_targets" && (
                  <span className="text-[11px] text-[#351080]">{selectedTargets.length} dipilih</span>
                )}
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                {salesManagers.map((sm) => {
                  const smKey = `sm:${sm.id}`;
                  const checked = selectedTargets.includes(smKey);
                  return (
                    <div key={smKey} className="flex items-center justify-between px-3.5 py-2 bg-purple-50/30">
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                        {targetMode === "selected_targets" && (
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleTarget(smKey)}
                            data-testid={`select-target-${smKey}`}
                          />
                        )}
                        <div className="truncate">
                          <span className="font-bold text-[#351080]">👔 Tim SM: {sm.name}</span>
                          <span className="ml-2 text-[11px] text-slate-500">
                            {sm.branch} • {sm.productive_team_count}/{sm.team_count} tim aktif • Booking: {sm.team_booking_count}
                          </span>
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
                    <div key={m.id} className="flex items-center justify-between px-3.5 py-2 hover:bg-slate-50">
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                        {targetMode === "selected_targets" && (
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleTarget(m.id)}
                            data-testid={`select-target-${m.id}`}
                          />
                        )}
                        <div className="truncate">
                          <span className="font-semibold text-slate-900">{m.name}</span>
                          <span className="ml-2 text-[11px] text-slate-500">
                            {m.branch}
                            {m.domicile_city ? ` (${m.domicile_city})` : ""}
                            {m.manager_name ? ` • SM: ${m.manager_name}` : ""}
                            {` • Pegang: ${m.active_leads} (${m.untouched_baru} baru) • Sim: ${m.simulations_count} • Cair: ${m.booking_count}`}
                          </span>
                        </div>
                      </label>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${TIER_BADGE[m.tier] || ""}`}>
                        {m.tier_label}
                      </span>
                    </div>
                  );
                })}
                {!marketers.length && !salesManagers.length && (
                  <p className="py-6 text-center text-slate-400">Tidak ada tim aktif pada filter cabang ini.</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Tab 2: Tarik Data Saja ke Pool Terpusat */
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
            <p className="text-xs font-semibold text-amber-950">
              Kumpulkan kembali database yang mengendap menjadi 1 di Pool Terpusat agar Admin Operasional &amp; Super Admin dapat mengarahkannya dengan bersih ke tim yang produktif.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">Target Akun yang Ditarik</Label>
                <select
                  value={onlyRecallScope}
                  onChange={(e) => setOnlyRecallScope(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                  data-testid="recall-only-scope"
                >
                  <option value="all_assigned">Semua Data Mengendap (Ngumpul Jadi 1)</option>
                  <option value="unproductive_only">Hanya dari Akun Kurang Produktif</option>
                </select>
              </div>
              <div>
                <Label className="text-xs font-semibold text-slate-700">Minimal Mengendap</Label>
                <select
                  value={minIdleDays}
                  onChange={(e) => setMinIdleDays(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                  data-testid="recall-only-idle-days"
                >
                  <option value={0}>Semua Data Baru (0+ Hari)</option>
                  <option value={3}>Mengendap &ge; 3 Hari</option>
                  <option value={7}>Mengendap &ge; 7 Hari</option>
                  <option value={14}>Mengendap &ge; 14 Hari</option>
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                  <Checkbox
                    checked={includeFollowup}
                    onCheckedChange={(v) => setIncludeFollowup(Boolean(v))}
                    data-testid="recall-only-include-followup"
                  />
                  <span>Sertakan Follow-up macet</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Kotak Hasil Preview Simulasi Sebelum Eksekusi */}
        {previewData && (
          <div className="rounded-xl border border-[#078D67]/30 bg-[#078D67]/5 p-4 space-y-2.5 text-xs" data-testid="autodist-preview-box">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 font-bold text-[#078D67]">
                <CheckCircle2 className="h-4 w-4" />
                Hasil Simulasi Pratinjau (Belum Mengubah Database)
              </p>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-600 border">
                DRY-RUN AMAN
              </span>
            </div>

            {previewData.kind === "recall" ? (
              <div className="space-y-1.5 text-slate-700">
                <p>
                  Akan menarik <b className="text-slate-900">{previewData.recalled_count} leads</b> kembali ke Pool Terpusat
                  {" "}dan melindungi <b className="text-emerald-700">{previewData.protected_skipped_count} leads aktif</b> (yang sudah memiliki pengajuan/klaim/proses).
                </p>
                {previewData.from_users?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {previewData.from_users.slice(0, 8).map((u) => (
                      <span key={u.id} className="rounded-md bg-white border px-2 py-0.5 text-[11px]">
                        {u.name}: <b>{u.count}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2 text-slate-700">
                <p>
                  {previewData.recall_summary?.recalled_count > 0 && (
                    <>Menarik <b>{previewData.recall_summary.recalled_count} data mengendap</b> lalu </>
                  )}
                  mendistribusikan <b className="text-[#078D67]">{previewData.distributed_count} data</b> ke{" "}
                  <b>{previewData.recipients?.length || 0} penerima</b>{" "}
                  (<span className="text-[#351080] font-semibold">{previewData.city_matched_count} cocok Kota Domisili</span>, sisa di Pool: {previewData.remaining_pool_count}).
                </p>
                {previewData.recipients?.length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-lg border bg-white divide-y divide-slate-100">
                    {previewData.recipients.map((r) => (
                      <div key={r.id} className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                        <div>
                          <span className="font-bold text-slate-900">{r.name}</span>
                          <span className="ml-1.5 text-slate-500">
                            ({r.branch}{r.domicile_city ? ` • Domisili: ${r.domicile_city}` : ""})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {r.city_matched_count > 0 && (
                            <span className="flex items-center gap-0.5 text-[#078D67] font-semibold">
                              <MapPin className="h-3 w-3" /> {r.city_matched_count} kota cocok
                            </span>
                          )}
                          <span className="rounded bg-[#351080]/10 px-2 py-0.5 font-bold text-[#351080]">
                            +{r.allocated_count} Data
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-between pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busyPreview || busyApply}
              onClick={runPreview}
              className="border-[#351080] text-[#351080] hover:bg-[#351080]/5 font-bold text-xs"
              data-testid="autodist-preview-btn"
            >
              {busyPreview ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
              Hitung Simulasi (Preview)
            </Button>
            <CtaButton
              type="button"
              disabled={
                busyApply ||
                busyPreview ||
                !previewData ||
                (previewData.kind === "recall" && previewData.recalled_count === 0) ||
                (previewData.kind === "distribute" && previewData.distributed_count === 0 && (previewData.recall_summary?.recalled_count || 0) === 0)
              }
              onClick={runExecute}
              data-testid="autodist-execute-btn"
            >
              {busyApply ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
              {modeTab === "recall" ? "Konfirmasi Tarik ke Pool" : "Eksekusi Distribusi Sekarang"}
            </CtaButton>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
