import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  UserX,
  PhoneCall,
  BadgeCheck,
  Calculator,
  CalendarClock,
  ArrowUpRight,
  Upload,
  Plus,
  Inbox,
  TrendingUp,
  Wallet,
  DollarSign,
  Award,
  Building,
  Target,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  ClipboardList
} from "lucide-react";
import { api } from "../lib/api";
import { formatLeadContactInline, resolveLeadCityLabel } from "../components/leads/LeadContactDisplay";
import ReferralLinkCard from "../components/leads/ReferralLinkCard";
import { useAuth } from "../context/AuthContext";
import { isAdmin, isPortalAdmin, fmtDateTime, fmtDate, rp } from "../lib/format";
import { PageHeader, CtaButton, Empty, StatusBadge, DashboardSkeleton } from "../components/common";
import { Button } from "../components/ui/button";

const Panel = ({ title, subtitle, action, children, className = "", testid }) => (
  <section className={`rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm ${className}`} data-testid={testid}>
    <div className="mb-4 sm:mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-display text-base font-bold text-[#17223B]">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
    <div className="w-full min-w-0">{children}</div>
  </section>
);

const FinancialTrendChart = lazy(() => import("../components/dashboard/FinancialTrendChart"));

function ChartSkeleton() {
  return <div className="h-[270px] sm:h-[300px] w-full rounded-xl lp-skeleton" aria-label="Memuat grafik keuangan" />;
}

function AdminDashboard({ d, user }) {
  const isCentral = ["super_admin", "admin_ops"].includes(user?.role);
  const isSalesManager = user?.role === "sales_manager";
  const isBranchAdmin = user?.role === "admin_branch";
  const s = d.by_status || { baru: 0, tertarik: 0, follow_up: 0, proses: 0, berhasil: 0, gagal: 0 };
  const fin = d.financials || {
    monthly_target: 5000000000,
    target_progress_pct: 7.1,
    remaining_target: 4644100000,
    pipeline_target_coverage_pct: 20.6,
    total_booking_volume: 0,
    est_gross_revenue: 0,
    total_paid_incentives: 0,
    net_company_profit: 0,
    pipeline_value: 0,
    booking_count: 0,
    pending_claims_count: 0
  };

  const progressPct = Math.min(100, Math.max(1, fin.target_progress_pct || ((fin.total_booking_volume / (fin.monthly_target || 5000000000)) * 100)));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          isSalesManager
            ? `Command Center Sales Manager • ${user?.branch || ""}`
            : isBranchAdmin
              ? `Command Center Cabang • ${user?.branch || ""}`
              : "Command Center Eksekutif"
        }
        title={
          isSalesManager
            ? "Dashboard Pencapaian Tim Marketing"
            : isBranchAdmin
              ? `Kinerja Operasional Cabang ${user?.branch || ""}`
              : "Kinerja Finansial & Realisasi Bisnis"
        }
        desc={
          isSalesManager
            ? `Pantau realisasi booking, pipeline pengajuan bank, rasio konversi, dan produktivitas tim marketing binaan Anda (${user?.name}) di cabang ${user?.branch}.`
            : isBranchAdmin
              ? "Pantau realisasi pencairan cabang, pipeline pengajuan di bank, dan produktivitas seluruh tim Sales Manager & Marketing di cabang Anda."
              : "Pantau pencapaian omzet bulanan, profitabilitas margin perusahaan, insentif marketing PAID, dan akuntabilitas tim."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isPortalAdmin(user) && (
              <Button asChild variant="outline" className="border-[#351080]/30 bg-[#351080]/[0.05] text-[#351080] hover:bg-[#351080]/10 font-semibold" data-testid="quick-admin-report-button">
                <Link to="/laporan-admin">
                  <ClipboardList className="mr-2 h-4 w-4" />
                  Daily Report Admin
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" className="border-slate-300 text-slate-700 hover:bg-slate-50" data-testid="quick-import-button">
              <Link to="/impor">
                <Upload className="mr-2 h-4 w-4" />
                Impor Data Leads
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-emerald-300 bg-emerald-50/50 text-[#078D67] hover:bg-emerald-100/50" data-testid="quick-claims-button">
              <Link to="/klaim">
                <Award className="mr-2 h-4 w-4" />
                Klaim Insentif {fin.pending_claims_count > 0 && `(${fin.pending_claims_count})`}
              </Link>
            </Button>
            <CtaButton asChild data-testid="quick-calc-button">
              <Link to="/kalkulator">
                <Calculator className="mr-2 h-4 w-4" />
                Buat Simulasi Baru
              </Link>
            </CtaButton>
          </div>
        }
      />

      {isSalesManager && (
        <ReferralLinkCard
          user={{ ...user, referral_code: user?.referral_code || d.referral_code }}
          interestedCount={s.tertarik || 0}
        />
      )}

      {/* =========================================================================
          TIER 1: EXECUTIVE REVENUE & PROFIT COMMAND (HERO BANNER)
          Designed specifically for corporate executives with Rp 5 Miliar / month benchmark
      ========================================================================= */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#17223B] via-[#1A2644] to-[#0D1527] p-6 sm:p-8 text-white shadow-xl border border-slate-700/60" data-testid="executive-hero">
        {/* Decorative background glows */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#078D67]/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-[#5720B8]/20 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300 border border-emerald-500/30">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                {isSalesManager ? "PENCAPAIAN TIM MARKETING SAYA" : `TARGET OMSET BULANAN: ${rp(fin.monthly_target || 5000000000)} (Rp 5 Miliar)`}
              </span>
              <span className="text-xs text-slate-300">
                Bulan Berjalan ({fin.booking_count || 0} Akad Selesai)
              </span>
            </div>

            <div className="mt-4">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                {isSalesManager ? "Realisasi Pencairan Tim Saya (Booking/Live)" : "Realisasi Pencairan (Booking/Live)"}
              </span>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight lp-num" data-testid="hero-booking-volume">
                  {rp(fin.total_booking_volume)}
                </h1>
                <span className="text-sm font-semibold text-emerald-400 bg-emerald-950/80 border border-emerald-500/40 px-2.5 py-1 rounded-lg">
                  {progressPct.toFixed(1)}% dari Target
                </span>
              </div>
            </div>

            {/* Target Progress Bar */}
            <div className="mt-4 space-y-1.5">
              <div className="h-2.5 w-full rounded-full bg-slate-800/80 overflow-hidden border border-slate-700/60 p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-300 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                <span>Rp 0</span>
                <span>Sisa menuju target: <b className="text-slate-200">{rp(fin.remaining_target || Math.max(0, 5000000000 - fin.total_booking_volume))}</b></span>
                <span>Rp 5 Miliar</span>
              </div>
            </div>
          </div>

          {/* Pipeline Coverage Highlight Badge */}
          <div className="lg:w-80 rounded-xl bg-white/5 border border-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-semibold text-slate-200">
                {isSalesManager ? "Pipeline Tim Sedang Proses Bank" : "Pipeline Sedang Proses Bank"}
              </span>
              <span className="text-emerald-400 font-bold">{fin.pipeline_target_coverage_pct || 0}% Target</span>
            </div>
            <p className="mt-2 text-xl sm:text-2xl font-bold text-white lp-num">
              {rp(fin.pipeline_value)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {s.proses || 0} pengajuan aktif di verifikasi bank mitra.
            </p>
          </div>
        </div>

        {/* 3 Pillar Cards: Financial Breakdown for Central vs Team Operational Summary for SM/Branch */}
        {isCentral ? (
          <div className="relative z-10 mt-6 pt-6 border-t border-slate-700/60 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Gross Revenue (Fee 4%)
              </span>
              <p className="mt-1 text-xl font-bold text-white lp-num">
                {rp(fin.est_gross_revenue)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Estimasi imbal jasa bruto dari mitra bank
              </p>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Insentif Marketing (PAID)
              </span>
              <p className="mt-1 text-xl font-bold text-amber-400 lp-num">
                {rp(fin.total_paid_incentives)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Klaim insentif yang telah disetujui & dicairkan
              </p>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Laba Bersih Operasional
                </span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  50% Net Margin
                </span>
              </div>
              <p className="mt-1 text-xl font-bold text-emerald-400 lp-num">
                {rp(fin.net_company_profit)}
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">
                Gross Fee dikurangi Insentif Marketing
              </p>
            </div>
          </div>
        ) : (
          <div className="relative z-10 mt-6 pt-6 border-t border-slate-700/60 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                {isSalesManager ? "Insentif Tim Saya (PAID)" : "Insentif Cabang (PAID)"}
              </span>
              <p className="mt-1 text-xl font-bold text-amber-400 lp-num">
                {rp(fin.total_paid_incentives)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Total insentif marketing yang telah dicairkan
              </p>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                {isSalesManager ? "Anggota Tim Marketing Saya" : "Petugas Marketing Cabang"}
              </span>
              <p className="mt-1 text-xl font-bold text-white lp-num">
                {d.team_summary?.marketing_count ?? d.marketing_leaderboard?.length ?? 0} Marketing
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {isSalesManager ? `Di bawah supervisi ${user?.name}` : `Aktif beroperasi di cabang ${user?.branch}`}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                {isSalesManager ? "Antrean Leads Tim Saya" : "Leads Cabang Belum Ditugaskan"}
              </span>
              <p className="mt-1 text-xl font-bold text-emerald-400 lp-num">
                {d.team_summary?.sm_queue_leads ?? d.unassigned ?? 0} Leads
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">
                Siap didistribusikan kepada anggota tim marketing
              </p>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          TIER 2: OPERATIONAL THROUGHPUT & CONVERSION PULSE (4 BALANCED CARDS)
      ========================================================================= */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Pipeline Aktif di Bank</span>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
              <Building className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 lp-num">
            {rp(fin.pipeline_value)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {s.proses} berkas pengajuan dalam tahapan bank
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Rasio Konversi Closing</span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <BadgeCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-[#078D67] lp-num">
            {d.total_leads > 0 ? ((s.berhasil / d.total_leads) * 100).toFixed(0) : 0}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {s.berhasil} dari {d.total_leads} leads tembus booking cair
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isSalesManager ? "Leads Tim Saya" : "Database Leads"}
            </span>
            <div className="rounded-lg bg-purple-50 p-2 text-[#5720B8]">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 lp-num">
            {d.total_leads} Leads
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {d.unassigned > 0 ? `${d.unassigned} belum ditugaskan ke marketing` : "Semua leads telah ditugaskan"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Simulasi Dibuat</span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600">
              <Calculator className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold text-slate-900 lp-num">
            {d.total_simulations} Hitungan
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mitra BSI, AMS2, Capital & Mestika
          </p>
        </div>
      </div>

      {/* =========================================================================
          TIER 3: CHARTS & STRATEGIC PORTFOLIO DISTRIBUTION
      ========================================================================= */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          title="Tren Realisasi Omzet vs Insentif (6 Bulan)"
          subtitle={
            isCentral
              ? "Evaluasi perbandingan pertumbuhan volume pembiayaan, fee kotor perusahaan, dan insentif terbayar."
              : "Evaluasi perbandingan pertumbuhan realisasi booking dan insentif marketing yang telah terbayar."
          }
          className="lg:col-span-2"
          testid="financial-trend-chart"
        >
          <Suspense fallback={<ChartSkeleton />}>
            <FinancialTrendChart data={d.financial_trend} showGrossFee={isCentral} />
          </Suspense>
        </Panel>

        <Panel
          title="Portofolio Mitra Bank"
          subtitle="Distribusi pencairan kredit berdasarkan bank rekanan."
          testid="bank-breakdown-panel"
        >
          {d.bank_breakdown?.length ? (
            <div className="space-y-4">
              {d.bank_breakdown.map((b) => {
                const share = fin.total_booking_volume > 0 ? Math.round((b.volume / fin.total_booking_volume) * 100) : 0;
                return (
                  <div key={b.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 truncate max-w-[180px]" title={b.name}>{b.name}</span>
                      <span className="font-bold text-[#078D67] lp-num">{rp(b.volume)}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#078D67]" style={{ width: `${share}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{b.count} berkas disetujui</span>
                      <span>{share}% portofolio</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty text="Belum ada data pencairan bank mitra" />
          )}

          {d.branch_breakdown?.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-700 block mb-2.5">Pencairan per Cabang:</span>
              <div className="space-y-2">
                {d.branch_breakdown.map((br) => (
                  <div key={br.branch} className="flex items-center justify-between text-xs rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                    <span className="font-semibold text-slate-800">{br.branch}</span>
                    <span className="font-bold text-slate-900 lp-num">{rp(br.volume)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* =========================================================================
          TIER 4: LEADERBOARD KINERJA MARKETING ("SIAPA YANG BENERAN KERJA")
      ========================================================================= */}
      <Panel
        title={
          isSalesManager
            ? `Papan Peringkat Tim Marketing Saya (${user?.name})`
            : "Papan Peringkat Akuntabilitas Marketing"
        }
        subtitle={
          isSalesManager
            ? "Evaluasi eksklusif produktivitas anggota tim marketing di bawah binaan Anda berdasarkan omzet booking riil dan konversi closing."
            : "Evaluasi produktivitas tim marketing berdasarkan omzet booking riil, rasio konversi closing, dan insentif terbayar."
        }
        action={
          <Link to="/pengguna" className="text-xs font-semibold text-[#5720B8] hover:underline flex items-center gap-1">
            Lihat Daftar Petugas <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
        testid="marketing-leaderboard-panel"
      >
        {d.marketing_leaderboard?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 pr-3">Petugas Marketing</th>
                  <th className="py-3 px-3">Cabang</th>
                  <th className="py-3 px-3 text-center">Leads / Sim</th>
                  <th className="py-3 px-3 text-right">Realisasi Booking</th>
                  <th className="py-3 px-3 text-right">Insentif PAID</th>
                  <th className="py-3 px-3 text-center">Rasio Closing</th>
                  <th className="py-3 pl-3 text-center">Status Produktivitas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.marketing_leaderboard.map((m, idx) => {
                  const badgeStyles = {
                    emerald: "bg-emerald-100 text-emerald-800 border-emerald-300",
                    royal: "bg-purple-100 text-[#351080] border-purple-200",
                    slate: "bg-slate-100 text-slate-700 border-slate-200",
                    amber: "bg-amber-100 text-amber-800 border-amber-300"
                  };
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 pr-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            idx === 0 ? "bg-amber-400 text-amber-950 font-black shadow-sm" : idx === 1 ? "bg-slate-200 text-slate-800" : idx === 2 ? "bg-amber-700/20 text-amber-800" : "bg-slate-100 text-slate-600"
                          }`}>
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-[#17223B] block">{m.name}</span>
                            <span className="text-[10px] text-slate-400">
                              {m.aktivitas_7h} aktivitas 7 hari
                              {!isSalesManager && m.manager_name ? ` • SM: ${m.manager_name}` : ""}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600 font-medium">{m.branch}</td>
                      <td className="py-3.5 px-3 text-center text-slate-600 lp-num">
                        <b className="text-slate-900">{m.assigned}</b> <span className="text-slate-400">/</span> {m.simulasi}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-[#078D67] lp-num">
                        {m.booking_volume > 0 ? (
                          <>
                            <span className="text-sm">{rp(m.booking_volume)}</span>
                            <span className="block text-[10px] text-slate-400 font-normal">{m.booking_count} berkas cair</span>
                          </>
                        ) : (
                          <span className="text-slate-400 font-normal">Rp 0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-[#5720B8] lp-num">
                        {m.paid_incentives > 0 ? (
                          <span className="text-sm">{rp(m.paid_incentives)}</span>
                        ) : (
                          <span className="text-slate-400 font-normal">Rp 0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-800 lp-num">
                        {m.conversion_rate}%
                      </td>
                      <td className="py-3.5 pl-3 text-center">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeStyles[m.status_tone] || badgeStyles.slate}`}>
                          {m.status_label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Belum ada data kinerja marketing" />
        )}
      </Panel>

      {/* =========================================================================
          TIER 5: RECENT AUDIT & IMPORTS
      ========================================================================= */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Impor Database Terbaru"
          action={
            <Link to="/impor" className="text-xs font-semibold text-[#5720B8] hover:underline">
              Lihat semua
            </Link>
          }
          testid="recent-imports-panel"
        >
          {d.recent_imports?.length ? (
            <ul className="divide-y divide-slate-100">
              {d.recent_imports.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-3 text-sm">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-slate-900">{i.filename}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{i.user_name} • {fmtDateTime(i.created_at)}</p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-[#078D67] bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-100">
                    +{i.inserted} leads
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text="Belum ada impor data" />
          )}
        </Panel>

        <Panel
          title="Aktivitas Terakhir Operasional"
          action={
            isCentral ? (
              <Link to="/audit" className="text-xs font-semibold text-[#5720B8] hover:underline">
                Buka Audit Log
              </Link>
            ) : null
          }
          testid="recent-activity-panel"
        >
          <ul className="divide-y divide-slate-100">
            {d.recent_activity?.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-[#17223B]">
                    {a.user_name} <span className="font-normal text-slate-500">— {a.action?.replaceAll("_", " ")}</span>
                  </p>
                  <p className="truncate text-xs text-slate-500 mt-0.5">{a.detail}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function MarketingDashboard({ d, user }) {
  const s = d.by_status || { baru: 0, tertarik: 0, follow_up: 0, proses: 0, berhasil: 0, gagal: 0 };
  const fin = d.financials || { total_booking_volume: 0, total_paid_incentives: 0, pipeline_value: 0 };
  const draftSims = Number(d.draft_simulations_count || 0);
  const draftApps = Number(d.draft_applications_count || 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dashboard Marketing"
        title={`Selamat bekerja, ${user.name.split(" ")[0]}`}
        desc="Leads yang ditugaskan kepada Anda, tautan referral khusus, realisasi pencairan akad, dan jadwal tindak lanjut hari ini."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="border-[#351080]/30 bg-white text-[#351080] hover:bg-[#351080]/5" data-testid="quick-request-leads-button">
              <Link to="/permintaan-data">
                <Inbox className="mr-2 h-4 w-4" />
                Permintaan Data Marketing
              </Link>
            </Button>
            <CtaButton asChild data-testid="quick-calc-button">
              <Link to="/kalkulator">
                <Plus className="mr-2 h-4 w-4" />
                Buat Simulasi
              </Link>
            </CtaButton>
          </div>
        }
      />

      <ReferralLinkCard
        user={{ ...user, referral_code: user?.referral_code || d.referral_code }}
        interestedCount={s.tertarik || 0}
      />

      {(draftSims > 0 || draftApps > 0) && (
        <div
          className="flex flex-col gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
          data-testid="marketing-draft-reminder"
        >
          <div>
            <p className="font-bold">Progres Tersimpan Sementara (Draft)</p>
            <p className="mt-0.5 text-amber-800">
              Anda memiliki{" "}
              {draftSims > 0 && <b>{draftSims} Draft Simulasi</b>}
              {draftSims > 0 && draftApps > 0 ? " dan " : ""}
              {draftApps > 0 && <b>{draftApps} Draft Pengajuan Berkas</b>} yang dapat dilanjutkan kapan saja.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {draftSims > 0 && (
              <Button asChild size="sm" variant="outline" className="h-8 border-amber-300 bg-white text-xs font-bold text-amber-900">
                <Link to="/simulasi?status=draft">Lanjutkan Draft Simulasi</Link>
              </Button>
            )}
            {draftApps > 0 && (
              <Button asChild size="sm" className="h-8 bg-[#351080] text-xs font-bold text-white hover:bg-[#280b63]">
                <Link to="/progress?stage=draft">Lanjutkan Draft Pengajuan</Link>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Mini Financial Row for Marketer */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Total Booking Cair Saya</span>
          <p className="mt-2 text-2xl font-bold text-emerald-950 lp-num">{rp(fin.total_booking_volume)}</p>
          <p className="mt-1 text-xs text-emerald-700">Realisasi Akad Pembiayaan</p>
        </div>

        <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#351080]">Insentif Saya Terbayar (PAID)</span>
          <p className="mt-2 text-2xl font-bold text-[#351080] lp-num">{rp(fin.total_paid_incentives)}</p>
          <p className="mt-1 text-xs text-[#5720B8]">Dana Insentif Sudah Diterima</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-800">Potensi Pipeline Saya</span>
          <p className="mt-2 text-2xl font-bold text-amber-950 lp-num">{rp(fin.pipeline_value)}</p>
          <p className="mt-1 text-xs text-amber-700">Sedang Diproses di Bank Mitra</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Leads Saya</p>
          <p className="text-xl font-bold text-slate-900 lp-num mt-1">{d.total_leads}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Leads Baru</p>
          <p className="text-xl font-bold text-[#5720B8] lp-num mt-1">{s.baru}</p>
        </div>
        <Link
          to="/leads?status=tertarik"
          className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 shadow-sm transition hover:border-sky-300 hover:bg-sky-50"
          data-testid="kpi-leads-tertarik"
        >
          <p className="text-xs text-sky-800 font-semibold">Leads Tertarik</p>
          <p className="text-xl font-bold text-sky-900 lp-num mt-1">{s.tertarik || 0}</p>
        </Link>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Follow-up Hari Ini</p>
          <p className="text-xl font-bold text-amber-600 lp-num mt-1">{d.follow_up_today}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Dalam Proses</p>
          <p className="text-xl font-bold text-slate-900 lp-num mt-1">{s.follow_up + s.proses}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Berhasil</p>
          <p className="text-xl font-bold text-[#078D67] lp-num mt-1">{s.berhasil}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          title="Follow-up Hari Ini"
          className="xl:col-span-2"
          action={
            <Link to="/leads?follow_up=today" className="text-xs font-semibold text-[#5720B8] hover:underline">
              Buka di Leads
            </Link>
          }
          testid="today-followups-panel"
        >
          {d.today_leads?.length ? (
            <ul className="divide-y divide-slate-100">
              {d.today_leads.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-900">{l.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatLeadContactInline(l)}
                      {resolveLeadCityLabel(l) ? ` • ${resolveLeadCityLabel(l)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={l.status} />
                    <Link
                      to={`/kalkulator?lead=${l.id}`}
                      className="text-[#F28A19] hover:text-[#d97706]"
                      aria-label="Simulasi"
                      data-testid={`today-simulate-${l.id}`}
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text="Tidak ada jadwal follow-up hari ini" />
          )}
        </Panel>

        <Panel title="Riwayat Aktivitas" testid="activity-history-panel">
          {d.recent_activity?.length ? (
            <ul className="space-y-4">
              {d.recent_activity.map((a) => (
                <li key={a.id} className="border-l-2 border-[#5720B8]/40 pl-3 text-sm">
                  <p className="font-medium text-[#17223B]">{a.lead_name}</p>
                  <p className="text-xs text-slate-500">{a.note}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{fmtDateTime(a.created_at)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty text="Belum ada aktivitas" />
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => {
    api.get("/dashboard").then((r) => setD(r.data));
  }, []);
  if (!d) return <DashboardSkeleton />;
  return isAdmin(user) ? <AdminDashboard d={d} user={user} /> : <MarketingDashboard d={d} user={user} />;
}
