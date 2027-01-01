import { useState } from "react";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";

const ACTIONS = {
  correct_booking_rejected: {
    capability: "can_correct_booking",
    label: "Koreksi menjadi Ditolak Bank",
    description: "Gunakan jika bank menolak pengajuan yang keliru tercatat sebagai Booking/Live. Pengajuan ini tidak lagi dihitung sebagai booking.",
    success: "Status pengajuan diubah menjadi Ditolak Bank.",
    placeholder: "Contoh: Bank menginformasikan pembatalan pencairan setelah input booking.",
  },
  cancel_application: {
    capability: "can_cancel",
    label: "Batalkan pengajuan",
    description: "Pengajuan keluar dari proses aktif. Data dan dokumen tetap tersimpan, tetapi tidak dapat diubah selama pengajuan dibatalkan.",
    success: "Pengajuan dibatalkan.",
    placeholder: "Contoh: Nasabah membatalkan pengajuan / salah input data uji.",
  },
  restore_application: {
    capability: "can_restore",
    label: "Pulihkan pengajuan",
    description: "Pengajuan akan kembali ke status sebelum dibatalkan. Periksa nomor dan nama nasabah sebelum memulihkan.",
    success: "Pengajuan dipulihkan.",
    placeholder: "Contoh: Nasabah mengonfirmasi lanjut proses pengajuan.",
  },
  reopen_application: {
    capability: "can_reopen",
    label: "Ulangi Pengajuan",
    description: "Sistem akan membuat pengajuan baru di tahap Upload Dokumen dengan menyalin data nasabah dan dokumen yang sudah diunggah agar tim tidak perlu input ulang dari awal. Pengajuan lama tetap tersimpan sebagai riwayat Ditolak Bank.",
    success: "Pengajuan baru berhasil dibuat. Silakan lanjutkan proses dari tahap Upload Dokumen.",
    placeholder: "Contoh: Ajukan ulang ke bank mitra lain / perbaikan berkas sesuai catatan penolakan.",
  },
  delete_application: {
    capability: "can_delete",
    label: "Hapus permanen",
    description: "Data uji ini akan dihapus secara permanen. Pengajuan yang sudah dihapus tidak dapat dipulihkan.",
    success: "Pengajuan dihapus permanen.",
    placeholder: "Contoh: Hapus data uji coba yang sudah dibatalkan.",
  },
};

function CorrectionForm({ app, action, onClose, onChanged, onDeleted, onReopened, busy, setBusy }) {
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [dummy, setDummy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const config = ACTIONS[action];
  const note = reason.trim();
  const valid = note.length >= 5 && note.length <= 240 && confirmation === app.app_no;
  const deleting = action === "delete_application";
  const reopening = action === "reopen_application";

  const submit = async (event) => {
    event.preventDefault();
    if (busy || conflict || !valid || !app[config.capability]) return;
    setBusy(true);
    setError("");
    const path = `/applications/${app.id}`;
    const check = { confirm_app_no: confirmation, expected_state: app.correction_state };
    let created = null;
    try {
      if (deleting) {
        await api.delete(path, { data: { ...check, reason: note } });
      } else {
        const body = { ...check, action, note };
        if (action === "cancel_application") body.dummy = dummy;
        const res = await api.post(`${path}/action`, body);
        created = res?.data || null;
      }
    } catch (err) {
      const stale = err.response?.status === 409;
      setConflict(stale);
      setError(errMsg(err, stale ? "Status pengajuan berubah atau pengajuan dilindungi." : "Permintaan gagal. Periksa data lalu coba lagi."));
      return;
    } finally {
      setBusy(false);
    }
    if (reopening && created?.app_no) {
      toast.success(`Pengajuan baru ${created.app_no} berhasil dibuat dan dibuka di tahap Upload Dokumen.`);
    } else {
      toast.success(config.success);
    }
    onClose();
    if (deleting) onDeleted();
    else if (reopening && onReopened) onReopened(created);
    else onChanged();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="break-words rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">{app.lead_name}</p>
        <p>{app.bank_name} • {app.branch}</p>
      </div>
      {action === "cancel_application" && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-sm text-slate-800">
          <input type="checkbox" checked={dummy} onChange={(e) => setDummy(e.target.checked)} disabled={busy || conflict}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#5720B8]" data-testid="correction-dummy" />
          <span>
            <strong className="block font-semibold text-slate-900">Tandai sebagai data uji (dummy)</strong>
            <span className="text-xs text-slate-600">Centang jika ini data uji / salah input agar tombol Hapus Permanen terbuka setelah dibatalkan.</span>
          </span>
        </label>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="correction-reason">{reopening ? "Alasan pengajuan ulang (5–240 karakter)" : "Alasan (5–240 karakter)"}</Label>
        <Textarea id="correction-reason" data-testid="correction-reason" rows={3} required maxLength={240}
          placeholder={config.placeholder}
          value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy || conflict} />
        <p className="text-xs text-slate-600">{note.length}/240 karakter</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="correction-app-no">Ketik nomor pengajuan <strong className="break-all font-mono">{app.app_no}</strong></Label>
        <Input id="correction-app-no" data-testid="correction-app-no" required autoComplete="off" spellCheck={false}
          placeholder={app.app_no}
          value={confirmation} onChange={(e) => setConfirmation(e.target.value)} disabled={busy || conflict} />
        {confirmation && confirmation !== app.app_no && <p className="text-xs text-red-700">Nomor pengajuan belum cocok.</p>}
      </div>
      {error && <p role="alert" className="break-words rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Kembali</Button>
        {conflict ? (
          <Button type="button" onClick={() => { onClose(); onChanged(); }}>Muat ulang</Button>
        ) : (
          <Button type="submit" data-testid="correction-submit" disabled={busy || !valid}
            className={`h-auto min-h-10 whitespace-normal ${
              reopening
                ? "bg-[#5720B8] text-white hover:bg-[#461796]"
                : action === "restore_application"
                ? ""
                : "bg-red-700 text-white hover:bg-red-800"
            }`}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : reopening ? <RotateCcw className="mr-1.5 h-4 w-4" /> : deleting ? <Trash2 className="mr-1.5 h-4 w-4" /> : null}
            {config.label}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
}

export default function ApplicationCorrectionDialog({ app, action, onChanged, onDeleted, onReopened }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const config = ACTIONS[action];
  if (app[config.capability] !== true) return null;
  const reopening = action === "reopen_application";
  const deleting = action === "delete_application";
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger asChild>
        <Button type="button" variant={reopening ? "default" : "outline"} data-testid={`action-${action}`} disabled={!app.app_no || !app.correction_state}
          className={`h-auto min-h-10 whitespace-normal ${
            reopening
              ? "bg-[#5720B8] text-white hover:bg-[#461796]"
              : action === "delete_application"
              ? "border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              : ""
          }`}>
          {reopening && <RotateCcw className="mr-1.5 h-4 w-4" />}
          {deleting && <Trash2 className="mr-1.5 h-4 w-4" />}
          {config.label}
        </Button>
      </DialogTrigger>
      <DialogContent data-testid="application-correction-dialog">
        <DialogHeader>
          <DialogTitle>{config.label}</DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>
        <CorrectionForm app={app} action={action} onClose={() => setOpen(false)} onChanged={onChanged} onDeleted={onDeleted} onReopened={onReopened} busy={busy} setBusy={setBusy} />
      </DialogContent>
    </Dialog>
  );
}
