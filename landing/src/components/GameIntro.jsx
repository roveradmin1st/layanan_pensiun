import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX
} from "lucide-react";
import {
  GAME_INTRO_CONFIG,
  MASCOT_INTENT_MENUS,
  PUBLIC_CALCULATOR_CONFIG,
  SEASONAL_THEME_2027,
  SITE_CONTENT
} from "../config/site-content.js";
import { BRANCH_COVERAGE_DETAILS } from "../config/seo-routes.js";
import CorporateView from "./CorporateView.jsx";

/**
 * PENDAMPING INTERAKTIF KHUSUS LANSIA (TENANG, PROPORSIONAL, & BEBAS CELAH)
 * Perbaikan visual utama:
 * 1. Header 1 baris rapi di HP maupun Desktop (tidak pernah pecah jadi 3 baris).
 * 2. Maskot tidak pernah mengambang putus di tengah udara:
 *    - Mode A (Sambutan/4 Pilihan): Maskot muncul dari balik tepi atas kartu dialog (-mt-10)
 *      dan seluruh elemen muat 100% dalam 1 layar (tanpa scrollbar vertikal di 1280x900 maupun 390x844).
 *    - Mode B (Langkah Simulasi): Pada Desktop, maskot menapak penuh di tepi bawah layar (bottom-0)
 *      di kolom kiri; pada HP, kartu dialog menempel rapat (-mt-7) menutup batas bawah maskot.
 * 3. Sayap Perisai Brand utuh di dalam bingkai layar tanpa lingkaran putih belang.
 */

const KANWIL_SHORT_LABELS = {
  "WIL-1": "Sumut & Aceh",
  "WIL-2": "Riau, Sumbar, Sumsel & Lampung",
  "WIL-3": "Jabodetabek & Banten",
  "WIL-4": "Jawa Barat",
  "WIL-5": "Jateng & DIY",
  "WIL-6": "Jatim, Bali & Nusra",
  "WIL-7": "Kalimantan & Sulawesi"
};

function splitPages(pages) {
  const hasExplicitBounds = pages.every(
    (p) => p && typeof p === "object" && typeof p.start === "number" && typeof p.end === "number"
  );
  if (hasExplicitBounds) {
    return pages.map((p) => ({ text: p.text, start: p.start, end: p.end }));
  }
  const normalized = pages.map((p) => (typeof p === "string" ? p : String(p?.text || "")));
  const total = normalized.reduce((sum, p) => sum + p.length, 0) || 1;
  let acc = 0;
  return normalized.map((text) => {
    const start = acc / total;
    acc += text.length;
    return { text, start, end: acc / total };
  });
}

export default function GameIntro({
  onPhaseChange,
  inquiryMode,
  setInquiryMode,
  selectedGoalId,
  pensionStatus,
  pensionStatusOptions,
  onStatusSelect,
  age,
  ageInputText,
  onAgeInputChange,
  onAgeBlur,
  onAgeStep,
  retirementDate,
  onRetirementDateChange,
  onRetirementQuickYears,
  prapenAnalysis,
  maxAllowedTenorYears,
  salary,
  salaryInputText,
  salaryPresets,
  onSalaryTextChange,
  onSalaryPreset,
  oldInstallmentText,
  onOldInstallmentTextChange,
  plafond,
  plafondQuickChips,
  onPlafondChange,
  effectiveTenorYears,
  effectiveTenorMonths,
  tenorQuickChips,
  onTenorChange,
  onApplySafeSuggestion,
  estimate,
  familyShareUrl,
  formatRupiah,
  formatRupiahCompact,
  formatMonthsHuman,
  onApplyIntentPreset,
  institution,
  setInstitution,
  name,
  setName,
  phone,
  setPhone,
  city,
  setCity,
  allCities,
  pdpConsent,
  setPdpConsent,
  pdpConsentVersion = "UU-PDP-2026-v1",
  companyWebsite,
  setCompanyWebsite,
  submitting,
  submitError,
  setSubmitError,
  submitSuccess,
  setSubmitSuccess,
  onLeadSubmit,
  referralAdvisor,
  turnstileSiteKey,
  turnstileContainerRef,
  onNavigate,
  initialPhaseOverride = null,
  initialBranchCityOverride = null,
  isOverlayOnSeoRoute = false,
  onClearCompanionOverride
}) {
  // Anti-hydration-mismatch: inisialisasi deterministik identik antara SSR dan render awal browser
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [gateStage, setGateStage] = useState("done");
  const [phase, setPhase] = useState(() => initialPhaseOverride || "choices");
  const [corporateSection, setCorporateSection] = useState(null);
  const [corporateArticleId, setCorporateArticleId] = useState(null);
  const [profileWarning, setProfileWarning] = useState("");
  const [activeKanwilCode, setActiveKanwilCode] = useState("WIL-1");
  const [branchSearch, setBranchSearch] = useState("");
  const [selectedBranchCity, setSelectedBranchCity] = useState(() => initialBranchCityOverride || null);
  const [soundOn, setSoundOn] = useState(true);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [progress, setProgress] = useState(1);
  const [showPdpModal, setShowPdpModal] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      setPrefersReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    }
  }, []);

  useEffect(() => {
    if (initialPhaseOverride) {
      setCorporateSection(null);
      setPhase(initialPhaseOverride);
      setProgress(1);
    }
  }, [initialPhaseOverride]);

  useEffect(() => {
    if (initialBranchCityOverride) {
      setSelectedBranchCity(initialBranchCityOverride);
    }
  }, [initialBranchCityOverride]);

  useEffect(() => {
    if (!showPdpModal) return undefined;
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") setShowPdpModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showPdpModal]);

  const audioRef = useRef(null);
  const rafRef = useRef(0);
  const fallbackStartRef = useRef(0);
  const usingFallbackRef = useRef(true);
  const timersRef = useRef([]);
  const soundOnRef = useRef(soundOn);
  const phaseRef = useRef(phase);
  const gateOpenedRef = useRef(true);
  const historyReadyRef = useRef(false);

  const pushHistoryView = useCallback(
    (nextPhase, nextCorp = null, nextBranch = null, nextArticleId = null) => {
      try {
        const targetUrl = `${window.location.pathname}${window.location.search}`;
        const nextState = {
          lpPhase: nextPhase,
          lpCorp: nextCorp,
          lpBranch: nextBranch,
          lpArticle: nextArticleId
        };
        if (isOverlayOnSeoRoute) {
          nextState.lpRoute = window.location.pathname;
          nextState.lpCompanionOverride = {
            phase: nextPhase,
            city: nextBranch || initialBranchCityOverride || null
          };
        }
        window.history.pushState(nextState, "", targetUrl);
      } catch {
        // noop
      }
    },
    [isOverlayOnSeoRoute, initialBranchCityOverride]
  );

  // Sinkronisasi Tombol Back HP (Android/iOS) untuk langkah interaktif kalkulator
  useEffect(() => {
    if (!historyReadyRef.current) {
      historyReadyRef.current = true;
      if (!isOverlayOnSeoRoute) {
        try {
          window.history.replaceState(
            {
              lpPhase: initialPhaseOverride || "choices",
              lpCorp: null,
              lpBranch: initialBranchCityOverride || null,
              lpArticle: null
            },
            "",
            `${window.location.pathname}${window.location.search}${window.location.hash}`
          );
        } catch {
          // noop
        }
      }
    }

    const onPopState = (ev) => {
      const st = ev.state;
      if (isOverlayOnSeoRoute && (!st || !st.lpCompanionOverride)) {
        return;
      }
      if (st && typeof st.lpPhase === "string") {
        setCorporateSection(st.lpCorp || null);
        setCorporateArticleId(st.lpArticle || null);
        setSelectedBranchCity(st.lpBranch || null);
        setPhase(st.lpPhase);
        if (st.lpPhase !== "dialog") setProgress(1);
        return;
      }
      setCorporateSection(null);
      setCorporateArticleId(null);
      setSelectedBranchCity(null);
      setPhase("choices");
      setProgress(1);
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [initialPhaseOverride, initialBranchCityOverride, isOverlayOnSeoRoute]);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    phaseRef.current = phase;
    if (onPhaseChange) onPhaseChange(corporateSection ? "corporate" : phase);
  }, [phase, corporateSection, onPhaseChange]);

  const pages = useMemo(() => splitPages(GAME_INTRO_CONFIG.dialogPages), []);
  const fullLength = useMemo(
    () =>
      GAME_INTRO_CONFIG.dialogPages.reduce(
        (s, p) => s + (typeof p === "string" ? p.length : String(p?.text || "").length),
        0
      ),
    []
  );

  const currentPageIdx = useMemo(() => {
    const idx = pages.findIndex((p) => progress < p.end);
    return idx === -1 ? pages.length - 1 : idx;
  }, [pages, progress]);

  const currentPage = pages[currentPageIdx];
  const dialogSentence = currentPage.text;

  const usePointingPose =
    phase === "choices" ||
    phase === "ask-profile" ||
    phase === "ask-loan" ||
    phase === "result" ||
    phase === "branch-picker" ||
    (phase === "dialog" && progress >= 0.62);

  const isInteractiveStep =
    phase === "ask-profile" ||
    phase === "ask-loan" ||
    phase === "result" ||
    phase === "branch-picker" ||
    phase === "lead-form";

  const selectedBranchInfo = useMemo(() => {
    if (!selectedBranchCity) return null;
    const kw = SITE_CONTENT.kanwilList.find((k) => k.branches.includes(selectedBranchCity));
    const detail = BRANCH_COVERAGE_DETAILS[selectedBranchCity] || {
      label: `Cabang ${selectedBranchCity}`,
      coverage: `${selectedBranchCity} dan wilayah sekitarnya`
    };
    return {
      city: selectedBranchCity,
      label: detail.label,
      coverage: detail.coverage,
      kanwilCode: kw ? kw.code : "WIL",
      kanwilName: kw ? kw.name : "Jaringan Cabang Nasional"
    };
  }, [selectedBranchCity]);

  const filteredBranchItems = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    if (q) {
      const matches = [];
      SITE_CONTENT.kanwilList.forEach((kw) => {
        kw.branches.forEach((b) => {
          const detail = BRANCH_COVERAGE_DETAILS[b] || {
            label: `Cabang ${b}`,
            coverage: b,
            keywords: []
          };
          const hay =
            `${b} ${detail.label} ${detail.coverage} ${(detail.keywords || []).join(" ")} ${kw.name}`.toLowerCase();
          if (hay.includes(q)) {
            matches.push({
              city: b,
              label: detail.label,
              coverage: detail.coverage,
              kanwilCode: kw.code,
              kanwilName: kw.name
            });
          }
        });
      });
      return matches;
    }

    const activeKw =
      SITE_CONTENT.kanwilList.find((k) => k.code === activeKanwilCode) ||
      SITE_CONTENT.kanwilList[0];
    return activeKw.branches.map((b) => {
      const detail = BRANCH_COVERAGE_DETAILS[b] || {
        label: `Cabang ${b}`,
        coverage: b
      };
      return {
        city: b,
        label: detail.label,
        coverage: detail.coverage,
        kanwilCode: activeKw.code,
        kanwilName: activeKw.name
      };
    });
  }, [branchSearch, activeKanwilCode]);

  const companionSpeech = useMemo(() => {
    if (submitSuccess) {
      const targetLabel =
        submitSuccess.city === "PUSAT JAKARTA"
          ? "Kantor Pusat Jakarta"
          : `cabang ${submitSuccess.city}`;
      return `Terima kasih Bapak/Ibu ${submitSuccess.visitorName}. Nomor antrean ${targetLabel} Anda adalah ${submitSuccess.queueNo}. Petugas kami akan segera menghubungi.`;
    }
    if (phase === "dialog") return dialogSentence;
    if (phase === "choices") return GAME_INTRO_CONFIG.choicePrompt;
    if (phase === "branch-picker") {
      if (selectedBranchInfo) {
        return `${selectedBranchInfo.label} siap melayani Bapak/Ibu. Silakan jadwalkan konsultasi cabang atau hitung simulasi dana terlebih dahulu.`;
      }
      return "Silakan pilih wilayah atau sentuh kota terdekat Bapak/Ibu, nanti petugas cabang kami yang menyapa langsung.";
    }
    if (phase === "ask-profile") {
      return "Baik. Pertama, silakan pilih perkiraan gaji pensiun dan usia Bapak/Ibu.";
    }
    if (phase === "ask-loan") {
      return "Sekarang, silakan pilih jumlah dana dan lama cicilan yang terasa paling nyaman.";
    }
    if (phase === "result") {
      if (!estimate.isWithinSafeRatio) {
        return `Untuk gaji ${formatRupiahCompact(salary)}, cicilan dana ${formatRupiahCompact(plafond)} (${effectiveTenorYears} tahun) terasa agak berat. Bapak/Ibu bisa tekan Sesuaikan ke Cicilan Aman.`;
      }
      return `Untuk dana ${formatRupiahCompact(plafond)} (${effectiveTenorYears} tahun), sisa uang pensiun di tangan Bapak/Ibu tetap ± ${formatRupiah(estimate.remainingSalary)} per bulan.`;
    }
    if (phase === "lead-form") {
      return "Terima kasih Bapak/Ibu. Silakan isi nama dan nomor WhatsApp aktif. Tidak perlu unggah KTP, petugas cabang kami akan menghubungi dengan sopan.";
    }
    return GAME_INTRO_CONFIG.choicePrompt;
  }, [
    submitSuccess,
    phase,
    dialogSentence,
    selectedBranchInfo,
    estimate.isWithinSafeRatio,
    estimate.remainingSalary,
    formatRupiah,
    formatRupiahCompact,
    salary,
    plafond,
    effectiveTenorYears
  ]);

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn, ms) => {
    const t = window.setTimeout(fn, ms);
    timersRef.current.push(t);
    return t;
  }, []);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // noop
    }
  }, []);

  const playClip = useCallback((clipSrc, forcePlay = false, onStarted = null) => {
    const audio = audioRef.current;
    if (!audio || (!soundOnRef.current && !forcePlay)) return;
    try {
      audio.pause();
      if (audio.getAttribute("src") !== clipSrc) {
        audio.src = clipSrc;
      }
      audio.muted = false;
      audio.currentTime = 0;
      const pr = audio.play();
      if (pr && typeof pr.then === "function") {
        pr.then(() => {
          usingFallbackRef.current = false;
          setNeedsAudioUnlock(false);
          if (typeof onStarted === "function") onStarted();
        }).catch(() => {
          usingFallbackRef.current = true;
          setNeedsAudioUnlock(true);
        });
      }
    } catch {
      usingFallbackRef.current = true;
      setNeedsAudioUnlock(true);
    }
  }, []);

  const tick = useCallback(() => {
    if (phaseRef.current !== "dialog") return;
    const audio = audioRef.current;
    let p;
    if (
      !usingFallbackRef.current &&
      audio &&
      !audio.paused &&
      audio.duration &&
      Number.isFinite(audio.duration)
    ) {
      p = audio.currentTime / (audio.duration * 0.985);
    } else {
      const elapsed = Math.max(0, (performance.now() - fallbackStartRef.current) / 1000);
      const fallbackDur =
        GAME_INTRO_CONFIG.fallbackDurationSeconds ||
        fullLength / GAME_INTRO_CONFIG.fallbackCharsPerSecond;
      p = elapsed / fallbackDur;
    }
    p = Math.max(0, Math.min(1, p));
    setProgress(p);
    if (p >= 1) {
      later(() => {
        if (phaseRef.current === "dialog") setPhase("choices");
      }, 360);
      return;
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [fullLength, later]);

  const triggerWelcomeGateOpen = useCallback(
    (fromUserTap = false) => {
      if (gateOpenedRef.current) return;
      gateOpenedRef.current = true;
      setGateStage("opening");

      fallbackStartRef.current = performance.now() + 300;
      rafRef.current = requestAnimationFrame(tick);

      if (soundOnRef.current || fromUserTap) {
        if (fromUserTap) {
          setSoundOn(true);
          soundOnRef.current = true;
          playClip(GAME_INTRO_CONFIG.voiceClips.welcome, true, () => {
            cancelAnimationFrame(rafRef.current);
            setProgress(0);
            rafRef.current = requestAnimationFrame(tick);
          });
        } else {
          const audioTimer = window.setTimeout(() => {
            playClip(GAME_INTRO_CONFIG.voiceClips.welcome, false, () => {
              cancelAnimationFrame(rafRef.current);
              setProgress(0);
              rafRef.current = requestAnimationFrame(tick);
            });
          }, 300);
          timersRef.current.push(audioTimer);
        }
      }

      const doneTimer = window.setTimeout(() => {
        setGateStage("done");
      }, 1050);
      timersRef.current.push(doneTimer);
    },
    [playClip, tick]
  );

  useEffect(() => {
    const preloadSources = [
      SITE_CONTENT.brand.logoVertical,
      GAME_INTRO_CONFIG.poseGreeting,
      GAME_INTRO_CONFIG.posePointing,
      SITE_CONTENT.brand.logoHorizontal,
      SITE_CONTENT.brand.logoSilhouette
    ];
    preloadSources.forEach((src) => {
      const img = new Image();
      img.src = src;
    });

    // Tampilkan sekuens Gerbang Logo Terbelah "Tirai Fajar 2027" + Sapaan Peni
    // pada setiap muatan awal Beranda (kecuali prefers-reduced-motion / overlay SEO).
    if (typeof window !== "undefined" && !initialPhaseOverride) {
      const reduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced) {
        gateOpenedRef.current = false;
        setGateStage("closed");
        setProgress(0);
        setPhase("dialog");
        phaseRef.current = "dialog";
        const autoOpenTimer = window.setTimeout(() => {
          triggerWelcomeGateOpen(false);
        }, 560);
        timersRef.current.push(autoOpenTimer);
      }
    }

    return () => {
      cancelAnimationFrame(rafRef.current);
      clearPendingTimers();
      stopAudio();
    };
  }, [clearPendingTimers, stopAudio, initialPhaseOverride, triggerWelcomeGateOpen]);

  useEffect(() => {
    if (submitSuccess && soundOnRef.current && !corporateSection) {
      playClip(GAME_INTRO_CONFIG.voiceClips.salam);
    }
  }, [submitSuccess, corporateSection, playClip]);

  const currentStepAudioClip = useCallback(() => {
    if (phaseRef.current === "ask-profile") return GAME_INTRO_CONFIG.voiceClips.profile;
    if (phaseRef.current === "ask-loan" || phaseRef.current === "result") {
      return GAME_INTRO_CONFIG.voiceClips.loan;
    }
    if (phaseRef.current === "branch-picker") return GAME_INTRO_CONFIG.voiceClips.branch;
    if (phaseRef.current === "lead-form") return GAME_INTRO_CONFIG.voiceClips.salam;
    return GAME_INTRO_CONFIG.voiceClips.welcome;
  }, []);

  const handleStageTap = () => {
    if (needsAudioUnlock && soundOnRef.current) {
      playClip(currentStepAudioClip(), true);
    }
    if (phase === "dialog") {
      cancelAnimationFrame(rafRef.current);
      clearPendingTimers();
      setProgress(1);
      setPhase("choices");
      pushHistoryView("choices", null, null, null);
    }
  };

  const handleUnlockGreetingAudio = (e) => {
    e.stopPropagation();
    cancelAnimationFrame(rafRef.current);
    clearPendingTimers();
    setSoundOn(true);
    soundOnRef.current = true;
    setNeedsAudioUnlock(false);
    setProgress(0);
    setPhase("dialog");
    phaseRef.current = "dialog";
    fallbackStartRef.current = performance.now();
    playClip(GAME_INTRO_CONFIG.voiceClips.welcome, true, () => {
      cancelAnimationFrame(rafRef.current);
      setProgress(0);
      rafRef.current = requestAnimationFrame(tick);
    });
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleResetToChoices = (e) => {
    if (e) e.stopPropagation();
    cancelAnimationFrame(rafRef.current);
    clearPendingTimers();
    stopAudio();
    setProfileWarning("");
    setSubmitSuccess(null);
    setSubmitError("");
    setSelectedBranchCity(null);
    setCorporateSection(null);
    setCorporateArticleId(null);
    setProgress(1);
    if (isOverlayOnSeoRoute && onClearCompanionOverride) {
      onClearCompanionOverride();
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }
    setPhase("choices");
    if (onClearCompanionOverride) onClearCompanionOverride();
    if (onNavigate) {
      onNavigate("/");
    } else {
      pushHistoryView("choices", null, null, null);
    }
  };

  const openCorporatePage = (sectionId, e, articleId = null) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
      e.preventDefault();
      e.stopPropagation();
    }
    cancelAnimationFrame(rafRef.current);
    clearPendingTimers();
    stopAudio();
    if (onNavigate) {
      if (sectionId === "edukasi") {
        onNavigate(articleId ? `/panduan/${articleId}` : "/panduan");
        return;
      }
      if (sectionId === "cabang") {
        onNavigate("/cabang");
        return;
      }
      onNavigate("/tentang-kami", { section: sectionId || "profil" });
      return;
    }
    const targetPhase = phase === "dialog" ? "choices" : phase;
    if (phase === "dialog") {
      setProgress(1);
      setPhase("choices");
    }
    setCorporateArticleId(articleId);
    setCorporateSection(sectionId);
    pushHistoryView(targetPhase, sectionId, selectedBranchCity, articleId);
  };

  const handleCloseCorporate = () => {
    setCorporateSection(null);
    setCorporateArticleId(null);
    pushHistoryView(phase, null, selectedBranchCity, null);
  };

  const handleReplaySpeech = (e) => {
    if (e) e.stopPropagation();
    cancelAnimationFrame(rafRef.current);
    clearPendingTimers();
    setProfileWarning("");
    setSubmitSuccess(null);
    setSubmitError("");
    setSoundOn(true);
    soundOnRef.current = true;
    setNeedsAudioUnlock(false);
    setProgress(0);
    setPhase("dialog");
    phaseRef.current = "dialog";
    fallbackStartRef.current = performance.now();
    playClip(GAME_INTRO_CONFIG.voiceClips.welcome, true, () => {
      cancelAnimationFrame(rafRef.current);
      setProgress(0);
      rafRef.current = requestAnimationFrame(tick);
    });
    rafRef.current = requestAnimationFrame(tick);
  };

  const toggleSound = (e) => {
    e.stopPropagation();
    if (needsAudioUnlock) {
      if (phaseRef.current === "dialog" || phaseRef.current === "choices") {
        handleUnlockGreetingAudio(e);
        return;
      }
      setSoundOn(true);
      soundOnRef.current = true;
      playClip(currentStepAudioClip(), true);
      return;
    }
    setSoundOn((prev) => {
      const next = !prev;
      soundOnRef.current = next;
      if (!next) {
        stopAudio();
      } else if (phaseRef.current === "dialog") {
        cancelAnimationFrame(rafRef.current);
        setProgress(0);
        fallbackStartRef.current = performance.now();
        playClip(GAME_INTRO_CONFIG.voiceClips.welcome, true, () => {
          cancelAnimationFrame(rafRef.current);
          setProgress(0);
          rafRef.current = requestAnimationFrame(tick);
        });
        rafRef.current = requestAnimationFrame(tick);
      } else {
        playClip(currentStepAudioClip(), true);
      }
      return next;
    });
  };

  const handleSelectMenu = (item) => {
    cancelAnimationFrame(rafRef.current);
    clearPendingTimers();
    setProfileWarning("");
    setSubmitSuccess(null);
    setSubmitError("");

    if (item.id === "cek-cabang") {
      setSelectedBranchCity(null);
      setBranchSearch("");
      setPhase("branch-picker");
      pushHistoryView("branch-picker", null, null, null);
      playClip(GAME_INTRO_CONFIG.voiceClips.branch);
      return;
    }

    onApplyIntentPreset(item);
    setPhase("ask-profile");
    pushHistoryView("ask-profile", null, null, null);
    playClip(GAME_INTRO_CONFIG.voiceClips.profile);
  };

  const handleAdvanceToLoan = () => {
    onAgeBlur();
    if (!salary || salary < 100_000) {
      setProfileWarning(
        "Mohon pilih tombol gaji atau ketik perkiraan uang pensiun bulanan Bapak/Ibu terlebih dahulu."
      );
      return;
    }
    if (pensionStatus === "Prapensiun" && !prapenAnalysis?.valid) {
      setProfileWarning(
        "Mohon isi perkiraan Tanggal Pensiun (TMT) Bapak/Ibu terlebih dahulu agar skema Prapensiun dapat dihitung."
      );
      return;
    }
    setProfileWarning("");
    setPhase("ask-loan");
    pushHistoryView("ask-loan", null, null, null);
    playClip(GAME_INTRO_CONFIG.voiceClips.loan);
  };

  const handleOpenLeadStep = (prefillCity = null, modeOverride = null) => {
    if (prefillCity) setCity(prefillCity);
    if (modeOverride) setInquiryMode(modeOverride);
    setSubmitSuccess(null);
    setSubmitError("");
    setPhase("lead-form");
    pushHistoryView("lead-form", null, prefillCity || selectedBranchCity, null);
    playClip(GAME_INTRO_CONFIG.voiceClips.salam);
  };

  if (corporateSection) {
    return (
      <CorporateView
        initialSection={corporateSection}
        initialArticleId={corporateArticleId}
        onBackToCompanion={handleCloseCorporate}
        onNavigate={onNavigate}
        onSelectCityForConsult={(selectedCity) => {
          setCorporateSection(null);
          setCorporateArticleId(null);
          handleOpenLeadStep(selectedCity, "konsultasi-cabang");
        }}
        onStartSimulation={() => {
          setCorporateSection(null);
          setCorporateArticleId(null);
          if (phase === "ask-profile" || phase === "ask-loan" || phase === "result") {
            pushHistoryView(phase, null, selectedBranchCity, null);
          } else {
            handleSelectMenu(MASCOT_INTENT_MENUS[0]);
          }
        }}
      />
    );
  }

  const GOLD_MOTES = [
    { top: "22%", left: "14%", size: 5, opacity: 0.36, delay: "0s" },
    { top: "18%", left: "84%", size: 5, opacity: 0.34, delay: "1.6s" },
    { top: "36%", left: "24%", size: 4, opacity: 0.30, delay: "3.1s" },
    { top: "34%", left: "75%", size: 4, opacity: 0.32, delay: "2.4s" },
    { top: "54%", left: "18%", size: 3, opacity: 0.28, delay: "4.2s" },
    { top: "50%", left: "81%", size: 4, opacity: 0.28, delay: "0.9s" },
    { top: "28%", left: "63%", size: 3, opacity: 0.38, delay: "3.7s" },
    { top: "27%", left: "36%", size: 3, opacity: 0.38, delay: "2.0s" }
  ];

  const FESTIVE_RIBBONS = [
    { left: "6%", top: "4%", w: 8, h: 16, bg: "#C59638", delay: "0s", dur: "7.2s" },
    { left: "13%", top: "2%", w: 6, h: 14, bg: "#4C1D95", delay: "1.9s", dur: "8.1s" },
    { left: "21%", top: "6%", w: 7, h: 14, bg: "#046C4E", delay: "3.6s", dur: "7.5s" },
    { left: "28%", top: "3%", w: 6, h: 12, bg: "#D97706", delay: "5.1s", dur: "8.4s" },
    { left: "71%", top: "3%", w: 6, h: 12, bg: "#D97706", delay: "0.8s", dur: "8.2s" },
    { left: "78%", top: "5%", w: 7, h: 14, bg: "#046C4E", delay: "2.7s", dur: "7.4s" },
    { left: "86%", top: "2%", w: 6, h: 14, bg: "#4C1D95", delay: "4.3s", dur: "7.9s" },
    { left: "93%", top: "4%", w: 8, h: 16, bg: "#C59638", delay: "1.3s", dur: "7.1s" },
    { left: "10%", top: "14%", w: 7, h: 7, bg: "#C59638", round: true, delay: "2.9s", dur: "6.8s" },
    { left: "89%", top: "12%", w: 7, h: 7, bg: "#C59638", round: true, delay: "4.9s", dur: "6.9s" }
  ];

  const wizardStepNumber =
    phase === "ask-profile" ? 1 : phase === "ask-loan" ? 2 : phase === "result" ? 3 : 0;

  return (
    <div
      data-testid="game-intro"
      data-phase={phase}
      role="main"
      aria-label="Pendamping Interaktif Layanan Pensiunan"
      onClick={phase === "dialog" ? handleStageTap : undefined}
      className={`lp-dawn-canvas relative flex w-full flex-col justify-between overflow-x-hidden text-[#152038] ${
        isInteractiveStep ? "min-h-[100dvh]" : "h-[100dvh] min-h-[600px]"
      }`}
    >
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => {
          if (phaseRef.current === "dialog") {
            setPhase("choices");
          }
        }}
      />

      {/* ====================================================================
          GERBANG PEMBUKA "TIRAI FAJAR 2027" (TERBELAH HALUS KIRI-KANAN)
          ==================================================================== */}
      {gateStage !== "done" && (
        <div
          data-testid="welcome-logo-gate"
          data-gate-stage={gateStage}
          onClick={() => triggerWelcomeGateOpen(true)}
          aria-hidden={gateStage === "opening"}
          className={`fixed inset-0 z-50 overflow-hidden ${
            gateStage === "opening" ? "pointer-events-none" : "cursor-pointer"
          }`}
        >
          {/* Daun Gerbang Kiri — Membawa tepat 50% kiri logo resmi + angka 2027 */}
          <div
            className={`lp-welcome-gate-panel absolute inset-y-0 left-0 w-1/2 overflow-hidden bg-[#F7F5F0] ${
              gateStage === "opening"
                ? "lp-welcome-gate-left-open border-r border-[#B68938]/75 shadow-[20px_0_50px_rgba(21,32,56,0.12)]"
                : "border-r border-[#B68938]/30"
            }`}
          >
            <div className="pointer-events-none absolute right-0 top-1/2 flex -translate-y-1/2 translate-x-1/2 flex-col items-center">
              <img
                src={SITE_CONTENT.brand.logoVertical}
                alt="Layanan Pensiunan"
                className="w-[clamp(192px,26vw,218px)] max-w-none select-none object-contain"
              />
              {SEASONAL_THEME_2027.enabled && (
                <div className="mt-4 flex flex-col items-center gap-2">
                  <span className="block h-px w-12 bg-[#B68938]/65" aria-hidden="true" />
                  <span className="pl-[0.34em] font-display text-[19px] font-semibold tracking-[0.34em] text-[#8C621C]">
                    {SEASONAL_THEME_2027.year}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Daun Gerbang Kanan — Membawa tepat 50% kanan logo resmi + angka 2027 */}
          <div
            className={`lp-welcome-gate-panel absolute inset-y-0 right-0 w-1/2 overflow-hidden bg-[#F7F5F0] ${
              gateStage === "opening"
                ? "lp-welcome-gate-right-open border-l border-[#B68938]/75 shadow-[-20px_0_50px_rgba(21,32,56,0.12)]"
                : "border-l border-[#B68938]/30"
            }`}
          >
            <div className="pointer-events-none absolute left-0 top-1/2 flex -translate-y-1/2 -translate-x-1/2 flex-col items-center">
              <img
                src={SITE_CONTENT.brand.logoVertical}
                alt=""
                aria-hidden="true"
                className="w-[clamp(192px,26vw,218px)] max-w-none select-none object-contain"
              />
              {SEASONAL_THEME_2027.enabled && (
                <div className="mt-4 flex flex-col items-center gap-2" aria-hidden="true">
                  <span className="block h-px w-12 bg-[#B68938]/65" />
                  <span className="pl-[0.34em] font-display text-[19px] font-semibold tracking-[0.34em] text-[#8C621C]">
                    {SEASONAL_THEME_2027.year}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          HEADER INSTITUSIONAL TENANG & CO-BRANDING PT KEN
          ==================================================================== */}
      <header
        className={`relative z-40 w-full shrink-0 border-b border-[#152038]/[0.09] bg-white/90 backdrop-blur-md transition-opacity duration-700 ${
          gateStage === "closed" ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="mx-auto flex h-[56px] w-full max-w-[1180px] items-center justify-between gap-2 px-3.5 sm:h-[62px] sm:gap-4 sm:px-7">
          <button
            type="button"
            onClick={handleResetToChoices}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2.5 py-1 focus:outline-none"
            title="Kembali ke Menu Pilihan Awal"
          >
            <img
              src={SITE_CONTENT.brand.logoHorizontal}
              alt="Layanan Pensiunan"
              className="h-[26px] w-auto object-contain sm:h-[31px]"
            />
            <span className="hidden h-5 w-px bg-[#152038]/15 sm:inline-block" aria-hidden="true" />
            <img
              src={SITE_CONTENT.brand.logoPtKen}
              alt="PT Kolaborasi Ekosistem Nusantara"
              data-testid="header-pt-ken-logo"
              className="hidden h-[25px] w-auto object-contain sm:block"
            />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-5">
            <nav
              aria-label="Informasi Perusahaan"
              className="flex items-center gap-1 text-[12.5px] font-semibold text-[#152038]/85 sm:gap-5 sm:text-[14px] sm:font-medium"
            >
              <a
                href="/tentang-kami"
                onClick={(e) => openCorporatePage("profil", e)}
                data-testid="open-company-profile-btn"
                className="inline-flex min-h-[40px] items-center rounded-lg px-1.5 transition-colors hover:text-[#351080] sm:px-0"
              >
                <span className="hidden sm:inline">Tentang Kami</span>
                <span className="sm:hidden">Profil</span>
              </a>

              <a
                href="/panduan"
                onClick={(e) => openCorporatePage("edukasi", e)}
                data-testid="open-education-btn"
                className="inline-flex min-h-[40px] items-center rounded-lg px-1.5 transition-colors hover:text-[#351080] sm:px-0"
              >
                Panduan
              </a>

              <a
                href="/cabang"
                onClick={(e) => openCorporatePage("cabang", e)}
                data-testid="open-branches-btn"
                className="inline-flex min-h-[40px] items-center rounded-lg px-1.5 transition-colors hover:text-[#351080] sm:px-0"
              >
                Cabang
              </a>

              <a
                href="/tentang-kami#mitra"
                onClick={(e) => openCorporatePage("mitra", e)}
                data-testid="open-investor-btn"
                className="inline-flex min-h-[40px] items-center rounded-lg px-1.5 transition-colors hover:text-[#351080] sm:px-0"
              >
                Mitra
              </a>
            </nav>

            <button
              type="button"
              onClick={toggleSound}
              data-testid="mascot-voice-toggle"
              aria-pressed={soundOn && !needsAudioUnlock}
              title={soundOn ? "Matikan Suara Panduan" : "Nyalakan Suara Panduan"}
              className={`inline-flex h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 text-[13px] font-semibold transition-colors sm:px-3 ${
                needsAudioUnlock
                  ? "border-[#046C4E] bg-[#046C4E] text-white"
                  : soundOn
                    ? "border-[#351080]/25 bg-[#351080]/10 text-[#351080] hover:bg-[#351080]/16"
                    : "border-[#152038]/14 bg-[#F7F5F0] text-[#334155] hover:border-[#351080]/30 hover:text-[#351080]"
              }`}
            >
              {soundOn && !needsAudioUnlock ? (
                <Volume2 className="h-4 w-4 shrink-0" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0" />
              )}
              <span className="hidden md:inline">
                {needsAudioUnlock ? "Dengar Suara" : soundOn ? "Suara Aktif" : "Suara"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          MODE A: KONSEP AWAL PENI DI TENGAH + ORNAMEN SPESIAL TAHUN BARU 2027
          - Peni & siluet perisai utuh di tengah di atas kartu dialog putih
          - Ornamen garis tipis kuningan emas (bintang fajar + busur + angka 2027)
          - Kartu dialog tetap ringkas agar Peni & perisai lega di 1366x640 maupun HP
          ==================================================================== */}
      {!isInteractiveStep ? (
        <div className="relative z-10 mx-auto flex w-full max-w-[1160px] flex-1 min-h-0 flex-col items-center justify-end px-3 pb-3 sm:px-6 sm:pb-4">
          {/* ================================================================
              ANIMASI ORNAMEN TAHUN BARU 2027 (DI PINGGIR & BELAKANG PENI)
              - 2 kembang api garis halus mekar bergantian di kiri & kanan atas
              - Pita & kilau kertas emas/indigo/emerald melayang lembut di sisi
              - Otomatis nonaktif pada prefers-reduced-motion
              ================================================================ */}
          {SEASONAL_THEME_2027.enabled && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-0 z-[2] h-[64%] overflow-hidden transition-opacity duration-700 ${
                gateStage === "closed" ? "opacity-0" : "opacity-100"
              }`}
            >
              {/* Kembang Api Garis Halus — Sisi Kiri Atas */}
              <svg
                viewBox="0 0 180 180"
                fill="none"
                className="absolute left-2 top-3 w-[112px] select-none sm:left-6 sm:top-4 sm:w-[164px] lg:left-10 lg:w-[190px]"
              >
                <g className="lp-fw-rays">
                  <line x1="90" y1="22" x2="90" y2="54" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="90" y1="126" x2="90" y2="158" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="22" y1="90" x2="54" y2="90" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="126" y1="90" x2="158" y2="90" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="42" y1="42" x2="64" y2="64" stroke="#4C1D95" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="116" y1="116" x2="138" y2="138" stroke="#4C1D95" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="138" y1="42" x2="116" y2="64" stroke="#046C4E" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="64" y1="116" x2="42" y2="138" stroke="#046C4E" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="90" cy="14" r="3" fill="#C59638" />
                  <circle cx="166" cy="90" r="3" fill="#C59638" />
                  <circle cx="14" cy="90" r="3" fill="#C59638" />
                  <circle cx="90" cy="166" r="3" fill="#C59638" />
                  <circle cx="36" cy="36" r="2.5" fill="#4C1D95" fillOpacity="0.7" />
                  <circle cx="144" cy="36" r="2.5" fill="#046C4E" fillOpacity="0.7" />
                  <circle cx="36" cy="144" r="2.5" fill="#046C4E" fillOpacity="0.7" />
                  <circle cx="144" cy="144" r="2.5" fill="#4C1D95" fillOpacity="0.7" />
                </g>
                <circle
                  cx="90"
                  cy="90"
                  r="48"
                  stroke="#C59638"
                  strokeWidth="1.3"
                  strokeDasharray="4 7"
                  className="lp-fw-ring"
                />
                <path
                  d="M90 76 L93 87 L104 90 L93 93 L90 104 L87 93 L76 90 L87 87 Z"
                  fill="#C59638"
                  className="lp-ornament-sparkle"
                />
              </svg>

              {/* Kembang Api Garis Halus — Sisi Kanan Atas (Bergantian Ritme) */}
              <svg
                viewBox="0 0 180 180"
                fill="none"
                className="absolute right-2 top-5 w-[104px] select-none sm:right-6 sm:top-6 sm:w-[154px] lg:right-10 lg:w-[182px]"
              >
                <g className="lp-fw-rays" style={{ animationDelay: "2.3s" }}>
                  <line x1="90" y1="24" x2="90" y2="55" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="90" y1="125" x2="90" y2="156" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="24" y1="90" x2="55" y2="90" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="125" y1="90" x2="156" y2="90" stroke="#C59638" strokeWidth="2" strokeLinecap="round" />
                  <line x1="44" y1="44" x2="65" y2="65" stroke="#046C4E" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="115" y1="115" x2="136" y2="136" stroke="#046C4E" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="136" y1="44" x2="115" y2="65" stroke="#4C1D95" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <line x1="65" y1="115" x2="44" y2="136" stroke="#4C1D95" strokeOpacity="0.72" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="90" cy="15" r="3" fill="#C59638" />
                  <circle cx="165" cy="90" r="3" fill="#C59638" />
                  <circle cx="15" cy="90" r="3" fill="#C59638" />
                  <circle cx="90" cy="165" r="3" fill="#C59638" />
                </g>
                <circle
                  cx="90"
                  cy="90"
                  r="46"
                  stroke="#C59638"
                  strokeWidth="1.3"
                  strokeDasharray="4 7"
                  className="lp-fw-ring"
                  style={{ animationDelay: "2.3s" }}
                />
                <path
                  d="M90 77 L92.8 87.2 L103 90 L92.8 92.8 L90 103 L87.2 92.8 L77 90 L87.2 87.2 Z"
                  fill="#C59638"
                  className="lp-ornament-sparkle"
                  style={{ animationDelay: "2.3s" }}
                />
              </svg>

              {/* Pita & Kilau Tahun Baru Melayang Halus di Sayap Kiri & Kanan */}
              {FESTIVE_RIBBONS.map((piece, idx) => (
                <span
                  key={idx}
                  className="lp-confetti-piece absolute"
                  style={{
                    left: piece.left,
                    top: piece.top,
                    width: `${piece.w}px`,
                    height: `${piece.h}px`,
                    backgroundColor: piece.bg,
                    borderRadius: piece.round ? "9999px" : "2px",
                    animationDelay: piece.delay,
                    animationDuration: piece.dur
                  }}
                />
              ))}
            </div>
          )}

          {/* Maskot + Siluet Perisai Resmi + Numeral Halus "2027" Berkilau di Belakang Peni */}
          <div
            data-testid="welcome-lobby-stage"
            className="pointer-events-none relative z-10 -mb-8 flex w-full flex-1 min-h-[210px] items-end justify-center overflow-hidden pt-2 transition-all duration-500 ease-out sm:-mb-9"
          >
            {/* Halo Fajar Lembut di Tengah */}
            <div
              className="lp-dawn-halo pointer-events-none absolute left-1/2 top-1/2 z-0 h-[280px] w-[280px] -translate-x-1/2 -translate-y-1/2 rounded-full sm:h-[400px] sm:w-[400px]"
              aria-hidden="true"
            />

            {/* Numeral Arsitektural "2027" Berkilau Lembut — Mengapit Peni Kiri-Kanan */}
            {SEASONAL_THEME_2027.enabled && (
              <div
                aria-hidden="true"
                className={`lp-year-shimmer pointer-events-none absolute left-1/2 top-[12%] z-[1] select-none whitespace-nowrap font-display text-[112px] font-extrabold leading-[0.88] tracking-[0.06em] sm:top-[10%] sm:text-[156px] lg:text-[184px] ${
                  gateStage === "closed" ? "opacity-0" : "opacity-100"
                }`}
              >
                {SEASONAL_THEME_2027.year}
              </div>
            )}

            {/* Siluet Perisai Resmi — Skala Mengikuti Tinggi Stage (0% Terpotong di 1366x640!) */}
            <img
              src={SITE_CONTENT.brand.logoSilhouette}
              alt=""
              aria-hidden="true"
              data-testid="logo-backdrop-silhouette"
              className={`pointer-events-none absolute bottom-[12%] left-1/2 z-[2] h-[78%] max-h-[370px] w-auto -translate-x-1/2 select-none object-contain transition-all duration-700 ${
                gateStage === "closed" ? "scale-95 opacity-0" : "scale-100 opacity-[0.072]"
              }`}
            />

            {/* Partikel Kilau Fajar Kuningan Lembut (Auto-Off di Reduced Motion) */}
            {SEASONAL_THEME_2027.enabled &&
              GOLD_MOTES.map((mote, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  className="lp-gold-mote pointer-events-none absolute z-[3]"
                  style={{
                    top: mote.top,
                    left: mote.left,
                    width: `${mote.size}px`,
                    height: `${mote.size}px`,
                    opacity: mote.opacity,
                    animationDelay: mote.delay
                  }}
                />
              ))}

            {/* 1 Elemen <img> Tunggal Peni — Bebas Ghosting & Proporsional di Semua Layar */}
            <div
              className={`lp-welcome-mascot-reveal relative z-10 flex h-[95%] items-end justify-center ${
                gateStage === "closed"
                  ? "translate-y-5 scale-[0.94] opacity-0"
                  : "translate-y-0 scale-100 opacity-100"
              } ${
                phase === "dialog"
                  ? "max-h-[560px] sm:max-h-[590px]"
                  : "max-h-[450px] sm:max-h-[490px]"
              }`}
            >
              <img
                key={usePointingPose ? "mode-a-point" : "mode-a-greet"}
                src={usePointingPose ? GAME_INTRO_CONFIG.posePointing : GAME_INTRO_CONFIG.poseGreeting}
                alt={
                  usePointingPose
                    ? "Peni — Pendamping Layanan Pensiunan memandu pilihan Bapak dan Ibu"
                    : "Peni — Pendamping Layanan Pensiunan menyambut Bapak dan Ibu di Tahun Baru 2027"
                }
                data-testid="mascot-pose-img"
                className="lp-intro-mascot lp-fade-in block h-full w-auto max-w-none object-contain object-bottom"
              />
            </div>
          </div>

          {/* Kartu Dialog Putih Konsep Awal + Garis Aksen Kuningan Tahun Baru 2027 */}
          <div
            data-testid="intro-dialog"
            onClick={(e) => e.stopPropagation()}
            className={`relative z-20 w-full max-w-[760px] shrink-0 rounded-[20px] border-t-[2px] border-t-[#B68938]/60 bg-white p-3.5 shadow-[0_18px_44px_-18px_rgba(21,32,56,0.18)] lp-ring-strong transition-all duration-700 sm:px-5 sm:py-4 ${
              gateStage === "closed"
                ? "translate-y-5 opacity-0"
                : "translate-y-0 opacity-100"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="voice-status-pill"
                  className="text-[12.5px] font-bold text-[#351080]"
                >
                  {GAME_INTRO_CONFIG.speakerName}
                </span>
                {SEASONAL_THEME_2027.enabled && (
                  <>
                    <span className="text-[#152038]/25" aria-hidden="true">
                      ·
                    </span>
                    <span
                      data-testid="new-year-2027-ribbon"
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#8C621C]"
                    >
                      <span
                        className="inline-block h-[1.5px] w-3.5 bg-[#B68938]"
                        aria-hidden="true"
                      />
                      <span>{SEASONAL_THEME_2027.editionLabel}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(!soundOn || needsAudioUnlock) && phase === "dialog" && (
                  <button
                    type="button"
                    data-testid="mobile-unlock-audio-btn"
                    onClick={handleUnlockGreetingAudio}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#046C4E] px-3 py-1 text-[12.5px] font-bold text-white transition-colors hover:bg-[#03543F]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Dengar Sapaan</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleReplaySpeech}
                  data-testid="replay-voice-btn"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-semibold text-[#334155] hover:bg-[#351080]/8 hover:text-[#351080]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Ulangi Sapaan</span>
                </button>
              </div>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-3">
              <p
                key={phase === "dialog" ? `dlg-${currentPageIdx}` : "choices-prompt"}
                data-testid="mascot-speech-text"
                aria-live="polite"
                className="lp-fade-in font-display text-[15.5px] font-bold leading-[1.42] text-[#152038] sm:text-[17.5px]"
              >
                {companionSpeech}
              </p>

              {phase === "dialog" && (
                <button
                  type="button"
                  data-testid="open-gate-btn"
                  onClick={handleStageTap}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-[#351080] px-4 py-2 text-[13.5px] font-bold text-white transition-colors hover:bg-[#290C66]"
                >
                  <span>Lanjut</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {phase === "choices" && (
              <div className="mt-2.5">
                <div
                  data-testid="intent-menu-grid"
                  className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                >
                  {MASCOT_INTENT_MENUS.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`intent-card-${item.id}`}
                      onClick={() => handleSelectMenu(item)}
                      style={{ animationDelay: `${0.03 + idx * 0.05}s` }}
                      className="lp-intro-choice group flex min-h-[48px] items-center gap-2.5 rounded-xl bg-[#F7F5F0] px-3.5 py-2 text-left transition-all hover:bg-white lp-ring hover:ring-2 hover:ring-[#351080]"
                    >
                      <span className="w-5 shrink-0 font-display text-[13.5px] font-bold text-[#8C621C] group-hover:text-[#351080]">
                        {idx + 1}.
                      </span>
                      <span className="flex-1 text-[13.5px] font-bold leading-snug text-[#152038] sm:text-[14px]">
                        {item.introLabel || item.title}
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#351080] transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#152038]/10 pt-2 text-[12px]">
                  <span className="text-[#475569]">
                    <a
                      href="/tentang-kami"
                      onClick={(e) => openCorporatePage("profil", e)}
                      className="font-bold text-[#351080] hover:underline"
                    >
                      Tentang PT KEN
                    </a>
                    {" · "}
                    <a
                      href="/panduan"
                      onClick={(e) => openCorporatePage("edukasi", e)}
                      className="font-bold text-[#351080] hover:underline"
                    >
                      Panduan
                    </a>
                    {" · "}
                    <a
                      href="/cabang"
                      onClick={(e) => openCorporatePage("cabang", e)}
                      className="font-bold text-[#351080] hover:underline"
                    >
                      Cabang
                    </a>
                    {" · "}
                    <a
                      href="#ringkasan-layanan"
                      className="font-semibold text-[#475569] hover:text-[#351080] hover:underline"
                    >
                      Ringkasan ↓
                    </a>
                  </span>

                  <button
                    type="button"
                    data-testid="switch-full-calculator"
                    onClick={() => handleSelectMenu(MASCOT_INTENT_MENUS[0])}
                    className="inline-flex min-h-[32px] items-center font-bold text-[#046C4E] hover:underline"
                  >
                    Mulai Hitung Sekarang →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================================================================
           MODE B: PENDAMPINGAN INTERAKTIF (1 IMG MASKOT BEBAS GHOSTING)
           ================================================================== */
        <div className="relative z-10 mx-auto flex w-full max-w-[1160px] flex-1 items-start px-3 pt-1 sm:px-8 lg:items-end">
          <div className="grid w-full grid-cols-1 items-end gap-0 lg:grid-cols-12 lg:gap-8">
            <div
              data-testid="welcome-lobby-stage"
              className="pointer-events-none relative z-10 -mb-8 flex flex-col items-center justify-end lg:col-span-5 lg:mb-0"
            >
              {/* Siluet Logo Aplikasi Resmi di Belakang Maskot */}
              <img
                src={SITE_CONTENT.brand.logoSilhouette}
                alt=""
                aria-hidden="true"
                data-testid="logo-backdrop-silhouette"
                className="pointer-events-none absolute left-1/2 top-1/2 z-0 w-[210px] -translate-x-1/2 -translate-y-1/2 select-none object-contain opacity-[0.07] sm:w-[250px] lg:w-[400px]"
              />

              <div className="relative z-10 h-[250px] sm:h-[280px] lg:h-[78dvh] lg:max-h-[640px]">
                <img
                  key={usePointingPose ? "mode-b-point" : "mode-b-greet"}
                  src={usePointingPose ? GAME_INTRO_CONFIG.posePointing : GAME_INTRO_CONFIG.poseGreeting}
                  alt={
                    usePointingPose
                      ? "Peni — Pendamping Layanan Pensiunan memandu langkah Bapak dan Ibu"
                      : "Peni — Pendamping Layanan Pensiunan menyambut Bapak dan Ibu"
                  }
                  data-testid="mascot-pose-img"
                  className="lp-fade-in h-full w-auto max-w-none object-contain object-bottom drop-shadow-[0_18px_32px_rgba(21,32,56,0.12)]"
                />
              </div>
            </div>

            {/* KOLOM KANAN (7 COLS): PANEL LANGKAH BERSIH + INDIKATOR PROGRES KUNINGAN */}
            <div className="relative z-20 pb-4 sm:pb-6 lg:col-span-7 lg:self-center lg:pb-10">
              <div
                data-testid="intro-dialog"
                className="lp-intro-dialog-up rounded-[20px] bg-white p-5 shadow-[0_18px_44px_-18px_rgba(21,32,56,0.16)] lp-ring-strong sm:p-7"
              >
                {wizardStepNumber > 0 && (
                  <div className="mb-3.5 flex gap-1.5" aria-hidden="true">
                    {[1, 2, 3].map((step) => (
                      <span
                        key={step}
                        className={`h-[3px] flex-1 rounded-full transition-colors duration-300 ${
                          step < wizardStepNumber
                            ? "bg-[#B68938]"
                            : step === wizardStepNumber
                              ? "bg-[#351080]"
                              : "bg-[#152038]/12"
                        }`}
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#152038]/10 pb-3.5">
                  <div
                    data-testid="voice-status-pill"
                    className="text-[12.5px] font-bold text-[#351080]"
                  >
                    {submitSuccess
                      ? "Nomor Antrean Cabang"
                      : phase === "ask-profile"
                        ? "Langkah 1 dari 3 • Gaji & Usia"
                        : phase === "ask-loan"
                          ? "Langkah 2 dari 3 • Jumlah Dana"
                          : phase === "result"
                            ? "Langkah 3 dari 3 • Hasil Hitungan"
                            : phase === "branch-picker"
                              ? "Pilih Kota Cabang Terdekat"
                              : "Kirim ke Petugas Cabang"}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetToChoices}
                    data-testid="touch-mascot-start"
                    className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#17223B]/75 hover:text-[#351080]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{isOverlayOnSeoRoute ? "Kembali ke Halaman" : "Menu Awal"}</span>
                  </button>
                </div>

                <p
                  data-testid="mascot-speech-text"
                  className="mt-3.5 font-display text-[16px] font-semibold leading-[1.45] text-[#17223B] sm:text-[17.5px]"
                >
                  {companionSpeech}
                </p>

                {/* KONTEN LANGKAH 1: GAJI & USIA */}
                {phase === "ask-profile" && (
                  <div data-testid="guided-wizard-panel" className="mt-4 space-y-4">
                    {profileWarning && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[13px] font-semibold text-amber-900"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{profileWarning}</span>
                      </div>
                    )}

                    <div>
                      <div className="text-[13px] font-bold text-[#17223B]/75">
                        1. Status Bapak/Ibu Saat Ini
                      </div>
                      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {pensionStatusOptions.map((opt) => {
                          const active = pensionStatus === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              data-testid={`calc-status-${opt.value}`}
                              onClick={() => onStatusSelect(opt)}
                              className={`h-11 rounded-xl px-3 text-[13.5px] font-bold transition-colors ${
                                active
                                  ? "bg-[#351080] text-white"
                                  : "bg-[#F6F5F2] text-[#17223B] hover:bg-[#EDE9F8] lp-ring"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                      <div className="sm:col-span-7">
                        <label
                          htmlFor="calc-salary"
                          className="block text-[13px] font-bold text-[#17223B]/75"
                        >
                          2. Uang Pensiun / Gaji per Bulan
                        </label>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {salaryPresets.map((p) => (
                            <button
                              key={p.value}
                              type="button"
                              onClick={() => {
                                setProfileWarning("");
                                onSalaryPreset(p.value);
                              }}
                              className={`h-9 rounded-lg text-[12.5px] font-bold transition-colors ${
                                salary === p.value
                                  ? "bg-[#351080] text-white"
                                  : "bg-[#F6F5F2] text-[#17223B] lp-ring hover:bg-[#EDE9F8]"
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <div className="mt-2 flex h-11 items-center overflow-hidden rounded-xl bg-[#F6F5F2] lp-ring focus-within:bg-white focus-within:ring-2 focus-within:ring-[#351080]">
                          <span className="pl-3.5 pr-2 text-[14px] font-bold text-[#475569]">
                            Rp
                          </span>
                          <input
                            id="calc-salary"
                            data-testid="calc-input-salary"
                            type="text"
                            inputMode="numeric"
                            value={salaryInputText}
                            onChange={(e) => {
                              setProfileWarning("");
                              onSalaryTextChange(e.target.value);
                            }}
                            placeholder="4.500.000"
                            className="h-full w-full bg-transparent pr-3 text-[17px] font-extrabold text-[#17223B] tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-5">
                        <label
                          htmlFor="calc-age"
                          className="block text-[13px] font-bold text-[#17223B]/75"
                        >
                          3. Usia Bapak/Ibu ({PUBLIC_CALCULATOR_CONFIG.minAge}–
                          {PUBLIC_CALCULATOR_CONFIG.maxAge} Thn)
                        </label>
                        <div className="mt-1.5 flex h-12 items-center overflow-hidden rounded-xl bg-[#F6F5F2] lp-ring">
                          <button
                            type="button"
                            aria-label="Kurangi usia"
                            onClick={() => onAgeStep(age - 1)}
                            className="flex h-full w-12 items-center justify-center text-[#17223B] hover:bg-[#EDE9F8]"
                          >
                            <Minus className="h-5 w-5" />
                          </button>
                          <input
                            id="calc-age"
                            data-testid="calc-input-age"
                            type="text"
                            inputMode="numeric"
                            value={ageInputText}
                            onChange={(e) => onAgeInputChange(e.target.value)}
                            onBlur={onAgeBlur}
                            className="h-full w-full bg-white text-center text-[19px] font-extrabold text-[#17223B] tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Tambah usia"
                            onClick={() => onAgeStep(age + 1)}
                            className="flex h-full w-12 items-center justify-center text-[#17223B] hover:bg-[#EDE9F8]"
                          >
                            <Plus className="h-5 w-5" />
                          </button>
                        </div>
                        <div className="mt-1.5 text-[12px] text-[#475569]">
                          Maks. lama cicilan: <strong>{maxAllowedTenorYears} tahun</strong>
                        </div>
                        {estimate.isSeniorSpecialScheme && (
                          <div className="mt-1 text-[11.5px] font-medium text-[#351080]">
                            Usia di atas {PUBLIC_CALCULATOR_CONFIG.seniorAdvisoryAge} thn: cabang
                            siap mencarikan skema khusus senior.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* INPUT KHUSUS PRAPENSIUN: TANGGAL PENSIUN (TMT PENSIUN) */}
                    {pensionStatus === "Prapensiun" && (
                      <div
                        data-testid="prapen-tmt-box"
                        className="space-y-2.5 rounded-xl bg-[#F6F5F2] p-3.5 lp-ring"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label
                            htmlFor="calc-retirement-date"
                            className="text-[13px] font-bold text-[#17223B]"
                          >
                            4. Perkiraan Tanggal Pensiun (TMT Pensiun)
                          </label>
                          {prapenAnalysis?.valid && prapenAnalysis.monthsToRetirement > 0 && (
                            <span
                              data-testid="prapen-remaining-badge"
                              className="rounded-md bg-[#046C4E]/12 px-2 py-0.5 text-[11.5px] font-bold text-[#046C4E]"
                            >
                              Sisa Dinas: {prapenAnalysis.remainingLabel}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <input
                              id="calc-retirement-date"
                              data-testid="calc-input-retirement-date"
                              type="date"
                              value={retirementDate}
                              onChange={(e) => {
                                setProfileWarning("");
                                onRetirementDateChange(e.target.value);
                              }}
                              className="h-10 w-full rounded-lg bg-white px-3 text-[14px] font-bold text-[#17223B] lp-ring focus:outline-none focus:ring-2 focus:ring-[#351080]"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 sm:col-span-7 sm:grid-cols-4">
                            {[1, 2, 3, 5].map((yr) => (
                              <button
                                key={yr}
                                type="button"
                                data-testid={`prapen-quick-${yr}y`}
                                onClick={() => {
                                  setProfileWarning("");
                                  onRetirementQuickYears(yr);
                                }}
                                className="h-10 rounded-lg bg-white px-2 text-[12px] font-bold text-[#17223B] lp-ring transition-colors hover:bg-[#351080] hover:text-white"
                              >
                                {yr} Thn Lagi
                              </button>
                            ))}
                          </div>
                        </div>

                        {prapenAnalysis && (
                          <div
                            data-testid="prapen-analysis-note"
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-[12px] leading-[1.5] ${
                              prapenAnalysis.status === "already_retired" ||
                              prapenAnalysis.status === "over_limit"
                                ? "border border-amber-300 bg-amber-50 text-amber-950"
                                : "bg-white text-[#17223B]/80 lp-ring"
                            }`}
                          >
                            <span>
                              <strong className="text-[#351080]">{prapenAnalysis.badge}:</strong>{" "}
                              {prapenAnalysis.detail}
                            </span>
                            {prapenAnalysis.status === "already_retired" && (
                              <button
                                type="button"
                                onClick={() => onStatusSelect(pensionStatusOptions[0])}
                                className="rounded-md bg-[#351080] px-2.5 py-1 text-[11.5px] font-bold text-white"
                              >
                                Pindah ke Sudah Pensiun
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={handleResetToChoices}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#F6F5F2] px-4 py-2.5 text-[14px] font-bold text-[#17223B] lp-ring"
                      >
                        <ArrowLeft className="h-4 w-4 shrink-0" />
                        <span>Ganti Keperluan</span>
                      </button>

                      <button
                        type="button"
                        data-testid="guided-next-step-1"
                        onClick={handleAdvanceToLoan}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#351080] px-5 py-2.5 text-[15px] font-bold text-white hover:bg-[#290C66]"
                      >
                        <span>Lanjut Pilih Jumlah Dana</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}

                {/* KONTEN LANGKAH 2: DANA & LAMA CICILAN */}
                {phase === "ask-loan" && (
                  <div data-testid="guided-wizard-panel" className="mt-4 space-y-4">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[13.5px] font-bold text-[#17223B]/80">
                          1. Berapa Dana yang Bapak/Ibu Butuhkan?
                        </span>
                        <span
                          data-testid="calc-plafond-display"
                          className="font-display text-[22px] font-extrabold text-[#351080] tabular-nums"
                        >
                          {formatRupiah(plafond)}
                        </span>
                      </div>

                      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {plafondQuickChips.map((chip) => (
                          <button
                            key={chip.value}
                            type="button"
                            onClick={() => onPlafondChange(chip.value)}
                            className={`h-10 rounded-xl text-[13px] font-bold transition-colors ${
                              plafond === chip.value
                                ? "bg-[#351080] text-white"
                                : "bg-[#F6F5F2] text-[#17223B] lp-ring hover:bg-[#EDE9F8]"
                            }`}
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>

                      <div className="mt-2.5 flex items-center gap-2.5">
                        <button
                          type="button"
                          aria-label="Kurangi dana"
                          onClick={() =>
                            onPlafondChange(plafond - PUBLIC_CALCULATOR_CONFIG.plafondStep)
                          }
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F5F2] text-[#17223B] lp-ring"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          id="calc-plafond"
                          data-testid="calc-slider-plafond"
                          type="range"
                          min={PUBLIC_CALCULATOR_CONFIG.minPlafond}
                          max={PUBLIC_CALCULATOR_CONFIG.maxPlafond}
                          step={PUBLIC_CALCULATOR_CONFIG.plafondStep}
                          value={plafond}
                          onChange={(e) => onPlafondChange(Number(e.target.value))}
                          className="lp-slider"
                        />
                        <button
                          type="button"
                          aria-label="Tambah dana"
                          onClick={() =>
                            onPlafondChange(plafond + PUBLIC_CALCULATOR_CONFIG.plafondStep)
                          }
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F5F2] text-[#17223B] lp-ring"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-[#17223B]/10 pt-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[13.5px] font-bold text-[#17223B]/80">
                          2. Ingin Dicicil Berapa Lama?
                        </span>
                        <span
                          data-testid="calc-tenor-display"
                          className="font-display text-[19px] font-extrabold text-[#17223B] tabular-nums"
                        >
                          {effectiveTenorYears} Tahun ({effectiveTenorMonths} bln)
                        </span>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {tenorQuickChips.map((yr) => {
                          const disabled = yr > maxAllowedTenorYears;
                          return (
                            <button
                              key={yr}
                              type="button"
                              disabled={disabled}
                              onClick={() => onTenorChange(yr)}
                              className={`h-10 rounded-xl text-[13px] font-bold transition-colors ${
                                disabled
                                  ? "cursor-not-allowed bg-slate-100 text-slate-500"
                                  : effectiveTenorYears === yr
                                    ? "bg-[#351080] text-white"
                                    : "bg-[#F6F5F2] text-[#17223B] lp-ring hover:bg-[#EDE9F8]"
                              }`}
                            >
                              {yr} Thn
                            </button>
                          );
                        })}
                      </div>

                      <input
                        id="calc-tenor"
                        data-testid="calc-slider-tenor"
                        type="range"
                        min={1}
                        max={maxAllowedTenorYears}
                        step={1}
                        value={effectiveTenorYears}
                        onChange={(e) => onTenorChange(Number(e.target.value))}
                        className="lp-slider mt-2.5"
                      />
                    </div>

                    {/* INPUT OPSIONAL KHUSUS TAKE OVER: CICILAN LAMA PER BULAN */}
                    {selectedGoalId === "takeover" && (
                      <div className="border-t border-[#17223B]/10 pt-3.5">
                        <label
                          htmlFor="calc-old-installment"
                          className="block text-[13px] font-bold text-[#17223B]/80"
                        >
                          3. Perkiraan Cicilan Pinjaman Lama / Bulan (Opsional)
                        </label>
                        <div className="mt-1.5 flex h-11 items-center overflow-hidden rounded-xl bg-[#F6F5F2] lp-ring focus-within:bg-white focus-within:ring-2 focus-within:ring-[#351080]">
                          <span className="pl-3.5 pr-2 text-[14px] font-bold text-[#475569]">
                            Rp
                          </span>
                          <input
                            id="calc-old-installment"
                            data-testid="calc-input-old-installment"
                            type="text"
                            inputMode="numeric"
                            value={oldInstallmentText}
                            onChange={(e) => onOldInstallmentTextChange(e.target.value)}
                            placeholder="Contoh: 3.000.000 (boleh dikosongkan)"
                            className="h-full w-full bg-transparent pr-3 text-[15.5px] font-bold text-[#17223B] tabular-nums focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          setPhase("ask-profile");
                          pushHistoryView("ask-profile", null, null, null);
                        }}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#F6F5F2] px-4 py-2.5 text-[14px] font-bold text-[#17223B] lp-ring"
                      >
                        <ArrowLeft className="h-4 w-4 shrink-0" />
                        <span>Ubah Gaji/Usia</span>
                      </button>

                      <button
                        type="button"
                        data-testid="guided-next-step-2"
                        onClick={() => {
                          setPhase("result");
                          pushHistoryView("result", null, null, null);
                        }}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#046C4E] px-5 py-2.5 text-[15px] font-bold text-white hover:bg-[#03543F]"
                      >
                        <span>Lihat Hasil Hitungan Saya</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                )}

                {/* KONTEN LANGKAH 3: HASIL HITUNGAN */}
                {phase === "result" && (
                  <div data-testid="calc-result-box" className="mt-4 space-y-4">
                    {!estimate.isWithinSafeRatio && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-950">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <span>
                            Cicilan melebihi batas nyaman 70% gaji. Rekomendasi aman:{" "}
                            <strong>
                              {formatRupiahCompact(estimate.safeSuggestedPlafond)} (
                              {maxAllowedTenorYears} Thn)
                            </strong>
                            .
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid="apply-safe-suggestion-btn"
                          onClick={onApplySafeSuggestion}
                          className="rounded-lg bg-[#351080] px-3 py-1.5 text-[12px] font-bold text-white hover:bg-[#290C66]"
                        >
                          Sesuaikan ke Cicilan Aman
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 border-y border-[#17223B]/12 py-4 sm:grid-cols-2">
                      <div>
                        <div className="text-[12.5px] font-semibold text-[#17223B]/65">
                          Sisa Uang Pensiun di Tangan / Bulan
                        </div>
                        <div
                          data-testid="calc-remaining-salary"
                          className="mt-1 font-display text-[26px] font-extrabold text-[#046C4E] tabular-nums"
                        >
                          ± {formatRupiah(estimate.remainingSalary)}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#475569]">
                          Tetap utuh untuk kebutuhan sehari-hari
                        </div>
                      </div>

                      <div className="sm:border-l sm:border-[#17223B]/12 sm:pl-5">
                        <div className="text-[12.5px] font-semibold text-[#17223B]/65">
                          Perkiraan Cicilan / Bulan
                        </div>
                        <div
                          data-testid="calc-installment-range"
                          className="mt-1 font-display text-[21px] font-extrabold text-[#17223B] tabular-nums"
                        >
                          {formatRupiah(estimate.installmentLow)} –{" "}
                          {formatRupiah(estimate.installmentHigh)}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#475569]">
                          Dana {formatRupiahCompact(plafond)} • {effectiveTenorYears} Tahun • Usia
                          saat lunas: <strong>{estimate.ageAtMaturity} thn</strong>
                        </div>
                      </div>
                    </div>

                    {/* Ringkasan Pembagian Tenor Prapensiun (Masa Dinas Aktif vs Masa Pensiun) */}
                    {pensionStatus === "Prapensiun" &&
                      prapenAnalysis?.valid &&
                      prapenAnalysis.monthsToRetirement > 0 && (
                        <div
                          data-testid="prapen-result-split"
                          className="rounded-xl bg-[#F6F5F2] px-3.5 py-2.5 text-[12.5px] leading-[1.55] text-[#17223B]/80 lp-ring"
                        >
                          <div className="font-bold text-[#351080]">
                            Rencana Prapensiun • TMT {prapenAnalysis.formattedDate}
                          </div>
                          <div className="mt-0.5">
                            Pembagian tenor {effectiveTenorYears} tahun:{" "}
                            <strong>
                              {formatMonthsHuman(prapenAnalysis.activeTenorMonths)} masa dinas aktif
                            </strong>
                            {prapenAnalysis.pensionTenorMonths > 0
                              ? ` + ${formatMonthsHuman(prapenAnalysis.pensionTenorMonths)} setelah pensiun.`
                              : " (lunas sebelum masa pensiun)."}
                          </div>
                        </div>
                      )}

                    {/* Ringkasan Perkiraan Penghematan Take Over */}
                    {selectedGoalId === "takeover" && estimate.estimatedMonthlySaving > 0 && (
                      <div
                        data-testid="takeover-saving-box"
                        className="rounded-xl border border-[#046C4E]/25 bg-[#046C4E]/8 px-3.5 py-2.5 text-[13px] font-semibold text-[#03543F]"
                      >
                        Perkiraan cicilan lebih ringan ±{" "}
                        <strong>{formatRupiah(estimate.estimatedMonthlySaving)}/bulan</strong>{" "}
                        dibanding cicilan lama Bapak/Ibu.
                      </div>
                    )}

                    <div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E2E6F0]">
                        <div
                          style={{ width: `${estimate.walletRemainingBarPct}%` }}
                          className="bg-[#046C4E] transition-all duration-500"
                        />
                        <div
                          style={{ width: `${100 - estimate.walletRemainingBarPct}%` }}
                          className="bg-[#351080] transition-all duration-500"
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[12px] font-semibold">
                        <span className="text-[#046C4E]">
                          Sisa Gaji di Tangan ({estimate.remainingRatioPct}%)
                        </span>
                        <span className="text-[#351080]">
                          Perkiraan Cicilan ({estimate.ratioPct}%)
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1 text-[12px] leading-[1.55] text-[#475569]">
                      <p>
                        *Angka di atas adalah estimasi awal dan bukan persetujuan kredit mengikat.
                        Rincian uang terima bersih dihitung tertulis oleh petugas cabang sesuai Bank
                        Mitra.
                      </p>
                      <button
                        type="button"
                        data-testid="result-read-education-link"
                        onClick={(e) => openCorporatePage("edukasi", e, "plafon-vs-terima-bersih")}
                        className="font-semibold text-[#351080] hover:underline"
                      >
                        Ingin tahu beda Plafon &amp; Uang Terima Bersih? Baca panduan singkat →
                      </button>
                    </div>

                    <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => {
                          setPhase("ask-loan");
                          pushHistoryView("ask-loan", null, null, null);
                        }}
                        className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#F6F5F2] px-4 text-[14px] font-bold text-[#17223B] lp-ring"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Ubah Angka</span>
                      </button>

                      <button
                        type="button"
                        data-testid="open-lead-form-btn"
                        onClick={() => handleOpenLeadStep(null, "simulasi")}
                        className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#046C4E] px-5 py-2.5 text-[15px] font-bold text-white hover:bg-[#03543F]"
                      >
                        <span>Minta Petugas Hitungkan Terima Bersih (Gratis)</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex justify-center border-t border-[#17223B]/10 pt-2.5">
                      <a
                        href={familyShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="share-family-wa-btn"
                        className="text-[13px] font-bold text-[#351080] hover:underline"
                      >
                        Bagikan Ringkasan Hitungan Ini ke WA Anak / Keluarga →
                      </a>
                    </div>
                  </div>
                )}

                {/* KONTEN MENU 04: CEK KANTOR CABANG & KONFIRMASI WILAYAH (TANPA LOMPATAN TINGGI KARTU) */}
                {phase === "branch-picker" && (
                  <div data-testid="branch-picker-panel" className="mt-4 space-y-3.5">
                    {selectedBranchInfo ? (
                      <div
                        data-testid="branch-detail-card"
                        className="lp-fade-in space-y-3.5 rounded-2xl bg-[#F6F5F2] p-4 lp-ring sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[12px] font-semibold text-[#046C4E]">
                            Kantor Cabang Resmi Aktif
                          </span>
                          <span className="text-[12px] font-bold text-[#351080]">
                            {selectedBranchInfo.kanwilCode} • {selectedBranchInfo.kanwilName}
                          </span>
                        </div>

                        <div>
                          <h3 className="font-display text-[21px] font-bold text-[#17223B] sm:text-[23px]">
                            {selectedBranchInfo.label}
                          </h3>
                          <p className="mt-1 text-[13.5px] leading-[1.6] text-[#17223B]/75">
                            <strong className="text-[#17223B]">Cakupan Wilayah Layanan:</strong>{" "}
                            {selectedBranchInfo.coverage}.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 border-y border-[#17223B]/10 py-3 text-[12.5px] sm:grid-cols-2">
                          <div>
                            <span className="font-bold text-[#17223B]">Standar Layanan:</span>{" "}
                            <span className="text-[#17223B]/75">
                              Pendampingan Tatap Muka &amp; Hitung Terima Bersih Gratis (Rp 0)
                            </span>
                          </div>
                          <div>
                            <span className="font-bold text-[#17223B]">Jam Operasional:</span>{" "}
                            <span className="text-[#17223B]/75">
                              {SITE_CONTENT.contact.operationalHours}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            data-testid="branch-consult-cta"
                            onClick={() =>
                              handleOpenLeadStep(selectedBranchInfo.city, "konsultasi-cabang")
                            }
                            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#046C4E] px-4 py-2 text-[14px] font-bold text-white transition-colors hover:bg-[#03543F]"
                          >
                            <span>
                              Minta Petugas {selectedBranchInfo.label} Menghubungi Saya
                            </span>
                            <ArrowRight className="h-4 w-4 shrink-0" />
                          </button>

                          <button
                            type="button"
                            data-testid="branch-simulate-cta"
                            onClick={() => {
                              setInquiryMode("simulasi");
                              setCity(selectedBranchInfo.city);
                              setPhase("ask-profile");
                              pushHistoryView("ask-profile", null, selectedBranchInfo.city, null);
                              playClip(GAME_INTRO_CONFIG.voiceClips.profile);
                            }}
                            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#351080] px-4 py-2 text-[13.5px] font-bold text-white transition-colors hover:bg-[#290C66]"
                          >
                            <span>Hitung Simulasi Dulu</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            data-testid="branch-back-to-list"
                            onClick={() => {
                              setSelectedBranchCity(null);
                              pushHistoryView("branch-picker", null, null, null);
                            }}
                            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#351080] hover:underline"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Pilih Kota atau Wilayah Lain</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => openCorporatePage("profil", e)}
                            className="text-[12.5px] font-semibold text-[#17223B]/65 hover:text-[#351080] hover:underline"
                          >
                            Lihat Daftar Lengkap 7 Kanwil →
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Kotak Pencarian Kota/Kabupaten (Mendukung Alias Kabupaten seperti Simalungun, Depok, Sidoarjo) */}
                        <div>
                          <input
                            type="text"
                            data-testid="branch-search-input"
                            value={branchSearch}
                            onChange={(e) => setBranchSearch(e.target.value)}
                            placeholder="Cari kota / kabupaten (contoh: Medan, Simalungun, Bandung)..."
                            className="h-10 w-full rounded-xl bg-[#F6F5F2] px-3.5 text-[13.5px] font-semibold text-[#17223B] placeholder:text-[#475569] lp-ring focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#351080]"
                          />
                        </div>

                        {/* Pil 7 Wilayah Kanwil — Menjaga Tinggi Kartu Tetap Stabil Tanpa Melompat */}
                        {!branchSearch.trim() && (
                          <div
                            data-testid="branch-kanwil-tabs"
                            className="flex flex-wrap gap-1.5"
                          >
                            {SITE_CONTENT.kanwilList.map((kw) => {
                              const active = activeKanwilCode === kw.code;
                              return (
                                <button
                                  key={kw.code}
                                  type="button"
                                  data-testid={`kanwil-tab-${kw.code}`}
                                  onClick={() => setActiveKanwilCode(kw.code)}
                                  className={`rounded-lg px-2.5 py-1.5 text-[12px] font-bold transition-colors ${
                                    active
                                      ? "bg-[#351080] text-white"
                                      : "bg-[#F6F5F2] text-[#17223B]/80 hover:bg-[#EDE9F8] lp-ring"
                                  }`}
                                >
                                  {KANWIL_SHORT_LABELS[kw.code] || kw.name}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Daftar Cabang pada Wilayah Aktif / Hasil Pencarian — Nama Utuh Tanpa Truncate & Tanpa Scrollbar Dalam Saat Mode Wilayah */}
                        {filteredBranchItems.length > 0 ? (
                          <div
                            className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${
                              branchSearch.trim() ? "max-h-[260px] overflow-y-auto pr-0.5" : ""
                            }`}
                          >
                            {filteredBranchItems.map((item) => (
                              <button
                                key={item.city}
                                type="button"
                                data-testid={`branch-city-btn-${item.city}`}
                                onClick={() => {
                                  setSelectedBranchCity(item.city);
                                  pushHistoryView("branch-picker", null, item.city, null);
                                }}
                                className="group flex flex-col items-start rounded-xl bg-[#F6F5F2] px-3.5 py-2.5 text-left transition-colors hover:bg-white lp-ring hover:ring-2 hover:ring-[#351080]"
                              >
                                <div className="flex w-full items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-display text-[14px] font-bold text-[#17223B] group-hover:text-[#351080]">
                                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#046C4E]" />
                                    <span>{item.label}</span>
                                  </span>
                                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#351080] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                                </div>
                                <span className="mt-0.5 line-clamp-1 pl-5 text-[11.5px] text-[#17223B]/65">
                                  {item.coverage}
                                </span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-xl bg-[#F6F5F2] p-4 text-[13px] text-[#17223B]/75 lp-ring">
                            Kota <strong>&ldquo;{branchSearch}&rdquo;</strong> belum ditemukan di
                            filter cepat. Bapak/Ibu tetap dapat melanjutkan konsultasi dan petugas
                            wilayah terdekat kami akan membantu.
                            <div className="mt-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenLeadStep(
                                    branchSearch.trim().toUpperCase(),
                                    "konsultasi-cabang"
                                  )
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#351080] px-3.5 text-[12.5px] font-bold text-white"
                              >
                                <span>Konsultasi untuk Wilayah {branchSearch.trim()}</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#17223B]/10 pt-3">
                          <button
                            type="button"
                            onClick={handleResetToChoices}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F6F5F2] px-3.5 text-[13px] font-bold text-[#17223B] lp-ring"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Kembali</span>
                          </button>

                          <span className="text-[12px] font-semibold text-[#475569]">
                            7 Wilayah • Kantor Pusat &amp; 29 Cabang Kota
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* KONTEN LANGKAH 4: FORM KONTAK & TIKET ANTREAN */}
                {phase === "lead-form" && (
                  <div className="mt-4">
                    {submitSuccess ? (
                      <div
                        data-testid="public-lead-success"
                        className="space-y-4 border-t border-[#17223B]/10 pt-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#046C4E] px-4 py-3 text-white">
                          <span className="font-display text-[14px] font-bold">
                            Nomor Antrean Cabang
                          </span>
                          <span className="rounded-md bg-white/20 px-3 py-0.5 text-[13px] font-bold tabular-nums">
                            No. {submitSuccess.queueNo}
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#046C4E]" />
                          <div>
                            <div className="font-display text-[18px] font-bold text-[#17223B]">
                              Terima kasih, Bapak/Ibu {submitSuccess.visitorName}
                            </div>
                            <p className="mt-0.5 text-[14px] leading-[1.6] text-[#17223B]/75">
                              {submitSuccess.advisorName ? (
                                <>
                                  Permohonan Bapak/Ibu sudah diteruskan langsung ke Konsultan Pendamping Resmi{" "}
                                  <strong className="text-[#351080]">{submitSuccess.advisorName}</strong>
                                  {submitSuccess.advisorBranch ? (
                                    <>
                                      {" "}
                                      (Cabang <strong className="text-[#351080]">{submitSuccess.advisorBranch}</strong>)
                                    </>
                                  ) : null}
                                  . Konsultan kami akan segera menghubungi Bapak/Ibu.
                                </>
                              ) : (
                                <>
                                  Permohonan Anda sudah masuk ke{" "}
                                  <strong className="text-[#351080]">
                                    {submitSuccess.city === "PUSAT JAKARTA"
                                      ? "KANTOR PUSAT JAKARTA"
                                      : `CABANG ${submitSuccess.city}`}
                                  </strong>
                                  . Petugas kami akan segera menghubungi Bapak/Ibu.
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={(e) => openCorporatePage("profil", e)}
                            className="text-[13px] font-bold text-[#351080] hover:underline"
                          >
                            Lihat Profil Perusahaan →
                          </button>

                          <button
                            type="button"
                            onClick={handleResetToChoices}
                            className="inline-flex h-11 items-center rounded-xl bg-[#351080] px-5 text-[14px] font-bold text-white hover:bg-[#290C66]"
                          >
                            Selesai &amp; Kembali ke Menu Awal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form
                        onSubmit={onLeadSubmit}
                        noValidate
                        data-testid="public-lead-form"
                        className="space-y-3.5"
                      >
                        {referralAdvisor && (
                          <div
                            data-testid="public-referral-advisor-badge"
                            className="flex items-center justify-between gap-2 rounded-xl border border-[#046C4E]/30 bg-[#046C4E]/8 px-3.5 py-2.5 text-[13px] text-[#17223B]"
                          >
                            <div>
                              <span className="block text-[11.5px] font-semibold text-[#046C4E]">
                                Konsultan Pendamping Resmi Anda
                              </span>
                              <span className="font-bold text-[#17223B]">
                                {referralAdvisor.advisor_name}
                              </span>
                              {referralAdvisor.branch && (
                                <span className="text-[#475569]"> • Cabang {referralAdvisor.branch}</span>
                              )}
                            </div>
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#046C4E]" />
                          </div>
                        )}

                        {submitError && (
                          <div
                            role="alert"
                            data-testid="public-lead-error"
                            className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-[13.5px] font-semibold text-red-900"
                          >
                            {submitError}
                          </div>
                        )}

                        <div className="sr-only" aria-hidden="true">
                          <input
                            type="text"
                            name="company_website"
                            tabIndex={-1}
                            autoComplete="off"
                            value={companyWebsite}
                            onChange={(e) => setCompanyWebsite(e.target.value)}
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="lp-name"
                              className="block text-[13px] font-bold text-[#17223B]"
                            >
                              1. Nama Lengkap Bapak/Ibu *
                            </label>
                            <input
                              id="lp-name"
                              data-testid="input-name"
                              type="text"
                              required
                              maxLength={120}
                              placeholder="Contoh: H. Budi Santoso"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              className="mt-1 h-11 w-full rounded-xl bg-[#F6F5F2] px-3.5 text-[16px] font-semibold text-[#17223B] lp-ring focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#351080]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="lp-phone"
                              className="block text-[13px] font-bold text-[#17223B]"
                            >
                              2. Nomor HP / WhatsApp Aktif *
                            </label>
                            <input
                              id="lp-phone"
                              data-testid="input-phone"
                              type="tel"
                              required
                              maxLength={20}
                              placeholder="081234567890"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              className="mt-1 h-11 w-full rounded-xl bg-[#F6F5F2] px-3.5 text-[16px] font-semibold text-[#17223B] lp-ring focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#351080]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="lp-city"
                              className="block text-[13px] font-bold text-[#17223B]"
                            >
                              3. Kota Tempat Tinggal *
                            </label>
                            <input
                              id="lp-city"
                              data-testid="input-city"
                              type="text"
                              list="lp-companion-city-list"
                              required
                              maxLength={80}
                              placeholder="Ketik / pilih kota"
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              className="mt-1 h-11 w-full rounded-xl bg-[#F6F5F2] px-3.5 text-[16px] font-semibold text-[#17223B] lp-ring focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#351080]"
                            />
                            <datalist id="lp-companion-city-list">
                              {allCities.map((c) => (
                                <option key={c} value={c} />
                              ))}
                            </datalist>
                          </div>

                          <div>
                            <label
                              htmlFor="lp-institution"
                              className="block text-[13px] font-bold text-[#17223B]"
                            >
                              4. Instansi Pensiun
                            </label>
                            <select
                              id="lp-institution"
                              data-testid="select-institution"
                              value={institution}
                              onChange={(e) => setInstitution(e.target.value)}
                              className="mt-1 h-11 w-full rounded-xl bg-[#F6F5F2] px-3.5 text-[15px] font-semibold text-[#17223B] lp-ring focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#351080]"
                            >
                              <option value="TASPEN">PT TASPEN (ASN / PNS)</option>
                              <option value="ASABRI">PT ASABRI (TNI / Polri)</option>
                              <option value="PNS AKTIF">PNS / ASN Aktif (Prapensiun)</option>
                              <option value="BUMN">Dana Pensiun BUMN</option>
                              <option value="LAINNYA">Instansi Lainnya</option>
                            </select>
                          </div>
                        </div>

                        {turnstileSiteKey && (
                          <div>
                            <div ref={turnstileContainerRef} />
                          </div>
                        )}

                        <div className="rounded-xl border border-[#351080]/15 bg-[#F6F5F2] p-3">
                          <label
                            htmlFor="lp-pdp-consent"
                            className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[13px] leading-[1.5] text-[#17223B]"
                          >
                            <input
                              id="lp-pdp-consent"
                              data-testid="checkbox-pdp-consent"
                              type="checkbox"
                              checked={Boolean(pdpConsent)}
                              onChange={(e) => {
                                if (setPdpConsent) setPdpConsent(e.target.checked);
                                if (e.target.checked && submitError) setSubmitError("");
                              }}
                              required
                              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#351080]/40 accent-[#046C4E]"
                            />
                            <span>
                              Saya menyetujui pengolahan data kontak dan estimasi simulasi saya
                              untuk keperluan konsultasi oleh petugas cabang resmi sesuai{" "}
                              <button
                                type="button"
                                data-testid="open-pdp-modal-btn"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setShowPdpModal(true);
                                }}
                                className="inline p-0 text-left font-bold text-[#351080] underline decoration-[#351080]/50 underline-offset-2 hover:text-[#290C66]"
                              >
                                Pemberitahuan Privasi &amp; Pelindungan Data Pribadi (UU No. 27
                                Tahun 2022)
                              </button>
                              . *
                            </span>
                          </label>
                        </div>

                        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                isOverlayOnSeoRoute &&
                                inquiryMode === "konsultasi-cabang" &&
                                onClearCompanionOverride
                              ) {
                                onClearCompanionOverride();
                                return;
                              }
                              const prevPhase =
                                inquiryMode === "konsultasi-cabang" ? "branch-picker" : "result";
                              setPhase(prevPhase);
                              pushHistoryView(prevPhase, null, selectedBranchCity, null);
                            }}
                            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#F6F5F2] px-4 py-2.5 text-[14px] font-bold text-[#17223B] lp-ring"
                          >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Kembali</span>
                          </button>

                          <button
                            type="submit"
                            disabled={submitting}
                            data-testid="submit-public-lead"
                            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#046C4E] px-5 py-2.5 text-[15px] font-bold text-white hover:bg-[#03543F] disabled:opacity-60"
                          >
                            <span>
                              {submitting
                                ? "Mengirim ke Cabang..."
                                : "Kirim & Ambil Nomor Antrean Cabang"}
                            </span>
                            <ArrowRight className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="text-center text-[11.5px] text-[#475569]">
                          Gratis tanpa biaya di muka. Data pribadi dilindungi sesuai UU No. 27 Tahun
                          2022 (UU PDP) tanpa unggah KTP.
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showPdpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lp-pdp-modal-title"
          data-testid="pdp-privacy-modal"
          onClick={() => setShowPdpModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1527]/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[12px] font-semibold text-[#046C4E]">
                  Kepatuhan UU No. 27 Tahun 2022 (UU PDP)
                </p>
                <h2
                  id="lp-pdp-modal-title"
                  className="mt-0.5 font-display text-[17px] font-bold text-[#17223B]"
                >
                  Pemberitahuan Privasi &amp; Pelindungan Data Pribadi
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup Pemberitahuan Privasi"
                onClick={() => setShowPdpModal(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[13.5px] leading-[1.6] text-[#17223B]/85">
              <div>
                <h3 className="font-bold text-[#17223B]">1. Data yang Dikumpulkan &amp; Tujuan</h3>
                <p className="mt-0.5">
                  Layanan Pensiunan hanya mengumpulkan nama lengkap, nomor HP/WhatsApp, kota
                  domisili, status/instansi pensiun, dan estimasi simulasi untuk keperluan
                  menghubungi serta mendampingi konsultasi pembiayaan pensiun melalui petugas
                  cabang resmi terdekat.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[#17223B]">2. Pembatasan &amp; Keamanan Data</h3>
                <p className="mt-0.5">
                  Situs ini tidak meminta unggah foto KTP, SK Pensiun, PIN, maupun kode OTP. Data
                  Bapak/Ibu disimpan secara terbatas di sistem internal dan tidak diperjualbelikan
                  kepada pihak ketiga yang tidak berkepentingan.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-[#17223B]">3. Hak Subjek Data (UU PDP)</h3>
                <p className="mt-0.5">
                  Sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, Bapak/Ibu berhak
                  memperoleh kejelasan penggunaan data, memperbarui atau melengkapi data, menarik
                  kembali persetujuan, serta meminta penghentian pemrosesan atau penghapusan data
                  pribadi kapan saja melalui petugas cabang resmi kami.
                </p>
              </div>

              <div className="rounded-xl bg-[#F6F5F2] px-3.5 py-2 text-[12px] text-[#475569]">
                Versi Pemberitahuan Privasi: <strong className="text-[#17223B]">{pdpConsentVersion}</strong>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                data-testid="close-pdp-modal-btn"
                onClick={() => setShowPdpModal(false)}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-slate-100 px-4 text-[13.5px] font-bold text-[#17223B] hover:bg-slate-200"
              >
                Tutup
              </button>
              <button
                type="button"
                data-testid="accept-pdp-modal-btn"
                onClick={() => {
                  if (setPdpConsent) setPdpConsent(true);
                  if (submitError) setSubmitError("");
                  setShowPdpModal(false);
                }}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#046C4E] px-5 text-[13.5px] font-bold text-white hover:bg-[#03543F]"
              >
                Saya Mengerti &amp; Setuju
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
