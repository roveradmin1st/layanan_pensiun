import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, AlertCircle, Loader2, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { errMsg } from "../lib/api";
import { Logo, Copyright } from "../components/brand/Logo";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { CtaButton } from "../components/common";
import InstallAppButton from "../components/pwa/InstallAppButton";

export const AuthShell = ({ children }) => (
  <div className="grid min-h-screen grid-cols-1 overflow-x-clip bg-white lg:grid-cols-2">
    <div className="flex min-w-0 flex-col justify-between px-4 py-8 sm:px-10 sm:py-12 lg:px-16">
      <div className="mx-auto my-auto w-full min-w-0 max-w-[420px] lp-fade">{children}</div>
      <Copyright className="mt-8 pt-4" />
    </div>
    <div className="hidden lg:flex lg:flex-col lg:justify-between overflow-hidden border-l border-[#17223B]/10 bg-[#EFECE6] px-12 pt-10 pb-0 text-[#17223B] xl:px-16 xl:pt-12">
      <div className="space-y-6">
        <img
          src="/brand/logo-pt-ken.png"
          alt="PT Kolaborasi Ekosistem Nusantara (KEN)"
          data-testid="login-pt-ken-logo"
          className="h-14 w-auto object-contain object-left self-start xl:h-16"
          draggable={false}
        />
        <div className="max-w-md">
          <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-[#17223B] xl:text-[28px]">
            Portal Operasional Layanan Pensiunan
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
            Unit usaha utama PT Kolaborasi Ekosistem Nusantara untuk pengelolaan prospek, simulasi multi-mitra bank, dan verifikasi pengajuan cabang.
          </p>
        </div>
      </div>

      <div className="relative mt-6 flex flex-1 items-end justify-center min-h-[380px]">
        <img
          src="/brand/logo-mark-silhouette.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 w-[290px] select-none opacity-[0.07] xl:w-[330px]"
          draggable={false}
        />
        <img
          src="/brand/peni-salam.webp"
          alt="Peni — Pendamping Resmi Layanan Pensiunan PT Kolaborasi Ekosistem Nusantara"
          data-testid="login-peni-image"
          className="relative z-10 max-h-[420px] w-auto object-contain object-bottom drop-shadow-[0_14px_26px_rgba(23,34,59,0.10)] xl:max-h-[460px]"
          draggable={false}
        />
        <div className="absolute bottom-6 left-0 z-20 rounded-xl border border-[#17223B]/10 bg-white/95 px-4 py-2.5 shadow-xs">
          <p className="font-display text-xs font-bold text-[#17223B]">Peni — Pendamping Resmi</p>
          <p className="mt-0.5 text-[11px] font-medium text-[#046C4E]">PT Kolaborasi Ekosistem Nusantara</p>
        </div>
      </div>
    </div>
  </div>
);

export default function Login() {
  const { login, quickRole } = useAuth();
  const nav = useNavigate();
  const isDevOrDemo =
    import.meta.env.DEV &&
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      new URLSearchParams(window.location.search).get("demo") === "1");
  const [email, setEmail] = useState(() => (isDevOrDemo ? "superadmin@layananpensiunan.id" : ""));
  const [password, setPassword] = useState(() => (isDevOrDemo ? "Password123!" : ""));
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email, password);
      nav("/dashboard");
    } catch (err) {
      setError(errMsg(err, "Login gagal. Periksa koneksi atau kredensial Anda."));
    } finally {
      setBusy(false);
    }
  };

  const enterAsRole = async (role) => {
    setError("");
    setBusy(true);
    try {
      await quickRole(role);
      nav("/dashboard");
    } catch (err) {
      setError(errMsg(err, "Gagal mengalihkan peran simulasi."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="mb-6 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
        <Logo variant="horizontal" size="md" className="h-11 sm:h-14" data-testid="login-logo-horizontal" />
        <span className="h-6 w-px bg-slate-200 sm:h-7 lg:hidden" aria-hidden="true" />
        <img
          src="/brand/logo-pt-ken.png"
          alt="PT Kolaborasi Ekosistem Nusantara"
          className="h-7 w-auto object-contain sm:h-8 lg:hidden"
          draggable={false}
        />
      </div>

      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#17223B] sm:text-3xl">Masuk ke Portal</h1>
        <p className="mt-1.5 text-sm text-slate-600">Gunakan email dan kata sandi akun kerja Anda.</p>
      </div>

      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 sm:text-sm" data-testid="login-error">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-slate-700">Alamat Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 bg-white"
            data-testid="login-email-input"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-xs font-semibold text-slate-700">Kata Sandi</Label>
            <button
              type="button"
              onClick={() => nav("/lupa-sandi")}
              className="text-xs font-medium text-[#351080] hover:underline"
              data-testid="forgot-password-link"
            >
              Lupa kata sandi?
            </button>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 bg-white pr-11"
              data-testid="login-password-input"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-600 hover:text-[#17223B]"
              aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              data-testid="toggle-password-visibility"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <CtaButton type="submit" disabled={busy} className="h-11 w-full text-sm font-semibold shadow-sm" data-testid="login-submit-button">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Masuk ke Sistem"}
        </CtaButton>
      </form>

      <InstallAppButton variant="login" />

      {/* Panel simulasi hanya tersedia pada build pengembangan. */}
      {isDevOrDemo && (
        <div className="mt-6 rounded-xl border border-[#17223B]/10 bg-white p-4" data-testid="quick-role-panel">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-600" />
            <p className="text-xs font-semibold text-[#17223B]">Simulasi Akses Peran (Lokal)</p>
          </div>
          <p className="mt-1 text-xs text-slate-600">Pilih profil untuk menguji batasan hak akses:</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => enterAsRole("super_admin")}
              data-testid="quick-login-super-admin"
              className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F6F5F2] p-2.5 text-center transition hover:border-[#351080] hover:bg-white"
            >
              <span className="text-xs font-semibold text-[#17223B]">Super Admin</span>
              <span className="mt-0.5 text-[11px] text-slate-600">Akses penuh</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => enterAsRole("admin_ops")}
              data-testid="quick-login-admin-ops"
              className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F6F5F2] p-2.5 text-center transition hover:border-[#351080] hover:bg-white"
            >
              <span className="text-xs font-semibold text-[#17223B]">Admin Ops</span>
              <span className="mt-0.5 text-[11px] text-slate-600">Pusat</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => enterAsRole("admin_branch")}
              data-testid="quick-login-admin-branch"
              className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F6F5F2] p-2.5 text-center transition hover:border-[#351080] hover:bg-white"
            >
              <span className="text-xs font-semibold text-[#17223B]">Admin Cabang</span>
              <span className="mt-0.5 text-[11px] text-slate-600">Verifikasi cabang</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => enterAsRole("sales_manager")}
              data-testid="quick-login-sales-manager"
              className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F6F5F2] p-2.5 text-center transition hover:border-[#351080] hover:bg-white"
            >
              <span className="text-xs font-semibold text-[#17223B]">Sales Manager</span>
              <span className="mt-0.5 text-[11px] text-slate-600">Kelola tim</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => enterAsRole("marketing")}
              data-testid="quick-login-marketing"
              className="col-span-2 flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-[#F6F5F2] p-2.5 text-center transition hover:border-[#351080] hover:bg-white sm:col-span-1"
            >
              <span className="text-xs font-semibold text-[#17223B]">Marketing</span>
              <span className="mt-0.5 text-[11px] text-slate-600">Input pengajuan</span>
            </button>
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-[#046C4E]" />
            <span>Sesi HttpOnly terproteksi</span>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
