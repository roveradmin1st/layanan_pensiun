import { useState } from "react";
import { Link } from "react-router-dom";
import { Link2, Copy, Check, Share2, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";

function resolvePublicLandingBaseUrl() {
  const configured = String(import.meta.env.VITE_PUBLIC_LANDING_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return "https://layananpensiunan.id";
}

export function buildReferralLandingUrl(referralCode) {
  if (!referralCode) return "";
  return `${resolvePublicLandingBaseUrl()}/?ref=${encodeURIComponent(referralCode)}`;
}

export default function ReferralLinkCard({ user, interestedCount = null, compact = false }) {
  const [copied, setCopied] = useState(false);
  const referralCode = user?.referral_code || "";
  if (!referralCode || !["marketing", "sales_manager"].includes(user?.role)) {
    return null;
  }

  const referralUrl = buildReferralLandingUrl(referralCode);

  const handleCopy = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(referralUrl);
      } else {
        const el = document.createElement("textarea");
        el.value = referralUrl;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      toast.success("Link Referral Landing Page berhasil disalin!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Gagal menyalin link otomatis. Silakan salin manual dari kotak tautan.");
    }
  };

  const handleShareWa = () => {
    const greeting = [
      "Assalamu'alaikum / Selamat pagi Bapak & Ibu,",
      `Saya ${user?.name || "Konsultan Resmi"} dari Layanan Pensiunan${user?.branch ? ` Cabang ${user.branch}` : ""}.`,
      "Bapak/Ibu dapat mengecek estimasi pembiayaan pensiun & prapensiun secara gratis melalui tautan resmi saya berikut:",
      referralUrl
    ].join("\n\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(greeting)}`, "_blank", "noopener,noreferrer");
  };

  if (compact) {
    return (
      <div
        className="flex flex-col gap-2.5 rounded-xl border border-[#17223B]/10 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        data-testid="referral-link-card-compact"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F6F5F2] text-[#351080] border border-[#17223B]/10">
            <Link2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-[#17223B]">Link Referral Landing Page Saya</span>
              <span
                className="rounded bg-[#351080]/[0.08] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#351080]"
                data-testid="referral-code-badge"
              >
                {referralCode}
              </span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-700" data-testid="referral-url-text">
              {referralUrl}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleCopy}
            className="h-8 border-slate-300 bg-white text-xs font-semibold text-[#17223B] hover:bg-slate-50"
            data-testid="copy-referral-link-btn"
          >
            {copied ? <Check className="mr-1.5 h-3.5 w-3.5 text-[#046C4E]" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
            {copied ? "Tersalin" : "Salin Link"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleShareWa}
            className="h-8 bg-[#046C4E] text-xs font-semibold text-white hover:bg-[#03543F]"
            data-testid="share-referral-wa-btn"
          >
            <Share2 className="mr-1.5 h-3.5 w-3.5" />
            Bagikan WA
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-xl border border-[#17223B]/10 bg-white p-5 shadow-xs"
      data-testid="referral-link-card"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-[#17223B]/10 bg-[#F6F5F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#17223B]">
              Otomatis Masuk Kategori &ldquo;Leads Tertarik&rdquo;
            </span>
            <span
              className="rounded-md bg-[#351080]/[0.08] px-2 py-0.5 font-mono text-xs font-bold text-[#351080]"
              data-testid="referral-code-badge"
            >
              Kode: {referralCode}
            </span>
          </div>
          <h3 className="font-display text-base font-bold text-[#17223B]">
            Tautan Khusus (Referral Link) Landing Page Anda
          </h3>
          <p className="text-xs text-slate-600">
            Bagikan tautan ini ke calon nasabah atau media sosial. Setiap calon debitur yang mendaftar akan otomatis ter-mapping langsung ke akun Anda sebagai <b>Leads Tertarik</b>.
          </p>
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 bg-[#F6F5F2] px-3 py-2">
            <Link2 className="h-4 w-4 shrink-0 text-[#351080]" />
            <input
              type="text"
              readOnly
              value={referralUrl}
              onFocus={(e) => e.target.select()}
              aria-label="Tautan Referral Landing Page"
              data-testid="referral-url-input"
              className="w-full min-w-0 bg-transparent font-mono text-xs font-semibold text-[#17223B] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            className="h-10 border-slate-300 bg-white text-xs font-semibold text-[#17223B] hover:bg-slate-50"
            data-testid="copy-referral-link-btn"
          >
            {copied ? <Check className="mr-2 h-4 w-4 text-[#046C4E]" /> : <Copy className="mr-2 h-4 w-4" />}
            {copied ? "Link Tersalin!" : "Salin Link Referral"}
          </Button>
          <Button
            type="button"
            onClick={handleShareWa}
            className="h-10 bg-[#046C4E] text-xs font-semibold text-white hover:bg-[#03543F]"
            data-testid="share-referral-wa-btn"
          >
            <Share2 className="mr-2 h-4 w-4" />
            Bagikan ke WhatsApp
          </Button>
          {interestedCount !== null && (
            <Button
              asChild
              variant="outline"
              className="h-10 border-slate-300 bg-white text-xs font-semibold text-[#17223B] hover:bg-slate-50"
              data-testid="open-interested-leads-btn"
            >
              <Link to="/leads?status=tertarik">
                Leads Tertarik ({interestedCount})
                <ArrowUpRight className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
