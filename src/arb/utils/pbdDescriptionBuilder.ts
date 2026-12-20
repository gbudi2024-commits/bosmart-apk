export type PenjelasanMode = 'paragraf' | 'terstruktur';

export interface PenjelasanInput {
  identifikasi?: string;
  akarMasalah?: string;
  kegiatanBenahi?: string;
  inspirasi?: string;
  inspirasiSpesifik?: string;
  padanan?: string;
  snp?: string;
  membutuhkanBiaya?: string;
  mode?: PenjelasanMode;
}

function cleanIndicatorPrefix(raw?: string): string {
  const txt = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!txt || txt === '-') return '';
  return txt.replace(/^[A-Z]\.\d+(?:\.\d+)*\s+/i, '').trim();
}

function isUsefulOfficialNarrative(raw?: string): boolean {
  const txt = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!txt || txt === '-' || txt.startsWith('#')) return false;
  if (/^kegiatan\s+bos\s+reguler$/i.test(txt)) return false;
  if (/^-?\s*\(tidak ada rincian/i.test(txt)) return false;
  // Kode ARKAS singkat tanpa uraian panjang (mis. "04.06.02 - ...")
  if (/^\d{2}\.\d{2}\.\d{2}\s*-/.test(txt) && txt.length < 95) return false;
  return txt.length >= 42 && txt.split(' ').length >= 6;
}

function ensureSentenceEnd(txt: string): string {
  const cleaned = txt.trim();
  if (!cleaned) return '';
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

interface PatternSpec {
  test: (normInsp: string, normFull: string) => boolean;
  pelaksanaan: (ctx: {
    akarClean: string;
    idClean: string;
  }) => string;
  pelaksana: string;
  output: (ctx: { akarClean: string; idClean: string }) => string;
}

const PATTERN_SPECS: PatternSpec[] = [
  {
    test: (insp) =>
      insp.includes('literasi dan numerasi') ||
      (insp.includes('literasi') && insp.includes('numerasi')),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan melaksanakan program pembiasaan literasi dan numerasi harian selama 15 menit sebelum pembelajaran inti, penguatan pojok baca/numerasi kelas, serta integrasi latihan pemecahan masalah kontekstual lintas mata pelajaran yang berfokus pada penguatan ${akarClean || 'kompetensi dasar murid'}`,
    pelaksana: 'Guru kelas, guru mata pelajaran, Tim Literasi/Numerasi Sekolah, dan seluruh murid',
    output: ({ idClean }) =>
      `Terbentuknya budaya baca dan bernalar kuantitatif secara konsisten guna meningkatkan capaian ${idClean || 'literasi dan numerasi murid'}`,
  },
  {
    test: (insp) =>
      (insp.includes('kompetensi guru') || insp.includes('kompetensi pendidik')) &&
      insp.includes('numerasi'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menyelenggarakan penguatan kompetensi pedagogik dan profesional guru melalui KKG/komunitas belajar internal, bedah materi serta penyusunan modul ajar kontekstual pada ${akarClean || 'konsep numerasi esensial'}, disertai praktik mengajar terbimbing dan refleksi sejawat`,
    pelaksana: 'Kepala sekolah, guru kelas/mapel matematika, dan fasilitator komunitas belajar sekolah',
    output: ({ idClean }) =>
      `Guru mampu merancang dan menerapkan pembelajaran aktif berbasis pemecahan masalah untuk mendongkrak ${idClean || 'kemampuan numerasi murid'}`,
  },
  {
    test: (insp) =>
      (insp.includes('kompetensi guru') || insp.includes('kompetensi pendidik')) &&
      insp.includes('literasi'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan melaksanakan pendampingan guru melalui forum KKG/komunitas belajar untuk menyusun strategi membaca pemahaman teks informasi dan sastra, penggunaan pertanyaan pemantik HOTS, serta penguatan bimbingan membaca terkait ${akarClean || 'kompetensi literasi murid'}`,
    pelaksana: 'Kepala sekolah, seluruh guru kelas/mapel, dan koordinator komunitas belajar',
    output: ({ idClean }) =>
      `Meningkatnya keterampilan guru dalam memfasilitasi pemahaman bacaan dan daya kritis guna memperkuat ${idClean || 'kemampuan literasi murid'}`,
  },
  {
    test: (insp) =>
      insp.includes('berorientasi pada murid') || insp.includes('berpusat pada murid'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan melaksanakan pelatihan praktis dan supervisi akademik penerapan pembelajaran berdiferensiasi yang diawali pemetaan kesiapan belajar murid, penggunaan metode diskusi/eksplorasi aktif, serta umpan balik konstruktif pada materi ${akarClean || 'prioritas perbaikan pembelajaran'}`,
    pelaksana: 'Kepala sekolah, tim pengembang kurikulum sekolah, guru kelas, dan guru mata pelajaran',
    output: ({ idClean }) =>
      `Proses belajar di kelas berlangsung lebih partisipatif sesuai kebutuhan belajar tiap murid sehingga mendukung peningkatan ${idClean || 'mutu pembelajaran'}`,
  },
  {
    test: (insp) => insp.includes('pembelajaran mendalam'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan mengadakan pelatihan dan implementasi pembelajaran mendalam (berkesadaran, bermakna, dan menggembirakan) melalui perancangan proyek kontekstual, eksplorasi konsep berbasis masalah nyata, serta asesmen autentik untuk mengatasi ${akarClean || 'akar masalah pembelajaran'}`,
    pelaksana: 'Kepala sekolah, guru kelas/mapel, dan narasumber/pengawas pembina bila diperlukan',
    output: () =>
      `Murid memperoleh pemahaman konsep yang utuh, mampu bernalar kritis, dan mengaitkan materi pelajaran dengan kehidupan sehari-hari`,
  },
  {
    test: (insp) =>
      insp.includes('memahami konten pembelajaran') ||
      insp.includes('cara mengajarkannya'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan memfasilitasi bedah Capaian Pembelajaran (CP), Alur Tujuan Pembelajaran (ATP), simulasi micro-teaching, dan penyusunan media ajar konkret pada komunitas belajar agar penyampaian konsep ${akarClean || 'esensial'} lebih mudah dipahami murid`,
    pelaksana: 'Guru kelas, guru mata pelajaran, dan kepala sekolah sebagai supervisor akademik',
    output: () =>
      `Penguasaan materi dan variasi metode mengajar guru meningkat secara terukur berdasarkan hasil observasi kelas dan evaluasi belajar`,
  },
  {
    test: (insp) =>
      insp.includes('perpustakaan') || insp.includes('minat baca'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan mengoptimalkan layanan perpustakaan dan pojok baca melalui penataan koleksi buku sesuai jenjang, penjadwalan kunjung wajib mingguan per kelas, serta program tantangan membaca dan resensi karya murid guna menguatkan ${akarClean || 'kemampuan membaca dan literasi'}`,
    pelaksana: 'Pengelola perpustakaan, guru kelas, tim literasi sekolah, dan seluruh murid',
    output: () =>
      `Meningkatnya frekuensi kunjungan, sirkulasi peminjaman buku, serta kebiasaan membaca mandiri murid di lingkungan sekolah`,
  },
  {
    test: (insp) =>
      insp.includes('media pembelajaran') || insp.includes('alat peraga'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menginventarisasi kebutuhan dan melaksanakan penyediaan/pembuatan alat peraga manipulatif serta media visual interaktif yang relevan untuk mempermudah pemahaman murid pada ${akarClean || 'materi pembelajaran prioritas'}`,
    pelaksana: 'Guru kelas, guru mata pelajaran, bendahara/tim pengadaan barang sekolah, dan murid',
    output: () =>
      `Tersedianya media belajar konkret yang dimanfaatkan secara rutin dalam kegiatan inti sehingga konsep abstrak lebih mudah dikuasai murid`,
  },
  {
    test: (insp) =>
      insp.includes('buku teks') ||
      insp.includes('buku pengayaan') ||
      insp.includes('buku nonteks') ||
      insp.includes('koleksi perpustakaan'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan memetakan rasio kecukupan buku per rombongan belajar, melakukan pengadaan buku teks utama/pendamping maupun buku pengayaan nonteks bermutu sesuai kurikulum, serta mendistribusikannya ke kelas dan perpustakaan untuk mendukung ${akarClean || 'penguatan pembelajaran'}`,
    pelaksana: 'Kepala sekolah, pengelola perpustakaan, bendahara sekolah, dan guru kelas',
    output: () =>
      `Terpenuhinya ketersediaan bahan bacaan dan sumber belajar yang memadai dan merata bagi pendidik maupun murid`,
  },
  {
    test: (insp) =>
      insp.includes('refleksi') || insp.includes('komunitas belajar') || insp.includes('kkg'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menjadwalkan forum refleksi pembelajaran rutin di komunitas belajar sekolah, dilengkapi observasi praktik mengajar berpasangan (peer observation) dan penyusunan rencana tindak lanjut kelas terhadap ${akarClean || 'kendala proses belajar'}`,
    pelaksana: 'Kepala sekolah, ketua komunitas belajar, dan seluruh guru',
    output: () =>
      `Terbangunnya budaya perbaikan pembelajaran berkelanjutan berbasis umpan balik nyata dari hasil belajar murid`,
  },
  {
    test: (insp) =>
      insp.includes('orang tua') ||
      insp.includes('wali') ||
      insp.includes('keluarga') ||
      insp.includes('masyarakat'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menyelenggarakan pertemuan kemitraan dengan orang tua/wali, kelas parenting, dan penyusunan panduan pendampingan belajar di rumah yang selaras dengan upaya mengatasi ${akarClean || 'kebutuhan perkembangan belajar murid'}`,
    pelaksana: 'Kepala sekolah, wali kelas, komite sekolah, dan orang tua/wali murid',
    output: () =>
      `Terwujudnya sinergi yang kuat antara sekolah dan keluarga dalam mendampingi kebiasaan belajar serta karakter positif anak`,
  },
  {
    test: (insp) =>
      insp.includes('perundungan') ||
      insp.includes('kekerasan') ||
      insp.includes('keamanan') ||
      insp.includes('tppk'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan mengaktifkan Tim Pencegahan dan Penanganan Kekerasan (TPPK), menyosialisasikan kesepakatan kelas anti-perundungan, menyediakan kanal pelaporan yang aman, serta menggelar pembinaan iklim sekolah ramah anak terkait ${akarClean || 'rasa aman di sekolah'}`,
    pelaksana: 'Kepala sekolah, anggota TPPK, seluruh guru/tendik, komite, dan murid',
    output: () =>
      `Terciptanya lingkungan belajar yang aman, nyaman, bebas perundungan, dan memiliki mekanisme penanganan kasus yang responsif`,
  },
  {
    test: (insp) =>
      insp.includes('kebinekaan') ||
      insp.includes('toleransi') ||
      insp.includes('inklusif') ||
      insp.includes('disabilitas'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menyelenggarakan pembiasaan sikap saling menghormati keberagaman, pengintegrasian nilai toleransi dalam projek/pembelajaran, serta penyesuaian layanan belajar ramah bagi seluruh murid termasuk murid dengan kebutuhan khusus pada aspek ${akarClean || 'iklim kebinekaan dan inklusivitas'}`,
    pelaksana: 'Kepala sekolah, guru kelas/mapel, guru pendamping khusus (bila ada), dan warga sekolah',
    output: () =>
      `Seluruh murid memperoleh layanan pendidikan yang setara, adil, dan menghargai keragaman latar belakang`,
  },
  {
    test: (insp) =>
      insp.includes('asesmen') || insp.includes('evaluasi') || insp.includes('diagnostik'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan menyusun instrumen asesmen diagnostik awal dan asesmen formatif berkala, melakukan analisis capaian belajar per murid, serta menindaklanjutinya dengan program remedial dan pengayaan terarah untuk memperbaiki ${akarClean || 'capaian kompetensi murid'}`,
    pelaksana: 'Wakil/koordinator kurikulum, guru kelas, dan guru mata pelajaran',
    output: () =>
      `Data perkembangan belajar murid terpetakan secara akurat sehingga intervensi pembelajaran berjalan tepat sasaran`,
  },
  {
    test: (insp) =>
      insp.includes('uks') ||
      insp.includes('kesehatan') ||
      insp.includes('sanitasi') ||
      insp.includes('kebersihan') ||
      insp.includes('lingkungan'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan mengoptimalkan layanan Usaha Kesehatan Sekolah (UKS), pembiasaan Perilaku Hidup Bersih dan Sehat (PHBS), pemeliharaan fasilitas sanitasi/air bersih, serta edukasi kesehatan warga sekolah guna mendukung ${akarClean || 'kenyamanan dan kesehatan lingkungan belajar'}`,
    pelaksana: 'Tim UKS/kader kesehatan sekolah, guru, tenaga kependidikan, dan murid',
    output: () =>
      `Lingkungan sekolah terjaga kebersihan dan kesehatannya sehingga menunjang kesiapan fisik dan konsentrasi belajar murid`,
  },
  {
    test: (insp) =>
      insp.includes('sarana') ||
      insp.includes('prasarana') ||
      insp.includes('pemeliharaan') ||
      insp.includes('tik') ||
      insp.includes('fasilitas'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan melakukan pemeriksaan kondisi fasilitas pembelajaran dan perangkat TIK, melaksanakan pemeliharaan atau pengadaan sarana prioritas secara bertahap, serta menyusun tata tertib pemanfaatan agar mendukung ${akarClean || 'kelancaran proses pembelajaran'}`,
    pelaksana: 'Kepala sekolah, penanggung jawab sarpras, bendahara sekolah, dan operator/teknisi',
    output: () =>
      `Sarana dan prasarana pendidikan berfungsi optimal, aman digunakan, dan siap mendukung aktivitas pembelajaran sehari-hari`,
  },
  {
    test: (insp) =>
      insp.includes('kepemimpinan') ||
      insp.includes('manajemen') ||
      insp.includes('perencanaan') ||
      insp.includes('supervisi'),
    pelaksanaan: ({ akarClean }) =>
      `Satuan pendidikan melaksanakan rapat kerja perencanaan berbasis data, penjadwalan supervisi dan pemantauan program kerja sekolah, serta evaluasi berkala terhadap ketercapaian target mutu terkait ${akarClean || 'tata kelola satuan pendidikan'}`,
    pelaksana: 'Kepala sekolah, tim pengembang sekolah, bendahara, dan dewan guru',
    output: () =>
      `Pelaksanaan program sekolah dan penggunaan sumber daya berjalan akuntabel, terukur, dan berdampak langsung pada mutu layanan`,
  },
];

function expandSnpNarrative(rawSnp: string): string {
  const s = rawSnp.trim();
  if (!s) return 'Standar Nasional Pendidikan';
  if (/^standar\b/i.test(s)) return s;
  const lower = s.toLowerCase();
  if (lower === 'proses') return 'Standar Proses';
  if (lower === 'ptk') return 'Standar Pendidik dan Tenaga Kependidikan (PTK)';
  if (lower === 'sarpras') return 'Standar Sarana dan Prasarana';
  if (lower === 'isi') return 'Standar Isi';
  if (lower === 'skl') return 'Standar Kompetensi Lulusan (SKL)';
  if (lower === 'penilaian') return 'Standar Penilaian';
  if (lower === 'pengelolaan') return 'Standar Pengelolaan';
  if (lower === 'pembiayaan') return 'Standar Pembiayaan';
  return `Standar ${s}`;
}

export function buildPenjelasanImplementasiKegiatan(input: PenjelasanInput): string {
  const inspirasi = String(input.inspirasi || '').replace(/\(\s*tidak dianggarkan\s*\)/gi, '').trim();
  const idClean = cleanIndicatorPrefix(input.identifikasi);
  const akarClean = cleanIndicatorPrefix(input.akarMasalah);
  const kegiatanBenahi = String(input.kegiatanBenahi || '').replace(/\s+/g, ' ').trim();
  const padanan = String(input.padanan || '').replace(/\s+/g, ' ').trim();
  const inspirasiSpesifik = String(input.inspirasiSpesifik || '').replace(/\s+/g, ' ').trim();
  const snpText = String(input.snp || '').replace(/^-$/, '').trim();
  const biayaLower = String(input.membutuhkanBiaya || '').trim().toLowerCase();
  const mode: PenjelasanMode = input.mode === 'terstruktur' ? 'terstruktur' : 'paragraf';

  const cleanPadananSeed =
    padanan && padanan !== '-' && !/^-?\s*\(tidak ada rincian/i.test(padanan)
      ? padanan
          .replace(/^\d{2}\.\d{2}\.\d{2}\s*[-–—]\s*/, '')
          .replace(/\(\s*Standar\s+[^)]+\)\s*$/i, '')
          .trim()
      : '';
  const primaryTitle = inspirasi || cleanPadananSeed;

  if (!primaryTitle) return '';

  const normInsp = primaryTitle.toLowerCase();
  const normFull = `${normInsp} ${akarClean.toLowerCase()} ${idClean.toLowerCase()}`;
  const matchedSpec = PATTERN_SPECS.find((spec) => spec.test(normInsp, normFull));

  const resmiNarrative = isUsefulOfficialNarrative(padanan)
    ? padanan
    : isUsefulOfficialNarrative(inspirasiSpesifik)
      ? inspirasiSpesifik
      : '';
  const showResmiNarrative =
    Boolean(resmiNarrative) &&
    resmiNarrative.toLowerCase() !== primaryTitle.toLowerCase();

  const ctx = { akarClean, idClean };

  const pelaksanaanSentence = ensureSentenceEnd(
    matchedSpec
      ? matchedSpec.pelaksanaan(ctx)
      : `Satuan pendidikan melaksanakan rangkaian kegiatan ${primaryTitle.toLowerCase()} secara terencana mulai dari tahap persiapan perangkat/instrumen, pelaksanaan terintegrasi dalam kegiatan belajar di kelas, hingga pemantauan hasil pada ${akarClean || kegiatanBenahi || 'fokus pembenahan sekolah'}`
  );

  const pelaksanaLabel = matchedSpec
    ? matchedSpec.pelaksana
    : 'Kepala sekolah, guru kelas/mata pelajaran, tenaga kependidikan terkait, dan murid';

  const outputSentence = ensureSentenceEnd(
    matchedSpec
      ? matchedSpec.output(ctx)
      : `Terlaksananya perbaikan layanan pendidikan yang terukur dan berdampak langsung terhadap peningkatan ${idClean || 'capaian Rapor Pendidikan sekolah'}`
  );

  const snpPhrase = `pemenuhan ${expandSnpNarrative(snpText)}`;
  const biayaPhrase =
    biayaLower === 'ya'
      ? `dengan dukungan pembiayaan melalui RKAS`
      : `melalui optimalisasi program dan pembiasaan sekolah tanpa pembiayaan RKAS khusus`;
  const dukunganSentence = `Dukungan pelaksanaan diarahkan pada ${snpPhrase} ${biayaPhrase}.`;

  if (mode === 'terstruktur') {
    const lines = [
      `${primaryTitle}`,
      `1) Langkah Pelaksanaan: ${pelaksanaanSentence}`,
    ];
    if (showResmiNarrative) {
      lines.push(`2) Rincian Praktik Rapor Pendidikan: ${ensureSentenceEnd(resmiNarrative)}`);
      lines.push(`3) Pelaksana & Sasaran: ${pelaksanaLabel}.`);
      lines.push(`4) Target Hasil & Dukungan: ${outputSentence} ${dukunganSentence}`);
    } else {
      lines.push(`2) Pelaksana & Sasaran: ${pelaksanaLabel}.`);
      lines.push(`3) Target Hasil & Dukungan: ${outputSentence} ${dukunganSentence}`);
    }
    return lines.join('\n');
  }

  const parts = [
    `${primaryTitle} — ${pelaksanaanSentence}`,
  ];
  if (showResmiNarrative) {
    parts.push(ensureSentenceEnd(resmiNarrative));
  }
  parts.push(
    `Pelaksanaan melibatkan ${pelaksanaLabel.charAt(0).toLowerCase() + pelaksanaLabel.slice(1)} dengan target ${outputSentence.charAt(0).toLowerCase() + outputSentence.slice(1)}`
  );
  parts.push(dukunganSentence);

  return parts.join(' ');
}
