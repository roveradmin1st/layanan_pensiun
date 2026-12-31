import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Calculator, FileUp, FileText, Loader2, Phone, Smartphone, MapPin, Trash2, FileClock } from "lucide-react";
import { api, errMsg, openFile } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { fmtDate, fmtDateTime, isAdmin, rp, STATUS } from "../../lib/format";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { StatusBadge } from "../common";
import { extractDisplayContacts, resolveLeadCityLabel } from "./LeadContactDisplay";
import DeleteLeadsDialog from "./DeleteLeadsDialog";

const DOC_CATS = ["KTP", "SK Pensiun", "Kartu Keluarga", "Slip Gaji", "Lainnya"];
const Info = ({ k, v }) => (
  <div>
    <p className="text-[11px] uppercase tracking-wide text-slate-400">{k}</p>
    <p className="text-sm font-medium text-[#17223B]">{v || "-"}</p>
  </div>
);

function Documents({ leadId, admin }) {
  const [docs, setDocs] = useState([]);
  const [cat, setCat] = useState("KTP");
  const [busy, setBusy] = useState(false);
  const ref = useRef();
  const load = useCallback(() => api.get(`/leads/${leadId}/documents`).then((r) => setDocs(r.data)), [leadId]);
  useEffect(() => { load(); }, [load]);
  const upload = async (file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    setBusy(true);
    try {
      await api.post(`/leads/${leadId}/documents`, fd, { params: { category: cat } });
      toast.success("Dokumen diunggah");
      load();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); ref.current.value = ""; }
  };
  const remove = async (id) => { await api.delete(`/documents/${id}`); load(); };
  return (
    <div>
      <div className="flex gap-2">
        <Select value={cat} onValueChange={setCat}><SelectTrigger className="w-[160px]" data-testid="doc-category-select"><SelectValue /></SelectTrigger>
          <SelectContent>{DOC_CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
        <input ref={ref} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="hidden" onChange={(e) => upload(e.target.files[0])} data-testid="doc-file-input" />
        <Button variant="outline" disabled={busy} onClick={() => ref.current.click()} data-testid="doc-upload-button">
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileUp className="mr-2 h-4 w-4" />}Unggah
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-400">PDF/JPG/PNG maks. 10 MB • tersimpan privat</p>
      <ul className="mt-3 space-y-2">
        {docs.map((d) => (
          <li key={d.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm" data-testid={`doc-item-${d.id}`}>
            <button onClick={() => openFile(`/documents/${d.id}/download`)} className="flex min-w-0 items-center gap-2 text-left hover:text-[#5720B8]">
              <FileText className="h-4 w-4 shrink-0 text-[#5720B8]" /><span className="truncate">{d.category} — {d.filename}</span>
            </button>
            {admin && <button onClick={() => remove(d.id)} className="text-slate-400 hover:text-red-600" aria-label="Hapus dokumen"><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function LeadDetailSheet({ leadId, onClose, onChanged, marketers = [], salesManagers = [] }) {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const isCentral = user?.role === "super_admin" || user?.role === "admin_ops";
  const isSalesManager = user?.role === "sales_manager";
  const [lead, setLead] = useState(null);
  const [form, setForm] = useState({});
  const [note, setNote] = useState("");
  const [type, setType] = useState("telepon");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(() => {
    if (!leadId) return;
    api.get(`/leads/${leadId}`).then((r) => {
      const contacts = extractDisplayContacts(r.data);
      const cityDisplay = resolveLeadCityLabel(r.data);
      setLead(r.data);
      setForm({
        status: r.data.status,
        follow_up_date: r.data.follow_up_date || "",
        mobile_phone: contacts.mobile,
        telephone: contacts.telephone,
        city: cityDisplay,
        notes: r.data.notes || ""
      });
    }).catch((e) => { toast.error(errMsg(e)); onClose(); });
  }, [leadId, onClose]);
  useEffect(() => { setLead(null); load(); }, [load]);

  const save = async () => {
    try {
      await api.patch(`/leads/${leadId}`, {
        ...form,
        follow_up_date: form.follow_up_date || null
      });
      toast.success("Leads diperbarui");
      load();
      onChanged();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const assign = async (uid) => {
    try {
      await api.post("/leads/assign", { lead_ids: [leadId], user_id: uid === "none" ? null : uid });
      toast.success("Penugasan diperbarui"); load(); onChanged();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const addAct = async () => {
    if (!note.trim()) return;
    await api.post(`/leads/${leadId}/activities`, { type, note });
    setNote(""); load();
  };

  const contacts = extractDisplayContacts(lead);
  const cityLabel = resolveLeadCityLabel(lead);

  return (
    <Sheet open={!!leadId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto bg-white sm:max-w-xl" data-testid="lead-detail-sheet">
        {!lead ? <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-[#5720B8]" /></div> : (
          <div className="space-y-7">
            <SheetHeader className="text-left">
              <p className="lp-eyebrow">Detail Leads</p>
              <SheetTitle className="font-display text-2xl text-[#17223B]" data-testid="lead-detail-name">{lead.name}</SheetTitle>
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                <StatusBadge status={lead.status} />
                {contacts.mobile && (
                  <span className="flex items-center gap-1 font-medium text-slate-800 lp-num" data-testid="detail-mobile-badge">
                    <Smartphone className="h-3.5 w-3.5 text-[#078D67]" />
                    HP: {contacts.mobile}
                  </span>
                )}
                {contacts.telephone && (
                  <span className="flex items-center gap-1 font-medium text-slate-700 lp-num" data-testid="detail-telephone-badge">
                    <Phone className="h-3.5 w-3.5 text-[#351080]" />
                    Telp: {contacts.telephone}
                  </span>
                )}
                <span className="flex items-center gap-1 text-slate-500">
                  <MapPin className="h-3.5 w-3.5" />
                  {cityLabel ? `${cityLabel} • ${lead.branch}` : lead.branch}
                </span>
              </div>
            </SheetHeader>

            <div className="grid grid-cols-2 gap-4 rounded-xl bg-[#F5F6FA] p-4">
              <Info k="NOPEN" v={lead.nopen} />
              <Info k="NIP" v={lead.nip} />
              {contacts.mobile && <Info k="Nomor HP / WA" v={contacts.mobile} />}
              {contacts.telephone && <Info k="Nomor Telepon" v={contacts.telephone} />}
              <Info k="Gaji Pensiun" v={lead.pension_salary ? rp(lead.pension_salary) : null} />
              <Info k="Tanggal Lahir" v={fmtDate(lead.birth_date)} />
              <Info k="Sumber" v={lead.source} />
              <Info k="Kota / Domisili" v={cityLabel} />
              {admin && (
                <Info
                  k="Marketing"
                  v={
                    lead.assigned_name
                      ? lead.assigned_name
                      : lead.owner_type === "sales_manager" && lead.sales_manager_name
                      ? `Direct SM (${lead.sales_manager_name})`
                      : "Belum ditugaskan"
                  }
                />
              )}
              {admin && !isSalesManager && <Info k="Sales Manager" v={lead.sales_manager_name || "Belum ditetapkan"} />}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button asChild className="w-full bg-[#F28A19] hover:bg-[#DC7A0F]" data-testid="lead-simulate-button">
                <Link to={`/kalkulator?lead=${lead.id}`}><Calculator className="mr-2 h-4 w-4" />Buat Simulasi Calc Platinum</Link>
              </Button>
              <Button asChild variant="outline" className="w-full border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100" data-testid="lead-draft-app-button">
                <Link to={`/progress?new_draft_lead=${lead.id}`}><FileClock className="mr-2 h-4 w-4" />Simpan Draft Pengajuan</Link>
              </Button>
            </div>

            {admin && (
              <div className="space-y-1.5"><Label>Tugaskan ke marketing</Label>
                <Select
                  value={lead.assigned_to || (!isSalesManager && lead.sales_manager_id ? `sm:${lead.sales_manager_id}` : "none")}
                  onValueChange={assign}
                >
                  <SelectTrigger data-testid="lead-assign-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— Belum ditugaskan —</SelectItem>
                    {!isSalesManager && salesManagers.map((sm) => (
                      <SelectItem key={`sm:${sm.id}`} value={`sm:${sm.id}`}>
                        📋 Antrean Tim SM: {sm.name} ({sm.branch})
                      </SelectItem>
                    ))}
                    {marketers.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}{m.domicile_city ? ` • ${m.domicile_city}` : ""}{!isSalesManager && m.manager_name ? ` (SM: ${m.manager_name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-4 rounded-xl border p-4">
              <p className="font-display text-sm font-bold">Tindak Lanjut &amp; Pembaruan Kontak</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger data-testid="lead-status-select"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(STATUS).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1.5"><Label>Tanggal tindak lanjut</Label>
                  <Input type="date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} data-testid="lead-followup-input" /></div>
                <div className="space-y-1.5">
                  <Label>Nomor HP / WhatsApp</Label>
                  <Input
                    placeholder="Kosongkan bila tidak ada"
                    value={form.mobile_phone || ""}
                    onChange={(e) => setForm({ ...form, mobile_phone: e.target.value })}
                    data-testid="lead-mobile-input"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Nomor Telepon</Label>
                  <Input
                    placeholder="Kosongkan bila tidak ada"
                    value={form.telephone || ""}
                    onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                    data-testid="lead-telephone-input"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Kota / Daerah Domisili Nasabah</Label>
                  <Input
                    placeholder="Contoh: Simalungun / Tebing Tinggi"
                    value={form.city || ""}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    data-testid="lead-city-input"
                  />
                </div>
              </div>
              <div className="space-y-1.5"><Label>Catatan</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="lead-notes-input" /></div>
              <Button onClick={save} className="bg-[#351080] hover:bg-[#2a0c66]" data-testid="lead-save-button">Simpan Perubahan</Button>
            </div>

            <div><p className="mb-3 font-display text-sm font-bold">Dokumen</p><Documents leadId={lead.id} admin={admin} /></div>
            {lead.simulations?.length > 0 && (
              <div><p className="mb-3 font-display text-sm font-bold">Simulasi</p>
                <ul className="space-y-1.5 text-sm">{lead.simulations.map((s) => <li key={s.id} className="flex justify-between rounded-lg bg-[#F5F6FA] px-3 py-2"><span className="font-medium">{s.sim_no}</span><span className="lp-num text-slate-500">{rp(s.input?.plafond)}</span></li>)}</ul></div>
            )}
            <div>
              <p className="mb-3 font-display text-sm font-bold">Riwayat Aktivitas</p>
              <div className="mb-4 flex gap-2">
                <Select value={type} onValueChange={setType}><SelectTrigger className="w-[130px]" data-testid="activity-type-select"><SelectValue /></SelectTrigger>
                  <SelectContent>{["telepon", "kunjungan", "whatsapp", "catatan"].map((t) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}</SelectContent></Select>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tulis aktivitas…" data-testid="activity-note-input" />
                <Button variant="outline" onClick={addAct} data-testid="activity-add-button">Catat</Button>
              </div>
              <ul className="space-y-4" data-testid="lead-activity-list">
                {lead.activities.map((a) => (
                  <li key={a.id} className="border-l-2 border-[#5720B8]/30 pl-3 text-sm">
                    <p className="text-[#17223B]"><span className="font-semibold capitalize">{a.type}</span> — {a.note || a.notes}</p>
                    <p className="text-[11px] text-slate-400">{a.user_name || a.created_by || "Sistem"} • {fmtDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            </div>

            {isCentral && (
              <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-red-900">Pembersihan Data Uji / Spam</p>
                    <p className="text-[11px] text-red-800/80">
                      {lead.can_delete === false
                        ? lead.delete_protection_reason || "Lead ini terproteksi dan tidak dapat dihapus."
                        : "Hapus permanen data uji/spam ini beserta dokumen eksklusifnya (tercatat di Audit Log)."}
                    </p>
                  </div>
                  <span
                    className="inline-block"
                    title={
                      lead.can_delete === false
                        ? lead.delete_protection_reason || "Lead ini terproteksi dan tidak dapat dihapus."
                        : "Hapus permanen data uji / spam"
                    }
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={lead.can_delete === false}
                      onClick={() => setDeleteOpen(true)}
                      className="border-red-300 bg-white text-xs font-semibold text-red-700 hover:bg-red-100 hover:text-red-900 disabled:border-slate-200 disabled:text-slate-400"
                      data-testid="detail-delete-lead-button"
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Hapus Data Uji / Spam
                    </Button>
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </SheetContent>
      {isCentral && lead && (
        <DeleteLeadsDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          targets={[lead]}
          onDeleted={() => {
            setDeleteOpen(false);
            onClose();
            onChanged();
          }}
        />
      )}
    </Sheet>
  );
}
