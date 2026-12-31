#!/usr/bin/env node
/**
 * Penjaga Otomatis Anti-Halu Multi-AI — Layanan Pensiunan
 * Menangkap kode halu (< 1 detik) sebelum merusak aplikasi:
 *  1. Memastikan AI tidak sedang mengedit root checkout lama (Nov 2026).
 *  2. Memastikan seluruh berkas kontrak lintas-AI & peta arsitektur utuh.
 *  3. Memvalidasi seluruh `import` / `require` di `backend/src`, `frontend/src`, dan `landing/src`:
 *     - Tidak ada paket npm fiktif di luar `package.json` masing-masing aplikasi.
 *     - Tidak ada import file lokal relatif (`./`, `../`, `@/`) yang filenya tidak ada di disk.
 *  4. Menegakkan isolasi penuh `landing/` (0 import dari `frontend/` atau `backend/`, dan
 *     hanya boleh memanggil `/api/public/config` atau `/api/public/leads`).
 *  5. Menegakkan kontrak 5 `ROLES` & 9 `COLLECTIONS` di `state-schema.js`, guard DB produksi,
 *     dan normalisasi `req.path.toLowerCase()` (`CWE-178`) di `backend/src/server.js`.
 */

import fs from "node:fs";
import path from "node:path";
import { builtinModules } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const NODE_BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => (m.startsWith("node:") ? m.slice(5) : `node:${m}`))
]);

const RESOLVE_EXTENSIONS = [
  "",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".css",
  ".svg",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".mp3",
  ".woff2"
];

const INDEX_CANDIDATES = ["/index.js", "/index.jsx", "/index.mjs", "/index.json"];

const REQUIRED_AI_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  ".github/copilot-instructions.md",
  ".cursor/rules/00-project-contract.mdc",
  ".clinerules",
  ".windsurfrules",
  "docs/ARCHITECTURE_MAP.md",
  "docs/ACTIVE_WORKTREES.md"
];

const EXPECTED_ROLES = ["super_admin", "admin_ops", "admin_branch", "sales_manager", "marketing"];
const EXPECTED_COLLECTIONS = [
  "users",
  "leads",
  "lead_requests",
  "applications",
  "simulations",
  "claims",
  "imports",
  "audit_logs",
  "parameter_proposals"
];

function collectSourceFiles(dir, exts = new Set([".js", ".jsx", ".mjs", ".cjs"])) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full, exts));
    } else if (entry.isFile() && exts.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Menghapus komentar `// ...` dan `/* ... * /` tanpa merusak literal string/template sederhana
 * atau nomor baris sehingga pelaporan error tetap akurat.
 */
function stripCommentsPreserveLines(source) {
  let out = "";
  let i = 0;
  const len = source.length;
  let state = "code"; // code | single | double | template | line_comment | block_comment

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : "";

    if (state === "code") {
      if (ch === "/" && next === "/") {
        state = "line_comment";
        out += "  ";
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") {
        state = "block_comment";
        out += "  ";
        i += 2;
        continue;
      }
      if (ch === "'") state = "single";
      else if (ch === '"') state = "double";
      else if (ch === "`") state = "template";
      out += ch;
      i += 1;
    } else if (state === "line_comment") {
      if (ch === "\n") {
        state = "code";
        out += "\n";
      } else {
        out += " ";
      }
      i += 1;
    } else if (state === "block_comment") {
      if (ch === "*" && next === "/") {
        state = "code";
        out += "  ";
        i += 2;
      } else {
        out += ch === "\n" ? "\n" : " ";
        i += 1;
      }
    } else if (state === "single") {
      out += ch;
      if (ch === "\\" && i + 1 < len) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === "'") state = "code";
      i += 1;
    } else if (state === "double") {
      out += ch;
      if (ch === "\\" && i + 1 < len) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') state = "code";
      i += 1;
    } else if (state === "template") {
      out += ch;
      if (ch === "\\" && i + 1 < len) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === "`") state = "code";
      i += 1;
    }
  }
  return out;
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

function extractModuleSpecifiers(rawSource) {
  const clean = stripCommentsPreserveLines(rawSource);
  const specs = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^"'`]*?\s+from\s+)?["']([^"'\r\n]+)["']/g,
    /\bimport\s*\(\s*["']([^"'\r\n]+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"'\r\n]+)["']\s*\)/g
  ];
  for (const regex of patterns) {
    let match;
    while ((match = regex.exec(clean)) !== null) {
      specs.push({
        specifier: match[1].trim(),
        line: lineNumberAt(clean, match.index)
      });
    }
  }
  return specs;
}

function parseBarePackageName(specifier) {
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split("/")[0];
}

function resolveLocalImport(fromFile, specifier, aliasSrcRoot = null) {
  const cleanSpec = specifier.split("?")[0].split("#")[0];
  let baseCandidate;
  if (cleanSpec.startsWith("@/")) {
    if (!aliasSrcRoot) return null;
    baseCandidate = path.resolve(aliasSrcRoot, cleanSpec.slice(2));
  } else {
    baseCandidate = path.resolve(path.dirname(fromFile), cleanSpec);
  }

  for (const ext of RESOLVE_EXTENSIONS) {
    const candidate = baseCandidate + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  for (const idx of INDEX_CANDIDATES) {
    const candidate = baseCandidate + idx;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function isInsideDir(childPath, parentDir) {
  const rel = path.relative(path.resolve(parentDir), path.resolve(childPath));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function readAllowedDeps(pkgJsonPath, { includeDev = false } = {}) {
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8"));
  const allowed = new Set(Object.keys(pkg.dependencies || {}));
  if (includeDev) {
    for (const k of Object.keys(pkg.devDependencies || {})) allowed.add(k);
  }
  return allowed;
}

export async function runInvariantChecks(options = {}) {
  const repoRoot = path.resolve(options.repoRoot || process.env.REPO_ROOT || DEFAULT_ROOT);
  const backendSrcDir = path.resolve(options.backendSrcDir || path.join(repoRoot, "backend/src"));
  const frontendSrcDir = path.resolve(options.frontendSrcDir || path.join(repoRoot, "frontend/src"));
  const landingSrcDir = path.resolve(options.landingSrcDir || path.join(repoRoot, "landing/src"));
  const skipAiDocChecks = Boolean(options.skipAiDocChecks);

  const errors = [];
  const relLabel = (p) => path.relative(repoRoot, p).replace(/\\/g, "/");

  // 1. Pastikan tidak dijalankan di checkout root lama (Nov 2026) yang belum memiliki landing/package.json
  const landingPkgPath = path.join(repoRoot, "landing/package.json");
  const backendPkgPath = path.join(repoRoot, "backend/package.json");
  const frontendPkgPath = path.join(repoRoot, "frontend/package.json");

  if (!fs.existsSync(landingPkgPath) || !fs.existsSync(backendPkgPath) || !fs.existsSync(frontendPkgPath)) {
    errors.push(
      `[SALAH WORKTREE] Direktori "${repoRoot}" tidak memiliki paket lengkap (backend/frontend/landing). ` +
        `Jangan bekerja di root checkout lama (feat/calc-bni-20261115)! Pindah ke worktree aktif di .ops-private/worktree-* sesuai docs/ACTIVE_WORKTREES.md.`
    );
    return { ok: false, errors, stats: { scannedFiles: 0 } };
  }

  // 2. Pastikan seluruh berkas kontrak lintas-AI & penangkal legacy utuh
  if (!skipAiDocChecks) {
    for (const rel of REQUIRED_AI_FILES) {
      const abs = path.join(repoRoot, rel);
      if (!fs.existsSync(abs) || fs.statSync(abs).size < 100) {
        errors.push(`[KONTRAK AI HILANG] Berkas wajib "${rel}" tidak ditemukan atau kosong.`);
      }
    }
    const aiPointerFiles = [
      "AGENTS.md",
      "CLAUDE.md",
      ".github/copilot-instructions.md",
      ".cursor/rules/00-project-contract.mdc",
      ".clinerules",
      ".windsurfrules"
    ];
    for (const rel of aiPointerFiles) {
      const abs = path.join(repoRoot, rel);
      if (fs.existsSync(abs)) {
        const txt = fs.readFileSync(abs, "utf8");
        if (!txt.includes("ARCHITECTURE_MAP.md") || !txt.includes("check-invariants.mjs")) {
          errors.push(
            `[KONTRAK AI TIDAK SINKRON] "${rel}" wajib merujuk ke docs/ARCHITECTURE_MAP.md dan ops/check-invariants.mjs.`
          );
        }
      }
    }
    const legacyChecks = [
      { rel: "README.md", marker: "ARCHITECTURE_MAP.md" },
      { rel: "docker-compose.yml", marker: "WARNING FOR AI AGENTS" },
      { rel: "database/schema.postgres.sql", marker: "TIDAK DIPAKAI DI PRODUKSI" }
    ];
    for (const item of legacyChecks) {
      const abs = path.join(repoRoot, item.rel);
      if (fs.existsSync(abs) && !fs.readFileSync(abs, "utf8").includes(item.marker)) {
        errors.push(
          `[PENANGKAL LEGACY HILANG] "${item.rel}" kehilangan banner peringatan anti-halu (${item.marker}).`
        );
      }
    }
  }

  // 3. Validasi import & allowlist dependency di backend/src
  const backendAllowedDeps = readAllowedDeps(backendPkgPath, { includeDev: false });
  const backendFiles = collectSourceFiles(backendSrcDir);
  for (const file of backendFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const specs = extractModuleSpecifiers(raw);
    for (const { specifier, line } of specs) {
      if (specifier.startsWith("./") || specifier.startsWith("../")) {
        const resolved = resolveLocalImport(file, specifier, null);
        if (!resolved) {
          errors.push(
            `[IMPORT FILE FIKTIF] ${relLabel(file)}:${line} mengimpor "${specifier}" yang TIDAK ADA di disk.`
          );
        } else if (!isInsideDir(resolved, path.dirname(backendSrcDir))) {
          errors.push(
            `[ISOLASI BACKEND DILANGGAR] ${relLabel(file)}:${line} mengimpor keluar dari backend/: "${specifier}".`
          );
        }
      } else {
        if (NODE_BUILTINS.has(specifier)) continue;
        const pkgName = parseBarePackageName(specifier);
        if (!backendAllowedDeps.has(pkgName)) {
          errors.push(
            `[PAKET HALU DI BACKEND] ${relLabel(file)}:${line} mengimpor "${specifier}", padahal "${pkgName}" TIDAK ada di backend/package.json! ` +
              `Backend hanya mengizinkan [${[...backendAllowedDeps].join(", ")}] + modul bawaan Node 24 (node:sqlite, node:crypto, node:zlib, dll.).`
          );
        }
      }
    }
  }

  // 4. Validasi import & allowlist dependency di frontend/src
  const frontendAllowedDeps = readAllowedDeps(frontendPkgPath, { includeDev: true });
  const frontendFiles = collectSourceFiles(frontendSrcDir);
  const frontendSurfaceRoot = path.dirname(frontendSrcDir);
  for (const file of frontendFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const specs = extractModuleSpecifiers(raw);
    for (const { specifier, line } of specs) {
      if (specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("@/")) {
        const resolved = resolveLocalImport(file, specifier, frontendSrcDir);
        if (!resolved) {
          errors.push(
            `[IMPORT FILE FIKTIF] ${relLabel(file)}:${line} mengimpor "${specifier}" yang TIDAK ADA di frontend/src.`
          );
        } else if (!isInsideDir(resolved, frontendSurfaceRoot)) {
          errors.push(
            `[ISOLASI FRONTEND DILANGGAR] ${relLabel(file)}:${line} mengimpor keluar dari frontend/: "${specifier}".`
          );
        }
      } else {
        if (specifier.startsWith("node:") || NODE_BUILTINS.has(specifier)) {
          errors.push(
            `[MODUL NODE DI BROWSER] ${relLabel(file)}:${line} mengimpor modul server "${specifier}" di kode browser React.`
          );
          continue;
        }
        const pkgName = parseBarePackageName(specifier);
        if (!frontendAllowedDeps.has(pkgName)) {
          errors.push(
            `[PAKET HALU DI FRONTEND] ${relLabel(file)}:${line} mengimpor "${specifier}", padahal "${pkgName}" TIDAK terdaftar di frontend/package.json!`
          );
        }
      }
    }
  }

  // 5. Validasi isolasi ketat landing/src (0 import dari frontend/backend & hanya /api/public/*)
  const landingAllowedDeps = readAllowedDeps(landingPkgPath, { includeDev: true });
  const landingFiles = collectSourceFiles(landingSrcDir);
  const landingSurfaceRoot = path.dirname(landingSrcDir);
  const apiPathRegex = /\/api\/[A-Za-z0-9_/-]*/g;
  for (const file of landingFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const specs = extractModuleSpecifiers(raw);
    for (const { specifier, line } of specs) {
      if (specifier.includes("frontend/") || specifier.includes("backend/")) {
        errors.push(
          `[KEBOCORAN ISOLASI LANDING] ${relLabel(file)}:${line} mengimpor "${specifier}". landing/ DILARANG mengimpor dari frontend/ atau backend/!`
        );
        continue;
      }
      if (specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("@/")) {
        const resolved = resolveLocalImport(file, specifier, landingSrcDir);
        if (!resolved) {
          errors.push(
            `[IMPORT FILE FIKTIF] ${relLabel(file)}:${line} mengimpor "${specifier}" yang TIDAK ADA di landing/src.`
          );
        } else if (!isInsideDir(resolved, landingSurfaceRoot)) {
          errors.push(
            `[KEBOCORAN ISOLASI LANDING] ${relLabel(file)}:${line} mengimpor berkas di luar landing/: "${specifier}".`
          );
        }
      } else {
        if (specifier.startsWith("node:") || NODE_BUILTINS.has(specifier)) {
          errors.push(
            `[MODUL NODE DI LANDING] ${relLabel(file)}:${line} mengimpor modul server "${specifier}" di kode browser landing.`
          );
          continue;
        }
        const pkgName = parseBarePackageName(specifier);
        if (!landingAllowedDeps.has(pkgName)) {
          errors.push(
            `[PAKET HALU DI LANDING] ${relLabel(file)}:${line} mengimpor "${specifier}", padahal "${pkgName}" TIDAK ada di landing/package.json! ` +
              `landing/ hanya mengizinkan [${[...landingAllowedDeps].join(", ")}].`
          );
        }
      }
    }

    const cleanCode = stripCommentsPreserveLines(raw);
    let apiMatch;
    while ((apiMatch = apiPathRegex.exec(cleanCode)) !== null) {
      const apiPath = apiMatch[0];
      const allowedPublic =
        apiPath === "/api/public/config" ||
        apiPath.startsWith("/api/public/config/") ||
        apiPath === "/api/public/leads" ||
        apiPath.startsWith("/api/public/leads/");
      if (!allowedPublic) {
        const line = lineNumberAt(cleanCode, apiMatch.index);
        errors.push(
          `[ENDPOINT INTERNAL BOCOR KE LANDING] ${relLabel(file)}:${line} memanggil "${apiPath}". ` +
            `Vhost publik hanya mengizinkan GET /api/public/config dan POST /api/public/leads!`
        );
      }
    }
  }

  // 6. Validasi kontrak skema ROLES, COLLECTIONS, guard DB produksi, dan guard Express CWE-178
  const schemaFile = path.join(backendSrcDir, "db/state-schema.js");
  if (fs.existsSync(schemaFile)) {
    const schemaMod = await import(pathToFileURL(schemaFile).href);
    const actualRoles = Array.isArray(schemaMod.ROLES) ? schemaMod.ROLES : [];
    const actualCols = Array.isArray(schemaMod.COLLECTIONS) ? schemaMod.COLLECTIONS : [];
    if (JSON.stringify(actualRoles) !== JSON.stringify(EXPECTED_ROLES)) {
      errors.push(
        `[KONTRAK ROLE BERUBAH/HALU] ROLES di state-schema.js adalah ${JSON.stringify(actualRoles)}, seharusnya ${JSON.stringify(EXPECTED_ROLES)}.`
      );
    }
    for (const col of EXPECTED_COLLECTIONS) {
      if (!actualCols.includes(col)) {
        errors.push(`[KOLEKSI WAJIB HILANG] "${col}" hilang dari COLLECTIONS di state-schema.js.`);
      }
    }
  } else if (!options.allowPartialBackendFixture) {
    errors.push(`[FILE INTI HILANG] backend/src/db/state-schema.js tidak ditemukan.`);
  }

  const dbFile = path.join(backendSrcDir, "db/database.js");
  if (fs.existsSync(dbFile)) {
    const dbSrc = fs.readFileSync(dbFile, "utf8");
    if (!dbSrc.includes("PRODUCTION_DATABASE_REQUIRED") || !dbSrc.includes("PRODUCTION_DATABASE_INVALID")) {
      errors.push(
        `[GUARD DB PRODUKSI RUSAK] backend/src/db/database.js wajib mempertahankan guard PRODUCTION_DATABASE_REQUIRED dan PRODUCTION_DATABASE_INVALID.`
      );
    }
  } else if (!options.allowPartialBackendFixture) {
    errors.push(`[FILE INTI HILANG] backend/src/db/database.js tidak ditemukan.`);
  }

  const serverFile = path.join(backendSrcDir, "server.js");
  if (fs.existsSync(serverFile)) {
    const serverSrc = fs.readFileSync(serverFile, "utf8");
    const requiredServerMarkers = [
      { marker: "req.path.toLowerCase()", desc: "normalisasi mixed-case path (CWE-178)" },
      { marker: "x-requested-with", desc: "CSRF custom header guard" },
      { marker: "x-lp-surface", desc: "Public Surface Guard (public-landing)" },
      { marker: "function nextUniqueDocNo(", desc: "generator nomor dokumen anti-bentrok" }
    ];
    const lowerServerSrc = serverSrc.toLowerCase();
    for (const reqItem of requiredServerMarkers) {
      const hit =
        reqItem.marker === "x-requested-with" || reqItem.marker === "x-lp-surface"
          ? lowerServerSrc.includes(reqItem.marker)
          : serverSrc.includes(reqItem.marker);
      if (!hit) {
        errors.push(
          `[GUARD SERVER RUSAK] backend/src/server.js kehilangan ${reqItem.desc} (${reqItem.marker}).`
        );
      }
    }
  } else if (!options.allowPartialBackendFixture) {
    errors.push(`[FILE INTI HILANG] backend/src/server.js tidak ditemukan.`);
  }

  return {
    ok: errors.length === 0,
    errors,
    stats: {
      scannedFiles: backendFiles.length + frontendFiles.length + landingFiles.length,
      backendFiles: backendFiles.length,
      frontendFiles: frontendFiles.length,
      landingFiles: landingFiles.length
    }
  };
}

const isDirectCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  const started = Date.now();
  const result = await runInvariantChecks();
  const elapsedMs = Date.now() - started;
  if (!result.ok) {
    console.error(`\n❌ CHECK-INVARIANTS GAGAL (${result.errors.length} pelanggaran ditemukan dalam ${elapsedMs}ms):`);
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    console.error(`\nBaca docs/ARCHITECTURE_MAP.md dan perbaiki pelanggaran di atas sebelum lanjut.\n`);
    process.exit(1);
  }
  console.log(
    `✅ CHECK-INVARIANTS LULUS (${result.stats.scannedFiles} berkas sumber: ` +
      `backend=${result.stats.backendFiles}, frontend=${result.stats.frontendFiles}, landing=${result.stats.landingFiles} ` +
      `diverifikasi dalam ${elapsedMs}ms).`
  );
}
