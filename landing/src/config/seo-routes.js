import { SITE_CONTENT } from "./site-content.js";

export const SITE_ORIGIN = "https://layananpensiunan.id";
export const SITE_NAME = "Layanan Pensiunan";
export const ORG_NAME = "PT Kolaborasi Ekosistem Nusantara (KEN)";
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/brand/og-preview.jpg`;
export const PUBLISHED_DATE = "2026-11-22";

export const BRANCH_COVERAGE_DETAILS = {
  MEDAN: {
    label: "Cabang Medan",
    coverage: "Kota Medan, Binjai, Deli Serdang, Karo & sekitarnya",
    keywords: ["medan", "binjai", "deli serdang", "karo"]
  },
  PEMATANGSIANTAR: {
    label: "Cabang Pematangsiantar",
    coverage:
      "Pematangsiantar, Simalungun, Tebing Tinggi, Toba, Asahan, Batu Bara, Humbahas & Tapanuli",
    keywords: [
      "pematangsiantar",
      "siantar",
      "simalungun",
      "tebing tinggi",
      "toba",
      "asahan",
      "batu bara",
      "humbahas",
      "tapanuli"
    ]
  },
  NIAS: {
    label: "Cabang Nias",
    coverage: "Gunungsitoli, Nias Selatan, Nias Utara & Nias Barat",
    keywords: ["nias", "gunungsitoli", "gunung sitoli"]
  },
  "BANDA ACEH": {
    label: "Cabang Banda Aceh",
    coverage: "Banda Aceh, Aceh Besar, Lhokseumawe & Aceh Barat",
    keywords: ["banda aceh", "aceh", "lhokseumawe"]
  },
  PEKANBARU: {
    label: "Cabang Pekanbaru",
    coverage: "Pekanbaru, Dumai, Kampar, Rokan & wilayah Riau",
    keywords: ["pekanbaru", "riau", "dumai", "kampar", "rokan"]
  },
  PADANG: {
    label: "Cabang Padang",
    coverage: "Padang, Bukittinggi, Agam, Solok & Sumatera Barat",
    keywords: ["padang", "sumbar", "bukittinggi", "agam", "solok"]
  },
  PALEMBANG: {
    label: "Cabang Palembang",
    coverage: "Palembang, Ogan Ilir, Banyuasin, Prabumulih & Sumatera Selatan",
    keywords: ["palembang", "sumsel", "ogan ilir", "banyuasin", "prabumulih"]
  },
  "BANDAR LAMPUNG": {
    label: "Cabang Bandar Lampung",
    coverage: "Bandar Lampung, Metro, Lampung Selatan & wilayah Lampung",
    keywords: ["bandar lampung", "lampung", "metro"]
  },
  "PUSAT JAKARTA": {
    label: "Kantor Pusat Jakarta",
    coverage: "DKI Jakarta (Jakarta Pusat, Selatan, Timur, Barat & Utara)",
    keywords: ["jakarta", "pusat jakarta", "dki"]
  },
  BOGOR: {
    label: "Cabang Bogor & Depok",
    coverage: "Kota Bogor, Kab. Bogor & Kota Depok",
    keywords: ["bogor", "depok"]
  },
  TANGERANG: {
    label: "Cabang Tangerang",
    coverage: "Kota Tangerang, Tangerang Selatan (Tangsel) & Kab. Tangerang",
    keywords: ["tangerang", "tangsel"]
  },
  BEKASI: {
    label: "Cabang Bekasi",
    coverage: "Kota Bekasi, Kab. Bekasi & sekitarnya",
    keywords: ["bekasi", "cikarang"]
  },
  SERANG: {
    label: "Cabang Serang",
    coverage: "Kota Serang, Cilegon, Pandeglang & Lebak (Banten)",
    keywords: ["serang", "banten", "cilegon", "pandeglang", "lebak"]
  },
  BANDUNG: {
    label: "Cabang Bandung",
    coverage: "Kota Bandung, Kab. Bandung, Bandung Barat & Cimahi",
    keywords: ["bandung", "cimahi"]
  },
  CIREBON: {
    label: "Cabang Cirebon",
    coverage: "Kota/Kab. Cirebon, Indramayu, Majalengka & Kuningan",
    keywords: ["cirebon", "indramayu", "majalengka", "kuningan"]
  },
  TASIKMALAYA: {
    label: "Cabang Tasikmalaya",
    coverage: "Tasikmalaya, Garut, Ciamis, Banjar & Pangandaran",
    keywords: ["tasikmalaya", "tasik", "garut", "ciamis", "banjar", "pangandaran"]
  },
  SUKABUMI: {
    label: "Cabang Sukabumi",
    coverage: "Kota/Kab. Sukabumi & Cianjur",
    keywords: ["sukabumi", "cianjur"]
  },
  SEMARANG: {
    label: "Cabang Semarang",
    coverage: "Kota Semarang, Kendal, Demak & Salatiga",
    keywords: ["semarang", "kendal", "demak", "salatiga"]
  },
  SOLO: {
    label: "Cabang Solo (Surakarta)",
    coverage: "Surakarta (Solo), Sukoharjo, Klaten, Boyolali, Karanganyar & Sragen",
    keywords: ["solo", "surakarta", "sukoharjo", "klaten", "boyolali", "karanganyar", "sragen"]
  },
  YOGYAKARTA: {
    label: "Cabang Yogyakarta",
    coverage: "Kota Yogyakarta, Sleman, Bantul, Kulon Progo & Gunungkidul",
    keywords: ["yogyakarta", "jogja", "sleman", "bantul", "kulon progo", "gunungkidul"]
  },
  PURWOKERTO: {
    label: "Cabang Purwokerto",
    coverage: "Purwokerto (Banyumas), Cilacap, Purbalingga & Banjarnegara",
    keywords: ["purwokerto", "banyumas", "cilacap", "purbalingga", "banjarnegara"]
  },
  SURABAYA: {
    label: "Cabang Surabaya",
    coverage: "Kota Surabaya, Sidoarjo, Gresik & Mojokerto",
    keywords: ["surabaya", "sidoarjo", "gresik", "mojokerto"]
  },
  MALANG: {
    label: "Cabang Malang",
    coverage: "Kota/Kab. Malang, Kota Batu, Pasuruan & Probolinggo",
    keywords: ["malang", "batu", "pasuruan", "probolinggo"]
  },
  JEMBER: {
    label: "Cabang Jember",
    coverage: "Jember, Banyuwangi, Lumajang & Situbondo",
    keywords: ["jember", "banyuwangi", "lumajang", "situbondo"]
  },
  DENPASAR: {
    label: "Cabang Denpasar",
    coverage: "Denpasar, Badung, Gianyar, Tabanan, Buleleng & seluruh Bali",
    keywords: ["denpasar", "bali", "badung", "gianyar", "tabanan", "buleleng"]
  },
  MATARAM: {
    label: "Cabang Mataram",
    coverage: "Mataram, Lombok, Sumbawa, Bima & Kupang (NTB & NTT)",
    keywords: ["mataram", "lombok", "ntb", "ntt", "sumbawa", "bima", "kupang"]
  },
  BALIKPAPAN: {
    label: "Cabang Balikpapan",
    coverage: "Balikpapan, Samarinda, Kutai Kartanegara & Kalimantan Timur",
    keywords: ["balikpapan", "samarinda", "kutai", "kaltim"]
  },
  BANJARMASIN: {
    label: "Cabang Banjarmasin",
    coverage: "Banjarmasin, Banjarbaru, Barito & Kalimantan Selatan",
    keywords: ["banjarmasin", "banjarbaru", "barito", "kalsel"]
  },
  MAKASSAR: {
    label: "Cabang Makassar",
    coverage: "Makassar, Gowa, Maros, Parepare, Bone & Sulawesi Selatan",
    keywords: ["makassar", "ujung pandang", "gowa", "maros", "parepare", "bone", "sulsel"]
  },
  MANADO: {
    label: "Cabang Manado",
    coverage: "Manado, Minahasa, Tomohon, Bitung, Ambon & Jayapura",
    keywords: ["manado", "minahasa", "tomohon", "bitung", "ambon", "jayapura", "sulut"]
  }
};

export const KANWIL_SLUG_BY_CODE = {
  "WIL-1": "sumatera-bagian-utara",
  "WIL-2": "sumatera-tengah-selatan",
  "WIL-3": "jabodetabek-banten",
  "WIL-4": "jawa-barat",
  "WIL-5": "jawa-tengah-diy",
  "WIL-6": "jatim-bali-nusra",
  "WIL-7": "kalimantan-sulawesi-indonesia-timur"
};

export const PROGRAM_COMPARISON_TABLE = {
  caption: "Perbandingan 3 Program Pembiayaan Pensiun & Prapensiun di Layanan Pensiunan",
  headers: ["Aspek Utama", "Kredit Pensiun Murni", "Program Prapensiun", "Take Over Kredit Pensiun"],
  rows: [
    [
      "Peserta Sasaran",
      "Penerima pensiun bulanan TASPEN, ASABRI, Dapen BUMN, serta janda/duda pensiun",
      "Pegawai aktif ASN/PNS, TNI/Polri & BUMN usia 50–59 tahun menjelang purnabakti",
      "Pensiunan atau prapensiun yang masih memiliki cicilan kredit aktif di tempat lain"
    ],
    [
      "Tujuan Utama",
      "Modal usaha, renovasi rumah, pendidikan/hajatan anak, atau kebutuhan keluarga",
      "Persiapan modal usaha dan dana transisi 1–10 tahun sebelum Tanggal Mulai Pensiun (TMT)",
      "Melunasi pinjaman lama agar potongan gaji bulanan lebih ringan & sisa gaji lega"
    ],
    [
      "Estimasi Plafon & Tenor",
      "Indikatif Rp 10 Juta – Rp 300 Juta, tenor fleksibel hingga usia lunas sesuai bank mitra",
      "Menyesuaikan sisa masa dinas aktif menuju TMT serta batas usia lunas bank mitra",
      "Dihitung mencakup pelunasan pokok lama ditambah tambahan dana bersih bila dibutuhkan"
    ],
    [
      "Biaya Konsultasi & Unggah KTP",
      "Rp 0 (Gratis), tanpa unggah foto KTP/SK di website",
      "Rp 0 (Gratis), tanpa unggah foto KTP/SK di website",
      "Rp 0 (Gratis), lembar hitung terima bersih diserahkan tertulis oleh petugas cabang"
    ]
  ]
};

const ARTICLE_BY_ID = Object.fromEntries(
  SITE_CONTENT.education.articles.map((art) => [art.id, art])
);

const GUIDE_SEO_EXTRAS = {
  "beda-pensiun-prapensiun-takeover": {
    title: "Beda Kredit Pensiun Murni, Prapensiun & Take Over | Panduan Layanan Pensiunan",
    description:
      "Pahami perbedaan kredit pensiun murni (TASPEN/ASABRI/BUMN), program prapensiun pegawai aktif usia 50–59 tahun, dan take over cicilan sebelum mengajukan.",
    answerFirst:
      "Kredit Pensiun Murni ditujukan bagi penerima manfaat pensiun bulanan yang sudah memegang SK Pensiun. Program Prapensiun melayani pegawai aktif ASN, TNI/Polri, dan BUMN usia 50–59 tahun sebelum Tanggal Mulai Pensiun (TMT). Sementara Take Over membantu melunasi pinjaman lama agar potongan gaji bulanan kembali ringan. Seluruh simulasi awal di Layanan Pensiunan gratis Rp 0.",
    comparisonTable: PROGRAM_COMPARISON_TABLE,
    faqs: [
      {
        question: "Apakah pensiunan janda atau duda dapat mengajukan kredit pensiun murni?",
        answer:
          "Ya, penerima manfaat pensiun janda, duda, atau warakawuri dari TASPEN, ASABRI, maupun Dapen BUMN dapat mengikuti simulasi dan pendampingan sesuai syarat bank mitra."
      },
      {
        question: "Kapan waktu paling tepat mengajukan program Prapensiun?",
        answer:
          "Program Prapensiun umumnya dapat direncanakan mulai 1 hingga 10 tahun sebelum Tanggal Mulai Pensiun (TMT), dengan pilihan skema khusus bagi sisa dinas 3 tahun atau kurang."
      }
    ]
  },
  "plafon-vs-terima-bersih": {
    title: "Beda Plafon Pinjaman & Uang Terima Bersih Kredit Pensiun | Layanan Pensiunan",
    description:
      "Pelajari mengapa plafon kredit pensiun berbeda dari uang terima bersih yang masuk ke rekening serta komponen potongan wajar bank mitra secara transparan.",
    answerFirst:
      "Plafon pinjaman adalah total pokok pembiayaan yang tercantum dalam akad bank mitra, sedangkan uang terima bersih adalah nominal yang masuk ke rekening tabungan nasabah setelah dikurangi komponen baku bank seperti premi asuransi jiwa kredit, biaya administrasi atau provisi, blokir angsuran bila disyaratkan, serta pelunasan lama khusus take over. Konsultan cabang memberikan rincian tertulis gratis Rp 0.",
    comparisonTable: {
      caption: "Perbandingan Komponen Plafon Pinjaman vs. Uang Terima Bersih",
      headers: ["Komponen", "Plafon Pinjaman (Akad)", "Uang Terima Bersih (Cair ke Rekening)"],
      rows: [
        ["Definisi", "Total pokok pembiayaan yang disepakati pada perjanjian kredit", "Dana bersih yang benar-benar diterima di rekening tabungan nasabah"],
        ["Asuransi Jiwa Kredit", "Termasuk dalam perhitungan pembiayaan sesuai polis bank", "Dipangkas sekali di awal sesuai usia & tenor untuk melindungi ahli waris"],
        ["Administrasi / Provisi", "Mengikuti ketentuan resmi masing-masing bank mitra", "Dipotong langsung saat pencairan, tidak pernah ditransfer ke rekening pribadi"],
        ["Pelunasan Lama (Take Over)", "Dialokasikan untuk menutup fasilitas kredit sebelumnya", "Sisa dana setelah pelunasan lama masuk langsung ke rekening nasabah"]
      ]
    },
    faqs: SITE_CONTENT.faqs.slice(0, 2)
  },
  "batas-aman-cicilan": {
    title: "Cara Menjaga Batas Aman Cicilan Kredit Pensiun | Layanan Pensiunan",
    description:
      "Tips mengatur rasio cicilan aman kredit pensiun dan prapensiun agar sisa uang pensiun bulanan tetap lega untuk kebutuhan harian dan kesehatan keluarga.",
    answerFirst:
      "Batas aman cicilan kredit pensiun adalah angsuran bulanan yang tetap menyisakan uang pensiun cukup untuk belanja harian, kebutuhan rumah tangga, dan dana kesehatan. Pada kalkulator publik Layanan Pensiunan, rasio indikatif aman dijaga di kisaran maksimal 70% dari gaji pensiun sehingga minimal 30% penghasilan tetap di tangan setiap bulan, dengan konsultasi simulasi gratis Rp 0.",
    comparisonTable: {
      caption: "Ilustrasi Perbandingan Rasio Cicilan Bulanan & Sisa Uang di Tangan",
      headers: ["Skenario Rasio Cicilan", "Porsi Cicilan", "Sisa Uang Pensiun di Tangan", "Rekomendasi Perencanaan"],
      rows: [
        ["Zona Nyaman", "≤ 50% gaji pensiun", "≥ 50% tetap di tangan", "Sangat lega untuk belanja harian, kesehatan, dan cadangan darurat"],
        ["Zona Aman Maksimal", "51% – 70% gaji pensiun", "30% – 49% tetap di tangan", "Masih dalam batas rasio aman indikatif; pastikan tanpa cicilan lain"],
        ["Zona Terlalu Berat", "> 70% gaji pensiun", "< 30% tersisa", "Disarankan menurunkan plafon atau memperpanjang tenor sesuai batas usia"]
      ]
    },
    faqs: [SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[3]]
  },
  "asuransi-jiwa-kredit": {
    title: "Manfaat Asuransi Jiwa Kredit Pensiun bagi Ahli Waris | Layanan Pensiunan",
    description:
      "Penjelasan lugas mengenai perlindungan Asuransi Jiwa Kredit (AJK) pada pembiayaan pensiun agar sisa kewajiban tidak membebani pasangan maupun anak.",
    answerFirst:
      "Asuransi Jiwa Kredit (AJK) pada pembiayaan pensiun berfungsi melindungi keluarga apabila nasabah meninggal dunia di tengah masa cicilan. Sisa kewajiban pokok diselesaikan melalui klaim polis asuransi sesuai ketentuan bank mitra sehingga tidak membebani pasangan atau ahli waris. Rincian cakupan dan syarat polis dijelaskan terbuka oleh petugas cabang sebelum akad tanpa biaya awal Rp 0.",
    comparisonTable: {
      caption: "Ringkasan Perlindungan Asuransi Jiwa Kredit (AJK) untuk Keluarga Pensiunan",
      headers: ["Aspek Polis", "Dengan Perlindungan AJK Bank Mitra", "Hal yang Perlu Dipastikan Saat Akad"],
      rows: [
        ["Risiko Wafat di Masa Tenor", "Sisa kewajiban pokok diselesaikan melalui klaim asuransi sesuai syarat polis", "Pastikan keluarga menyimpan salinan ringkasan polis & kontak cabang"],
        ["Penentuan Premi", "Disesuaikan usia tepat pemohon, plafon, dan lama tenor", "Minta lembar rincian tertulis uang terima bersih sebelum tanda tangan"],
        ["Kejelasan Syarat", "Mengikuti ketentuan underwriting & polis bank mitra resmi", "Sampaikan riwayat kesehatan jujur agar klaim lancar di kemudian hari"]
      ]
    },
    faqs: [SITE_CONTENT.faqs[0], SITE_CONTENT.faqs[1]]
  },
  "ceklis-berkas-resmi": {
    title: "Ceklis Berkas Pengajuan Kredit Pensiun & Prapensiun (Tanpa Unggah KTP) | Layanan Pensiunan",
    description:
      "Daftar lengkap berkas asli kredit pensiun murni dan prapensiun yang disiapkan saat bertemu petugas cabang resmi — aman sesuai UU PDP tanpa unggah KTP di web.",
    answerFirst:
      "Pengajuan konsultasi di Layanan Pensiunan tidak memerlukan unggah foto KTP atau SK Pensiun di website demi perlindungan data pribadi (UU No. 27 Tahun 2022). Berkas asli seperti e-KTP, Kartu Keluarga, SK Pensiun dan Karip (atau SK dinas aktif bagi prapensiun), serta buku tabungan cukup disiapkan untuk dicocokkan langsung saat bertemu petugas cabang resmi.",
    comparisonTable: {
      caption: "Ceklis Persiapan Dokumen Pensiun Murni vs. Prapensiun (Disiapkan Tatap Muka)",
      headers: ["Jenis Dokumen", "Pensiun Murni (TASPEN/ASABRI/BUMN)", "Prapensiun (Pegawai Aktif 50–59 Thn)"],
      rows: [
        ["Identitas Keluarga", "e-KTP pemohon & pasangan, Kartu Keluarga, Buku Nikah / Akta Kematian (janda/duda)", "e-KTP pemohon & pasangan, Kartu Keluarga, Buku Nikah"],
        ["Dokumen Status", "SK Pensiun asli dan Kartu Identitas Pensiun (Karip)", "SK Pengangkatan / SK Pangkat terakhir & rincian gaji aktif"],
        ["Rekening & Pajak", "Buku tabungan penerima gaji pensiun & NPWP (bila dipersyaratkan plafon)", "Buku tabungan gaji aktif & NPWP (bila dipersyaratkan plafon)"],
        ["Unggah di Website?", "TIDAK — hanya ditunjukkan tatap muka ke petugas cabang resmi", "TIDAK — hanya ditunjukkan tatap muka ke petugas cabang resmi"]
      ]
    },
    faqs: [SITE_CONTENT.faqs[2], SITE_CONTENT.faqs[3]]
  },
  "ciri-resmi-vs-penipuan": {
    title: "5 Ciri Layanan Kredit Pensiun Resmi vs. Penipuan | Layanan Pensiunan",
    description:
      "Kenali perbedaan layanan pendampingan pembiayaan pensiun resmi PT KEN dibandingkan modus penipuan atau pinjaman ilegal agar keluarga dan orang tua tetap aman.",
    answerFirst:
      "Layanan pembiayaan pensiun resmi tidak pernah meminta transfer uang muka ke rekening pribadi, kode OTP, PIN ATM, maupun unggah KTP di website. Dana selalu dicairkan langsung oleh Bank Mitra resmi ke rekening tabungan atas nama nasabah sendiri, didampingi tatap muka oleh petugas cabang di 7 Kantor Wilayah dan 29 Kota Cabang dengan simulasi gratis Rp 0.",
    comparisonTable: {
      caption: "Perbandingan Layanan Pembiayaan Pensiun Resmi vs. Modus Penipuan",
      headers: ["Indikator Keamanan", "Layanan Resmi (PT KEN / Bank Mitra)", "Waspada Modus Penipuan / Pinjol Ilegal"],
      rows: [
        ["Biaya di Muka", "Rp 0 — konsultasi, simulasi & lembar terima bersih gratis", "Meminta transfer biaya admin/provisi/pelicin sebelum dana cair"],
        ["Kerahasiaan Data", "Tidak pernah meminta OTP, PIN ATM, password m-banking, atau foto KTP via web", "Meminta foto KTP/SK lewat chat acak atau meminta kode OTP SMS/WA"],
        ["Jalur Pencairan", "Cair langsung dari Bank Mitra berizin ke rekening atas nama nasabah", "Dana dari rekening pribadi atau aplikasi tidak berizin"],
        ["Pendampingan", "Tatap muka di 7 Kantor Wilayah & 29 Kota Cabang dengan alamat jelas", "Hanya lewat nomor anonim tanpa kantor cabang yang dapat dikunjungi"]
      ]
    },
    faqs: [SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[2]]
  }
};

function buildBranchRoutes() {
  return SITE_CONTENT.kanwilList.map((kw) => {
    const slug = KANWIL_SLUG_BY_CODE[kw.code];
    const cityLabels = kw.branches.map((b) => (BRANCH_COVERAGE_DETAILS[b]?.label || `Cabang ${b}`).replace(/^Cabang /, ""));
    const cityListText = cityLabels.join(", ");
    const rows = kw.branches.map((b) => {
      const detail = BRANCH_COVERAGE_DETAILS[b] || {
        label: `Cabang ${b}`,
        coverage: `${b} dan wilayah sekitarnya`
      };
      return [detail.label, detail.coverage, "Tatap Muka & Simulasi Gratis (Rp 0)"];
    });

    return {
      path: `/cabang/${slug}`,
      kind: "branch-region",
      kanwilCode: kw.code,
      title: `Kantor Cabang ${kw.name} (${cityListText}) | Layanan Pensiunan`,
      description: `Layanan simulasi dan pendampingan kredit pensiun, prapensiun, dan take over wilayah ${kw.name} mencakup ${cityListText}. Konsultasi gratis Rp 0 tanpa unggah KTP.`,
      eyebrow: `${kw.code} • Jaringan Cabang Resmi`,
      h1: `Kantor Wilayah ${kw.name} — ${kw.branches.length} Titik Layanan Cabang Resmi`,
      answerFirst: `Kantor Wilayah ${kw.name} (${kw.code}) dari Layanan Pensiunan (PT Kolaborasi Ekosistem Nusantara) melayani pendampingan tatap muka untuk pensiunan TASPEN, ASABRI, Dapen BUMN, serta pegawai aktif prapensiun di ${cityListText} dan kabupaten sekitarnya. Konsultasi, lembar hitung uang terima bersih, dan pengecekan berkas diberikan gratis Rp 0 tanpa unggah KTP.`,
      comparisonTable: {
        caption: `Daftar Titik Layanan & Cakupan Wilayah ${kw.name} (${kw.code})`,
        headers: ["Titik Cabang", "Cakupan Kota & Kabupaten Sekitar", "Bentuk Layanan"],
        rows
      },
      breadcrumbs: [
        { name: "Beranda", path: "/" },
        { name: "Jaringan Cabang", path: "/cabang" },
        { name: kw.name, path: `/cabang/${slug}` }
      ],
      faqs: [SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[2]],
      includeFaqSchema: true,
      priority: "0.8",
      changefreq: "monthly"
    };
  });
}

function buildGuideRoutes() {
  return SITE_CONTENT.education.articles.map((art) => {
    const extra = GUIDE_SEO_EXTRAS[art.id];
    return {
      path: `/panduan/${art.id}`,
      kind: "guide-detail",
      articleId: art.id,
      title: extra.title,
      description: extra.description,
      eyebrow: `Panduan ${art.category}`,
      h1: art.title,
      answerFirst: extra.answerFirst,
      comparisonTable: extra.comparisonTable,
      breadcrumbs: [
        { name: "Beranda", path: "/" },
        { name: "Panduan & Edukasi", path: "/panduan" },
        { name: art.title, path: `/panduan/${art.id}` }
      ],
      articleMeta: {
        headline: art.title,
        category: art.category,
        datePublished: PUBLISHED_DATE
      },
      faqs: extra.faqs,
      includeFaqSchema: true,
      priority: "0.8",
      changefreq: "monthly"
    };
  });
}

export const CANONICAL_ROUTES = [
  {
    path: "/",
    kind: "home",
    title: "Layanan Pensiunan — Simulasi Kredit Pensiun & Prapensiun Resmi (Rp 0)",
    description:
      "Layanan Pensiunan PT Kolaborasi Ekosistem Nusantara (KEN): simulasi awal kredit pensiun TASPEN/ASABRI/BUMN, program prapensiun 50–59 thn, dan take over gratis Rp 0 di 7 Kanwil & 29 Kota Cabang.",
    eyebrow: "PT Kolaborasi Ekosistem Nusantara (KEN)",
    h1: "Layanan Pensiunan — Simulasi Kredit Pensiun & Prapensiun Resmi (Rp 0)",
    answerFirst:
      "Layanan Pensiunan adalah unit layanan resmi PT Kolaborasi Ekosistem Nusantara (KEN) untuk simulasi cicilan dan pendampingan pembiayaan pensiun TASPEN, ASABRI, Dapen BUMN, program prapensiun usia 50–59 tahun, serta take over kredit pensiun. Konsultasi dan lembar hitung terima bersih tersedia gratis Rp 0 tanpa unggah KTP di 7 Kantor Wilayah dan 29 Kota Cabang.",
    comparisonTable: PROGRAM_COMPARISON_TABLE,
    breadcrumbs: [{ name: "Beranda", path: "/" }],
    faqs: SITE_CONTENT.faqs,
    includeFaqSchema: true,
    priority: "1.0",
    changefreq: "weekly"
  },
  {
    path: "/simulasi-kredit-pensiunan",
    kind: "program",
    presetId: "pinjam-baru",
    title: "Simulasi Kredit Pensiunan TASPEN, ASABRI & BUMN | Layanan Pensiunan",
    description:
      "Hitung perkiraan angsuran bulanan dan sisa uang pensiun di tangan untuk pensiunan TASPEN, ASABRI, Dapen BUMN, serta janda/duda pensiun. Simulasi gratis Rp 0 tanpa unggah KTP.",
    eyebrow: "Simulasi Kredit Pensiun Murni",
    h1: "Simulasi Kredit Pensiunan TASPEN, ASABRI & BUMN — Cek Cicilan & Sisa Gaji",
    answerFirst:
      "Simulasi Kredit Pensiunan membantu penerima manfaat pensiun bulanan TASPEN, ASABRI, Dapen BUMN, serta janda atau duda pensiun menghitung perkiraan angsuran dan sisa uang pensiun di tangan sebelum mengajukan. Penyaluran dana dilakukan langsung oleh Bank Mitra berizin dengan pendampingan tatap muka gratis Rp 0 di 29 Kota Cabang tanpa unggah foto KTP di website.",
    comparisonTable: PROGRAM_COMPARISON_TABLE,
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Simulasi Kredit Pensiunan", path: "/simulasi-kredit-pensiunan" }
    ],
    faqs: SITE_CONTENT.faqs,
    includeFaqSchema: true,
    priority: "0.9",
    changefreq: "weekly"
  },
  {
    path: "/kredit-prapensiun",
    kind: "program",
    presetId: "prapensiun",
    title: "Program Kredit Prapensiun ASN, PNS, TNI/Polri & BUMN (Usia 50–59 Thn)",
    description:
      "Simulasi dan pendampingan kredit prapensiun untuk pegawai aktif ASN/PNS, TNI/Polri, dan BUMN usia 50–59 tahun menjelang Tanggal Mulai Pensiun (TMT). Konsultasi gratis Rp 0.",
    eyebrow: "Program Prapensiun Pegawai Aktif (50–59 Thn)",
    h1: "Program Kredit Prapensiun ASN, PNS, TNI/Polri & BUMN (Usia 50–59 Tahun)",
    answerFirst:
      "Program Kredit Prapensiun Layanan Pensiunan mendampingi pegawai aktif ASN, PNS, TNI/Polri, dan BUMN usia 50 hingga 59 tahun yang merencanakan modal usaha atau biaya keluarga sebelum purnabakti. Skema dihitung berdasarkan sisa bulan menuju Tanggal Mulai Pensiun (TMT), mencakup jalur dekat pensiun (≤ 3 tahun) maupun 3–10 tahun sebelum pensiun, dengan simulasi gratis Rp 0.",
    comparisonTable: {
      caption: "Perbandingan Skema Program Prapensiun Berdasarkan Sisa Masa Dinas Menuju TMT",
      headers: ["Kategori Prapensiun", "Sisa Dinas Menuju TMT", "Fokus Perencanaan", "Pendampingan Cabang"],
      rows: [
        [
          "Prapensiun Dekat Pensiun",
          "≤ 36 bulan (≤ 3 tahun sebelum pensiun)",
          "Penyesuaian angsuran masa aktif ke masa pensiun agar sisa uang pensiun tetap lega",
          "Simulasi TMT & lembar hitung terima bersih gratis (Rp 0)"
        ],
        [
          "Prapensiun Menengah / Panjang",
          "37 – 120 bulan (3 – 10 tahun sebelum pensiun)",
          "Persiapan usaha keluarga, renovasi rumah, atau pendidikan anak jauh hari sebelum purnabakti",
          "Koordinasi skema bank mitra berizin di 7 Kanwil & 29 Kota Cabang"
        ],
        [
          "Transisi SK Pensiun",
          "TMT jatuh pada bulan berjalan / sudah memegang SK",
          "Dialihkan ke skema Kredit Pensiun Murni TASPEN, ASABRI, atau Dapen BUMN",
          "Verifikasi dokumen tatap muka tanpa unggah KTP/SK di situs"
        ]
      ]
    },
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Kredit Prapensiun", path: "/kredit-prapensiun" }
    ],
    faqs: [SITE_CONTENT.faqs[3], SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[2]],
    includeFaqSchema: true,
    priority: "0.9",
    changefreq: "weekly"
  },
  {
    path: "/take-over-kredit-pensiun",
    kind: "program",
    presetId: "take-over",
    title: "Simulasi Take Over Kredit Pensiun — Ringankan Potongan Gaji Bulanan",
    description:
      "Hitung ulang pelunasan (take over) kredit pensiun berjalan agar potongan gaji bulanan lebih ringan dan sisa uang pensiun kembali lega. Pendampingan resmi gratis Rp 0.",
    eyebrow: "Penataan & Pelunasan Cicilan Lama",
    h1: "Simulasi Take Over Kredit Pensiun — Ringankan Potongan Gaji Bulanan",
    answerFirst:
      "Take Over Kredit Pensiun adalah penataan ulang pinjaman berjalan dengan melunasi fasilitas lama melalui Bank Mitra berizin agar potongan gaji pensiun setiap bulan lebih ringan dan sisa uang di tangan kembali lega. Konsultan cabang Layanan Pensiunan menghitungkan estimasi pelunasan dan uang terima bersih tertulis secara gratis Rp 0 sebelum nasabah memutuskan.",
    comparisonTable: {
      caption: "Perbandingan Kondisi Sebelum dan Sesudah Penataan Cicilan (Take Over)",
      headers: ["Aspek Keuangan Bulanan", "Cicilan Lama Berjalan", "Setelah Take Over Terencana"],
      rows: [
        ["Potongan Gaji Pensiun", "Sering menyita porsi besar gaji bulanan akibat tenor pendek", "Disesuaikan ulang agar lebih ringan & menjaga rasio aman ≤ 70%"],
        ["Sisa Uang di Tangan", "Sempit untuk belanja harian dan kebutuhan kesehatan", "Kembali lega dengan estimasi penghematan bulanan transparan"],
        ["Kebutuhan Tambahan Dana", "Harus mencari pinjaman terpisah yang menambah beban", "Dapat dihitung dalam satu angsuran terpadu bila kapasitas mencukupi"],
        ["Biaya Simulasi & Cek Pelunasan", "Sering tidak jelas jika lewat perantara tidak resmi", "Rp 0 (Gratis) dengan lembar hitung tertulis dari petugas cabang"]
      ]
    },
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Take Over Kredit Pensiun", path: "/take-over-kredit-pensiun" }
    ],
    faqs: [SITE_CONTENT.faqs[0], SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[2]],
    includeFaqSchema: true,
    priority: "0.9",
    changefreq: "weekly"
  },
  {
    path: "/tentang-kami",
    kind: "about",
    title: "Tentang PT Kolaborasi Ekosistem Nusantara (KEN) — Pengelola Layanan Pensiunan",
    description:
      "Profil resmi PT Kolaborasi Ekosistem Nusantara (KEN) sebagai pengelola Layanan Pensiunan: nilai PRIMA, batas kewenangan dengan Bank Mitra berizin, karir, dan kemitraan.",
    eyebrow: "Profil Perusahaan & Tata Kelola",
    h1: "Tentang PT Kolaborasi Ekosistem Nusantara (KEN) — Pengelola Layanan Pensiunan",
    answerFirst:
      "PT Kolaborasi Ekosistem Nusantara (KEN) adalah pengelola unit usaha utama Layanan Pensiunan yang menjalankan fungsi informasi, simulasi awal, pendampingan administrasi, dan koordinasi pembiayaan pensiun serta prapensiun di 7 Kantor Wilayah dan 29 Kota Cabang Indonesia. Penyaluran pembiayaan dilaksanakan melalui Bank Mitra dan lembaga jasa keuangan resmi berizin di Indonesia.",
    comparisonTable: {
      caption: "Pemisahan Peran & Batas Kewenangan Resmi PT KEN vs. Bank Mitra",
      headers: ["Ruang Lingkup", "PT Kolaborasi Ekosistem Nusantara (Layanan Pensiunan)", "Bank Mitra & Lembaga Jasa Keuangan Berizin"],
      rows: [
        ["Konsultasi & Simulasi Awal", "Menyediakan pendampingan sopan & estimasi cicilan gratis (Rp 0)", "Menetapkan ketentuan produk, margin/suku bunga & kebijakan resmi"],
        ["Kelengkapan Dokumen", "Membantu pengecekan berkas tatap muka di 29 Kota Cabang", "Melakukan verifikasi akhir, penilaian kelayakan & persetujuan kredit"],
        ["Akad & Pencairan Dana", "Menginformasikan status proses & koordinasi administrasi", "Melaksanakan perjanjian akad & mencairkan dana langsung ke rekening nasabah"],
        ["Kepatuhan Data (UU PDP)", "Tanpa unggah KTP/SK di website, akses terbatas berbasis peran", "Mengelola perjanjian pembiayaan & perlindungan polis asuransi resmi"]
      ]
    },
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Tentang Kami", path: "/tentang-kami" }
    ],
    faqs: SITE_CONTENT.faqs,
    includeFaqSchema: true,
    priority: "0.85",
    changefreq: "monthly"
  },
  {
    path: "/cabang",
    kind: "branches",
    title: "Daftar 7 Kantor Wilayah & 29 Kota Cabang Resmi | Layanan Pensiunan",
    description:
      "Temukan kantor cabang Layanan Pensiunan terdekat di 7 Kantor Wilayah dan 29 Kota Cabang seluruh Indonesia: Sumatera, Jabodetabek, Jawa, Bali–Nusra, Kalimantan & Sulawesi.",
    eyebrow: "Jaringan Layanan Tatap Muka Nasional",
    h1: "Daftar 7 Kantor Wilayah & 29 Kota Cabang Resmi Layanan Pensiunan",
    answerFirst:
      "Layanan Pensiunan (PT Kolaborasi Ekosistem Nusantara) hadir melalui 7 Kantor Wilayah yang mencakup Kantor Pusat Jakarta serta 29 Kota Cabang dari Banda Aceh hingga Manado. Calon nasabah pensiunan dan prapensiun dapat berkonsultasi tatap muka secara gratis Rp 0 dengan petugas cabang resmi, termasuk bagi domisili kabupaten di sekitar kota layanan.",
    comparisonTable: {
      caption: "Ringkasan 7 Kantor Wilayah & 30 Titik Layanan Nasional",
      headers: ["Kode Wilayah", "Nama Kantor Wilayah", "Daftar Kota Layanan Cabang"],
      rows: SITE_CONTENT.kanwilList.map((kw) => [kw.code, kw.name, kw.branches.join(", ")])
    },
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Jaringan Cabang", path: "/cabang" }
    ],
    faqs: [SITE_CONTENT.faqs[1], SITE_CONTENT.faqs[2]],
    includeFaqSchema: true,
    priority: "0.9",
    changefreq: "monthly"
  },
  ...buildBranchRoutes(),
  {
    path: "/panduan",
    kind: "guides",
    title: "Panduan & Edukasi Pembiayaan Pensiun Aman | Layanan Pensiunan",
    description:
      "Kumpulan 6 panduan praktis pembiayaan pensiun & prapensiun: beda program, plafon vs terima bersih, batas aman cicilan, asuransi jiwa kredit, ceklis berkas, dan anti-penipuan.",
    eyebrow: "Pusat Edukasi Pensiunan & Keluarga",
    h1: "Panduan & Edukasi Pembiayaan Pensiun Aman untuk Nasabah & Keluarga",
    answerFirst:
      "Pusat Panduan Layanan Pensiunan menyajikan 6 bacaan ringkas berbahasa sederhana untuk membantu pensiunan, pegawai prapensiun, dan keluarga memahami perbedaan program pembiayaan, penghitungan uang terima bersih, rasio cicilan aman, manfaat asuransi jiwa kredit bagi ahli waris, daftar berkas tatap muka tanpa unggah KTP, serta cara mengenali layanan resmi vs penipuan.",
    comparisonTable: PROGRAM_COMPARISON_TABLE,
    breadcrumbs: [
      { name: "Beranda", path: "/" },
      { name: "Panduan & Edukasi", path: "/panduan" }
    ],
    faqs: SITE_CONTENT.faqs,
    includeFaqSchema: true,
    priority: "0.9",
    changefreq: "weekly"
  },
  ...buildGuideRoutes()
];

export const ROUTE_BY_PATH = new Map(CANONICAL_ROUTES.map((r) => [r.path, r]));

export const VALID_ROUTE_PATHS = CANONICAL_ROUTES.map((r) => r.path);

export function normalizeRoutePath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return "/";
  const trimmed = rawPath.split("?")[0].split("#")[0].trim();
  if (!trimmed || trimmed === "/") return "/";
  const noIndex = trimmed.replace(/\/index\.html$/i, "");
  if (!noIndex || noIndex === "/") return "/";
  const noTrailing = noIndex.replace(/\/+$/, "");
  return noTrailing.startsWith("/") ? noTrailing : `/${noTrailing}`;
}

export function resolveRouteConfig(rawPath) {
  const norm = normalizeRoutePath(rawPath);
  return ROUTE_BY_PATH.get(norm) || ROUTE_BY_PATH.get("/");
}

export function resolveLegacyHashRoute(rawHash) {
  const clean = String(rawHash || "")
    .replace(/^#\/?/, "")
    .toLowerCase()
    .trim();
  if (!clean) return null;
  if (clean === "profil" || clean === "corp-profil") {
    return { path: "/tentang-kami", section: "profil" };
  }
  if (clean === "edukasi" || clean === "panduan" || clean === "corp-edukasi") {
    return { path: "/panduan", section: "edukasi" };
  }
  if (clean === "cabang") {
    return { path: "/cabang", section: null };
  }
  if (clean === "karir" || clean === "karier" || clean === "corp-karir") {
    return { path: "/tentang-kami", section: "karir" };
  }
  if (clean === "mitra" || clean === "investor" || clean === "corp-mitra") {
    return { path: "/tentang-kami", section: "mitra" };
  }
  return null;
}

export function getCanonicalUrl(routePath) {
  const norm = normalizeRoutePath(routePath);
  return norm === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${norm}`;
}

export function buildJsonLdGraph(route, buildDateIso = PUBLISHED_DATE) {
  const canonicalUrl = getCanonicalUrl(route.path);
  const graph = [
    {
      "@type": "Organization",
      "@id": `${SITE_ORIGIN}/#organization`,
      name: ORG_NAME,
      alternateName: "PT KEN",
      url: `${SITE_ORIGIN}/`,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_ORIGIN}/brand/pwa-192x192.png`
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: "+62-851-2114-2064",
        contactType: "customer service",
        areaServed: "ID",
        availableLanguage: ["id"]
      },
      address: {
        "@type": "PostalAddress",
        streetAddress:
          "Sebelah Rumah Makan Mesran, Jalan Sisingamangaraja No. 11, Kel. Setia Negara, Kec. Siantar Sitalasari",
        addressLocality: "Kota Pematangsiantar",
        addressRegion: "Sumatera Utara",
        postalCode: "21137",
        addressCountry: "ID"
      }
    },
    {
      "@type": "FinancialService",
      "@id": `${SITE_ORIGIN}/#service`,
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
      image: DEFAULT_OG_IMAGE,
      telephone: "+62-851-2114-2064",
      priceRange: "Rp 0 (Konsultasi & Simulasi Gratis)",
      isAccessibleForFree: true,
      currenciesAccepted: "IDR",
      parentOrganization: { "@id": `${SITE_ORIGIN}/#organization` },
      areaServed: { "@type": "Country", name: "Indonesia" },
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "Program Simulasi & Pendampingan Pembiayaan Pensiun",
        itemListElement: [
          {
            "@type": "Offer",
            price: "0",
            priceCurrency: "IDR",
            itemOffered: {
              "@type": "Service",
              name: "Simulasi & Pendampingan Kredit Pensiun Murni (TASPEN, ASABRI, Dapen BUMN & Janda/Duda)"
            }
          },
          {
            "@type": "Offer",
            price: "0",
            priceCurrency: "IDR",
            itemOffered: {
              "@type": "Service",
              name: "Program Prapensiun Pegawai Aktif (ASN/PNS, TNI/Polri, BUMN Usia 50–59 Tahun)"
            }
          },
          {
            "@type": "Offer",
            price: "0",
            priceCurrency: "IDR",
            itemOffered: {
              "@type": "Service",
              name: "Penataan & Pelunasan Cicilan Lama (Take Over Kredit Pensiun)"
            }
          }
        ]
      }
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      url: `${SITE_ORIGIN}/`,
      name: SITE_NAME,
      inLanguage: "id-ID",
      publisher: { "@id": `${SITE_ORIGIN}/#organization` }
    },
    {
      "@type": "WebPage",
      "@id": `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: route.title,
      description: route.description,
      inLanguage: "id-ID",
      isPartOf: { "@id": `${SITE_ORIGIN}/#website` },
      about: { "@id": `${SITE_ORIGIN}/#service` }
    }
  ];

  if (Array.isArray(route.breadcrumbs) && route.breadcrumbs.length > 1) {
    graph.push({
      "@type": "BreadcrumbList",
      "@id": `${canonicalUrl}#breadcrumb`,
      itemListElement: route.breadcrumbs.map((bc, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: bc.name,
        item: getCanonicalUrl(bc.path)
      }))
    });
  }

  if (route.kind === "guide-detail" && route.articleMeta) {
    const articleData = ARTICLE_BY_ID[route.articleId];
    graph.push({
      "@type": "Article",
      "@id": `${canonicalUrl}#article`,
      headline: route.articleMeta.headline,
      description: route.description,
      articleSection: route.articleMeta.category,
      inLanguage: "id-ID",
      datePublished: route.articleMeta.datePublished,
      dateModified: buildDateIso,
      image: DEFAULT_OG_IMAGE,
      author: { "@id": `${SITE_ORIGIN}/#organization` },
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      mainEntityOfPage: { "@id": `${canonicalUrl}#webpage` },
      about: articleData ? articleData.summary : route.description
    });
  }

  if (route.includeFaqSchema && Array.isArray(route.faqs) && route.faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#faq`,
      mainEntity: route.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer
        }
      }))
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph
  };
}
