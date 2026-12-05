import { useEffect, useMemo, useState } from "react";
import { MapPin, CheckCircle2, Loader2, Sparkles, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "../ui/dialog";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { CtaButton } from "../common";

export default function CityDatabaseModal({
  open,
  onOpenChange,
  user,
  poolSummary,
  branchCities = [],
  onClaimed,
  onUserRefreshed
}) {
  const currentDomicile = poolSummary?.domicile_city || user?.domicile_city || "";
  const [domicileInput, setDomicileInput] = useState(currentDomicile);
  const [selectedCity, setSelectedCity] = useState(currentDomicile || "__all");
  const [count, setCount] = useState(5);
  const [segment, setSegment] = useState("all");
  const [savingDomicile, setSavingDomicile] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const poolCities = useMemo(() => poolSummary?.cities || [], [poolSummary]);
  const remainingToday = Number(poolSummary?.remaining_today ?? 5);
  const totalAvailable = Number(poolSummary?.total_available ?? 0);
  const untouchedCount = Number(poolSummary?.untouched_leads_count ?? 0);
  const canClaim = Boolean(poolSummary?.can_claim_today);

  useEffect(() => {
    if (!open) return;
    const dom = poolSummary?.domicile_city || user?.domicile_city || "";
    setDomicileInput(dom);
    const hasDomInPool = dom && poolCities.some((c) => c.value.toLowerCase() === dom.toLowerCase());
    if (hasDomInPool) {
      const matched = poolCities.find((c) => c.value.toLowerCase() === dom.toLowerCase());
      setSelectedCity(matched.value);
    } else if (poolCities.length > 0) {
      setSelectedCity(poolCities[0].value);
    } else {
      setSelectedCity("__all");
    }
    setCount(Math.max(1, Math.min(5, remainingToday || 5)));
  }, [open, poolSummary?.domicile_city, user?.domicile_city, poolCities, remainingToday]);

  const handleSaveDomicile = async () => {
    setSavingDomicile(true);
    try {
      const { data } = await api.patch("/auth/domicile", { domicile_city: domicileInput });
      toast.success(
        data?.user?.domicile_city
          ? `Kota domisili diatur ke ${data.user.domicile_city}. Sebaran otomatis akan memprioritaskan daerah ini.`
          : "Preferensi kota domisili direset ke seluruh cabang."
      );
      if (onUserRefreshed) await onUserRefreshed();
      if (onClaimed) onClaimed();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSavingDomicile(false);
    }
  };

  const handleClaim = async (e) => {
    if (e) e.preventDefault();
    if (!canClaim || claiming) return;
    setClaiming(true);
    try {
      const { data } = await api.post("/leads/claim-by-city", {
        city: selectedCity,
        count: Number(count),
        target_segment: segment,
        save_as_domicile: selectedCity !== "__all" && selectedCity !== "__empty"
      });
      toast.success(`Berhasil mengambil ${data.allocated_count} data prospek daerah ${data.city}.`);
      if (onUserRefreshed) await onUserRefreshed();
      if (onClaimed) onClaimed();
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setClaiming(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-xl flex-col gap-0 overflow-hidden bg-white p-0 sm:w-full"
        data-testid="city-database-modal"
      >
        {/* Header Sticky */}
        <div className="shrink-0 border-b border-slate-100 px-4 pt-4 pb-3 sm:px-6">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#351080]/10 text-[#351080]">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="font-display text-base font-bold text-slate-900">
                  Pilih Database Kota &amp; Domisili
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500">
                  Cabang <b>{user?.branch || "-"}</b> • pilih daerah sesuai domisili lapangan Anda.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* Body Scrollable */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3.5 space-y-4 sm:px-6">
          {/* Bagian 1: Pengaturan Kota Domisili Marketing */}
          <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <Label htmlFor="mkt-domicile-select" className="text-xs font-bold text-[#351080] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Daerah / Kota Domisili Utama Anda
              </Label>
              {currentDomicile && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3" /> Aktif: {currentDomicile}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                id="mkt-domicile-select"
                value={domicileInput}
                onChange={(e) => setDomicileInput(e.target.value)}
                className="h-9 w-full max-w-full flex-1 truncate rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
                data-testid="marketing-domicile-select"
              >
                <option value="">— Semua Kota di Cabang {user?.branch || ""} —</option>
                {branchCities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={savingDomicile || domicileInput === currentDomicile}
                onClick={handleSaveDomicile}
                className="h-9 shrink-0 border-[#351080]/30 text-[#351080] hover:bg-[#351080]/5 text-xs font-bold"
                data-testid="save-domicile-btn"
              >
                {savingDomicile ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Simpan Domisili
              </Button>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Saat Admin Operasional melakukan <b>Impor Database</b> atau <b>Distribusi Otomatis</b>, sistem otomatis memprioritaskan database nasabah dari kota domisili ini ke akun Anda.
            </p>
          </div>

          {/* Bagian 2: Ambil Mandiri Database Berdasarkan Kota */}
          {!canClaim ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900 space-y-1.5" data-testid="city-claim-blocked-notice">
              <div className="flex items-center gap-2 font-bold text-amber-800">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>Pengambilan Database Mandiri Belum Tersedia</span>
              </div>
              {remainingToday <= 0 && (
                <p>Kuota pengambilan mandiri Anda hari ini (maksimal 5 data/hari) sudah terpenuhi. Silakan ambil kembali besok hari.</p>
              )}
              {untouchedCount > 15 && (
                <p>Anda masih memiliki <b>{untouchedCount} prospek berstatus Baru</b> yang belum di-follow up. Tindak lanjuti terlebih dahulu sebelum mengambil database baru.</p>
              )}
              {totalAvailable === 0 && remainingToday > 0 && untouchedCount <= 15 && (
                <p>Stok Pool Database belum ditugaskan di Cabang <b>{user?.branch}</b> saat ini sedang kosong (0 data).</p>
              )}
            </div>
          ) : (
            <form id="city-claim-form" onSubmit={handleClaim} className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <Label className="text-xs font-bold text-slate-800">
                    Pilih Kota Database Tersedia ({totalAvailable} Stok Cabang)
                  </Label>
                  <span className="text-[11px] font-semibold text-emerald-700">
                    Sisa Kuota Hari Ini: {remainingToday} Data
                  </span>
                </div>
                <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2" data-testid="pool-cities-grid">
                  {poolCities.map((item) => {
                    const active = selectedCity === item.value;
                    const isDom = currentDomicile && item.city.toLowerCase() === currentDomicile.toLowerCase();
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setSelectedCity(item.value)}
                        data-testid={`pool-city-option-${item.value}`}
                        className={`flex min-w-0 items-center justify-between rounded-xl border p-2.5 text-left text-xs transition ${
                          active
                            ? "border-[#351080] bg-[#351080]/5 ring-1 ring-[#351080]"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate font-bold text-slate-900">{item.city}</p>
                          {isDom && (
                            <span className="text-[10px] font-semibold text-[#078D67]">★ Sesuai Domisili</span>
                          )}
                        </div>
                        <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-[#351080]">
                          {item.count} Data
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedCity("__all")}
                    data-testid="pool-city-option-all"
                    className={`flex min-w-0 items-center justify-between rounded-xl border p-2.5 text-left text-xs transition ${
                      selectedCity === "__all"
                        ? "border-[#351080] bg-[#351080]/5 ring-1 ring-[#351080]"
                        : "border-slate-200 bg-slate-50/70 hover:bg-slate-100"
                    }`}
                  >
                    <span className="truncate font-semibold text-slate-700">Semua Kota Cabang</span>
                    <span className="shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-bold text-slate-700">
                      {totalAvailable} Data
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">Jumlah Data Diambil</Label>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].filter((n) => n <= remainingToday).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setCount(n)}
                        data-testid={`city-claim-count-${n}`}
                        className={`flex-1 rounded-lg border py-2 text-xs font-bold transition ${
                          count === n
                            ? "border-[#351080] bg-[#351080] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="min-w-0">
                  <Label className="text-xs font-semibold text-slate-700">Segmen Usia</Label>
                  <select
                    value={segment}
                    onChange={(e) => setSegment(e.target.value)}
                    className="mt-1.5 h-9 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
                    data-testid="city-claim-segment"
                  >
                    <option value="all">Semua (Prapensiun &amp; Pensiun)</option>
                    <option value="prapen">Prapensiun (50–59 Thn)</option>
                    <option value="pensiun">Pensiunan (60+ Thn)</option>
                  </select>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer Sticky */}
        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">
              Tutup
            </Button>
            {canClaim && (
              <CtaButton
                type="submit"
                form="city-claim-form"
                disabled={claiming}
                className="w-full sm:w-auto"
                data-testid="submit-city-claim-btn"
              >
                {claiming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
                Ambil {count} Data Sekarang
              </CtaButton>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
