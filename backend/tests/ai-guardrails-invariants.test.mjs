import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT =
  process.env.REPO_ROOT && fs.existsSync(path.join(process.env.REPO_ROOT, "landing/package.json"))
    ? process.env.REPO_ROOT
    : path.resolve(__dirname, "../..");

const { runInvariantChecks } = await import(
  new URL(`file:///${path.join(ROOT, "ops/check-invariants.mjs").replace(/\\/g, "/")}`).href
);

test("Multi-AI Anti-Halu Guardrails: repository passes all architecture, import, isolation, and security invariants", async () => {
  const localBackendSrc = path.resolve(__dirname, "../src");
  const localFrontendSrc = fs.existsSync(path.resolve(__dirname, "../../frontend/src"))
    ? path.resolve(__dirname, "../../frontend/src")
    : path.join(ROOT, "frontend/src");
  const localLandingSrc = fs.existsSync(path.resolve(__dirname, "../../landing/src"))
    ? path.resolve(__dirname, "../../landing/src")
    : path.join(ROOT, "landing/src");

  const result = await runInvariantChecks({
    repoRoot: ROOT,
    backendSrcDir: localBackendSrc,
    frontendSrcDir: localFrontendSrc,
    landingSrcDir: localLandingSrc
  });

  assert.equal(
    result.ok,
    true,
    `Pelanggaran invarian arsitektur terdeteksi:\n${result.errors.join("\n")}`
  );
  assert.ok(result.stats.backendFiles >= 20, "Harus memindai berkas sumber backend");
  assert.ok(result.stats.frontendFiles >= 40, "Harus memindai berkas sumber frontend");
  assert.ok(result.stats.landingFiles >= 8, "Harus memindai berkas sumber landing");
});

test("Multi-AI Anti-Halu Guardrails: catches hallucinated npm packages, missing relative files, and landing leaks", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lp-ai-guard-test-"));
  try {
    fs.mkdirSync(path.join(tmpDir, "backend/src"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "frontend/src"), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, "landing/src"), { recursive: true });

    fs.writeFileSync(
      path.join(tmpDir, "backend/package.json"),
      JSON.stringify({ dependencies: { express: "^4.21.2" } })
    );
    fs.writeFileSync(
      path.join(tmpDir, "frontend/package.json"),
      JSON.stringify({ dependencies: { react: "^18.3.1" } })
    );
    fs.writeFileSync(
      path.join(tmpDir, "landing/package.json"),
      JSON.stringify({ dependencies: { react: "^18.3.1" } })
    );

    // 1. Hallucinated package `better-sqlite3` & missing local file in backend
    fs.writeFileSync(
      path.join(tmpDir, "backend/src/fake.js"),
      `import Database from "better-sqlite3";\nimport { ghost } from "./tidak-ada.js";\n`
    );

    // 2. Cross-surface import from frontend & internal API leak in landing
    fs.writeFileSync(
      path.join(tmpDir, "landing/src/leak.jsx"),
      `import api from "../../frontend/src/api.js";\nexport const fn = () => fetch("/api/users");\n`
    );

    const result = await runInvariantChecks({
      repoRoot: tmpDir,
      skipAiDocChecks: true,
      allowPartialBackendFixture: true
    });

    assert.equal(result.ok, false, "Harus menggagalkan kode halu");
    assert.ok(
      result.errors.some((e) => e.includes("[PAKET HALU DI BACKEND]") && e.includes("better-sqlite3")),
      "Harus menangkap paket halu better-sqlite3"
    );
    assert.ok(
      result.errors.some((e) => e.includes("[IMPORT FILE FIKTIF]") && e.includes("./tidak-ada.js")),
      "Harus menangkap import file lokal fiktif"
    );
    assert.ok(
      result.errors.some((e) => e.includes("[KEBOCORAN ISOLASI LANDING]")),
      "Harus menangkap kebocoran import frontend ke landing"
    );
    assert.ok(
      result.errors.some((e) => e.includes("[ENDPOINT INTERNAL BOCOR KE LANDING]") && e.includes("/api/users")),
      "Harus menangkap endpoint internal /api/users di landing"
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
