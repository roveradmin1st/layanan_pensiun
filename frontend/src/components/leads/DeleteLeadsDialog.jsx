import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";

const QUICK_REASONS = [
  "Pembersihan data uji keamanan / pentest",
  "Spam / nomor tidak valid",
  "Duplikat input",
];

export default function DeleteLeadsDialog({ open, onOpenChange, targets = [], onDeleted }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setBusy(false);
    }
  }, [open]);

  const list = Array.isArray(targets) ? targets.filter(Boolean) : [];
  const isSingle = list.length === 1;
  const protectedTargets = list.filter((l) => l.can_delete === false);
  const deletableTargets = list.filter((l) => l.can_delete !== false);
  const trimmedReason = reason.trim();
  const reasonValid = trimmedReason.length >= 5 && trimmedReason.length <= 240;

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!reasonValid || !list.length || busy) return;
    setBusy(true);
    try {
      if (isSingle) {
        const target = list[0];
        await api.delete(`/leads/${target.id}`, { data: { reason: trimmedReason } });
        toast.success(`Data lead "${target.name}" berhasil dihapus permanen.`);
        onOpenChange(false);
        onDeleted?.({ deleted_ids: [target.id], skipped_protected: [] });
      } else {
        const res = await api.post("/leads/bulk-delete", {
          lead_ids: list.map((l) => l.id),
          reason: trimmedReason,
        });
        const deletedCount = Number(res.data?.deleted_count || 0);
        const skippedCount = Array.isArray(res.data?.skipped_protected) ? res.data.skipped_protected.length : 0;
        if (skippedCount > 0) {
          toast.success(`${deletedCount} data lead dihapus permanen (${skippedCount} data terproteksi dilewati).`);
        } else {
          toast.success(`${deletedCount} data lead berhasil dihapus permanen.`);
        }
        onOpenChange(false);
        onDeleted?.(res.data);
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-lg bg-white p-6" data-testid="delete-leads-dialog">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="font-display text-base font-bold text-slate-900">
                {isSingle ? "Hapus Permanen Data Lead" : `Hapus Permanen ${list.length} Data Lead Terpilih`}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs text-slate-600">
                Tindakan ini menghapus data uji/spam beserta dokumen eksklusifnya dari database secara permanen dan tercatat di Audit Log.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
            <p className="mb-1.5 font-semibold text-slate-700">
              Ringkasan Target ({deletableTargets.length} siap dihapus{protectedTargets.length > 0 ? `, ${protectedTargets.length} terproteksi` : ""}):
            </p>
            <ul className="space-y-1">
              {list.slice(0, 12).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 text-slate-800">
                  <span className="truncate font-medium">
                    {l.name} {l.phone ? `(${l.phone})` : ""}
                  </span>
                  {l.can_delete === false ? (
                    <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      Dilindungi
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10px] text-slate-500">{l.branch || "-"}</span>
                  )}
                </li>
              ))}
              {list.length > 12 && (
                <li className="text-[11px] italic text-slate-500">
                  ...dan {list.length - 12} data lainnya.
                </li>
              )}
            </ul>
          </div>

          {protectedTargets.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Proteksi Relasi Aktif:</strong> {protectedTargets.length} data yang sudah berstatus <em>Proses/Berhasil</em> atau memiliki Pengajuan/Klaim/Simulasi Disetujui tidak akan dihapus.
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="delete-lead-reason" className="text-xs font-semibold text-slate-800">
              Alasan Penghapusan <span className="text-red-600">*</span>
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REASONS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setReason(chip)}
                  data-testid={`delete-reason-chip-${chip.slice(0, 8).toLowerCase().replace(/\s+/g, "-")}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-800"
                >
                  {chip}
                </button>
              ))}
            </div>
            <Textarea
              id="delete-lead-reason"
              rows={3}
              maxLength={240}
              required
              placeholder="Tuliskan alasan penghapusan (minimal 5 karakter)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="text-xs"
              data-testid="delete-lead-reason-input"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Wajib minimal 5 karakter untuk pencatatan Audit Log.</span>
              <span>{trimmedReason.length}/240</span>
            </div>
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              disabled={busy || !reasonValid || deletableTargets.length === 0}
              className="bg-red-700 text-white hover:bg-red-800"
              data-testid="confirm-delete-leads-button"
            >
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              {isSingle ? "Hapus Permanen" : `Hapus Permanen (${deletableTargets.length})`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
