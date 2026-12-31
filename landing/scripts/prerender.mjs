import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LANDING_ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(LANDING_ROOT, "dist");
const SSR_DIR = path.join(LANDING_ROOT, "dist-ssr");
const TEMPLATE_PATH = path.join(DIST_DIR, "index.html");

function getBuildDateWibIso() {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function injectRouteIntoTemplate(templateHtml, headTags, appHtml) {
  const seoRegex = /<!--LP_SEO_HEAD_START-->[\s\S]*?<!--LP_SEO_HEAD_END-->/;
  if (!seoRegex.test(templateHtml)) {
    throw new Error("Template dist/index.html missing <!--LP_SEO_HEAD_START-->...<!--LP_SEO_HEAD_END--> markers.");
  }
  const rootMarker = "<!--LP_PRERENDER_HTML-->";
  if (!templateHtml.includes(rootMarker)) {
    throw new Error("Template dist/index.html missing <!--LP_PRERENDER_HTML--> marker.");
  }
  return templateHtml
    .replace(seoRegex, headTags)
    .replace(rootMarker, appHtml);
}

function buildNotFoundHtml(templateHtml) {
  const cssMatches = templateHtml.match(/<link[^>]+rel="stylesheet"[^>]*>/g) || [];
  const cssLinks = cssMatches.join("\n    ");
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#351080" />
    <meta name="robots" content="noindex, nofollow" />
    <title>404 — Halaman Tidak Ditemukan | Layanan Pensiunan</title>
    <meta name="description" content="Halaman yang Bapak/Ibu cari tidak tersedia. Kembali ke Beranda Layanan Pensiunan untuk simulasi kredit pensiun dan prapensiun gratis Rp 0." />
    <link rel="icon" type="image/png" href="/brand/favicon.png" />
    ${cssLinks}
  </head>
  <body class="min-h-screen bg-[#F6F5F2] text-[#17223B]">
    <main class="mx-auto flex min-h-screen max-w-[680px] flex-col items-center justify-center px-5 py-14 text-center">
      <div class="mb-6 flex items-center justify-center gap-3">
        <img src="/brand/layanan-pensiunan-logo-horizontal.webp" alt="Layanan Pensiunan" class="h-9 w-auto object-contain" />
        <span class="h-5 w-px bg-[#17223B]/15" aria-hidden="true"></span>
        <img src="/brand/logo-pt-ken.png" alt="PT Kolaborasi Ekosistem Nusantara" class="h-7 w-auto object-contain" />
      </div>
      <div class="w-full rounded-2xl border border-[#17223B]/12 bg-white p-7 shadow-sm sm:p-10">
        <p class="text-[13px] font-semibold text-[#046C4E]">Halaman Tidak Ditemukan (404)</p>
        <h1 class="mt-2 font-display text-[26px] font-extrabold leading-tight text-[#17223B] sm:text-[32px]">
          Maaf, halaman yang Bapak/Ibu tuju tidak tersedia.
        </h1>
        <p class="mt-3 text-[15px] leading-[1.7] text-[#17223B]/78">
          Alamat tautan mungkin sudah berubah atau keliru ketik. Bapak/Ibu dapat kembali ke halaman utama untuk simulasi kredit pensiun, program prapensiun, atau melihat cabang terdekat gratis (Rp 0).
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a href="/" class="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#351080] px-5 text-[14.5px] font-bold text-white hover:bg-[#290C66]">
            Kembali ke Beranda
          </a>
          <a href="/simulasi-kredit-pensiunan" class="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#046C4E] px-5 text-[14.5px] font-bold text-white hover:bg-[#03543F]">
            Simulasi Kredit Pensiun
          </a>
        </div>
        <nav aria-label="Tautan Utama" class="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#17223B]/10 pt-5 text-[13.5px] font-semibold text-[#351080]">
          <a href="/kredit-prapensiun" class="hover:underline">Program Prapensiun</a>
          <a href="/take-over-kredit-pensiun" class="hover:underline">Take Over</a>
          <a href="/cabang" class="hover:underline">7 Kanwil &amp; 29 Cabang</a>
          <a href="/panduan" class="hover:underline">Panduan</a>
          <a href="/tentang-kami" class="hover:underline">Tentang PT KEN</a>
        </nav>
        <p class="mt-5 text-[12.5px] text-[#475569]">
          Butuh bantuan langsung? WhatsApp Resmi: <a href="https://wa.me/6285121142064" rel="noopener noreferrer" class="font-bold text-[#046C4E] hover:underline">0851 2114 2064 (Peni)</a>
        </p>
      </div>
    </main>
  </body>
</html>
`;
}

function buildSitemapXml(routes, buildDateIso) {
  const urls = routes
    .map((route) => {
      const loc = route.path === "/" ? "https://layananpensiunan.id/" : `https://layananpensiunan.id${route.path}`;
      return [
        "  <url>",
        `    <loc>${loc}</loc>`,
        `    <lastmod>${buildDateIso}</lastmod>`,
        `    <changefreq>${route.changefreq || "monthly"}</changefreq>`,
        `    <priority>${route.priority || "0.8"}</priority>`,
        "  </url>"
      ].join("\n");
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

async function main() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(`Built client template not found at ${TEMPLATE_PATH}`);
  }
  const ssrEntryPath = path.join(SSR_DIR, "entry-prerender.js");
  if (!fs.existsSync(ssrEntryPath)) {
    throw new Error(`SSR entry bundle not found at ${ssrEntryPath}`);
  }

  const templateHtml = fs.readFileSync(TEMPLATE_PATH, "utf8");
  const ssrMod = await import(pathToFileURL(ssrEntryPath).href);
  const routes = ssrMod.getAllCanonicalRoutes();
  const buildDateIso = getBuildDateWibIso();

  if (!Array.isArray(routes) || routes.length !== 20) {
    throw new Error(`Expected exactly 20 canonical routes, got ${routes?.length}`);
  }

  for (const route of routes) {
    const { html, headTags } = ssrMod.renderRoute(route.path, buildDateIso);
    if (!html || !html.includes("<h1")) {
      throw new Error(`Prerendered output for ${route.path} is missing <h1> content.`);
    }
    const finalHtml = injectRouteIntoTemplate(templateHtml, headTags, html);
    const outPath =
      route.path === "/"
        ? path.join(DIST_DIR, "index.html")
        : path.join(DIST_DIR, ...route.path.slice(1).split("/"), "index.html");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, finalHtml, "utf8");
  }

  // Generate 404.html
  fs.writeFileSync(path.join(DIST_DIR, "404.html"), buildNotFoundHtml(templateHtml), "utf8");

  // Generate sitemap.xml
  fs.writeFileSync(path.join(DIST_DIR, "sitemap.xml"), buildSitemapXml(routes, buildDateIso), "utf8");

  // Clean up temporary dist-ssr output
  fs.rmSync(SSR_DIR, { recursive: true, force: true });

  console.log(`[SSG] Prerendered ${routes.length} canonical routes + 404.html + sitemap.xml (lastmod=${buildDateIso}).`);
}

main().catch((err) => {
  console.error("[SSG] Prerender failed:", err);
  process.exit(1);
});
