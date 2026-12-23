import { useState, useEffect, useRef } from "react";
import { Download, CheckCircle2, ExternalLink, Lock, X, Share, PlusSquare } from "lucide-react";
import { usePwaInstall } from "../lib/pwa";
import { toast } from "sonner";

const PORTAL_SECURITY_PIN = "153363";

export default function InstallGate({ onBypass }) {
  const { env, promptNativeInstall } = usePwaInstall();
  const [installed, setInstalled] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showManual, setShowManual] = useState(false);

  // State PIN Pengaman Portal
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinValue, setPinValue] = useState("");
  const [pinError, setPinError] = useState("");
  const pinInputRef = useRef(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const handleInstalled = () => {
        setInstalled(true);
        setShowManual(false);
        toast.success("Aplikasi berhasil dipasang.");
      };
      window.addEventListener("appinstalled", handleInstalled);
      return () => window.removeEventListener("appinstalled", handleInstalled);
    }
  }, []);

  useEffect(() => {
    if (pinModalOpen) {
      setPinValue("");
      setPinError("");
      setTimeout(() => {
        pinInputRef.current?.focus();
      }, 80);
    }
  }, [pinModalOpen]);

  const handleInstallClick = async () => {
    if (env.isIos) {
      setShowManual(true);
      return;
    }

    setInstalling(true);
    setShowManual(false);
    try {
      const res = await promptNativeInstall();
      if (res?.outcome === "accepted") {
        setInstalled(true);
        toast.success("Aplikasi berhasil dipasang di layar utama.");
        return;
      }
      if (res?.outcome === "unavailable" || res?.outcome === "ios") {
        setShowManual(true);
      }
    } catch (err) {
      console.error(err);
      setShowManual(true);
    } finally {
      setInstalling(false);
    }
  };

  const executeBypass = () => {
    sessionStorage.setItem("lp_bypass_pwa", "1");
    if (onBypass) {
      onBypass();
    } else {
      window.location.href = "/login";
    }
  };

  const handlePinChange = (e) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 6);
    setPinValue(val);
    if (pinError) setPinError("");

    // Otomatis buka jika 6 digit sesuai PIN 153363
    if (val.length === 6) {
      if (val === PORTAL_SECURITY_PIN) {
        toast.success("Akses portal dibuka.");
        executeBypass();
      } else {
        setPinError("Kode PIN pengaman tidak valid.");
        setTimeout(() => setPinValue(""), 250);
      }
    }
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinValue === PORTAL_SECURITY_PIN) {
      toast.success("Akses portal dibuka.");
      executeBypass();
    } else {
      setPinError("Kode PIN pengaman tidak valid.");
      setPinValue("");
      pinInputRef.current?.focus();
    }
  };

  const needsChromeSwitch =
    env.isAndroid && (env.isInAppWebView || env.isOemBrowser || !env.isRecommendedChromium);

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-[#17223B] flex flex-col justify-between p-6 sm:p-8">
      {/* Spacer atas */}
      <div className="w-full max-w-sm mx-auto" />

      {/* Kontainer Utama */}
      <div className="w-full max-w-sm mx-auto my-auto rounded-2xl border border-[#17223B]/10 bg-white p-6 sm:p-8 text-center shadow-xs">
        {/* App Icon */}
        <div className="flex justify-center mb-5">
          <div className="p-2 rounded-2xl bg-white border border-[#17223B]/10">
            <img
              src="/brand/pwa-192x192.png"
              alt="Layanan Pensiunan"
              className="h-16 w-16 rounded-xl object-contain"
            />
          </div>
        </div>

        {/* Judul */}
        <div className="mb-7">
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#17223B]">
            Layanan Pensiunan
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Pasang aplikasi di layar utama ponsel untuk akses cepat.
          </p>
        </div>

        {/* Tombol Aksi */}
        {installed ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <div className="inline-flex p-2 rounded-full bg-emerald-100 text-[#046C4E] mb-2">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-[#046C4E]">Aplikasi Sudah Terpasang</p>
            <p className="mt-1 text-xs text-slate-700">
              Silakan buka melalui ikon di layar utama ponsel Anda.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {needsChromeSwitch ? (
              <div className="rounded-xl border border-[#17223B]/12 bg-[#F6F5F2] p-4 text-xs text-slate-700 space-y-3">
                <p>
                  Untuk memasang aplikasi, silakan buka melalui <b>Google Chrome</b>.
                </p>
                {env.chromeIntentUrl && (
                  <a
                    href={env.chromeIntentUrl}
                    className="flex items-center justify-center gap-2 w-full min-h-[44px] py-3 rounded-xl bg-[#351080] hover:bg-[#270B61] text-white font-semibold transition"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Buka di Google Chrome</span>
                  </a>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleInstallClick}
                disabled={installing}
                data-testid="install-gate-btn"
                className="w-full min-h-[44px] flex items-center justify-center gap-2.5 rounded-xl bg-[#351080] hover:bg-[#270B61] active:scale-[0.99] py-3 px-4 text-sm font-semibold text-white transition disabled:opacity-70"
              >
                <Download className="h-4 w-4" />
                <span>{installing ? "Menyiapkan Pemasangan..." : "Pasang Aplikasi"}</span>
              </button>
            )}

            {/* Panduan Visual Khusus iPhone (iOS) */}
            {showManual && env.isIos && (
              <div className="rounded-xl border border-[#17223B]/12 bg-[#F6F5F2] p-4 text-left text-xs text-slate-700 space-y-2.5">
                <p className="font-semibold text-[#17223B] text-center pb-1">
                  Cara Pasang di iPhone / iPad
                </p>
                <div className="flex items-center gap-3 rounded-lg border border-[#17223B]/10 bg-white p-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#351080]">
                    <Share className="h-4 w-4" />
                  </div>
                  <span>
                    1. Ketuk tombol <b>Share / Bagikan</b> di bilah bawah Safari (atau kanan atas Chrome).
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-[#17223B]/10 bg-white p-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#351080]">
                    <PlusSquare className="h-4 w-4" />
                  </div>
                  <span>
                    2. Pilih <b>Tambahkan ke Layar Utama</b> (<i>Add to Home Screen</i>), lalu ketuk <b>Tambah</b>.
                  </span>
                </div>
              </div>
            )}

            {/* Panduan Fallback Android */}
            {showManual && !env.isIos && !needsChromeSwitch && (
              <p className="text-xs text-slate-600 pt-2 leading-relaxed">
                Jika aplikasi sudah terpasang, buka langsung dari layar utama ponsel. Atau ketuk menu (<b>⋮</b>) di kanan atas browser lalu pilih <b>Instal aplikasi</b>.
              </p>
            )}
          </div>
        )}

        {/* Tautan Masuk ke Portal dengan Proteksi PIN */}
        <div className="mt-6 border-t border-[#17223B]/10 pt-5">
          {!pinModalOpen ? (
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              data-testid="open-portal-pin-btn"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#351080] transition"
            >
              Masuk ke Portal
            </button>
          ) : (
            <form
              onSubmit={handlePinSubmit}
              className="mx-auto max-w-[280px] rounded-xl border border-[#17223B]/12 bg-[#F6F5F2] p-4 text-left"
              data-testid="portal-pin-form"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17223B]">
                  <Lock className="h-3.5 w-3.5 text-[#351080]" />
                  <span>PIN Pengaman Portal</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="rounded p-1 text-slate-600 hover:bg-white hover:text-[#17223B]"
                  aria-label="Tutup"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <input
                ref={pinInputRef}
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={pinValue}
                onChange={handlePinChange}
                placeholder="6 digit PIN"
                data-testid="portal-pin-input"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center text-base font-bold tracking-[0.35em] text-[#17223B] placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-500 focus:border-[#351080] focus:outline-none focus:ring-1 focus:ring-[#351080]"
              />

              {pinError && (
                <p className="mt-2 text-center text-xs font-medium text-red-700" data-testid="portal-pin-error">
                  {pinError}
                </p>
              )}

              <button
                type="submit"
                data-testid="portal-pin-submit"
                className="mt-3 w-full min-h-[44px] rounded-lg bg-[#351080] hover:bg-[#270B61] py-2 text-sm font-semibold text-white transition"
              >
                Buka Portal
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Spacer Bawah */}
      <div className="w-full max-w-sm mx-auto text-center text-xs text-slate-600 pt-6">
        <p>© Layanan Pensiunan</p>
      </div>
    </div>
  );
}
