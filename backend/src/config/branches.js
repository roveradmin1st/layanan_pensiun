// ============================================================================
// MASTER CABANG NASIONAL & NORMALISASI WILAYAH
// Standarisasi 7 Kanwil & Kantor Cabang Operasional Nasional Layanan Pensiunan
// ============================================================================

export const KANWIL_BRANCHES = [
  {
    code: "WIL-1",
    name: "Sumatera Bagian Utara (Sumbagut)",
    branches: ["MEDAN", "PEMATANGSIANTAR", "NIAS", "BANDA ACEH"]
  },
  {
    code: "WIL-2",
    name: "Sumatera Bagian Tengah & Selatan",
    branches: ["PEKANBARU", "PADANG", "PALEMBANG", "BANDAR LAMPUNG"]
  },
  {
    code: "WIL-3",
    name: "Jabodetabek & Banten",
    branches: ["PUSAT JAKARTA", "BOGOR", "TANGERANG", "BEKASI", "SERANG"]
  },
  {
    code: "WIL-4",
    name: "Jawa Barat",
    branches: ["BANDUNG", "CIREBON", "TASIKMALAYA", "SUKABUMI"]
  },
  {
    code: "WIL-5",
    name: "Jawa Tengah & D.I. Yogyakarta",
    branches: ["SEMARANG", "SOLO", "YOGYAKARTA", "PURWOKERTO"]
  },
  {
    code: "WIL-6",
    name: "Jawa Timur, Bali & Nusa Tenggara",
    branches: ["SURABAYA", "MALANG", "JEMBER", "DENPASAR", "MATARAM"]
  },
  {
    code: "WIL-7",
    name: "Kalimantan, Sulawesi & Indonesia Timur",
    branches: ["BALIKPAPAN", "BANJARMASIN", "MAKASSAR", "MANADO"]
  }
];

export const MASTER_BRANCHES = KANWIL_BRANCHES.flatMap((k) => k.branches);

// Daftar Kota / Kabupaten kanonikal di bawah cakupan masing-masing Kantor Cabang
export const BRANCH_CITIES = Object.freeze({
  "MEDAN": ["Medan", "Deli Serdang", "Binjai", "Karo", "Langkat", "Serdang Bedagai"],
  "PEMATANGSIANTAR": [
    "Pematangsiantar",
    "Simalungun",
    "Tebing Tinggi",
    "Batu Bara",
    "Indrapura",
    "Asahan",
    "Kisaran",
    "Toba",
    "Humbang Hasundutan",
    "Tapanuli Utara",
    "Tapanuli Tengah",
    "Tapanuli Selatan",
    "Padangsidimpuan",
    "Dairi",
    "Samosir"
  ],
  "NIAS": ["Gunungsitoli", "Nias", "Nias Selatan", "Nias Utara", "Nias Barat"],
  "BANDA ACEH": ["Banda Aceh", "Aceh Besar", "Lhokseumawe", "Langsa", "Aceh Barat", "Bireuen", "Pidie"],
  "PEKANBARU": ["Pekanbaru", "Dumai", "Kampar", "Siak", "Bengkalis", "Rokan Hulu", "Rokan Hilir"],
  "PADANG": ["Padang", "Bukittinggi", "Payakumbuh", "Solok", "Pariaman", "Agam", "Tanah Datar"],
  "PALEMBANG": ["Palembang", "Prabumulih", "Lubuklinggau", "Banyuasin", "Ogan Ilir", "Muara Enim"],
  "BANDAR LAMPUNG": ["Bandar Lampung", "Metro", "Lampung Selatan", "Lampung Tengah", "Lampung Timur", "Pringsewu"],
  "PUSAT JAKARTA": ["Jakarta Pusat", "Jakarta Selatan", "Jakarta Timur", "Jakarta Barat", "Jakarta Utara"],
  "BOGOR": ["Bogor", "Depok"],
  "TANGERANG": ["Tangerang", "Tangerang Selatan"],
  "BEKASI": ["Bekasi", "Cikarang"],
  "SERANG": ["Serang", "Cilegon", "Pandeglang", "Lebak"],
  "BANDUNG": ["Bandung", "Cimahi", "Bandung Barat", "Sumedang"],
  "CIREBON": ["Cirebon", "Indramayu", "Majalengka", "Kuningan"],
  "TASIKMALAYA": ["Tasikmalaya", "Garut", "Ciamis", "Banjar", "Pangandaran"],
  "SUKABUMI": ["Sukabumi", "Cianjur"],
  "SEMARANG": ["Semarang", "Salatiga", "Kendal", "Demak", "Kudus", "Pati", "Pekalongan", "Tegal"],
  "SOLO": ["Solo", "Sukoharjo", "Klaten", "Boyolali", "Karanganyar", "Sragen", "Wonogiri"],
  "YOGYAKARTA": ["Yogyakarta", "Sleman", "Bantul", "Kulon Progo", "Gunungkidul", "Magelang"],
  "PURWOKERTO": ["Purwokerto", "Banyumas", "Cilacap", "Purbalingga", "Banjarnegara", "Kebumen"],
  "SURABAYA": ["Surabaya", "Sidoarjo", "Gresik", "Mojokerto", "Lamongan", "Bangkalan"],
  "MALANG": ["Malang", "Batu", "Pasuruan", "Probolinggo", "Blitar", "Kediri"],
  "JEMBER": ["Jember", "Banyuwangi", "Lumajang", "Bondowoso", "Situbondo"],
  "DENPASAR": ["Denpasar", "Badung", "Gianyar", "Tabanan", "Buleleng", "Karangasem"],
  "MATARAM": ["Mataram", "Lombok Barat", "Lombok Tengah", "Lombok Timur", "Sumbawa", "Bima", "Kupang"],
  "BALIKPAPAN": ["Balikpapan", "Samarinda", "Kutai Kartanegara", "Bontang", "Penajam Paser Utara"],
  "BANJARMASIN": ["Banjarmasin", "Banjarbaru", "Martapura", "Barito Kuala", "Tanah Laut"],
  "MAKASSAR": ["Makassar", "Gowa", "Maros", "Parepare", "Bone", "Palopo", "Kendari"],
  "MANADO": ["Manado", "Minahasa", "Tomohon", "Bitung", "Gorontalo", "Palu", "Ambon", "Jayapura"]
});

// Peta sinonim/alias nama cabang & cakupan daerah
const BRANCH_ALIASES = {
  // WIL-1 (Sumbagut)
  "MEDAN": "MEDAN",
  "KOTA MEDAN": "MEDAN",
  "DELI SERDANG": "MEDAN",
  "BINJAI": "MEDAN",
  "KARO": "MEDAN",

  "PEMATANGSIANTAR": "PEMATANGSIANTAR",
  "PEMATNGSIANTAR": "PEMATANGSIANTAR",
  "BSI SIANTAR 2": "PEMATANGSIANTAR",
  "PEMATANG SIANTAR": "PEMATANGSIANTAR",
  "SIANTAR": "PEMATANGSIANTAR",
  "SIMALUNGUN": "PEMATANGSIANTAR",
  "KEMENAG SIMALUNGUN": "PEMATANGSIANTAR",
  "HUMBAHAS": "PEMATANGSIANTAR",
  "KEMENAG HUMBAHAS": "PEMATANGSIANTAR",
  "HUMBANG HASUNDUTAN": "PEMATANGSIANTAR",
  "INDRAPURA": "PEMATANGSIANTAR",
  "BATU BARA": "PEMATANGSIANTAR",
  "BATUBARA": "PEMATANGSIANTAR",
  "SUTOMO": "PEMATANGSIANTAR",
  "PERINTIS": "PEMATANGSIANTAR",
  "TOBA": "PEMATANGSIANTAR",
  "TAPANULI": "PEMATANGSIANTAR",
  "ASAHAN": "PEMATANGSIANTAR",
  "TEBING TINGGI": "PEMATANGSIANTAR",

  "NIAS": "NIAS",
  "GUNUNGSITOLI": "NIAS",
  "GUNUNG SITOLI": "NIAS",
  "NIAS SELATAN": "NIAS",
  "NIAS UTARA": "NIAS",
  "NIAS BARAT": "NIAS",

  "BANDA ACEH": "BANDA ACEH",
  "ACEH": "BANDA ACEH",
  "LHOKSEUMAWE": "BANDA ACEH",
  "ACEH BARAT": "BANDA ACEH",

  // WIL-2 (Sumbagtengsel)
  "PEKANBARU": "PEKANBARU",
  "DUMAI": "PEKANBARU",
  "KAMPAR": "PEKANBARU",
  "ROKAN": "PEKANBARU",

  "PADANG": "PADANG",
  "BUKITTINGGI": "PADANG",
  "AGAM": "PADANG",
  "SOLOK": "PADANG",

  "PALEMBANG": "PALEMBANG",
  "OGAN ILIR": "PALEMBANG",
  "BANYUASIN": "PALEMBANG",
  "PRABUMULIH": "PALEMBANG",

  "BANDAR LAMPUNG": "BANDAR LAMPUNG",
  "LAMPUNG": "BANDAR LAMPUNG",
  "METRO": "BANDAR LAMPUNG",
  "LAMPUNG SELATAN": "BANDAR LAMPUNG",

  // WIL-3 (Jabodetabek & Banten)
  "PUSAT": "PUSAT JAKARTA",
  "PUSAT JAKARTA": "PUSAT JAKARTA",
  "JAKARTA": "PUSAT JAKARTA",
  "JAKARTA PUSAT": "PUSAT JAKARTA",
  "JAKARTA SELATAN": "PUSAT JAKARTA",
  "JAKARTA TIMUR": "PUSAT JAKARTA",
  "JAKARTA BARAT": "PUSAT JAKARTA",
  "JAKARTA UTARA": "PUSAT JAKARTA",
  "DKI JAKARTA": "PUSAT JAKARTA",

  "BOGOR": "BOGOR",
  "KOTA BOGOR": "BOGOR",
  "KAB. BOGOR": "BOGOR",
  "DEPOK": "BOGOR",

  "TANGERANG": "TANGERANG",
  "KOTA TANGERANG": "TANGERANG",
  "TANGERANG SELATAN": "TANGERANG",
  "TANGSEL": "TANGERANG",

  "BEKASI": "BEKASI",
  "KOTA BEKASI": "BEKASI",
  "KAB. BEKASI": "BEKASI",

  "SERANG": "SERANG",
  "KOTA SERANG": "SERANG",
  "CILEGON": "SERANG",
  "PANDEGLANG": "SERANG",
  "LEBAK": "SERANG",

  // WIL-4 (Jawa Barat)
  "BANDUNG": "BANDUNG",
  "KOTA BANDUNG": "BANDUNG",
  "KAB. BANDUNG": "BANDUNG",
  "BANDUNG BARAT": "BANDUNG",
  "CIMAHI": "BANDUNG",

  "CIREBON": "CIREBON",
  "KOTA CIREBON": "CIREBON",
  "KAB. CIREBON": "CIREBON",
  "INDRAMAYU": "CIREBON",
  "MAJALENGKA": "CIREBON",
  "KUNINGAN": "CIREBON",

  "TASIKMALAYA": "TASIKMALAYA",
  "KOTA TASIKMALAYA": "TASIKMALAYA",
  "CIAMIS": "TASIKMALAYA",
  "GARUT": "TASIKMALAYA",
  "BANJAR": "TASIKMALAYA",
  "PANGANDARAN": "TASIKMALAYA",

  "SUKABUMI": "SUKABUMI",
  "KOTA SUKABUMI": "SUKABUMI",
  "CIANJUR": "SUKABUMI",

  // WIL-5 (Jawa Tengah & DIY)
  "SEMARANG": "SEMARANG",
  "KOTA SEMARANG": "SEMARANG",
  "KENDAL": "SEMARANG",
  "DEMAK": "SEMARANG",
  "SALATIGA": "SEMARANG",

  "SOLO": "SOLO",
  "SURAKARTA": "SOLO",
  "SUKOHARJO": "SOLO",
  "KLATEN": "SOLO",
  "BOYOLALI": "SOLO",
  "KARANGANYAR": "SOLO",
  "SRAGEN": "SOLO",

  "YOGYAKARTA": "YOGYAKARTA",
  "JOGJA": "YOGYAKARTA",
  "JOGJAKARTA": "YOGYAKARTA",
  "DIY": "YOGYAKARTA",
  "D.I. YOGYAKARTA": "YOGYAKARTA",
  "KOTA YOGYAKARTA": "YOGYAKARTA",
  "SLEMAN": "YOGYAKARTA",
  "BANTUL": "YOGYAKARTA",
  "GUNUNGKIDUL": "YOGYAKARTA",
  "KULON PROGO": "YOGYAKARTA",

  "PURWOKERTO": "PURWOKERTO",
  "BANYUMAS": "PURWOKERTO",
  "CILACAP": "PURWOKERTO",
  "PURBALINGGA": "PURWOKERTO",
  "BANJARNEGARA": "PURWOKERTO",

  // WIL-6 (Jawa Timur, Bali, Nusra)
  "SURABAYA": "SURABAYA",
  "KOTA SURABAYA": "SURABAYA",
  "SIDOARJO": "SURABAYA",
  "GRESIK": "SURABAYA",
  "MOJOKERTO": "SURABAYA",

  "MALANG": "MALANG",
  "KOTA MALANG": "MALANG",
  "BATU": "MALANG",
  "PASURUAN": "MALANG",
  "PROBOLINGGO": "MALANG",

  "JEMBER": "JEMBER",
  "BANYUWANGI": "JEMBER",
  "LUMAJANG": "JEMBER",
  "SITUBONDO": "JEMBER",

  "DENPASAR": "DENPASAR",
  "BALI": "DENPASAR",
  "BADUNG": "DENPASAR",
  "GIANYAR": "DENPASAR",
  "TABANAN": "DENPASAR",
  "BULELENG": "DENPASAR",

  "MATARAM": "MATARAM",
  "LOMBOK": "MATARAM",
  "SUMBAWA": "MATARAM",
  "BIMA": "MATARAM",
  "KUPANG": "MATARAM",

  // WIL-7 (Kalimantan, Sulawesi, Timur)
  "BALIKPAPAN": "BALIKPAPAN",
  "SAMARINDA": "BALIKPAPAN",
  "KUTAI KARTANEGARA": "BALIKPAPAN",
  "KUTAI": "BALIKPAPAN",

  "BANJARMASIN": "BANJARMASIN",
  "BANJARBARU": "BANJARMASIN",
  "BARITO": "BANJARMASIN",

  "MAKASSAR": "MAKASSAR",
  "UJUNG PANDANG": "MAKASSAR",
  "GOWA": "MAKASSAR",
  "MAROS": "MAKASSAR",
  "PAREPARE": "MAKASSAR",
  "BONE": "MAKASSAR",

  "MANADO": "MANADO",
  "MINAHASA": "MANADO",
  "TOMOHON": "MANADO",
  "BITUNG": "MANADO",
  "JAYAPURA": "MANADO",
  "AMBON": "MANADO"
};

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanBranchInput(raw) {
  if (!raw) return "";
  return String(raw)
    .trim()
    .toUpperCase()
    .replace(/[\.\,\-_\/()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Gabungkan MASTER_BRANCHES dan BRANCH_ALIASES, urutkan dari alias TERPANJANG ke TERPENDEK
// serta gunakan batas kata (\b) agar "KOTA SOLOK" -> "PADANG" (bukan "SOLO") dan
// "BANJARBARU" -> "BANJARMASIN" (bukan "BANJAR" -> "TASIKMALAYA").
const SORTED_BRANCH_MATCHERS = (() => {
  const combined = new Map();
  for (const master of MASTER_BRANCHES) {
    combined.set(master, master);
  }
  for (const [alias, master] of Object.entries(BRANCH_ALIASES)) {
    combined.set(alias, master);
  }
  return Array.from(combined.entries())
    .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .map(([alias, master]) => ({
      alias,
      master,
      regex: new RegExp(`(?:^|\\b)${escapeRegExp(alias)}(?:\\b|$)`)
    }));
})();

/**
 * Normalisasi nama cabang menjadi format kanonikal Master Cabang.
 * Mencegah kegagalan otorisasi atau pencarian akibat inkonsistensi penulisan / spasi / kapitalisasi.
 * @param {string} rawBranch
 * @returns {string}
 */
export function normalizeBranch(rawBranch) {
  const cleaned = cleanBranchInput(rawBranch);
  if (!cleaned) return "";

  if (BRANCH_ALIASES[cleaned]) {
    return BRANCH_ALIASES[cleaned];
  }
  if (MASTER_BRANCHES.includes(cleaned)) {
    return cleaned;
  }

  for (const { master, regex } of SORTED_BRANCH_MATCHERS) {
    if (regex.test(cleaned)) {
      return master;
    }
  }

  return cleaned;
}

/**
 * Menentukan cabang kanonikal dari teks kota, teks cabang impor, atau pilihan eksplisit Admin.
 * @param {string} city
 * @param {string} branchHint
 * @param {string} explicitTargetBranch
 * @param {string} fallbackBranch - Default "BANDUNG" untuk impor internal; isi "PUSAT JAKARTA" untuk landing publik
 * @returns {string}
 */
export function resolveBranchFromCityOrText(
  city = "",
  branchHint = "",
  explicitTargetBranch = "",
  fallbackBranch = "BANDUNG"
) {
  if (explicitTargetBranch) {
    const norm = normalizeBranch(explicitTargetBranch);
    if (norm) return norm;
  }

  if (branchHint) {
    const norm = normalizeBranch(branchHint);
    if (norm && MASTER_BRANCHES.includes(norm)) return norm;
  }

  if (city) {
    const norm = normalizeBranch(city);
    if (norm && MASTER_BRANCHES.includes(norm)) return norm;
  }

  return fallbackBranch;
}

const CITY_SYNONYMS = Object.freeze({
  "PEMATANG SIANTAR": "PEMATANGSIANTAR",
  "PEMATNGSIANTAR": "PEMATANGSIANTAR",
  "SIANTAR": "PEMATANGSIANTAR",
  "HUMBAHAS": "HUMBANG HASUNDUTAN",
  "BATUBARA": "BATU BARA",
  "GUNUNG SITOLI": "GUNUNGSITOLI",
  "TANGSEL": "TANGERANG SELATAN",
  "SURAKARTA": "SOLO",
  "JOGJA": "YOGYAKARTA",
  "JOGJAKARTA": "YOGYAKARTA",
  "DIY": "YOGYAKARTA",
  "UJUNG PANDANG": "MAKASSAR"
});

const ALL_KNOWN_CITIES_SORTED = (() => {
  const entries = new Map();
  for (const [branch, cities] of Object.entries(BRANCH_CITIES)) {
    for (const label of cities) {
      const key = label.toUpperCase();
      entries.set(key, { key, label, branch });
    }
  }
  for (const [syn, canonical] of Object.entries(CITY_SYNONYMS)) {
    for (const [branch, cities] of Object.entries(BRANCH_CITIES)) {
      const found = cities.find((c) => c.toUpperCase() === canonical);
      if (found) {
        entries.set(syn, { key: canonical, label: found, branch });
        break;
      }
    }
  }
  return Array.from(entries.entries())
    .sort((a, b) => b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .map(([alias, meta]) => ({
      alias,
      ...meta,
      regex: new RegExp(`(?:^|\\b)${escapeRegExp(alias)}(?:\\b|$)`)
    }));
})();

function toTitleCaseWords(str) {
  return String(str || "")
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/**
 * Normalisasi kunci nama kota/kabupaten untuk pencocokan filter & domisili marketing.
 * Menghapus prefix administratif ("Kota ", "Kab. ", "Kabupaten ") dan menyamakan sinonim kota.
 */
export function normalizeCityKey(rawCity) {
  if (!rawCity) return "";
  let cleaned = cleanBranchInput(rawCity);
  if (!cleaned) return "";
  cleaned = cleaned.replace(/^(?:PEMERINTAH\s+)?(?:KOTA\s+ADMINISTRASI|KOTA|KABUPATEN|KAB|KODYA|ADM)\s+/i, "").trim();
  if (!cleaned) return "";
  if (CITY_SYNONYMS[cleaned]) return CITY_SYNONYMS[cleaned];
  return cleaned;
}

/**
 * Menghasilkan label kota yang bersih dan konsisten untuk dropdown & tampilan UI,
 * sekaligus membersihkan bug historis fallback "Kota Bandung" pada cabang non-Bandung.
 */
export function formatCanonicalCity(rawCity, leadBranch = "") {
  const rawTrimmed = String(rawCity || "").trim();
  const normBranch = normalizeBranch(leadBranch);

  // Deteksi & bersihkan artefak fallback lama ("Kota Bandung" pada cabang luar Bandung)
  if (
    rawTrimmed.toUpperCase() === "KOTA BANDUNG" &&
    normBranch &&
    normBranch !== "BANDUNG"
  ) {
    return "";
  }

  const key = normalizeCityKey(rawTrimmed);
  if (!key) return "";

  for (const [, cities] of Object.entries(BRANCH_CITIES)) {
    const match = cities.find((c) => c.toUpperCase() === key);
    if (match) return match;
  }

  return toTitleCaseWords(key);
}

/**
 * Mengecek apakah dua nama kota merujuk ke daerah kota/kabupaten yang sama.
 */
export function doCitiesMatch(cityA, cityB, contextBranch = "") {
  const cleanA = formatCanonicalCity(cityA, contextBranch);
  const cleanB = formatCanonicalCity(cityB, contextBranch);
  const keyA = normalizeCityKey(cleanA);
  const keyB = normalizeCityKey(cleanB);
  if (!keyA || !keyB) return false;
  return keyA === keyB;
}

/**
 * Mengekstrak kota/daerah secara cerdas saat impor Excel/CSV atau input manual:
 * - Jika kolom Kota terisi di file asli, pertahankan nilainya.
 * - Jika kolom Kota kosong, coba deteksi nama kota/kabupaten dari kolom Outlet/Cabang atau nama Sheet
 *   (contoh: "KCP INDRAPURA" -> "Indrapura", "Kemenag Simalungun" -> "Simalungun").
 * - Tidak pernah memalsukan "Kota Bandung" untuk cabang lain.
 */
export function inferCityFromLeadContext(rawCity = "", branchHint = "", sheetName = "") {
  const cleanCity = String(rawCity || "").trim();
  if (cleanCity) return cleanCity;

  for (const hint of [branchHint, sheetName]) {
    const cleanedHint = cleanBranchInput(hint);
    if (!cleanedHint) continue;
    for (const item of ALL_KNOWN_CITIES_SORTED) {
      if (item.regex.test(cleanedHint)) {
        return item.label;
      }
    }
  }

  return "";
}

/**
 * Mengembalikan daftar opsi kota untuk suatu cabang (menggabungkan BRANCH_CITIES standar + kota aktual di data).
 */
export function getCitiesForBranch(branch, extraCities = []) {
  const norm = normalizeBranch(branch);
  const seen = new Map();
  const defaults = norm && BRANCH_CITIES[norm] ? BRANCH_CITIES[norm] : [];
  for (const c of defaults) {
    const k = normalizeCityKey(c);
    if (k && !seen.has(k)) seen.set(k, c);
  }
  for (const raw of extraCities) {
    const formatted = formatCanonicalCity(raw, norm);
    const k = normalizeCityKey(formatted);
    if (k && !seen.has(k)) seen.set(k, formatted);
  }
  return Array.from(seen.values());
}
