// ============================================================================
// ENTERPRISE LEAD IMPORT PARSER (MULTI-FORMAT & MULTI-SHEET: .XLSX & .CSV)
// Zero external dependencies, pure Node.js (node:zlib)
// Built-in protections: Anti-XXE, Anti-Zip Bomb, CSV Formula Injection Sanitizer
// Smart Header Detection (handles banners/dates/sub-tables), Multi-Sheet Parsing
// Robust Phone, Salary, NIP, Age & Branch Resolvers
// ============================================================================

import zlib from "node:zlib";
import { computeAgeDetail } from "../engines/calc-engine.js";
import { normalizeBranch, resolveBranchFromCityOrText, inferCityFromLeadContext } from "../config/branches.js";
import { todayWibIso } from "./time-wib.js";

const MAX_DECOMPRESSED_XML_BYTES = 16 * 1024 * 1024; // 16 MB max per single XML entry
const MAX_TOTAL_DECOMPRESSED_BYTES = 32 * 1024 * 1024; // 32 MB max total accumulated bytes
const MAX_ZIP_ENTRIES = 30; // max relevant XML entries extracted
const MAX_ZIP_HEADERS_SCANNED = 200; // max ZIP local file headers scanned
const MAX_COLUMNS = 256; // max cell column index (0..256)
const MAX_IMPORT_ROWS = 10000;

/**
 * Sanitasi string sel dari serangan CSV / Formula Injection (termasuk multiline)
 * dan karakter kontrol ASCII non-cetak.
 */
export function sanitizeCellValue(val) {
  if (val == null) return "";
  let s = String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  // Strip formula prefixes if present (=, +, -, @, \t, \r, |)
  if (/^[=+\-@\t\r|]/.test(s)) {
    s = s.replace(/^[=+\-@\t\r|]+/, "").trim();
  }
  // Cegah injeksi formula CSV pada baris ke-2 dst. di dalam sel multiline
  s = s.replace(/([\r\n]+)\s*[=+\-@|]+/g, "$1");
  return s;
}

/**
 * Deteksi kurung sudut HTML (< atau >) tanpa menolak tanda baca sah nama Indonesia
 * (apostrof ', titik ., koma ,, kurung (), garis miring /, tanda hubung -).
 */
export function containsHtmlAngleBrackets(val) {
  if (val == null) return false;
  return /[<>]/.test(String(val));
}

/**
 * Sanitasi nama orang atau tempat: bersihkan kontrol ASCII, formula CSV, dan kurung sudut HTML
 * sambil mempertahankan tanda baca sah nama pensiunan & wilayah Indonesia.
 */
export function sanitizePersonOrPlaceName(val) {
  return sanitizeCellValue(val)
    .replace(/[<>]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Parse nominal gaji / plafond dari format teks Indonesia, format US, atau numerik
 * Menangani pemisah ribuan titik/koma, desimal, spasi, dan tab
 */
export function parseSalary(raw, fallback = 4500000) {
  if (raw == null || raw === "") return fallback;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : fallback;
  }
  let s = String(raw).replace(/^Rp\.?\s*/i, "").trim().replace(/[\s\t]/g, "");
  if (!s) return fallback;

  if (s.includes(".") && s.includes(",")) {
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    if (lastComma > lastDot) {
      // Indonesian format: 5.225.500,00 -> buang desimal koma, buang titik ribuan
      s = s.slice(0, lastComma).replace(/\./g, "");
    } else {
      // US format: 111,565,606.33 -> buang desimal titik, buang koma ribuan
      s = s.slice(0, lastDot).replace(/,/g, "");
    }
  } else if (s.includes(",")) {
    if (/^\d{1,3}(,\d{3})+$/.test(s)) {
      s = s.replace(/,/g, "");
    } else if (/,\d+$/.test(s)) {
      s = s.slice(0, s.lastIndexOf(","));
    } else {
      s = s.replace(/,/g, "");
    }
  } else if (s.includes(".")) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, "");
    } else {
      s = s.slice(0, s.lastIndexOf("."));
    }
  }

  const num = Number(s.replace(/[^0-9]/g, ""));
  return Number.isFinite(num) && num > 0 ? Math.round(num) : fallback;
}

/**
 * Parse nomor telepon Indonesia menjadi format standar "08..."
 * Menangani:
 * - Nomor tanpa leading 0 (contoh: 81376504596 -> 081376504596)
 * - Awalan negara (+62... atau 62... -> 08...)
 * - Kolom ganda yang dipisah tanda / atau & (contoh: 62813.../62813...)
 * - Nomor telepon yang digabung dengan NIK (contoh: 081376411233 & 1272070508640001)
 */
export function parsePhone(raw) {
  if (raw == null) return "";
  let s = String(raw).trim();
  if (!s) return "";

  // Pisahkan jika ada pemisah &, /, koma, atau spasi ganda
  const parts = s.split(/[\/&,\s]+/);
  let candidate = "";

  for (const part of parts) {
    const clean = part.replace(/[^0-9+]/g, "");
    // Nomor HP valid di Indonesia: 9 sampai 14 digit
    if (clean.length >= 9 && clean.length <= 15) {
      candidate = clean;
      break;
    }
  }

  if (!candidate) {
    candidate = s.replace(/[^0-9+]/g, "");
  }

  if (candidate.startsWith("+62")) candidate = "0" + candidate.slice(3);
  else if (candidate.startsWith("62")) candidate = "0" + candidate.slice(2);
  else if (candidate.startsWith("8") && candidate.length >= 9 && candidate.length <= 13) {
    candidate = "0" + candidate;
  }

  return candidate;
}

/**
 * Normalisasi 1 kandidat nomor kontak menjadi nomor HP seluler ("08...") atau Telepon PSTN ("021...", "061...", dll.)
 */
export function normalizeSingleContactNumber(rawSegment) {
  if (rawSegment == null) return null;
  const s = String(rawSegment).trim();
  if (!s || s === "-" || s === "0" || s === "080000000000") return null;

  let clean = s.replace(/[^0-9+]/g, "");
  if (!clean) return null;

  // Abaikan NIK (16 digit) atau NIP (18 digit) yang tidak berawalan +62 / 628 / 0
  if (!clean.startsWith("+") && !clean.startsWith("0") && !(clean.startsWith("62") && clean.length <= 15) && clean.length >= 16) {
    return null;
  }

  if (clean.startsWith("+62")) {
    clean = "0" + clean.slice(3);
  } else if (clean.startsWith("62") && clean.length >= 9 && clean.length <= 15) {
    clean = "0" + clean.slice(2);
  } else if (clean.startsWith("8") && clean.length >= 9 && clean.length <= 13) {
    clean = "0" + clean;
  }

  if (clean === "080000000000") return null;

  if (/^08[0-9]{7,12}$/.test(clean)) {
    return { number: clean, kind: "mobile" };
  }
  if (/^0[1-79][0-9]{5,11}$/.test(clean)) {
    return { number: clean, kind: "telephone" };
  }
  return null;
}

/**
 * Ekstrak seluruh nomor kontak valid dari sebuah sel teks (mendukung pemisah /, &, koma, titik-koma, pipa)
 */
export function extractContactNumbersFromText(raw) {
  if (raw == null) return [];
  const text = String(raw).trim();
  if (!text || text === "-") return [];

  const results = [];
  const seen = new Set();
  const segments = text.split(/[\/&,;|]+/);

  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;

    // Coba normalisasi segmen utuh terlebih dahulu (menangani "(061) 456-7890" atau "+62 813-9988-7766")
    const direct = normalizeSingleContactNumber(trimmed);
    if (direct && !seen.has(direct.number)) {
      seen.add(direct.number);
      results.push(direct);
      continue;
    }

    // Jika segmen tercampur teks lain (misal "HP: 081376411233 NIK: 1272070508640001"), cari pola nomor
    const matches = trimmed.matchAll(/(?:\+?62|0)[\d\s.\-()]{5,18}\d|\b8[\d\s.\-]{7,14}\d/g);
    for (const m of matches) {
      const parsed = normalizeSingleContactNumber(m[0]);
      if (parsed && !seen.has(parsed.number)) {
        seen.add(parsed.number);
        results.push(parsed);
      }
    }
  }

  return results;
}

/**
 * Memetakan input kontak (kolom HP, kolom Telepon, dan/atau kolom gabungan) menjadi 2 slot bersih:
 * - mobile_phone (Nomor HP / WhatsApp)
 * - telephone (Nomor Telepon rumah/kantor atau kontak kedua jika berbeda)
 * - phone (kontak utama untuk kompatibilitas mundur: mobile_phone || telephone || "")
 */
export function parseLeadContacts({ rawMobile = null, rawTelephone = null, rawPhone = null } = {}) {
  const fromMobileCol = extractContactNumbersFromText(rawMobile);
  const fromTelCol = extractContactNumbersFromText(rawTelephone);
  const fromGenericCol = extractContactNumbersFromText(rawPhone);

  let mobile = "";
  let telephone = "";

  const allCandidates = [...fromMobileCol, ...fromTelCol, ...fromGenericCol];

  // 1. Prioritaskan nomor seluler (08...) dari kolom HP, lalu kolom lain
  const firstMobile =
    fromMobileCol.find((c) => c.kind === "mobile") ||
    allCandidates.find((c) => c.kind === "mobile");
  if (firstMobile) {
    mobile = firstMobile.number;
  }

  // 2. Prioritaskan nomor telepon rumah/kantor (kode area non-08) dari kolom Telepon, lalu kolom lain
  const firstLandline =
    fromTelCol.find((c) => c.kind === "telephone" && c.number !== mobile) ||
    allCandidates.find((c) => c.kind === "telephone" && c.number !== mobile);
  if (firstLandline) {
    telephone = firstLandline.number;
  }

  // 3. Jika kolom Telepon diisi nomor kontak kedua yang berbeda (mis. nomor HP kedua keluarga), tetap simpan di telephone agar tidak hilang
  if (!telephone) {
    const secondary = [...fromTelCol, ...fromMobileCol, ...fromGenericCol].find(
      (c) => c.number && c.number !== mobile
    );
    if (secondary) {
      telephone = secondary.number;
    }
  }

  // 4. Fallback toleran jika pengguna mengetik nomor pendek/khusus secara manual di salah satu field
  if (!mobile && rawMobile != null && String(rawMobile).trim() !== "") {
    const fallbackMob = parsePhone(rawMobile);
    if (fallbackMob && fallbackMob !== "080000000000") {
      if (/^0[1-79]/.test(fallbackMob) && !telephone) {
        telephone = fallbackMob;
      } else {
        mobile = fallbackMob;
      }
    }
  }
  if (!telephone && rawTelephone != null && String(rawTelephone).trim() !== "") {
    const fallbackTel = parsePhone(rawTelephone);
    if (fallbackTel && fallbackTel !== "080000000000" && fallbackTel !== mobile) {
      telephone = fallbackTel;
    }
  }
  if (!mobile && !telephone && rawPhone != null && String(rawPhone).trim() !== "") {
    const fallbackGeneric = parsePhone(rawPhone);
    if (fallbackGeneric && fallbackGeneric !== "080000000000") {
      if (/^0[1-79]/.test(fallbackGeneric)) {
        telephone = fallbackGeneric;
      } else {
        mobile = fallbackGeneric;
      }
    }
  }

  if (mobile && telephone && mobile === telephone) {
    telephone = "";
  }

  return {
    mobile_phone: mobile,
    telephone,
    phone: mobile || telephone || ""
  };
}

/**
 * Helper kompatibilitas mundur (on-the-fly) untuk membaca kontak dari objek Lead di database
 * tanpa perlu memutasi data produksi lama saat cold boot.
 */
export function resolveLeadContacts(lead) {
  if (!lead || typeof lead !== "object") {
    return { mobile_phone: "", telephone: "", phone: "" };
  }
  const hasExplicitSplit = lead.mobile_phone !== undefined || lead.telephone !== undefined;
  if (hasExplicitSplit) {
    let mob = String(lead.mobile_phone || "").trim();
    let tel = String(lead.telephone || "").trim();
    if (mob === "080000000000") mob = "";
    if (tel === "080000000000") tel = "";
    if (mob && tel && mob === tel) tel = "";
    // Jika kedua field baru kosong tapi field legacy phone masih ada
    if (!mob && !tel && lead.phone && lead.phone !== "080000000000") {
      return parseLeadContacts({ rawPhone: lead.phone });
    }
    return {
      mobile_phone: mob,
      telephone: tel,
      phone: mob || tel || (lead.phone && lead.phone !== "080000000000" ? String(lead.phone).trim() : "")
    };
  }
  return parseLeadContacts({ rawPhone: lead.phone });
}

/**
 * Parse tanggal lahir / Excel serial date / NIP 18-digit dan hitung usia numerik
 */
export function parseBirthAndAge(rawBirth, rawAge, nip = "") {
  let birthIso = null;
  let age = null;

  if (rawBirth) {
    const s = String(rawBirth).trim();
    // 1. Cek Excel Serial Date (misal 23429)
    if (/^\d{4,5}$/.test(s)) {
      const serial = Number(s);
      if (serial > 1000 && serial < 60000) {
        const date = new Date(Math.round((serial - 25569) * 86400 * 1000));
        if (!isNaN(date.getTime())) {
          birthIso = date.toISOString().slice(0, 10);
        }
      }
    } else if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      birthIso = s.slice(0, 10);
    } else if (/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/.test(s)) {
      const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
      if (m) {
        const d = m[1].padStart(2, "0");
        const mo = m[2].padStart(2, "0");
        const y = m[3];
        birthIso = `${y}-${mo}-${d}`;
      }
    }
  }

  // Parse usia jika tersedia (teks seperti "61 Tahun 5 bulan", float "64.37", atau angka)
  if (rawAge) {
    const m = String(rawAge).match(/(\d+)/);
    if (m) {
      const parsedAge = Number(m[1]);
      if (parsedAge > 0 && parsedAge < 120) {
        age = parsedAge;
      }
    }
  }

  // Fallback cerdas: ekstrak tanggal lahir dari 18 digit NIP PNS (YYYYMMDD...)
  if (!birthIso && nip) {
    const cleanNip = String(nip).replace(/\D/g, "");
    if (cleanNip.length === 18) {
      const y = Number(cleanNip.slice(0, 4));
      const mo = cleanNip.slice(4, 6);
      const d = cleanNip.slice(6, 8);
      if (y >= 1930 && y <= 2015 && Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
        birthIso = `${y}-${mo}-${d}`;
      }
    }
  }

  if (birthIso && age == null) {
    const ageDetail = computeAgeDetail(birthIso);
    if (ageDetail && ageDetail.years) {
      age = ageDetail.years;
    }
  }

  if (!birthIso && age != null) {
    const currentWibYear = Number(todayWibIso().slice(0, 4)) || new Date().getFullYear();
    const estYear = currentWibYear - age;
    birthIso = `${estYear}-01-01`;
  }

  return {
    birth_date: birthIso || "1954-05-10",
    age: age != null ? age : 65
  };
}

/**
 * Filter entry XML yang benar-benar diperlukan oleh parser XLSX sebelum dekompresi
 */
function isRelevantXlsxXmlEntry(rawName) {
  const name = String(rawName || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    name === "xl/sharedStrings.xml" ||
    name === "xl/workbook.xml" ||
    name === "xl/_rels/workbook.xml.rels"
  ) {
    return true;
  }
  return /^xl\/worksheets\/[^/]+\.xml$/i.test(name);
}

/**
 * Helper dekompresi entry XML tunggal dengan batas anggaran memori ketat (maks 16 MB/entry, 32 MB total)
 */
function inflateAndStoreRelevantXml(entries, name, compression, rawData, state) {
  if (entries.size >= MAX_ZIP_ENTRIES) {
    throw new Error("File XLSX melebihi batas maksimum entry XML yang diizinkan (maks 30 entry).");
  }
  if (compression === 0) {
    if (state.totalDecompressedBytes + rawData.length > MAX_TOTAL_DECOMPRESSED_BYTES) {
      throw new Error("Ukuran hasil ekstraksi file XLSX melebihi batas aman memori (maks 32 MB).");
    }
    state.totalDecompressedBytes += rawData.length;
    entries.set(name, rawData);
  } else if (compression === 8) {
    const remainingBudget = MAX_TOTAL_DECOMPRESSED_BYTES - state.totalDecompressedBytes;
    if (remainingBudget <= 0) {
      throw new Error("Ukuran hasil dekompresi file XLSX melebihi batas aman memori (maks 32 MB).");
    }
    try {
      const decompressed = zlib.inflateRawSync(rawData, {
        maxOutputLength: Math.min(MAX_DECOMPRESSED_XML_BYTES, remainingBudget)
      });
      state.totalDecompressedBytes += decompressed.length;
      entries.set(name, decompressed);
    } catch (err) {
      if (err?.code === "ERR_BUFFER_TOO_LARGE" || /maxOutputLength|too large|buffer/i.test(String(err?.message || ""))) {
        throw new Error("Ukuran hasil dekompresi file XLSX melebihi batas aman memori (maks 32 MB).");
      }
      // Abaikan jika entri tertentu gagal decompress karena format lain
    }
  }
}

/**
 * Cari lokasi End of Central Directory (EOCD 0x06054b50) dari bagian akhir buffer ZIP
 */
function findZipEocdOffset(buffer) {
  if (!buffer || buffer.length < 22) return -1;
  const minPos = Math.max(0, buffer.length - 65558);
  for (let i = buffer.length - 22; i >= minPos; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buffer.readUInt16LE(i + 20);
      if (i + 22 + commentLen <= buffer.length) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Ekstrak file dari arsip ZIP (.xlsx) secara native:
 * 1. Utamakan Central Directory (0x02014b50 via EOCD 0x06054b50) agar mendukung penuh
 *    XLSX streaming (Google Sheets / LibreOffice / Apache POI bit-3 data descriptor di mana
 *    compressedSize pada Local Header bernilai 0).
 * 2. Fallback ke pemindaian Local File Header (0x04034b50) bila buffer tidak memiliki EOCD.
 */
function extractZipEntries(buffer) {
  const entries = new Map();
  const state = { totalDecompressedBytes: 0 };

  const eocdPos = findZipEocdOffset(buffer);
  if (eocdPos !== -1) {
    const totalCdEntries = buffer.readUInt16LE(eocdPos + 10);
    const cdSize = buffer.readUInt32LE(eocdPos + 12);
    const cdOffset = buffer.readUInt32LE(eocdPos + 16);

    if (totalCdEntries > MAX_ZIP_HEADERS_SCANNED) {
      throw new Error("File XLSX tidak valid: jumlah komponen ZIP melebihi batas aman (maks 200 entry).");
    }

    if (cdOffset < buffer.length && cdOffset + cdSize <= buffer.length) {
      let cdPos = cdOffset;
      let cdScanned = 0;
      const cdEnd = cdOffset + cdSize;

      while (cdPos + 46 <= cdEnd && cdScanned < totalCdEntries) {
        if (buffer.readUInt32LE(cdPos) !== 0x02014b50) break;
        cdScanned++;
        if (cdScanned > MAX_ZIP_HEADERS_SCANNED) {
          throw new Error("File XLSX tidak valid: jumlah komponen ZIP melebihi batas aman (maks 200 entry).");
        }

        const compression = buffer.readUInt16LE(cdPos + 10);
        const compressedSize = buffer.readUInt32LE(cdPos + 20);
        const nameLen = buffer.readUInt16LE(cdPos + 28);
        const extraLen = buffer.readUInt16LE(cdPos + 30);
        const commentLen = buffer.readUInt16LE(cdPos + 32);
        const localHeaderOffset = buffer.readUInt32LE(cdPos + 42);
        const nextCdPos = cdPos + 46 + nameLen + extraLen + commentLen;
        if (cdPos + 46 + nameLen > cdEnd) break;

        const name = buffer
          .toString("utf8", cdPos + 46, cdPos + 46 + nameLen)
          .replace(/\\/g, "/")
          .replace(/^\/+/, "");

        if (
          isRelevantXlsxXmlEntry(name) &&
          compressedSize > 0 &&
          localHeaderOffset + 30 <= buffer.length &&
          buffer.readUInt32LE(localHeaderOffset) === 0x04034b50
        ) {
          const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
          const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
          const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
          if (dataStart + compressedSize <= buffer.length) {
            const rawData = buffer.subarray(dataStart, dataStart + compressedSize);
            inflateAndStoreRelevantXml(entries, name, compression, rawData, state);
          }
        }

        cdPos = nextCdPos;
      }

      if (entries.size > 0) {
        return entries;
      }
    }
  }

  let pos = 0;
  let headersScanned = 0;

  while (pos < buffer.length - 30) {
    if (buffer.readUInt32LE(pos) !== 0x04034b50) {
      pos++;
      continue;
    }

    headersScanned++;
    if (headersScanned > MAX_ZIP_HEADERS_SCANNED) {
      throw new Error("File XLSX tidak valid: jumlah komponen ZIP melebihi batas aman (maks 200 entry).");
    }

    const compression = buffer.readUInt16LE(pos + 8);
    const compressedSize = buffer.readUInt32LE(pos + 18);
    const nameLen = buffer.readUInt16LE(pos + 26);
    const extraLen = buffer.readUInt16LE(pos + 28);

    if (pos + 30 + nameLen > buffer.length) break;
    const name = buffer
      .toString("utf8", pos + 30, pos + 30 + nameLen)
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");
    const dataStart = pos + 30 + nameLen + extraLen;

    if (compressedSize > 0 && dataStart + compressedSize <= buffer.length) {
      if (!isRelevantXlsxXmlEntry(name)) {
        pos = dataStart + compressedSize;
        continue;
      }
      const rawData = buffer.subarray(dataStart, dataStart + compressedSize);
      inflateAndStoreRelevantXml(entries, name, compression, rawData, state);
      pos = dataStart + compressedSize;
    } else {
      pos = dataStart;
    }
  }

  return entries;
}

/**
 * Unescape entitas XML dengan urutan aman (&amp; WAJIB paling akhir agar tidak terjadi double-unescape)
 */
export function decodeXmlEntities(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

/**
 * Parsing XML SharedStrings pada format .xlsx
 */
function parseSharedStrings(xmlBuf) {
  if (!xmlBuf) return [];
  const xml = xmlBuf.toString("utf8");
  // Anti-XXE
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new Error("File XLSX tidak sah (mengandung deklarasi DTD/Entity).");
  }

  const strings = [];
  const siMatches = xml.matchAll(/<si\b([^>]*?)(?:\/>|>([\s\S]*?)<\/si>)/gi);
  for (const m of siMatches) {
    const siContent = m[2];
    if (siContent === undefined) {
      strings.push("");
      continue;
    }
    const textPieces = [];
    const tMatches = siContent.matchAll(/<t\b([^>]*?)(?:\/>|>([\s\S]*?)<\/t>)/gi);
    for (const tm of tMatches) {
      if (tm[2] !== undefined) {
        textPieces.push(decodeXmlEntities(tm[2]));
      }
    }
    strings.push(textPieces.join(""));
  }
  return strings;
}

/**
 * Konversi kolom huruf Excel ("A", "B", "AA") menjadi indeks angka 0-based
 */
function colLettersToIndex(colStr) {
  let idx = 0;
  for (let i = 0; i < colStr.length; i++) {
    idx = idx * 26 + (colStr.charCodeAt(i) - 64);
  }
  return idx - 1;
}

/**
 * Parsing sheet XML pada format .xlsx menjadi array 2D baris dan kolom
 */
function parseSheetRows(xmlBuf, sharedStrings = []) {
  if (!xmlBuf) return [];
  const xml = xmlBuf.toString("utf8");
  if (/<!DOCTYPE/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new Error("File XLSX tidak sah (mengandung deklarasi DTD/Entity).");
  }

  const rows = [];
  const rowMatches = xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/gi);

  for (const rm of rowMatches) {
    const rowContent = rm[2];
    if (rowContent === undefined) continue;
    const cells = [];
    const cellMatches = rowContent.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi);

    for (const cm of cellMatches) {
      const attrs = cm[1] || "";
      const content = cm[2];

      const rawRefMatch = attrs.match(/\br="([^"]+)"/i);
      const rMatch = rawRefMatch ? rawRefMatch[1].match(/^([A-Z]{1,3})(\d+)$/i) : null;
      if (rawRefMatch && !rMatch) {
        continue;
      }

      if (content === undefined) {
        // Self-closing empty cell <c r="A2" s="1"/>: tidak menelan sel berikutnya
        if (rMatch) {
          const colIdx = colLettersToIndex(rMatch[1].toUpperCase());
          if (colIdx >= 0 && colIdx <= MAX_COLUMNS) {
            cells[colIdx] = "";
          }
        } else if (cells.length <= MAX_COLUMNS) {
          cells.push("");
        }
        continue;
      }

      const isString = /\bt="s"/i.test(attrs);
      let val = "";
      const vMatch = content.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
      if (vMatch) {
        const rawVal = vMatch[1].trim();
        if (isString) {
          const strIdx = Number(rawVal);
          val = sharedStrings[strIdx] || "";
        } else {
          val = decodeXmlEntities(rawVal);
        }
      } else if (/\bt="inlineStr"/i.test(attrs)) {
        const inlineParts = [];
        for (const tm of content.matchAll(/<t\b([^>]*?)(?:\/>|>([\s\S]*?)<\/t>)/gi)) {
          if (tm[2] !== undefined) {
            inlineParts.push(decodeXmlEntities(tm[2]));
          }
        }
        val = inlineParts.join("");
      }

      if (rMatch) {
        const colIdx = colLettersToIndex(rMatch[1].toUpperCase());
        if (colIdx < 0 || colIdx > MAX_COLUMNS) {
          continue;
        }
        cells[colIdx] = val;
      } else {
        if (cells.length > MAX_COLUMNS) {
          continue;
        }
        cells.push(val);
      }
    }

    if (cells.length > 0 && cells.some((c) => c != null && String(c).trim() !== "")) {
      rows.push(cells);
    }
  }

  return rows;
}

/**
 * Parsing teks CSV / TSV dengan deteksi otomatis delimiter dan quoted strings
 */
function parseCsvRows(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];

  // Deteksi delimiter dari baris awal
  const sample = lines[0] + "\n" + (lines[1] || "");
  let delimiter = ",";
  if (sample.includes(";") && !sample.includes(",")) delimiter = ";";
  else if (sample.includes("\t") && !sample.includes(",")) delimiter = "\t";

  const rows = [];
  for (const line of lines) {
    const cells = [];
    let cur = "";
    let inQuote = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuote = !inQuote;
        }
      } else if (ch === delimiter && !inQuote) {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    rows.push(cells);
  }

  return rows;
}

/**
 * Smart Header Mapping: memetakan indeks kolom secara fleksibel dan toleran
 */
export function detectHeaderIndices(headerRow = []) {
  const map = {
    name: -1,
    phone: -1,
    mobile_phone: -1,
    telephone: -1,
    city: -1,
    branch: -1,
    source: -1,
    nopen: -1,
    nip: -1,
    salary: -1,
    birth_date: -1,
    age: -1,
    sales_manager: -1,
    marketing: -1
  };

  headerRow.forEach((col, idx) => {
    const c = String(col || "").trim().toLowerCase();
    if (!c) return;

    const isMobileCol =
      c.includes("hp") ||
      c.includes("handphone") ||
      c.includes("wa") ||
      c.includes("whatsapp") ||
      c.includes("seluler") ||
      c.includes("mobile");
    const isTelCol =
      c.includes("telepon") ||
      c.includes("telfon") ||
      c.includes("telefon") ||
      c.includes("telp") ||
      c.includes("tlp") ||
      c.includes("pstn") ||
      c.includes("phone") ||
      c.includes("kontak");

    if (map.name === -1 && (c === "nama" || c === "nama debitur" || c === "nama pegawai" || c === "nama nasabah" || c === "name")) {
      map.name = idx;
    } else if (isMobileCol || isTelCol) {
      if (map.phone === -1) map.phone = idx;
      if (isMobileCol && !isTelCol) {
        if (map.mobile_phone === -1) map.mobile_phone = idx;
        else if (map.telephone === -1) map.telephone = idx;
      } else if (isTelCol && !isMobileCol) {
        if (map.telephone === -1) map.telephone = idx;
        else if (map.mobile_phone === -1) map.mobile_phone = idx;
      } else {
        if (map.mobile_phone === -1) map.mobile_phone = idx;
        else if (map.telephone === -1) map.telephone = idx;
      }
    } else if (map.nopen === -1 && (c.includes("nopen") || c.includes("pension") || c.includes("notas") || c.includes("no pensiun") || c.includes("nomor pensiun"))) {
      map.nopen = idx;
    } else if (map.nip === -1 && (c.includes("nip") || c.includes("nik") || c.includes("nrp"))) {
      map.nip = idx;
    } else if (
      map.salary === -1 &&
      !c.includes("plafon") &&
      !c.includes("os pokok") &&
      !c.includes("pokok pinjaman") &&
      !c.includes("pinjaman") &&
      !c.includes("kredit") &&
      (c.includes("gaji") ||
        c.includes("thp") ||
        c.includes("penghasilan") ||
        c.includes("manfaat pensiun") ||
        c.includes("uang pensiun") ||
        c.includes("salary") ||
        c === "nominal" ||
        c.includes("nominal gaji") ||
        c.includes("nominal pensiun"))
    ) {
      map.salary = idx;
    } else if (map.birth_date === -1 && (c.includes("lahir") || c.includes("birth") || c.includes("dob"))) {
      map.birth_date = idx;
    } else if (map.age === -1 && (c.includes("usia") || c.includes("umur") || c === "age" || /^age\b|\bage\b/i.test(c))) {
      if (!c.includes("manager")) {
        map.age = idx;
      }
    } else if (map.city === -1 && (c === "alamat" || c === "kota" || c === "kabupaten" || c === "domisili" || c === "city")) {
      map.city = idx;
    } else if (c.includes("nama outlet") || c.includes("cabang bsi desk") || c === "nama cabang" || c === "cabang") {
      map.branch = idx;
    } else if (map.branch === -1 && (c.includes("outlet") || c.includes("cabang") || c.includes("wilayah") || c.includes("kanca") || c.includes("branch"))) {
      if (!c.includes("code") && !c.includes("kode")) {
        map.branch = idx;
      }
    } else if (map.source === -1 && (c.includes("instansi") || c.includes("sumber") || c.includes("source") || c.includes("segmen"))) {
      map.source = idx;
    } else if (map.sales_manager === -1 && (c.includes("sales manager") || c === "sm" || c === "manager" || c.includes("nama sm"))) {
      map.sales_manager = idx;
    } else if (map.marketing === -1 && (c.includes("marketing") || c.includes("petugas") || c.includes("ao") || c.includes("account officer"))) {
      map.marketing = idx;
    }
  });

  // Second pass: loose match untuk nama jika belum ketemu exact match
  if (map.name === -1) {
    headerRow.forEach((col, idx) => {
      const c = String(col || "").trim().toLowerCase();
      if (map.name === -1 && (c.includes("nama") || c.includes("debitur") || c.includes("penerima"))) {
        map.name = idx;
      }
    });
  }

  return map;
}

/**
 * Deteksi baris header secara cerdas dari kumpulan baris (mengabaikan banner judul atau baris kosong di atas)
 */
export function findHeaderRow(rows = []) {
  const scanLimit = Math.min(rows.length, 12);
  for (let rIdx = 0; rIdx < scanLimit; rIdx++) {
    const row = rows[rIdx];
    if (!row || !row.length) continue;

    let hasName = false;
    let hasIdentifier = false;
    let hasContactOrMoney = false;

    for (let cIdx = 0; cIdx < row.length; cIdx++) {
      const cell = String(row[cIdx] || "").trim().toLowerCase();
      if (!cell) continue;

      if (cell.includes("nama") || cell.includes("debitur") || cell.includes("penerima") || cell === "name") {
        hasName = true;
      }
      if (cell.includes("hp") || cell.includes("telepon") || cell.includes("telp") || cell.includes("wa") || cell.includes("phone")) {
        hasContactOrMoney = true;
      }
      if (cell.includes("nopen") || cell.includes("nip") || cell.includes("nik") || cell.includes("cif") || cell.includes("rekening") || cell.includes("account")) {
        hasIdentifier = true;
      }
      if (cell.includes("gaji") || cell.includes("plafond") || cell.includes("thp") || cell.includes("outlet") || cell.includes("cabang")) {
        hasContactOrMoney = true;
      }
    }

    if (hasName && (hasContactOrMoney || hasIdentifier)) {
      const colMap = detectHeaderIndices(row);
      if (colMap.name !== -1) {
        return { headerRowIdx: rIdx, headerRow: row, colMap };
      }
    }
  }

  return null;
}

/**
 * Parsing utama berkas impor (.xlsx / .csv) menjadi baris data terstruktur
 * Mendukung file Excel multi-sheet (memindai seluruh sheet yang berisi data leads)
 * @param {Buffer} buffer - Buffer berkas dari multer
 * @param {string} originalName - Nama berkas asli
 * @param {object} options - Opsi tambahan: targetSheetName
 * @returns {{ rows: Array<object>, total_parsed: number, sheets_parsed: Array<string>, errors: Array<string> }}
 */
export function parseImportFile(buffer, originalName = "", options = {}) {
  if (!buffer || buffer.length === 0) {
    throw new Error("File kosong atau tidak dapat dibaca.");
  }

  const isZipExcel =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  const errors = [];
  const normalizedRows = [];
  const sheetsParsed = [];
  const batchPhones = new Set();
  const batchNopens = new Set();
  let primaryColMap = null;

  if (isZipExcel) {
    const entries = extractZipEntries(buffer);
    const sharedStringsXml = entries.get("xl/sharedStrings.xml");
    const sharedStrings = parseSharedStrings(sharedStringsXml);

    // Ambil daftar sheet dari xl/workbook.xml & rels
    const wbXmlBuf = entries.get("xl/workbook.xml");
    const wbRelsXmlBuf = entries.get("xl/_rels/workbook.xml.rels");

    let sheetDefs = [];
    if (wbXmlBuf && wbRelsXmlBuf) {
      const wbXml = wbXmlBuf.toString("utf8");
      const wbRelsXml = wbRelsXmlBuf.toString("utf8");

      const relsMap = new Map();
      for (const rm of wbRelsXml.matchAll(/<Relationship\b([^>]*)\/>/gis)) {
        const idMatch = rm[1].match(/Id="([^"]+)"/);
        const targetMatch = rm[1].match(/Target="([^"]+)"/);
        if (idMatch && targetMatch) {
          let t = targetMatch[1];
          if (!t.startsWith("xl/")) t = "xl/" + t.replace(/^\//, "");
          relsMap.set(idMatch[1], t);
        }
      }

      for (const sm of wbXml.matchAll(/<sheet\b([^>]*)\/>/gis)) {
        const nameMatch = sm[1].match(/name="([^"]+)"/);
        const rIdMatch = sm[1].match(/r:id="([^"]+)"/);
        if (nameMatch && rIdMatch) {
          const sheetFile = relsMap.get(rIdMatch[1]);
          if (sheetFile && entries.has(sheetFile)) {
            sheetDefs.push({ name: nameMatch[1], file: sheetFile });
          }
        }
      }
    }

    // Fallback jika manifest sheet workbook tidak lengkap
    if (sheetDefs.length === 0) {
      for (const [key] of entries.entries()) {
        if (key.startsWith("xl/worksheets/sheet") && key.endsWith(".xml")) {
          sheetDefs.push({ name: key.replace(/^.*\//, "").replace(/\.xml$/, ""), file: key });
        }
      }
    }

    if (sheetDefs.length === 0) {
      throw new Error("Format berkas Excel (.xlsx) tidak valid atau lembar kerja tidak ditemukan.");
    }

    // Jika user menentukan target sheet tertentu
    if (options.targetSheetName && options.targetSheetName !== "all") {
      const filtered = sheetDefs.filter((s) => s.name.toLowerCase() === options.targetSheetName.toLowerCase());
      if (filtered.length > 0) sheetDefs = filtered;
    }

    for (const sheetDef of sheetDefs) {
      const xmlBuf = entries.get(sheetDef.file);
      if (!xmlBuf) continue;

      const rawRows = parseSheetRows(xmlBuf, sharedStrings);
      if (rawRows.length < 2) continue;

      const headerInfo = findHeaderRow(rawRows);
      if (!headerInfo) {
        // Lewati sheet yang tidak memuat header leads (misal sheet RAC / instruksi / catatan)
        continue;
      }

      if (!primaryColMap) primaryColMap = headerInfo.colMap;
      const { headerRowIdx, colMap } = headerInfo;
      sheetsParsed.push(sheetDef.name);

      for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
        if (normalizedRows.length >= MAX_IMPORT_ROWS) break;

        const row = rawRows[i];
        if (!row || !row.length) continue;

        const rawName = colMap.name !== -1 ? row[colMap.name] : null;
        const name = sanitizePersonOrPlaceName(rawName);
        if (!name) continue;

        // Lewati baris ringkasan / angka di kolom nama
        if (/^\d+$/.test(name) && row.filter(Boolean).length <= 4) continue;

        const rawMobile = colMap.mobile_phone !== -1 ? row[colMap.mobile_phone] : null;
        const rawTelephone = colMap.telephone !== -1 ? row[colMap.telephone] : null;
        const rawGenericPhone =
          colMap.phone !== -1 && colMap.phone !== colMap.mobile_phone && colMap.phone !== colMap.telephone
            ? row[colMap.phone]
            : null;
        const { mobile_phone: mobilePhone, telephone, phone } = parseLeadContacts({
          rawMobile,
          rawTelephone,
          rawPhone: rawGenericPhone
        });

        const rawNopen = colMap.nopen !== -1 ? row[colMap.nopen] : null;
        const rawNip = colMap.nip !== -1 ? row[colMap.nip] : null;
        const nopen = sanitizeCellValue(rawNopen);
        const nip = sanitizeCellValue(rawNip) || nopen;

        // Wajib memiliki nama dan salah satu identitas kontak (telepon/HP, NOPEN, atau NIP)
        if (!phone && !nopen && !nip) {
          errors.push(`[${sheetDef.name}] Baris ${i + 1}: Nama ${name} tidak memiliki nomor telepon atau NOPEN/NIP.`);
          continue;
        }

        // Deduplikasi intra-file antar sheet (abaikan telepon kosong)
        if ((mobilePhone && batchPhones.has(mobilePhone)) || (telephone && batchPhones.has(telephone))) continue;
        if (nopen && batchNopens.has(nopen)) continue;

        if (mobilePhone) batchPhones.add(mobilePhone);
        if (telephone) batchPhones.add(telephone);
        if (nopen) batchNopens.add(nopen);

        const salary = parseSalary(colMap.salary !== -1 ? row[colMap.salary] : null, 4500000);
        const { birth_date, age } = parseBirthAndAge(
          colMap.birth_date !== -1 ? row[colMap.birth_date] : null,
          colMap.age !== -1 ? row[colMap.age] : null,
          nip
        );

        const rawCityVal = sanitizePersonOrPlaceName(colMap.city !== -1 ? row[colMap.city] : "");
        const branchHint = sanitizePersonOrPlaceName(colMap.branch !== -1 ? row[colMap.branch] : "");
        const city = inferCityFromLeadContext(rawCityVal, branchHint, sheetDef.name);
        const rawSource = colMap.source !== -1 ? row[colMap.source] : "";
        const source = sanitizeCellValue(rawSource) || sheetDef.name;
        const salesManagerHint = sanitizeCellValue(colMap.sales_manager !== -1 ? row[colMap.sales_manager] : "");
        const marketingHint = sanitizeCellValue(colMap.marketing !== -1 ? row[colMap.marketing] : "");

        normalizedRows.push({
          row_index: normalizedRows.length + 1,
          sheet: sheetDef.name,
          name,
          phone: phone || "",
          mobile_phone: mobilePhone || "",
          telephone: telephone || "",
          city,
          branch_hint: branchHint,
          source,
          nopen,
          nip,
          salary,
          birth_date,
          age,
          sales_manager_hint: salesManagerHint,
          marketing_hint: marketingHint
        });
      }
    }
  } else {
    // 2. Format CSV / Text
    const text = buffer.toString("utf8");
    const rawRows = parseCsvRows(text);

    if (rawRows.length < 2) {
      throw new Error("File CSV tidak memuat baris data yang cukup (minimal 1 baris header dan 1 baris data).");
    }

    const headerInfo = findHeaderRow(rawRows);
    if (!headerInfo) {
      throw new Error("Header kolom leads tidak terdeteksi pada file CSV.");
    }

    primaryColMap = headerInfo.colMap;
    const { headerRowIdx, colMap } = headerInfo;
    sheetsParsed.push("CSV");

    for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
      if (normalizedRows.length >= MAX_IMPORT_ROWS) break;

      const row = rawRows[i];
      if (!row || !row.length) continue;

      const rawName = colMap.name !== -1 ? row[colMap.name] : null;
      const name = sanitizePersonOrPlaceName(rawName);
      if (!name) continue;

      const rawMobile = colMap.mobile_phone !== -1 ? row[colMap.mobile_phone] : null;
      const rawTelephone = colMap.telephone !== -1 ? row[colMap.telephone] : null;
      const rawGenericPhone =
        colMap.phone !== -1 && colMap.phone !== colMap.mobile_phone && colMap.phone !== colMap.telephone
          ? row[colMap.phone]
          : null;
      const { mobile_phone: mobilePhone, telephone, phone } = parseLeadContacts({
        rawMobile,
        rawTelephone,
        rawPhone: rawGenericPhone
      });

      const rawNopen = colMap.nopen !== -1 ? row[colMap.nopen] : null;
      const rawNip = colMap.nip !== -1 ? row[colMap.nip] : null;
      const nopen = sanitizeCellValue(rawNopen);
      const nip = sanitizeCellValue(rawNip) || nopen;

      if (!phone && !nopen && !nip) {
        errors.push(`Baris ${i + 1}: Nama ${name} tidak memiliki nomor telepon atau NOPEN/NIP.`);
        continue;
      }

      if ((mobilePhone && batchPhones.has(mobilePhone)) || (telephone && batchPhones.has(telephone))) continue;
      if (nopen && batchNopens.has(nopen)) continue;

      if (mobilePhone) batchPhones.add(mobilePhone);
      if (telephone) batchPhones.add(telephone);
      if (nopen) batchNopens.add(nopen);

      const salary = parseSalary(colMap.salary !== -1 ? row[colMap.salary] : null, 4500000);
      const { birth_date, age } = parseBirthAndAge(
        colMap.birth_date !== -1 ? row[colMap.birth_date] : null,
        colMap.age !== -1 ? row[colMap.age] : null,
        nip
      );

      const rawCityVal = sanitizePersonOrPlaceName(colMap.city !== -1 ? row[colMap.city] : "");
      const branchHint = sanitizePersonOrPlaceName(colMap.branch !== -1 ? row[colMap.branch] : "");
      const city = inferCityFromLeadContext(rawCityVal, branchHint, "");
      const source = sanitizeCellValue(colMap.source !== -1 ? row[colMap.source] : "") || "Impor Database";
      const salesManagerHint = sanitizeCellValue(colMap.sales_manager !== -1 ? row[colMap.sales_manager] : "");
      const marketingHint = sanitizeCellValue(colMap.marketing !== -1 ? row[colMap.marketing] : "");

      normalizedRows.push({
        row_index: normalizedRows.length + 1,
        sheet: "CSV",
        name,
        phone: phone || "",
        mobile_phone: mobilePhone || "",
        telephone: telephone || "",
        city,
        branch_hint: branchHint,
        source,
        nopen,
        nip,
        salary,
        birth_date,
        age,
        sales_manager_hint: salesManagerHint,
        marketing_hint: marketingHint
      });
    }
  }

  if (normalizedRows.length === 0) {
    throw new Error(
      `Tidak ada baris data calon debitur yang berhasil diekstrak. ${errors.length > 0 ? "Detail: " + errors.slice(0, 3).join(", ") : ""}`
    );
  }

  return {
    rows: normalizedRows,
    total_parsed: normalizedRows.length,
    sheets_parsed: sheetsParsed,
    header: primaryColMap,
    errors
  };
}
