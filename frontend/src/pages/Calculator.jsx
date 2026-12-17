import { memo, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Loader2,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Save,
  Lock,
  CheckCircle2,
  ArrowLeft,
  Sparkles,
  Calendar,
  Info,
  ChevronRight,
  UserCheck,
  Percent
} from "lucide-react";
import { api, errMsg } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { rp, pct, fmtDate, ddmmyyyyToIso } from "../lib/format";
import { cn } from "../lib/utils";
import { Logo, PartnerLogo } from "../components/brand/Logo";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Button } from "../components/ui/button";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import CurrencyInput from "../components/calc/CurrencyInput";
import ResultView from "../components/calc/ResultView";
import { AiSummary, DownloadActions } from "../components/calc/SimExtras";
import CalcDraftBar from "../components/calc/CalcDraftBar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "../components/ui/dialog";
import {
  computeBsiPensiunLiveRecommendation,
  BSI_PENSIUN_FLAGGING_OPTIONS,
  BSI_PENSIUN_EXCEL_ANCHOR
} from "../lib/bsiPensiunSimas";

const Step = ({ n, title, children, testid }) => (
  <section className="lp-card p-4 sm:p-6" data-testid={testid}>
    <div className="mb-4 sm:mb-5 flex items-center gap-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#351080] text-xs font-bold text-white shrink-0">{n}</span>
      <h2 className="font-display text-base font-bold text-[#17223B]">{title}</h2>
    </div>
    {children}
  </section>
);

const MaxRow = ({ k, v, strong, testid }) => (
  <div className="flex justify-between items-center gap-3 border-b border-slate-100 py-2 sm:py-2.5 text-xs sm:text-sm last:border-0">
    <span className="text-slate-500 shrink-0">{k}</span><span className={`lp-num text-right font-semibold truncate ${strong ? "text-[#351080]" : "text-[#17223B]"}`} data-testid={testid}>{v}</span>
  </div>
);

const MaxCard = memo(function MaxCard({ mx }) {
  if (!mx.processable) return (
    <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:p-5 text-sm text-red-700" data-testid="max-stop-reason">
      <AlertTriangle className="h-5 w-5 shrink-0" /><div><p className="font-semibold">Pengajuan tidak dapat diproses</p><p>{mx.stop_reason}</p></div>
    </div>
  );
  const isBsi = mx.bank_key === "bsi_prapen";
  const isAms2 = mx.bank_key === "ams2";

  if (isBsi) {
    const isBsiPensiun = mx.bsi_sub_product === "PENSIUN";
    return (
      <div className="lp-card p-4 sm:p-6 lp-fade border-l-4 border-l-[#078D67]" data-testid="max-result">
        <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
          <PartnerLogo bankKey="bsi_prapen" size="sm" />
          <div>
            <p className="lp-eyebrow text-[#078D67]">
              Hasil Maksimal Pembiayaan BSI • {isBsiPensiun ? "Pensiun Berkah" : (mx.bank_name || "Bank BSI")}
            </p>
            <p className="font-display text-base font-bold text-[#17223B]">Calon Debitur: {mx.name}</p>
          </div>
        </div>
        <div>
          <MaxRow k="Tanggal Proses" v={fmtDate(mx.process_date)} />
          <MaxRow k="Usia Saat Ini" v={`${mx.age} tahun`} testid="max-age" />
          {mx.bsi_status_gaji_label && (
            <MaxRow k={isBsiPensiun ? "Tipe Pensiun & Pasangan" : "Status Gaji"} v={mx.bsi_status_gaji_label} strong testid="max-status-gaji" />
          )}
          {mx.bsi_sub_product_label && (
            <MaxRow k="Sub-Produk BSI" v={mx.bsi_sub_product_label} testid="max-sub-product" />
          )}
          <MaxRow k="Kategori & Akad" v={mx.category} strong testid="max-category" />
          {isBsiPensiun ? (
            <>
              <MaxRow k="Price Dasar / Price Akhir" v={`${pct(mx.bank_rate)} / ${pct(mx.coop_rate)} p.a.`} testid="max-coop-rate" />
              <MaxRow k="Manfaat Pensiun Bulanan" v={rp(mx.pension_salary || mx.salary)} />
              <MaxRow
                k={`Kapasitas Angsuran (${mx.bsi_ratio_basis || "DBR"} ${mx.dbr_active_rate || 90}%)`}
                v={rp(mx.max_installment)}
                strong
                testid="max-installment"
              />
              <MaxRow k="Tenor Maksimal" v={`${mx.max_tenor} bulan`} testid="max-tenor" />
              <MaxRow k="Plafond Maksimal (Skema Dipilih)" v={rp(mx.max_plafond)} strong testid="max-plafond" />
              {mx.max_plafond_reguler > 0 && (
                <MaxRow k="Pembanding Maks Reguler / Atribusi" v={`${rp(mx.max_plafond_reguler)} / ${rp(mx.max_plafond_atribusi || 0)}`} />
              )}
              <MaxRow k="Pelunasan Lama / Take Over" v={rp(mx.take_over)} />
            </>
          ) : (
            <>
              <MaxRow k="Price / Margin Saat Aktif" v={`${pct(mx.bank_rate)} per tahun`} />
              <MaxRow k="Price / Margin Saat Pensiun" v={`${pct(mx.coop_rate)} per tahun`} testid="max-coop-rate" />
              <MaxRow k="Gaji Masa Aktif Diakui" v={rp(mx.salary)} />
              {mx.pension_salary > 0 && (
                <MaxRow k="Estimasi Gaji Pensiun" v={rp(mx.pension_salary)} />
              )}
              <MaxRow
                k={`Angsuran Maksimal Aktif (DBR ${mx.dbr_active_rate || 70}%)`}
                v={rp(mx.max_installment)}
                strong
                testid="max-installment"
              />
              {mx.max_installment_pension > 0 && (
                <MaxRow k="Angsuran Maksimal Pensiun (DSR 90%)" v={rp(mx.max_installment_pension)} />
              )}
              <MaxRow k="Tenor Maksimal" v={`${mx.max_tenor} bulan`} testid="max-tenor" />
              <MaxRow k="Plafond Maksimal" v={rp(mx.max_plafond)} strong testid="max-plafond" />
              <MaxRow k="Nilai Take Over" v={rp(mx.take_over)} />
            </>
          )}
        </div>
      </div>
    );
  }

  if (isAms2) {
    return (
      <div className="lp-card p-4 sm:p-6 lp-fade border-l-4 border-l-[#351080]" data-testid="max-result">
        <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
          <PartnerLogo bankKey="ams2" size="sm" />
          <div>
            <p className="lp-eyebrow">Hasil Maksimal Simulasi • Asia Madani Sejahtera (AMS2)</p>
            <p className="font-display text-base font-bold text-[#17223B]">Nama Debitur: {mx.name}</p>
          </div>
        </div>
        <div>
          <MaxRow k="Tanggal Proses" v={fmtDate(mx.process_date)} />
          <MaxRow k="Usia Saat Ini" v={`${mx.age} tahun ${mx.age_months ? `(${mx.age_months} bln)` : ""}`} testid="max-age" />
          <MaxRow k="Kategori Produk" v={mx.category} strong testid="max-category" />
          <MaxRow k="Bunga Bank" v={`${pct(mx.bank_rate)} per tahun`} />
          <MaxRow k="Bunga Koperasi" v={`${pct(mx.coop_rate)} per tahun`} strong testid="max-coop-rate" />
          <MaxRow k="Cadangan Risiko" v={pct(mx.risk_pct)} />
          <MaxRow k="Gaji Pensiun Bulanan" v={rp(mx.salary)} />
          <MaxRow k="Angsuran Maksimal (90% Gaji)" v={rp(mx.max_installment)} strong testid="max-installment" />
          <MaxRow k="Tenor Maksimal" v={`${mx.max_tenor} bulan`} testid="max-tenor" />
          <MaxRow k="Plafond Maksimal" v={rp(mx.max_plafond)} strong testid="max-plafond" />
          <MaxRow k="Nilai Take Over" v={rp(mx.take_over)} />
        </div>
      </div>
    );
  }

  // Mitra Bank Konvensional
  return (
    <div className="lp-card p-4 sm:p-6 lp-fade border-l-4 border-l-[#17223B]" data-testid="max-result">
      <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
        <PartnerLogo bankKey={mx.bank_key} size="sm" />
        <div>
          <p className="lp-eyebrow">Hasil Maksimal Kredit • {mx.bank_name || "Mitra Bank"}</p>
          <p className="font-display text-base font-bold text-[#17223B]">Nama Debitur: {mx.name}</p>
        </div>
      </div>
      <div>
        <MaxRow k="Tanggal Proses" v={fmtDate(mx.process_date)} />
        <MaxRow k="Usia Saat Ini" v={`${mx.age} tahun`} testid="max-age" />
        <MaxRow k="Kategori Produk" v={mx.category} strong testid="max-category" />
        <MaxRow k="Suku Bunga Kredit" v={`${pct(mx.bank_rate)} per tahun`} strong testid="max-coop-rate" />
        <MaxRow k="Gaji Pensiun Bulanan" v={rp(mx.salary)} />
        <MaxRow k="Angsuran Maksimal" v={rp(mx.max_installment)} strong testid="max-installment" />
        <MaxRow k="Tenor Maksimal" v={`${mx.max_tenor} bulan`} testid="max-tenor" />
        <MaxRow k="Plafond Maksimal" v={rp(mx.max_plafond)} strong testid="max-plafond" />
        <MaxRow k="Nilai Take Over" v={rp(mx.take_over)} />
      </div>
    </div>
  );
});

function addMonthsClampedLocal(date, months) {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last));
}

function fullMonthsLocal(from, to) {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  if (addMonthsClampedLocal(from, months) > to) months--;
  return months;
}

function parseIsoDateLocal(val) {
  if (!val) return null;
  const s = String(val).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00`);
  if (isNaN(d.getTime())) return null;
  const check = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return check === s ? d : null;
}

function todayIsoLocal() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function computeCapitalRecommendation(d) {
  const rate = 0.10 / 12;
  const process = parseIsoDateLocal(d.capital_process_iso);
  const dob = parseIsoDateLocal(d.capital_birth_iso);
  const tmt = parseIsoDateLocal(d.capital_tmt_iso);
  const salary = Number(d.salary || 0);
  const product = d.capital_product || "";
  const isPensiun = product === "pensiun";
  const type = isPensiun ? "non" : (d.capital_payment_type || "");
  const gpManual = String(d.capital_gp_manual ?? "").trim();

  const errors = [];
  if (!process) {
    errors.push("Tanggal proses tidak valid.");
    return { errors, ready: false, maxCreditMonths: 0, ppMonths: null, gpMonths: 0, pvMonths: null, maxLoan: null, canEstimate: false };
  }
  if (!dob) {
    return { errors, ready: false, maxCreditMonths: 0, ppMonths: null, gpMonths: 0, pvMonths: null, maxLoan: null, canEstimate: false };
  }
  const ageLimit = addMonthsClampedLocal(dob, 74 * 12 + 11);
  const maxCreditMonths = fullMonthsLocal(process, ageLimit);
  if (dob > process) errors.push("Tanggal lahir tidak boleh setelah tanggal proses.");
  if (maxCreditMonths <= 0) errors.push("Batas usia kredit sudah tercapai; tenor maksimal tidak positif.");

  let ppMonths = isPensiun ? 0 : null;
  let gpMonths = 0;
  let pvMonths = null;
  let maxLoan = null;

  if (salary <= 0) errors.push("Isi gaji bulanan untuk menghitung batas angsuran dan plafond.");
  if (!product) errors.push("Pilih produk kredit.");
  if (product === "pra" && !type) errors.push("Pilih tipe angsuran.");
  if (product === "pra" && !tmt) errors.push("Isi TMT Pensiun untuk menghitung Tenor PP dan Tenor PV.");

  if (!isPensiun && tmt && process) {
    ppMonths = fullMonthsLocal(process, tmt);
    if (tmt < process) errors.push("TMT Pensiun tidak boleh sebelum tanggal proses.");
    if (product === "pra" && type === "gp") {
      gpMonths = gpManual === "" ? Math.min(ppMonths, 48) : Number(gpManual);
      if (!Number.isInteger(gpMonths) || gpMonths < 0) errors.push("Tenor GP manual harus berupa bilangan bulat nol atau lebih.");
      if (gpManual !== "" && (gpMonths > ppMonths || gpMonths > 48)) errors.push("Tenor GP manual melampaui Tenor PP atau batas 48 bulan.");
      if (gpMonths < 1) errors.push("Tenor GP kurang dari 1 bulan; perhitungan simulasi belum dapat ditetapkan secara valid.");
    }
  }
  if (maxCreditMonths > 0 && gpMonths >= 0) pvMonths = maxCreditMonths - gpMonths;
  if (pvMonths !== null && pvMonths <= 0) errors.push("Tenor PV harus lebih dari 0 bulan.");

  const tmtOk = isPensiun ? true : Boolean(tmt && process && tmt >= process);
  const typeOk = isPensiun ? true : Boolean(type);
  const canEstimate = Boolean(
    product &&
    typeOk &&
    salary > 0 &&
    pvMonths > 0 &&
    process &&
    tmtOk &&
    dob <= process &&
    maxCreditMonths > 0 &&
    !errors.some((e) => e.includes("Tenor GP manual") || e.includes("Tenor GP kurang"))
  );
  if (canEstimate) {
    maxLoan = (salary * 0.9 * (1 - Math.pow(1 + rate, -pvMonths))) / rate;
  }
  return { errors, ready: true, ageLimit, maxCreditMonths, ppMonths, gpMonths, pvMonths, maxLoan, canEstimate };
}

function computeAgeLocal(dob, process) {
  if (!dob || !process) return { years: 0, months: 0 };
  let years = process.getFullYear() - dob.getFullYear();
  let months = process.getMonth() - dob.getMonth();
  const days = process.getDate() - dob.getDate();
  if (days < 0) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return { years, months };
}

function datedifMonthsLocal(from, to) {
  if (!from || !to) return 0;
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return months;
}

function resolveMestikaClientConfig(cfg = {}) {
  const safeCfg = cfg && typeof cfg === "object" ? cfg : {};
  const isUpgraded = safeCfg.policyVersion === "tba-mstk-20261127-v2";
  const regulerMaxAgeYears =
    !isUpgraded && (safeCfg.regulerMaxAgeYears === undefined || safeCfg.regulerMaxAgeYears === 65)
      ? 66
      : (safeCfg.regulerMaxAgeYears ?? 66);
  return {
    ...safeCfg,
    regulerMaxAgeYears
  };
}

function computeMestikaRecommendation(d, cfg = {}) {
  const mstCfg = resolveMestikaClientConfig(cfg);
  const process = parseIsoDateLocal(d.mestika_process_iso);
  const dob = parseIsoDateLocal(d.mestika_birth_iso);
  const salaryInput = Number(d.salary || 0);
  const salaryType = d.mestika_salary_type === "idpb" ? "idpb" : "pensiun";

  const regulerMaxAge = mstCfg.regulerMaxAgeYears ?? 66;
  const maxEntryAge = mstCfg.maxEntryAgeYears ?? 69;
  const endAgeYears = mstCfg.maxEndAgeYears ?? 79;
  const endAgeMonths = mstCfg.maxEndAgeMonths ?? 11;
  const maxTenorCap = mstCfg.maxTenorMonths ?? 240;
  const batasPlafond = mstCfg.maxPlafondAbsolute ?? 500000000;
  const dsrPct = mstCfg.maxInstallmentRatio ?? 99.0;
  const deductionPct = mstCfg.pensionDeductionPercent ?? 13.0;
  const costPct = mstCfg.disbursementCostPercent ?? mstCfg.provisionRatePercent ?? 22.0;

  const basicSalary = salaryType === "pensiun"
    ? salaryInput * (1 - deductionPct / 100)
    : salaryInput;
  const paymentCap = basicSalary * (dsrPct / 100);

  const errors = [];
  if (!process) {
    errors.push("Tanggal proses tidak valid.");
    return { errors, ready: false, regulerMaxAge, maxEntryAge, basicSalary, paymentCap, deductionPct, dsrPct, batasPlafond, canEstimate: false };
  }
  if (!dob) {
    return { errors, ready: false, regulerMaxAge, maxEntryAge, basicSalary, paymentCap, deductionPct, dsrPct, batasPlafond, canEstimate: false };
  }
  if (dob > process) errors.push("Tanggal lahir tidak boleh setelah tanggal proses.");

  const totalAgeMonths = dob <= process ? Math.max(0, datedifMonthsLocal(dob, process)) : 0;
  const exactAgeYearsFloat = totalAgeMonths / 12;
  const ageObj = dob <= process
    ? { years: Math.floor(totalAgeMonths / 12), months: totalAgeMonths % 12 }
    : computeAgeLocal(dob, process);
  const ageLabel = `${ageObj.years} thn ${ageObj.months} bln`;

  const isReguler = exactAgeYearsFloat < regulerMaxAge;
  const productLabel = isReguler ? "Reguler" : "Reguler Plus";
  const rateAnnual = isReguler ? (mstCfg.interestRateAnnual ?? 10.0) : (mstCfg.interestRatePlusAnnual ?? 12.0);
  const rateMonthly = rateAnnual / 100 / 12;

  const endAgeDate = addMonthsClampedLocal(dob, endAgeYears * 12 + endAgeMonths);
  const remainingAgeMonths = datedifMonthsLocal(process, endAgeDate);
  const maxTenor = Math.max(0, Math.min(maxTenorCap, remainingAgeMonths));
  if (dob <= process && maxTenor <= 0) errors.push("Batas usia kredit telah tercapai; sisa tenor tidak positif.");
  if (salaryInput <= 0) {
    errors.push(salaryType === "idpb" ? "Isi Gaji Pokok IDPB untuk menghitung plafond." : "Isi Gaji Pensiun untuk menghitung plafond.");
  }

  // Keputusan CEO: usia >= maxEntryAge (69 thn) tidak ditolak, hanya diterbitkan Notice/Warning
  const ageRejected = false;
  const ageNotice = Boolean(dob <= process && exactAgeYearsFloat >= maxEntryAge && maxTenor > 0);
  const ageNoticeMessage = ageNotice
    ? `Notice Ketentuan Usia: Usia calon debitur (${ageLabel}) telah mencapai ${maxEntryAge} tahun atau lebih (ketentuan standar < ${maxEntryAge} tahun). Simulasi tetap dapat diproses pada skema ${productLabel} (${rateAnnual}% p.a.) hingga usia lunas ${endAgeYears} thn ${endAgeMonths} bln.`
    : "";

  const canEstimate = Boolean(
    dob &&
    process &&
    dob <= process &&
    maxTenor > 0 &&
    basicSalary > 0
  );

  let altPlafond = null;
  let maxPlafond = null;
  if (canEstimate) {
    altPlafond = (paymentCap * (1 - Math.pow(1 + rateMonthly, -maxTenor))) / rateMonthly;
    maxPlafond = Math.min(batasPlafond, altPlafond);
  }

  return {
    errors,
    ready: true,
    ageObj,
    ageLabel,
    ageRejected,
    ageNotice,
    ageNoticeMessage,
    regulerMaxAge,
    maxEntryAge,
    productLabel,
    rateAnnual,
    costPct,
    endAgeYears,
    endAgeMonths,
    endAgeDate,
    remainingAgeMonths,
    maxTenor,
    basicSalary,
    paymentCap,
    deductionPct,
    dsrPct,
    batasPlafond,
    altPlafond,
    maxPlafond,
    canEstimate
  };
}

function nextMonth25IsoLocal(baseIso) {
  const d = parseIsoDateLocal(baseIso) || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function nextMonthFirstIsoLocal(baseIso) {
  const d = parseIsoDateLocal(baseIso) || new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
}

function roundHalfUpLocal(value, decimals = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const factor = Math.pow(10, decimals);
  const clean = Number((num * factor).toPrecision(12));
  return (clean >= 0 ? Math.floor(clean + 0.5) : Math.ceil(clean - 0.5)) / factor;
}

function pvWithFvLocal(monthlyRate, nMonths, pmtVal, fvVal = 0) {
  if (nMonths <= 0) return 0;
  if (monthlyRate === 0) return pmtVal * nMonths + fvVal;
  const factor = Math.pow(1 + monthlyRate, nMonths);
  return (pmtVal * (factor - 1) / monthlyRate + fvVal) / factor;
}

function isLastDayOfFebLocal(dateObj) {
  if (!dateObj || dateObj.getMonth() !== 1) return false;
  const year = dateObj.getFullYear();
  return dateObj.getDate() === new Date(year, 2, 0).getDate();
}

function days360USLocal(startDate, endDate) {
  let y1 = startDate.getFullYear();
  let m1 = startDate.getMonth() + 1;
  let d1 = startDate.getDate();
  let y2 = endDate.getFullYear();
  let m2 = endDate.getMonth() + 1;
  let d2 = endDate.getDate();

  const startLastFeb = isLastDayOfFebLocal(startDate);
  const endLastFeb = isLastDayOfFebLocal(endDate);
  if (startLastFeb && endLastFeb) d2 = 30;
  if (startLastFeb) d1 = 30;
  if (d2 === 31 && d1 >= 30) d2 = 30;
  if (d1 === 31) d1 = 30;
  return (y2 - y1) * 360 + (m2 - m1) * 30 + (d2 - d1);
}

function getNearestAge30_360Local(dobDate, startDate) {
  if (!dobDate || !startDate || isNaN(dobDate.getTime()) || isNaN(startDate.getTime())) return 0;
  const d360 = days360USLocal(dobDate, startDate);
  if (d360 < 0) return 0;
  return Math.floor((d360 + 180) / 360);
}

function computeExactAgeLocal(dob, process) {
  if (!dob || !process) return { years: 0, months: 0, days: 0, totalMonths: 0, exactText: "-" };
  let years = process.getFullYear() - dob.getFullYear();
  let months = process.getMonth() - dob.getMonth();
  let days = process.getDate() - dob.getDate();
  if (days < 0) {
    months -= 1;
    const prevMonthDays = new Date(process.getFullYear(), process.getMonth(), 0).getDate();
    days += prevMonthDays;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalMonths = Math.max(0, years * 12 + months);
  return {
    years,
    months,
    days,
    totalMonths,
    exactText: `${years} Tahun ${months} Bulan ${days} Hari`
  };
}

function computeBsiLiveRecommendation(d, cfg = {}) {
  const dob = parseIsoDateLocal(d.bsi_birth_iso);
  const cairDate = parseIsoDateLocal(d.bsi_proyeksi_cair) || parseIsoDateLocal(todayIsoLocal());
  const startAngsuranDate = parseIsoDateLocal(d.bsi_start_angsuran) || (cairDate ? new Date(cairDate.getFullYear(), cairDate.getMonth() + 1, 1) : new Date());

  const subProduct = d.bsi_sub_product === "PP3" ? "PP3" : "PP10";
  const prodCfg = cfg?.products?.[subProduct] || cfg || {};
  const activeCfg = prodCfg.activePhase || prodCfg;
  const retiredCfg = prodCfg.retiredPhase || prodCfg;
  const loanCfg = prodCfg.loan || prodCfg;
  const simasCfg = prodCfg.insurance || prodCfg.simasInsurance || {};

  const gp = Math.max(0, Number(d.gaji_pokok || 0));
  const um = Math.max(0, Number(d.uang_makan || 0));
  const tr1 = Math.max(0, Number(d.tunjangan_rutin_1 || 0));
  const tr3 = Math.max(0, Number(d.tunjangan_rutin_3 || 0));
  const tl1 = Math.max(0, Number(d.tunjangan_lain_1 || 0));
  const tht = Math.max(0, Number(d.tht || 0));
  const pensionSalary = Math.max(0, Number(d.pension_salary || 0));

  const w = activeCfg.incomeWeights || {
    gajiPokok: 100,
    uangMakan: 90,
    tunjanganRutin1Bln: 90,
    tunjanganRutin3Bln: 50,
    tunjanganLain1Bln: 80,
    tht: 75
  };

  const recognizedSalaryRaw =
    gp * (Number(w.gajiPokok) / 100) +
    um * (Number(w.uangMakan) / 100) +
    tr1 * (Number(w.tunjanganRutin1Bln) / 100) +
    tr3 * (Number(w.tunjanganRutin3Bln) / 100) +
    tl1 * (Number(w.tunjanganLain1Bln) / 100);
  const recognizedSalary = Math.round(recognizedSalaryRaw);
  const thtRecognized = Math.round(tht * ((Number(w.tht) || 75) / 100));

  const statusGaji = d.bsi_status_gaji || "payroll";
  const dbrPayroll = Number(activeCfg.dbrActivePayroll) || 70;
  const dbrColek = Number(activeCfg.dbrActivePayrollColek) || 80;
  const dbrNonPayroll = Number(activeCfg.dbrActiveNonPayroll) || 50;
  const chosenColekDbr = Number(d.bsi_dbr_chosen) === 80 ? Math.min(dbrColek, 80) : dbrPayroll;
  const dbrRate = statusGaji === "non_payroll"
    ? dbrNonPayroll
    : statusGaji === "comitted_payroll"
    ? chosenColekDbr
    : dbrPayroll;
  const dbrLabel = statusGaji === "comitted_payroll"
    ? "Comitted Payroll"
    : statusGaji === "non_payroll"
    ? "Non Payroll"
    : "Payroll";

  const dsrPensionRate = Number(retiredCfg.maxInstallmentRatioPercent ?? retiredCfg.dsrMaxPercent ?? prodCfg.dsrPensionMax) || 90;

  const angsuranBsi = Math.max(0, Number(d.angsuran_bsi || 0));
  const angsuranSelainBsi = Math.max(0, Number(d.angsuran_selain_bsi || 0));
  let akseptasiAktifRaw = 0;
  if (statusGaji === "payroll") {
    akseptasiAktifRaw = Math.max(0, recognizedSalaryRaw - angsuranBsi) * (dbrRate / 100);
  } else {
    akseptasiAktifRaw = Math.max(0, recognizedSalaryRaw - angsuranBsi - angsuranSelainBsi) * (dbrRate / 100);
  }
  const akseptasiAktif = Math.floor(Math.max(0, akseptasiAktifRaw));
  const akseptasiPensiunRaw = Math.max(0, pensionSalary * (dsrPensionRate / 100));
  const akseptasiPensiun = Math.floor(akseptasiPensiunRaw);

  const isAtribusi = d.bsi_skema !== "Non-Atribusi";
  const baseRateAktifAnnual = Number(String(d.bsi_price_aktif || "9.25").replace(",", ".")) || 9.25;
  const baseRatePensiunAnnual = Number(String(d.bsi_price_pensiun || "10.50").replace(",", ".")) || 10.50;

  const maxEndMonths = Number(loanCfg.maxMaturityAgeMonths) || (
    (Number(loanCfg.maxEndAgeYears) || 74) * 12 +
    (Number.isFinite(Number(loanCfg.maxEndAgeMonths)) ? Number(loanCfg.maxEndAgeMonths) : (subProduct === "PP3" ? 6 : 4))
  );
  const maxEndYears = Math.floor(maxEndMonths / 12);
  const maxEndMonthsPart = maxEndMonths % 12;
  const maxTenorCap = Number(loanCfg.maxTenorMonths) || (subProduct === "PP3" ? 240 : 180);
  const maxPlafondAbs = Number(loanCfg.maxPlafondAbsolute) || 800000000;
  const minPlafondAbs = Number(loanCfg.minPlafondAbsolute) || 10000000;
  const maxActiveMonthsAllowed = Number(activeCfg.maxMonthsToRetirement) || (subProduct === "PP3" ? 36 : 120);

  if (!dob || !cairDate) {
    return {
      ready: false,
      recognizedSalary,
      thtRecognized,
      dbrRate,
      dbrLabel,
      dsrPensionRate,
      akseptasiAktif,
      akseptasiPensiun,
      baseRateAktifAnnual,
      baseRatePensiunAnnual,
      maxEndYears,
      maxEndMonthsPart,
      maxTenorCap,
      maxPlafondAbs,
      minPlafondAbs,
      policyVersion: prodCfg.policyVersion || null
    };
  }

  const ageObj = computeExactAgeLocal(dob, cairDate);
  const nearestAge = getNearestAge30_360Local(dob, cairDate);
  const bupAge = Math.max(55, Number(d.bup_age || 58));
  const bupAttainmentYear = dob.getFullYear() + bupAge;
  const explicitBupYear = Number(d.tmt_pensiun_year) || 0;
  const targetBupYear = explicitBupYear >= 1990 ? explicitBupYear : bupAttainmentYear;
  const isDecemberBirth = dob.getMonth() === 11;
  const decemberBupYearWarning = isDecemberBirth && explicitBupYear === bupAttainmentYear + 1;
  const bupDate = new Date(targetBupYear, dob.getMonth() + 1, 1);
  const rawDaysToBup = (bupDate.getTime() - cairDate.getTime()) / (1000 * 60 * 60 * 24);
  const actualMonthsToBup = rawDaysToBup > 0 ? Math.max(0, Math.round(rawDaysToBup / 30.5)) : 0;

  const endAgeLimitDate = addMonthsClampedLocal(dob, maxEndMonths);
  const endAgeLimitIso = `${endAgeLimitDate.getFullYear()}-${String(endAgeLimitDate.getMonth() + 1).padStart(2, "0")}-${String(endAgeLimitDate.getDate()).padStart(2, "0")}`;
  const remainingAgeMonths = Math.max(0, fullMonthsLocal(cairDate, endAgeLimitDate));
  let maxTenor = 0;
  for (let t = 1; t <= maxTenorCap; t++) {
    if (addMonthsClampedLocal(startAngsuranDate, t - 1) <= endAgeLimitDate) {
      maxTenor = t;
    } else {
      break;
    }
  }

  const rawReqTenor = Number(d.bsi_req_tenor);
  const requestedTenor = Number.isInteger(rawReqTenor) && rawReqTenor > 0
    ? rawReqTenor
    : (maxTenor > 0 ? maxTenor : maxTenorCap);
  const activeMonths = actualMonthsToBup > 0 ? Math.min(requestedTenor, actualMonthsToBup) : 0;
  const pensionMonths = Math.max(0, requestedTenor - activeMonths);

  const selesaiAngsuranDate = addMonthsClampedLocal(startAngsuranDate, Math.max(0, requestedTenor - 1));
  const selesaiAngsuranIso = `${selesaiAngsuranDate.getFullYear()}-${String(selesaiAngsuranDate.getMonth() + 1).padStart(2, "0")}-${String(selesaiAngsuranDate.getDate()).padStart(2, "0")}`;
  const endLoanAgeObj = computeExactAgeLocal(dob, selesaiAngsuranDate);
  const maturityAgeValid = requestedTenor >= 1 && requestedTenor <= maxTenorCap && selesaiAngsuranDate <= endAgeLimitDate;

  // Rekomendasi produk berdasarkan usia & sisa bulan ke BUP
  let recommendedSubProduct = "PP10";
  let ageStatusTone = "emerald"; // "emerald" | "amber" | "red"
  let ageRecommendationTitle = "Memenuhi Syarat Usia & Masa Aktif (Dekade Berkah PP10)";
  let ageRecommendationDetail = `Sisa masa aktif ${actualMonthsToBup} bulan ke BUP (${targetBupYear}). Direkomendasikan menggunakan 1. Prapen 10 Tahun (PP10 Dekade Berkah).`;

  if (nearestAge < 45 || nearestAge > 65) {
    ageStatusTone = "red";
    ageRecommendationTitle = `Usia Asuransi Simas (${nearestAge} Thn) Di Luar Rentang 45–65 Tahun`;
    ageRecommendationDetail = "Ketentuan Underwriting PT Asuransi Simas Jiwa mensyaratkan usia masuk Nearest Birthday antara 45 s.d. 65 tahun.";
  } else if (maxTenor < 12) {
    ageStatusTone = "red";
    ageRecommendationTitle = `Batas Usia Maksimal Kredit (${maxEndYears} Thn ${maxEndMonthsPart} Bln) Tercapai`;
    ageRecommendationDetail = `Sisa waktu ke batas usia ${maxEndYears} tahun ${maxEndMonthsPart} bulan kurang dari 12 bulan.`;
  } else if (!maturityAgeValid) {
    ageStatusTone = "red";
    ageRecommendationTitle = `Tenor ${requestedTenor} Bln Melebihi Batas Usia Lunas (${maxEndYears} Thn ${maxEndMonthsPart} Bln)`;
    ageRecommendationDetail = `Angsuran terakhir (${fmtDate(selesaiAngsuranIso)}) melewati tanggal batas usia lunas (${fmtDate(endAgeLimitIso)}). Maksimal tenor yang memenuhi batas usia adalah ${maxTenor} bulan.`;
  } else if (actualMonthsToBup <= 0) {
    recommendedSubProduct = "SUDAH_PENSIUN";
    ageStatusTone = "red";
    ageRecommendationTitle = "Nasabah Sudah Memasuki Masa Pensiun (0 Bulan Aktif)";
    ageRecommendationDetail = `Tanggal BUP (${fmtDate(`${targetBupYear}-${String(dob.getMonth() + 2 > 12 ? 1 : dob.getMonth() + 2).padStart(2, "0")}-01`)}) telah terlewati. Gunakan skema Pensiun Reguler.`;
  } else if (actualMonthsToBup > 120) {
    recommendedSubProduct = "BELUM_MASUK_JENDELA";
    ageStatusTone = "amber";
    ageRecommendationTitle = `Sisa Masa Aktif ${actualMonthsToBup} Bulan (> 120 Bulan / 10 Tahun)`;
    ageRecommendationDetail = "Melebihi batas maksimal masa aktif Prapensiun 10 Tahun (120 bulan). Periksa kembali Tanggal Lahir atau Usia BUP (58/60/65).";
  } else if (actualMonthsToBup <= 36) {
    recommendedSubProduct = "PP3";
    ageStatusTone = "emerald";
    ageRecommendationTitle = `Sisa Aktif ≤ 36 Bulan (${actualMonthsToBup} Bln) — Cocok PP3 Tri Berkah / PP10`;
    ageRecommendationDetail = `Nasabah sangat ideal memilih 2. Prapen 3 Tahun (PP3 Tri Berkah — pokok masa aktif ringan Rp10.000/bln, juga bisa Non-Payroll) atau 1. Prapen 10 Tahun (PP10).`;
  } else if (subProduct === "PP3" && actualMonthsToBup > 36) {
    recommendedSubProduct = "PP10";
    ageStatusTone = "amber";
    ageRecommendationTitle = `Sisa Aktif ${actualMonthsToBup} Bulan (> 36 Bln) — Wajib Ganti ke Prapen 10 Tahun`;
    ageRecommendationDetail = "Skema 2. Prapen 3 Tahun (PP3) hanya untuk sisa masa aktif ≤ 36 bulan. Klik tombol rekomendasi untuk beralih ke 1. Prapen 10 Tahun (PP10).";
  }

  // Simas Jiwa Tarif & Premi Live
  const defaultBuf = Number.isInteger(Number(simasCfg.bufferDefaultMonths)) ? Number(simasCfg.bufferDefaultMonths) : 0;
  const insBufferMonths = d.bsi_insurance_buffer_months !== undefined && d.bsi_insurance_buffer_months !== ""
    ? Math.max(0, Number(d.bsi_insurance_buffer_months))
    : defaultBuf;
  const insTotalMonths = requestedTenor + insBufferMonths;
  const insYears = Math.floor(Math.max(0, insTotalMonths) / 12);
  const insRemMonths = Math.max(0, insTotalMonths) % 12;
  const endCoverageAge = nearestAge + insYears + insRemMonths / 12;
  const maxUpAllowed = (nearestAge > 64 || endCoverageAge > 70) ? 500000000 : 1000000000;
  const mcuThreshold = nearestAge >= 56 ? 500000000 : (nearestAge >= 51 ? 800000000 : 1000000000);

  const ageRow = simasCfg.decreasingRateTable?.[nearestAge];
  let tarifPerMil = 0;
  if (Array.isArray(ageRow) && insTotalMonths >= 1 && insTotalMonths <= 240) {
    if (insTotalMonths < 12) {
      const mult = simasCfg.monthMultipliers?.[insTotalMonths] || 0;
      tarifPerMil = roundHalfUpLocal(mult * (Number(ageRow[0]) || 0), 2);
    } else {
      const y1 = Number(ageRow[insYears - 1]) || 0;
      const y2 = insRemMonths > 0 ? (Number(ageRow[insYears]) || 0) : y1;
      const rawRate = insRemMonths > 0 ? (y1 + (y2 - y1) * (insRemMonths / 12)) : y1;
      tarifPerMil = roundHalfUpLocal(rawRate, 2);
    }
  }

  const calcSimasForPlafond = (pVal) => {
    if (!pVal || pVal <= 0 || tarifPerMil <= 0) {
      return { santunan: 0, premi: 0 };
    }
    const q = tarifPerMil / 1000;
    const santunanRaw = isAtribusi && q > 0 && q < 1 ? (pVal / (1 - q)) : pVal;
    const premiRaw = isAtribusi ? (tarifPerMil * santunanRaw) / 1000 : (tarifPerMil * pVal) / 1000;
    return {
      santunan: Math.round(santunanRaw),
      premi: Math.round(premiRaw)
    };
  };

  // Hitung Rekomendasi Plafond Maksimal (Iterasi Konvergen sama persis dengan Backend, independen dari bsi_req_loan)
  const manualIns = Math.max(0, Number(d.bsi_manual_insurance || 0));
  const simasMaxPrincipal = isAtribusi && tarifPerMil > 0 && tarifPerMil < 1000
    ? Math.floor((maxUpAllowed * (1 - tarifPerMil / 1000)) / 1000000) * 1000000
    : maxUpAllowed;
  const effectivePlafondCap = Math.max(0, Math.min(maxPlafondAbs, simasMaxPrincipal));

  let maxPlafond = 0;
  if (
    maturityAgeValid &&
    activeMonths > 0 &&
    activeMonths <= maxActiveMonthsAllowed &&
    akseptasiAktifRaw > 0 &&
    pensionMonths > 0 &&
    akseptasiPensiunRaw > 0 &&
    effectivePlafondCap >= minPlafondAbs &&
    (manualIns > 0 || (insTotalMonths >= 1 && insTotalMonths <= 240 && tarifPerMil > 0))
  ) {
    let candP = Math.min(400000000, effectivePlafondCap);
    for (let iter = 0; iter < 8; iter++) {
      const simCand = calcSimasForPlafond(candP);
      const atribNominal = !isAtribusi ? 0 : (manualIns > 0 ? manualIns : simCand.premi);
      const atribPerBln = requestedTenor > 0 ? atribNominal / requestedTenor : 0;
      const hasAtrib = isAtribusi && atribNominal > 0;

      if (subProduct === "PP3") {
        const availAktif = akseptasiAktifRaw - atribPerBln - 10000;
        const capAktif = availAktif > 0 ? Math.floor(((availAktif * 12) / (baseRateAktifAnnual / 100)) / 1000000) * 1000000 : 0;
        const ratePenCap = (baseRatePensiunAnnual / 100) + (hasAtrib ? 0.01 : 0);
        const availPen = akseptasiPensiunRaw - atribPerBln;
        const capPen = availPen > 0 ? Math.floor(pvWithFvLocal(ratePenCap / 12, pensionMonths, availPen, 0) / 1000000) * 1000000 : 0;
        maxPlafond = Math.max(0, Math.min(effectivePlafondCap, capAktif, capPen));
      } else {
        const rateAktCap = (baseRateAktifAnnual / 100) + (hasAtrib ? 0.001 : 0);
        const ratePenCap = (baseRatePensiunAnnual / 100) + (hasAtrib ? 0.01 : 0);
        const availAkt = akseptasiAktif - atribPerBln;
        const availPen = akseptasiPensiunRaw - atribPerBln;
        if (availAkt > 0 && availPen > 0) {
          const pvPen = pvWithFvLocal(ratePenCap / 12, pensionMonths, availPen, 0);
          const rawPvAkt = pvWithFvLocal(rateAktCap / 12, activeMonths, availAkt, pvPen);
          maxPlafond = Math.max(0, Math.min(effectivePlafondCap, Math.floor(rawPvAkt / 1000000) * 1000000));
        } else {
          maxPlafond = 0;
        }
      }
      if (maxPlafond <= 0 || Math.abs(maxPlafond - candP) < 1000000) break;
      candP = maxPlafond;
    }
    if (maxPlafond < minPlafondAbs) maxPlafond = 0;
  }

  const evalPlafond = Number(d.bsi_req_loan) > 0 ? Number(d.bsi_req_loan) : maxPlafond;
  const simasLive = calcSimasForPlafond(evalPlafond);
  const effectivePremi = manualIns > 0 ? manualIns : simasLive.premi;
  const taksasiMmq = evalPlafond > 0 ? Math.ceil((evalPlafond * 1.02) / 1000000) * 1000000 : 0;

  let mcuStatus = "Non Medical Check Up (Auto Acceptance)";
  if (simasLive.santunan > maxUpAllowed || evalPlafond > maxUpAllowed) {
    mcuStatus = `Melebihi Maks UP Rp${(maxUpAllowed / 1e6).toFixed(0)} Juta`;
  } else if (nearestAge >= 56 && simasLive.santunan > 500000000) {
    mcuStatus = "Wajib Medical Check Up (MCU — Usia ≥ 56 & UP > 500 Jt)";
  } else if (nearestAge >= 51 && simasLive.santunan > 800000000) {
    mcuStatus = "Wajib Medical Check Up (MCU — Usia 51–55 & UP > 800 Jt)";
  }

  return {
    ready: true,
    ageObj,
    nearestAge,
    bupAge,
    bupAttainmentYear,
    targetBupYear,
    isDecemberBirth,
    decemberBupYearWarning,
    bupDateIso: `${bupDate.getFullYear()}-${String(bupDate.getMonth() + 1).padStart(2, "0")}-01`,
    actualMonthsToBup,
    remainingAgeMonths,
    maxTenor,
    maxTenorCap,
    maxEndYears,
    maxEndMonthsPart,
    maxPlafondAbs,
    minPlafondAbs,
    endAgeLimitIso,
    maturityAgeValid,
    requestedTenor,
    activeMonths,
    pensionMonths,
    selesaiAngsuranIso,
    endLoanAgeObj,
    recommendedSubProduct,
    ageStatusTone,
    ageRecommendationTitle,
    ageRecommendationDetail,
    recognizedSalary,
    thtRecognized,
    dbrRate,
    dbrLabel,
    dsrPensionRate,
    akseptasiAktif,
    akseptasiPensiun,
    baseRateAktifAnnual,
    baseRatePensiunAnnual,
    tarifPerMil,
    insBufferMonths,
    insTotalMonths,
    insYears,
    insRemMonths,
    endCoverageAge: Number(endCoverageAge.toFixed(1)),
    maxUpAllowed,
    mcuThreshold,
    mcuStatus,
    santunanSimas: simasLive.santunan,
    premiSimas: effectivePremi,
    maxPlafond,
    evalPlafond,
    taksasiMmq,
    policyVersion: prodCfg.policyVersion || null
  };
}

function computeAms2LiveRecommendation(d, cfg) {
  const dob = parseIsoDateLocal(d.ams2_birth_iso);
  const at = parseIsoDateLocal(d.ams2_process_iso) || parseIsoDateLocal(todayIsoLocal());
  const salary = Math.max(0, Number(d.salary || 0));
  const principal = Math.max(0, Number(d.ams2_req_loan || 0));
  const n = Math.max(0, Math.floor(Number(d.ams2_req_tenor || 0)));
  const to = d.ams2_takeover_type === "yes" ? Math.max(0, Number(d.take_over || 0)) : 0;

  let age = null;
  if (dob && at) {
    age = at.getFullYear() - dob.getFullYear();
    const m = at.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && at.getDate() < dob.getDate())) age--;
  }

  const maxEntryAge = Number(cfg?.maxEntryAgeYears ?? 84);
  let cat = "—";
  let coopRate = null;
  let coopRatePct = 0;
  let riskRate = 0;
  let riskRatePct = 0;
  if (age !== null && age >= 0) {
    const matchedTier = (cfg?.tiers || []).find((t) => age >= t.minAge && age <= t.maxAge);
    if (matchedTier) {
      cat = matchedTier.name;
      coopRatePct = Number(matchedTier.coopRateAnnual);
      coopRate = coopRatePct / 100;
      riskRatePct = Number(matchedTier.riskReserveRate);
      riskRate = riskRatePct / 100;
    } else if (age <= 75) {
      cat = "Pra Platinum";
      coopRatePct = 17;
      coopRate = 0.17;
      riskRatePct = 20;
      riskRate = 0.2;
    } else if (age <= 80) {
      cat = "Platinum";
      coopRatePct = 19;
      coopRate = 0.19;
      riskRatePct = 25;
      riskRate = 0.25;
    } else if (age <= maxEntryAge) {
      cat = "Post Platinum";
      coopRatePct = 21;
      coopRate = 0.21;
      riskRatePct = 30;
      riskRate = 0.3;
    } else {
      cat = "Di luar kategori";
      coopRate = null;
    }
  }

  const maxEndAgeYears = Number(cfg?.maxEndAgeYears ?? 84);
  const maxEndAgeMonths = Number(cfg?.maxEndAgeMonths ?? 10);
  const maxTenorCap = Number(cfg?.maxTenorMonths ?? 120);
  const finalLimit = dob ? addMonthsClampedLocal(dob, maxEndAgeYears * 12 + maxEndAgeMonths) : null;

  let recMaxTenor = 0;
  if (dob && at && finalLimit) {
    const months = (finalLimit.getFullYear() - at.getFullYear()) * 12 + (finalLimit.getMonth() - at.getMonth());
    const candidateEnd = new Date(at);
    candidateEnd.setMonth(candidateEnd.getMonth() + Math.max(0, months));
    recMaxTenor = Math.max(0, months);
    if (candidateEnd > finalLimit) recMaxTenor = Math.max(0, recMaxTenor - 1);
    recMaxTenor = Math.min(maxTenorCap, recMaxTenor);
  }

  const effectiveTenor = n > 0 ? Math.min(n, maxTenorCap, recMaxTenor || maxTenorCap) : recMaxTenor;
  const cap = salary * 0.95;
  const recRate = coopRate !== null ? coopRate / 12 : null;
  const maxPlafondAbs = Number(cfg?.maxPlafondAbsolute ?? 250000000);

  let recMaxPlafon = 0;
  if (salary > 0 && recRate !== null && effectiveTenor > 0) {
    const maxBySalary = cap * ((1 - Math.pow(1 + recRate, -effectiveTenor)) / recRate);
    recMaxPlafon = Math.min(maxPlafondAbs, Math.floor(maxBySalary / 100000) * 100000);
  }

  let maxPlafondAtMaxTenor = 0;
  if (salary > 0 && recRate !== null && recMaxTenor > 0) {
    const maxBySalaryFull = cap * ((1 - Math.pow(1 + recRate, -recMaxTenor)) / recRate);
    maxPlafondAtMaxTenor = Math.min(maxPlafondAbs, Math.floor(maxBySalaryFull / 100000) * 100000);
  }

  const evalLoan = principal > 0 ? principal : recMaxPlafon;
  const evalTenor = n > 0 ? n : recMaxTenor;
  const pmtCalc = (rMonthly, nper, pvVal) => {
    if (nper <= 0 || pvVal <= 0) return 0;
    if (rMonthly === 0) return pvVal / nper;
    const f = Math.pow(1 + rMonthly, nper);
    return (pvVal * rMonthly * f) / (f - 1);
  };
  const instRaw = coopRate !== null && evalTenor > 0 && evalLoan > 0 ? pmtCalc(coopRate / 12, evalTenor, evalLoan) : 0;
  const proaqRaw = evalLoan * (0.1 + 0.035);
  const riskRaw = evalLoan * riskRate;
  const adminRaw = evalLoan > 0 ? 700000 : 0;
  const totalRaw = proaqRaw + riskRaw + adminRaw;
  const retRaw = instRaw * 3;
  const netRaw = evalLoan - totalRaw - to - retRaw;
  const remainingRaw = salary - instRaw;
  const end = at && evalTenor > 0 ? addMonthsClampedLocal(at, evalTenor) : null;

  return {
    dob,
    at,
    age,
    cat,
    inCategory: coopRate !== null,
    coopRatePct,
    riskRatePct,
    finalLimit,
    end,
    recMaxTenor,
    effectiveTenor,
    recMaxPlafon,
    maxPlafondAtMaxTenor,
    cap: Math.round(cap),
    salary,
    principal,
    n,
    to,
    evalLoan,
    evalTenor,
    installment: Math.round(instRaw),
    proaq: Math.round(proaqRaw),
    risk: Math.round(riskRaw),
    admin: Math.round(adminRaw),
    totalFees: Math.round(totalRaw),
    retention: Math.round(retRaw),
    net: Math.round(netRaw),
    remaining: Math.round(remainingRaw)
  };
}

export default function CalculatorPage() {
  const { user } = useAuth();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const leadId = sp.get("lead");
  const bankParam = sp.get("bank");
  const draftParam = sp.get("draft");
  const [draftSim, setDraftSim] = useState(null);

  const detachLeadQueryParam = () => {
    if (!sp.has("lead")) return;
    const nextParams = new URLSearchParams(sp);
    nextParams.delete("lead");
    setSp(nextParams, { replace: true });
  };
  const [banks, setBanks] = useState([]);
  const [partnerParams, setPartnerParams] = useState(null);
  const [bankKey, setBankKey] = useState(bankParam || "bsi_prapen");
  const [viewStage, setViewStage] = useState(leadId || bankParam || draftParam ? "workspace" : "hub"); // "hub" | "transition" | "workspace"
  const [transitionBankKey, setTransitionBankKey] = useState("");
  const [dapem, setDapem] = useState("TASPEN");
  const [phone, setPhone] = useState("");
  const [simStatus, setSimStatus] = useState("");
  const bank = banks.find((b) => b.key === bankKey);
  const [d, setD] = useState({
    name: "",
    birth: "",
    salary: "",
    take_over: 0,
    // Simulasi AMS V2 — Koperasi Asia Madani Sejahtera Specific:
    ams2_birth_iso: "",
    ams2_process_iso: todayIsoLocal(),
    ams2_takeover_type: "no", // "no" | "yes"
    ams2_req_loan: "",
    ams2_req_tenor: "",
    ams2_pic: "MUHAMMAD TEGUH PRANADA",
    ams2_sm: "",
    ams2_sm_hp: "",
    ams2_marketing: "",
    ams2_marketing_hp: "",
    // BSI Mitraguna Prapensiun (NOS v1.4.6 + Simas Jiwa) — Sesuai Urutan Sheet Akseptasi 1-17:
    bsi_birth_iso: "",
    nip: "",
    bsi_sub_product: "PP10", // "PP10" (1. Prapen 10 Tahun) | "PP3" (2. Prapen 3 Tahun)
    bsi_status_gaji: "payroll", // "payroll" | "comitted_payroll" | "non_payroll"
    bsi_dbr_chosen: "70", // "70" | "80" (khusus Comitted Payroll / Payroll Colek)
    gaji_pokok: "",
    uang_makan: "",
    tunjangan_rutin_1: "",
    tunjangan_rutin_3: "",
    tunjangan_lain_1: "",
    tmt_bekerja: "",
    bup_age: "58",
    tmt_pensiun_year: "",
    tht: "",
    pension_salary: "",
    bsi_req_tenor: "180",
    bsi_price_aktif: "9.25",
    bsi_price_pensiun: "10.50",
    bsi_proyeksi_cair: todayIsoLocal(),
    bsi_start_angsuran: nextMonth25IsoLocal(todayIsoLocal()),
    bsi_skema: "Atribusi", // "Atribusi" (2. Atribusi Asuransi) | "Non-Atribusi" (1. No Atribusi)
    bsi_insurance_buffer_months: "0", // "0" (Sesuai Tenor / Standar Excel) | "6" (Tenor + 6 Bulan)
    bsi_manual_insurance: "",
    buka_blokir_lama: 0,
    pelunasan_lama: 0,
    angsuran_bsi: 0,
    angsuran_selain_bsi: 0,
    bsi_req_loan: "",
    bsi_akad: "MMQ",
    // BSI Pensiun Berkah (Blue Sheets: Akseptasi Pensiun, Pensiun, Rincain keNsb):
    bsi_process_iso: todayIsoLocal(),
    bsi_retired_type: "pensiunan", // "pensiunan" (min 50 thn) | "janda" (min 48 thn)
    bsi_spouse_status: "single", // "single" (100%) | "with_spouse" (98%)
    bsi_flagging: "TASPEN", // "TASPEN" | "TASPEN_CTP" | "ASABRI" | "DAPEN"
    bsi_ratio_basis: "DBR", // "DBR" | "DSR"
    bsi_ratio_pct: "90", // "90" | "70"
    bsi_ongoing_installments: 0,
    // Calc Capital (PS3 CAPITAL — DASA CIPTA BERKARYA) Specific:
    capital_birth_iso: "",
    capital_product: "", // "" | "pra" | "pensiun"
    capital_tmt_iso: "",
    capital_payment_type: "", // "" | "gp" | "non"
    capital_gp_manual: "",
    capital_process_iso: todayIsoLocal(),
    capital_req_loan: "",
    capital_req_tenor: "",
    // Tiga Bermuda Amanah • Bank Mestika (TBA-MSTK 1.0) Specific:
    mestika_birth_iso: "",
    mestika_process_iso: todayIsoLocal(),
    mestika_salary_type: "pensiun", // "pensiun" | "idpb"
    mestika_has_dependents: "tidak", // "tidak" | "ada"
    mestika_dependent_type: "istri", // "istri" | "istri_anak_1" | "istri_anak_2" | "istri_anak_3"
    mestika_req_loan: "",
    mestika_req_tenor: "",
    // Bank BNI Fleksi Pensiun & Pra Purna (MKSA v4 Jul26):
    bni_birth_iso: "",
    bni_process_iso: todayIsoLocal(),
    bni_disbursement_date: "",
    bni_tmt_pensiun_date: "",
    bni_product_code: "4",
    bni_insurance_scheme: "MENURUN",
    bni_dbr_pct: "",
    bni_req_loan: "",
    bni_req_tenor: "",
    bni_blokir_angsuran: "3",
    bni_blokir_tabungan: "1",
    bni_blokir_prapensiun: "10",
    bni_blokir_prapensiun_pra: "10",
  });
  const [mx, setMx] = useState(null);
  const [bniMax, setBniMax] = useState({ status: "idle", loading: false, stale: false, data: null, error: "" });
  const [tl, setTl] = useState("3.5");
  const [mode, setMode] = useState("max");
  const [custom, setCustom] = useState({ plafond: "", tenor: "" });
  const [res, setRes] = useState(null);
  const [sim, setSim] = useState(null);
  const [busy, setBusy] = useState("");
  const [ams2Error, setAms2Error] = useState("");
  const [capError, setCapError] = useState("");
  const [mestikaError, setMestikaError] = useState("");
  const [bniError, setBniError] = useState("");
  const [bsiError, setBsiError] = useState("");
  const [showExistingOblig, setShowExistingOblig] = useState(false);
  const [bsiChoiceOpen, setBsiChoiceOpen] = useState(false);
  const bsiReqSeqRef = useRef(0);
  const bniMaxSeqRef = useRef(0);

  const bniBirthReady = Boolean(parseIsoDateLocal(d.bni_birth_iso));
  const bniProcReady = Boolean(parseIsoDateLocal(d.bni_process_iso));
  const bniSalaryReady = Number(d.salary) > 0;
  const bniProductUnavailable = d.bni_product_code !== "1" && d.bni_product_code !== "4";
  const bniSchemeUnavailable = d.bni_insurance_scheme !== "MENURUN";
  const bniMaxShouldFetch =
    viewStage === "workspace" &&
    bankKey === "bank_bni" &&
    ((bniBirthReady && bniProcReady && bniSalaryReady) || bniProductUnavailable || bniSchemeUnavailable);

  useEffect(() => {
    if (!bniMaxShouldFetch) {
      bniMaxSeqRef.current += 1;
      setBniMax({ status: "idle", loading: false, stale: false, data: null, error: "" });
      return undefined;
    }

    const reqSeq = ++bniMaxSeqRef.current;
    const controller = new AbortController();
    setBniMax((prev) => ({ ...prev, loading: true, stale: true, error: "" }));

    const maxBody = {
      bank_key: "bank_bni",
      birth_date: d.bni_birth_iso || undefined,
      process_date: d.bni_process_iso || undefined,
      bni_product_code: d.bni_product_code,
      bni_insurance_scheme: d.bni_insurance_scheme,
      salary: Number(d.salary) > 0 ? Number(d.salary) : undefined,
      bni_dbr_pct: d.bni_dbr_pct !== "" ? Number(d.bni_dbr_pct) : undefined,
      tenor: String(d.bni_req_tenor ?? "").trim() !== "" ? Number(d.bni_req_tenor) : undefined,
      bni_disbursement_date:
        d.bni_product_code === "4" && String(d.bni_disbursement_date || "").trim() !== ""
          ? d.bni_disbursement_date.trim()
          : undefined,
      bni_tmt_pensiun_date:
        d.bni_product_code === "4" && String(d.bni_tmt_pensiun_date || "").trim() !== ""
          ? d.bni_tmt_pensiun_date.trim()
          : undefined,
    };

    const timer = setTimeout(async () => {
      try {
        const { data } = await api.post("/calc/max", maxBody, { signal: controller.signal });
        if (controller.signal.aborted || reqSeq !== bniMaxSeqRef.current) return;
        setBniMax({ status: "ready", loading: false, stale: false, data, error: "" });
      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.code === "ERR_CANCELED" ||
          err?.name === "CanceledError" ||
          reqSeq !== bniMaxSeqRef.current
        ) {
          return;
        }
        setBniMax({ status: "error", loading: false, stale: false, data: null, error: errMsg(err) });
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      bniMaxSeqRef.current += 1;
      controller.abort();
    };
  }, [
    bniMaxShouldFetch,
    d.bni_birth_iso,
    d.bni_process_iso,
    d.bni_disbursement_date,
    d.bni_tmt_pensiun_date,
    d.bni_product_code,
    d.bni_insurance_scheme,
    d.salary,
    d.bni_dbr_pct,
    d.bni_req_tenor,
    partnerParams?.bank_bni?.maxInstallmentRatio,
    partnerParams?.bank_bni?.revision,
  ]);

  const refreshBniLimits = () => {
    api.get("/calc/limits").then(({ data }) => {
      const limits = data.limits?.bank_bni;
      if (limits) setPartnerParams((prev) => ({ ...prev, bank_bni: limits }));
    }).catch(() => {});
  };

  const handleSelectBank = (targetKey, bsiInitialSubProduct = null) => {
    setTransitionBankKey(targetKey);
    setBankKey(targetKey);
    if (targetKey === "bank_bni") refreshBniLimits();
    if (targetKey === "bsi_prapen" && bsiInitialSubProduct) {
      const today = todayIsoLocal();
      setD((prev) => ({
        ...prev,
        bsi_sub_product: bsiInitialSubProduct,
        bsi_process_iso: prev.bsi_process_iso || today,
        bsi_proyeksi_cair: prev.bsi_proyeksi_cair || today,
        bsi_start_angsuran:
          bsiInitialSubProduct === "PENSIUN"
            ? nextMonthFirstIsoLocal(prev.bsi_proyeksi_cair || today)
            : (prev.bsi_start_angsuran || nextMonth25IsoLocal(today)),
        bsi_req_tenor: bsiInitialSubProduct === "PENSIUN" ? "" : (prev.bsi_req_tenor || "180")
      }));
    }
    reset();
    setViewStage("transition");
    setTimeout(() => {
      setViewStage("workspace");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 360);
  };

  const handleGajiComponentChange = (field, val) => {
    const updated = { ...d, [field]: val };
    const gp = Number(field === "gaji_pokok" ? val : updated.gaji_pokok || 0);
    const um = Number(field === "uang_makan" ? val : updated.uang_makan || 0);
    const tr1 = Number(field === "tunjangan_rutin_1" ? val : updated.tunjangan_rutin_1 || 0);
    const tr3 = Number(field === "tunjangan_rutin_3" ? val : updated.tunjangan_rutin_3 || 0);
    const tl1 = Number(field === "tunjangan_lain_1" ? val : updated.tunjangan_lain_1 || 0);

    // Hitung total recognized jika ada komponen yang diisi sesuai bobot produk aktif
    if (gp > 0 || um > 0 || tr1 > 0 || tr3 > 0 || tl1 > 0) {
      const subProd = updated.bsi_sub_product === "PP3" ? "PP3" : "PP10";
      const prodW =
        partnerParams?.bsi_prapen?.products?.[subProd]?.activePhase?.incomeWeights ||
        partnerParams?.bsi_prapen?.incomeWeights || {
          gajiPokok: 100,
          uangMakan: 90,
          tunjanganRutin1Bln: 90,
          tunjanganRutin3Bln: 50,
          tunjanganLain1Bln: 80
        };
      const calcTotal = Math.round(
        gp * (Number(prodW.gajiPokok ?? 100) / 100) +
        um * (Number(prodW.uangMakan ?? 90) / 100) +
        tr1 * (Number(prodW.tunjanganRutin1Bln ?? 90) / 100) +
        tr3 * (Number(prodW.tunjanganRutin3Bln ?? 50) / 100) +
        tl1 * (Number(prodW.tunjanganLain1Bln ?? 80) / 100)
      );
      updated.salary = calcTotal;
    }
    setD(updated);
    setBsiError("");
    reset();
  };

  useEffect(() => {
    api.get("/banks").then((r) => {
      setBanks(r.data.banks || []);
      if (r.data.banks?.length && !bankKey) setBankKey(r.data.banks[0].key);
    });
    if (user?.role === "super_admin" || user?.role === "admin_ops") {
      api.get("/calc/params").then((r) => {
        if (r.data?.partners) setPartnerParams(r.data.partners);
      }).catch(() => {});
    } else {
      api.get("/calc/limits").then((r) => {
        if (r.data?.limits) setPartnerParams(r.data.limits);
      }).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (!draftParam) return;
    api.get(`/simulations/${draftParam}`).then(({ data }) => {
      if (data?.status !== "draft") {
        toast.info("Simulasi ini sudah difinalisasi dan tidak lagi berstatus draft.");
        return;
      }
      const ui = data.input?._ui_draft || {};
      setBankKey(ui.bankKey || data.bank_key || "bsi_prapen");
      if (ui.d && typeof ui.d === "object") setD((p) => ({ ...p, ...ui.d }));
      if (ui.tl !== undefined) setTl(String(ui.tl));
      if (ui.mode) setMode(ui.mode);
      if (ui.custom && typeof ui.custom === "object") setCustom((p) => ({ ...p, ...ui.custom }));
      if (ui.phone) setPhone(String(ui.phone));
      setDapem(ui.dapem || data.dapem || "TASPEN");
      setDraftSim(data);
      setViewStage("workspace");
      toast.success(`Draft ${data.sim_no} dimuat. Lengkapi data lalu hitung simulasi final.`);
    }).catch((err) => toast.error(errMsg(err)));
  }, [draftParam]);

  useEffect(() => {
    if (!leadId) return;
    api.get(`/leads/${leadId}`).then(({ data }) =>
      setD((p) => ({
        ...p,
        name: data.name,
        salary: data.pension_salary || "",
        birth: data.birth_date ? data.birth_date.slice(0, 10) : "",
        ams2_birth_iso: data.birth_date ? data.birth_date.slice(0, 10) : "",
        bsi_birth_iso: data.birth_date ? data.birth_date.slice(0, 10) : "",
        capital_birth_iso: data.birth_date ? data.birth_date.slice(0, 10) : "",
        mestika_birth_iso: data.birth_date ? data.birth_date.slice(0, 10) : "",
        bni_birth_iso: data.birth_date ? data.birth_date.slice(0, 10) : "",
      }))
    ).catch(() => toast.error("Leads tidak ditemukan atau bukan milik Anda"));
  }, [leadId]);

  const isBsi = bankKey === "bsi_prapen";
  const isAms2 = bankKey === "ams2";
  const isCapital = bankKey === "bank_capital";
  const isMestika = bankKey === "bank_mestika";
  const isBniFleksi = bankKey === "bank_bni";
  const bniDefaultDbr = String(partnerParams?.bank_bni?.maxInstallmentRatio ?? "");
  const bniDbrOptions = [...new Set([
    bniDefaultDbr, ...(partnerParams?.bank_bni?.dbrPresets || [90, 85, 80, 70]).map(String), d.bni_dbr_pct
  ])].filter((value) => value !== "" || bniDefaultDbr === "");

  const base = () => ({
    bank_key: bankKey,
    name: d.name,
    birth_date: isCapital
      ? d.capital_birth_iso
      : isMestika
      ? d.mestika_birth_iso
      : isBniFleksi
      ? d.bni_birth_iso
      : isBsi
      ? d.bsi_birth_iso
      : isAms2
      ? (d.ams2_birth_iso || ddmmyyyyToIso(d.birth))
      : ddmmyyyyToIso(d.birth),
    salary: Number(d.salary || 0),
    take_over: isCapital
      ? 0
      : isBsi
      ? Number(d.pelunasan_lama || d.take_over || 0)
      : isAms2
      ? (d.ams2_takeover_type === "yes" ? Number(d.take_over || 0) : 0)
      : Number(d.take_over || 0),
    takeover_type: isAms2 ? d.ams2_takeover_type : undefined,
    pic: isAms2 ? d.ams2_pic : undefined,
    sales_manager: isAms2 ? d.ams2_sm : undefined,
    sales_manager_hp: isAms2 ? d.ams2_sm_hp : undefined,
    marketing: isAms2 ? d.ams2_marketing : undefined,
    marketing_hp: isAms2 ? d.ams2_marketing_hp : undefined,
    bsi_status_gaji: d.bsi_status_gaji,
    bsi_dbr_chosen: d.bsi_status_gaji === "comitted_payroll" ? Number(d.bsi_dbr_chosen || 70) : undefined,
    bsi_sub_product: d.bsi_sub_product,
    bsi_akad: d.bsi_akad,
    bsi_skema: d.bsi_skema,
    bup_age: Number(d.bup_age || 58),
    nip: d.nip,
    gaji_pokok: Number(d.gaji_pokok || 0),
    uang_makan: Number(d.uang_makan || 0),
    tunjangan_rutin_1: Number(d.tunjangan_rutin_1 || 0),
    tunjangan_rutin_3: Number(d.tunjangan_rutin_3 || 0),
    tunjangan_lain_1: Number(d.tunjangan_lain_1 || 0),
    tht: Number(d.tht || 0),
    pension_salary: Number(d.pension_salary || 0),
    bsi_tmt_bekerja: d.tmt_bekerja,
    tmt_bekerja: d.tmt_bekerja,
    tmt_pensiun_year: Number(d.tmt_pensiun_year || 0),
    bsi_price_aktif: Number(String(d.bsi_price_aktif || "0").replace(",", ".")) || 0,
    bsi_price_pensiun: Number(String(d.bsi_price_pensiun || "0").replace(",", ".")) || 0,
    bsi_proyeksi_cair: d.bsi_proyeksi_cair,
    bsi_start_angsuran: d.bsi_start_angsuran,
    bsi_insurance_buffer_months: Number(d.bsi_insurance_buffer_months ?? 0),
    bsi_manual_insurance: Number(d.bsi_manual_insurance || 0),
    buka_blokir_lama: Number(d.buka_blokir_lama || 0),
    pelunasan_lama: Number(d.pelunasan_lama || d.take_over || 0),
    angsuran_bsi: Number(d.angsuran_bsi || 0),
    angsuran_selain_bsi: Number(d.angsuran_selain_bsi || 0),
    bsi_retired_type: d.bsi_retired_type || "pensiunan",
    bsi_spouse_status: d.bsi_spouse_status || "single",
    bsi_flagging: d.bsi_flagging || (dapem === "ASABRI" ? "ASABRI" : "TASPEN"),
    bsi_ratio_basis: d.bsi_ratio_basis || "DBR",
    bsi_ratio_pct: Number(d.bsi_ratio_pct || 90),
    ongoing_installments: Number(d.bsi_ongoing_installments || 0),
    // Calc Capital fields:
    capital_product: d.capital_product,
    tmt_pensiun_date: isBniFleksi ? undefined : (d.capital_product === "pensiun" ? "" : d.capital_tmt_iso),
    capital_payment_type: d.capital_product === "pensiun" ? "non" : d.capital_payment_type,
    capital_gp_manual: d.capital_product === "pensiun" ? "" : d.capital_gp_manual,
    process_date: isMestika
      ? d.mestika_process_iso
      : isBniFleksi
      ? d.bni_process_iso
      : isBsi
      ? (d.bsi_sub_product === "PENSIUN" ? (d.bsi_process_iso || d.bsi_proyeksi_cair || todayIsoLocal()) : (d.bsi_proyeksi_cair || todayIsoLocal()))
      : isAms2
      ? (d.ams2_process_iso || todayIsoLocal())
      : d.capital_process_iso,
    // Bank Mestika (TBA-MSTK 1.0) fields:
    mestika_salary_type: d.mestika_salary_type,
    mestika_has_dependents: d.mestika_has_dependents,
    mestika_dependent_type: d.mestika_has_dependents === "ada" ? d.mestika_dependent_type : "",
    // Bank BNI Fleksi (MKSA v4 Jul26) fields:
    bni_product_code: isBniFleksi ? d.bni_product_code : undefined,
    bni_insurance_scheme: isBniFleksi ? d.bni_insurance_scheme : undefined,
    bni_dbr_pct: isBniFleksi && d.bni_dbr_pct !== "" ? Number(d.bni_dbr_pct) : undefined,
    bni_disbursement_date:
      isBniFleksi && d.bni_product_code === "4" && String(d.bni_disbursement_date || "").trim() !== ""
        ? d.bni_disbursement_date.trim()
        : undefined,
    bni_tmt_pensiun_date:
      isBniFleksi && d.bni_product_code === "4" && String(d.bni_tmt_pensiun_date || "").trim() !== ""
        ? d.bni_tmt_pensiun_date.trim()
        : undefined,
    blokir_angsuran_count: isBniFleksi && String(d.bni_blokir_angsuran ?? "").trim() !== "" ? Number(d.bni_blokir_angsuran) : undefined,
    blokir_tabungan_count: isBniFleksi && String(d.bni_blokir_tabungan ?? "").trim() !== "" ? Number(d.bni_blokir_tabungan) : undefined,
    blokir_prapensiun_count: isBniFleksi && String(d.bni_blokir_prapensiun ?? "").trim() !== "" ? Number(d.bni_blokir_prapensiun) : undefined,
  });

  const reset = () => {
    bsiReqSeqRef.current += 1;
    bniMaxSeqRef.current += 1;
    setMx(null);
    setRes(null);
    setSim(null);
    setSimStatus("");
    setAms2Error("");
    setCapError("");
    setMestikaError("");
    setBniError("");
    setBsiError("");
  };

  const approve = async () => {
    setBusy("approve");
    try {
      const { data } = await api.post(`/simulations/${sim.id}/approve`, { phone: phone || null });
      toast.success(`Pengajuan ${data.app_no} dibuat. Lanjutkan upload dokumen.`);
      nav(`/progress?app=${data.id}`);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(""); }
  };

  const approveAsDraft = async () => {
    setBusy("approve");
    try {
      const { data } = await api.post(`/simulations/${sim.id}/approve`, { phone: phone || null, as_draft: true });
      toast.success(`Draft Pengajuan ${data.app_no} tersimpan. Lengkapi dokumen saat data nasabah sudah lengkap.`);
      nav(`/progress?app=${data.id}`);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(""); }
  };

  const cancel = async () => {
    try {
      await api.post(`/simulations/${sim.id}/cancel`);
      setSimStatus("dibatalkan");
      toast.info("Pengajuan dibatalkan. Simulasi tetap tersimpan.");
    } catch (err) { toast.error(errMsg(err)); }
  };

  const calcMax = async (e) => {
    e.preventDefault();
    if (!ddmmyyyyToIso(d.birth)) return toast.error("Pilih atau isi Tanggal Lahir yang valid");
    setBusy("max"); setRes(null); setSim(null);
    try {
      const { data } = await api.post("/calc/max", base());
      setMx(data);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(""); }
  };

  const tlNum = tl === "" ? null : Number(String(tl).replace(",", "."));
  const tlError = isAms2 && tl !== "" && (isNaN(tlNum) || tlNum < 0 || tlNum > 3.5) ? "Tata Laksana tidak boleh negatif atau melebihi 3,5%." : "";

  const isBsiPensiun = isBsi && d.bsi_sub_product === "PENSIUN";
  const bsiRec = isBsi && !isBsiPensiun ? computeBsiLiveRecommendation(d, partnerParams?.bsi_prapen) : null;
  const bsiPenRec = isBsiPensiun
    ? computeBsiPensiunLiveRecommendation(
        {
          ...d,
          birth_date: d.bsi_birth_iso,
          process_date: d.bsi_process_iso || d.bsi_proyeksi_cair || todayIsoLocal(),
          plafond: d.bsi_req_loan,
          tenor: d.bsi_req_tenor,
          bsi_price_pensiun: Number(String(d.bsi_price_pensiun || "10.50").replace(",", ".")) || 10.5
        },
        partnerParams?.bsi_prapen?.products?.PENSIUN
      )
    : null;
  const ams2Rec = isAms2 ? computeAms2LiveRecommendation(d, partnerParams?.ams2) : null;

  const payload = () => {
    if (isAms2) {
      const usePlafond = d.ams2_req_loan ? Number(d.ams2_req_loan) : (ams2Rec?.recMaxPlafon || "");
      const useTenor = d.ams2_req_tenor ? Number(d.ams2_req_tenor) : (ams2Rec?.recMaxTenor || 120);
      return {
        ...base(),
        tata_laksana_pct: 3.5, // Otomatis 3.5% tersembunyi & digabung ke Biaya Provisi dan Akuisisi
        lead_id: leadId || null,
        bank_key: bankKey,
        dapem: dapem || null,
        plafond: usePlafond,
        tenor: useTenor,
      };
    }
    if (isBsi) {
      if (isBsiPensiun) {
        const usePlafond = d.bsi_req_loan ? Number(d.bsi_req_loan) : (bsiPenRec?.maxPlafondSelected || "");
        const useTenor = d.bsi_req_tenor ? Number(d.bsi_req_tenor) : (bsiPenRec?.maxTenor || "");
        return {
          ...base(),
          salary: Number(d.pension_salary || 0),
          tata_laksana_pct: 0,
          lead_id: leadId || null,
          bank_key: bankKey,
          dapem: dapem || null,
          plafond: usePlafond,
          tenor: useTenor,
        };
      }
      const usePlafond = d.bsi_req_loan ? Number(d.bsi_req_loan) : (bsiRec?.maxPlafond || "");
      const useTenor = d.bsi_req_tenor ? Number(d.bsi_req_tenor) : (bsiRec?.maxTenor || 180);
      return {
        ...base(),
        tata_laksana_pct: 0,
        lead_id: leadId || null,
        bank_key: bankKey,
        dapem: dapem || null,
        plafond: usePlafond,
        tenor: useTenor,
      };
    }
    if (isCapital) {
      return {
        ...base(),
        tata_laksana_pct: 0,
        lead_id: leadId || null,
        bank_key: bankKey,
        dapem: dapem || null,
        plafond: d.capital_req_loan ? Number(d.capital_req_loan) : "",
        tenor: d.capital_req_tenor ? Number(d.capital_req_tenor) : "",
      };
    }
    if (isMestika) {
      return {
        ...base(),
        tata_laksana_pct: 0,
        lead_id: leadId || null,
        bank_key: bankKey,
        dapem: dapem || null,
        plafond: d.mestika_req_loan ? Number(d.mestika_req_loan) : "",
        tenor: d.mestika_req_tenor ? Number(d.mestika_req_tenor) : "",
      };
    }
    if (isBniFleksi) {
      return {
        ...base(),
        lead_id: leadId || null,
        bank_key: bankKey,
        dapem: dapem || null,
        plafond: d.bni_req_loan ? Number(d.bni_req_loan) : "",
        tenor: d.bni_req_tenor ? Number(d.bni_req_tenor) : "",
      };
    }
    return {
      ...base(),
      tata_laksana_pct: 0,
      lead_id: leadId || null,
      bank_key: bankKey,
      dapem: dapem || null,
      plafond: mode === "max" ? mx.max_plafond : Number(custom.plafond),
      tenor: mode === "max" ? mx.max_tenor : Number(custom.tenor),
    };
  };

  const capRec = isCapital ? computeCapitalRecommendation(d) : null;
  const mstRec = isMestika ? computeMestikaRecommendation(d, partnerParams?.bank_mestika) : null;

  const calcAms2Submit = async (e) => {
    if (e) e.preventDefault();
    setAms2Error("");
    const errs = [];
    if (!d.name?.trim()) errs.push("Nama lengkap debitur wajib diisi.");
    if (!parseIsoDateLocal(d.ams2_birth_iso)) errs.push("Tanggal lahir wajib diisi.");
    if (!d.salary || Number(d.salary) <= 0) errs.push("Gaji bulanan wajib diisi dan harus lebih dari Rp0.");
    if (ams2Rec && !ams2Rec.inCategory && parseIsoDateLocal(d.ams2_birth_iso)) {
      errs.push("Usia nasabah berada di luar kategori usia produk (maksimal 84 tahun).");
    }
    const usePlafond = d.ams2_req_loan ? Number(d.ams2_req_loan) : (ams2Rec?.recMaxPlafon || 0);
    const useTenor = d.ams2_req_tenor ? Number(d.ams2_req_tenor) : (ams2Rec?.recMaxTenor || 0);
    if (usePlafond <= 0) errs.push("Plafon kredit wajib diisi (atau gunakan rekomendasi plafon maksimal).");
    if (useTenor <= 0) errs.push("Tenor (bulan) wajib diisi (atau gunakan rekomendasi tenor maksimal).");
    if (errs.length > 0) {
      setAms2Error(errs.join(" "));
      toast.error(errs[0]);
      return;
    }

    setBusy("final");
    setSim(null);
    try {
      const pld = payload();
      const { data } = await api.post("/calc/preview", pld);
      setRes(data);
      setViewStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success("Simulasi AMS V2 berhasil dihitung.");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy("");
    }
  };

  const resetAms2Form = () => {
    detachLeadQueryParam();
    setD({
      ...d,
      name: "",
      salary: "",
      take_over: 0,
      ams2_birth_iso: "",
      ams2_process_iso: todayIsoLocal(),
      ams2_takeover_type: "no",
      ams2_req_loan: "",
      ams2_req_tenor: "",
      ams2_pic: "MUHAMMAD TEGUH PRANADA",
      ams2_sm: "",
      ams2_sm_hp: "",
      ams2_marketing: "",
      ams2_marketing_hp: "",
    });
    reset();
    setViewStage("workspace");
  };

  const prefillAms2ChairulSaleh = () => {
    setD({
      ...d,
      name: "CHAIRUL SALEH",
      ams2_birth_iso: "1951-02-24",
      ams2_process_iso: "2026-10-26",
      salary: 2734000,
      ams2_takeover_type: "no",
      take_over: 0,
      ams2_req_loan: 143700000,
      ams2_req_tenor: "109",
      ams2_pic: "MUHAMMAD TEGUH PRANADA",
      ams2_sm: "IRFAN",
      ams2_sm_hp: "",
      ams2_marketing: "IRFAN",
      ams2_marketing_hp: "",
    });
    reset();
    toast.info("Contoh data nasabah (Chairul Saleh) berhasil dimuat.");
  };

  const calcBsiSubmit = async (e) => {
    if (e) e.preventDefault();
    setBsiError("");
    const errs = [];
    if (!d.name?.trim()) errs.push("Nama Calon Debitur wajib diisi.");
    if (!parseIsoDateLocal(d.bsi_birth_iso)) errs.push("Tanggal Lahir wajib diisi.");

    if (d.bsi_sub_product === "PENSIUN") {
      const maxPenPlafond = bsiPenRec?.maxPlafondCap || 350000000;
      const maxPenTenor = bsiPenRec?.maxTenorCap || 180;
      if (Number(d.pension_salary || 0) <= 0) {
        errs.push("Manfaat Pensiun Bulanan wajib diisi dan harus lebih dari Rp0.");
      }
      if (!d.bsi_price_pensiun || Number(String(d.bsi_price_pensiun).replace(",", ".")) <= 0) {
        errs.push("Price Pembiayaan (% p.a.) wajib diisi.");
      }
      if (String(d.bsi_req_loan || "").trim() !== "" && Number(d.bsi_req_loan) <= 0) {
        errs.push("Plafond Pensiun yang diajukan harus lebih dari Rp0 (atau kosongkan untuk otomatis Plafond Maksimal).");
      }
      if (String(d.bsi_req_loan || "").trim() !== "" && Number(d.bsi_req_loan) > maxPenPlafond) {
        errs.push(`Plafond Pensiun Berkah maksimal ${rp(maxPenPlafond)} sesuai ketentuan BSI & Simas Pensiun.`);
      }
      const effTenor = Number(d.bsi_req_tenor) > 0 ? Number(d.bsi_req_tenor) : (bsiPenRec?.maxTenor || 0);
      if (effTenor <= 0 || effTenor > maxPenTenor) {
        errs.push(`Tenor Pensiun Berkah harus antara 1 s.d. ${maxPenTenor} bulan (pastikan usia nasabah memenuhi ketentuan).`);
      }
    } else {
      const maxProdTenor = bsiRec?.maxTenorCap || (d.bsi_sub_product === "PP3" ? 240 : 180);
      if ((bsiRec?.recognizedSalary || 0) <= 0) errs.push("Komponen Penghasilan Aktif (minimal Gaji Pokok) wajib diisi.");
      if (bsiRec?.ready && bsiRec.actualMonthsToBup > 0 && bsiRec.pensionMonths <= 0) {
        errs.push(
          `Tenor (${bsiRec.requestedTenor} bln) harus lebih panjang dari sisa masa aktif ke BUP (${bsiRec.actualMonthsToBup} bln) agar memiliki fase pensiun minimal 1 bulan.`
        );
      }
      if (Number(d.pension_salary || 0) <= 0 && (bsiRec?.pensionMonths || 0) > 0) {
        errs.push("Manfaat Pensiun Bulanan wajib diisi karena tenor melewati masa pensiun (BUP).");
      }
      if (String(d.bsi_req_loan || "").trim() !== "" && Number(d.bsi_req_loan) <= 0) {
        errs.push("Plafond Pra Pensiun yang diajukan harus lebih dari Rp0 (atau kosongkan untuk otomatis Plafond Maksimal).");
      }
      if (String(d.bsi_req_tenor || "").trim() !== "" && (Number(d.bsi_req_tenor) <= 0 || Number(d.bsi_req_tenor) > maxProdTenor)) {
        errs.push(`Tenor Pembiayaan harus antara 1 s.d. ${maxProdTenor} bulan.`);
      }
      if (!d.bsi_price_aktif || Number(String(d.bsi_price_aktif).replace(",", ".")) <= 0) {
        errs.push("Price Saat Aktif (% p.a.) wajib diisi.");
      }
      if (!d.bsi_price_pensiun || Number(String(d.bsi_price_pensiun).replace(",", ".")) <= 0) {
        errs.push("Price Saat Pensiun (% p.a.) wajib diisi.");
      }
    }

    if (errs.length > 0) {
      setBsiError(errs.join(" "));
      toast.error(errs[0]);
      return;
    }

    const reqSeq = ++bsiReqSeqRef.current;
    setBusy("final");
    setSim(null);
    try {
      const pld = payload();
      const [maxResp, prevResp] = await Promise.all([
        api.post("/calc/max", pld),
        api.post("/calc/preview", pld)
      ]);
      if (reqSeq !== bsiReqSeqRef.current) return;
      setMx(maxResp.data);
      setRes(prevResp.data);
      setViewStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success(
        d.bsi_sub_product === "PENSIUN"
          ? "Simulasi BSI Pensiun Berkah berhasil dihitung."
          : "Simulasi BSI Mitraguna Prapensiun berhasil dihitung."
      );
    } catch (err) {
      if (reqSeq === bsiReqSeqRef.current) {
        toast.error(errMsg(err));
      }
    } finally {
      if (reqSeq === bsiReqSeqRef.current) {
        setBusy("");
      }
    }
  };

  const resetBsiForm = () => {
    detachLeadQueryParam();
    const today = todayIsoLocal();
    const keepPen = d.bsi_sub_product === "PENSIUN";
    setD({
      ...d,
      name: "",
      bsi_birth_iso: "",
      nip: "",
      bsi_sub_product: keepPen ? "PENSIUN" : "PP10",
      bsi_status_gaji: "payroll",
      bsi_dbr_chosen: "70",
      gaji_pokok: "",
      uang_makan: "",
      tunjangan_rutin_1: "",
      tunjangan_rutin_3: "",
      tunjangan_lain_1: "",
      tmt_bekerja: "",
      bup_age: "58",
      tmt_pensiun_year: "",
      tht: "",
      pension_salary: "",
      bsi_req_tenor: keepPen ? "" : "180",
      bsi_price_aktif: "9.25",
      bsi_price_pensiun: "10.50",
      bsi_process_iso: today,
      bsi_proyeksi_cair: today,
      bsi_start_angsuran: keepPen ? nextMonthFirstIsoLocal(today) : nextMonth25IsoLocal(today),
      bsi_skema: "Atribusi",
      bsi_insurance_buffer_months: "0",
      bsi_manual_insurance: "",
      buka_blokir_lama: 0,
      pelunasan_lama: 0,
      angsuran_bsi: 0,
      angsuran_selain_bsi: 0,
      bsi_req_loan: "",
      bsi_akad: "MMQ",
      bsi_retired_type: "pensiunan",
      bsi_spouse_status: "single",
      bsi_flagging: "TASPEN",
      bsi_ratio_basis: "DBR",
      bsi_ratio_pct: "90",
      bsi_ongoing_installments: 0,
      salary: "",
      take_over: 0
    });
    reset();
    setViewStage("workspace");
  };

  const prefillBsiPensiunAnchor = () => {
    setD({
      ...d,
      name: BSI_PENSIUN_EXCEL_ANCHOR.name,
      bsi_birth_iso: BSI_PENSIUN_EXCEL_ANCHOR.birth_date,
      nip: "196606101990031002",
      bsi_sub_product: "PENSIUN",
      bsi_process_iso: BSI_PENSIUN_EXCEL_ANCHOR.process_date,
      bsi_proyeksi_cair: BSI_PENSIUN_EXCEL_ANCHOR.bsi_proyeksi_cair,
      bsi_start_angsuran: BSI_PENSIUN_EXCEL_ANCHOR.bsi_start_angsuran,
      pension_salary: BSI_PENSIUN_EXCEL_ANCHOR.pension_salary,
      bsi_req_loan: BSI_PENSIUN_EXCEL_ANCHOR.plafond,
      bsi_req_tenor: String(BSI_PENSIUN_EXCEL_ANCHOR.tenor),
      bsi_price_pensiun: BSI_PENSIUN_EXCEL_ANCHOR.bsi_price_pensiun,
      bsi_retired_type: BSI_PENSIUN_EXCEL_ANCHOR.bsi_retired_type,
      bsi_spouse_status: BSI_PENSIUN_EXCEL_ANCHOR.bsi_spouse_status,
      bsi_flagging: BSI_PENSIUN_EXCEL_ANCHOR.bsi_flagging,
      bsi_ratio_basis: BSI_PENSIUN_EXCEL_ANCHOR.bsi_ratio_basis,
      bsi_ratio_pct: BSI_PENSIUN_EXCEL_ANCHOR.bsi_ratio_pct,
      bsi_ongoing_installments: BSI_PENSIUN_EXCEL_ANCHOR.bsi_ongoing_installments,
      pelunasan_lama: BSI_PENSIUN_EXCEL_ANCHOR.pelunasan_lama,
      take_over: BSI_PENSIUN_EXCEL_ANCHOR.pelunasan_lama,
      bsi_skema: BSI_PENSIUN_EXCEL_ANCHOR.bsi_skema,
      bsi_akad: BSI_PENSIUN_EXCEL_ANCHOR.bsi_akad
    });
    reset();
    toast.info("Contoh Uji Excel BSI Pensiun Berkah (Rp166 Jt • 169 Bln) berhasil dimuat.");
  };

  const prefillBsiSitiHafsah = () => {
    setD({
      ...d,
      name: "SITI HAFSAH",
      bsi_birth_iso: "1976-10-24",
      nip: "1968012220071012004",
      bsi_sub_product: "PP10",
      bsi_status_gaji: "payroll",
      bsi_dbr_chosen: "70",
      gaji_pokok: 4254800,
      uang_makan: 550000,
      tunjangan_rutin_1: 3761240,
      tunjangan_rutin_3: 0,
      tunjangan_lain_1: 0,
      salary: 8134916,
      tmt_bekerja: "2007-01-01",
      bup_age: "60",
      tmt_pensiun_year: "2036",
      tht: 78600000,
      pension_salary: 4600000,
      bsi_req_tenor: "180",
      bsi_price_aktif: "9.25",
      bsi_price_pensiun: "10.50",
      bsi_proyeksi_cair: "2026-11-07",
      bsi_start_angsuran: "2026-11-01",
      bsi_skema: "Atribusi",
      bsi_insurance_buffer_months: "6",
      bsi_manual_insurance: "",
      buka_blokir_lama: 0,
      pelunasan_lama: 0,
      angsuran_bsi: 0,
      angsuran_selain_bsi: 0,
      bsi_req_loan: 480000000,
      bsi_akad: "MMQ",
      take_over: 0
    });
    reset();
    toast.info("Contoh data nasabah berhasil dimuat. Klik 'Hitung Simulasi BSI Prapensiun'.");
  };

  const calcMestikaSubmit = async (e) => {
    if (e) e.preventDefault();
    setMestikaError("");
    const rec = computeMestikaRecommendation(d, partnerParams?.bank_mestika);
    const rawErrs = [...rec.errors];
    if (!d.name?.trim()) rawErrs.push("Nama Debitur wajib diisi.");
    if (!parseIsoDateLocal(d.mestika_birth_iso)) rawErrs.push("Tanggal Lahir wajib diisi.");
    if (!parseIsoDateLocal(d.mestika_process_iso)) rawErrs.push("Tanggal Proses wajib diisi dengan tanggal valid.");
    if (!d.salary || Number(d.salary) <= 0) {
      rawErrs.push(
        d.mestika_salary_type === "idpb"
          ? "Gaji Pokok IDPB wajib diisi dan harus lebih dari Rp0."
          : "Gaji Pensiun wajib diisi dan harus lebih dari Rp0."
      );
    }
    if (String(d.mestika_req_loan || "").trim() !== "" && Number(d.mestika_req_loan) <= 0) {
      rawErrs.push("Plafond Kredit yang Diajukan harus lebih dari Rp0.");
    }
    if (
      String(d.mestika_req_tenor || "").trim() !== "" &&
      (!Number.isInteger(Number(d.mestika_req_tenor)) || Number(d.mestika_req_tenor) <= 0)
    ) {
      rawErrs.push("Tenor Kredit yang Diajukan harus berupa bilangan bulat lebih dari 0.");
    }
    const errs = Array.from(new Set(rawErrs));
    if (errs.length || !rec.canEstimate) {
      setMestikaError(errs.join(" ") || "Data belum cukup untuk menetapkan hasil simulasi Bank Mestika.");
      setRes(null);
      setSim(null);
      return;
    }
    setBusy("final");
    setSim(null);
    try {
      const { data } = await api.post("/calc/preview", payload());
      if (data.mestika_details?.errors?.length) {
        setMestikaError(data.mestika_details.errors.join(" "));
        setRes(null);
      } else {
        setRes(data);
        setViewStage("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy("");
    }
  };

  const resetMestikaForm = () => {
    detachLeadQueryParam();
    setD({
      ...d,
      name: "",
      salary: "",
      take_over: 0,
      mestika_birth_iso: "",
      mestika_process_iso: todayIsoLocal(),
      mestika_salary_type: "pensiun",
      mestika_has_dependents: "tidak",
      mestika_dependent_type: "istri",
      mestika_req_loan: "",
      mestika_req_tenor: "",
    });
    reset();
    setViewStage("workspace");
  };

  const calcCapitalSubmit = async (e) => {
    if (e) e.preventDefault();
    setCapError("");
    const rec = computeCapitalRecommendation(d);
    const rawErrs = [...rec.errors];
    if (!d.name?.trim()) rawErrs.push("Nama Debitur wajib diisi.");
    if (!parseIsoDateLocal(d.capital_birth_iso)) rawErrs.push("Tanggal Lahir wajib diisi.");
    if (!d.salary || Number(d.salary) <= 0) rawErrs.push("Gaji Bulanan wajib diisi dan harus lebih dari Rp0.");
    if (!d.capital_product) rawErrs.push("Produk Kredit wajib dipilih.");
    if (d.capital_product === "pra" && !d.capital_payment_type) rawErrs.push("Tipe Angsuran wajib dipilih untuk Pra Pensiun.");
    if (!parseIsoDateLocal(d.capital_process_iso)) {
      rawErrs.push("Tanggal Proses wajib diisi dengan tanggal valid.");
    }
    if (d.capital_product === "pra" && !parseIsoDateLocal(d.capital_tmt_iso)) {
      rawErrs.push("TMT Pensiun wajib diisi untuk produk Pra Pensiun.");
    }
    if (String(d.capital_req_loan || "").trim() !== "" && Number(d.capital_req_loan) <= 0) {
      rawErrs.push("Plafond Kredit yang Diajukan harus lebih dari Rp0.");
    }
    if (String(d.capital_req_tenor || "").trim() !== "" && (!Number.isInteger(Number(d.capital_req_tenor)) || Number(d.capital_req_tenor) <= 0)) {
      rawErrs.push("Tenor Kredit yang Diajukan harus berupa bilangan bulat lebih dari 0.");
    }
    const errs = Array.from(new Set(rawErrs));
    const gpManualMismatch = errs.some((er) => er.includes("Tenor GP manual") || er.includes("Tenor GP kurang"));
    if (errs.length || !rec.canEstimate || gpManualMismatch) {
      setCapError(errs.join(" ") || "Data belum cukup untuk menetapkan hasil simulasi yang valid.");
      setRes(null);
      setSim(null);
      return;
    }
    setBusy("final");
    setSim(null);
    try {
      const { data } = await api.post("/calc/preview", payload());
      if (data.capital_details?.errors?.length) {
        setCapError(data.capital_details.errors.join(" "));
        setRes(null);
      } else {
        setRes(data);
        setViewStage("result");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy("");
    }
  };

  const resetCapitalForm = () => {
    detachLeadQueryParam();
    setD({
      ...d,
      name: "",
      salary: "",
      capital_birth_iso: "",
      capital_product: "",
      capital_tmt_iso: "",
      capital_payment_type: "",
      capital_gp_manual: "",
      capital_process_iso: todayIsoLocal(),
      capital_req_loan: "",
      capital_req_tenor: "",
    });
    reset();
    setViewStage("workspace");
  };

  const calcFinal = async () => {
    if (isAms2 && (tl === "" || tlError)) return toast.error(tlError || "Masukkan persentase Tata Laksana");
    if (mode === "custom" && (!custom.plafond || !custom.tenor)) return toast.error("Lengkapi plafond dan tenor");
    setBusy("final"); setSim(null);
    try {
      const { data } = await api.post("/calc/preview", payload());
      setRes(data);
      setViewStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(""); }
  };

  const backToEditSimulation = () => {
    setViewStage("workspace");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetCurrentBankFromZero = () => {
    detachLeadQueryParam();
    if (isAms2) return resetAms2Form();
    if (isBsi) return resetBsiForm();
    if (isCapital) return resetCapitalForm();
    if (isMestika) return resetMestikaForm();
    if (isBniFleksi) return resetBniFleksiForm();
    setD({ ...d, name: "", birth: "", salary: "", take_over: 0 });
    setTl("3.5");
    setMode("max");
    setCustom({ plafond: "", tenor: "" });
    reset();
    setViewStage("workspace");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetBniFleksiForm = () => {
    detachLeadQueryParam();
    setD((prev) => ({
      ...prev,
      name: "",
      salary: "",
      take_over: 0,
      bni_birth_iso: "",
      bni_process_iso: todayIsoLocal(),
      bni_disbursement_date: "",
      bni_tmt_pensiun_date: "",
      bni_product_code: "4",
      bni_insurance_scheme: "MENURUN",
      bni_dbr_pct: "",
      bni_req_loan: "",
      bni_req_tenor: "",
      bni_blokir_angsuran: "3",
      bni_blokir_tabungan: "1",
      bni_blokir_prapensiun: "10",
      bni_blokir_prapensiun_pra: "10",
    }));
    reset();
    refreshBniLimits();
    setViewStage("workspace");
  };

  const prefillBniExcelCase = () => {
    setD((prev) => ({
      ...prev,
      name: "CONTOH DEBITUR SINTETIS BNI-01",
      bni_birth_iso: "1969-01-15",
      bni_process_iso: "2026-11-17",
      bni_disbursement_date: "",
      bni_tmt_pensiun_date: "",
      bni_product_code: "4",
      bni_insurance_scheme: "MENURUN",
      bni_dbr_pct: "90",
      salary: 3759100,
      bni_req_loan: 100000000,
      bni_req_tenor: "50",
      bni_blokir_angsuran: "3",
      bni_blokir_tabungan: "1",
      bni_blokir_prapensiun: "10",
      bni_blokir_prapensiun_pra: "10",
      take_over: 0,
    }));
    reset();
    toast.info("Contoh uji acuan sintetis BNI-01 (Pra Purna, Rp100 Jt • 50 bln) dimuat.");
  };

  const applyBniMaxRecommendation = () => {
    const rec = bniMax.data;
    if (
      bniMax.loading ||
      bniMax.stale ||
      bniMax.status !== "ready" ||
      rec?.status !== "AVAILABLE" ||
      rec?.processable !== true ||
      !(Number(rec.max_plafond) > 0) ||
      !(Number(rec.eval_tenor) > 0)
    ) {
      return;
    }
    setD((prev) => ({
      ...prev,
      bni_req_loan: Number(rec.max_plafond),
      bni_req_tenor: String(rec.eval_tenor),
    }));
    setBniError("");
    toast.success(`Rekomendasi plafon ${rp(rec.max_plafond)} (tenor ${rec.eval_tenor} bln) diterapkan.`);
  };

  const calcBniFleksiSubmit = async (e) => {
    if (e) e.preventDefault();
    setBniError("");
    const isConfirmedProd = d.bni_product_code === "1" || d.bni_product_code === "4";
    const isConfirmedScheme = d.bni_insurance_scheme === "MENURUN";
    if (isConfirmedProd && isConfirmedScheme) {
      const errs = [];
      if (!d.name?.trim()) errs.push("Nama Calon Debitur wajib diisi.");
      if (!parseIsoDateLocal(d.bni_birth_iso)) errs.push("Tanggal Lahir wajib diisi.");
      if (!parseIsoDateLocal(d.bni_process_iso)) errs.push("Tanggal Aplikasi wajib diisi.");
      if (!d.salary || Number(d.salary) <= 0) errs.push("Gaji Bulanan wajib diisi dan lebih dari Rp0.");
      if (String(d.bni_req_loan || "").trim() !== "" && Number(d.bni_req_loan) <= 0) {
        errs.push("Plafond Pinjaman yang diajukan harus lebih dari Rp0.");
      }
      if (
        String(d.bni_req_tenor || "").trim() !== "" &&
        (!Number.isInteger(Number(d.bni_req_tenor)) || Number(d.bni_req_tenor) < 1 || Number(d.bni_req_tenor) > 240)
      ) {
        errs.push("Tenor (bulan) harus berupa bilangan bulat antara 1 hingga 240 bulan.");
      }
      if (errs.length > 0) {
        setBniError(errs.join(" "));
        toast.error(errs[0]);
        return;
      }
    }

    setBusy("final");
    setSim(null);
    try {
      const { data } = await api.post("/calc/preview", payload());
      setRes(data);
      setViewStage("result");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const msg = errMsg(err);
      setBniError(msg);
      toast.error(msg);
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    setBusy("save");
    try {
      const inputs = payload();
      if (isBniFleksi) inputs.expected_bni_policy_revision = res?.bni_policy_revision;
      if (draftSim?.id) inputs.draft_id = draftSim.id;
      const { data } = await api.post("/simulations", inputs);
      setSim(data);
      setDraftSim(null);
      toast.success(`Simulasi ${data.sim_no} tersimpan`);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(""); }
  };

  return (
    <div>
      <div className="lp-card mb-6 flex flex-col gap-4 p-4 sm:gap-6 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Logo size="md" data-testid="calc-header-logo" />
          <div className="sm:border-l sm:border-slate-200 sm:pl-5">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#351080]" data-testid="calc-title">LAYANAN PENSIUNAN SuperApps Navigator</h1>
            <p className="text-xs sm:text-sm text-[#078D67]" data-testid="calc-subtitle">Your Business Partner. Growing Together. One Hand Solution.</p>
          </div>
        </div>
      </div>

      {viewStage === "hub" && (
        <section className="lp-card mb-6 p-4 sm:p-6 lp-fade" data-testid="bank-select-step">
          <div className="mb-5 border-b border-slate-100 pb-4">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#17223B]">
              Pilih Mitra Bank / Koperasi
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Pilih mitra penyalur kredit untuk memulai perhitungan simulasi.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {banks.map((b) => {
              const isSupported = b.supported !== false;
              const isBsiCard = b.key === "bsi_prapen";
              const isSelected = bankKey === b.key;

              return (
                <button
                  key={b.key}
                  type="button"
                  disabled={!isSupported}
                  onClick={() => {
                    if (!isSupported) return;
                    if (isBsiCard) {
                      setBsiChoiceOpen(true);
                      return;
                    }
                    handleSelectBank(b.key);
                  }}
                  data-testid={`bank-option-${b.key}`}
                  className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 ${
                    !isSupported
                      ? "cursor-not-allowed border-slate-200/70 bg-slate-50/70 text-slate-400 opacity-60"
                      : isSelected
                      ? "border-[#078D67] bg-gradient-to-br from-[#078D67]/5 to-[#351080]/8 text-[#17223B] ring-2 ring-[#078D67]/25 shadow-sm"
                      : "border-slate-200/90 bg-white text-[#17223B] hover:border-[#351080]/50 hover:shadow-md hover:-translate-y-0.5"
                  }`}
                >
                  <div className="flex h-10 items-center justify-between gap-2">
                    <PartnerLogo bankKey={b.key} variant={b.key === "bank_bni" ? "lockup" : "icon"} size="md" />
                    {!isSupported ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                        <Lock className="h-2.5 w-2.5" /> Segera Hadir
                      </span>
                    ) : isBsiCard ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#078D67]/30 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#078D67]">
                        2 Pilihan Produk
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3.5">
                    <div className="font-display text-base font-bold leading-snug group-hover:text-[#351080]">
                      {isBsiCard ? "Bank Syariah Indonesia (BSI)" : b.name}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                      {isBsiCard ? "Pensiun Berkah & Mitraguna Prapensiun" : (b.full_name || b.name)}
                    </p>
                    {isSupported && (
                      <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5">
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#351080] group-hover:translate-x-0.5 transition-transform">
                          {isBsiCard ? "Pilih Produk BSI" : "Buka Simulasi"} <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Dialog Pilihan Produk BSI: Prapensiun vs Pensiun Berkah */}
      <Dialog open={bsiChoiceOpen} onOpenChange={setBsiChoiceOpen}>
        <DialogContent className="max-w-md p-5 sm:p-6" data-testid="bsi-choice-dialog">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <PartnerLogo bankKey="bsi_prapen" size="md" />
              <div>
                <DialogTitle className="font-display text-base sm:text-lg font-bold text-[#17223B]">
                  Pilih Produk Pembiayaan BSI
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 mt-0.5">
                  Bank Syariah Indonesia • Pilih fasilitas pembiayaan yang ingin disimulasikan:
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="mt-2 space-y-3">
            {/* Opsi 1: Pensiun Berkah */}
            <button
              type="button"
              onClick={() => {
                setBsiChoiceOpen(false);
                handleSelectBank("bsi_prapen", "PENSIUN");
              }}
              data-testid="bsi-choice-pensiun-btn"
              className="group relative flex w-full flex-col rounded-xl border-2 border-emerald-200/90 bg-gradient-to-br from-white via-emerald-50/20 to-teal-50/40 p-4 text-left transition-all hover:border-[#078D67] hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#078D67] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                  <Sparkles className="h-3 w-3" /> Pensiun Murni &amp; Janda
                </span>
                <span className="text-[11px] font-bold text-[#078D67] group-hover:translate-x-0.5 transition-transform flex items-center">
                  Buka Simulasi <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
              <h4 className="mt-2.5 font-display text-base font-extrabold text-[#17223B] group-hover:text-[#078D67]">
                1. BSI · Pensiun Berkah
              </h4>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Untuk pensiunan PNS, TNI, POLRI, BUMN, BUMD, dan Pensiun Janda/Duda yang sudah menerima SK pensiun.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-emerald-100 pt-2 text-[10px] font-semibold text-emerald-800">
                <span className="rounded bg-emerald-100/70 px-2 py-0.5">Reguler &amp; Atribusi Premi</span>
                <span className="rounded bg-emerald-100/70 px-2 py-0.5">Tenor s.d. 180 Bln</span>
                <span className="rounded bg-emerald-100/70 px-2 py-0.5">Maks Rp 350 Jt</span>
              </div>
            </button>

            {/* Opsi 2: Mitraguna Prapensiun */}
            <button
              type="button"
              onClick={() => {
                setBsiChoiceOpen(false);
                handleSelectBank("bsi_prapen", "PP10");
              }}
              data-testid="bsi-choice-prapen-btn"
              className="group relative flex w-full flex-col rounded-xl border border-slate-200/90 bg-white p-4 text-left transition-all hover:border-[#351080] hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#351080] px-2.5 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                  <ShieldCheck className="h-3 w-3" /> ASN &amp; Pegawai Aktif
                </span>
                <span className="text-[11px] font-bold text-[#351080] group-hover:translate-x-0.5 transition-transform flex items-center">
                  Buka Simulasi <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </div>
              <h4 className="mt-2.5 font-display text-base font-extrabold text-[#17223B] group-hover:text-[#351080]">
                2. BSI · Mitraguna Prapensiun
              </h4>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Untuk ASN &amp; Pegawai aktif menjelang pensiun (dua fase: masa aktif + masa pensiun).
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 text-[10px] font-semibold text-slate-700">
                <span className="rounded bg-slate-100 px-2 py-0.5">Dekade Berkah (PP10)</span>
                <span className="rounded bg-slate-100 px-2 py-0.5">Tri Berkah (PP3)</span>
                <span className="rounded bg-slate-100 px-2 py-0.5">Payroll &amp; Non-Payroll</span>
              </div>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {viewStage === "transition" && (
        <div
          className="lp-card my-8 flex min-h-[340px] flex-col items-center justify-center p-8 text-center lp-fade"
          data-testid="bank-transition-screen"
        >
          <div
            className={`relative mb-5 flex h-20 w-20 items-center justify-center rounded-2xl p-3 shadow-inner ${
              (transitionBankKey || bankKey) === "bank_bni"
                ? "bg-gradient-to-br from-[#F15A23]/12 to-[#0D6E6D]/15"
                : "bg-gradient-to-br from-[#351080]/10 to-[#078D67]/15"
            }`}
          >
            <PartnerLogo bankKey={transitionBankKey || bankKey} size="lg" />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#078D67] text-white shadow-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
            </span>
          </div>
          <h2 className="mt-1 font-display text-xl font-extrabold text-[#17223B]">
            {(transitionBankKey || bankKey) === "bsi_prapen"
              ? (d.bsi_sub_product === "PENSIUN"
                  ? "BSI — Pensiun Berkah (Pensiun Murni & Janda)"
                  : "BSI — Mitraguna Prapensiun (Dekade & Tri Berkah)")
              : (bank?.full_name || bank?.name || "Mitra Pembiayaan")}
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-slate-500">
            Memuat formulir simulasi...
          </p>
        </div>
      )}

      {viewStage === "workspace" && bank && (
        <section className="lp-card mb-6 p-3.5 sm:p-4 lp-fade" data-testid="active-partner-bar">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewStage("hub")}
                className="h-9 gap-1.5 border-slate-200 bg-white px-3 text-xs font-bold text-[#351080] hover:bg-[#351080]/5"
                data-testid="back-to-bank-hub-btn"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Ganti Mitra Bank
              </Button>
              <div className="flex items-center gap-2.5 border-l border-slate-200 pl-2.5 sm:pl-3">
                <PartnerLogo bankKey={bank.key} size="sm" />
                <span className="font-display text-sm font-bold text-[#17223B]">
                  {isBsi
                    ? (isBsiPensiun
                        ? "BSI — Pensiun Berkah (Pensiun Murni & Janda)"
                        : "BSI — Mitraguna Prapensiun (Dekade & Tri Berkah)")
                    : (bank.full_name || bank.name)}
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#17223B]">
              Dapem:
              <select
                value={dapem}
                onChange={(e) => setDapem(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#351080]"
                data-testid="dapem-select"
              >
                <option value="TASPEN">TASPEN</option>
                <option value="ASABRI">ASABRI</option>
              </select>
            </label>
          </div>

          {res && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#078D67]/25 bg-[#078D67]/8 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-[#17223B]">
                Mode Edit Simulasi Aktif — Ubah angka di bawah lalu klik <b>Hitung Simulasi</b> untuk memperbarui hasil.
              </span>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setViewStage("result");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="h-8 bg-[#078D67] px-3 text-xs font-bold text-white hover:bg-[#067455]"
                data-testid="return-to-last-result-btn"
              >
                Lihat Hasil Terakhir <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </section>
      )}

      {viewStage === "workspace" && bank && !sim && (
        <CalcDraftBar
          draftId={draftSim?.id || null}
          draftNo={draftSim?.sim_no || ""}
          leadId={leadId}
          uiState={{ bankKey, dapem, d, tl, mode, custom, phone }}
          buildPayload={payload}
          onSaved={(saved) => setDraftSim(saved)}
          onDiscard={() => setDraftSim(null)}
        />
      )}

      {viewStage === "workspace" && bank && isCapital && (
        <div className="grid gap-6 xl:grid-cols-[440px_1fr]" data-testid="capital-calculator-layout">
          <div className="space-y-6">
            <Step n="1" title="Data Debitur &amp; Parameter PS3 Capital" testid="capital-step-1">
              <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
                <PartnerLogo bankKey="bank_capital" size="md" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#17223B]">
                    DASA CIPTA BERKARYA PEMATANGSIANTAR
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    PS3 CAPITAL • Bank Capital Indonesia
                  </p>
                </div>
              </div>

              <form onSubmit={calcCapitalSubmit} className="space-y-4" noValidate>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="cap-name" className="text-xs font-bold text-[#17223B]">Nama Debitur</Label>
                    <Input
                      id="cap-name"
                      required
                      placeholder="Nama sesuai identitas"
                      className="h-10 border-slate-200"
                      value={d.name}
                      onChange={(e) => { setD({ ...d, name: e.target.value }); setCapError(""); }}
                      data-testid="capital-name-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cap-birth" className="text-xs font-bold text-[#17223B]">Tanggal Lahir</Label>
                    <Input
                      id="cap-birth"
                      type="date"
                      required
                      className="h-10 border-slate-200 lp-num"
                      value={d.capital_birth_iso}
                      onChange={(e) => { setD({ ...d, capital_birth_iso: e.target.value }); setCapError(""); }}
                      data-testid="capital-birth-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-[#17223B]">Gaji Bulanan (Rp)</Label>
                    <CurrencyInput
                      required
                      placeholder="0"
                      value={d.salary}
                      onChange={(v) => { setD({ ...d, salary: v }); setCapError(""); }}
                      data-testid="capital-salary-input"
                    />
                  </div>

                  <div className={cn("space-y-1.5", d.capital_product !== "pra" && "sm:col-span-2")}>
                    <Label htmlFor="cap-product" className="text-xs font-bold text-[#17223B]">Produk Kredit</Label>
                    <select
                      id="cap-product"
                      required
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-[#17223B]"
                      value={d.capital_product}
                      onChange={(e) => {
                        const prod = e.target.value;
                        setD({
                          ...d,
                          capital_product: prod,
                          capital_tmt_iso: prod === "pensiun" ? "" : d.capital_tmt_iso,
                          capital_payment_type: prod === "pensiun" ? "non" : (d.capital_product === "pensiun" ? "" : d.capital_payment_type),
                          capital_gp_manual: prod === "pensiun" ? "" : d.capital_gp_manual,
                        });
                        reset();
                      }}
                      data-testid="capital-product-select"
                    >
                      <option value="">Pilih produk</option>
                      <option value="pra">Pra Pensiun</option>
                      <option value="pensiun">Pensiun</option>
                    </select>
                  </div>

                  {d.capital_product === "pra" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cap-tmt" className="text-xs font-bold text-[#17223B]">TMT Pensiun</Label>
                      <Input
                        id="cap-tmt"
                        type="date"
                        required
                        className="h-10 border-slate-200 lp-num"
                        value={d.capital_tmt_iso}
                        onChange={(e) => { setD({ ...d, capital_tmt_iso: e.target.value }); setCapError(""); }}
                        data-testid="capital-tmt-input"
                      />
                    </div>
                  )}

                  {d.capital_product === "pra" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="cap-paytype" className="text-xs font-bold text-[#17223B]">Tipe Angsuran</Label>
                      <select
                        id="cap-paytype"
                        required
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-[#17223B]"
                        value={d.capital_payment_type}
                        onChange={(e) => { setD({ ...d, capital_payment_type: e.target.value }); setCapError(""); }}
                        data-testid="capital-payment-type-select"
                      >
                        <option value="">Pilih tipe angsuran</option>
                        <option value="gp">Grace Period</option>
                        <option value="non">Non Grace Period</option>
                      </select>
                    </div>
                  )}

                  {d.capital_product === "pra" && d.capital_payment_type === "gp" && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="cap-gp" className="text-xs font-bold text-[#17223B]">Tenor GP Manual (bulan, opsional)</Label>
                      <Input
                        id="cap-gp"
                        type="number"
                        min="1"
                        max="48"
                        step="1"
                        placeholder="Kosongkan untuk otomatis"
                        className="h-10 border-slate-200 lp-num"
                        value={d.capital_gp_manual}
                        onChange={(e) => { setD({ ...d, capital_gp_manual: e.target.value }); setCapError(""); }}
                        data-testid="capital-gp-manual-input"
                      />
                      <small className="block text-[11px] text-slate-500">
                        Otomatis memakai nilai lebih kecil antara Tenor PP dan 48 bulan.
                      </small>
                    </div>
                  )}

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="cap-proc" className="text-xs font-bold text-[#17223B]">Tanggal Proses</Label>
                    <Input
                      id="cap-proc"
                      type="date"
                      required
                      className="h-10 border-slate-200 lp-num"
                      value={d.capital_process_iso}
                      onChange={(e) => { setD({ ...d, capital_process_iso: e.target.value }); setCapError(""); }}
                      data-testid="capital-process-date-input"
                    />
                    <small className="block text-[11px] text-slate-500">Diisi otomatis hari ini, dapat disesuaikan.</small>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-3">
                    <h3 className="font-display text-sm font-bold text-[#17223B]">Rincian Pengajuan Khusus (Opsional)</h3>
                    <p className="text-[11px] text-slate-500">
                      Kosongkan pengajuan bila ingin memakai nilai rekomendasi maksimal yang tampil di bawah kolom.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">Plafond Kredit Diajukan (Rp)</Label>
                      <CurrencyInput
                        placeholder="Kosongkan untuk rekomendasi"
                        value={d.capital_req_loan}
                        onChange={(v) => { setD({ ...d, capital_req_loan: v }); setCapError(""); }}
                        data-testid="capital-requested-loan-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#07887E]" data-testid="capital-loan-recommendation">
                        {capRec?.maxLoan !== null
                          ? `Rekomendasi max: ${rp(capRec.maxLoan)}${d.capital_req_loan ? " (manual)" : ""}`
                          : "Lengkapi data simulasi"}
                      </small>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="cap-tenor" className="text-xs font-bold text-[#17223B]">Tenor Kredit Diajukan (bln)</Label>
                      <Input
                        id="cap-tenor"
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Kosongkan untuk rekomendasi"
                        className="h-10 border-slate-200 lp-num"
                        value={d.capital_req_tenor}
                        onChange={(e) => { setD({ ...d, capital_req_tenor: e.target.value.replace(/\D/g, "") }); setCapError(""); }}
                        data-testid="capital-requested-tenor-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#07887E]" data-testid="capital-tenor-recommendation">
                        {capRec?.maxCreditMonths > 0
                          ? `Rekomendasi max: ${capRec.maxCreditMonths.toLocaleString("id-ID")} bln${d.capital_req_tenor ? " (manual)" : ""}`
                          : "Isi tanggal lahir"}
                      </small>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Button
                    type="submit"
                    disabled={busy === "final"}
                    className="h-11 flex-1 bg-[#07887E] font-bold text-white hover:bg-[#06746b]"
                    data-testid="capital-submit-button"
                  >
                    {busy === "final" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Hitung Simulasi PS3 Capital
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetCapitalForm}
                    className="h-11 border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                    data-testid="capital-reset-button"
                  >
                    Atur Ulang
                  </Button>
                </div>
              </form>
            </Step>
          </div>

          <div className="space-y-6">
            {/* Dark-Teal Recommendation Panel with Partner Identity */}
            <section
              className="rounded-xl bg-gradient-to-br from-[#123d39] to-[#07887e] p-5 sm:p-6 text-white shadow-sm"
              data-testid="capital-recommend-card"
            >
              <div className="mb-4 flex items-center justify-between border-b border-white/15 pb-3">
                <div className="flex items-center gap-2.5">
                  <PartnerLogo bankKey="bank_capital" size="sm" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#9de6dc]">
                      Rekomendasi Plafon &amp; Tenor Maksimal
                    </p>
                    <h2 className="font-display text-base font-bold text-white">
                      Estimasi Batas Pengajuan PS3 Capital
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Batas Usia 75 Thn
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-white/75">Tenor Kredit Maksimal</span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="recommend-max-tenor">
                    {capRec?.maxCreditMonths > 0 ? `${capRec.maxCreditMonths.toLocaleString("id-ID")} bulan` : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-white/75">Batas Angsuran (90% gaji)</span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="recommend-payment-cap">
                    {Number(d.salary) > 0 ? rp(Number(d.salary) * 0.9) : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-white/75">Tenor Diajukan</span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="recommend-gp-pv">
                    {d.capital_req_tenor
                      ? `${Number(d.capital_req_tenor).toLocaleString("id-ID")} bulan`
                      : capRec?.maxCreditMonths > 0
                      ? `${capRec.maxCreditMonths.toLocaleString("id-ID")} bulan`
                      : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/20 bg-white/15 p-3">
                  <span className="block text-xs text-white/80">Plafon Maksimal</span>
                  <strong className="mt-1 block text-lg font-extrabold text-[#b9fff5] lp-num" data-testid="recommend-max-loan">
                    {capRec?.maxLoan !== null ? rp(capRec.maxLoan) : "—"}
                  </strong>
                </div>
              </div>
              {capRec?.errors?.length > 0 && (
                <div className="mt-3 rounded-lg bg-black/20 p-2.5 text-xs leading-relaxed text-amber-200" data-testid="recommend-errors">
                  {capRec.errors.join(" ")}
                </div>
              )}
            </section>

            {/* Result Card using lp-card */}
            <div className="lp-card p-4 sm:p-6 lp-fade" aria-live="polite">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <PartnerLogo bankKey="bank_capital" size="sm" />
                  <div>
                    <p className="lp-eyebrow text-[#07887E]">Hasil Simulasi Perhitungan</p>
                    <h2 className="font-display text-lg font-bold text-[#17223B]">Ringkasan Kredit PS3 Capital</h2>
                  </div>
                </div>
                {sim && (
                  <span className="rounded-md bg-[#07887E]/10 px-3 py-1 text-xs font-bold text-[#07887E]" data-testid="sim-number">
                    {sim.sim_no}
                  </span>
                )}
              </div>

              {!res && (
                <div
                  className={`rounded-lg border border-dashed p-8 text-center text-sm ${
                    capError ? "border-red-300 bg-red-50 text-red-700 font-semibold" : "border-slate-200 bg-slate-50/50 text-slate-500"
                  }`}
                  data-testid="capital-result-placeholder"
                >
                  {capError || "Lengkapi data debitur pada formulir di sebelah kiri, lalu tekan tombol 'Hitung Simulasi PS3 Capital'."}
                </div>
              )}

              {res && (
                <div className="space-y-6">
                  <ResultView r={res} />
                  <div className="space-y-4 pt-2">
                    {!sim && (
                      <Button
                        onClick={save}
                        disabled={busy === "save"}
                        className="h-11 w-full bg-[#07887E] font-bold text-white hover:bg-[#06746b]"
                        data-testid="calc-save-button"
                      >
                        {busy === "save" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Save className="mr-2 h-4 w-4" />
                            Simpan Simulasi &amp; Unduh PDF
                          </>
                        )}
                      </Button>
                    )}
                    {sim && (
                      <>
                        <DownloadActions sim={sim} />
                        <div className="rounded-xl border border-slate-200 p-4" data-testid="sim-approval-panel">
                          <p className="font-display text-sm font-bold text-[#17223B]">Persetujuan Simulasi</p>
                          {simStatus === "dibatalkan" ? (
                            <p className="mt-2 text-sm text-slate-500" data-testid="sim-cancelled">Pengajuan dibatalkan.</p>
                          ) : (
                            <>
                              {!leadId && (
                                <div className="mt-3 max-w-xs space-y-1.5">
                                  <Label htmlFor="cap-phone" className="text-xs">No. telepon calon debitur (untuk data leads)</Label>
                                  <Input id="cap-phone" inputMode="tel" className="h-9" value={phone} onChange={(e) => setPhone(e.target.value)} data-testid="approve-phone-input" />
                                </div>
                              )}
                              <div className="mt-3 flex flex-wrap gap-2">
                                <Button onClick={approve} disabled={busy === "approve"} className="bg-[#07887E] hover:bg-[#06746b] font-bold" data-testid="approve-sim-button">
                                  Setujui Simulasi &amp; Lanjut Pengajuan
                                </Button>
                                <Button variant="outline" onClick={cancel} className="text-red-600 font-semibold" data-testid="cancel-sim-button">
                                  Batalkan Pengajuan
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                        <AiSummary sim={sim} />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {viewStage === "workspace" && bank && isBniFleksi && (
        <div className="grid gap-6 xl:grid-cols-[460px_1fr]" data-testid="bni-calculator-layout">
          <div className="space-y-6">
            <Step n="1" title="Data Debitur &amp; Produk BNI Fleksi" testid="bni-step-1">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <PartnerLogo bankKey="bank_bni" variant="lockup" size="sm" />
                  <div className="min-w-0 border-l border-slate-200 pl-3">
                    <h3 className="font-display text-sm font-bold text-[#17223B]">
                      BANK BNI — FLEKSI PENSIUN &amp; PRA PURNA
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      MKSA v4 Jul26 • Reguler (Kode 1) &amp; Pra Purna (Kode 4)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={prefillBniExcelCase}
                  className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                  data-testid="bni-prefill-btn"
                >
                  Contoh Uji
                </button>
              </div>

              <form onSubmit={calcBniFleksiSubmit} className="space-y-4" noValidate>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="bni-name" className="text-xs font-bold text-[#17223B]">Nama Calon Debitur</Label>
                    <Input
                      id="bni-name"
                      required
                      placeholder="Nama sesuai KTP / SK Pensiun"
                      className="h-10 border-slate-200"
                      value={d.name}
                      onChange={(e) => {
                        const v = e.target.value;
                        setD((prev) => ({ ...prev, name: v }));
                        setBniError("");
                      }}
                      data-testid="bni-name-input"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="bni-birth" className="text-xs font-bold text-[#17223B]">Tanggal Lahir</Label>
                    <Input
                      id="bni-birth"
                      type="date"
                      required
                      className="h-10 border-slate-200 lp-num"
                      value={d.bni_birth_iso}
                      onChange={(e) => {
                        const v = e.target.value;
                        setD((prev) => ({ ...prev, bni_birth_iso: v }));
                        setBniError("");
                      }}
                      data-testid="bni-birth-input"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="bni-product" className="text-xs font-bold text-[#17223B]">Kode &amp; Produk Kredit BNI</Label>
                    <select
                      id="bni-product"
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                      value={d.bni_product_code}
                      onChange={(e) => {
                        const code = e.target.value;
                        setD((prev) => {
                          const savedPra =
                            prev.bni_product_code === "4"
                              ? prev.bni_blokir_prapensiun
                              : (prev.bni_blokir_prapensiun_pra ?? "10");
                          return {
                            ...prev,
                            bni_product_code: code,
                            bni_blokir_prapensiun_pra: savedPra,
                            bni_blokir_prapensiun:
                              code === "1" ? "0" : prev.bni_product_code === "1" ? savedPra : prev.bni_blokir_prapensiun,
                          };
                        });
                        setBniError("");
                        reset();
                      }}
                      data-testid="bni-product-select"
                    >
                      <option value="1">Kode 1 — BNI Fleksi Reguler (Purna)</option>
                      <option value="4">Kode 4 — BNI Fleksi Pra Purna</option>
                      <option value="2">Kode 2 — BNI Fleksi Grace Period (Belum Tersedia)</option>
                      <option value="3">Kode 3 — BNI Fleksi Grace Period Kombinasi (Belum Tersedia)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="bni-scheme" className="text-xs font-bold text-[#17223B]">Skema Asuransi AJK</Label>
                    <select
                      id="bni-scheme"
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                      value={d.bni_insurance_scheme}
                      onChange={(e) => {
                        const v = e.target.value;
                        setD((prev) => ({ ...prev, bni_insurance_scheme: v }));
                        setBniError("");
                        reset();
                      }}
                      data-testid="bni-scheme-select"
                    >
                      <option value="MENURUN">Kredit BFP Skema Menurun (CAR — Tersedia)</option>
                      <option value="IBR">Kredit BFP Skema IBR (Belum Tersedia)</option>
                      <option value="GP_MURNI">Kredit BFP Skema Grace Period Murni (Belum Tersedia)</option>
                      <option value="GP_KOMBINASI">Kredit BFP Skema Grace Period Kombinasi (Belum Tersedia)</option>
                    </select>
                  </div>

                  <div
                    className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50/75 p-3 space-y-3"
                    data-testid="bni-dates-group"
                  >
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0D6E6D]">
                      Jadwal Aplikasi{d.bni_product_code === "4" ? ", Pencairan & TMT Pensiun (Pra Purna)" : ""}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className={`space-y-1.5 ${d.bni_product_code === "4" ? "" : "sm:col-span-2"}`}>
                        <Label htmlFor="bni-proc" className="text-xs font-bold text-[#17223B]">Tanggal Aplikasi</Label>
                        <Input
                          id="bni-proc"
                          type="date"
                          required
                          className="h-10 border-slate-200 bg-white lp-num"
                          value={d.bni_process_iso}
                          onChange={(e) => {
                            const v = e.target.value;
                            setD((prev) => ({ ...prev, bni_process_iso: v }));
                            setBniError("");
                          }}
                          data-testid="bni-process-date-input"
                        />
                      </div>

                      {d.bni_product_code === "4" && (
                        <>
                          <div className="space-y-1.5">
                            <Label htmlFor="bni-disbursement" className="text-xs font-bold text-[#17223B]">
                              Rencana Tanggal Pencairan
                            </Label>
                            <Input
                              id="bni-disbursement"
                              type="date"
                              className="h-10 border-slate-200 bg-white lp-num"
                              value={d.bni_disbursement_date}
                              onChange={(e) => {
                                const v = e.target.value;
                                setD((prev) => ({ ...prev, bni_disbursement_date: v }));
                                setBniError("");
                              }}
                              data-testid="bni-disbursement-date-input"
                            />
                            <small className="block text-[11px] text-slate-500">
                              Opsional — rencana tanggal pencairan sebelum aktual.
                            </small>
                          </div>

                          <div className="space-y-1.5 sm:col-span-2">
                            <Label htmlFor="bni-tmt-pensiun" className="text-xs font-bold text-[#17223B]">
                              TMT Pensiun
                            </Label>
                            <Input
                              id="bni-tmt-pensiun"
                              type="date"
                              className="h-10 border-slate-200 bg-white lp-num"
                              value={d.bni_tmt_pensiun_date}
                              onChange={(e) => {
                                const v = e.target.value;
                                setD((prev) => ({ ...prev, bni_tmt_pensiun_date: v }));
                                setBniError("");
                              }}
                              data-testid="bni-tmt-pensiun-date-input"
                            />
                            <small className="block text-[11px] text-slate-500">
                              Opsional — tersimpan di hasil simulasi Pra Purna tanpa mengubah blokir yang diisi.
                            </small>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-[#17223B]">Gaji Bulanan (Rp)</Label>
                    <CurrencyInput
                      required
                      placeholder="Contoh: 3.759.100"
                      value={d.salary}
                      onChange={(v) => {
                        setD((prev) => ({ ...prev, salary: v }));
                        setBniError("");
                      }}
                      data-testid="bni-salary-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="bni-dbr" className="text-xs font-bold text-[#17223B]">DBR Simulasi (%)</Label>
                    <select
                      id="bni-dbr"
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] lp-num"
                      value={d.bni_dbr_pct || bniDefaultDbr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setD((prev) => ({ ...prev, bni_dbr_pct: val === bniDefaultDbr ? "" : val }));
                        setBniError("");
                      }}
                      data-testid="bni-dbr-select"
                    >
                      {bniDbrOptions.map((value) => (
                        <option key={value} value={value}>
                          {value ? `${value}%` : "Pengaturan bank"}{value && value === bniDefaultDbr ? " (default)" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0D6E6D]">
                    Plafond, Tenor, Blokir &amp; Take Over
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">Plafond Pinjaman (Rp)</Label>
                      <CurrencyInput
                        placeholder="Kosongkan = Plafond Maks"
                        value={d.bni_req_loan}
                        onChange={(v) => {
                          setD((prev) => ({ ...prev, bni_req_loan: v }));
                          setBniError("");
                        }}
                        data-testid="bni-loan-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#0D6E6D]">
                        {bniMax.data?.status === "AVAILABLE" && bniMax.data?.max_plafond > 0
                          ? `Rekomendasi (${bniMax.data.eval_tenor} bln): ${rp(bniMax.data.max_plafond)}`
                          : "Kosongkan = Plafon maksimal tenor acuan"}
                      </small>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="bni-tenor" className="text-xs font-bold text-[#17223B]">Tenor (Bulan)</Label>
                      <Input
                        id="bni-tenor"
                        type="number"
                        min="1"
                        max="240"
                        placeholder="Kosongkan = Maks"
                        className="h-10 border-slate-200 lp-num"
                        value={d.bni_req_tenor}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "");
                          setD((prev) => ({ ...prev, bni_req_tenor: v }));
                          setBniError("");
                        }}
                        data-testid="bni-tenor-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#0D6E6D]">
                        {bniMax.data?.max_tenor > 0
                          ? `Batas tenor maksimal: ${bniMax.data.max_tenor} bulan`
                          : "Kosongkan = Tenor maksimal terkonfirmasi"}
                      </small>
                    </div>
                  </div>

                  <div className="grid gap-3 grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="bni-blk-angs" className="text-xs font-semibold text-slate-600">Blokir Angsuran (kali)</Label>
                      <Input
                        id="bni-blk-angs"
                        type="number"
                        min="0"
                        className="h-9 text-xs lp-num"
                        value={d.bni_blokir_angsuran}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "");
                          setD((prev) => ({ ...prev, bni_blokir_angsuran: v }));
                        }}
                        data-testid="bni-blokir-angsuran-input"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="bni-blk-tab" className="text-xs font-semibold text-slate-600">Blokir Tabungan (kali)</Label>
                      <Input
                        id="bni-blk-tab"
                        type="number"
                        min="0"
                        className="h-9 text-xs lp-num"
                        value={d.bni_blokir_tabungan}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "");
                          setD((prev) => ({ ...prev, bni_blokir_tabungan: v }));
                        }}
                        data-testid="bni-blokir-tabungan-input"
                      />
                    </div>
                    <div className="space-y-1 col-span-2">
                      <Label htmlFor="bni-blk-pra" className="text-xs font-semibold text-slate-600">
                        Blokir Prapensiun (kali angsuran)
                      </Label>
                      <Input
                        id="bni-blk-pra"
                        type="number"
                        min="0"
                        className="h-9 text-xs lp-num"
                        value={d.bni_blokir_prapensiun}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "");
                          setD((prev) => ({
                            ...prev,
                            bni_blokir_prapensiun: v,
                            ...(prev.bni_product_code === "4" ? { bni_blokir_prapensiun_pra: v } : {})
                          }));
                        }}
                        data-testid="bni-blokir-prapensiun-input"
                      />
                      <small className="block text-[11px] text-slate-500">
                        Diisi eksplisit sebagai jumlah kali angsuran; mengubah tanggal tidak mengubah nilai ini.
                      </small>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-[#17223B]">Take Over / Pelunasan (Rp)</Label>
                    <CurrencyInput
                      placeholder="0"
                      value={d.take_over}
                      onChange={(v) => setD((prev) => ({ ...prev, take_over: v }))}
                      data-testid="bni-takeover-input"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Button
                    type="submit"
                    disabled={busy === "final"}
                    className="h-11 flex-1 bg-[#0D6E6D] font-bold text-white hover:bg-[#095352]"
                    data-testid="bni-submit-button"
                  >
                    {busy === "final" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Hitung Simulasi BNI Fleksi
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetBniFleksiForm}
                    className="h-11 border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                    data-testid="bni-reset-button"
                  >
                    Atur Ulang
                  </Button>
                </div>
              </form>
            </Step>
          </div>

          <div className="space-y-6">
            <section
              className="rounded-2xl border border-[#0D6E6D]/20 bg-gradient-to-br from-[#0D6E6D] to-[#115E59] p-5 sm:p-6 text-white shadow-sm"
              data-testid="bni-max-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bank_bni" variant="pill" size="sm" className="border-white/80 ring-2 ring-white/25 shrink-0" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-teal-200">
                      Rekomendasi Plafon &amp; Tenor Maksimal (Server)
                    </p>
                    <h2 className="font-display text-base font-bold text-white">
                      Batas Awal &amp; Acuan Pengajuan BNI Fleksi
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-[#F28A19] px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {bniMax.loading
                    ? "Menghitung..."
                    : bniMax.data?.status === "UNAVAILABLE"
                    ? "Belum Tersedia"
                    : bniMax.status === "error" || bniMax.data?.status === "INVALID"
                    ? "Periksa Input"
                    : bniMax.data?.processable
                    ? "Siap Digunakan"
                    : "Lengkapi Data"}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-teal-100/80">Tenor Maksimal</span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="bni-rec-max-tenor">
                    {bniMax.data?.max_tenor > 0 ? `${bniMax.data.max_tenor} bulan` : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-teal-100/80">Tenor Acuan Plafon</span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="bni-rec-eval-tenor">
                    {bniMax.data?.eval_tenor > 0 ? `${bniMax.data.eval_tenor} bulan` : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/20 bg-white/15 p-3">
                  <span className="block text-xs text-teal-100/90">Plafon Rekomendasi</span>
                  <strong className="mt-1 block text-lg font-extrabold text-[#FFE2BD] lp-num" data-testid="bni-rec-max-plafond">
                    {bniMax.data?.status === "AVAILABLE" && bniMax.data?.max_plafond > 0 ? rp(bniMax.data.max_plafond) : "—"}
                  </strong>
                </div>
                <div className="rounded-lg border border-white/15 bg-white/10 p-3">
                  <span className="block text-xs text-teal-100/80">
                    Batas Angsuran &amp; Bunga {bniMax.data?.dbr_pct ? `(DBR ${bniMax.data.dbr_pct}%)` : ""}
                  </span>
                  <strong className="mt-1 block text-base font-bold lp-num" data-testid="bni-rec-max-installment">
                    {bniMax.data?.max_installment > 0
                      ? `${rp(bniMax.data.max_installment)}${bniMax.data?.bank_rate ? ` • ${bniMax.data.bank_rate}% p.a.` : ""}`
                      : "—"}
                  </strong>
                </div>
              </div>

              {bniMax.status === "idle" && !bniMax.loading && (
                <p className="mt-3 text-xs text-teal-100/90" data-testid="bni-rec-idle">
                  Isi Tanggal Lahir, Tanggal Aplikasi, dan Gaji Bulanan untuk melihat batas tenor dan plafon acuan sebelum menghitung.
                </p>
              )}

              {bniMax.data?.status === "UNAVAILABLE" && (
                <div
                  className="mt-3 rounded-xl border border-amber-300/60 bg-amber-950/35 p-3 text-xs text-amber-100 space-y-1"
                  data-testid="bni-rec-unavailable"
                >
                  <p className="font-bold text-amber-200">Kombinasi Belum Tersedia — Perbaiki Pilihan Form:</p>
                  <p className="leading-relaxed">{bniMax.data.unavailable_reason || bniMax.data.stop_reason}</p>
                  {bniMax.data.source_cells && (
                    <p className="font-mono text-[11px] text-amber-200/80">Sumber: {bniMax.data.source_cells}</p>
                  )}
                </div>
              )}

              {(bniMax.status === "error" || bniMax.data?.status === "INVALID") && (
                <div
                  className="mt-3 rounded-xl border border-red-300/60 bg-red-950/35 p-3 text-xs text-red-100 space-y-1"
                  data-testid="bni-rec-invalid"
                >
                  <p className="font-bold text-red-200">Rekomendasi Belum Dapat Diproses — Periksa Input:</p>
                  <p className="leading-relaxed">
                    {bniMax.error || bniMax.data?.stop_reason || (bniMax.data?.errors || []).join(" ")}
                  </p>
                </div>
              )}

              {bniMax.data?.status === "AVAILABLE" && bniMax.data?.max_tenor_note && (
                <p className="mt-3 text-xs text-teal-100/90 leading-relaxed" data-testid="bni-rec-tenor-note">
                  {bniMax.data.max_tenor_note}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-teal-100/80">
                  Preview saat klik Hitung tetap menentukan kelayakan akhir.
                </span>
                <Button
                  type="button"
                  size="sm"
                  onClick={applyBniMaxRecommendation}
                  disabled={
                    bniMax.loading ||
                    bniMax.stale ||
                    bniMax.status !== "ready" ||
                    bniMax.data?.status !== "AVAILABLE" ||
                    bniMax.data?.processable !== true ||
                    !(Number(bniMax.data?.max_plafond) > 0)
                  }
                  className="bg-[#F28A19] text-white font-bold hover:bg-[#d97706] disabled:opacity-50"
                  data-testid="bni-use-rec-btn"
                >
                  {bniMax.loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                  Gunakan rekomendasi
                </Button>
              </div>
            </section>

            <section className="rounded-2xl bg-gradient-to-br from-[#0F172A] to-[#1E293B] p-5 sm:p-6 text-white shadow-sm" data-testid="bni-info-panel">
              <div className="flex items-center gap-3 border-b border-white/15 pb-3">
                <PartnerLogo bankKey="bank_bni" variant="pill" size="sm" className="border-white/80 ring-2 ring-white/25" />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-teal-200">
                    PANDUAN ATURAN TERKONFIRMASI &amp; STATUS BELUM TERSEDIA
                  </p>
                  <h2 className="font-display text-base font-bold text-white">
                    Cakupan Mesin Hitung Lokal BNI Fleksi
                  </h2>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-white/15 bg-white/10 p-3.5 space-y-1">
                  <p className="font-bold text-teal-100">Aktif &amp; Tervalidasi:</p>
                  <ul className="list-disc pl-4 space-y-1 text-teal-50/90">
                    <li>Kode 1 (BNI Fleksi Reguler): 1–132 &amp; 145–180 bln</li>
                    <li>Kode 4 (BNI Fleksi Pra Purna): 1–180 bln</li>
                    <li>AJK CAR Skema Menurun (usia 20–74, subsidi BNI 150‰)</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-300/30 bg-amber-950/25 p-3.5 space-y-1">
                  <p className="font-bold text-amber-200">Status Belum Tersedia (Konfirmasi Klien):</p>
                  <ul className="list-disc pl-4 space-y-1 text-amber-100/90">
                    <li>Kode 2 (Grace Period) &amp; Kode 3 (Kombinasi)</li>
                    <li>Skema AJK IBR, GP Murni, &amp; GP Kombinasi</li>
                    <li>Tenor 133–144 bln Kode 1 &amp; tenor 181–240 bln</li>
                  </ul>
                </div>
              </div>
            </section>

            {bniError && (
              <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm font-medium text-red-700" data-testid="bni-error-box">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                <div>{bniError}</div>
              </div>
            )}

            <div className="lp-card p-5 sm:p-6">
              {!res ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                  Isi formulir BNI Fleksi di sebelah kiri atau klik <b>Contoh Uji</b>, lalu tekan <b>Hitung Simulasi BNI Fleksi</b>.
                </div>
              ) : (
                <ResultView r={res} />
              )}
            </div>
          </div>
        </div>
      )}

      {viewStage === "workspace" && bank && isMestika && (
        <div className="grid gap-6 xl:grid-cols-[440px_1fr]" data-testid="mestika-calculator-layout">
          <div className="space-y-6">
            <Step n="1" title="Data Debitur &amp; Parameter Bank Mestika" testid="mestika-step-1">
              <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
                <PartnerLogo bankKey="bank_mestika" size="md" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#17223B]">
                    TIGA BERMUDA AMANAH • BANK MESTIKA
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Simulasi DASA Group (TBA-MSTK 1.0) • Kredit Pensiun &amp; Take Over
                  </p>
                </div>
              </div>

              <form onSubmit={calcMestikaSubmit} className="space-y-4" noValidate>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mst-name" className="text-xs font-bold text-[#17223B]">Nama Debitur</Label>
                    <Input
                      id="mst-name"
                      required
                      placeholder="Nama sesuai identitas / SK Pensiun"
                      className="h-10 border-slate-200"
                      value={d.name}
                      onChange={(e) => { setD({ ...d, name: e.target.value }); setMestikaError(""); }}
                      data-testid="mestika-name-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mst-birth" className="text-xs font-bold text-[#17223B]">Tanggal Lahir</Label>
                    <Input
                      id="mst-birth"
                      type="date"
                      required
                      className="h-10 border-slate-200 lp-num"
                      value={d.mestika_birth_iso}
                      onChange={(e) => { setD({ ...d, mestika_birth_iso: e.target.value }); setMestikaError(""); }}
                      data-testid="mestika-birth-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mst-proc" className="text-xs font-bold text-[#17223B]">Tanggal Proses</Label>
                    <Input
                      id="mst-proc"
                      type="date"
                      required
                      className="h-10 border-slate-200 lp-num"
                      value={d.mestika_process_iso}
                      onChange={(e) => { setD({ ...d, mestika_process_iso: e.target.value }); setMestikaError(""); }}
                      data-testid="mestika-process-date-input"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs font-bold text-[#17223B]">Produk Kredit &amp; Skema Usia (Otomatis)</Label>
                    <div
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2.5 text-xs font-semibold",
                        mstRec?.ready && mstRec.maxTenor <= 0
                          ? "border-red-200 bg-red-50 text-red-700"
                          : mstRec?.ready && mstRec.ageNotice
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-emerald-200/80 bg-emerald-50/70 text-[#165B26]"
                      )}
                      data-testid="mestika-auto-product"
                    >
                      <span>Kredit Pensiun</span>
                      {mstRec?.ready ? (
                        mstRec.maxTenor <= 0 ? (
                          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                            Usia {mstRec.ageLabel} (Melewati Batas Usia Lunas)
                          </span>
                        ) : mstRec.ageNotice ? (
                          <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {mstRec.productLabel} • Rate {mstRec.rateAnnual}% • Biaya {mstRec.costPct}% ({mstRec.ageLabel} • Notice &ge; {mstRec.maxEntryAge} Thn)
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#1E7E34] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            {mstRec.productLabel} • Rate {mstRec.rateAnnual}% • Biaya {mstRec.costPct}% ({mstRec.ageLabel})
                          </span>
                        )
                      ) : (
                        <span className="text-[11px] font-medium text-slate-500">
                          Otomatis (&lt;{mstRec?.regulerMaxAge ?? 66} Thn: Reguler {partnerParams?.bank_mestika?.interestRateAnnual ?? 10}% • &ge;{mstRec?.regulerMaxAge ?? 66} Thn: Reguler Plus {partnerParams?.bank_mestika?.interestRatePlusAnnual ?? 12}%)
                        </span>
                      )}
                    </div>
                    {mstRec?.ready && mstRec.ageNotice && (
                      <div
                        className="flex items-start gap-2 rounded-md border border-amber-300/80 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900"
                        data-testid="mestika-age-notice-box"
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>{mstRec.ageNoticeMessage}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="mst-salary-type" className="text-xs font-bold text-[#17223B]">Pilihan Jenis Gaji</Label>
                    <select
                      id="mst-salary-type"
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                      value={d.mestika_salary_type}
                      onChange={(e) => {
                        setD({ ...d, mestika_salary_type: e.target.value });
                        setMestikaError("");
                      }}
                      data-testid="mestika-salary-type-select"
                    >
                      <option value="pensiun">Sesuai Gaji Pensiun</option>
                      <option value="idpb">Sesuai Gaji IDPB</option>
                    </select>
                  </div>

                  {d.mestika_salary_type === "pensiun" ? (
                    <>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#17223B]">Gaji Pensiun (Rp)</Label>
                        <CurrencyInput
                          required
                          placeholder="0"
                          value={d.salary}
                          onChange={(v) => { setD({ ...d, salary: v }); setMestikaError(""); }}
                          data-testid="mestika-salary-input"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#165B26]">
                          Estimasi Gaji Pokok (-{mstRec?.deductionPct ?? 13}%)
                        </Label>
                        <div
                          className="flex h-10 items-center justify-between rounded-md border border-emerald-200 bg-emerald-50/60 px-3 text-xs font-bold text-[#165B26] lp-num"
                          data-testid="mestika-estimated-basic-salary"
                        >
                          <span>{Number(d.salary) > 0 ? rp(Math.round(mstRec?.basicSalary || 0)) : "Rp0"}</span>
                          <span className="rounded bg-[#1E7E34]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#165B26]">
                            -{mstRec?.deductionPct ?? 13}%
                          </span>
                        </div>
                      </div>
                      <small className="block text-[11px] text-slate-500 sm:col-span-2">
                        DSR 99% dihitung dari Estimasi Gaji Pokok (Gaji Pensiun dikurangi {mstRec?.deductionPct ?? 13}%).
                      </small>
                    </>
                  ) : (
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs font-bold text-[#17223B]">Gaji Pokok IDPB (Rp)</Label>
                      <CurrencyInput
                        required
                        placeholder="0"
                        value={d.salary}
                        onChange={(v) => { setD({ ...d, salary: v }); setMestikaError(""); }}
                        data-testid="mestika-idpb-salary-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#165B26]" data-testid="mestika-idpb-hint">
                        Input Gaji Pokok sesuai IDPB (Tanpa Tanggungan)
                      </small>
                    </div>
                  )}

                  <div className={cn("space-y-1.5", d.mestika_has_dependents !== "ada" && "sm:col-span-2")}>
                    <Label htmlFor="mst-has-dep" className="text-xs font-bold text-[#17223B]">Status Tanggungan</Label>
                    <select
                      id="mst-has-dep"
                      className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-[#17223B]"
                      value={d.mestika_has_dependents}
                      onChange={(e) => {
                        setD({ ...d, mestika_has_dependents: e.target.value });
                        setMestikaError("");
                      }}
                      data-testid="mestika-dependents-select"
                    >
                      <option value="tidak">Tidak Ada Tanggungan</option>
                      <option value="ada">Ada Tanggungan</option>
                    </select>
                  </div>

                  {d.mestika_has_dependents === "ada" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="mst-dep-type" className="text-xs font-bold text-[#17223B]">Rincian Tanggungan</Label>
                      <select
                        id="mst-dep-type"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-[#17223B]"
                        value={d.mestika_dependent_type}
                        onChange={(e) => {
                          setD({ ...d, mestika_dependent_type: e.target.value });
                          setMestikaError("");
                        }}
                        data-testid="mestika-dependent-type-select"
                      >
                        <option value="istri">Hanya Istri</option>
                        <option value="istri_anak_1">Istri dan Anak 1</option>
                        <option value="istri_anak_2">Istri dan Anak 2</option>
                        <option value="istri_anak_3">Istri dan Anak 3</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-3">
                    <h3 className="font-display text-sm font-bold text-[#17223B]">Pengajuan &amp; Take Over (Opsional)</h3>
                    <p className="text-[11px] text-slate-500">
                      Kosongkan Plafond/Tenor bila ingin menggunakan nilai maksimal otomatis. Isi Take Over bila menutup pinjaman lama (misal TO BWS).
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">Plafond Diajukan (Rp)</Label>
                      <CurrencyInput
                        placeholder="Kosongkan untuk maks"
                        value={d.mestika_req_loan}
                        onChange={(v) => { setD({ ...d, mestika_req_loan: v }); setMestikaError(""); }}
                        data-testid="mestika-requested-loan-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#1E7E34]" data-testid="mestika-loan-recommendation">
                        {mstRec?.maxPlafond !== null && mstRec?.maxPlafond !== undefined
                          ? `Maks: ${rp(Math.round(mstRec.maxPlafond))}${d.mestika_req_loan ? " (manual)" : ""}`
                          : "Lengkapi tanggal lahir & gaji"}
                      </small>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="mst-tenor" className="text-xs font-bold text-[#17223B]">Tenor Diajukan (bln)</Label>
                      <Input
                        id="mst-tenor"
                        type="number"
                        min="1"
                        max="240"
                        step="1"
                        placeholder="Kosongkan untuk maks"
                        className="h-10 border-slate-200 lp-num"
                        value={d.mestika_req_tenor}
                        onChange={(e) => { setD({ ...d, mestika_req_tenor: e.target.value.replace(/\D/g, "") }); setMestikaError(""); }}
                        data-testid="mestika-requested-tenor-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#1E7E34]" data-testid="mestika-tenor-recommendation">
                        {mstRec?.maxTenor > 0
                          ? `Maks: ${mstRec.maxTenor} bln${d.mestika_req_tenor ? " (manual)" : ""}`
                          : "Isi tanggal lahir"}
                      </small>
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs font-bold text-[#17223B]">Nominal Pelunasan Take Over / TO (Rp, Opsional)</Label>
                      <CurrencyInput
                        placeholder="0 (kosongkan jika tanpa Take Over)"
                        value={d.take_over}
                        onChange={(v) => { setD({ ...d, take_over: v }); setMestikaError(""); }}
                        data-testid="mestika-takeover-input"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Button
                    type="submit"
                    disabled={busy === "final"}
                    className="h-11 flex-1 bg-[#1E7E34] font-bold text-white hover:bg-[#165B26]"
                    data-testid="mestika-submit-button"
                  >
                    {busy === "final" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Hitung Simulasi Bank Mestika
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetMestikaForm}
                    className="h-11 border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                    data-testid="mestika-reset-button"
                  >
                    Atur Ulang
                  </Button>
                </div>
              </form>
            </Step>
          </div>

          <div className="space-y-6">
            {/* Emerald-Forest Recommendation Panel with Tiga Bermuda Amanah Identity */}
            <section
              className="rounded-2xl bg-gradient-to-br from-[#165B26] to-[#1E7E34] p-5 sm:p-6 text-white shadow-sm"
              data-testid="mestika-recommendation-panel"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bank_mestika" size="sm" className="ring-2 ring-white/25" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-200">
                      PARAMETER &amp; ALTERNATIF PLAFOND (TBA-MSTK 1.0)
                    </p>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white">
                      Estimasi Batas Pengajuan Bank Mestika
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-50">
                  Usia Lunas s.d. 80 Thn (79 Thn 11 Bln)
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                  <span className="block text-xs text-emerald-100/85">Maksimal Tenor (Maks 20 Thn)</span>
                  <strong className="mt-1 block font-display text-lg font-bold lp-num">
                    {mstRec?.maxTenor > 0
                      ? `${mstRec.maxTenor} bulan`
                      : "—"}
                  </strong>
                  {mstRec?.remainingAgeMonths > 0 && (
                    <span className="mt-0.5 block text-[11px] text-emerald-100/80 lp-num">
                      Sisa usia s.d. 79 thn 11 bln: {mstRec.remainingAgeMonths} bln
                    </span>
                  )}
                </div>
                <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                  <span className="block text-xs text-emerald-100/85">
                    Batas Angsuran (DSR {mstRec?.dsrPct ?? 99}% Gaji Pokok)
                  </span>
                  <strong className="mt-1 block font-display text-lg font-bold lp-num">
                    {Number(d.salary) > 0 ? rp(Math.round(mstRec?.paymentCap || 0)) : "—"}
                  </strong>
                  {Number(d.salary) > 0 && (
                    <span className="mt-0.5 block text-[11px] text-emerald-100/80 lp-num">
                      Gaji Pokok diakui: {rp(Math.round(mstRec?.basicSalary || 0))}
                    </span>
                  )}
                </div>
                <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                  <span className="block text-xs text-emerald-100/85">Maksimal Plafond (Batas Plafond)</span>
                  <strong className="mt-1 block font-display text-lg font-bold text-emerald-100 lp-num">
                    {mstRec?.maxPlafond !== null && mstRec?.maxPlafond !== undefined
                      ? rp(Math.round(mstRec.maxPlafond))
                      : "—"}
                  </strong>
                </div>
                <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                  <span className="block text-xs text-emerald-100/85">Alternatif Plafond (PV Murni 99%)</span>
                  <strong className="mt-1 block font-display text-lg font-bold text-amber-200 lp-num">
                    {mstRec?.altPlafond !== null && mstRec?.altPlafond !== undefined
                      ? rp(Math.round(mstRec.altPlafond))
                      : "—"}
                  </strong>
                </div>
              </div>
            </section>

            {/* Error Alert */}
            {mestikaError && (
              <div
                className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm font-medium text-red-700"
                data-testid="mestika-error-box"
              >
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
                <div>{mestikaError}</div>
              </div>
            )}

            {/* Final Result Section */}
            <div className="lp-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bank_mestika" size="sm" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1E7E34]">
                      HASIL SIMULASI PERHITUNGAN
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#17223B]">
                      Ringkasan Kredit Bank Mestika (TBA-MSTK 1.0)
                    </h2>
                  </div>
                </div>
                {sim && (
                  <span className="rounded-md bg-[#1E7E34]/10 px-3 py-1 text-xs font-bold text-[#165B26]" data-testid="sim-number">
                    {sim.sim_no}
                  </span>
                )}
              </div>

              {!res ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                  Lengkapi data debitur pada formulir di sebelah kiri, lalu tekan tombol &apos;Hitung Simulasi Bank Mestika&apos;.
                </div>
              ) : (
                <div className="space-y-6 lp-fade">
                  <ResultView r={res} />

                  <div className="space-y-4 border-t border-slate-100 pt-4">
                    {!sim && (
                      <Button
                        onClick={save}
                        disabled={busy === "save"}
                        className="h-11 w-full bg-[#1E7E34] font-bold text-white hover:bg-[#165B26]"
                        data-testid="calc-save-button"
                      >
                        {busy === "save" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Save className="mr-2 h-4 w-4" />
                            Simpan Simulasi Bank Mestika
                          </>
                        )}
                      </Button>
                    )}

                    {sim && (
                      <>
                        <DownloadActions sim={sim} />
                        <div className="rounded-xl border border-slate-200 p-4" data-testid="sim-approval-panel">
                          <p className="font-display text-sm font-bold text-[#17223B]">Persetujuan Simulasi</p>
                          {simStatus === "dibatalkan" ? (
                            <p className="mt-2 text-sm text-slate-500" data-testid="sim-cancelled">Pengajuan dibatalkan.</p>
                          ) : (
                            <>
                              {!leadId && (
                                <div className="mt-3 max-w-xs space-y-1.5">
                                  <Label htmlFor="mst-phone" className="text-xs">No. telepon calon debitur (untuk data leads)</Label>
                                  <Input id="mst-phone" inputMode="tel" className="h-9" value={phone} onChange={(e) => setPhone(e.target.value)} data-testid="approve-phone-input" />
                                </div>
                              )}
                              <div className="mt-3 flex flex-wrap gap-2">
                                <Button onClick={approve} disabled={busy === "approve"} className="bg-[#1E7E34] hover:bg-[#165B26] font-bold" data-testid="approve-sim-button">
                                  Setujui Simulasi &amp; Lanjut Pengajuan
                                </Button>
                                <Button variant="outline" onClick={cancel} className="text-red-600 font-semibold" data-testid="cancel-sim-button">
                                  Batalkan Pengajuan
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                        <AiSummary sim={sim} />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {viewStage === "workspace" && bank && isBsi && (
        <div className="grid gap-6 xl:grid-cols-[480px_1fr] lp-fade" data-testid="bsi-calculator-layout">
          <div className="space-y-6">
            <Step
              n="1"
              title={
                isBsiPensiun
                  ? "Formulir Simulasi Pembiayaan BSI Pensiun Berkah"
                  : "Formulir Simulasi Pembiayaan BSI Mitraguna Prapensiun"
              }
              testid="bsi-step-1"
            >
              <div className="mb-3.5 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bsi_prapen" size="md" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-[#17223B]">
                      PT Swara Ganiyy Utama • Bank Syariah Indonesia
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isBsiPensiun
                        ? "Pensiun Berkah (Pensiun Murni & Janda) • Reguler & Atribusi Premi"
                        : "Simulasi Pembiayaan Syariah • Dekade Berkah (PP10) & Tri Berkah (PP3)"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Segmented Mode Switcher: Prapensiun vs Pensiun Berkah */}
              <div
                className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1"
                data-testid="bsi-mode-switcher"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!isBsiPensiun) return;
                    const today = todayIsoLocal();
                    setD({
                      ...d,
                      bsi_sub_product: "PP10",
                      bsi_req_tenor: d.bsi_req_tenor || "180",
                      bsi_start_angsuran: nextMonth25IsoLocal(d.bsi_proyeksi_cair || today)
                    });
                    setBsiError("");
                    reset();
                  }}
                  data-testid="bsi-mode-prapen-btn"
                  className={cn(
                    "rounded-lg px-2.5 py-2 text-center text-xs font-bold transition-all",
                    !isBsiPensiun
                      ? "bg-[#351080] text-white shadow-xs"
                      : "text-slate-600 hover:bg-white/70 hover:text-[#17223B]"
                  )}
                >
                  Prapensiun (PP10 &amp; PP3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isBsiPensiun) return;
                    const today = todayIsoLocal();
                    const cair = d.bsi_proyeksi_cair || today;
                    setD({
                      ...d,
                      bsi_sub_product: "PENSIUN",
                      bsi_process_iso: d.bsi_process_iso || cair,
                      bsi_proyeksi_cair: cair,
                      bsi_start_angsuran: nextMonthFirstIsoLocal(cair),
                      bsi_req_tenor: ""
                    });
                    setBsiError("");
                    reset();
                  }}
                  data-testid="bsi-mode-pensiun-btn"
                  className={cn(
                    "rounded-lg px-2.5 py-2 text-center text-xs font-bold transition-all",
                    isBsiPensiun
                      ? "bg-[#078D67] text-white shadow-xs"
                      : "text-slate-600 hover:bg-white/70 hover:text-[#17223B]"
                  )}
                >
                  Pensiun Berkah (Murni / Janda)
                </button>
              </div>

              {isBsiPensiun ? (
                <form onSubmit={calcBsiSubmit} className="space-y-4" noValidate data-testid="bsi-pensiun-form">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] text-[#065f46]">
                    <span>
                      Rumus resmi <b>Sheet Biru Kalkulator Pensiun BSI rev1</b> (Akseptasi Pensiun • Pensiun • Rincain keNsb).
                    </span>
                    <button
                      type="button"
                      onClick={prefillBsiPensiunAnchor}
                      className="rounded-md bg-[#078D67] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#067455] shrink-0"
                      data-testid="bsi-pensiun-prefill-btn"
                    >
                      Muat Contoh Uji Excel BSI (Rp166 Jt)
                    </button>
                  </div>

                  {/* BAGIAN A: IDENTITAS, USIA & PROFIL PENSIUN */}
                  <div className="space-y-3.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      A. Identitas, Usia &amp; Profil Penerima Pensiun
                    </span>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-pen-name" className="text-xs font-bold text-[#17223B]">
                        1. Nama Calon Nasabah
                      </Label>
                      <Input
                        id="bsi-pen-name"
                        required
                        placeholder="Nama lengkap sesuai KTP / SK Pensiun"
                        className="h-10 border-slate-200 text-xs font-semibold"
                        value={d.name}
                        onChange={(e) => { setD({ ...d, name: e.target.value }); setBsiError(""); reset(); }}
                        data-testid="calc-name-input"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-birth" className="text-xs font-bold text-[#17223B]">
                          2. Tanggal Lahir
                        </Label>
                        <Input
                          id="bsi-pen-birth"
                          type="date"
                          required
                          className="h-10 border-slate-200 lp-num text-xs font-semibold"
                          value={d.bsi_birth_iso}
                          onChange={(e) => {
                            const iso = e.target.value;
                            setD({ ...d, bsi_birth_iso: iso, birth: iso });
                            setBsiError("");
                            reset();
                          }}
                          data-testid="bsi-birth-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-nip" className="text-xs font-bold text-[#17223B]">
                          3. Nopen / NIP Pensiun
                        </Label>
                        <Input
                          id="bsi-pen-nip"
                          placeholder="Nomor Pensiun / NOTAS (opsional)"
                          className="h-10 border-slate-200 font-mono text-xs"
                          value={d.nip}
                          onChange={(e) => setD({ ...d, nip: e.target.value })}
                          data-testid="bsi-nip-input"
                        />
                      </div>
                    </div>

                    {bsiPenRec && (
                      <div
                        className={cn(
                          "rounded-xl border p-3.5 text-xs transition-all lp-fade",
                          bsiPenRec.ageStatus !== "ELIGIBLE"
                            ? "border-red-200 bg-red-50/90 text-red-900"
                            : "border-[#078D67]/25 bg-gradient-to-br from-[#078D67]/8 to-emerald-50/80 text-[#17223B]"
                        )}
                        data-testid="bsi-pensiun-age-card"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-black/10 pb-2">
                          <div className="flex items-center gap-2">
                            <UserCheck
                              className={cn(
                                "h-4 w-4 shrink-0",
                                bsiPenRec.ageStatus !== "ELIGIBLE" ? "text-red-600" : "text-[#078D67]"
                              )}
                            />
                            <span className="font-display font-bold">
                              {bsiPenRec.ageStatus === "ELIGIBLE"
                                ? "Memenuhi Ketentuan Usia Pensiun Berkah"
                                : "Perhatian Ketentuan Usia Masuk"}
                            </span>
                          </div>
                          <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-extrabold text-[#351080] shadow-2xs lp-num">
                            Simas Nearest: {bsiPenRec.entryAgeNearest} Thn
                          </span>
                        </div>

                        <div className="mt-2.5 grid grid-cols-3 gap-2">
                          <div className="rounded-lg bg-white/75 p-2 border border-black/5">
                            <span className="block text-[10px] text-slate-500">Usia Eksak</span>
                            <strong className="mt-0.5 block text-[11px] font-bold text-[#17223B] lp-num">
                              {bsiPenRec.ageObj.exactText}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-white/75 p-2 border border-black/5">
                            <span className="block text-[10px] text-slate-500">Usia Bank (DAYS360)</span>
                            <strong className="mt-0.5 block text-[11px] font-bold text-[#078D67] lp-num">
                              {bsiPenRec.bankAgeDays360} Thn (Min {bsiPenRec.minBankAge})
                            </strong>
                          </div>
                          <div className="rounded-lg bg-white/75 p-2 border border-black/5">
                            <span className="block text-[10px] text-slate-500">Maks Tenor (≤74,5 Th)</span>
                            <strong className="mt-0.5 block text-[11px] font-bold text-[#351080] lp-num">
                              {bsiPenRec.maxTenor} Bulan
                            </strong>
                          </div>
                        </div>

                        <p className="mt-2 text-[11px] leading-relaxed opacity-90">
                          {bsiPenRec.ageReason}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-sub-product" className="text-xs font-bold text-[#17223B]">
                          4. Tipe Produk BSI
                        </Label>
                        <select
                          id="bsi-pen-sub-product"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                          value={d.bsi_sub_product}
                          onChange={(e) => {
                            const sub = e.target.value;
                            const today = todayIsoLocal();
                            setD({
                              ...d,
                              bsi_sub_product: sub,
                              bsi_req_tenor: sub === "PENSIUN" ? "" : "180",
                              bsi_start_angsuran:
                                sub === "PENSIUN"
                                  ? nextMonthFirstIsoLocal(d.bsi_proyeksi_cair || today)
                                  : nextMonth25IsoLocal(d.bsi_proyeksi_cair || today)
                            });
                            setBsiError("");
                            reset();
                          }}
                          data-testid="bsi-sub-product-select"
                        >
                          <option value="PENSIUN">3. Pensiun Berkah (Pensiun Murni / Janda)</option>
                          <option value="PP10">1. Prapen 10 Tahun (Dekade Berkah)</option>
                          <option value="PP3">2. Prapen 3 Tahun (Tri Berkah)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-retired-type" className="text-xs font-bold text-[#17223B]">
                          5. Tipe Penerima Pensiun
                        </Label>
                        <select
                          id="bsi-retired-type"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                          value={d.bsi_retired_type}
                          onChange={(e) => { setD({ ...d, bsi_retired_type: e.target.value }); setBsiError(""); reset(); }}
                          data-testid="bsi-retired-type-select"
                        >
                          <option value="pensiunan">Pensiun Sendiri (Usia Min 50 Thn)</option>
                          <option value="janda">Pensiun Janda / Duda (Usia Min 48 Thn)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-spouse-status" className="text-xs font-bold text-[#17223B]">
                          6. Status Pasangan (Pengali Gaji)
                        </Label>
                        <select
                          id="bsi-spouse-status"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                          value={d.bsi_spouse_status}
                          onChange={(e) => { setD({ ...d, bsi_spouse_status: e.target.value }); reset(); }}
                          data-testid="bsi-spouse-status-select"
                        >
                          <option value="single">Sendiri / Tanpa Pasangan (100%)</option>
                          <option value="with_spouse">Ada Pasangan (98% sesuai Akseptasi)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-flagging" className="text-xs font-bold text-[#17223B]">
                          7. Flagging Juru Bayar
                        </Label>
                        <select
                          id="bsi-flagging"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                          value={d.bsi_flagging}
                          onChange={(e) => {
                            const flg = e.target.value;
                            setD({ ...d, bsi_flagging: flg });
                            if (flg === "ASABRI") setDapem("ASABRI");
                            else if (flg.startsWith("TASPEN")) setDapem("TASPEN");
                            reset();
                          }}
                          data-testid="bsi-flagging-select"
                        >
                          {BSI_PENSIUN_FLAGGING_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* BAGIAN B: MANFAAT PENSIUN & RASIO DBR / DSR */}
                  <div className="border-t border-slate-100 pt-4 space-y-3.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      B. Manfaat Pensiun, Rasio DBR/DSR &amp; Kewajiban Berjalan
                    </span>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">
                        8. Manfaat Pensiun Bulanan Bersih (Rp)
                      </Label>
                      <CurrencyInput
                        required
                        value={d.pension_salary}
                        onChange={(v) => { setD({ ...d, pension_salary: v, salary: v }); setBsiError(""); reset(); }}
                        placeholder="Masukkan manfaat pensiun sesuai SK / Karip"
                        data-testid="bsi-pension-salary-input"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-ratio-basis" className="text-xs font-bold text-[#17223B]">
                          9a. Dasar Perhitungan Rasio
                        </Label>
                        <select
                          id="bsi-ratio-basis"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                          value={d.bsi_ratio_basis}
                          onChange={(e) => { setD({ ...d, bsi_ratio_basis: e.target.value }); reset(); }}
                          data-testid="bsi-ratio-basis-select"
                        >
                          <option value="DBR">DBR (Kapasitas dikurangi angsuran lain)</option>
                          <option value="DSR">DSR (Kapasitas murni % manfaat pensiun)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-ratio-pct" className="text-xs font-bold text-[#17223B]">
                          9b. Batas Rasio Maksimal
                        </Label>
                        <select
                          id="bsi-ratio-pct"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                          value={d.bsi_ratio_pct}
                          onChange={(e) => { setD({ ...d, bsi_ratio_pct: e.target.value }); reset(); }}
                          data-testid="bsi-ratio-pct-select"
                        >
                          <option value="90">90% (Standar Payroll Pensiun)</option>
                          <option value="70">70% (Batas Konservatif)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-slate-700">
                        10. Angsuran Pinjaman Lain yang Masih Berjalan (Opsional • Rp/bln)
                      </Label>
                      <CurrencyInput
                        value={d.bsi_ongoing_installments}
                        onChange={(v) => { setD({ ...d, bsi_ongoing_installments: v }); reset(); }}
                        placeholder="0"
                        data-testid="bsi-ongoing-installments-input"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs sm:grid-cols-2">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase text-slate-500">
                          Manfaat Pensiun Efektif ({d.bsi_spouse_status === "with_spouse" ? "98%" : "100%"})
                        </span>
                        <strong className="mt-0.5 block text-sm font-extrabold text-[#17223B] lp-num">
                          {rp(Math.round(Number(d.pension_salary || 0) * (d.bsi_spouse_status === "with_spouse" ? 0.98 : 1)))}
                        </strong>
                      </div>
                      <div className="sm:text-right">
                        <span className="block text-[10px] font-semibold uppercase text-slate-500">
                          Kapasitas Angsuran ({d.bsi_ratio_basis} {d.bsi_ratio_pct}%)
                        </span>
                        <strong className="mt-0.5 block text-sm font-extrabold text-[#078D67] lp-num">
                          {rp(Math.floor(bsiPenRec?.capacityExact || 0))} / bln
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* BAGIAN C: TENOR, PRICE DASAR & TANGGAL POLIS / ANGSURAN */}
                  <div className="border-t border-slate-100 pt-4 space-y-3.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      C. Tenor, Price Dasar &amp; Tanggal Pertanggungan
                    </span>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="bsi-pen-tenor" className="text-xs font-bold text-[#17223B]">
                          11. Jangka Waktu / Tenor (1 s.d. {bsiPenRec?.maxTenorCap || 180} Bulan)
                        </Label>
                        {bsiPenRec?.maxTenor > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setD({ ...d, bsi_req_tenor: String(bsiPenRec.maxTenor) });
                              reset();
                            }}
                            className="text-[11px] font-bold text-[#078D67] hover:underline"
                          >
                            Gunakan Maks Tenor ({bsiPenRec.maxTenor} bln)
                          </button>
                        )}
                      </div>
                      <Input
                        id="bsi-pen-tenor"
                        type="number"
                        min="1"
                        max={bsiPenRec?.maxTenorCap || 180}
                        step="1"
                        placeholder={bsiPenRec?.maxTenor > 0 ? `Otomatis Maks Tenor (${bsiPenRec.maxTenor} bln)` : "Contoh: 169"}
                        className="h-10 border-slate-200 lp-num text-xs font-bold"
                        value={d.bsi_req_tenor}
                        onChange={(e) => { setD({ ...d, bsi_req_tenor: e.target.value.replace(/\D/g, "") }); reset(); }}
                        data-testid="bsi-tenor-input"
                      />
                    </div>

                    <div className="rounded-xl border border-[#351080]/20 bg-[#351080]/[0.03] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Percent className="h-3.5 w-3.5 text-[#351080]" />
                          <Label htmlFor="bsi-pen-price" className="text-xs font-bold text-[#17223B]">
                            12. Price Dasar Pembiayaan (% Efektif p.a.)
                          </Label>
                        </div>
                        {bsiPenRec?.liveSelected && (
                          <span className="rounded bg-[#078D67]/12 px-2 py-0.5 text-[10px] font-bold text-[#078D67] lp-num">
                            Price Akhir: {bsiPenRec.liveSelected.annualPricePct.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% p.a.
                          </span>
                        )}
                      </div>
                      <Input
                        id="bsi-pen-price"
                        type="number"
                        step="0.01"
                        min="1"
                        max="30"
                        placeholder="Contoh: 10.50"
                        className="h-10 border-slate-200 bg-white lp-num text-xs font-bold text-[#351080]"
                        value={d.bsi_price_pensiun}
                        onChange={(e) => { setD({ ...d, bsi_price_pensiun: e.target.value }); reset(); }}
                        data-testid="bsi-price-pensiun-input"
                      />
                      <div className="flex flex-wrap gap-1">
                        {["10.00", "10.50", "11.00", "11.50", "12.00"].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => { setD({ ...d, bsi_price_pensiun: val }); reset(); }}
                            className={cn(
                              "rounded border px-2 py-0.5 text-[10px] font-bold lp-num transition-colors",
                              d.bsi_price_pensiun === val
                                ? "border-[#351080] bg-[#351080] text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:border-[#351080]"
                            )}
                          >
                            {val.replace(".", ",")}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-proc" className="text-xs font-bold text-[#17223B]">
                          13a. Tgl Proses
                        </Label>
                        <Input
                          id="bsi-pen-proc"
                          type="date"
                          className="h-10 border-slate-200 lp-num text-xs font-semibold"
                          value={d.bsi_process_iso}
                          onChange={(e) => {
                            const procIso = e.target.value;
                            setD({
                              ...d,
                              bsi_process_iso: procIso,
                              bsi_proyeksi_cair: procIso,
                              bsi_start_angsuran: nextMonthFirstIsoLocal(procIso)
                            });
                            reset();
                          }}
                          data-testid="bsi-process-date-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-cair" className="text-xs font-bold text-[#17223B]">
                          13b. Mulai Polis / Cair
                        </Label>
                        <Input
                          id="bsi-pen-cair"
                          type="date"
                          className="h-10 border-slate-200 lp-num text-xs font-semibold"
                          value={d.bsi_proyeksi_cair}
                          onChange={(e) => {
                            const cairIso = e.target.value;
                            setD({
                              ...d,
                              bsi_proyeksi_cair: cairIso,
                              bsi_start_angsuran: nextMonthFirstIsoLocal(cairIso)
                            });
                            reset();
                          }}
                          data-testid="bsi-proyeksi-cair-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-start" className="text-xs font-bold text-[#17223B]">
                          13c. Angsuran Ke-1
                        </Label>
                        <Input
                          id="bsi-pen-start"
                          type="date"
                          className="h-10 border-slate-200 lp-num text-xs font-semibold"
                          value={d.bsi_start_angsuran}
                          onChange={(e) => { setD({ ...d, bsi_start_angsuran: e.target.value }); reset(); }}
                          data-testid="bsi-start-angsuran-input"
                        />
                      </div>
                    </div>

                    {bsiPenRec?.lastInstallmentIso && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-700 lp-num">
                        <span>
                          Angsuran Terakhir: <b>{fmtDate(bsiPenRec.lastInstallmentIso)}</b>
                        </span>
                        <span>
                          Akhir Polis Simas: <b className="text-[#078D67]">{fmtDate(bsiPenRec.policyEndIso)}</b>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* BAGIAN D: SKEMA PERTANGGUNGAN, PELUNASAN & PLAFOND */}
                  <div className="border-t border-slate-100 pt-4 space-y-3.5">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      D. Skema Pertanggungan Simas Pensiun, Pelunasan &amp; Plafond
                    </span>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-pen-skema" className="text-xs font-bold text-[#17223B]">
                        14. Skema Pertanggungan Asuransi (C16 Sheet Pensiun)
                      </Label>
                      <select
                        id="bsi-pen-skema"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                        value={d.bsi_skema}
                        onChange={(e) => { setD({ ...d, bsi_skema: e.target.value }); reset(); }}
                        data-testid="bsi-skema-select"
                      >
                        <option value="Atribusi">3. Atribusi Premi (Premi ke Margin + Blokir 2x Angsuran)</option>
                        <option value="Non-Atribusi">1. Reguler / Non-Atribusi (Premi Potong Pencairan + Blokir 0x)</option>
                      </select>
                    </div>

                    {bsiPenRec?.liveSelected && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-[#078D67] lp-num">
                        <div>
                          <span className="block text-[10px] font-semibold uppercase text-slate-500">
                            Premi Simas Pensiun ({bsiPenRec.isAtribusi ? "Atribusi Gross-UP" : "Reguler"})
                          </span>
                          <strong className="text-sm font-extrabold text-[#078D67]">
                            {rp(Math.round(bsiPenRec.liveSelected.premiumExact))}
                          </strong>
                        </div>
                        <div className="text-right">
                          <span className="rounded bg-[#078D67]/15 px-2 py-0.5 text-[10px] font-bold">
                            {(bsiPenRec.tariffPermil || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ‰ • {bsiPenRec.liveSelected.mcuStatus === "NON_MCU" ? "Non-MCU" : bsiPenRec.liveSelected.mcuStatus}
                          </span>
                          <span className="mt-0.5 block text-[10px] text-slate-600">
                            UP Pertanggungan: {rp(Math.round(bsiPenRec.liveSelected.sumAssured))}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-red-700">
                        15. Pelunasan Yang Lama / Take Over (- Rp)
                      </Label>
                      <CurrencyInput
                        placeholder="0"
                        value={d.pelunasan_lama}
                        onChange={(v) => { setD({ ...d, pelunasan_lama: v, take_over: v }); reset(); }}
                        data-testid="bsi-pelunasan-lama-input"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-bold text-[#17223B]">
                            16a. Plafond Pensiun (Maks Rp350 Jt)
                          </Label>
                          {bsiPenRec?.maxPlafondSelected > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setD({ ...d, bsi_req_loan: bsiPenRec.maxPlafondSelected });
                                reset();
                              }}
                              className="text-[10px] font-bold text-[#078D67] hover:underline"
                            >
                              Isi Maks ({rp(bsiPenRec.maxPlafondSelected)})
                            </button>
                          )}
                        </div>
                        <CurrencyInput
                          placeholder="Kosongkan untuk otomatis Plafond Maksimal"
                          value={d.bsi_req_loan}
                          onChange={(v) => { setD({ ...d, bsi_req_loan: v }); setBsiError(""); reset(); }}
                          data-testid="bsi-requested-loan-input"
                        />
                        <small className="block text-[11px] font-semibold text-[#078D67] lp-num" data-testid="bsi-loan-recommendation">
                          {bsiPenRec?.maxPlafondSelected > 0
                            ? `Maks ${bsiPenRec.isAtribusi ? "Atribusi" : "Reguler"}: ${rp(bsiPenRec.maxPlafondSelected)} (Reguler: ${rp(bsiPenRec.maxPlafondReguler)})`
                            : "Lengkapi tanggal lahir & manfaat pensiun"}
                        </small>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-pen-akad" className="text-xs font-bold text-[#17223B]">
                          16b. Akad Pembiayaan
                        </Label>
                        <select
                          id="bsi-pen-akad"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                          value={d.bsi_akad}
                          onChange={(e) => { setD({ ...d, bsi_akad: e.target.value }); reset(); }}
                          data-testid="bsi-akad-select"
                        >
                          <option value="MMQ">MMQ (Musyarakah Mutanaqishah)</option>
                          <option value="Murabahah">Murabahah</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {bsiError && (
                    <div className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700" data-testid="bsi-error-box">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                      <span>{bsiError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <Button
                      type="submit"
                      disabled={busy === "final"}
                      className="h-11 flex-1 bg-[#078D67] font-bold text-white hover:bg-[#067455] shadow-xs"
                      data-testid="bsi-submit-button"
                    >
                      {busy === "final" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Hitung Simulasi BSI Pensiun Berkah
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetBsiForm}
                      className="h-11 border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                      data-testid="bsi-reset-button"
                    >
                      Atur Ulang
                    </Button>
                  </div>
                </form>
              ) : (
              <form onSubmit={calcBsiSubmit} className="space-y-4" noValidate>
                {/* BAGIAN A: IDENTITAS, TANGGAL LAHIR (+ NOTIF UMUR), NIP, TIPE PRODUK & PAYROLL */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      A. Identitas, Usia &amp; Skema Produk
                    </span>
                  </div>

                  {/* 1. Nama */}
                  <div className="space-y-1.5">
                    <Label htmlFor="bsi-name" className="text-xs font-bold text-[#17223B]">
                      1. Nama Calon Nasabah
                    </Label>
                    <Input
                      id="bsi-name"
                      required
                      placeholder="Nama lengkap sesuai KTP / SK"
                      className="h-10 border-slate-200 text-xs font-semibold"
                      value={d.name}
                      onChange={(e) => { setD({ ...d, name: e.target.value }); setBsiError(""); reset(); }}
                      data-testid="calc-name-input"
                    />
                  </div>

                  {/* 2. Tanggal Lahir (Format Date Picker sama seperti Bank Capital & Mestika) + 3. NIP */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-birth" className="text-xs font-bold text-[#17223B]">
                        2. Tanggal Lahir
                      </Label>
                      <Input
                        id="bsi-birth"
                        type="date"
                        required
                        className="h-10 border-slate-200 lp-num text-xs font-semibold"
                        value={d.bsi_birth_iso}
                        onChange={(e) => {
                          const iso = e.target.value;
                          const dobObj = parseIsoDateLocal(iso);
                          const nextBupYr = dobObj ? String(dobObj.getFullYear() + Number(d.bup_age || 58)) : d.tmt_pensiun_year;
                          setD({ ...d, bsi_birth_iso: iso, birth: iso, tmt_pensiun_year: nextBupYr });
                          setBsiError("");
                          reset();
                        }}
                        data-testid="bsi-birth-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-nip" className="text-xs font-bold text-[#17223B]">
                        3. NIP Pegawai
                      </Label>
                      <Input
                        id="bsi-nip"
                        placeholder="18 digit NIP (opsional)"
                        className="h-10 border-slate-200 font-mono text-xs"
                        value={d.nip}
                        onChange={(e) => setD({ ...d, nip: e.target.value })}
                        data-testid="bsi-nip-input"
                      />
                    </div>
                  </div>

                  {/* NOTIFIKASI UMUR & REKOMENDASI USIA NASABAH OTOMATIS */}
                  {bsiRec?.ready && (
                    <div
                      className={cn(
                        "rounded-xl border p-3.5 text-xs transition-all lp-fade",
                        bsiRec.ageStatusTone === "red"
                          ? "border-red-200 bg-red-50/90 text-red-900"
                          : bsiRec.ageStatusTone === "amber"
                          ? "border-amber-200 bg-amber-50/90 text-amber-900"
                          : "border-[#078D67]/25 bg-gradient-to-br from-[#078D67]/8 to-emerald-50/80 text-[#17223B]"
                      )}
                      data-testid="bsi-age-notification-card"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-black/10 pb-2">
                        <div className="flex items-center gap-2">
                          <UserCheck
                            className={cn(
                              "h-4 w-4 shrink-0",
                              bsiRec.ageStatusTone === "red"
                                ? "text-red-600"
                                : bsiRec.ageStatusTone === "amber"
                                ? "text-amber-600"
                                : "text-[#078D67]"
                            )}
                          />
                          <span className="font-display font-bold">
                            {bsiRec.ageRecommendationTitle}
                          </span>
                        </div>
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-extrabold text-[#351080] shadow-2xs lp-num">
                          Simas Nearest: {bsiRec.nearestAge} Thn
                        </span>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <div className="rounded-lg bg-white/75 p-2 border border-black/5">
                          <span className="block text-[10px] text-slate-500">Usia Eksak</span>
                          <strong className="mt-0.5 block text-[11px] font-bold text-[#17223B] lp-num" data-testid="bsi-exact-age-text">
                            {bsiRec.ageObj.exactText}
                          </strong>
                        </div>
                        <div className="rounded-lg bg-white/75 p-2 border border-black/5">
                          <span className="block text-[10px] text-slate-500">Sisa Aktif ke BUP ({bsiRec.targetBupYear})</span>
                          <strong className="mt-0.5 block text-[11px] font-bold text-[#078D67] lp-num" data-testid="bsi-months-to-bup">
                            {bsiRec.actualMonthsToBup} Bulan
                          </strong>
                        </div>
                        <div className="col-span-2 sm:col-span-1 rounded-lg bg-white/75 p-2 border border-black/5">
                          <span className="block text-[10px] text-slate-500">
                            Maks Tenor Usia ({bsiRec.maxEndYears}th {bsiRec.maxEndMonthsPart}bln)
                          </span>
                          <strong className="mt-0.5 block text-[11px] font-bold text-[#351080] lp-num" data-testid="bsi-max-age-tenor">
                            {bsiRec.maxTenor} Bulan (Maks UP Rp{(bsiRec.maxUpAllowed / 1e6).toFixed(0)} Jt)
                          </strong>
                        </div>
                      </div>

                      <p className="mt-2 text-[11px] leading-relaxed opacity-90">
                        {bsiRec.ageRecommendationDetail}
                      </p>

                      {bsiRec.recommendedSubProduct === "PP10" && d.bsi_sub_product !== "PP10" && (
                        <button
                          type="button"
                          onClick={() => {
                            setD({
                              ...d,
                              bsi_sub_product: "PP10",
                              bsi_status_gaji: d.bsi_status_gaji === "non_payroll" ? "payroll" : d.bsi_status_gaji
                            });
                            reset();
                          }}
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#078D67] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#067455]"
                          data-testid="bsi-apply-age-rec-btn"
                        >
                          Terapkan Rekomendasi: 1. Prapen 10 Tahun (PP10)
                        </button>
                      )}
                      {bsiRec.recommendedSubProduct === "PP3" && d.bsi_sub_product !== "PP3" && (
                        <button
                          type="button"
                          onClick={() => {
                            setD({ ...d, bsi_sub_product: "PP3" });
                            reset();
                          }}
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#351080] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#2a0c66]"
                          data-testid="bsi-apply-age-rec-btn"
                        >
                          Opsional: Gunakan 2. Prapen 3 Tahun (PP3 Pokok Aktif Rp10rb)
                        </button>
                      )}
                      {(bsiRec.recommendedSubProduct === "SUDAH_PENSIUN" || bsiRec.nearestAge > 65) && (
                        <button
                          type="button"
                          onClick={() => {
                            const cair = d.bsi_proyeksi_cair || todayIsoLocal();
                            setD({
                              ...d,
                              bsi_sub_product: "PENSIUN",
                              bsi_process_iso: cair,
                              bsi_start_angsuran: nextMonthFirstIsoLocal(cair),
                              bsi_req_tenor: ""
                            });
                            setBsiError("");
                            reset();
                          }}
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#078D67] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#067455]"
                          data-testid="bsi-switch-to-pensiun-btn"
                        >
                          Alihkan ke 3. Pensiun Berkah (Pensiun Murni / Janda)
                        </button>
                      )}
                    </div>
                  )}

                  {/* 4. Tipe Produk & 5. Status Payroll */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-sub-product" className="text-xs font-bold text-[#17223B]">
                        4. Tipe Produk
                      </Label>
                      <select
                        id="bsi-sub-product"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                        value={d.bsi_sub_product}
                        onChange={(e) => {
                          const sub = e.target.value;
                          if (sub === "PENSIUN") {
                            const cair = d.bsi_proyeksi_cair || todayIsoLocal();
                            setD({
                              ...d,
                              bsi_sub_product: "PENSIUN",
                              bsi_process_iso: cair,
                              bsi_start_angsuran: nextMonthFirstIsoLocal(cair),
                              bsi_req_tenor: ""
                            });
                          } else {
                            const nextStatus = sub === "PP10" && d.bsi_status_gaji === "non_payroll" ? "payroll" : d.bsi_status_gaji;
                            setD({ ...d, bsi_sub_product: sub, bsi_status_gaji: nextStatus });
                          }
                          setBsiError("");
                          reset();
                        }}
                        data-testid="bsi-sub-product-select"
                      >
                        <option value="PP10">1. Prapen 10 Tahun (Dekade Berkah)</option>
                        <option value="PP3">2. Prapen 3 Tahun (Tri Berkah)</option>
                        <option value="PENSIUN">3. Pensiun Berkah (Pensiun Murni / Janda)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-status-gaji" className="text-xs font-bold text-[#17223B]">
                        5. Status Payroll
                      </Label>
                      <select
                        id="bsi-status-gaji"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B] focus:border-[#078D67] focus:outline-none"
                        value={d.bsi_status_gaji}
                        onChange={(e) => {
                          const stat = e.target.value;
                          const nextSub = stat === "non_payroll" ? "PP3" : d.bsi_sub_product;
                          const nextDbr = stat === "comitted_payroll" ? (d.bsi_dbr_chosen || "70") : (stat === "non_payroll" ? "50" : "70");
                          setD({ ...d, bsi_status_gaji: stat, bsi_sub_product: nextSub, bsi_dbr_chosen: nextDbr });
                          setBsiError("");
                          reset();
                        }}
                        data-testid="bsi-status-gaji-select"
                      >
                        <option value="payroll">Payroll (DBR 70%)</option>
                        <option value="comitted_payroll">Comitted Payroll (DBR 70% / 80%)</option>
                        <option value="non_payroll">Non Payroll (DBR 50% • Khusus PP3)</option>
                      </select>
                      {d.bsi_status_gaji === "comitted_payroll" && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          <span className="text-[10px] font-semibold text-slate-500">Batas DBR Comitted:</span>
                          {["70", "80"].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => { setD({ ...d, bsi_dbr_chosen: val }); reset(); }}
                              className={cn(
                                "rounded border px-2 py-0.5 text-[10px] font-bold lp-num transition-colors",
                                String(d.bsi_dbr_chosen || "70") === val
                                  ? "border-[#078D67] bg-[#078D67] text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-[#078D67]"
                              )}
                              data-testid={`bsi-dbr-${val}-btn`}
                            >
                              DBR {val}%
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* BAGIAN B: KOMPONEN PENGHASILAN AKTIF (Urutan Akseptasi Baris 6) */}
                <div className="border-t border-slate-100 pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                        B. 6. Komponen Penghasilan Masa Aktif (Bobot Resmi BSI)
                      </span>
                      <p className="text-[11px] text-slate-500">
                        Gaji Pokok 100% • Uang Makan 90% • Tunj. Rutin 1 Bln 90% • Tunj. 3 Bln 50% • Tunj. Lain 80%
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-[#17223B]">Gaji Pokok (Diakui 100%)</Label>
                      <CurrencyInput
                        required
                        value={d.gaji_pokok}
                        onChange={(v) => handleGajiComponentChange("gaji_pokok", v)}
                        placeholder="0"
                        data-testid="bsi-gaji-pokok-input"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-700">Uang Makan (Diakui 90%)</Label>
                      <CurrencyInput
                        value={d.uang_makan}
                        onChange={(v) => handleGajiComponentChange("uang_makan", v)}
                        placeholder="0"
                        data-testid="bsi-uang-makan-input"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-700">Tunjangan Rutin Tiap 1 Bulan (90%)</Label>
                      <CurrencyInput
                        value={d.tunjangan_rutin_1}
                        onChange={(v) => handleGajiComponentChange("tunjangan_rutin_1", v)}
                        placeholder="0"
                        data-testid="bsi-tunjangan-1-input"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-semibold text-slate-700">Tunjangan Rutin Tiap 3 Bulan (50%)</Label>
                      <CurrencyInput
                        value={d.tunjangan_rutin_3}
                        onChange={(v) => handleGajiComponentChange("tunjangan_rutin_3", v)}
                        placeholder="0"
                        data-testid="bsi-tunjangan-3-input"
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs font-semibold text-slate-700">Tunjangan Lain Tiap 1 Bulan (80%)</Label>
                      <CurrencyInput
                        value={d.tunjangan_lain_1}
                        onChange={(v) => handleGajiComponentChange("tunjangan_lain_1", v)}
                        placeholder="0"
                        data-testid="bsi-tunjangan-lain-input"
                      />
                    </div>
                  </div>

                  {/* Ringkasan Penghasilan Aktif Diakui & Akseptasi Aktif */}
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase text-slate-500">
                        Total Penghasilan Diakui
                      </span>
                      <strong className="mt-0.5 block text-sm font-extrabold text-[#17223B] lp-num" data-testid="bsi-recognized-salary-summary">
                        {rp(bsiRec?.recognizedSalary || 0)}
                      </strong>
                    </div>
                    <div className="sm:text-right">
                      <span className="block text-[10px] font-semibold uppercase text-slate-500">
                        Akseptasi Aktif ({bsiRec?.dbrLabel} • DBR {bsiRec?.dbrRate}%)
                      </span>
                      <strong className="mt-0.5 block text-sm font-extrabold text-[#078D67] lp-num" data-testid="bsi-active-acceptance-summary">
                        {rp(bsiRec?.akseptasiAktif || 0)} / bln
                      </strong>
                    </div>
                  </div>
                </div>

                {/* BAGIAN C: MASA KERJA, PENSIUN, TENOR & PRICE MANUAL */}
                <div className="border-t border-slate-100 pt-4 space-y-3.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                    C. Masa Kerja, Pensiun, Tenor &amp; Price Manual
                  </span>

                  {/* 7. TMT Bekerja & 8. TMT Pensiun + BUP */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-tmt-kerja" className="text-xs font-bold text-[#17223B]">
                        7. TMT Bekerja
                      </Label>
                      <Input
                        id="bsi-tmt-kerja"
                        type="date"
                        className="h-10 border-slate-200 lp-num text-xs"
                        value={d.tmt_bekerja}
                        onChange={(e) => setD({ ...d, tmt_bekerja: e.target.value })}
                        data-testid="bsi-tmt-bekerja-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-bup" className="text-xs font-bold text-[#17223B]">
                        8a. Usia BUP
                      </Label>
                      <select
                        id="bsi-bup"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#17223B]"
                        value={d.bup_age}
                        onChange={(e) => {
                          const nextBup = e.target.value;
                          const dobObj = parseIsoDateLocal(d.bsi_birth_iso);
                          const nextYear = dobObj ? String(dobObj.getFullYear() + Number(nextBup)) : d.tmt_pensiun_year;
                          setD({ ...d, bup_age: nextBup, tmt_pensiun_year: nextYear });
                          reset();
                        }}
                        data-testid="bsi-bup-age-select"
                      >
                        <option value="58">58 Thn (Reguler)</option>
                        <option value="60">60 Thn (Guru/Dosen)</option>
                        <option value="65">65 Thn (Ahli/Utama)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-tmt" className="text-xs font-bold text-[#17223B]">
                        8b. Tahun Mencapai Usia BUP
                      </Label>
                      <Input
                        id="bsi-tmt"
                        type="number"
                        placeholder={bsiRec?.bupAttainmentYear ? String(bsiRec.bupAttainmentYear) : "Contoh: 2027"}
                        className="h-10 border-slate-200 lp-num text-xs font-semibold"
                        value={d.tmt_pensiun_year}
                        onChange={(e) => { setD({ ...d, tmt_pensiun_year: e.target.value }); reset(); }}
                        data-testid="bsi-tmt-pensiun-input"
                      />
                      {bsiRec?.ready && (
                        <small className="block text-[11px] font-semibold text-[#078D67] lp-num" data-testid="bsi-effective-tmt-date">
                          TMT Pensiun Efektif: {fmtDate(bsiRec.bupDateIso)}
                        </small>
                      )}
                    </div>
                  </div>

                  {bsiRec?.ready && bsiRec.isDecemberBirth && (
                    <div
                      className={cn(
                        "rounded-lg border px-3 py-2 text-[11px] leading-relaxed",
                        bsiRec.decemberBupYearWarning
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      )}
                      data-testid="bsi-december-bup-note"
                    >
                      <p>
                        <b>Catatan Kelahiran Desember:</b> Kolom <b>8b</b> mengikuti <i>Tahun Mencapai Usia BUP</i> (<b>{bsiRec.bupAttainmentYear}</b>), sehingga TMT Pensiun Efektif 1 bulan berikutnya otomatis jatuh pada <b>01/01/{bsiRec.bupAttainmentYear + 1}</b>.
                        {bsiRec.decemberBupYearWarning && (
                          <> Anda sedang mengisi tahun <b>{bsiRec.targetBupYear}</b> sehingga TMT bergeser ke <b>{fmtDate(bsiRec.bupDateIso)}</b> (+12 bln).</>
                        )}
                      </p>
                      {bsiRec.decemberBupYearWarning && (
                        <button
                          type="button"
                          onClick={() => {
                            setD({ ...d, tmt_pensiun_year: String(bsiRec.bupAttainmentYear) });
                            reset();
                          }}
                          className="mt-1.5 inline-flex items-center rounded bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700"
                          data-testid="bsi-fix-december-bup-btn"
                        >
                          Gunakan Tahun BUP {bsiRec.bupAttainmentYear} (TMT 01/01/{bsiRec.bupAttainmentYear + 1})
                        </button>
                      )}
                    </div>
                  )}

                  {/* 9. THT & 10. Pensiun / Manfaat Pensiun */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">
                        9. THT / Tabungan Hari Tua (Diakui 75%)
                      </Label>
                      <CurrencyInput
                        value={d.tht}
                        onChange={(v) => setD({ ...d, tht: v })}
                        placeholder="0"
                        data-testid="bsi-tht-input"
                      />
                      <small className="block text-[11px] text-slate-500 lp-num">
                        75% THT diakui: {rp(bsiRec?.thtRecognized || 0)}
                      </small>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-[#17223B]">
                          10. Manfaat Pensiun (DSR {bsiRec?.dsrPensionRate ?? 90}%)
                        </Label>
                        {Number(d.gaji_pokok) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setD({ ...d, pension_salary: Math.round(Number(d.gaji_pokok) * 0.75) });
                              reset();
                            }}
                            className="text-[10px] font-bold text-[#351080] hover:underline"
                          >
                            Isi 75% GP
                          </button>
                        )}
                      </div>
                      <CurrencyInput
                        required
                        value={d.pension_salary}
                        onChange={(v) => { setD({ ...d, pension_salary: v }); setBsiError(""); reset(); }}
                        placeholder="Wajib diisi sesuai estimasi SK Pensiun"
                        data-testid="bsi-pension-salary-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#078D67] lp-num">
                        Akseptasi Pensiun ({bsiRec?.dsrPensionRate ?? 90}%): {rp(bsiRec?.akseptasiPensiun || 0)} / bln
                      </small>
                    </div>
                  </div>

                  {/* 11. Tenor Pembiayaan */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="bsi-tenor" className="text-xs font-bold text-[#17223B]">
                        11. Tenor Pembiayaan (Bulan • Maks {bsiRec?.maxTenorCap ?? (d.bsi_sub_product === "PP3" ? 240 : 180)} Bulan)
                      </Label>
                      {bsiRec?.maxTenor > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setD({ ...d, bsi_req_tenor: String(bsiRec.maxTenor) });
                            reset();
                          }}
                          className="text-[11px] font-bold text-[#078D67] hover:underline"
                        >
                          Gunakan Maks Tenor ({bsiRec.maxTenor} bln)
                        </button>
                      )}
                    </div>
                    <Input
                      id="bsi-tenor"
                      type="number"
                      min="12"
                      max={bsiRec?.maxTenorCap ?? (d.bsi_sub_product === "PP3" ? 240 : 180)}
                      step="1"
                      className="h-10 border-slate-200 lp-num text-xs font-bold"
                      value={d.bsi_req_tenor}
                      onChange={(e) => { setD({ ...d, bsi_req_tenor: e.target.value.replace(/\D/g, "") }); reset(); }}
                      data-testid="bsi-tenor-input"
                    />
                    {bsiRec?.ready && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 lp-num">
                        <span>
                          Terbagi otomatis: <b className="text-[#078D67]">{bsiRec.activeMonths} bln Masa Aktif</b> +{" "}
                          <b className="text-[#351080]">{bsiRec.pensionMonths} bln Masa Pensiun</b>
                        </span>
                        <span>
                          Polis Simas ({bsiRec.insBufferMonths > 0 ? `+${bsiRec.insBufferMonths} bln` : "Sesuai Tenor"}):{" "}
                          {bsiRec.insTotalMonths} bln
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 12. Price Saat Aktif & 13. Price Saat Pensiun (MANUAL INPUT SESUAI KEADAAN REAL) */}
                  <div className="rounded-xl border border-[#351080]/20 bg-[#351080]/[0.03] p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Percent className="h-3.5 w-3.5 text-[#351080]" />
                        <span className="text-xs font-bold text-[#17223B]">
                          12 &amp; 13. Price Saat Aktif &amp; Price Saat Pensiun (Input Manual Real)
                        </span>
                      </div>
                      <span className="rounded bg-[#351080]/10 px-2 py-0.5 text-[10px] font-bold text-[#351080]">
                        Fleksibel Sesuai Lapangan
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-price-aktif" className="text-xs font-bold text-[#17223B]">
                          12. Price Saat Aktif (% p.a.)
                        </Label>
                        <Input
                          id="bsi-price-aktif"
                          type="number"
                          step="0.01"
                          min="1"
                          max="30"
                          placeholder="Contoh: 9.25"
                          className="h-10 border-slate-200 bg-white lp-num text-xs font-bold text-[#078D67]"
                          value={d.bsi_price_aktif}
                          onChange={(e) => { setD({ ...d, bsi_price_aktif: e.target.value }); reset(); }}
                          data-testid="bsi-price-aktif-input"
                        />
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {["9.25", "9.50", "10.00", "10.50"].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => { setD({ ...d, bsi_price_aktif: val }); reset(); }}
                              className={cn(
                                "rounded border px-2 py-0.5 text-[10px] font-bold lp-num transition-colors",
                                d.bsi_price_aktif === val
                                  ? "border-[#078D67] bg-[#078D67] text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-[#078D67]"
                              )}
                            >
                              {val.replace(".", ",")}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-price-pensiun" className="text-xs font-bold text-[#17223B]">
                          13. Price Saat Pensiun (% p.a.)
                        </Label>
                        <Input
                          id="bsi-price-pensiun"
                          type="number"
                          step="0.01"
                          min="1"
                          max="30"
                          placeholder="Contoh: 10.50"
                          className="h-10 border-slate-200 bg-white lp-num text-xs font-bold text-[#351080]"
                          value={d.bsi_price_pensiun}
                          onChange={(e) => { setD({ ...d, bsi_price_pensiun: e.target.value }); reset(); }}
                          data-testid="bsi-price-pensiun-input"
                        />
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {["10.50", "11.00", "11.50", "12.00"].map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => { setD({ ...d, bsi_price_pensiun: val }); reset(); }}
                              className={cn(
                                "rounded border px-2 py-0.5 text-[10px] font-bold lp-num transition-colors",
                                d.bsi_price_pensiun === val
                                  ? "border-[#351080] bg-[#351080] text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-[#351080]"
                              )}
                            >
                              {val.replace(".", ",")}%
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* BAGIAN D: PROYEKSI CAIR, ASURANSI SIMAS JIWA, PELUNASAN & PLAFOND */}
                <div className="border-t border-slate-100 pt-4 space-y-3.5">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                    D. Tanggal Transaksi, Asuransi Simas, Blokir/Pelunasan &amp; Plafond
                  </span>

                  {/* 14. Proyeksi Cair & Start Angsuran */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-cair" className="text-xs font-bold text-[#17223B]">
                        14a. Proyeksi Cair
                      </Label>
                      <Input
                        id="bsi-cair"
                        type="date"
                        className="h-10 border-slate-200 lp-num text-xs font-semibold"
                        value={d.bsi_proyeksi_cair}
                        onChange={(e) => {
                          const cairIso = e.target.value;
                          setD({
                            ...d,
                            bsi_proyeksi_cair: cairIso,
                            bsi_start_angsuran: nextMonth25IsoLocal(cairIso)
                          });
                          reset();
                        }}
                        data-testid="bsi-proyeksi-cair-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-start-angs" className="text-xs font-bold text-[#17223B]">
                        14b. Start Angsuran
                      </Label>
                      <Input
                        id="bsi-start-angs"
                        type="date"
                        className="h-10 border-slate-200 lp-num text-xs font-semibold"
                        value={d.bsi_start_angsuran}
                        onChange={(e) => { setD({ ...d, bsi_start_angsuran: e.target.value }); reset(); }}
                        data-testid="bsi-start-angsuran-input"
                      />
                    </div>
                  </div>

                  {bsiRec?.ready && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-700 lp-num">
                      <span>
                        Selesai Angsuran: <b>{fmtDate(bsiRec.selesaiAngsuranIso)}</b>
                      </span>
                      <span>
                        Usia Jatuh Tempo: <b className="text-[#351080]">{bsiRec.endLoanAgeObj.years} Thn {bsiRec.endLoanAgeObj.months} Bln</b>
                      </span>
                    </div>
                  )}

                  {/* 15. Skema Atribusi, Masa Polis & Biaya Asuransi Simas Jiwa */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-skema" className="text-xs font-bold text-[#17223B]">
                          15a. Skema Asuransi
                        </Label>
                        <select
                          id="bsi-skema"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                          value={d.bsi_skema}
                          onChange={(e) => { setD({ ...d, bsi_skema: e.target.value }); reset(); }}
                          data-testid="bsi-skema-select"
                        >
                          <option value="Atribusi">2. Atribusi Asuransi (Dicicil di Margin)</option>
                          <option value="Non-Atribusi">1. No Atribusi (Potong Pencairan)</option>
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="bsi-ins-buffer" className="text-xs font-bold text-[#17223B]">
                          15b. Masa Polis Asuransi Simas
                        </Label>
                        <select
                          id="bsi-ins-buffer"
                          className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                          value={d.bsi_insurance_buffer_months ?? "0"}
                          onChange={(e) => { setD({ ...d, bsi_insurance_buffer_months: e.target.value }); reset(); }}
                          data-testid="bsi-ins-buffer-select"
                        >
                          <option value="0">Sesuai Tenor (+0 Bln — Standar Excel)</option>
                          <option value="6">Tenor + 6 Bulan (+6 Bln Buffer)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-[#17223B]">
                          15c. Biaya Asuransi Simas (Otomatis)
                        </Label>
                        <div className="flex h-10 items-center justify-between rounded-md border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-bold text-[#078D67] lp-num">
                          <span>{bsiRec?.ready ? rp(bsiRec.premiSimas) : "Rp0"}</span>
                          {bsiRec?.ready && (
                            <span className="rounded bg-[#078D67]/15 px-1.5 py-0.5 text-[10px]">
                              {bsiRec.tarifPerMil.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ‰ • {bsiRec.insYears}Th {bsiRec.insRemMonths}Bl
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-slate-600">
                          15d. Override Premi Manual (Opsional)
                        </Label>
                        <CurrencyInput
                          placeholder="Kosongkan untuk otomatis Simas"
                          value={d.bsi_manual_insurance}
                          onChange={(v) => { setD({ ...d, bsi_manual_insurance: v || "" }); reset(); }}
                          data-testid="bsi-manual-insurance-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 16. Buka Blokir Yang Lama (+) & Pelunasan Yang Lama / Take Over (-) */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#078D67]">
                        16a. Buka Blokir Yang Lama (+ Rp)
                      </Label>
                      <CurrencyInput
                        placeholder="0"
                        value={d.buka_blokir_lama}
                        onChange={(v) => { setD({ ...d, buka_blokir_lama: v }); reset(); }}
                        data-testid="bsi-buka-blokir-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-red-700">
                        16b. Pelunasan Yang Lama / TO (- Rp)
                      </Label>
                      <CurrencyInput
                        placeholder="0"
                        value={d.pelunasan_lama}
                        onChange={(v) => { setD({ ...d, pelunasan_lama: v, take_over: v }); reset(); }}
                        data-testid="bsi-pelunasan-lama-input"
                      />
                    </div>
                  </div>

                  {/* Opsional: Angsuran Eksisting di BSI / Selain BSI */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowExistingOblig(!showExistingOblig)}
                      className="text-[11px] font-semibold text-[#351080] hover:underline"
                    >
                      {showExistingOblig
                        ? "− Sembunyikan Angsuran Eksisting Berjalan"
                        : "+ Ada Angsuran Eksisting Berjalan yang Tidak Dilunasi? (Opsional)"}
                    </button>
                    {showExistingOblig && (
                      <div className="mt-2 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-slate-700">Angsuran Eksisting di BSI</Label>
                          <CurrencyInput
                            placeholder="0"
                            value={d.angsuran_bsi}
                            onChange={(v) => { setD({ ...d, angsuran_bsi: v }); reset(); }}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-semibold text-slate-700">Angsuran Eksisting Selain BSI</Label>
                          <CurrencyInput
                            placeholder="0"
                            value={d.angsuran_selain_bsi}
                            onChange={(v) => { setD({ ...d, angsuran_selain_bsi: v }); reset(); }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 17. Plafond Pra Pensiun Diajukan & Akad Pembiayaan */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-[#17223B]">
                          17a. Plafond Pra Pensiun (Rp)
                        </Label>
                        {bsiRec?.maxPlafond > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setD({ ...d, bsi_req_loan: bsiRec.maxPlafond });
                              reset();
                            }}
                            className="text-[10px] font-bold text-[#078D67] hover:underline"
                          >
                            Isi Maks ({rp(bsiRec.maxPlafond)})
                          </button>
                        )}
                      </div>
                      <CurrencyInput
                        placeholder="Kosongkan untuk otomatis Plafond Maksimal"
                        value={d.bsi_req_loan}
                        onChange={(v) => { setD({ ...d, bsi_req_loan: v }); setBsiError(""); reset(); }}
                        data-testid="bsi-requested-loan-input"
                      />
                      <small className="block text-[11px] font-semibold text-[#078D67] lp-num" data-testid="bsi-loan-recommendation">
                        {bsiRec?.maxPlafond > 0
                          ? `Kapasitas Maksimal: ${rp(bsiRec.maxPlafond)}${d.bsi_req_loan ? " (Mode Manual)" : " (Otomatis)"}`
                          : "Lengkapi tanggal lahir, penghasilan & manfaat pensiun"}
                      </small>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="bsi-akad" className="text-xs font-bold text-[#17223B]">
                        17b. Akad Pembiayaan
                      </Label>
                      <select
                        id="bsi-akad"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                        value={d.bsi_akad}
                        onChange={(e) => { setD({ ...d, bsi_akad: e.target.value }); reset(); }}
                        data-testid="bsi-akad-select"
                      >
                        <option value="MMQ">MMQ (Musyarakah Mutanaqishah)</option>
                        <option value="Murabahah">Murabahah</option>
                      </select>
                      {d.bsi_akad === "MMQ" && bsiRec?.taksasiMmq > 0 && (
                        <small className="block text-[11px] text-slate-500 lp-num">
                          Taksasi MMQ: <b>{rp(bsiRec.taksasiMmq)}</b>
                        </small>
                      )}
                    </div>
                  </div>
                </div>

                {bsiError && (
                  <div className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700" data-testid="bsi-error-box">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                    <span>{bsiError}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Button
                    type="submit"
                    disabled={busy === "final"}
                    className="h-11 flex-1 bg-[#078D67] font-bold text-white hover:bg-[#067455] shadow-xs"
                    data-testid="bsi-submit-button"
                  >
                    {busy === "final" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Hitung Simulasi BSI Prapensiun
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetBsiForm}
                    className="h-11 border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold"
                    data-testid="bsi-reset-button"
                  >
                    Atur Ulang
                  </Button>
                </div>
              </form>
              )}
            </Step>
          </div>

          <div className="space-y-6">
            {/* Panel Ringkasan & Rekomendasi Live BSI (Prapensiun NOS v1.4.6 / Pensiun Berkah Sheet Biru) */}
            <section
              className="rounded-2xl bg-gradient-to-br from-[#065f46] via-[#078D67] to-[#1e1b4b] p-5 sm:p-6 text-white shadow-sm"
              data-testid="bsi-recommendation-panel"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bsi_prapen" size="sm" className="ring-2 ring-white/25" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                      {isBsiPensiun
                        ? "MONITORING AKSEPTASI PENSIUN & SIMAS PENSIUN (LIVE)"
                        : "MONITORING AKSEPTASI & SIMAS JIWA (LIVE)"}
                    </p>
                    <h2 className="font-display text-base sm:text-lg font-bold text-white">
                      {isBsiPensiun
                        ? "3. Pensiun Berkah (Pensiun Murni / Janda)"
                        : d.bsi_sub_product === "PP3"
                        ? "2. Prapen 3 Tahun (Tri Berkah)"
                        : "1. Prapen 10 Tahun (Dekade Berkah)"}
                    </h2>
                  </div>
                </div>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-emerald-50 lp-num">
                  {isBsiPensiun
                    ? `Price Dasar: ${String(d.bsi_price_pensiun).replace(".", ",")}%${bsiPenRec?.liveSelected ? ` → Akhir ${bsiPenRec.liveSelected.annualPricePct.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : ""}`
                    : `Price: ${String(d.bsi_price_aktif).replace(".", ",")}% Aktif • ${String(d.bsi_price_pensiun).replace(".", ",")}% Pensiun`}
                </span>
              </div>

              {isBsiPensiun ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Kapasitas Angsuran ({d.bsi_ratio_basis} {d.bsi_ratio_pct}%)
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold lp-num">
                      {bsiPenRec?.capacityExact > 0 ? rp(Math.floor(bsiPenRec.capacityExact)) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      Manfaat pensiun: {rp(Number(d.pension_salary || 0))} ({d.bsi_spouse_status === "with_spouse" ? "98%" : "100%"})
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Estimasi Angsuran &amp; Terima Bersih
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold lp-num">
                      {bsiPenRec?.liveSelected ? `${rp(Math.round(bsiPenRec.liveSelected.installmentExact))} / bln` : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      {bsiPenRec?.liveSelected
                        ? `Terima Bersih: ${rp(Math.round(bsiPenRec.netDisbursementExact))} • Tenor ${bsiPenRec.evalTenor} bln`
                        : "Lengkapi data untuk estimasi live"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Premi Simas Pensiun ({d.bsi_skema === "Non-Atribusi" ? "Reguler" : "Atribusi"})
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold text-amber-200 lp-num">
                      {bsiPenRec?.liveSelected ? rp(Math.round(bsiPenRec.liveSelected.premiumExact)) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      {bsiPenRec?.liveSelected
                        ? `Tarif ${(bsiPenRec.tariffPermil || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ‰ • UP ${rp(Math.round(bsiPenRec.liveSelected.sumAssured))}`
                        : "Pilih tanggal lahir & plafond"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/20 bg-white/15 p-3.5">
                    <span className="block text-xs text-emerald-50">
                      Kapasitas Plafond Maksimal ({d.bsi_skema === "Non-Atribusi" ? "Reguler" : "Atribusi"})
                    </span>
                    <strong className="mt-1 block font-display text-lg font-extrabold text-[#b9fff5] lp-num">
                      {bsiPenRec?.maxPlafondSelected > 0 ? rp(bsiPenRec.maxPlafondSelected) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/80 lp-num">
                      {bsiPenRec?.liveSelected
                        ? `${bsiPenRec.liveSelected.mcuStatus === "NON_MCU" ? "Non-MCU" : bsiPenRec.liveSelected.mcuStatus} • Reguler: ${rp(bsiPenRec.maxPlafondReguler)}`
                        : "Menunggu data lengkap"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Akseptasi Masa Aktif ({bsiRec?.dbrLabel} {bsiRec?.dbrRate}%)
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold lp-num">
                      {bsiRec?.akseptasiAktif > 0 ? rp(bsiRec.akseptasiAktif) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      Penghasilan diakui: {rp(bsiRec?.recognizedSalary || 0)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Akseptasi Masa Pensiun (DSR {bsiRec?.dsrPensionRate ?? 90}%)
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold lp-num">
                      {bsiRec?.akseptasiPensiun > 0 ? rp(bsiRec.akseptasiPensiun) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      Tenor Aktif/Pensiun: {bsiRec?.ready ? `${bsiRec.activeMonths} / ${bsiRec.pensionMonths} bln` : "—"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5">
                    <span className="block text-xs text-emerald-100/85">
                      Premi Simas Jiwa ({d.bsi_skema === "Non-Atribusi" ? "No Atribusi" : "Atribusi"})
                    </span>
                    <strong className="mt-1 block font-display text-lg font-bold text-amber-200 lp-num">
                      {bsiRec?.ready && bsiRec.premiSimas > 0 ? rp(bsiRec.premiSimas) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/75 lp-num">
                      {bsiRec?.ready
                        ? `Tarif ${bsiRec.tarifPerMil.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ‰ • Santunan ${rp(bsiRec.santunanSimas)}`
                        : "Pilih tanggal lahir & plafond"}
                    </span>
                  </div>

                  <div className="rounded-xl border border-white/20 bg-white/15 p-3.5">
                    <span className="block text-xs text-emerald-50">
                      Kapasitas Plafond Maksimal
                    </span>
                    <strong className="mt-1 block font-display text-lg font-extrabold text-[#b9fff5] lp-num">
                      {bsiRec?.maxPlafond > 0 ? rp(bsiRec.maxPlafond) : "—"}
                    </strong>
                    <span className="mt-0.5 block text-[11px] text-emerald-100/80 lp-num">
                      {bsiRec?.ready ? bsiRec.mcuStatus : "Menunggu data lengkap"}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Hasil Simulasi Final BSI */}
            <div className="lp-card p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <PartnerLogo bankKey="bsi_prapen" size="sm" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#078D67]">
                      HASIL SIMULASI PEMBIAYAAN BSI
                    </p>
                    <h2 className="font-display text-lg font-bold text-[#17223B]">
                      Rincian Angsuran, Pencairan &amp; Jadwal Amortisasi
                    </h2>
                  </div>
                </div>
                {sim && (
                  <span className="rounded-md bg-[#078D67]/10 px-3 py-1 text-xs font-bold text-[#078D67]" data-testid="sim-number">
                    {sim.sim_no}
                  </span>
                )}
              </div>

              {!res ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-sm text-slate-500">
                  Lengkapi formulir di sebelah kiri, lalu tekan tombol{" "}
                  <b>{isBsiPensiun ? "Hitung Simulasi BSI Pensiun Berkah" : "Hitung Simulasi BSI Prapensiun"}</b>.
                </div>
              ) : (
                <div className="space-y-6 lp-fade">
                  {!res.overall_ok && res.issues?.length > 0 && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm text-red-700" data-testid="final-issues">
                      <p className="font-bold">Catatan Validasi Ketentuan BSI &amp; Simas Jiwa:</p>
                      <ul className="mt-1.5 list-disc pl-5 space-y-0.5">
                        {res.issues.map((i) => (
                          <li key={i}>{i}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <ResultView r={res} />

                  <div className="space-y-4 border-t border-slate-100 pt-4">
                    {!sim && (
                      <Button
                        onClick={save}
                        disabled={busy === "save"}
                        className="h-11 w-full bg-[#078D67] font-bold text-white hover:bg-[#067455]"
                        data-testid="calc-save-button"
                      >
                        {busy === "save" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Save className="mr-2 h-4 w-4" />
                            Simpan Simulasi &amp; Unduh PDF Resmi BSI
                          </>
                        )}
                      </Button>
                    )}

                    {sim && (
                      <>
                        <DownloadActions sim={sim} />
                        <div className="rounded-xl border border-slate-200 p-4" data-testid="sim-approval-panel">
                          <p className="font-display text-sm font-bold text-[#17223B]">Persetujuan Simulasi</p>
                          {simStatus === "dibatalkan" ? (
                            <p className="mt-2 text-sm text-slate-500" data-testid="sim-cancelled">Pengajuan dibatalkan.</p>
                          ) : (
                            <>
                              {!leadId && (
                                <div className="mt-3 max-w-xs space-y-1.5">
                                  <Label htmlFor="bsi-phone" className="text-xs">No. telepon calon debitur (untuk data leads)</Label>
                                  <Input id="bsi-phone" inputMode="tel" className="h-9" value={phone} onChange={(e) => setPhone(e.target.value)} data-testid="approve-phone-input" />
                                </div>
                              )}
                              <div className="mt-3 flex flex-wrap gap-2">
                                <Button onClick={approve} disabled={busy === "approve"} className="bg-[#078D67] hover:bg-[#067455] font-bold" data-testid="approve-sim-button">
                                  Setujui Simulasi &amp; Lanjut Pengajuan
                                </Button>
                                <Button variant="outline" onClick={cancel} className="text-red-600 font-semibold" data-testid="cancel-sim-button">
                                  Batalkan Pengajuan
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                        <AiSummary sim={sim} />
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {viewStage === "workspace" && bank && isAms2 && ams2Rec && (
        <div className="grid gap-6 xl:grid-cols-[480px_1fr] lp-fade" data-testid="ams2-calculator-layout">
          <div className="space-y-6">
            <Step n="1" title="Simulasi AMS V2 — Data Debitur, Plafon &amp; Tenor" testid="ams2-step-1">
              <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
                <PartnerLogo bankKey="ams2" size="md" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#17223B]">
                    KOPERASI ASIA MADANI SEJAHTERA
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Simulasi AMS V2 • Pra Platinum / Platinum / Post Platinum
                  </p>
                </div>
              </div>

              {/* Catatan Pengingat Pengisian Gaji & Tanggal Lahir */}
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900">
                <p className="font-bold">Catatan Pengisian:</p>
                <p className="mt-0.5 leading-relaxed">
                  Jangan lupa mengisi <b>Gaji Bulanan</b> dan <b>Tanggal Lahir</b> terlebih dahulu ya agar rekomendasi batas plafon maksimal dan jangka waktu (tenor) tampil secara otomatis.
                </p>
              </div>

              {ams2Error && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700" data-testid="ams2-error-box">
                  {ams2Error}
                </div>
              )}

              <form onSubmit={calcAms2Submit} className="space-y-5" noValidate>
                {/* Bagian 1: Data Debitur */}
                <div className="space-y-3.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#8C3D9C]">
                    1. Data Debitur
                  </p>

                  <div className="space-y-1.5">
                    <Label htmlFor="ams2-name" className="text-xs font-bold text-[#17223B]">
                      Nama lengkap debitur
                    </Label>
                    <Input
                      id="ams2-name"
                      required
                      placeholder="Masukkan nama lengkap debitur"
                      className="h-10 border-slate-200 text-xs font-medium"
                      value={d.name}
                      onChange={(e) => {
                        setD({ ...d, name: e.target.value });
                        setAms2Error("");
                      }}
                      data-testid="calc-name-input"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ams2-birth" className="text-xs font-bold text-[#17223B]">
                        Tanggal lahir
                      </Label>
                      <Input
                        id="ams2-birth"
                        type="date"
                        required
                        className="h-10 border-slate-200 text-xs font-medium lp-num"
                        value={d.ams2_birth_iso}
                        onChange={(e) => {
                          setD({ ...d, ams2_birth_iso: e.target.value });
                          setAms2Error("");
                        }}
                        data-testid="calc-birth-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="ams2-process" className="text-xs font-bold text-[#17223B]">
                        Tanggal simulasi
                      </Label>
                      <Input
                        id="ams2-process"
                        type="date"
                        required
                        className="h-10 border-slate-200 text-xs font-medium lp-num"
                        value={d.ams2_process_iso}
                        onChange={(e) => {
                          setD({ ...d, ams2_process_iso: e.target.value });
                          setAms2Error("");
                        }}
                        data-testid="ams2-process-date-input"
                      />
                    </div>
                  </div>

                  {/* Notifikasi Usia & Rekomendasi Kategori */}
                  {ams2Rec.age !== null && (
                    <div
                      className={cn(
                        "rounded-xl border px-3.5 py-2.5 text-xs",
                        ams2Rec.inCategory
                          ? "border-[#DCC7E0] bg-[#F5EBF7]/80 text-[#351080]"
                          : "border-red-200 bg-red-50 text-red-700"
                      )}
                      data-testid="ams2-age-notification"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                        <span>Usia saat simulasi: {ams2Rec.age} tahun</span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-[#8C3D9C] shadow-2xs">
                          Kategori: {ams2Rec.cat}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-90">
                        {ams2Rec.inCategory
                          ? `Rekomendasi: Masuk kategori ${ams2Rec.cat} (Bunga Koperasi ${ams2Rec.coopRatePct}% p.a. • Cadangan Risiko ${ams2Rec.riskRatePct}%). Tenor maks s.d. usia 84 thn 10 bln: ${ams2Rec.recMaxTenor} bulan.`
                          : "Usia debitur melebihi batas maksimal kategori usia produk (84 tahun)."}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">Gaji bulanan (Rp)</Label>
                      <CurrencyInput
                        required
                        placeholder="Contoh: 2.734.000"
                        value={d.salary}
                        onChange={(v) => {
                          setD({ ...d, salary: v });
                          setAms2Error("");
                        }}
                        data-testid="calc-salary-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="ams2-takeover-type" className="text-xs font-bold text-[#17223B]">
                        Jenis pengajuan
                      </Label>
                      <select
                        id="ams2-takeover-type"
                        className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-[#17223B]"
                        value={d.ams2_takeover_type}
                        onChange={(e) => {
                          const tv = e.target.value;
                          setD({
                            ...d,
                            ams2_takeover_type: tv,
                            take_over: tv === "no" ? 0 : d.take_over
                          });
                        }}
                        data-testid="ams2-takeover-select"
                      >
                        <option value="no">Non Take Over</option>
                        <option value="yes">Take Over</option>
                      </select>
                    </div>
                  </div>

                  {d.ams2_takeover_type === "yes" && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-bold text-[#17223B]">Nilai Take Over (Rp)</Label>
                      <CurrencyInput
                        placeholder="Contoh: 20.000.000"
                        value={d.take_over}
                        onChange={(v) => setD({ ...d, take_over: v })}
                        data-testid="calc-takeover-input"
                      />
                    </div>
                  )}
                </div>

                {/* Bagian 2: Plafon dan Tenor (Dengan Rekomendasi Maksimal Langsung) */}
                <div className="space-y-3.5 border-t border-slate-100 pt-4">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#8C3D9C]">
                    2. Plafon dan Tenor
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs font-bold text-[#17223B]">Plafon kredit (Rp)</Label>
                      {ams2Rec.recMaxPlafon > 0 && (
                        <button
                          type="button"
                          onClick={() => setD({ ...d, ams2_req_loan: ams2Rec.recMaxPlafon })}
                          className="text-[11px] font-bold text-[#8C3D9C] hover:underline"
                          data-testid="ams2-use-max-plafond-btn"
                        >
                          Gunakan Rekomendasi Maks
                        </button>
                      )}
                    </div>
                    <CurrencyInput
                      placeholder={
                        ams2Rec.recMaxPlafon > 0
                          ? `Maks: ${ams2Rec.recMaxPlafon.toLocaleString("id-ID")}`
                          : "Contoh: 143.700.000"
                      }
                      value={d.ams2_req_loan}
                      onChange={(v) => {
                        setD({ ...d, ams2_req_loan: v });
                        setAms2Error("");
                      }}
                      data-testid="calc-plafond-input"
                    />
                    <div
                      className={cn(
                        "rounded-lg px-3 py-2 text-[11px] font-semibold",
                        ams2Rec.recMaxPlafon > 0
                          ? ams2Rec.principal > ams2Rec.recMaxPlafon
                            ? "border border-red-200 bg-red-50 text-red-700"
                            : "border border-emerald-200/80 bg-emerald-50/80 text-emerald-800"
                          : "border border-slate-200 bg-slate-50 text-slate-500"
                      )}
                      data-testid="ams2-rec-plafond-hint"
                    >
                      {ams2Rec.recMaxPlafon > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span>
                            Rekomendasi plafon maksimal:{" "}
                            <strong className="lp-num">{rp(ams2Rec.recMaxPlafon)}</strong>{" "}
                            {ams2Rec.n > 0
                              ? `(untuk tenor ${ams2Rec.effectiveTenor} bulan)`
                              : `(berdasarkan tenor maksimal ${ams2Rec.effectiveTenor} bulan)`}
                          </span>
                          {ams2Rec.principal > ams2Rec.recMaxPlafon && (
                            <span className="font-bold text-red-600">Melebihi batas!</span>
                          )}
                        </div>
                      ) : (
                        <span>
                          Rekomendasi plafon maksimal: — (Isi gaji bulanan dan tanggal lahir terlebih dahulu)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="ams2-tenor" className="text-xs font-bold text-[#17223B]">
                        Tenor (bulan)
                      </Label>
                      {ams2Rec.recMaxTenor > 0 && (
                        <button
                          type="button"
                          onClick={() => setD({ ...d, ams2_req_tenor: String(ams2Rec.recMaxTenor) })}
                          className="text-[11px] font-bold text-[#8C3D9C] hover:underline"
                          data-testid="ams2-use-max-tenor-btn"
                        >
                          Gunakan Tenor Maks ({ams2Rec.recMaxTenor} bln)
                        </button>
                      )}
                    </div>
                    <Input
                      id="ams2-tenor"
                      type="number"
                      min="1"
                      max="120"
                      placeholder={ams2Rec.recMaxTenor > 0 ? `Maks: ${ams2Rec.recMaxTenor}` : "1 - 120"}
                      className="h-10 border-slate-200 text-xs font-semibold lp-num"
                      value={d.ams2_req_tenor}
                      onChange={(e) => {
                        setD({ ...d, ams2_req_tenor: e.target.value.replace(/\D/g, "") });
                        setAms2Error("");
                      }}
                      data-testid="calc-tenor-input"
                    />
                    <div
                      className={cn(
                        "rounded-lg px-3 py-2 text-[11px] font-semibold",
                        ams2Rec.recMaxTenor > 0
                          ? ams2Rec.n > ams2Rec.recMaxTenor
                            ? "border border-red-200 bg-red-50 text-red-700"
                            : "border border-emerald-200/80 bg-emerald-50/80 text-emerald-800"
                          : "border border-slate-200 bg-slate-50 text-slate-500"
                      )}
                      data-testid="ams2-rec-tenor-hint"
                    >
                      {ams2Rec.recMaxTenor > 0 ? (
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span>
                            Rekomendasi tenor maksimal:{" "}
                            <strong className="lp-num">{ams2Rec.recMaxTenor} bulan</strong>
                          </span>
                          {ams2Rec.n > ams2Rec.recMaxTenor && (
                            <span className="font-bold text-red-600">Melebihi batas usia!</span>
                          )}
                        </div>
                      ) : (
                        <span>Rekomendasi tenor maksimal: — (Isi tanggal lahir terlebih dahulu)</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bagian 3: Informasi Petugas (Opsional untuk PDF) */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    3. Informasi Petugas (Untuk Dokumen PDF)
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="ams2-pic" className="text-[11px] font-semibold text-slate-600">
                        PIC Koperasi
                      </Label>
                      <Input
                        id="ams2-pic"
                        className="h-9 text-xs"
                        value={d.ams2_pic}
                        onChange={(e) => setD({ ...d, ams2_pic: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="ams2-sm" className="text-[11px] font-semibold text-slate-600">
                        Nama Sales Manager
                      </Label>
                      <Input
                        id="ams2-sm"
                        placeholder="Contoh: IRFAN"
                        className="h-9 text-xs"
                        value={d.ams2_sm}
                        onChange={(e) => setD({ ...d, ams2_sm: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="ams2-mkt" className="text-[11px] font-semibold text-slate-600">
                        Nama Marketing
                      </Label>
                      <Input
                        id="ams2-mkt"
                        placeholder="Contoh: IRFAN"
                        className="h-9 text-xs"
                        value={d.ams2_marketing}
                        onChange={(e) => setD({ ...d, ams2_marketing: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <Button
                    type="submit"
                    disabled={busy === "final"}
                    className="h-11 flex-1 bg-[#351080] hover:bg-[#2a0c66] font-bold text-white shadow-sm rounded-xl"
                    data-testid="calc-final-button"
                  >
                    {busy === "final" ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      "Hitung Simulasi AMS V2"
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetAms2Form}
                    className="h-11 border-slate-200 px-4 text-xs font-bold text-slate-600"
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                    Reset
                  </Button>
                </div>
              </form>
            </Step>
          </div>

          {/* Kolom Kanan: Ringkasan Live Rekomendasi & Estimasi AMS2 */}
          <div className="space-y-5">
            <div className="lp-card overflow-hidden p-0">
              <div className="bg-gradient-to-r from-[#12264D] via-[#243B6B] to-[#6E3080] p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-purple-200">
                      KOPERASI ASIA MADANI SEJAHTERA
                    </p>
                    <h3 className="font-display text-lg font-extrabold">
                      Ringkasan Rekomendasi &amp; Estimasi Cepat
                    </h3>
                  </div>
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white">
                    {ams2Rec.cat}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white/10 p-3.5 backdrop-blur-xs border border-white/15">
                    <p className="text-[11px] font-semibold text-purple-200">
                      REKOMENDASI PLAFON MAKSIMAL
                    </p>
                    <p className="mt-1 font-display text-2xl font-extrabold text-white lp-num">
                      {ams2Rec.recMaxPlafon > 0 ? rp(ams2Rec.recMaxPlafon) : "—"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-200">
                      {ams2Rec.effectiveTenor > 0
                        ? `Berdasarkan tenor ${ams2Rec.effectiveTenor} bulan & batas 95% gaji`
                        : "Isi gaji & tanggal lahir terlebih dahulu"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3.5 backdrop-blur-xs border border-white/15">
                    <p className="text-[11px] font-semibold text-purple-200">
                      REKOMENDASI TENOR MAKSIMAL
                    </p>
                    <p className="mt-1 font-display text-2xl font-extrabold text-amber-300 lp-num">
                      {ams2Rec.recMaxTenor > 0 ? `${ams2Rec.recMaxTenor} bulan` : "—"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-200">
                      Maksimal usia lunas 84 tahun 10 bulan (maks 120 bln)
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">
                      ESTIMASI PENCAIRAN BERSIH
                    </p>
                    <p className="mt-1 font-display text-xl font-extrabold text-[#12264D] lp-num">
                      {ams2Rec.evalLoan > 0 ? rp(ams2Rec.net) : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">
                      ANGSURAN KOPERASI / BULAN
                    </p>
                    <p className="mt-1 font-display text-xl font-extrabold text-[#8C3D9C] lp-num">
                      {ams2Rec.evalLoan > 0 ? rp(ams2Rec.installment) : "—"}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <div className="bg-[#F5EBF7] px-4 py-2 font-extrabold text-[#8C3D9C] uppercase tracking-wider">
                    Pratinjau Rincian Biaya &amp; Potongan
                  </div>
                  <div className="divide-y divide-slate-100">
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Plafon Kredit / Tenor Dievaluasi</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? `${rp(ams2Rec.evalLoan)} / ${ams2Rec.evalTenor} bln` : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Biaya Provisi dan Akuisisi</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.proaq) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Cadangan Risiko</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.risk) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Administrasi</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.admin) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between bg-[#F5EBF7]/60 px-4 py-2.5 font-extrabold text-[#8C3D9C]">
                      <span>TOTAL BIAYA KREDIT</span>
                      <span className="lp-num">{ams2Rec.evalLoan > 0 ? rp(ams2Rec.totalFees) : "—"}</span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Take Over</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.to) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Retensi (3 x angsuran koperasi)</span>
                      <span className="font-bold text-slate-900 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.retention) : "—"}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2.5">
                      <span className="text-slate-600">Sisa Gaji / Bulan</span>
                      <span className="font-bold text-emerald-700 lp-num">
                        {ams2Rec.evalLoan > 0 ? rp(ams2Rec.remaining) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewStage === "workspace" && bank && !isCapital && !isMestika && !isBniFleksi && !isBsi && !isAms2 && (
        <div className="grid gap-6 xl:grid-cols-[440px_1fr] lp-fade">
          <div className="space-y-6">
            <Step
              n="1"
              title={
                isAms2
                  ? "Data Debitur & Parameter AMS2"
                  : `Data Debitur & Parameter ${bank.name}`
              }
              testid="calc-step-1"
            >
              <div className="mb-4 flex items-center gap-3 border-b border-slate-100 pb-3">
                <PartnerLogo bankKey={bankKey} size="md" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#17223B]">
                    {isAms2
                      ? "Koperasi Asia Madani Sejahtera (AMS2)"
                      : bank.full_name || bank.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isAms2
                      ? "Koperasi Simpan Pinjam • Kredit Pra/Platinum/Post Pensiun"
                      : "Kredit Pensiun Mitra Perbankan"}
                  </p>
                </div>
              </div>

              <form onSubmit={calcMax} className="space-y-4">
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="c-name" className="text-xs font-semibold text-slate-700">Nama Calon Debitur</Label>
                    <Input
                      id="c-name"
                      required
                      placeholder="Nama lengkap sesuai KTP"
                      className="h-10 text-xs font-medium text-slate-800"
                      value={d.name}
                      onChange={(e) => { setD({ ...d, name: e.target.value }); reset(); }}
                      data-testid="calc-name-input"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="c-birth" className="text-xs font-semibold text-slate-700">Tanggal Lahir</Label>
                      <Input
                        id="c-birth"
                        type="date"
                        required
                        className="h-10 text-xs font-medium text-slate-800 lp-num"
                        value={d.birth}
                        onChange={(e) => { setD({ ...d, birth: e.target.value }); reset(); }}
                        data-testid="calc-birth-input"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-slate-700">Gaji Bulanan</Label>
                      <CurrencyInput
                        required
                        value={d.salary}
                        onChange={(v) => { setD({ ...d, salary: v }); reset(); }}
                        data-testid="calc-salary-input"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-700">Nilai Take Over (TO)</Label>
                    <CurrencyInput
                      placeholder="0"
                      value={d.take_over}
                      onChange={(v) => { setD({ ...d, take_over: v }); reset(); }}
                      data-testid="calc-takeover-input"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={busy === "max"}
                  className="h-11 w-full bg-[#351080] hover:bg-[#2a0c66] font-bold text-white shadow-xs rounded-lg transition-colors"
                  data-testid="calc-max-button"
                >
                  {busy === "max" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Hitung Hasil Maksimal"}
                </Button>
              </form>
            </Step>

            {mx?.processable && (
              <Step
                n="2"
                title={
                  isAms2
                    ? "Tata Laksana, Plafond & Tenor Koperasi"
                    : `Plafond & Tenor Kredit ${bank.name}`
                }
                testid="calc-step-2"
              >
                <div className="space-y-5">
                  {isAms2 ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="c-tl">Tata Laksana (%)</Label>
                      <Input
                        id="c-tl"
                        inputMode="decimal"
                        placeholder="0 – 3,5"
                        className="h-11"
                        value={tl}
                        onChange={(e) => { setTl(e.target.value); setRes(null); setSim(null); }}
                        data-testid="calc-tl-input"
                      />
                      <p className={`text-xs ${tlError ? "text-red-600" : "text-slate-500"}`} data-testid="calc-tl-hint">
                        {tlError || "Standar maksimal Tata Laksana adalah 3,5% dari plafond pengajuan. Tidak boleh negatif."}
                      </p>
                    </div>
                  ) : null}

                  <RadioGroup value={mode} onValueChange={(v) => { setMode(v); setRes(null); setSim(null); }} className="gap-3">
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-[:checked]:border-[#5720B8]"><RadioGroupItem value="max" data-testid="calc-mode-max" />Gunakan plafond &amp; tenor maksimal</label>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-[:checked]:border-[#5720B8]"><RadioGroupItem value="custom" data-testid="calc-mode-custom" />Tentukan plafond &amp; tenor sendiri</label>
                  </RadioGroup>
                  {mode === "custom" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="col-span-2 space-y-1.5"><Label>Plafond</Label><CurrencyInput value={custom.plafond} onChange={(v) => { setCustom({ ...custom, plafond: v }); setRes(null); }} data-testid="calc-plafond-input" /></div>
                      <div className="space-y-1.5"><Label htmlFor="c-tenor">Tenor (bulan)</Label><Input id="c-tenor" inputMode="numeric" className="h-11" value={custom.tenor} onChange={(e) => { setCustom({ ...custom, tenor: e.target.value.replace(/\D/g, "") }); setRes(null); }} data-testid="calc-tenor-input" /></div>
                    </div>
                  )}
                  <Button onClick={calcFinal} disabled={busy === "final"} className="h-11 w-full bg-[#351080] hover:bg-[#2a0c66] font-bold text-white shadow-xs rounded-lg transition-colors" data-testid="calc-final-button">
                    {busy === "final" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Hitung Simulasi Final"}
                  </Button>
                </div>
              </Step>
            )}
          </div>

          <div className="space-y-6">
            {!mx && (
              <div className="lp-card flex min-h-[320px] flex-col items-center justify-center p-10 text-center">
                <Logo variant="vertical" size="sm" className="opacity-90" />
                <p className="mt-6 max-w-sm text-sm text-slate-500">Masukkan nama, tanggal lahir, gaji per bulan, dan nilai Take Over untuk memulai simulasi pada mitra <b>{bank.full_name}</b>.</p>
              </div>
            )}
            {mx && <MaxCard mx={mx} />}
            {res && (
              <div className="lp-card p-6 lp-fade">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <PartnerLogo bankKey={bankKey} size="md" />
                    <div>
                      <p className="lp-eyebrow">{res.bank_name || "Layanan Pensiunan SuperApps"}</p>
                      <h2 className="font-display text-xl font-bold text-[#17223B]">Hasil Simulasi Final</h2>
                    </div>
                  </div>
                  {sim && <span className="rounded-md bg-[#351080]/8 px-3 py-1 text-sm font-semibold text-[#351080]" data-testid="sim-number">{sim.sim_no}</span>}
                </div>
                {!res.overall_ok && (
                  <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" data-testid="final-issues">
                    <p className="font-semibold">Pengajuan belum sesuai ketentuan. Mohon koreksi nilai pengajuan:</p>
                    <ul className="mt-1 list-disc pl-5">{res.issues.map((i) => <li key={i}>{i}</li>)}</ul>
                  </div>
                )}
                <ResultView r={res} />
                <div className="mt-6 space-y-4">
                  {res.overall_ok && !sim && (
                    <Button
                      onClick={save}
                      disabled={busy === "save"}
                      className="h-11 w-full bg-[#351080] hover:bg-[#2a0c66] font-bold text-white shadow-xs rounded-lg transition-colors"
                      data-testid="calc-save-button"
                    >
                      {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Save className="mr-2 h-4 w-4" />Simpan Simulasi</>}
                    </Button>
                  )}
                  {sim && (
                    <>
                      <DownloadActions sim={sim} />
                      <div className="rounded-xl border border-[#351080]/15 p-4" data-testid="sim-approval-panel">
                        <p className="font-display text-sm font-bold text-[#351080]">Persetujuan Simulasi</p>
                        {simStatus === "dibatalkan" ? (
                          <p className="mt-2 text-sm text-slate-500" data-testid="sim-cancelled">Pengajuan dibatalkan.</p>
                        ) : (
                          <>
                            {!leadId && (
                              <div className="mt-3 max-w-xs space-y-1.5">
                                <Label htmlFor="c-phone">No. telepon calon debitur (untuk data leads)</Label>
                                <Input id="c-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} data-testid="approve-phone-input" />
                              </div>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button onClick={approve} disabled={busy === "approve"} className="bg-[#078D67] hover:bg-[#067556]" data-testid="approve-sim-button">Setujui Simulasi &amp; Lanjut Pengajuan</Button>
                              <Button variant="outline" onClick={approveAsDraft} disabled={busy === "approve"} className="border-amber-300 text-amber-800" data-testid="approve-sim-draft-button">Simpan Pengajuan sebagai Draft</Button>
                              <Button variant="outline" onClick={cancel} className="text-red-600" data-testid="cancel-sim-button">Batalkan Pengajuan</Button>
                            </div>
                          </>
                        )}
                      </div>
                      <AiSummary sim={sim} />
                    </>
                  )}
                  <Button variant="ghost" onClick={resetCurrentBankFromZero} data-testid="calc-reset-button">
                    <RotateCcw className="mr-2 h-4 w-4" />Simulasi baru
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {viewStage === "result" && res && (
        <div
          className="mx-auto w-full max-w-3xl min-w-0 space-y-5 lp-fade"
          data-testid="dedicated-result-page"
        >
          {/* Sticky / Top Navigation Bar untuk Edit Simulasi Cepat Tanpa Mengulang dari 0 */}
          <div className="lp-card flex flex-wrap items-center justify-between gap-2.5 p-3.5 sm:p-4">
            <Button
              type="button"
              onClick={backToEditSimulation}
              className="h-10 gap-2 bg-[#351080] px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#2a0c66] shadow-xs"
              data-testid="edit-simulation-back-button"
            >
              <ArrowLeft className="h-4 w-4" />
              Edit Simulasi Kembali
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {sim && (
                <span
                  className="rounded-md bg-[#078D67]/10 px-3 py-1 text-xs font-bold text-[#078D67]"
                  data-testid="sim-number"
                >
                  {sim.sim_no}
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={resetCurrentBankFromZero}
                className="h-9 gap-1.5 border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                data-testid="calc-reset-button"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Ulangi dari 0
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewStage("hub")}
                className="h-9 border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                data-testid="result-change-bank-btn"
              >
                Ganti Mitra Bank
              </Button>
            </div>
          </div>

          {/* Kartu Utama Hasil Simulasi */}
          <div className="lp-card p-4 sm:p-6 min-w-0 max-w-full">
            {!res.overall_ok && Array.isArray(res.issues) && res.issues.length > 0 && (
              <div
                className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm text-red-700"
                data-testid="final-issues"
              >
                <p className="font-bold">Catatan Validasi Ketentuan:</p>
                <ul className="mt-1.5 list-disc pl-5 space-y-0.5">
                  {res.issues.map((i) => (
                    <li key={i} className="break-words">{i}</li>
                  ))}
                </ul>
              </div>
            )}

            <ResultView r={res} />

            {/* Panel Aksi: Simpan, Unduh PDF/Gambar, Edit Kembali & Persetujuan */}
            <div className="mt-6 space-y-4 border-t border-slate-200/80 pt-5">
              {!sim && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {res.status !== "UNAVAILABLE" && (!isBniFleksi || res.status !== "INVALID") && (
                    <Button
                      onClick={save}
                      disabled={busy === "save"}
                      className="h-11 w-full bg-[#078D67] font-bold text-white hover:bg-[#067455] shadow-xs"
                      data-testid="calc-save-button"
                    >
                      {busy === "save" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Save className="mr-2 h-4 w-4" />
                          {isBniFleksi ? "Simpan Simulasi" : "Simpan & Unduh PDF Simulasi"}
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={backToEditSimulation}
                    className="h-11 w-full border-[#351080]/30 font-bold text-[#351080] hover:bg-[#351080]/5"
                    data-testid="edit-simulation-bottom-button"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Belum Cocok? Edit Simulasi Kembali
                  </Button>
                </div>
              )}

              {sim && (
                <>
                  <DownloadActions sim={sim} />
                  <div className="rounded-xl border border-slate-200 p-4" data-testid="sim-approval-panel">
                    <p className="font-display text-sm font-bold text-[#17223B]">Persetujuan Simulasi</p>
                    {simStatus === "dibatalkan" ? (
                      <p className="mt-2 text-sm text-slate-500" data-testid="sim-cancelled">
                        Pengajuan dibatalkan.
                      </p>
                    ) : isBniFleksi && !sim.result?.overall_ok ? (
                      <p className="mt-2 text-sm text-slate-500" data-testid="bni-approval-hold">
                        Periksa catatan validasi sebelum membuat pengajuan.
                      </p>
                    ) : (
                      <>
                        {!leadId && (
                          <div className="mt-3 max-w-xs space-y-1.5">
                            <Label htmlFor="res-phone" className="text-xs">
                              No. telepon calon debitur (untuk data leads)
                            </Label>
                            <Input
                              id="res-phone"
                              inputMode="tel"
                              className="h-9"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              data-testid="approve-phone-input"
                            />
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            onClick={approve}
                            disabled={busy === "approve"}
                            className="bg-[#078D67] hover:bg-[#067455] font-bold"
                            data-testid="approve-sim-button"
                          >
                            Setujui Simulasi &amp; Lanjut Pengajuan
                          </Button>
                          <Button
                            variant="outline"
                            onClick={approveAsDraft}
                            disabled={busy === "approve"}
                            className="border-amber-300 font-bold text-amber-800 hover:bg-amber-50"
                            data-testid="approve-sim-draft-button"
                          >
                            Simpan Pengajuan sebagai Draft
                          </Button>
                          <Button
                            variant="outline"
                            onClick={cancel}
                            className="text-red-600 font-semibold"
                            data-testid="cancel-sim-button"
                          >
                            Batalkan Pengajuan
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={backToEditSimulation}
                            className="border-[#351080]/30 font-bold text-[#351080] hover:bg-[#351080]/5"
                          >
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Edit Simulasi Kembali
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                  <AiSummary sim={sim} />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
