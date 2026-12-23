import { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calculator,
  ArrowUpRight,
  Upload,
  Plus,
  Inbox,
  Award,
  ChevronRight,
  ClipboardList
} from "lucide-react";
import { api } from "../lib/api";
import { formatLeadContactInline, resolveLeadCityLabel } from "../components/leads/LeadContactDisplay";
import ReferralLinkCard from "../components/leads/ReferralLinkCard";
import { useAuth } from "../context/AuthContext";
import { isAdmin, isPortalAdmin, fmtDateTime, rp } from "../lib/format";
import { PageHeader, CtaButton, Empty, StatusBadge, DashboardSkeleton } from "../components/common";
import { Button } from "../components/ui/button";

const Panel = ({ title, subtitle, action, children, className = "", testid }) => (
  <section className={`min-w-0 rounded-xl border border-[#17223B]/10 bg-white p-5 sm:p-6 shadow-xs ${className}`} data-testid={testid}>
    <div className="mb-4 sm:mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="font-display text-base font-bold text-[#17223B]">{title}</h2>
        {subtitle && <p className="text-xs text-slate-600 mt-0.5">{subtitle}</p>}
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
    monthly_target: isSalesManager ? 500000000 : 5000000000,
    target_progress_pct: 0,
    remaining_target: isSalesManager ? 500000000 : 5000000000,
    pipeline_target_coverage_pct: 0,
    total_booking_volume: 0,
    est_gross_revenue: 0,
    total_paid_incentives: 0,
    net_company_profit: 0,
    pipeline_value: 0,
    booking_count: 0,
    pending_claims_count: 0
  };

  const monthlyTarget = Number(fin.monthly_target || (isSalesManager ? 500000000 : 5000000000));
  const totalBooking = Number(fin.total_booking_volume || 0);
  const remainingTarget =
    fin.remaining_target != null ? Number(fin.remaining_target) : Math.max(0, monthlyTarget - totalBooking);
  const progressPct = Math.min(
    100,
    Math.max(0, fin.target_progress_pct ?? (monthlyTarget > 0 ? (totalBooking / monthlyTarget) * 100 : 0))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          isSalesManager
            ? "Pencapaian Tim Marketing"
            : isBranchAdmin
              ? `Kinerja Cabang ${user?.branch || ""}`
              : "Ringkasan Kinerja & Realisasi"
        }
        desc={
          isSalesManager
            ? `Realisasi booking, pipeline pengajuan, dan konversi tim marketing binaan ${user?.name} di cabang ${user?.branch}.`
            : isBranchAdmin
              ? "Realisasi pencairan, pengajuan aktif di bank mitra, dan kinerja tim cabang Anda."
              : "Pantau realisasi bulanan, margin bersih, insentif terbayar, dan kinerja tim marketing."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isPortalAdmin(user) && (
              <Button asChild variant="outline" className="border-slate-300 bg-white text-[#17223B] hover:bg-slate-50 font-medium" data-testid="quick-admin-report-button">
                <Link to="/laporan-admin">
                  <ClipboardList className="mr-2 h-4 w-4" />
                  Daily Report Admin
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" className="border-slate-300 bg-white text-[#17223B] hover:bg-slate-50 font-medium" data-testid="quick-import-button">
              <Link to="/impor">
                <Upload className="mr-2 h-4 w-4" />
                Impor Data Leads
              </Link>
            </Button>
            <Button asChild variant="outline" className="border-slate-300 bg-white text-[#17223B] hover:bg-slate-50 font-medium" data-testid="quick-claims-button">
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

      {/* Executive Revenue Ledger */}
      <section className="rounded-2xl border border-[#17223B]/10 bg-white overflow-hidden shadow-xs" data-testid="executive-hero">
        <div className="h-1 w-full bg-[#351080]" />

        <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-slate-200/80">
          <div className="lg:col-span-8 p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-sm font-medium text-slate-600">
                {isSalesManager ? "Realisasi Pencairan Tim Bulan Ini" : "Realisasi Pencairan Bulan Ini"}
              </span>
              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                {fin.booking_count || 0} akad selesai
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#17223B] lp-num" data-testid="hero-booking-volume">
                {rp(totalBooking)}
              </p>
              <span className="rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#046C4E] lp-num">
                {progressPct.toFixed(1)}% dari target
              </span>
            </div>

            <div className="mt-5 space-y-2">
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#351080] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 lp-num">
                <span>Rp0</span>
                <span>Sisa target: <b className="text-[#17223B]">{rp(remainingTarget)}</b></span>
                <span>{rp(monthlyTarget)}</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#FAF9F7] p-5 sm:p-7 flex flex-col justify-center border-t border-slate-200/80 lg:border-t-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-600">
                {isSalesManager ? "Pipeline Tim di Bank" : "Pipeline Proses Bank"}
              </span>
              <span className="font-semibold text-[#046C4E] lp-num">
                {fin.pipeline_target_coverage_pct || 0}% target
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">
              {rp(fin.pipeline_value)}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {s.proses || 0} pengajuan sedang dalam verifikasi bank mitra.
            </p>
          </div>
        </div>

        {/* 3-Column Financial/Team Breakdown Strip */}
        {isCentral ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border-t border-slate-200/80 bg-[#FAF9F7]/60">
            <div className="p-4 sm:px-7 sm:py-5">
              <span className="text-xs font-medium text-slate-600">
                Gross Revenue (Fee 4%)
              </span>
              <p className="mt-1 font-display text-lg font-bold text-[#17223B] lp-num">
                {rp(fin.est_gross_revenue)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Estimasi imbal jasa bruto dari bank mitra
              </p>
            </div>

            <div className="p-4 sm:px-7 sm:py-5">
              <span className="text-xs font-medium text-slate-600">
                Insentif Marketing (PAID)
              </span>
              <p className="mt-1 font-display text-lg font-bold text-[#17223B] lp-num">
                {rp(fin.total_paid_incentives)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Klaim insentif yang sudah disetujui dan dibayar
              </p>
            </div>

            <div className="p-4 sm:px-7 sm:py-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Laba Bersih Operasional
                </span>
                <span className="text-xs font-semibold text-[#046C4E]">
                  50% net margin
                </span>
              </div>
              <p className="mt-1 font-display text-lg font-bold text-[#046C4E] lp-num">
                {rp(fin.net_company_profit)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Gross fee dikurangi insentif marketing
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 border-t border-slate-200/80 bg-[#FAF9F7]/60">
            <div className="p-4 sm:px-7 sm:py-5">
              <span className="text-xs font-medium text-slate-600">
                {isSalesManager ? "Insentif Tim Saya (PAID)" : "Insentif Cabang (PAID)"}
              </span>
              <p className="mt-1 font-display text-lg font-bold text-[#17223B] lp-num">
                {rp(fin.total_paid_incentives)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Total insentif marketing yang telah dibayar
              </p>
            </div>

            <div className="p-4 sm:px-7 sm:py-5">
              <span className="text-xs font-medium text-slate-600">
                {isSalesManager ? "Anggota Tim Marketing" : "Petugas Marketing Cabang"}
              </span>
              <p className="mt-1 font-display text-lg font-bold text-[#17223B] lp-num">
                {d.team_summary?.marketing_count ?? d.marketing_leaderboard?.length ?? 0} Marketing
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {isSalesManager ? `Di bawah supervisi ${user?.name}` : `Aktif beroperasi di cabang ${user?.branch}`}
              </p>
            </div>

            <div className="p-4 sm:px-7 sm:py-5">
              <span className="text-xs font-medium text-slate-600">
                {isSalesManager ? "Antrean Leads Tim" : "Leads Belum Ditugaskan"}
              </span>
              <p className="mt-1 font-display text-lg font-bold text-[#046C4E] lp-num">
                {d.team_summary?.sm_queue_leads ?? d.unassigned ?? 0} Leads
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Siap didistribusikan ke tim marketing
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Operational Throughput (4 Balanced Calm KPI Cards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="lp-card p-5">
          <p className="text-[13px] font-medium text-slate-600">Pipeline Aktif di Bank</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">
            {rp(fin.pipeline_value)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {s.proses} berkas dalam tahapan bank
          </p>
        </div>

        <div className="lp-card p-5">
          <p className="text-[13px] font-medium text-slate-600">Rasio Konversi Closing</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#046C4E] lp-num">
            {d.total_leads > 0 ? ((s.berhasil / d.total_leads) * 100).toFixed(0) : 0}%
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {s.berhasil} dari {d.total_leads} leads tembus cair
          </p>
        </div>

        <div className="lp-card p-5">
          <p className="text-[13px] font-medium text-slate-600">
            {isSalesManager ? "Leads Tim Saya" : "Database Leads"}
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">
            {d.total_leads} Leads
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {d.unassigned > 0 ? `${d.unassigned} belum ditugaskan ke marketing` : "Semua leads telah ditugaskan"}
          </p>
        </div>

        <div className="lp-card p-5">
          <p className="text-[13px] font-medium text-slate-600">Simulasi Dibuat</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">
            {d.total_simulations} Hitungan
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Total hitungan tersimpan lintas bank mitra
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
                const share = totalBooking > 0 ? Math.round((b.volume / totalBooking) * 100) : 0;
                return (
                  <div key={b.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#17223B] truncate max-w-[180px]" title={b.name}>{b.name}</span>
                      <span className="font-bold text-[#046C4E] lp-num">{rp(b.volume)}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#351080]" style={{ width: `${share}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>{b.count} berkas disetujui</span>
                      <span className="lp-num">{share}% portofolio</span>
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
            ? `Peringkat Tim Marketing Saya (${user?.name})`
            : "Peringkat Kinerja Marketing"
        }
        subtitle={
          isSalesManager
            ? "Ringkasan realisasi booking, konversi closing, dan aktivitas tim marketing binaan Anda."
            : "Ringkasan realisasi booking, rasio konversi closing, dan insentif terbayar per petugas."
        }
        action={
          <Link to="/pengguna" className="text-xs font-semibold text-[#351080] hover:underline flex items-center gap-1">
            Lihat Daftar Petugas <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
        testid="marketing-leaderboard-panel"
      >
        {d.marketing_leaderboard?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 font-semibold text-xs">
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
                    emerald: "bg-emerald-50 text-[#046C4E] border-emerald-200",
                    royal: "bg-purple-50 text-[#351080] border-purple-200",
                    slate: "bg-slate-100 text-slate-700 border-slate-200",
                    amber: "bg-amber-50 text-amber-800 border-amber-200"
                  };
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3.5 pr-3 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold lp-num ${
                            idx === 0 ? "bg-[#351080] text-white" : "bg-slate-100 text-slate-700"
                          }`}>
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-semibold text-[#17223B] block">{m.name}</span>
                            <span className="text-[11px] text-slate-500">
                              {m.aktivitas_7h} aktivitas 7 hari
                              {!isSalesManager && m.manager_name ? ` • SM: ${m.manager_name}` : ""}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-700 font-medium">{m.branch}</td>
                      <td className="py-3.5 px-3 text-center text-slate-700 lp-num">
                        <b className="text-[#17223B]">{m.assigned}</b> <span className="text-slate-500">/</span> {m.simulasi}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-[#046C4E] lp-num">
                        {m.booking_volume > 0 ? (
                          <>
                            <span className="text-sm">{rp(m.booking_volume)}</span>
                            <span className="block text-[11px] text-slate-500 font-normal">{m.booking_count} berkas cair</span>
                          </>
                        ) : (
                          <span className="text-slate-500 font-normal">Rp0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-[#351080] lp-num">
                        {m.paid_incentives > 0 ? (
                          <span className="text-sm">{rp(m.paid_incentives)}</span>
                        ) : (
                          <span className="text-slate-500 font-normal">Rp0</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center font-semibold text-[#17223B] lp-num">
                        {m.conversion_rate}%
                      </td>
                      <td className="py-3.5 pl-3 text-center">
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeStyles[m.status_tone] || badgeStyles.slate}`}>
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
            <Link to="/impor" className="text-xs font-semibold text-[#351080] hover:underline">
              Lihat semua
            </Link>
          }
          testid="recent-imports-panel"
        >
          {d.recent_imports?.length ? (
            <ul className="divide-y divide-slate-100">
              {d.recent_imports.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0 flex-1 pr-2">
                    <p className="truncate font-medium text-[#17223B]">{i.filename}</p>
                    <p className="truncate text-xs text-slate-600 mt-0.5">{i.user_name} • {fmtDateTime(i.created_at)}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#046C4E] bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 lp-num">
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
              <Link to="/audit" className="text-xs font-semibold text-[#351080] hover:underline">
                Buka Audit Log
              </Link>
            ) : null
          }
          testid="recent-activity-panel"
        >
          <ul className="divide-y divide-slate-100">
            {d.recent_activity?.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[#17223B] break-words">
                    {a.user_name} <span className="font-normal text-slate-600">— {a.action?.replaceAll("_", " ")}</span>
                  </p>
                  <p className="truncate text-xs text-slate-600 mt-0.5">{a.detail}</p>
                </div>
                <span className="shrink-0 text-xs text-slate-500">{fmtDateTime(a.created_at)}</span>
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

      {/* Ringkasan Keuangan Marketing */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="lp-card relative overflow-hidden p-5 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[#046C4E]">
          <p className="text-[13px] font-medium text-slate-600">Total Booking Cair Saya</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">{rp(fin.total_booking_volume)}</p>
          <p className="mt-1 text-xs text-slate-600">Realisasi akad pembiayaan</p>
        </div>

        <div className="lp-card relative overflow-hidden p-5 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[#351080]">
          <p className="text-[13px] font-medium text-slate-600">Insentif Saya Terbayar (PAID)</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#351080] lp-num">{rp(fin.total_paid_incentives)}</p>
          <p className="mt-1 text-xs text-slate-600">Dana insentif sudah diterima</p>
        </div>

        <div className="lp-card relative overflow-hidden p-5 before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-[#17223B]">
          <p className="text-[13px] font-medium text-slate-600">Potensi Pipeline Saya</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#17223B] lp-num">{rp(fin.pipeline_value)}</p>
          <p className="mt-1 text-xs text-slate-600">Sedang diproses di bank mitra</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6">
        <div className="lp-card p-4">
          <p className="text-xs text-slate-600 font-medium">Leads Saya</p>
          <p className="text-xl font-bold text-[#17223B] lp-num mt-1">{d.total_leads}</p>
        </div>
        <div className="lp-card p-4">
          <p className="text-xs text-slate-600 font-medium">Leads Baru</p>
          <p className="text-xl font-bold text-[#351080] lp-num mt-1">{s.baru}</p>
        </div>
        <Link
          to="/leads?status=tertarik"
          className="lp-card p-4 transition hover:border-[#351080]/40 hover:bg-slate-50"
          data-testid="kpi-leads-tertarik"
        >
          <p className="text-xs text-[#351080] font-semibold">Leads Tertarik</p>
          <p className="text-xl font-bold text-[#17223B] lp-num mt-1">{s.tertarik || 0}</p>
        </Link>
        <div className="lp-card p-4">
          <p className="text-xs text-slate-600 font-medium">Follow-up Hari Ini</p>
          <p className="text-xl font-bold text-amber-800 lp-num mt-1">{d.follow_up_today}</p>
        </div>
        <div className="lp-card p-4">
          <p className="text-xs text-slate-600 font-medium">Dalam Proses</p>
          <p className="text-xl font-bold text-[#17223B] lp-num mt-1">{s.follow_up + s.proses}</p>
        </div>
        <div className="lp-card p-4">
          <p className="text-xs text-slate-600 font-medium">Berhasil</p>
          <p className="text-xl font-bold text-[#046C4E] lp-num mt-1">{s.berhasil}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          title="Follow-up Hari Ini"
          className="xl:col-span-2"
          action={
            <Link to="/leads?follow_up=today" className="text-xs font-semibold text-[#351080] hover:underline">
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
                    <p className="font-semibold text-[#17223B]">{l.name}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {formatLeadContactInline(l)}
                      {resolveLeadCityLabel(l) ? ` • ${resolveLeadCityLabel(l)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={l.status} />
                    <Link
                      to={`/kalkulator?lead=${l.id}`}
                      className="text-[#351080] hover:text-[#270B61]"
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
                <li key={a.id} className="border-l-2 border-[#351080]/30 pl-3 text-sm">
                  <p className="font-medium text-[#17223B]">{a.lead_name}</p>
                  <p className="text-xs text-slate-600">{a.note}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{fmtDateTime(a.created_at)}</p>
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
