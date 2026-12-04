import { useState } from "react";
import { toast } from "sonner";
import { api, errMsg } from "../../lib/api";
import { ddmmyyyyToIso } from "../../lib/format";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Button } from "../ui/button";
import CurrencyInput from "../calc/CurrencyInput";

const EMPTY = {
  name: "",
  mobile_phone: "",
  telephone: "",
  city: "",
  branch: "",
  source: "Manual",
  nopen: "",
  nip: "",
  pension_salary: "",
  birth_date: ""
};

export default function LeadFormDialog({ open, onOpenChange, onSaved }) {
  const [v, setV] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!v.mobile_phone.trim() && !v.telephone.trim() && !v.nopen.trim()) {
      return toast.error("Isi minimal salah satu kontak nasabah (Nomor HP atau Nomor Telepon)");
    }
    const bd = v.birth_date ? ddmmyyyyToIso(v.birth_date) : null;
    if (v.birth_date && !bd) return toast.error("Format tanggal lahir harus DD/MM/YYYY");
    setBusy(true);
    try {
      const primaryPhone = v.mobile_phone.trim() || v.telephone.trim();
      await api.post("/leads", {
        ...v,
        phone: primaryPhone,
        mobile_phone: v.mobile_phone.trim(),
        telephone: v.telephone.trim(),
        birth_date: bd,
        pension_salary: v.pension_salary ? Number(String(v.pension_salary).replace(/\D/g, "")) : null
      });
      toast.success("Leads ditambahkan");
      setV({ ...EMPTY });
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="lead-form-dialog">
        <DialogHeader>
          <DialogTitle className="font-display">Tambah Leads</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="lf-name">Nama Lengkap Nasabah *</Label>
            <Input
              id="lf-name"
              required
              value={v.name}
              onChange={(e) => setV({ ...v, name: e.target.value })}
              data-testid="lead-form-name"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-mobile">Nomor HP / WhatsApp</Label>
            <Input
              id="lf-mobile"
              placeholder="Contoh: 081234567890"
              value={v.mobile_phone}
              onChange={(e) => setV({ ...v, mobile_phone: e.target.value })}
              data-testid="lead-form-phone"
            />
            <p className="text-[11px] text-slate-400">Isi salah satu atau keduanya (HP / Telepon)</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-telephone">Nomor Telepon (Rumah / Kantor)</Label>
            <Input
              id="lf-telephone"
              placeholder="Contoh: 0614567890"
              value={v.telephone}
              onChange={(e) => setV({ ...v, telephone: e.target.value })}
              data-testid="lead-form-telephone"
            />
            <p className="text-[11px] text-slate-400">Kosongkan bila tidak ada nomor telepon</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-city">Kota / Domisili</Label>
            <Input
              id="lf-city"
              placeholder="Contoh: Simalungun / Medan"
              value={v.city}
              onChange={(e) => setV({ ...v, city: e.target.value })}
              data-testid="lead-form-city"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-branch">Cabang</Label>
            <Input
              id="lf-branch"
              placeholder="Contoh: PEMATANGSIANTAR"
              value={v.branch}
              onChange={(e) => setV({ ...v, branch: e.target.value })}
              data-testid="lead-form-branch"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-source">Sumber Data</Label>
            <Input
              id="lf-source"
              value={v.source}
              onChange={(e) => setV({ ...v, source: e.target.value })}
              data-testid="lead-form-source"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-nopen">NOPEN</Label>
            <Input
              id="lf-nopen"
              value={v.nopen}
              onChange={(e) => setV({ ...v, nopen: e.target.value })}
              data-testid="lead-form-nopen"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-nip">NIP</Label>
            <Input
              id="lf-nip"
              value={v.nip}
              onChange={(e) => setV({ ...v, nip: e.target.value })}
              data-testid="lead-form-nip"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lf-salary">Gaji Pensiun (Rp)</Label>
            <CurrencyInput
              value={v.pension_salary}
              onChange={(n) => setV({ ...v, pension_salary: n })}
              data-testid="lead-form-pension_salary"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="lf-birth">Tanggal Lahir (DD/MM/YYYY)</Label>
            <Input
              id="lf-birth"
              placeholder="15/03/1958"
              value={v.birth_date}
              onChange={(e) => setV({ ...v, birth_date: e.target.value })}
              data-testid="lead-form-birth_date"
            />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={busy} className="bg-[#F28A19] hover:bg-[#DC7A0F]" data-testid="lead-form-submit">
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
