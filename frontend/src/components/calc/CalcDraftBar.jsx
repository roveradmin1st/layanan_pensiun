import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { FileClock, Loader2, Save, FolderOpen, X } from "lucide-react";
import { api, errMsg } from "../../lib/api";
import { fmtDateTime } from "../../lib/format";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

/**
 * Bar "Simpan sebagai Draft" untuk Kalkulator Simulasi.
 * Menyimpan progres input (termasuk state UI) ke server sebagai simulasi berstatus "draft"
 * tanpa mewajibkan perhitungan final, lalu dapat dilanjutkan via /kalkulator?draft=<id>.
 */
export function buildCalcUiDraft({ bankKey, dapem, d, tl, mode, custom, phone }) {
  return { v: 1, bankKey, dapem, d, tl, mode, custom, phone };
}

export default function CalcDraftBar({ draftId, draftNo, uiState, buildPayload, leadId, onSaved, onDiscard }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState([]);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    if (!showList) return;
    api
      .get("/simulations", { params: { status: "draft", page_size: 5 } })
      .then((r) => setRecent(r.data?.items || []))
      .catch(() => setRecent([]));
  }, [showList]);

  const saveDraft = async () => {
    setBusy(true);
    try {
      let inputs = {};
      try {
        inputs = buildPayload ? buildPayload() || {} : {};
      } catch {
        inputs = {};
      }
      const body = {
        ...inputs,
        bank_key: uiState.bankKey,
        dapem: uiState.dapem || "TASPEN",
        lead_id: leadId || inputs.lead_id || null,
        draft_notes: note.trim(),
        _ui_draft: buildCalcUiDraft(uiState)
      };
      const { data } = draftId
        ? await api.patch(`/simulations/${draftId}/draft`, body)
        : await api.post("/simulations/draft", body);
      toast.success(`Draft ${data.sim_no} tersimpan. Lanjutkan kapan saja dari Riwayat Simulasi.`);
      if (onSaved) onSaved(data);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs lp-fade"
      data-testid="calc-draft-bar"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <FileClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="min-w-0">
            <p className="font-bold text-amber-950">
              {draftId ? (
                <>
                  Melanjutkan Draft <span className="font-mono" data-testid="calc-active-draft-no">{draftNo}</span>
                </>
              ) : (
                "Data nasabah belum lengkap? Simpan progres sebagai Draft"
              )}
            </p>
            <p className="text-[11px] text-amber-800">
              Draft tidak dihitung sebagai simulasi final, tidak dapat diunduh/diajukan sebelum difinalisasi.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Input
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Catatan draft (opsional)"
            className="h-8 w-full bg-white text-xs sm:w-48"
            data-testid="calc-draft-note-input"
          />
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={saveDraft}
            className="h-8 bg-amber-600 text-xs font-bold text-white hover:bg-amber-700"
            data-testid="calc-save-draft-button"
          >
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
            {draftId ? "Perbarui Draft" : "Simpan sebagai Draft"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowList((s) => !s)}
            className="h-8 border-amber-300 bg-white text-xs font-semibold text-amber-900"
            data-testid="calc-draft-list-toggle"
          >
            <FolderOpen className="mr-1.5 h-3.5 w-3.5" />
            Draft Saya
          </Button>
          {draftId && onDiscard && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onDiscard}
              className="h-8 text-xs text-slate-600"
              title="Lepaskan draft aktif (draft tetap tersimpan)"
              data-testid="calc-draft-detach"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
      {showList && (
        <div className="mt-2.5 rounded-lg border border-amber-200 bg-white" data-testid="calc-draft-list">
          {!recent.length ? (
            <p className="px-3 py-2.5 text-[11px] text-slate-500">Belum ada draft simulasi tersimpan.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      <span className="font-mono text-[#351080]">{s.sim_no}</span> • {s.result?.name || s.input?.name || "-"}
                    </p>
                    <p className="truncate text-[10px] text-slate-500">
                      {s.bank_key} • {fmtDateTime(s.updated_at || s.created_at)}
                      {s.draft_notes ? ` • ${s.draft_notes}` : ""}
                    </p>
                  </div>
                  <Link
                    to={`/kalkulator?draft=${s.id}`}
                    className="shrink-0 rounded-md bg-[#351080] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#2a0c66]"
                  >
                    Lanjutkan
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
