import {
  PenetapanSnpInternalItem,
  PenetapanSnpMatrixItem,
  RktCustomProfile,
  RktDocumentData,
  RktRaporSummaryItem,
} from '../types';
import {
  cleanKecamatanLabel,
  escapeHtml,
  formatRupiahIndo,
  formatTanggalIndoFromIso,
  getProfileGtkTotal,
} from './rktDocumentBuilder';

export interface BuildPenetapanSnpHtmlOptions {
  kotaAnalisis?: string;
  tglAnalisis?: string;
  forWord?: boolean;
  forPdf?: boolean;
}

function parseNumericScore(raw?: string): number | null {
  const m = String(raw || '')
    .replace(/,/g, '.')
    .match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return isNaN(n) ? null : n;
}

function formatScoreId(n: number): string {
  return n.toFixed(2).replace('.', ',');
}

function resolveTahunAnggaran(data: RktDocumentData | null, profile: RktCustomProfile): string {
  const taArkas = String(data?.arkasSheetData?.summary?.tahunAnggaran || '').trim();
  if (/^20\d{2}$/.test(taArkas)) return taArkas;
  const m = String(profile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
  return m ? m[1] : '2027';
}

function arahBadgeHtml(rawArah: string): string {
  const text = String(rawArah || '-').trim() || '-';
  const low = text.toLowerCase();
  if (low.includes('prioritas')) {
    return `<span class="badge badge-prio">${escapeHtml(text)}</span>`;
  }
  if (low.includes('dukung')) {
    return `<span class="badge badge-pink">${escapeHtml(text)}</span>`;
  }
  if (low.includes('jaga') || low.includes('pertahan')) {
    return `<span class="badge badge-baik">${escapeHtml(text)}</span>`;
  }
  if (low.includes('kembang') || low.includes('tingkat')) {
    return `<span class="badge badge-sedang">${escapeHtml(text)}</span>`;
  }
  return `<span class="badge badge-blue">${escapeHtml(text)}</span>`;
}

function computeTargetLine(r: RktRaporSummaryItem | undefined, code: string): string {
  if (!r) return '';
  const score = parseNumericScore(r.skor);
  if (score === null) return `${code}: Sesuai rilis Rapor terbaru`;
  let target: number;
  if (score < 50) {
    target = Math.min(100, Math.max(55, Math.ceil((score + 6) / 1) * 1));
  } else if (score < 65) {
    target = Math.min(100, Math.max(66, Math.ceil((score + 4.5) / 1) * 1));
  } else if (score < 75) {
    target = Math.min(100, Math.ceil(score + 2));
  } else {
    target = Math.min(100, Math.ceil(score + 1));
  }
  return `${code}: ${formatScoreId(score)} → ≥ ${formatScoreId(target)}`;
}

function nl2brEsc(text?: string): string {
  return escapeHtml(String(text || '-').trim() || '-').replace(/\r?\n/g, '<br/>');
}

export function getDefaultPenetapanSnpMatrix(
  data: RktDocumentData | null,
  profile: RktCustomProfile,
  tahunAnggaran?: string
): PenetapanSnpMatrixItem[] {
  const rapor = Array.isArray(data?.raporSummary) ? data.raporSummary : [];
  const find = (code: string) =>
    rapor.find((r) => String(r.kode || '').toUpperCase() === code.toUpperCase());

  const a1 = find('A.1');
  const a2 = find('A.2');
  const a3 = find('A.3');
  const d1 = find('D.1');
  const d2 = find('D.2');
  const d3 = find('D.3');
  const d4 = find('D.4');
  const d8 = find('D.8');
  const c3 = find('C.3');
  const e1 = find('E.1');
  const e2 = find('E.2');
  const e3 = find('E.3');
  const e7 = find('E.7');

  const gtkTotal = getProfileGtkTotal(profile, data?.gtkTotal || 0);
  const rombel = String(profile.jumlahRombel || '').trim();
  const ruangKelas = String(profile.ruangKelas || '').trim();
  const arkasSummary = data?.arkasSheetData?.summary;
  const totalBelanja = arkasSummary?.belanjaTotal || 0;
  const tahun = tahunAnggaran || resolveTahunAnggaran(data, profile);

  const sklTargets = [
    computeTargetLine(a1, 'A.1'),
    computeTargetLine(a2, 'A.2'),
    computeTargetLine(a3, 'A.3'),
  ].filter(Boolean);

  const prosesTargets = [
    computeTargetLine(d1, 'D.1'),
    computeTargetLine(d4, 'D.4'),
    computeTargetLine(d8, 'D.8'),
  ].filter(Boolean);

  const ptkTargets = [
    computeTargetLine(d2, 'D.2'),
    computeTargetLine(c3, 'C.3'),
    gtkTotal > 0 ? `Cakupan pembinaan: ${gtkTotal} GTK aktif kombel.` : '',
  ].filter(Boolean);

  const kelolaTargets = [
    computeTargetLine(e1, 'E.1'),
    computeTargetLine(e3, 'E.3'),
  ].filter(Boolean);

  const a1Num = parseNumericScore(a1?.skor);
  const a2Num = parseNumericScore(a2?.skor);
  const d1Num = parseNumericScore(d1?.skor);

  return [
    {
      nomor: 1,
      standar: '1. Standar Kompetensi Lulusan (SKL)',
      pernyataan:
        'Peserta didik mencapai kompetensi dasar literasi membaca, numerasi pemecahan masalah, serta karakter profil lulusan sesuai fase belajarnya.',
      indikatorRapor: 'A.1 Literasi\nA.2 Numerasi\nA.3 Karakter',
      baselineTarget:
        sklTargets.length > 0
          ? sklTargets.join('\n')
          : 'A.1: Meningkat menuju Baik (≥ 70,00)\nA.2: Meningkat menuju Sedang/Baik\nA.3: Dipertahankan Baik',
      alatUkur: 'Unduhan Rapor Pendidikan, rekap nilai rapor, analisis soal cerita harian & portofolio proyek.',
      pj: 'Ketua TPMPS & Guru Kelas',
      arah:
        a1Num !== null && a2Num !== null && a1Num >= 75 && a2Num >= 75
          ? 'Jaga'
          : 'Prioritas',
    },
    {
      nomor: 2,
      standar: '2. Standar Isi',
      pernyataan:
        `Kurikulum Satuan Pendidikan (KSP), CP, TP, dan ATP disusun kontekstual serta memuat penguatan literasi dan numerasi lintas mata pelajaran.`,
      indikatorRapor: 'D.3.2 Pengelolaan kurikulum satuan pendidikan',
      baselineTarget: [
        computeTargetLine(d3, 'D.3'),
        `100% ATP kelas ${profile.jenjang === 'SMP' ? 'VII–IX' : profile.jenjang === 'SMA' || profile.jenjang === 'SMK' ? 'X–XII' : 'I–VI'} memuat konteks lokal.`,
      ]
        .filter(Boolean)
        .join('\n'),
      alatUkur: 'Dokumen KSP sah, tabel pemetaan CP/TP/ATP, daftar muatan lokal & kokurikuler.',
      pj: 'Kepala Sekolah & Tim KSP',
      arah: 'Kembangkan',
    },
    {
      nomor: 3,
      standar: '3. Standar Proses',
      pernyataan:
        'Pembelajaran berlangsung interaktif, aman, inklusif, menghargai kebinekaan, dan memberi umpan balik membangun saat siswa keliru.',
      indikatorRapor: 'D.1 Kualitas Pembelajaran\nD.4 Iklim Keamanan\nD.8 Iklim Kebinekaan',
      baselineTarget:
        prosesTargets.length > 0
          ? prosesTargets.join('\n')
          : 'D.1, D.4, D.8 meningkat menuju kategori Baik (≥ 70,00).',
      alatUkur: 'Modul ajar, jadwal pelajaran, lembar observasi supervisi & peer coaching (2x/guru/thn).',
      pj: 'Kepala Sekolah',
      arah: d1Num !== null && d1Num >= 75 ? 'Jaga' : 'Prioritas',
    },
    {
      nomor: 4,
      standar: '4. Standar Penilaian Pendidikan',
      pernyataan:
        'Asesmen formatif dan sumatif dirancang adil, transparan, dan memasukkan soal penalaran kontekstual (bukan hafalan semata).',
      indikatorRapor: 'D.1.3 Metode pembelajaran (umpan balik & asesmen formatif)',
      baselineTarget: [
        d1 ? `Terkait ${computeTargetLine(d1, 'D.1')};` : '',
        'minimal 30% butir soal berbasis penalaran.',
      ]
        .filter(Boolean)
        .join('\n'),
      alatUkur: 'Kisi-kisi soal, kartu soal, rubrik penilaian proyek, buku nilai & catatan umpan balik.',
      pj: 'Guru Kelas & Koord. Kurikulum',
      arah: 'Kembangkan',
    },
    {
      nomor: 5,
      standar: '5. Standar PTK',
      pernyataan:
        'Pendidik dan tenaga kependidikan memenuhi kualifikasi sesuai ketentuan serta aktif mengikuti refleksi dan pengembangan kompetensi di kombel.',
      indikatorRapor: 'D.2 Refleksi & perbaikan guru\nC.3 Pengalaman pelatihan PTK',
      baselineTarget:
        ptkTargets.length > 0
          ? ptkTargets.join('\n')
          : '100% guru aktif dalam refleksi & komunitas belajar sekolah.',
      alatUkur: 'SK pembagian tugas, ijazah/sertifikat pelatihan, daftar hadir & notulen kombel sekolah.',
      pj: 'Kepala Sekolah & Ketua TPMPS',
      arah: 'Kembangkan',
    },
    {
      nomor: 6,
      standar: '6. Standar Sarana & Prasarana',
      pernyataan:
        'Ruang kelas, perpustakaan, sudut baca, dan alat peraga pembelajaran tersedia aman, layak pakai, serta mendukung literasi–numerasi.',
      indikatorRapor: 'E.7 Indeks fasilitas & sumber belajar\nE.6 Ketersediaan buku',
      baselineTarget: [
        e7 ? computeTargetLine(e7, 'E.7') : '',
        `${ruangKelas || rombel || '6'} sudut baca aktif; tambah alat peraga numerasi & buku non-teks.`,
      ]
        .filter(Boolean)
        .join('\n'),
      alatUkur: 'Buku inventaris barang (KIB), katalog perpustakaan, Analisis Sarpras & cek kondisi ruang.',
      pj: 'Operator / Pengelola Barang',
      arah: 'Dukung P1-P2',
    },
    {
      nomor: 7,
      standar: '7. Standar Pengelolaan',
      pernyataan:
        'Sekolah dikelola partisipatif, transparan, dan akuntabel melalui siklus SPMI tahunan bersama TPMPS, dewan guru, serta komite sekolah.',
      indikatorRapor: 'E.1 Partisipasi warga sekolah\nE.3 Pemanfaatan sumber daya',
      baselineTarget:
        kelolaTargets.length > 0
          ? kelolaTargets.join('\n')
          : 'Dokumen RKJM/RKT, EDS, Monev & rapat komite terlaksana 100% tepat waktu.',
      alatUkur: 'SK TPMPS, EDS, RKJM/RKS, RKT, notulen rapat komite, jadwal & laporan Monev.',
      pj: 'Kepala Sekolah & Komite',
      arah: 'Jaga',
    },
    {
      nomor: 8,
      standar: '8. Standar Pembiayaan',
      pernyataan:
        'Perencanaan, pembelanjaan, dan pelaporan dana BOSP selaras dengan prioritas RKT serta tertib administrasi tepat waktu.',
      indikatorRapor: 'E.2 Proporsi pembelanjaan peningkatan mutu\nE.3 Pemanfaatan TIK anggaran',
      baselineTarget: [
        e2 ? computeTargetLine(e2, 'E.2') : '',
        totalBelanja > 0
          ? `Pagu ARKAS TA ${tahun}: ${formatRupiahIndo(totalBelanja)};`
          : '',
        'Alokasi mutu literasi–numerasi & SPJ 100% tepat waktu.',
      ]
        .filter(Boolean)
        .join('\n'),
      alatUkur: 'Lembar Kerja ARKAS, RKAS sah, BKU, buku kas/bank, arsip SPJ & bukti setor pajak.',
      pj: 'Bendahara BOSP & Kepsek',
      arah: 'Kembangkan',
    },
  ];
}

export function getDefaultPenetapanInternalItems(
  profile: RktCustomProfile
): PenetapanSnpInternalItem[] {
  const rombelText = profile.jumlahRombel?.trim() || '6';
  const kelasRange =
    profile.jenjang === 'SMP'
      ? 'VII–IX'
      : profile.jenjang === 'SMA' || profile.jenjang === 'SMK'
      ? 'X–XII'
      : 'I–VI';

  return [
    {
      kode: 'INT-01',
      bidang: 'Pembiasaan Numerasi Awal Jam',
      standarOperasional:
        'Setiap awal pelajaran Matematika dimulai dengan 10 menit latihan 1–2 soal cerita kontekstual yang dibahas bersama siswa.',
      target: `Terlaksana di 100% kelas (${kelasRange}) tiap pekan.`,
      buktiPantauan: 'Jurnal mengajar harian & buku latihan siswa.',
      pj: 'Guru Kelas',
    },
    {
      kode: 'INT-02',
      bidang: 'Budaya Baca & Sudut Baca Aktif',
      standarOperasional:
        'Kegiatan membaca nyaring dan ringkasan lisan/tulis 3 kalimat rutin tiap Selasa & Kamis disertai rotasi buku sudut baca per bulan.',
      target: `${rombelText} kelas aktif rotasi tiap awal bulan.`,
      buktiPantauan: 'Daftar rotasi buku & foto sudut baca.',
      pj: 'Koord. Literasi',
    },
    {
      kode: 'INT-03',
      bidang: 'Sekolah Ramah Anak & Anti-Perundungan',
      standarOperasional:
        'Tersedia kotak saran/pengaduan aman bagi siswa, kesepakatan kelas positif di tiap ruang, dan penanganan laporan maksimal 2x24 jam.',
      target: '100% kelas punya kesepakatan kelas; 0 kasus terabaikan.',
      buktiPantauan: 'Poster kesepakatan kelas & buku catatan TPPK.',
      pj: 'Tim TPPK Sekolah',
    },
    {
      kode: 'INT-04',
      bidang: 'Lingkungan Bersih & Hemat Energi',
      standarOperasional:
        'Pilah sampah organik–anorganik di depan tiap kelas serta pemeriksaan mematikan lampu/kipas setelah jam belajar selesai.',
      target: `Tersedia tempat sampah terpilah di ${rombelText} kelas & kantor.`,
      buktiPantauan: 'Daftar piket harian & ceklis kebersihan Jumat.',
      pj: 'Koord. UKS / Piket',
    },
  ];
}

export function buildPenetapanSnpHtmlDocument(
  data: RktDocumentData,
  profile: RktCustomProfile,
  options: BuildPenetapanSnpHtmlOptions = {}
): string {
  const forWord = Boolean(options.forWord);
  const forPdf = Boolean(options.forPdf);
  const master = data.master;
  const schoolName = String(master?.sekolah || '[Nama Sekolah]').trim();
  const npsn = String(master?.npsn || '-').trim();
  const kepala = String(master?.kepala || '-').trim();
  const nipKepala = String(master?.nipKepala || '-').trim();
  const komite = String(master?.komite || '-').trim();
  const tahunAnggaran = resolveTahunAnggaran(data, profile);
  const tahunBerikutnya = String((parseInt(tahunAnggaran, 10) || 2027) + 1);
  const kotaRaw =
    options.kotaAnalisis ||
    data.kotaTitimangsa ||
    String(master?.kabupaten || '')
      .replace(/^(kabupaten|kab\.?|kota)\s+/i, '')
      .trim() ||
    'Bandung Barat';
  const kotaClean = String(kotaRaw).trim();
  const kecClean = cleanKecamatanLabel(master?.kecamatan);
  const kabLabel = master?.kabupaten
    ? String(master.kabupaten).trim()
    : kotaClean
    ? `Kab. ${kotaClean}`
    : '';
  const alamatFull =
    [
      profile.alamatJalan.trim(),
      profile.desaKelurahan?.trim() ? profile.desaKelurahan.trim() : '',
      kecClean ? `Kec. ${kecClean}` : '',
      kabLabel,
      profile.provinsi.trim(),
    ]
      .filter(Boolean)
      .join(', ') || '-';

  const nomorDokumen =
    profile.penetapanNomorDokumen?.trim() || `SPMI / STD-MUTU / 01 / ${tahunAnggaran}`;
  const nomorSkTpmps = profile.edsNomorSkTpmps?.trim() || `421.2 / 014 / SK-TPMPS / I / ${tahunAnggaran}`;
  const tglTetap = profile.penetapanTanggalTetap?.trim()
    ? formatTanggalIndoFromIso(profile.penetapanTanggalTetap.trim())
    : `Januari ${tahunAnggaran}`;
  const tglRapat = profile.penetapanTanggalRapat?.trim()
    ? formatTanggalIndoFromIso(profile.penetapanTanggalRapat.trim())
    : `8 Januari ${tahunAnggaran}`;
  const tglPengesahan = profile.penetapanTanggalTetap?.trim()
    ? formatTanggalIndoFromIso(profile.penetapanTanggalTetap.trim())
    : formatTanggalIndoFromIso(options.tglAnalisis);

  const jenjangFull =
    profile.jenjang === 'SD'
      ? 'Sekolah Dasar (SD)'
      : profile.jenjang === 'SMP'
      ? 'Sekolah Menengah Pertama (SMP)'
      : profile.jenjang === 'SMA'
      ? 'Sekolah Menengah Atas (SMA)'
      : profile.jenjang === 'SMK'
      ? 'Sekolah Menengah Kejuruan (SMK)'
      : profile.jenjang || 'Sekolah Dasar (SD)';

  const matrixItems =
    Array.isArray(profile.penetapanSnpMatrix) && profile.penetapanSnpMatrix.length > 0
      ? profile.penetapanSnpMatrix
      : getDefaultPenetapanSnpMatrix(data, profile, tahunAnggaran);

  const internalItems =
    Array.isArray(profile.penetapanInternalItems) && profile.penetapanInternalItems.length > 0
      ? profile.penetapanInternalItems
      : getDefaultPenetapanInternalItems(profile);

  const renderMatrixRow = (it: PenetapanSnpMatrixItem) => `
      <tr>
        <td style="width:13%;"><strong>${escapeHtml(it.standar || `${it.nomor}. Standar`)}</strong></td>
        <td style="width:20%;">${nl2brEsc(it.pernyataan)}</td>
        <td style="width:15%;">${nl2brEsc(it.indikatorRapor)}</td>
        <td style="width:16%;">${nl2brEsc(it.baselineTarget)}</td>
        <td style="width:16%;">${nl2brEsc(it.alatUkur)}</td>
        <td style="width:10%;">${nl2brEsc(it.pj)}</td>
        <td style="width:10%;white-space:nowrap;">${arahBadgeHtml(it.arah)}</td>
      </tr>`;

  const matrixHeadHtml = `
      <thead>
        <tr>
          <th style="width:13%;">Standar<br/>(SNP)</th>
          <th style="width:20%;">Pernyataan Standar<br/>Mutu Sekolah</th>
          <th style="width:15%;">Padanan<br/>Indikator Rapor<br/>Pendidikan</th>
          <th style="width:16%;">Baseline &rarr;<br/>Target ${escapeHtml(tahunAnggaran)}</th>
          <th style="width:16%;">Alat Ukur &amp; Bukti<br/>Verifikasi</th>
          <th style="width:10%;">PJ</th>
          <th style="width:10%;">Arah</th>
        </tr>
      </thead>`;

  const matrixPart1Html = matrixItems.slice(0, 4).map(renderMatrixRow).join('');
  const matrixPart2Html = matrixItems.slice(4).map(renderMatrixRow).join('');

  const internalHtml = internalItems
    .filter((it) => it.kode.trim() || it.bidang.trim() || it.standarOperasional.trim())
    .map(
      (it) => `
      <tr>
        <td class="tnum" style="width:10%;"><strong>${escapeHtml(it.kode.trim() || '-')}</strong></td>
        <td style="width:17%;"><strong>${escapeHtml(it.bidang.trim() || '-')}</strong></td>
        <td style="width:29%;">${nl2brEsc(it.standarOperasional)}</td>
        <td style="width:16%;">${nl2brEsc(it.target)}</td>
        <td style="width:17%;">${nl2brEsc(it.buktiPantauan)}</td>
        <td style="width:11%;">${nl2brEsc(it.pj)}</td>
      </tr>`
    )
    .join('');

  const pageBreakCss = forWord
    ? `page-break-before: always; clear: both;`
    : `page-break-before: always; break-before: page;`;

  return `<!DOCTYPE html>
<html lang="id"${forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"' : ''}>
<head>
<meta charset="utf-8" />
<title>Dokumen Penetapan Standar Mutu (8 SNP) — ${escapeHtml(schoolName)}</title>
${forWord ? '' : '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />'}
<style>
  @page { size: A4; margin: 12mm 13mm 13mm 13mm; }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
    color-adjust: exact !important;
  }
  body {
    font-family: ${forWord ? "Verdana, 'Segoe UI', Arial, sans-serif" : "'Inter', Verdana, 'Segoe UI', Arial, sans-serif"};
    font-size: 8.5pt;
    line-height: 1.44;
    color: #1e293b;
    margin: 0;
    padding: ${forPdf || forWord ? '0' : '18px'};
    background: ${forPdf || forWord ? '#ffffff' : '#e2e8f0'};
    -webkit-font-smoothing: antialiased;
  }
  .page {
    background: #ffffff;
    ${forPdf || forWord ? '' : 'max-width: 210mm; min-height: 290mm; margin: 0 auto 20px auto; padding: 13mm 13mm; box-shadow: 0 8px 28px rgba(15,23,42,0.12); border-radius: 4px;'}
    position: relative;
  }
  .page-break { ${pageBreakCss} }
  .cover-frame {
    border: 1.6pt solid #16325b;
    padding: 36px 34px 28px 34px;
    ${forPdf || forWord ? 'min-height: 262mm;' : 'min-height: 258mm;'}
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .cover-badge {
    display: inline-block;
    background: #16325b;
    color: #ffffff;
    font-size: 7.4pt;
    font-weight: 700;
    letter-spacing: 0.9px;
    padding: 5px 14px;
    border-radius: 2px;
    margin-bottom: 18px;
    text-transform: uppercase;
  }
  .cover-title {
    font-size: 19.5pt;
    font-weight: 800;
    line-height: 1.24;
    letter-spacing: -0.015em;
    color: #0f172a;
    margin: 0 0 12px 0;
    text-transform: uppercase;
  }
  .cover-sub {
    font-size: 10pt;
    font-weight: 400;
    color: #334155;
    margin: 0 0 20px 0;
    line-height: 1.48;
  }
  .cover-rule {
    border: none;
    border-top: 2.2pt solid #2563eb;
    margin: 0 0 18px 0;
  }
  .callout {
    background: #eff6ff;
    border-left: 3pt solid #2563eb;
    padding: 10px 14px;
    font-size: 8.1pt;
    color: #1e293b;
    line-height: 1.46;
    margin: 10px 0 16px 0;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .callout-neutral {
    background: #f1f5f9;
    border-left: 3pt solid #16325b;
    padding: 10px 14px;
    font-size: 8.1pt;
    color: #1e293b;
    line-height: 1.46;
    margin: 10px 0 14px 0;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .meta-tbl {
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;
    font-size: 8.4pt;
  }
  .meta-tbl td {
    border: 0.6pt solid #dbe3ee;
    padding: 8.5px 12px;
    vertical-align: top;
    line-height: 1.42;
    color: #1e293b;
  }
  .meta-tbl td.k {
    width: 31%;
    background: #f5f7fa;
    font-weight: 700;
    color: #0f172a;
  }
  .cover-footer {
    text-align: center;
    padding-top: 18px;
    margin-top: 20px;
    border-top: 0.6pt solid #e2e8f0;
  }
  .running-hdr {
    text-align: right;
    font-size: 7.4pt;
    color: #64748b;
    margin-bottom: 12px;
    letter-spacing: 0.1px;
  }
  .bab-title {
    font-size: 11.6pt;
    font-weight: 800;
    color: #16325b;
    text-transform: uppercase;
    border-bottom: 1.6pt solid #16325b;
    padding-bottom: 4px;
    margin: 0 0 9px 0;
    letter-spacing: 0.015em;
  }
  .sec-title {
    font-size: 9.4pt;
    font-weight: 700;
    color: #0f172a;
    margin: 11px 0 5px 0;
    page-break-after: avoid;
    break-after: avoid;
  }
  .body-p {
    margin: 0 0 7px 0;
    text-align: left;
    color: #1e293b;
  }
  ul.clean-list {
    margin: 4px 0 10px 18px;
    padding: 0;
  }
  ul.clean-list li {
    margin-bottom: 4px;
    line-height: 1.42;
  }
  table.spmi-tbl {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 12px 0;
    font-size: 7.65pt;
    border: 0.6pt solid #dbe3ee;
  }
  table.spmi-tbl thead {
    display: table-header-group;
  }
  table.spmi-tbl tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.spmi-tbl thead th {
    background: #16325b;
    color: #ffffff;
    font-weight: 700;
    font-size: 7.5pt;
    text-align: left;
    padding: 7px 7.5px;
    border: none;
    border-bottom: 1.2pt solid #16325b;
    vertical-align: middle;
    line-height: 1.28;
  }
  table.spmi-tbl tbody td {
    border: 0.5pt solid #e2e8f0;
    padding: 6.5px 7.5px;
    vertical-align: top;
    line-height: 1.38;
    color: #1e293b;
  }
  table.spmi-tbl tbody tr:nth-child(even) td {
    background: #f8fafc;
  }
  .tnum {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 4px;
    font-weight: 700;
    font-size: 6.9pt;
    line-height: 1.3;
    letter-spacing: 0.1px;
  }
  .badge-baik { background: #dcfce7; color: #166534; }
  .badge-sedang { background: #fef3c7; color: #92400e; }
  .badge-prio { background: #fee2e2; color: #991b1b; }
  .badge-pink { background: #fce7f3; color: #9d174d; }
  .badge-blue { background: #dbeafe; color: #1e40af; }
  .tr { text-align: right !important; }
  .sig-tbl {
    width: 100%;
    border-collapse: collapse;
    margin-top: 22px;
    font-size: 8.5pt;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .sig-tbl td {
    width: 50%;
    text-align: center;
    vertical-align: top;
    padding: 0 10px;
    line-height: 1.44;
  }
  .page-foot {
    margin-top: 16px;
    padding-top: 6px;
    border-top: 0.5pt solid #e2e8f0;
    font-size: 7.2pt;
    color: #64748b;
    width: 100%;
    border-collapse: collapse;
  }
  @media print {
    body { background: #ffffff; padding: 0; }
    .page { box-shadow: none; margin: 0; padding: 0; min-height: auto; border-radius: 0; }
    .cover-frame { min-height: 262mm; }
  }
</style>
</head>
<body>

  <!-- HALAMAN 1: COVER -->
  <div class="page">
    <div class="cover-frame">
      <div>
        ${
          profile.logoDataUrl
            ? `<div style="margin-bottom:12px;"><img src="${profile.logoDataUrl}" alt="Logo" style="max-height:54px;max-width:54px;object-fit:contain;" /></div>`
            : ''
        }
        <div class="cover-badge">SIKLUS SPMI &bull; TAHAP 1: PENETAPAN STANDAR MUTU (DOKUMEN NO. 2)</div>
        <h1 class="cover-title">
          DOKUMEN PENETAPAN STANDAR MUTU<br/>
          DAN INDIKATOR KINERJA SEKOLAH
        </h1>
        <p class="cover-sub">
          Acuan 8 Standar Nasional Pendidikan (SNP), Target Indikator Rapor Pendidikan,<br/>
          dan Standar Internal / Kekhasan Satuan Pendidikan &bull; Tahun ${escapeHtml(tahunAnggaran)}
        </p>
        <hr class="cover-rule" />
        <div class="callout">
          <strong>Catatan Dokumen:</strong> Dokumen ini dirancang selaras penuh dengan dokumen
          <strong>EDS 8 SNP</strong> dan <strong>Laporan Hasil Monev</strong> ${escapeHtml(schoolName)}.
          Angka capaian dasar (<em>baseline</em>) dan target ditarik otomatis dari data Rapor Pendidikan,
          GTK, Sarpras, dan ARKAS serta dapat disesuaikan sesuai hasil rapat penetapan sekolah.
        </div>
        <table class="meta-tbl">
          <tr>
            <td class="k">Nomor Dokumen</td>
            <td>${escapeHtml(nomorDokumen)}</td>
          </tr>
          <tr>
            <td class="k">Nama Satuan Pendidikan</td>
            <td><strong>${escapeHtml(schoolName)}</strong></td>
          </tr>
          <tr>
            <td class="k">NPSN / Jenjang / Status</td>
            <td>${escapeHtml(npsn)} / ${escapeHtml(jenjangFull)} / ${escapeHtml(profile.statusSekolah || 'Negeri')}</td>
          </tr>
          <tr>
            <td class="k">Alamat Satuan Pendidikan</td>
            <td>${escapeHtml(alamatFull)}</td>
          </tr>
          <tr>
            <td class="k">Dasar Hukum &amp; Acuan</td>
            <td>PP No. 57 Tahun 2021 jo. PP No. 4 Tahun 2022 tentang SNP; KSP; RKJM/RKS; serta Rapor Pendidikan</td>
          </tr>
          <tr>
            <td class="k">Kaitan SK TPMPS</td>
            <td>Nomor ${escapeHtml(nomorSkTpmps)}</td>
          </tr>
          <tr>
            <td class="k">Masa Berlaku / Tanggal Tetap</td>
            <td>Tahun Ajaran &amp; Anggaran ${escapeHtml(tahunAnggaran)} (Ditetapkan: ${escapeHtml(tglTetap)}; direviu tiap akhir siklus)</td>
          </tr>
        </table>
      </div>
      <div class="cover-footer">
        <div style="font-size:9.2pt;font-weight:700;color:#0f172a;letter-spacing:0.3px;">
          TIM PENJAMINAN MUTU PENDIDIKAN SEKOLAH (TPMPS)
        </div>
        <div style="font-size:8.4pt;color:#475569;margin-top:3px;">
          ${escapeHtml(schoolName)} &bull; ${escapeHtml(kabLabel || kotaClean)}
        </div>
      </div>
    </div>
  </div>

  <!-- HALAMAN 2: BAB I & BAB II (SNP 1-4) -->
  <div class="page page-break">
    <div class="running-hdr">Dokumen Penetapan Standar Mutu Sekolah &mdash; Siklus SPMI ${escapeHtml(tahunAnggaran)}</div>
    <h2 class="bab-title">BAB I. KETENTUAN UMUM, TUJUAN, DAN RUANG LINGKUP</h2>

    <h3 class="sec-title">1.1 Fungsi Dokumen dalam Siklus SPMI</h3>
    <p class="body-p">
      Dokumen Penetapan Standar Mutu ini menjadi patokan resmi sebelum sekolah menjalankan tahap
      <strong>Pemetaan Mutu (EDS)</strong> berbasis Rapor Pendidikan. Tanpa standar dan target yang
      disepakati di awal tahun, tim sekolah sulit menilai apakah suatu capaian sudah memadai atau
      masih menjadi kesenjangan mutu yang harus masuk ke Lembar Kerja RKT dan RKAS/ARKAS.
    </p>

    <h3 class="sec-title">1.2 Tujuan Penetapan Standar</h3>
    <ul class="clean-list">
      <li>Menetapkan tolok ukur mutu layanan sekolah yang mengacu pada batas minimal <strong>8 Standar Nasional Pendidikan (SNP)</strong>.</li>
      <li>Menyambungkan setiap SNP secara langsung dengan padanan kode indikator dan target capaian pada <strong>Rapor Pendidikan</strong>.</li>
      <li>Merumuskan <strong>standar internal / kekhasan sekolah</strong> (di atas atau melengkapi SNP) sesuai visi, misi, KSP, dan RKJM/RKS.</li>
      <li>Menjadi dasar penilaian pada rapat refleksi EDS, supervisi kepala sekolah, serta Monitoring dan Evaluasi (Monev) akhir tahun.</li>
    </ul>

    <h3 class="sec-title">1.3 Sumber Penetapan dan Mekanisme Reviu Tahunan</h3>
    <p class="body-p">
      Standar dan target dalam dokumen ini ditarik dari visi-misi KSP, sasaran jangka menengah RKJM/RKS,
      capaian dasar (<em>baseline</em>) Rapor Pendidikan tahun sebelumnya, serta hasil RTL Monev siklus
      lalu. Setiap akhir tahun (November&ndash;Desember), TPMPS meninjau kembali dokumen ini dengan
      empat keputusan: <strong>dipertahankan, dinaikkan targetnya, disesuaikan caranya</strong>, atau
      <strong>ditambahkan indikator baru</strong>.
    </p>

    <h2 class="bab-title" style="margin-top:16px;">BAB II. MATRIKS STANDAR MUTU 8 SNP &amp; TARGET RAPOR PENDIDIKAN</h2>
    <p class="body-p">
      Seluruh angka capaian awal (<em>baseline</em>) dan target ${escapeHtml(tahunAnggaran)} di bawah ini
      terhubung langsung dengan dokumen EDS 8 SNP dan Laporan Hasil Monev ${escapeHtml(schoolName)}.
    </p>

    <table class="spmi-tbl">
      ${matrixHeadHtml}
      <tbody>
        ${matrixPart1Html}
      </tbody>
    </table>

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Tahap 1 Siklus SPMI)</td>
        <td class="tr">Halaman 2 dari 4</td>
      </tr>
    </table>
  </div>

  <!-- HALAMAN 3: LANJUTAN BAB II (SNP 5-8) -->
  <div class="page page-break">
    <div class="running-hdr">Dokumen Penetapan Standar Mutu Sekolah &mdash; Siklus SPMI ${escapeHtml(tahunAnggaran)}</div>

    <table class="spmi-tbl">
      ${matrixHeadHtml}
      <tbody>
        ${matrixPart2Html}
      </tbody>
    </table>

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Tahap 1 Siklus SPMI)</td>
        <td class="tr">Halaman 3 dari 4</td>
      </tr>
    </table>
  </div>

  <!-- HALAMAN 4: BAB III STANDAR INTERNAL & BAB IV KRITERIA + PENGESAHAN -->
  <div class="page page-break">
    <div class="running-hdr">Dokumen Penetapan Standar Mutu Sekolah &mdash; Siklus SPMI ${escapeHtml(tahunAnggaran)}</div>
    <h2 class="bab-title">BAB III. STANDAR INTERNAL DAN KEKHASAN SEKOLAH</h2>
    <p class="body-p">
      Selain 8 SNP di atas, sekolah menetapkan <strong>${internalItems.length} standar internal</strong>
      sebagai ciri khas budaya belajar sehari-hari yang dipantau rutin oleh TPMPS di luar asesmen nasional.
    </p>

    <table class="spmi-tbl">
      <thead>
        <tr>
          <th style="width:10%;">Kode</th>
          <th style="width:17%;">Bidang Kekhasan</th>
          <th style="width:29%;">Standar &amp; Indikator Operasional</th>
          <th style="width:16%;">Target ${escapeHtml(tahunAnggaran)}</th>
          <th style="width:17%;">Bukti Pantauan</th>
          <th style="width:11%;">PJ</th>
        </tr>
      </thead>
      <tbody>
        ${internalHtml}
      </tbody>
    </table>

    <h2 class="bab-title" style="margin-top:16px;">BAB IV. KRITERIA KETERCAPAIAN, PEMANTAUAN, DAN PENGESAHAN</h2>
    <h3 class="sec-title">4.1 Kriteria Status Ketercapaian Standar</h3>
    <ul class="clean-list">
      <li><strong>Tercapai / Melampaui:</strong> Realisasi capaian &ge; 100% dari target ${escapeHtml(tahunAnggaran)} dan bukti fisik lengkap. Standar dipertahankan atau dinaikkan targetnya pada siklus ${escapeHtml(tahunBerikutnya)}.</li>
      <li><strong>Tercapai Sebagian:</strong> Realisasi berada pada rentang 75%&ndash;99% atau masih ada kendala teknis (misalnya stok buku/jadwal supervisi). Masuk ke Rencana Tindak Lanjut (RTL) perbaikan cara kerja.</li>
      <li><strong>Belum Tercapai:</strong> Realisasi &lt; 75% atau skor Rapor Pendidikan masih berlabel Kurang. Wajib menjadi prioritas utama pada EDS dan RKT siklus berikutnya.</li>
    </ul>

    <div class="callout-neutral">
      <strong>Keterkaitan Dokumen dalam Folder SPMI:</strong> Dokumen ini disimpan di
      <em>Subfolder 1 (Penetapan Standar)</em> bersama SK TPMPS dan berita acara rapat. Seluruh kode
      indikator dan targetnya dirujuk langsung oleh <em>Subfolder 2 (EDS 8 SNP)</em>,
      <em>Subfolder 3 (RKT &amp; RKAS/ARKAS)</em>, serta <em>Subfolder 5 (Laporan Hasil Monev &amp; RTL)</em>.
    </div>

    <h3 class="sec-title" style="margin-top:14px;">4.2 Lembar Penetapan dan Pengesahan</h3>
    <p class="body-p">
      Dokumen Penetapan Standar Mutu dan Indikator Kinerja Sekolah ini dibahas bersama TPMPS, dewan guru,
      dan perwakilan komite sekolah pada rapat awal siklus tanggal <strong>${escapeHtml(tglRapat)}</strong>,
      serta resmi berlaku sebagai acuan penjaminan mutu ${escapeHtml(schoolName)} Tahun ${escapeHtml(tahunAnggaran)}.
    </p>

    <table class="sig-tbl">
      <tr>
        <td>
          Mengetahui,<br/>
          Ketua Komite Sekolah
          <div style="height:56px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(komite)}</strong><br/>
          Komite ${escapeHtml(schoolName)}
        </td>
        <td>
          ${escapeHtml(kotaClean)}, ${escapeHtml(tglPengesahan)}<br/>
          Kepala ${escapeHtml(schoolName)}
          <div style="height:56px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(kepala)}</strong><br/>
          NIP. ${escapeHtml(nipKepala)}
        </td>
      </tr>
    </table>

    <p style="margin-top:18px;font-size:7.6pt;color:#475569;line-height:1.42;padding-top:8px;border-top:0.5pt dashed #cbd5e1;">
      <strong>Lampiran Pendukung Subfolder 1:</strong>
      (1) SK TPMPS Nomor ${escapeHtml(nomorSkTpmps)},
      (2) Berita acara rapat penetapan standar mutu, serta
      (3) Daftar hadir dan dokumentasi foto rapat.
    </p>

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Tahap 1 Siklus SPMI)</td>
        <td class="tr">Halaman 4 dari 4</td>
      </tr>
    </table>
  </div>

</body>
</html>`;
}
