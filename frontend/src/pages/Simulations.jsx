import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Search, Loader2, FileClock, Trash2 } from "lucide-react";
import { api, errMsg } from "../lib/api";
import { rp, fmtDateTime } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { PageHeader, Pager, Empty, DesktopTable, MobileList, ListCard, TableSkeleton, CardListSkeleton } from "../components/common";
import { Input } from "../components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../components/ui/dialog";
import ResultView from "../components/calc/ResultView";
import { AiSummary, DownloadActions } from "../components/calc/SimExtras";

export default function Simulations() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState(sp.get("status") || "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(
      () => api.get("/simulations", { params: { q, page, page_size: 10, status: statusFilter || undefined } }).then((r) => setData(r.data)),
      250
    );
    return () => clearTimeout(t);
  }, [q, page, statusFilter, reloadKey]);

  const isDraft = (s) => s?.status === "draft";
  const show = (s) => {
    if (isDraft(s)) {
      nav(`/kalkulator?draft=${s.id}`);
      return;
    }
    api.get(`/simulations/${s.id}`).then((r) => setOpen(r.data));
  };
  const removeDraft = async (e, s) => {
    e.stopPropagation();
    if (!window.confirm(`Hapus draft ${s.sim_no}? Data draft yang dihapus tidak dapat dikembalikan.`)) return;
    try {
      await api.delete(`/simulations/${s.id}/draft`);
      toast.success(`Draft ${s.sim_no} dihapus`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const DraftBadge = () => (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800" data-testid="sim-draft-badge">
      <FileClock className="h-3 w-3" /> DRAFT
    </span>
  );

  return (
    <div>
      <PageHeader
        eyebrow="Layanan Pensiunan"
        title="Riwayat Simulasi"
        desc={
          user?.bank_scope === "bsi_only"
            ? `Arsip simulasi pembiayaan khusus Bank Syariah Indonesia (BSI) di Cabang ${user.branch || "Anda"}.`
            : "Arsip seluruh simulasi pembiayaan yang telah tersimpan beserta dokumen PDF & ringkasan resmi."
        }
        actions={
          user?.bank_scope === "bsi_only" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#078D67]" data-testid="scope-badge-sim-bsi">
              <span className="h-2 w-2 rounded-full bg-[#078D67] animate-pulse" />
              Otoritas: Khusus BSI
            </span>
          ) : user?.role === "admin_branch" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700" data-testid="scope-badge-sim-all">
              Otoritas: Multi Mitra (All Bank)
            </span>
          ) : null
        }
      />
      <div className="lp-card">
        <div className="flex flex-col gap-2.5 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Cari nomor simulasi atau nama debitur…"
              className="pl-9"
              data-testid="sim-search-input"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            data-testid="sim-status-filter"
          >
            <option value="">Semua Simulasi</option>
            <option value="non_draft">Simulasi Selesai</option>
            <option value="draft">Draft Sementara</option>
          </select>
        </div>

        {/* Desktop Table View */}
        <DesktopTable testid="simulations-table">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No. Simulasi</TableHead>
                <TableHead>Debitur</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Plafond</TableHead>
                <TableHead>Tenor</TableHead>
                <TableHead>Angsuran Bulanan</TableHead>
                <TableHead>Petugas</TableHead>
                <TableHead>Tanggal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data && <TableSkeleton cols={8} rows={6} />}
              {data?.items.map((s) => (
                <TableRow
                  key={s.id}
                  className="cursor-pointer hover:bg-[#5720B8]/[0.03]"
                  onClick={() => show(s)}
                  data-testid={`sim-row-${s.id}`}
                >
                  <TableCell className="font-semibold text-[#351080]">
                    {s.sim_no}
                    {isDraft(s) && <div className="mt-1"><DraftBadge /></div>}
                  </TableCell>
                  <TableCell className="font-medium text-[#17223B]">
                    {s.result?.name || s.input?.name || "-"}
                    {isDraft(s) && s.draft_notes && <p className="text-[11px] font-normal text-amber-700">{s.draft_notes}</p>}
                  </TableCell>
                  <TableCell>
                    {isDraft(s) ? (
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded-md bg-[#351080] px-2 py-1 text-[11px] font-bold text-white" data-testid={`resume-draft-${s.id}`}>Lanjutkan Draft</span>
                        <button type="button" onClick={(e) => removeDraft(e, s)} className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50" data-testid={`delete-draft-${s.id}`}>
                          <Trash2 className="inline h-3 w-3" /> Hapus
                        </button>
                      </div>
                    ) : s.result?.category}
                  </TableCell>
                  <TableCell className="lp-num">{rp(s.result.plafond)}</TableCell>
                  <TableCell>{s.result.tenor} bln</TableCell>
                  <TableCell className="lp-num">
                    {s.result.bank_key === "bsi_prapen" || s.result.bsi_details ? (
                      s.result.bsi_details?.sub_product === "PENSIUN" ? (
                        <span className="text-xs font-semibold text-[#078D67]">
                          {rp(s.result.bsi_details?.pension_installment || s.result.coop_installment)} / bln
                        </span>
                      ) : (
                        <span className="text-xs">
                          <span className="text-slate-500">Aktif:</span> {rp(s.result.bsi_details?.active_installment || s.result.bank_installment)}
                          <br />
                          <span className="text-[#078D67] font-semibold">Pensiun:</span> {rp(s.result.bsi_details?.pension_installment || s.result.coop_installment)}
                        </span>
                      )
                    ) : (
                      rp(s.result.coop_installment)
                    )}
                  </TableCell>
                  <TableCell>{s.created_by_name}</TableCell>
                  <TableCell className="text-xs text-slate-500">{fmtDateTime(s.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DesktopTable>

        {/* Mobile List View */}
        <MobileList testid="simulations-mobile-list">
          {!data && <CardListSkeleton rows={5} />}
          {data?.items.map((s) => (
            <ListCard
              key={s.id}
              onClick={() => show(s)}
              testid={`sim-card-${s.id}`}
              title={s.sim_no}
              subtitle={s.result?.name || s.input?.name || "-"}
              badge={isDraft(s) ? <DraftBadge /> : <span className="rounded-full bg-[#078D67]/10 px-2 py-0.5 text-[10px] font-bold text-[#078D67]">{s.result.category}</span>}
              meta={[s.created_by_name, fmtDateTime(s.created_at)]}
            >
              {isDraft(s) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-[#351080] px-2 py-1 text-[11px] font-bold text-white">Lanjutkan Draft</span>
                  <button type="button" onClick={(e) => removeDraft(e, s)} className="rounded-md border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600">
                    Hapus Draft
                  </button>
                </div>
              )}
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 text-xs">
                <div>
                  <span className="text-slate-400">Plafond:</span>{" "}
                  <b className="font-semibold text-[#17223B] lp-num">{rp(s.result.plafond)}</b>
                </div>
                <div>
                  <span className="text-slate-400">Tenor:</span>{" "}
                  <b className="font-semibold text-[#17223B]">{s.result.tenor} bln</b>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400">Angsuran:</span>{" "}
                  {s.result.bank_key === "bsi_prapen" || s.result.bsi_details ? (
                    s.result.bsi_details?.sub_product === "PENSIUN" ? (
                      <span className="font-semibold text-[#078D67] lp-num">
                        {rp(s.result.bsi_details?.pension_installment || s.result.coop_installment)} / bln
                      </span>
                    ) : (
                      <span className="font-semibold text-[#078D67] lp-num">
                        {rp(s.result.bsi_details?.active_installment || s.result.bank_installment)} (Aktif) / {rp(s.result.bsi_details?.pension_installment || s.result.coop_installment)} (Pensiun)
                      </span>
                    )
                  ) : (
                    <b className="font-semibold text-[#351080] lp-num">{rp(s.result.coop_installment)}</b>
                  )}
                </div>
              </div>
            </ListCard>
          ))}
        </MobileList>

        {data && !data.items.length && <Empty text="Belum ada simulasi" />}
        {data && <Pager page={page} pageSize={10} total={data.total} onPage={setPage} testid="sim-pager" />}
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto" data-testid="sim-detail-dialog">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle className="font-display text-lg sm:text-xl font-bold text-[#17223B]">
                  {open.sim_no} — {open.result.name}
                </DialogTitle>
              </DialogHeader>
              <ResultView r={open.result} />
              <div className="space-y-4">
                <DownloadActions sim={open} />
                <AiSummary sim={open} />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

