import React from "react";
import { ArrowRight, CheckCircle2, ChevronRight, MapPin, ShieldCheck } from "lucide-react";
import { MASCOT_INTENT_MENUS, SITE_CONTENT } from "../config/site-content.js";
import {
  BRANCH_COVERAGE_DETAILS,
  CANONICAL_ROUTES,
  KANWIL_SLUG_BY_CODE
} from "../config/seo-routes.js";
import IndonesiaBranchMap from "./IndonesiaBranchMap.jsx";

function createLinkHandler(onNavigate, path) {
  return (e) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };
}

const PROGRAM_ROUTES = CANONICAL_ROUTES.filter((r) => r.kind === "program");
const BRANCH_REGION_ROUTES = CANONICAL_ROUTES.filter((r) => r.kind === "branch-region");
const GUIDE_DETAIL_ROUTES = CANONICAL_ROUTES.filter((r) => r.kind === "guide-detail");

export function SeoComparisonTable({ table }) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return null;
  return (
    <div className="mt-8 overflow-hidden rounded-2xl border border-[#17223B]/12 bg-white">
      <div className="border-b border-[#17223B]/10 bg-[#F6F5F2] px-5 py-3.5">
        <h2 className="font-display text-[17px] font-bold text-[#17223B] sm:text-[19px]">
          {table.caption}
        </h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] border-collapse text-left text-[14px]">
          <caption className="sr-only">{table.caption}</caption>
          <thead>
            <tr className="border-b border-[#17223B]/12 bg-[#17223B] text-white">
              {table.headers.map((header) => (
                <th key={header} scope="col" className="px-4 py-3 font-display text-[13px] font-bold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#17223B]/10">
            {table.rows.map((row, rIdx) => (
              <tr key={row[0] || rIdx} className={rIdx % 2 === 1 ? "bg-[#F6F5F2]/60" : "bg-white"}>
                {row.map((cell, cIdx) =>
                  cIdx === 0 ? (
                    <th
                      key={`${rIdx}-${cIdx}`}
                      scope="row"
                      className="px-4 py-3.5 align-top font-semibold text-[#17223B]"
                    >
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={`${rIdx}-${cIdx}`}
                      className="px-4 py-3.5 align-top leading-[1.6] text-[#17223B]/80"
                    >
                      {cell}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SeoFaqSection({ faqs, title = "Pertanyaan Umum (FAQ)" }) {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  return (
    <section aria-label={title} className="mt-10 rounded-2xl bg-white p-6 lp-ring sm:p-8">
      <h2 className="font-display text-[22px] font-bold text-[#17223B] sm:text-[26px]">
        {title}
      </h2>
      <dl className="mt-5 divide-y divide-[#17223B]/10">
        {faqs.map((faq) => (
          <div key={faq.question} className="py-4 first:pt-2 last:pb-0">
            <dt className="font-display text-[16px] font-bold leading-snug text-[#17223B]">
              {faq.question}
            </dt>
            <dd className="mt-2 text-[14.5px] leading-[1.7] text-[#17223B]/78">{faq.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function SeoOverviewBand({ route, onNavigate, onStartPreset, onConsultCity }) {
  return (
    <section
      id="ringkasan-layanan"
      data-testid="seo-home-overview"
      aria-label="Ringkasan Layanan Pembiayaan Pensiun dan Prapensiun"
      className="scroll-mt-16 border-t border-[#17223B]/12 bg-white py-14 text-[#17223B] sm:py-16"
    >
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <div className="max-w-[860px]">
          <h1 className="font-display text-[24px] font-extrabold leading-[1.22] tracking-[-0.02em] text-[#152038] sm:text-[32px]">
            {route.h1}
          </h1>
          <div
            data-testid="answer-first-block"
            className="mt-4 rounded-2xl border-l-4 border-[#351080] bg-[#F7F5F0] p-5 text-[15.5px] leading-[1.72] text-[#152038]/88"
          >
            <p>{route.answerFirst}</p>
          </div>
        </div>

        {/* 3 Program Utama — Daftar Editorial Tanpa Eyebrow atau Kartu Triplet Seragam */}
        <div className="mt-9 divide-y divide-[#17223B]/10 rounded-2xl border border-[#17223B]/10 bg-[#F6F5F2] px-5 sm:px-7">
          {PROGRAM_ROUTES.map((prog) => {
            const preset = MASCOT_INTENT_MENUS.find((m) => m.id === prog.presetId);
            const shortHeading =
              prog.path === "/simulasi-kredit-pensiunan"
                ? "Simulasi Kredit Pensiun Murni (TASPEN, ASABRI & BUMN)"
                : prog.path === "/kredit-prapensiun"
                  ? "Program Kredit Prapensiun Pegawai Aktif (Usia 50–59 Tahun)"
                  : "Penataan & Pelunasan Cicilan Lama (Take Over)";
            return (
              <article
                key={prog.path}
                className="flex flex-col justify-between gap-4 py-5 md:flex-row md:items-center md:gap-8"
              >
                <div className="max-w-[680px]">
                  <h2 className="font-display text-[18px] font-bold leading-snug text-[#17223B] sm:text-[20px]">
                    <a
                      href={prog.path}
                      onClick={createLinkHandler(onNavigate, prog.path)}
                      className="hover:text-[#351080] hover:underline"
                    >
                      {shortHeading}
                    </a>
                  </h2>
                  <p className="mt-1.5 text-[14.5px] leading-[1.62] text-[#17223B]/78">
                    {prog.description}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <a
                    href={prog.path}
                    onClick={createLinkHandler(onNavigate, prog.path)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13.5px] font-bold text-[#351080] lp-ring hover:bg-[#351080] hover:text-white"
                  >
                    <span>Pelajari Program</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                  {preset && onStartPreset && (
                    <button
                      type="button"
                      onClick={() => onStartPreset(preset)}
                      className="inline-flex min-h-[44px] items-center rounded-xl bg-[#046C4E] px-4 py-2 text-[13.5px] font-bold text-white hover:bg-[#03543F]"
                    >
                      Hitung Cepat
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <SeoComparisonTable table={route.comparisonTable} />

        {/* Tautan Kanwil & Panduan untuk Crawlability Penuh */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-[#F6F5F2] p-6 lp-ring">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[19px] font-bold text-[#17223B]">
                7 Kantor Wilayah &amp; 29 Kota Cabang
              </h2>
              <a
                href="/cabang"
                onClick={createLinkHandler(onNavigate, "/cabang")}
                className="text-[13px] font-bold text-[#351080] hover:underline"
              >
                Lihat Semua →
              </a>
            </div>
            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BRANCH_REGION_ROUTES.map((br) => {
                const kw = SITE_CONTENT.kanwilList.find((k) => k.code === br.kanwilCode);
                return (
                  <li key={br.path}>
                    <a
                      href={br.path}
                      onClick={createLinkHandler(onNavigate, br.path)}
                      className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-[13.5px] font-semibold text-[#17223B] lp-ring hover:text-[#351080]"
                    >
                      <span>{kw ? kw.name : br.h1}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#351080]" />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-2xl bg-[#F6F5F2] p-6 lp-ring">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-[19px] font-bold text-[#17223B]">
                6 Panduan Pembiayaan Pensiun Aman
              </h2>
              <a
                href="/panduan"
                onClick={createLinkHandler(onNavigate, "/panduan")}
                className="text-[13px] font-bold text-[#351080] hover:underline"
              >
                Semua Panduan →
              </a>
            </div>
            <ul className="mt-4 space-y-2">
              {GUIDE_DETAIL_ROUTES.map((gr) => (
                <li key={gr.path}>
                  <a
                    href={gr.path}
                    onClick={createLinkHandler(onNavigate, gr.path)}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-2.5 text-[13.5px] font-semibold text-[#17223B] lp-ring hover:text-[#351080]"
                  >
                    <span>{gr.h1}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#046C4E]" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <SeoFaqSection faqs={route.faqs} title="Pertanyaan Umum Calon Nasabah" />

        {/* Footer Institusi Ringkas */}
        <footer className="mt-10 border-t border-[#17223B]/12 pt-6 text-[13px] leading-[1.65] text-[#475569]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <img
                src={SITE_CONTENT.brand.logoHorizontal}
                alt="Layanan Pensiunan"
                className="h-7 w-auto object-contain"
              />
              <span className="h-4 w-px bg-[#17223B]/15" aria-hidden="true" />
              <img
                src={SITE_CONTENT.brand.logoPtKen}
                alt={SITE_CONTENT.companyProfile.parentCompany}
                className="h-6 w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 font-semibold text-[#351080]">
              <a href="/tentang-kami" onClick={createLinkHandler(onNavigate, "/tentang-kami")} className="hover:underline">
                Tentang Kami
              </a>
              <a href="/cabang" onClick={createLinkHandler(onNavigate, "/cabang")} className="hover:underline">
                Cabang
              </a>
              <a href="/panduan" onClick={createLinkHandler(onNavigate, "/panduan")} className="hover:underline">
                Panduan
              </a>
              {onConsultCity && (
                <button
                  type="button"
                  onClick={() => onConsultCity("")}
                  className="inline-flex min-h-[44px] items-center font-bold text-[#046C4E] hover:underline"
                >
                  Konsultasi Cabang (Rp 0)
                </button>
              )}
            </div>
          </div>
          <p className="mt-3 text-[12.5px] text-[#475569]">
            <strong className="text-[#17223B]">{SITE_CONTENT.companyProfile.parentCompany}</strong>{" "}
            — Pengelola Layanan Pensiunan. {SITE_CONTENT.contact.partnerDisclosure}
          </p>
          <p className="mt-1 text-[12px] text-[#475569]">
            © 2026–2027 Layanan Pensiunan • Kantor Operasional: {SITE_CONTENT.contact.headOfficeAddress} • WhatsApp Resmi:{" "}
            <a
              href={SITE_CONTENT.contact.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#046C4E] hover:underline"
            >
              {SITE_CONTENT.contact.whatsappDisplay}
            </a>
          </p>
        </footer>
      </div>
    </section>
  );
}

export default function SeoRouteView({
  route,
  onNavigate,
  onStartPreset,
  onConsultCity
}) {
  const activePreset = route.presetId
    ? MASCOT_INTENT_MENUS.find((m) => m.id === route.presetId) || MASCOT_INTENT_MENUS[0]
    : MASCOT_INTENT_MENUS[0];

  const activeKanwil = route.kanwilCode
    ? SITE_CONTENT.kanwilList.find((k) => k.code === route.kanwilCode) || SITE_CONTENT.kanwilList[0]
    : SITE_CONTENT.kanwilList[0];

  const activeArticle = route.articleId
    ? SITE_CONTENT.education.articles.find((a) => a.id === route.articleId)
    : null;

  const [mapKanwilCode, setMapKanwilCode] = React.useState(activeKanwil.code);

  React.useEffect(() => {
    setMapKanwilCode(activeKanwil.code);
  }, [activeKanwil.code]);

  return (
    <div data-testid="seo-route-view" data-route={route.path} className="min-h-screen bg-[#F6F5F2] text-[#17223B]">
      {/* Sticky Institutional Navigation Bar dengan Clean URL <a href> & Co-Branding PT KEN */}
      <header className="sticky top-0 z-40 border-b border-[#17223B]/10 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-[66px] max-w-[1160px] items-center justify-between gap-4 px-5 sm:px-8">
          <a
            href="/"
            onClick={createLinkHandler(onNavigate, "/")}
            className="inline-flex items-center gap-2.5 focus:outline-none"
            aria-label="Beranda Layanan Pensiunan"
          >
            <img
              src={SITE_CONTENT.brand.logoHorizontal}
              alt="Layanan Pensiunan"
              className="h-8 w-auto object-contain sm:h-9"
            />
            <span className="hidden h-5 w-px bg-[#17223B]/15 sm:inline-block" aria-hidden="true" />
            <img
              src={SITE_CONTENT.brand.logoPtKen}
              alt="PT Kolaborasi Ekosistem Nusantara"
              className="hidden h-6 w-auto object-contain sm:block"
            />
          </a>

          <nav aria-label="Navigasi Utama" className="hidden items-center gap-5 text-[14px] font-semibold md:flex">
            {[
              { path: "/simulasi-kredit-pensiunan", label: "Simulasi Pensiun" },
              { path: "/kredit-prapensiun", label: "Prapensiun" },
              { path: "/take-over-kredit-pensiun", label: "Take Over" },
              { path: "/cabang", label: "Cabang" },
              { path: "/panduan", label: "Panduan" },
              { path: "/tentang-kami", label: "Tentang Kami" }
            ].map((nav) => {
              const isCurrent =
                route.path === nav.path ||
                (nav.path === "/cabang" && route.path.startsWith("/cabang/")) ||
                (nav.path === "/panduan" && route.path.startsWith("/panduan/"));
              return (
                <a
                  key={nav.path}
                  href={nav.path}
                  onClick={createLinkHandler(onNavigate, nav.path)}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`border-b-2 py-1 transition-colors ${
                    isCurrent
                      ? "border-[#351080] text-[#351080]"
                      : "border-transparent text-[#17223B]/75 hover:text-[#351080]"
                  }`}
                >
                  {nav.label}
                </a>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => onStartPreset(activePreset)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#351080] px-4 text-[13px] font-bold text-white transition-colors hover:bg-[#290C66]"
          >
            <span>Mulai Simulasi</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-navigasi Mobile */}
        <nav
          aria-label="Navigasi Mobile"
          className="flex items-center gap-2 overflow-x-auto border-t border-[#17223B]/10 bg-[#F6F5F2] px-4 py-2 text-[12.5px] font-bold md:hidden"
        >
          {[
            { path: "/", label: "Beranda" },
            { path: "/simulasi-kredit-pensiunan", label: "Simulasi" },
            { path: "/kredit-prapensiun", label: "Prapensiun" },
            { path: "/take-over-kredit-pensiun", label: "Take Over" },
            { path: "/cabang", label: "Cabang" },
            { path: "/panduan", label: "Panduan" },
            { path: "/tentang-kami", label: "Tentang Kami" }
          ].map((nav) => (
            <a
              key={nav.path}
              href={nav.path}
              onClick={createLinkHandler(onNavigate, nav.path)}
              className={`shrink-0 rounded-lg px-3 py-1.5 ${
                route.path === nav.path
                  ? "bg-[#351080] text-white"
                  : "bg-white text-[#17223B] lp-ring"
              }`}
            >
              {nav.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1160px] px-5 py-10 sm:px-8 sm:py-12">
        {/* Breadcrumb */}
        {Array.isArray(route.breadcrumbs) && route.breadcrumbs.length > 1 && (
          <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[#475569]">
            {route.breadcrumbs.map((bc, idx) => {
              const isLast = idx === route.breadcrumbs.length - 1;
              return (
                <React.Fragment key={bc.path}>
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />}
                  {isLast ? (
                    <span className="text-[#17223B]" aria-current="page">
                      {bc.name}
                    </span>
                  ) : (
                    <a
                      href={bc.path}
                      onClick={createLinkHandler(onNavigate, bc.path)}
                      className="text-[#351080] hover:underline"
                    >
                      {bc.name}
                    </a>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        {/* Hero + Answer-First Block */}
        <article className="rounded-2xl bg-white p-6 lp-ring-strong sm:p-9">
          <p className="text-[13px] font-semibold text-[#046C4E]">
            {route.eyebrow}
          </p>
          <h1 className="mt-1.5 font-display text-[28px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[#17223B] sm:text-[38px]">
            {route.h1}
          </h1>

          <div
            data-testid="answer-first-block"
            className="mt-5 rounded-2xl border-l-4 border-[#351080] bg-[#F6F5F2] p-5 text-[16px] leading-[1.72] text-[#17223B]/90"
          >
            <p>{route.answerFirst}</p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-testid="seo-launch-simulator-btn"
              onClick={() => onStartPreset(activePreset)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#351080] px-6 py-2.5 text-[15px] font-bold text-white transition-colors hover:bg-[#290C66]"
            >
              <span>
                {route.path === "/kredit-prapensiun"
                  ? "Hitung Simulasi Prapensiun"
                  : route.path === "/take-over-kredit-pensiun"
                    ? "Hitung Simulasi Take Over"
                    : "Mulai Simulasi Cicilan"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              data-testid="seo-launch-consult-btn"
              onClick={() => onConsultCity(route.kind === "branch-region" ? activeKanwil.branches[0] : "")}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#046C4E] px-5 py-2.5 text-[15px] font-bold text-white transition-colors hover:bg-[#03543F]"
            >
              <MapPin className="h-4 w-4" />
              <span>Jadwalkan Konsultasi Cabang</span>
            </button>
          </div>

          {/* Jaminan Keamanan Cepat */}
          <div className="mt-6 grid grid-cols-1 gap-3 border-t border-[#17223B]/10 pt-5 sm:grid-cols-3">
            <div className="flex items-start gap-2.5 text-[13.5px] text-[#17223B]/80">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#046C4E]" />
              <span><strong>Rp 0 Biaya di Muka:</strong> simulasi &amp; lembar terima bersih gratis.</span>
            </div>
            <div className="flex items-start gap-2.5 text-[13.5px] text-[#17223B]/80">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#351080]" />
              <span><strong>Tanpa Unggah KTP/SK:</strong> berkas asli cukup dibawa tatap muka.</span>
            </div>
            <div className="flex items-start gap-2.5 text-[13.5px] text-[#17223B]/80">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#046C4E]" />
              <span><strong>7 Kanwil &amp; 29 Kota Cabang:</strong> pencairan resmi via Bank Mitra.</span>
            </div>
          </div>
        </article>

        {/* Konten Khusus Halaman Panduan Detail (/panduan/:slug) */}
        {route.kind === "guide-detail" && activeArticle && (
          <section className="mt-8 rounded-2xl bg-white p-6 lp-ring sm:p-8">
            <p className="text-[13px] font-semibold text-[#351080]">
              Pokok Pembahasan · {activeArticle.category}
            </p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-[#17223B] sm:text-[26px]">
              Poin Penting yang Perlu Dipahami Bapak/Ibu &amp; Keluarga
            </h2>
            <p className="mt-2 text-[15px] leading-[1.7] text-[#17223B]/78">
              {activeArticle.summary}
            </p>
            <ul className="mt-5 space-y-3.5 border-t border-[#17223B]/10 pt-5 text-[15px] leading-[1.72] text-[#17223B]/88">
              {activeArticle.points.map((pt) => (
                <li key={pt} className="flex items-start gap-3">
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#351080]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Konten Khusus Hub Panduan (/panduan) */}
        {route.kind === "guides" && (
          <section className="mt-8">
            <h2 className="font-display text-[22px] font-bold text-[#17223B] sm:text-[26px]">
              Daftar Lengkap 6 Panduan Pembiayaan Pensiun &amp; Prapensiun
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SITE_CONTENT.education.articles.map((art) => {
                const href = `/panduan/${art.id}`;
                return (
                  <article
                    key={art.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#17223B]/10 bg-white p-5"
                  >
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#046C4E]">
                        {art.category}
                      </p>
                      <h3 className="mt-1.5 font-display text-[17.5px] font-bold leading-snug text-[#17223B]">
                        <a
                          href={href}
                          onClick={createLinkHandler(onNavigate, href)}
                          className="hover:text-[#351080] hover:underline"
                        >
                          {art.title}
                        </a>
                      </h3>
                      <p className="mt-2 text-[14px] leading-[1.6] text-[#17223B]/75">
                        {art.summary}
                      </p>
                    </div>
                    <a
                      href={href}
                      onClick={createLinkHandler(onNavigate, href)}
                      className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-bold text-[#351080] hover:underline"
                    >
                      <span>Baca Panduan</span>
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Konten Khusus Jaringan Cabang (/cabang) */}
        {route.kind === "branches" && (
          <section className="mt-8 space-y-8">
            <div className="rounded-2xl bg-white p-6 lp-ring sm:p-8">
              <h2 className="font-display text-[22px] font-bold text-[#17223B]">
                Peta Interaktif 7 Kantor Wilayah Indonesia
              </h2>
              <IndonesiaBranchMap
                kanwilList={SITE_CONTENT.kanwilList}
                activeKanwilCode={mapKanwilCode}
                onSelectKanwil={setMapKanwilCode}
                onSelectCity={onConsultCity}
                operationalHours={SITE_CONTENT.contact.operationalHours}
                onStartSimulation={() => onStartPreset(MASCOT_INTENT_MENUS[0])}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SITE_CONTENT.kanwilList.map((kw) => {
                const slug = KANWIL_SLUG_BY_CODE[kw.code];
                const href = `/cabang/${slug}`;
                return (
                  <article key={kw.code} className="flex flex-col justify-between rounded-2xl bg-white p-5 lp-ring">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#046C4E]">
                        {kw.code} · {kw.branches.length} Titik Layanan
                      </p>
                      <h3 className="mt-1 font-display text-[18px] font-bold text-[#17223B]">
                        <a
                          href={href}
                          onClick={createLinkHandler(onNavigate, href)}
                          className="hover:text-[#351080] hover:underline"
                        >
                          {kw.name}
                        </a>
                      </h3>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {kw.branches.map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => onConsultCity(b)}
                            className="rounded-md bg-[#F6F5F2] px-2.5 py-1 text-[12px] font-semibold text-[#17223B] lp-ring hover:bg-[#351080] hover:text-white"
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                    </div>
                    <a
                      href={href}
                      onClick={createLinkHandler(onNavigate, href)}
                      className="mt-4 inline-flex items-center gap-1 text-[13.5px] font-bold text-[#351080] hover:underline"
                    >
                      <span>Lihat Cakupan Wilayah</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Konten Khusus Halaman Cabang Per Wilayah (/cabang/:wilayah) */}
        {route.kind === "branch-region" && activeKanwil && (
          <section className="mt-8 rounded-2xl bg-white p-6 lp-ring sm:p-8">
            <h2 className="font-display text-[22px] font-bold text-[#17223B]">
              Titik Cabang &amp; Cakupan Wilayah {activeKanwil.name}
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {activeKanwil.branches.map((cityName) => {
                const info = BRANCH_COVERAGE_DETAILS[cityName] || {
                  label: `Cabang ${cityName}`,
                  coverage: `${cityName} dan kabupaten sekitarnya`
                };
                return (
                  <div key={cityName} className="flex flex-col justify-between rounded-xl bg-[#F6F5F2] p-5 lp-ring">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#046C4E]">
                        {activeKanwil.code} · Layanan Tatap Muka
                      </p>
                      <h3 className="mt-1 font-display text-[18px] font-bold text-[#17223B]">
                        {info.label}
                      </h3>
                      <p className="mt-1.5 text-[14px] leading-[1.6] text-[#17223B]/75">
                        Cakupan: {info.coverage}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onConsultCity(cityName)}
                      className="mt-4 inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#351080] px-4 text-[13.5px] font-bold text-white hover:bg-[#290C66]"
                    >
                      <span>Konsultasi {info.label}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Konten Khusus Halaman Program (Segmen & Alur Pendampingan) */}
        {route.kind === "program" && (
          <section className="mt-8 rounded-2xl bg-white p-6 lp-ring sm:p-8">
            <p className="text-[13px] font-semibold text-[#351080]">
              Alur Pendampingan Resmi
            </p>
            <h2 className="mt-1 font-display text-[22px] font-bold text-[#17223B] sm:text-[26px]">
              Enam Tahap Layanan Aman Bersama Petugas Cabang
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SITE_CONTENT.companyProfile.serviceJourney.map((st, idx) => (
                <div key={st.no} className="rounded-xl bg-[#F6F5F2] p-4 lp-ring">
                  <div className="text-[12.5px] font-semibold text-[#046C4E]">
                    Langkah {idx + 1}
                  </div>
                  <h3 className="mt-1 font-display text-[16.5px] font-bold text-[#17223B]">
                    {st.title}
                  </h3>
                  <p className="mt-1.5 text-[13.8px] leading-[1.6] text-[#17223B]/75">
                    {st.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tabel Perbandingan HTML Semantik */}
        <SeoComparisonTable table={route.comparisonTable} />

        {/* FAQ Terbuka (Sinkron dengan Schema.org FAQPage) */}
        <SeoFaqSection faqs={route.faqs} title="Pertanyaan yang Sering Diajukan" />

        {/* Tautan Silang Internal (Internal Linking SEO) */}
        <section className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 lp-ring">
            <h2 className="font-display text-[18px] font-bold text-[#17223B]">
              Program &amp; Layanan Lainnya
            </h2>
            <ul className="mt-3 space-y-2 text-[14px]">
              {[
                ...PROGRAM_ROUTES,
                ...BRANCH_REGION_ROUTES.filter((b) => b.path !== route.path).slice(0, 4)
              ]
                .filter((item) => item.path !== route.path)
                .map((item) => (
                  <li key={item.path}>
                    <a
                      href={item.path}
                      onClick={createLinkHandler(onNavigate, item.path)}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#351080] hover:underline"
                    >
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.h1}</span>
                    </a>
                  </li>
                ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-white p-6 lp-ring">
            <h2 className="font-display text-[18px] font-bold text-[#17223B]">
              Panduan Terkait untuk Keluarga
            </h2>
            <ul className="mt-3 space-y-2 text-[14px]">
              {GUIDE_DETAIL_ROUTES.filter((g) => g.path !== route.path).map((g) => (
                <li key={g.path}>
                  <a
                    href={g.path}
                    onClick={createLinkHandler(onNavigate, g.path)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#046C4E] hover:underline"
                  >
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    <span>{g.h1}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-[#17223B]/12 bg-white py-10 text-[13px] text-[#475569]">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <img
              src={SITE_CONTENT.brand.logoHorizontal}
              alt="Layanan Pensiunan"
              className="h-7 w-auto object-contain"
            />
            <span className="h-4 w-px bg-[#17223B]/15" aria-hidden="true" />
            <img
              src={SITE_CONTENT.brand.logoPtKen}
              alt={SITE_CONTENT.companyProfile.parentCompany}
              className="h-6 w-auto object-contain"
            />
          </div>
          <p className="leading-[1.7]">
            <strong className="text-[#17223B]">{SITE_CONTENT.companyProfile.parentCompany}</strong>{" "}
            — Pengelola unit layanan utama Layanan Pensiunan. {SITE_CONTENT.companyProfile.disclaimer}{" "}
            {SITE_CONTENT.contact.partnerDisclosure}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#17223B]/10 pt-4 text-[12.5px]">
            <span>
              © 2026–2027 Layanan Pensiunan • Kantor Operasional: {SITE_CONTENT.contact.headOfficeAddress} • WhatsApp:{" "}
              <a
                href={SITE_CONTENT.contact.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#046C4E] hover:underline"
              >
                {SITE_CONTENT.contact.whatsappDisplay}
              </a>
            </span>
            <a
              href="/"
              onClick={createLinkHandler(onNavigate, "/")}
              className="font-bold text-[#351080] hover:underline"
            >
              ← Kembali ke Beranda
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
