import {
  EdsInternalEvidence,
  EdsLaporanMonevItem,
  EdsMonevItem,
  EdsSnpMappingItem,
  EdsTpmpsMember,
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
  parseRaporDeltaAndPrior,
} from './rktDocumentBuilder';

export interface BuildEdsHtmlOptions {
  kotaAnalisis?: string;
  tglAnalisis?: string;
  forWord?: boolean;
  forPdf?: boolean;
}

function norm(s?: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extractIndCode(raw?: string): string {
  const m = String(raw || '').trim().match(/^([A-Z]\.\d+(?:\.\d+)?)\b/i);
  return m ? m[1].toUpperCase() : '';
}

function parseNumericScore(raw?: string): number | null {
  const m = String(raw || '')
    .replace(/,/g, '.')
    .match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return isNaN(n) ? null : n;
}

function formatScoreId(raw?: string): string {
  const n = parseNumericScore(raw);
  if (n === null) return String(raw || '-').trim() || '-';
  return n.toFixed(2).replace('.', ',');
}

function formatDeltaId(rawDelta?: string): string {
  const s = String(rawDelta || '').trim();
  if (!s || s === '-') return '-';
  const m = s.replace(/\s+/g, '').replace(/,/g, '.').match(/^([+-]?\d+(?:\.\d+)?)/);
  if (!m) return s;
  const n = parseFloat(m[1]);
  if (isNaN(n)) return s;
  const sign = n > 0 ? '+' : n < 0 ? '-' : '';
  return `${sign}${Math.abs(n).toFixed(2).replace('.', ',')}`;
}

function resolveTahunAnggaran(data: RktDocumentData | null, profile: RktCustomProfile): string {
  const taArkas = String(data?.arkasSheetData?.summary?.tahunAnggaran || '').trim();
  if (/^20\d{2}$/.test(taArkas)) return taArkas;
  const m = String(profile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
  return m ? m[1] : '2027';
}

function normalizeLabel(
  raw?: string,
  skorRaw?: string
): 'Baik' | 'Sedang' | 'Kurang' | 'Tidak Tersedia' {
  const s = String(raw || '').toLowerCase();
  if (s.includes('baik')) return 'Baik';
  if (s.includes('sedang')) return 'Sedang';
  if (s.includes('kurang') || s.includes('buruk')) return 'Kurang';
  if (s.includes('tidak tersedia') || s.includes('n/a') || s === '-') {
    const n = parseNumericScore(skorRaw);
    if (n === null) return 'Tidak Tersedia';
    if (n >= 70) return 'Baik';
    if (n >= 50) return 'Sedang';
    return 'Kurang';
  }
  const n = parseNumericScore(skorRaw);
  if (n !== null) {
    if (n >= 70) return 'Baik';
    if (n >= 50) return 'Sedang';
    return 'Kurang';
  }
  return 'Tidak Tersedia';
}

function labelBadgeHtml(label: 'Baik' | 'Sedang' | 'Kurang' | 'Tidak Tersedia'): string {
  if (label === 'Baik') return `<span class="badge badge-baik">Baik</span>`;
  if (label === 'Sedang') return `<span class="badge badge-sedang">Sedang</span>`;
  if (label === 'Kurang') return `<span class="badge badge-kurang">Kurang</span>`;
  return `<span class="badge badge-na">Tidak Tersedia</span>`;
}

function snpStatusBadgeHtml(rawStatus: string): string {
  const text = String(rawStatus || '-').trim() || '-';
  const low = text.toLowerCase();
  if (low.includes('prioritas')) {
    return `<span class="badge badge-prio">${escapeHtml(text)}</span>`;
  }
  if (low.includes('dukung')) {
    return `<span class="badge badge-pink">${escapeHtml(text)}</span>`;
  }
  if (low.includes('pertahankan') || low.includes('baik') || low.includes('terlaksana')) {
    return `<span class="badge badge-baik">${escapeHtml(text)}</span>`;
  }
  if (low.includes('selaras') || low.includes('sebagian') || low.includes('perlu')) {
    return `<span class="badge badge-sedang">${escapeHtml(text)}</span>`;
  }
  if (low.includes('terkait')) {
    return `<span class="badge badge-blue">${escapeHtml(text)}</span>`;
  }
  if (low.includes('belum')) {
    return `<span class="badge badge-kurang">${escapeHtml(text)}</span>`;
  }
  return `<span class="badge badge-na">${escapeHtml(text)}</span>`;
}

function monevStatusBadgeHtml(status: string): string {
  const low = String(status || '').toLowerCase();
  if (low.includes('terlaksana')) {
    return `<span class="badge badge-baik">Terlaksana</span>`;
  }
  if (low.includes('sebagian')) {
    return `<span class="badge badge-sedang">Sebagian</span>`;
  }
  return `<span class="badge badge-kurang">Belum</span>`;
}

function inferCrossSnpTags(text: string, fallbackCode?: string): string {
  const t = `${text} ${fallbackCode || ''}`.toLowerCase();
  if (/a\.2|numerasi/.test(t)) return 'SKL, Penilaian, PTK, Sarpras, Pembiayaan';
  if (/a\.1|literasi/.test(t)) return 'SKL, Isi, Sarpras, Pembiayaan';
  if (/a\.3|karakter|profil lulusan/.test(t)) return 'SKL, Isi, Proses, Pengelolaan';
  if (/d\.1|pembelajaran/.test(t)) return 'Proses, Isi, PTK, Pengelolaan';
  if (/d\.2|refleksi/.test(t)) return 'PTK, Proses, Pengelolaan';
  if (/d\.4|d\.8|d\.10|d\.18|keamanan|kebinekaan|bencana|inklusi/.test(t)) {
    return 'Proses, Sarpras, Pengelolaan';
  }
  if (/e\.2|e\.3|e\.5|anggaran|tik|bosp|pembiayaan/.test(t)) return 'Pembiayaan, Pengelolaan';
  if (/e\.7|sarpras|fasilitas|buku/.test(t)) return 'Sarpras, Pembiayaan';
  return 'SKL, Proses, Pengelolaan';
}

function formatIndShort(r: RktRaporSummaryItem | undefined, code: string): string {
  if (!r) return '';
  const score = formatScoreId(r.skor);
  const label = normalizeLabel(r.label, r.skor);
  const delta = formatDeltaId(r.delta);
  const tail = delta !== '-' ? `${label}, ${delta}` : label;
  return `${code}: ${score} (${tail})`;
}

export function getDefaultEdsTpmps(data: RktDocumentData | null): EdsTpmpsMember[] {
  const master = data?.master;
  return [
    {
      nama: master?.kepala?.trim() || '',
      jabatan: 'Kepala Sekolah',
      peran: 'Penanggung Jawab',
      tugas: 'Pengesahan & supervisi',
      fokusSnp: 'Pengelolaan & Pengesahan',
    },
    {
      nama: '',
      jabatan: 'Guru Kelas',
      peran: 'Ketua TPMPS',
      tugas: 'Koordinasi analisis PBD',
      fokusSnp: 'SKL, Isi, Proses, Penilaian',
    },
    {
      nama: '',
      jabatan: 'Guru / Sekretaris',
      peran: 'Sekretaris',
      tugas: 'Notulen & penyusunan EDS',
      fokusSnp: 'SKL (Literasi) & Notulen',
    },
    {
      nama: master?.bendahara?.trim() || '',
      jabatan: 'Bendahara / Operator',
      peran: 'Pengelola Data',
      tugas: 'Unduh Rapor & ARKAS',
      fokusSnp: 'PTK, Sarpras, Pembiayaan',
    },
    {
      nama: master?.komite?.trim() || '',
      jabatan: 'Perwakilan Komite',
      peran: 'Anggota Eksternal',
      tugas: 'Masukan orang tua/mitra',
      fokusSnp: 'Pengelolaan & Pembiayaan',
    },
  ];
}

export function getDefaultEdsInternalItems(
  data: RktDocumentData | null,
  profile: RktCustomProfile
): EdsInternalEvidence[] {
  const siswa = String(profile.jumlahSiswa || '').trim();
  const rombel = String(profile.jumlahRombel || '').trim();
  const gtkTotal = getProfileGtkTotal(profile, data?.gtkTotal || 0);
  const tik = String(profile.perangkatTik || '').trim();
  const sarprasCount = data?.sarprasItems?.length || 0;
  const arkasSummary = data?.arkasSheetData?.summary;
  const totalBelanja = arkasSummary?.belanjaTotal || 0;

  const items: EdsInternalEvidence[] = [
    {
      aspek: 'Ketenagaan & Supervisi Kelas',
      temuan:
        gtkTotal > 0
          ? `Didukung ${gtkTotal} GTK (Kepala, Guru, dan Tendik); perlu penguatan refleksi dan pembelajaran interaktif berbasis umpan balik konstruktif.`
          : 'Hasil observasi akademik dan rapat refleksi komunitas belajar (kombel) guru.',
      bukti: 'Data Pegawai, jadwal kombel & lembar observasi supervisi akademik',
      kaitan: 'D.1 Kualitas Belajar',
    },
    {
      aspek: 'Peserta Didik & Asesmen Kelas',
      temuan:
        siswa || rombel
          ? `Layanan pembelajaran mencakup ${siswa ? `${siswa} siswa` : 'seluruh siswa'}${rombel ? ` dalam ${rombel} rombel` : ''}; perlu penguatan soal kontekstual literasi dan numerasi.`
          : 'Rekap asesmen harian dan analisis butir soal perlu ditindaklanjuti untuk penguatan numerasi.',
      bukti: 'Rekap nilai, analisis butir soal & presensi peserta didik',
      kaitan: 'A.1 & A.2 Literasi/Numerasi',
    },
    {
      aspek: 'Sarana Prasarana & Perpustakaan',
      temuan:
        sarprasCount > 0 || tik
          ? `Tercatat ${sarprasCount > 0 ? `${sarprasCount} item pada Analisis Sarpras` : 'data sarana internal'}${tik ? ` serta ${tik} perangkat TIK` : ''}; pemanfaatan buku bacaan dan sudut baca kelas terus dioptimalkan.`
          : 'Inventaris ruang kelas, perpustakaan, sanitasi, dan perangkat TIK sekolah.',
      bukti: 'Analisis Sarpras, Analisis Buku & katalog perpustakaan',
      kaitan: 'E.7 Indeks Fasilitas & A.1',
    },
  ];

  if (totalBelanja > 0) {
    items.push({
      aspek: 'Pengelolaan Anggaran ARKAS',
      temuan: `Rencana belanja ARKAS sebesar ${formatRupiahIndo(totalBelanja)} (Operasi: ${formatRupiahIndo(arkasSummary?.operasiTotal || 0)}, Modal: ${formatRupiahIndo(arkasSummary?.modalTotal || 0)}).`,
      bukti: 'Sheet ARKAS, Lembar Kerja ARKAS & BKU',
      kaitan: 'E.2 & E.3 Pemanfaatan Sumber Daya',
    });
  }

  return items;
}

export function getDefaultEdsSnpItems(
  data: RktDocumentData | null,
  profile: RktCustomProfile,
  tahunAnggaran?: string
): EdsSnpMappingItem[] {
  const rapor = data ? buildNormalizedRaporList(data) : [];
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
  const ruangPerpus = String(profile.ruangPerpus || '').trim();
  const tik = String(profile.perangkatTik || '').trim();
  const sarprasCount = data?.sarprasItems?.length || 0;
  const arkasSummary = data?.arkasSheetData?.summary;
  const totalBelanja = arkasSummary?.belanjaTotal || 0;
  const opTotal = arkasSummary?.operasiTotal || 0;
  const mdTotal = arkasSummary?.modalTotal || 0;
  const tahun = tahunAnggaran || resolveTahunAnggaran(data, profile);

  const sklLines = [
    formatIndShort(a1, 'A.1'),
    formatIndShort(a2, 'A.2'),
    formatIndShort(a3, 'A.3'),
  ].filter(Boolean);

  const prosesLines = [
    formatIndShort(d1, 'D.1'),
    formatIndShort(d4, 'D.4'),
    formatIndShort(d8, 'D.8'),
  ].filter(Boolean);

  const ptkLines = [formatIndShort(d2, 'D.2'), formatIndShort(c3, 'C.3')].filter(Boolean);

  const kelolaLines = [formatIndShort(e1, 'E.1'), formatIndShort(e3, 'E.3')].filter(Boolean);

  const a1Label = a1 ? normalizeLabel(a1.label, a1.skor) : 'Sedang';
  const a2Label = a2 ? normalizeLabel(a2.label, a2.skor) : 'Kurang';
  const sklStatus =
    a1Label === 'Baik' && a2Label === 'Baik' ? 'Pertahankan' : 'Prioritas 1 & 2';

  const d1Label = d1 ? normalizeLabel(d1.label, d1.skor) : 'Sedang';
  const prosesStatus = d1Label === 'Baik' ? 'Pertahankan' : 'Prioritas 3';

  return [
    {
      nomor: 1,
      standar: '1. Standar Kompetensi Lulusan (SKL)',
      indikatorRapor: 'A.1 Kemampuan Literasi\nA.2 Kemampuan Numerasi\nA.3 Karakter',
      kondisiDanSkor:
        sklLines.length > 0
          ? sklLines.join('\n')
          : 'Capaian literasi, numerasi, dan karakter merujuk pada hasil unduhan Rapor Pendidikan terbaru.',
      buktiInternal: 'Rekap nilai rapor, portofolio proyek, analisis butir soal harian & presensi',
      kesenjangan:
        a1Label === 'Baik' && a2Label === 'Baik'
          ? 'Capaian utama sudah baik; perlu menjaga konsistensi soal kontekstual & karakter.'
          : 'Siswa masih perlu penguatan soal cerita numerasi kontekstual dan pemahaman teks informasi panjang.',
      status: sklStatus,
    },
    {
      nomor: 2,
      standar: '2. Standar Isi',
      indikatorRapor: 'D.3.2 Pengelolaan kurikulum satuan pendidikan',
      kondisiDanSkor: d3
        ? `${formatIndShort(d3, 'D.3')}. Dokumen ${profile.kurikulum || 'Kurikulum Merdeka'} tersedia.`
        : `Dokumen ${profile.kurikulum || 'Kurikulum Merdeka'} tersedia; muatan literasi-numerasi lintas mapel perlu dirinci.`,
      buktiInternal: 'Dokumen KSP, CP/TP/ATP, daftar muatan lokal & program kokurikuler',
      kesenjangan:
        'ATP Matematika & Bahasa Indonesia belum seluruhnya selaras dengan konteks lokal dan asesmen diagnostik.',
      status: 'Perlu Penguatan',
    },
    {
      nomor: 3,
      standar: '3. Standar Proses',
      indikatorRapor: 'D.1 Kualitas Pembelajaran\nD.4 Iklim Keamanan\nD.8 Iklim Kebinekaan',
      kondisiDanSkor:
        prosesLines.length > 0
          ? prosesLines.join('\n')
          : 'Mutu pembelajaran, iklim keamanan, dan kebinekaan dipantau melalui supervisi akademik.',
      buktiInternal: 'Modul ajar, jadwal pelajaran, lembar observasi supervisi kelas & dokumentasi TPPK',
      kesenjangan:
        'Sebagian pembelajaran masih dominan ceramah; umpan balik konstruktif dan pembelajaran mendalam perlu diratakan.',
      status: prosesStatus,
    },
    {
      nomor: 4,
      standar: '4. Standar Penilaian Pendidikan',
      indikatorRapor: 'D.1.3 Metode pembelajaran (umpan balik & asesmen formatif)',
      kondisiDanSkor: d1
        ? `Terkait ${formatIndShort(d1, 'D.1')}. Asesmen sumatif rutin, penguatan soal penalaran masih perlu ditingkatkan.`
        : 'Asesmen sumatif dilaksanakan rutin; instrumen asesmen formatif & soal penalaran masih perlu penguatan.',
      buktiInternal: 'Kisi-kisi soal, rubrik proyek, bank soal PTS/PAS & buku nilai guru',
      kesenjangan:
        'Sebagian besar soal ulangan masih mengukur hafalan/prosedur mekanis daripada penalaran kontekstual.',
      status: 'Perlu Penguatan',
    },
    {
      nomor: 5,
      standar: '5. Standar Pendidik & Tenaga Kependidikan (PTK)',
      indikatorRapor: 'D.2 Refleksi & perbaikan pembelajaran oleh guru\nC.3 Pengalaman pelatihan PTK',
      kondisiDanSkor: [
        ...ptkLines,
        gtkTotal > 0 ? `Jumlah total: ${gtkTotal} GTK (Kepala, Guru, & Tendik).` : '',
      ]
        .filter(Boolean)
        .join('\n') || 'Data kualifikasi, beban mengajar, dan pelatihan PTK merujuk pada Data Pegawai.',
      buktiInternal: 'SK pembagian tugas, Data Pegawai, sertifikat pelatihan & daftar hadir kombel',
      kesenjangan:
        'Pelatihan guru tentang soal numerasi kontekstual, literasi, dan refleksi praktik mengajar belum merata.',
      status: 'Terkait P1–P3',
    },
    {
      nomor: 6,
      standar: '6. Standar Sarana & Prasarana',
      indikatorRapor: 'E.7 Indeks fasilitas & sumber belajar\nE.6 Ketersediaan buku pendidikan',
      kondisiDanSkor: [
        e7 ? formatIndShort(e7, 'E.7') : '',
        ruangKelas || rombel
          ? `${ruangKelas || rombel} ruang kelas; ${ruangPerpus || '1'} perpustakaan${tik ? `; ${tik} perangkat TIK` : ''}.`
          : '',
        sarprasCount > 0 ? `${sarprasCount} item terdata pada Analisis Sarpras.` : '',
      ]
        .filter(Boolean)
        .join('\n') || 'Kondisi ruang kelas, perpustakaan, sanitasi, dan alat peraga sesuai inventaris sekolah.',
      buktiInternal: 'Analisis Sarpras, Analisis Buku, KIB, katalog perpustakaan & kondisi ruang',
      kesenjangan:
        'Kekurangan buku bacaan non-teks kelas awal, pengayaan literasi, dan alat peraga Matematika.',
      status: 'Dukung P1 & P2',
    },
    {
      nomor: 7,
      standar: '7. Standar Pengelolaan',
      indikatorRapor: 'E.1 Partisipasi warga satuan pendidikan\nE.3 Pemanfaatan TIK pengelolaan',
      kondisiDanSkor:
        kelolaLines.length > 0
          ? `${kelolaLines.join('\n')}\nTPMPS & komite aktif dalam rapat perencanaan tahunan.`
          : 'TPMPS, kepala sekolah, dan komite aktif dalam rapat penyusunan RKT serta supervisi.',
      buktiInternal: 'SK TPMPS, RKJM/RKS, RKT, notulen rapat komite & jadwal Monev',
      kesenjangan:
        'Dokumentasi tindak lanjut hasil supervisi bulanan dan pelibatan warga sekolah perlu diseragamkan.',
      status:
        (e1 && normalizeLabel(e1.label, e1.skor) === 'Baik') ||
        (e3 && normalizeLabel(e3.label, e3.skor) === 'Baik')
          ? 'Pertahankan'
          : 'Perlu Penguatan',
    },
    {
      nomor: 8,
      standar: '8. Standar Pembiayaan',
      indikatorRapor: 'E.2 Proporsi pembelanjaan peningkatan mutu\nE.3 Pemanfaatan TIK anggaran',
      kondisiDanSkor:
        totalBelanja > 0
          ? `Rencana belanja ARKAS TA ${tahun}: ${formatRupiahIndo(totalBelanja)} (Operasi ${formatRupiahIndo(opTotal)}, Modal ${formatRupiahIndo(mdTotal)}).${e2 ? `\n${formatIndShort(e2, 'E.2')}` : ''}`
          : `Pengelolaan BOSP Reguler tertib; pelaporan tepat waktu dan sinkronisasi ARKAS TA ${tahun} terus dimutakhirkan.`,
      buktiInternal: 'Sheet ARKAS, Lembar Kerja ARKAS, RKAS, BKU, arsip SPJ & pajak',
      kesenjangan:
        'Alokasi belanja peningkatan mutu literasi–numerasi, buku, dan pelatihan guru perlu terus dioptimalkan.',
      status: 'Selaraskan RKAS',
    },
  ];
}

export function getDefaultEdsMonevItems(tahunAnggaran: string): EdsMonevItem[] {
  return [
    {
      periode: `Maret ${tahunAnggaran}`,
      cakupanSnp: 'Isi, Proses, PTK',
      fokus: 'Reviu ATP, keterlaksanaan kombel numerasi/literasi & sudut baca kelas',
      instrumen: 'Dokumen KSP, daftar hadir, notulen, foto',
      pelaksana: 'TPMPS',
    },
    {
      periode: `Juli ${tahunAnggaran}`,
      cakupanSnp: 'Sarpras, Pembiayaan, Penilaian',
      fokus: 'Realisasi belanja buku/alat peraga BOSP & kualitas asesmen semester 1',
      instrumen: 'BKU/SPJ ARKAS, KIB, kisi-kisi soal',
      pelaksana: 'Kepsek & Bendahara',
    },
    {
      periode: `November ${tahunAnggaran}`,
      cakupanSnp: 'SKL & Pengelolaan (8 SNP)',
      fokus: `Capaian target tahunan, laporan AMI/Monev & RTL siklus ${Number(tahunAnggaran) + 1 || tahunAnggaran}`,
      instrumen: `Laporan Monev & RTL tahun berikutnya`,
      pelaksana: 'TPMPS & Komite',
    },
  ];
}

export function getDefaultEdsMonevReportItems(
  data: RktDocumentData | null,
  tahunAnggaran: string
): EdsLaporanMonevItem[] {
  const irbItems = Array.isArray(data?.irbItems) ? data.irbItems : [];
  const rkjpItems = Array.isArray(data?.rkjpItems) ? data.rkjpItems : [];
  const arkasAgg = Array.isArray(data?.arkasAgg) ? data.arkasAgg : [];

  if (irbItems.length > 0) {
    return irbItems.slice(0, 6).map((item, idx) => {
      const kode = extractIndCode(item.identifikasi) || `P${idx + 1}`;
      const shortTitle =
        item.identifikasi.replace(/^[A-Z]\.\d+(?:\.\d+)?\s*/i, '').trim() || item.identifikasi;
      const snpTags = inferCrossSnpTags(item.identifikasi, kode);
      const benahiLines =
        Array.isArray(item.benahiList) && item.benahiList.length > 0
          ? item.benahiList.filter(Boolean)
          : [item.kegiatanBenahi].filter(Boolean);
      const matchedRkjp = rkjpItems.find(
        (rk) =>
          norm(rk.kegiatanBenahi) === norm(item.kegiatanBenahi) ||
          (kode && extractIndCode(rk.identifikasi) === kode)
      );
      const matchedArkas = arkasAgg.find(
        (a) =>
          norm(a.kegiatanBenahi) === norm(item.kegiatanBenahi) ||
          (matchedRkjp?.kodeKegiatan && norm(a.kodeKegiatan) === norm(matchedRkjp.kodeKegiatan))
      );
      const budgetStr =
        matchedArkas && matchedArkas.totalBudget > 0
          ? `BOSP ${formatRupiahIndo(matchedArkas.totalBudget)}`
          : /ya/i.test(String(item.tindakLanjut || ''))
          ? 'Dianggarkan di ARKAS'
          : 'Non-anggaran';
      return {
        prioritasSnp: `P${idx + 1} — ${kode} ${shortTitle}\n(${snpTags})`,
        kegiatanBenahi:
          benahiLines.length > 1
            ? benahiLines.map((b, i) => `${i + 1}. ${b}`).join('\n')
            : benahiLines[0] || '-',
        realisasi: `Target pelaksanaan TA ${tahunAnggaran}.\nDana: ${budgetStr}.`,
        status: idx === 0 ? 'Terlaksana' : 'Sebagian',
        temuan: 'Diisi hasil temuan dampak mutu dan kendala lapangan saat pelaksanaan Monev.',
        rtl: `Pertahankan praktik baik & tindak lanjuti kekurangan pada RKT siklus ${Number(tahunAnggaran) + 1 || tahunAnggaran}.`,
      };
    });
  }

  return [
    {
      prioritasSnp: 'P1 — A.2 Numerasi\n(SKL, Penilaian, PTK, Sarpras, Pembiayaan)',
      kegiatanBenahi:
        '1. Workshop kombel soal kontekstual.\n2. Pembiasaan 10 menit soal cerita.\n3. Pengadaan alat peraga pecahan.',
      realisasi: 'Diisi capaian fisik kegiatan & realisasi dana BOSP/ARKAS.',
      status: 'Terlaksana',
      temuan: 'Siswa lebih aktif memakai alat peraga; pendampingan soal cerita dilanjutkan.',
      rtl: `Pertahankan & perbaiki pada RKT ${Number(tahunAnggaran) + 1 || tahunAnggaran}.`,
    },
    {
      prioritasSnp: 'P2 — A.1 Literasi\n(SKL, Isi, Sarpras, Pembiayaan)',
      kegiatanBenahi:
        '1. Penataan & rotasi sudut baca kelas.\n2. Membaca nyaring terjadwal.\n3. Pengadaan buku bacaan non-teks.',
      realisasi: 'Diisi jumlah kelas aktif sudut baca & realisasi buku.',
      status: 'Sebagian',
      temuan: 'Minat baca meningkat; pemenuhan buku pengayaan kelas awal dilanjutkan.',
      rtl: 'Lanjutkan pengadaan buku & pantau rotasi bulanan.',
    },
  ];
}

function getEffectiveTpmps(data: RktDocumentData, profile: RktCustomProfile): EdsTpmpsMember[] {
  if (Array.isArray(profile.edsTpmps) && profile.edsTpmps.length > 0) {
    return profile.edsTpmps;
  }
  return getDefaultEdsTpmps(data);
}

function getEffectiveSnpItems(
  data: RktDocumentData,
  profile: RktCustomProfile,
  tahunAnggaran: string
): EdsSnpMappingItem[] {
  if (Array.isArray(profile.edsSnpItems) && profile.edsSnpItems.length > 0) {
    return profile.edsSnpItems;
  }
  return getDefaultEdsSnpItems(data, profile, tahunAnggaran);
}

function getEffectiveMonevItems(
  profile: RktCustomProfile,
  tahunAnggaran: string
): EdsMonevItem[] {
  if (Array.isArray(profile.edsMonevItems) && profile.edsMonevItems.length > 0) {
    return profile.edsMonevItems;
  }
  return getDefaultEdsMonevItems(tahunAnggaran);
}

function getEffectiveMonevReportItems(
  data: RktDocumentData,
  profile: RktCustomProfile,
  tahunAnggaran: string
): EdsLaporanMonevItem[] {
  if (Array.isArray(profile.edsMonevReportItems) && profile.edsMonevReportItems.length > 0) {
    return profile.edsMonevReportItems;
  }
  return getDefaultEdsMonevReportItems(data, tahunAnggaran);
}

function buildNormalizedRaporList(data: RktDocumentData): RktRaporSummaryItem[] {
  const fromSummary = Array.isArray(data.raporSummary) ? data.raporSummary : [];
  if (fromSummary.length > 0) {
    return fromSummary.map((r) => {
      const parsed = parseRaporDeltaAndPrior(r.capaian, r.skor);
      return {
        ...r,
        skorLalu: r.skorLalu && r.skorLalu !== '-' ? r.skorLalu : parsed.skorLalu,
        delta: r.delta && r.delta !== '-' ? r.delta : parsed.delta,
      };
    });
  }
  const seen = new Set<string>();
  const out: RktRaporSummaryItem[] = [];
  for (const it of data.irbItems || []) {
    const kode = extractIndCode(it.identifikasi) || `P${out.length + 1}`;
    if (seen.has(kode)) continue;
    seen.add(kode);
    out.push({
      kode,
      identifikasi:
        it.identifikasi.replace(/^[A-Z]\.\d+(?:\.\d+)?\s*/i, '').trim() || it.identifikasi,
      capaian: '-',
      skor: it.skor || '-',
      skorLalu: '-',
      delta: '-',
      label: it.kategori || '-',
      akarMasalah: it.akarMasalah || '-',
      kegiatanBenahi: it.kegiatanBenahi || '-',
    });
  }
  return out;
}

function nl2brEsc(text?: string): string {
  return escapeHtml(String(text || '-').trim() || '-').replace(/\r?\n/g, '<br/>');
}

export function buildEdsHtmlDocument(
  data: RktDocumentData,
  profile: RktCustomProfile,
  options: BuildEdsHtmlOptions = {}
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
  const tahunSebelumnya = String(Math.max(2020, (parseInt(tahunAnggaran, 10) || 2027) - 1));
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

  const tglPengesahan = formatTanggalIndoFromIso(options.tglAnalisis);
  const tglRapat = profile.edsTanggalRapat?.trim()
    ? formatTanggalIndoFromIso(profile.edsTanggalRapat.trim())
    : tglPengesahan;
  const tglMonev = profile.edsMonevTanggal?.trim()
    ? formatTanggalIndoFromIso(profile.edsMonevTanggal.trim())
    : `25 November ${tahunAnggaran}`;
  const nomorSk = profile.edsNomorSkTpmps?.trim() || '-';
  const monevPeriode = profile.edsMonevPeriode === 'tengah' ? 'tengah' : 'akhir';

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

  // 1. TPMPS rows
  const tpmpsRows = getEffectiveTpmps(data, profile);
  const ketuaTpmpsRow = tpmpsRows.find((m) => /ketua/i.test(m.peran || ''));
  const ketuaTpmpsNama = ketuaTpmpsRow?.nama?.trim() || '....................................';
  const ketuaTpmpsNip = profile.edsKetuaTpmpsNip?.trim() || '-';
  const timPemantauRingkas =
    tpmpsRows
      .filter((m) => m.nama.trim())
      .slice(0, 4)
      .map((m) => `${m.nama.trim()} (${m.peran.trim() || m.jabatan.trim() || 'Anggota'})`)
      .join(', ') || `${kepala} (PJ), Ketua TPMPS, Sekretaris`;

  const tpmpsHtml = tpmpsRows
    .filter((m) => m.nama.trim() || m.jabatan.trim() || m.peran.trim() || m.tugas.trim())
    .map(
      (m, idx) => `
      <tr>
        <td class="num-col">${idx + 1}</td>
        <td>${escapeHtml(m.nama.trim() || '-')}</td>
        <td>${escapeHtml(m.jabatan.trim() || '-')}</td>
        <td>${escapeHtml(m.peran.trim() || '-')}</td>
        <td>${escapeHtml((m.fokusSnp || m.tugas || '-').trim())}</td>
      </tr>`
    )
    .join('');

  // 2. 8 SNP rows (split 1-5 on page 2 and 6-8 on page 3 matching PDF rhythm)
  const snpItems = getEffectiveSnpItems(data, profile, tahunAnggaran);
  const renderSnpRow = (item: EdsSnpMappingItem) => `
      <tr>
        <td style="width:16%;"><strong>${escapeHtml(item.standar || `${item.nomor}. Standar`)}</strong></td>
        <td style="width:17%;">${nl2brEsc(item.indikatorRapor)}</td>
        <td style="width:21%;">${nl2brEsc(item.kondisiDanSkor)}</td>
        <td style="width:18%;">${nl2brEsc(item.buktiInternal)}</td>
        <td style="width:15%;">${nl2brEsc(item.kesenjangan)}</td>
        <td style="width:13%;white-space:nowrap;">${snpStatusBadgeHtml(item.status)}</td>
      </tr>`;

  const snpHeadHtml = `
      <thead>
        <tr>
          <th style="width:16%;">Standar Nasional<br/>Pendidikan (SNP)</th>
          <th style="width:17%;">Kaitan Indikator<br/>Rapor Pendidikan</th>
          <th style="width:21%;">Kondisi Nyata &amp; Skor<br/>Terbaru (${escapeHtml(tahunAnggaran)})</th>
          <th style="width:18%;">Bukti Fisik<br/>Internal Sekolah</th>
          <th style="width:15%;">Kesenjangan /<br/>Masalah Utama</th>
          <th style="width:13%;">Status</th>
        </tr>
      </thead>`;

  const snpPart1Html = snpItems.slice(0, 5).map(renderSnpRow).join('');
  const snpPart2Html = snpItems.slice(5).map(renderSnpRow).join('');

  // 3. Rekapitulasi Indikator Utama Rapor (bonus compact table so no real score is lost)
  const raporList = buildNormalizedRaporList(data);
  const irbCodesOrder: string[] = [];
  (data.irbItems || []).forEach((it) => {
    const c = extractIndCode(it.identifikasi);
    if (c && !irbCodesOrder.includes(c)) irbCodesOrder.push(c);
  });
  const preferredOrder = [
    'A.1',
    'A.2',
    'A.3',
    'D.1',
    'D.2',
    'D.3',
    'D.4',
    'D.6',
    'D.8',
    'D.10',
    'D.18',
    'D.19',
  ];
  const sortedRapor = [...raporList].sort((a, b) => {
    const ia = preferredOrder.indexOf(String(a.kode || '').toUpperCase());
    const ib = preferredOrder.indexOf(String(b.kode || '').toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return String(a.kode || '').localeCompare(String(b.kode || ''));
  });

  const priorityMap = new Map<string, string>();
  let nextP = 1;
  sortedRapor
    .filter(
      (r) =>
        irbCodesOrder.includes(String(r.kode || '').toUpperCase()) ||
        normalizeLabel(r.label, r.skor) === 'Kurang'
    )
    .sort((a, b) => {
      const rank = (l: string) => (l === 'Kurang' ? 0 : l === 'Sedang' ? 1 : 2);
      return rank(normalizeLabel(a.label, a.skor)) - rank(normalizeLabel(b.label, b.skor));
    })
    .forEach((r) => {
      const code = String(r.kode || '').toUpperCase();
      if (!priorityMap.has(code)) {
        priorityMap.set(code, `Ya (P${nextP})`);
        nextP++;
      }
    });

  const raporRowsHtml = sortedRapor
    .map((r) => {
      const code = String(r.kode || '').toUpperCase();
      const label = normalizeLabel(r.label, r.skor);
      const prioText = priorityMap.get(code) || (label === 'Kurang' ? 'Ya' : 'Pantau');
      return `
        <tr>
          <td class="tnum">${escapeHtml(r.kode || '-')}</td>
          <td>${escapeHtml(r.identifikasi || '-')}</td>
          <td class="tnum">${escapeHtml(formatScoreId(r.skorLalu))}</td>
          <td class="tnum">${escapeHtml(formatScoreId(r.skor))}</td>
          <td class="tnum">${escapeHtml(formatDeltaId(r.delta))}</td>
          <td style="white-space:nowrap;">${labelBadgeHtml(label)}</td>
          <td style="white-space:nowrap;font-weight:${prioText.startsWith('Ya') ? '600' : '400'};color:${prioText.startsWith('Ya') ? '#0f172a' : '#334155'};">${escapeHtml(prioText)}</td>
        </tr>`;
    })
    .join('');

  const hasRaporTable = sortedRapor.length > 0;
  const raporNeedsOwnPage = sortedRapor.length > 8;
  const totalPages = raporNeedsOwnPage ? 6 : 5;
  const pIrb = raporNeedsOwnPage ? 5 : 4;
  const pLampiran = totalPages;

  const raporSectionHtml = hasRaporTable
    ? `
    <h3 class="sec-title" style="margin-top:${raporNeedsOwnPage ? '0' : '16px'};">2.1 Rekapitulasi Indikator Utama Rapor Pendidikan (${escapeHtml(tahunAnggaran)})</h3>
    <table class="eds-tbl compact-tbl">
      <thead>
        <tr>
          <th style="width:8%;">Kode</th>
          <th style="width:32%;">Indikator Rapor Pendidikan</th>
          <th style="width:11%;">Skor ${escapeHtml(tahunSebelumnya)}</th>
          <th style="width:11%;">Skor ${escapeHtml(tahunAnggaran)}</th>
          <th style="width:11%;">Perubahan</th>
          <th style="width:14%;">Label</th>
          <th style="width:13%;">Prioritas</th>
        </tr>
      </thead>
      <tbody>
        ${raporRowsHtml}
      </tbody>
    </table>`
    : '';

  // 4. BAB III Matriks IRB Lintas SNP
  const irbItems = Array.isArray(data.irbItems) ? data.irbItems : [];
  const rkjpItems = Array.isArray(data.rkjpItems) ? data.rkjpItems : [];
  const arkasAgg = Array.isArray(data.arkasAgg) ? data.arkasAgg : [];

  const irbMatrixHtml =
    irbItems.length > 0
      ? irbItems
          .map((item, idx) => {
            const kode = extractIndCode(item.identifikasi) || `P${idx + 1}`;
            const label = normalizeLabel(item.kategori, item.skor);
            const snpTags = inferCrossSnpTags(item.identifikasi, kode);
            const matchedRkjp = rkjpItems.find(
              (rk) =>
                norm(rk.kegiatanBenahi) === norm(item.kegiatanBenahi) ||
                (kode && extractIndCode(rk.identifikasi) === kode)
            );
            const matchedArkas = arkasAgg.find(
              (a) =>
                norm(a.kegiatanBenahi) === norm(item.kegiatanBenahi) ||
                (matchedRkjp?.kodeKegiatan &&
                  norm(a.kodeKegiatan) === norm(matchedRkjp.kodeKegiatan))
            );
            const benahiLines =
              Array.isArray(item.benahiList) && item.benahiList.length > 0
                ? item.benahiList.filter(Boolean)
                : [item.kegiatanBenahi].filter(Boolean);
            const benahiHtml =
              benahiLines.length > 1
                ? `<ol style="margin:0;padding-left:14px;">${benahiLines
                    .map((b) => `<li style="margin-bottom:2px;">${escapeHtml(b)}</li>`)
                    .join('')}</ol>`
                : escapeHtml(benahiLines[0] || '-');

            const isBudgeted =
              /ya/i.test(String(item.tindakLanjut || '')) ||
              /ya/i.test(String(matchedRkjp?.membutuhkanBiaya || ''));
            const bulanText =
              matchedArkas && matchedArkas.months.length > 0
                ? matchedArkas.months.join(', ')
                : `TA ${tahunAnggaran}`;
            const kodeArkasStr = matchedRkjp?.kodeKegiatan || matchedArkas?.kodeKegiatan || '';
            const anggaranStr =
              matchedArkas && matchedArkas.totalBudget > 0
                ? formatRupiahIndo(matchedArkas.totalBudget)
                : '';

            const targetScore =
              label === 'Kurang'
                ? 'naik menuju Sedang/Baik'
                : label === 'Sedang'
                ? 'naik menuju Baik'
                : 'dipertahankan Baik';
            const pic = /A\.1|literasi/i.test(item.identifikasi)
              ? 'Koordinator Literasi'
              : /A\.2|numerasi/i.test(item.identifikasi)
              ? 'Ketua TPMPS'
              : /D\.4|D\.8|keamanan|kebinekaan/i.test(item.identifikasi)
              ? 'Tim TPPK & KS'
              : 'Kepala Sekolah';

            const resourceLines = [
              isBudgeted
                ? `BOSP Reguler${kodeArkasStr ? ` (Kode: ${escapeHtml(kodeArkasStr)})` : ''}${anggaranStr ? ` — ${escapeHtml(anggaranStr)}` : ''}`
                : 'Non-anggaran (optimalisasi kombel & supervisi).',
              `<strong>PJ:</strong> ${escapeHtml(pic)}`,
            ].join('<br/>');

            return `
              <tr>
                <td style="width:18%;">
                  <strong>P${idx + 1} &mdash; ${escapeHtml(kode)}</strong><br/>
                  ${escapeHtml(item.identifikasi.replace(/^[A-Z]\.\d+(?:\.\d+)?\s*/i, '').trim() || item.identifikasi)}<br/>
                  <span class="cell-sub">Skor ${escapeHtml(formatScoreId(item.skor))} (${escapeHtml(label)})</span><br/>
                  <span class="cell-tag"><em>Terkait: ${escapeHtml(snpTags)}</em></span>
                </td>
                <td style="width:19%;">${escapeHtml(item.akarMasalah || '-')}</td>
                <td style="width:27%;">${benahiHtml}</td>
                <td style="width:16%;">
                  Skor ${escapeHtml(kode)} ${escapeHtml(targetScore)}.<br/>
                  <em>${escapeHtml(bulanText)}</em>
                </td>
                <td style="width:20%;">${resourceLines}</td>
              </tr>`;
          })
          .join('')
      : `<tr><td colspan="5" class="tc muted">Belum ada data Identifikasi, Refleksi &amp; Benahi (IRB) di Database sekolah.</td></tr>`;

  // 5. BAB IV Jadwal Monev Lintas SNP
  const monevRows = getEffectiveMonevItems(profile, tahunAnggaran);
  const monevHtml = monevRows
    .filter((m) => m.periode.trim() || m.fokus.trim() || m.instrumen.trim() || m.pelaksana.trim())
    .map(
      (m) => `
      <tr>
        <td style="width:15%;">${escapeHtml(m.periode.trim() || '-')}</td>
        <td style="width:20%;">${escapeHtml((m.cakupanSnp || 'Lintas SNP').trim())}</td>
        <td style="width:29%;">${escapeHtml(m.fokus.trim() || '-')}</td>
        <td style="width:21%;">${escapeHtml(m.instrumen.trim() || '-')}</td>
        <td style="width:15%;">${escapeHtml(m.pelaksana.trim() || '-')}</td>
      </tr>`
    )
    .join('');

  // 6. LAMPIRAN: Format Laporan Hasil Monev
  const monevReportRows = getEffectiveMonevReportItems(data, profile, tahunAnggaran);
  const monevReportHtml = monevReportRows
    .map(
      (mr) => `
      <tr>
        <td style="width:16%;"><strong>${nl2brEsc(mr.prioritasSnp)}</strong></td>
        <td style="width:21%;">${nl2brEsc(mr.kegiatanBenahi)}</td>
        <td style="width:15%;">${nl2brEsc(mr.realisasi)}</td>
        <td style="width:11%;white-space:nowrap;">${monevStatusBadgeHtml(mr.status)}</td>
        <td style="width:19%;">${nl2brEsc(mr.temuan)}</td>
        <td style="width:18%;">${nl2brEsc(mr.rtl)}</td>
      </tr>`
    )
    .join('');

  const rekDipertahankan =
    profile.edsMonevDipertahankan?.trim() ||
    'Pembiasaan numerasi/literasi harian, rotasi sudut baca kelas, dan komunitas belajar (kombel) guru.';
  const rekDiperbaiki =
    profile.edsMonevDiperbaiki?.trim() ||
    'Penjadwalan observasi teman sejawat agar tidak bertabrakan dengan asesmen akhir semester serta pemesanan buku lebih awal.';
  const rekPembanding =
    profile.edsMonevPembanding?.trim() ||
    `Catatan dampak di atas disandingkan langsung dengan skor Rapor Pendidikan edisi ${tahunBerikutnya} saat rilis untuk menyusun EDS siklus berikutnya.`;

  const pageBreakCss = forWord
    ? `page-break-before: always; clear: both;`
    : `page-break-before: always; break-before: page;`;

  return `<!DOCTYPE html>
<html lang="id"${forWord ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"' : ''}>
<head>
<meta charset="utf-8" />
<title>EDS Lengkap 8 SNP &amp; Laporan Monev — ${escapeHtml(schoolName)}</title>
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
    font-size: 19pt;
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
  table.eds-tbl {
    width: 100%;
    border-collapse: collapse;
    margin: 5px 0 11px 0;
    font-size: 7.75pt;
    border: 0.6pt solid #dbe3ee;
  }
  table.eds-tbl.compact-tbl {
    font-size: 7.5pt;
  }
  table.eds-tbl thead {
    display: table-header-group;
  }
  table.eds-tbl tr {
    page-break-inside: avoid;
    break-inside: avoid;
  }
  table.eds-tbl thead th {
    background: #16325b;
    color: #ffffff;
    font-weight: 700;
    font-size: 7.6pt;
    text-align: left;
    padding: 7px 8px;
    border: none;
    border-bottom: 1.2pt solid #16325b;
    vertical-align: middle;
    line-height: 1.28;
  }
  table.eds-tbl tbody td {
    border: 0.5pt solid #e2e8f0;
    padding: 6.5px 7.5px;
    vertical-align: top;
    line-height: 1.38;
    color: #1e293b;
  }
  table.eds-tbl.compact-tbl tbody td {
    padding: 4.5px 6.5px;
  }
  table.eds-tbl tbody tr:nth-child(even) td {
    background: #f8fafc;
  }
  .num-col {
    text-align: left;
    font-variant-numeric: tabular-nums;
    width: 5%;
  }
  .tnum {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .cell-sub {
    color: #334155;
    font-size: 7.2pt;
  }
  .cell-tag {
    color: #475569;
    font-size: 7.1pt;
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
  .badge-kurang, .badge-prio { background: #fee2e2; color: #991b1b; }
  .badge-blue { background: #dbeafe; color: #1e40af; }
  .badge-pink { background: #fce7f3; color: #9d174d; }
  .badge-na { background: #f1f5f9; color: #475569; }
  .tc { text-align: center !important; }
  .tr { text-align: right !important; }
  .muted { color: #64748b; font-style: italic; }
  .sig-tbl {
    width: 100%;
    border-collapse: collapse;
    margin-top: 18px;
    font-size: 8.4pt;
    page-break-inside: avoid;
    break-inside: avoid;
  }
  .sig-tbl td {
    width: 50%;
    text-align: center;
    vertical-align: top;
    padding: 0 10px;
    line-height: 1.42;
  }
  .page-foot {
    margin-top: 14px;
    padding-top: 6px;
    border-top: 0.5pt solid #e2e8f0;
    font-size: 7.2pt;
    color: #64748b;
    width: 100%;
    border-collapse: collapse;
  }
  .chk {
    display: inline-block;
    font-size: 9pt;
    margin-right: 3px;
    color: #16325b;
    font-weight: 700;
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
        <div class="cover-badge">SIKLUS SPMI &bull; PEMETAAN MUTU (8 SNP)</div>
        <h1 class="cover-title">
          LAPORAN EVALUASI DIRI SEKOLAH (EDS)<br/>
          BERBASIS 8 STANDAR NASIONAL PENDIDIKAN,<br/>
          RAPOR PENDIDIKAN &amp; FORMAT LAPORAN MONEV
        </h1>
        <p class="cover-sub">
          Pemetaan Mutu Menyeluruh untuk Penyusunan RKJM/RKS, Lembar Kerja RKT, RKAS/ARKAS,<br/>
          serta Pemantauan &amp; Rencana Tindak Lanjut (RTL) Tahun Anggaran ${escapeHtml(tahunAnggaran)}
        </p>
        <hr class="cover-rule" />
        <div class="callout">
          <strong>Catatan Sumber Data:</strong> Laporan Evaluasi Diri Sekolah (EDS) lengkap ini disusun
          terintegrasi dari data Master Sekolah, hasil unduhan Rapor Pendidikan, matriks
          Identifikasi&ndash;Refleksi&ndash;Benahi (IRB), RKJP, rencana anggaran RKAS/ARKAS, data GTK &amp;
          Sarpras, serta bukti fisik internal satuan pendidikan.
        </div>
        <table class="meta-tbl">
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
            <td class="k">Acuan Regulasi &amp; Data</td>
            <td>8 Standar Nasional Pendidikan (PP No. 57 Tahun 2021 jo. PP No. 4 Tahun 2022), Rapor Pendidikan, &amp; Bukti Internal Sekolah</td>
          </tr>
          <tr>
            <td class="k">Nomor SK TPMPS</td>
            <td>${escapeHtml(nomorSk)}</td>
          </tr>
          <tr>
            <td class="k">Tanggal Pengesahan</td>
            <td>${escapeHtml(tglPengesahan)}</td>
          </tr>
        </table>
      </div>
      <div class="cover-footer">
        <div style="font-size:9.2pt;font-weight:700;color:#0f172a;letter-spacing:0.3px;">
          TIM PENJAMINAN MUTU PENDIDIKAN SEKOLAH (TPMPS)
        </div>
        <div style="font-size:8.4pt;color:#475569;margin-top:3px;">
          ${escapeHtml(schoolName)} &bull; Tahun ${escapeHtml(tahunAnggaran)}
        </div>
      </div>
    </div>
  </div>

  <!-- HALAMAN 2: BAB I & BAB II (SNP 1-5) -->
  <div class="page page-break">
    <div class="running-hdr">EDS Lengkap (8 SNP &amp; Rapor Pendidikan) + Laporan Monev &mdash; Tahun ${escapeHtml(tahunAnggaran)}</div>
    <h2 class="bab-title">BAB I. PENDAHULUAN, LANDASAN, DAN TIM PENYUSUN</h2>

    <h3 class="sec-title">1.1 Integrasi 8 SNP dengan Rapor Pendidikan dalam Siklus SPMI</h3>
    <p class="body-p">
      Laporan Evaluasi Diri Sekolah (EDS) versi lengkap ini memetakan seluruh
      <strong>8 Standar Nasional Pendidikan (SNP)</strong> agar tidak ada aspek mutu sekolah yang
      terlewat saat supervisi pengawas maupun persiapan akreditasi. Indikator pada
      <strong>Rapor Pendidikan</strong> ditempatkan sebagai bukti eksternal utama pada standar yang
      relevan (terutama Output dan Proses), sementara aspek yang tidak terekam penuh di Rapor
      Pendidikan (seperti kelengkapan KSP, kondisi ruang kelas, rasio buku, dan tata kelola BOSP)
      dilengkapi dengan <strong>bukti internal sekolah</strong>. Dokumen ini juga dilengkapi format
      <strong>Laporan Hasil Monitoring dan Evaluasi (Monev)</strong> serta Rencana Tindak Lanjut
      (RTL) sebagai penutup siklus SPMI tahunan.
    </p>

    <h3 class="sec-title">1.2 Susunan Tim Penjaminan Mutu Pendidikan Sekolah (TPMPS)</h3>
    <table class="eds-tbl compact-tbl">
      <thead>
        <tr>
          <th style="width:5%;">No</th>
          <th style="width:24%;">Nama</th>
          <th style="width:19%;">Jabatan</th>
          <th style="width:19%;">Peran TPMPS</th>
          <th style="width:33%;">Fokus Pemetaan SNP</th>
        </tr>
      </thead>
      <tbody>
        ${tpmpsHtml || `<tr><td colspan="5" class="tc muted">Belum ada susunan anggota TPMPS.</td></tr>`}
      </tbody>
    </table>

    <h2 class="bab-title" style="margin-top:16px;">BAB II. PEMETAAN MUTU LENGKAP 8 STANDAR NASIONAL PENDIDIKAN (SNP)</h2>
    <p class="body-p">
      Tabel berikut menyandingkan kedelapan SNP dengan indikator Rapor Pendidikan terkait, kondisi
      nyata dan bukti fisik internal sekolah, kesenjangan terhadap target mutu, serta status
      prioritas penanganannya.
    </p>

    <table class="eds-tbl">
      ${snpHeadHtml}
      <tbody>
        ${snpPart1Html}
      </tbody>
    </table>

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Dokumen SPMI Lengkap 8 SNP)</td>
        <td class="tr">Halaman 2 dari ${totalPages}</td>
      </tr>
    </table>
  </div>

  <!-- HALAMAN 3: LANJUTAN BAB II (SNP 6-8) + CALLOUT (+ REKAP RAPOR JIKA <= 8) -->
  <div class="page page-break">
    <div class="running-hdr">EDS Lengkap (8 SNP &amp; Rapor Pendidikan) + Laporan Monev &mdash; Tahun ${escapeHtml(tahunAnggaran)}</div>

    <table class="eds-tbl">
      ${snpHeadHtml}
      <tbody>
        ${snpPart2Html}
      </tbody>
    </table>

    <div class="callout-neutral">
      <strong>Cara Membaca Integrasi di Atas:</strong> Kegiatan penguatan pada
      <em>Standar Isi, Penilaian, PTK, Sarpras</em>, dan <em>Pembiayaan</em> dirancang untuk
      mendongkrak indikator prioritas pada <em>SKL</em> (A.1 Literasi, A.2 Numerasi) dan
      <em>Standar Proses</em> (D.1 Kualitas Pembelajaran). Dengan begitu, dokumen EDS memenuhi
      kelengkapan 8 SNP sekaligus tetap fokus mengikuti alur Perencanaan Berbasis Data (PBD).
    </div>

    ${!raporNeedsOwnPage ? raporSectionHtml : ''}

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Dokumen SPMI Lengkap 8 SNP)</td>
        <td class="tr">Halaman 3 dari ${totalPages}</td>
      </tr>
    </table>
  </div>

  ${
    raporNeedsOwnPage
      ? `
  <!-- HALAMAN 4: REKAPITULASI LENGKAP RAPOR PENDIDIKAN -->
  <div class="page page-break">
    <div class="running-hdr">EDS Lengkap (8 SNP &amp; Rapor Pendidikan) + Laporan Monev &mdash; Tahun ${escapeHtml(tahunAnggaran)}</div>
    ${raporSectionHtml}
    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Dokumen SPMI Lengkap 8 SNP)</td>
        <td class="tr">Halaman 4 dari ${totalPages}</td>
      </tr>
    </table>
  </div>`
      : ''
  }

  <!-- BAB III & BAB IV -->
  <div class="page page-break">
    <div class="running-hdr">EDS Lengkap (8 SNP &amp; Rapor Pendidikan) + Laporan Monev &mdash; Tahun ${escapeHtml(tahunAnggaran)}</div>
    <h2 class="bab-title">BAB III. MATRIKS IDENTIFIKASI, REFLEKSI, DAN BENAHI (IRB) LINTAS SNP</h2>
    <p class="body-p">
      Matriks ini menerjemahkan kesenjangan 8 SNP dan tab <strong>2.2 Rekomendasi Prioritas Rapor Pendidikan</strong>
      menjadi rencana aksi yang siap disalin ke <strong>Lembar Kerja RKT</strong> dan
      <strong>Lembar Kerja ARKAS</strong>.
    </p>

    <table class="eds-tbl compact-tbl">
      <thead>
        <tr>
          <th style="width:18%;">Identifikasi<br/>(Prioritas &amp; SNP)</th>
          <th style="width:19%;">Refleksi<br/>(Akar Masalah)</th>
          <th style="width:27%;">Benahi<br/>(Kegiatan Perbaikan Konkret)</th>
          <th style="width:16%;">Target &amp; Waktu</th>
          <th style="width:20%;">Anggaran / Kode<br/>SNP &amp; PJ</th>
        </tr>
      </thead>
      <tbody>
        ${irbMatrixHtml}
      </tbody>
    </table>

    <h2 class="bab-title" style="margin-top:16px;">BAB IV. JADWAL MONEV LINTAS SNP DAN PENGESAHAN EDS</h2>
    <h3 class="sec-title">4.1 Jadwal Pemantauan dan Evaluasi Internal (Monev)</h3>
    <table class="eds-tbl compact-tbl">
      <thead>
        <tr>
          <th style="width:15%;">Periode</th>
          <th style="width:20%;">Cakupan SNP</th>
          <th style="width:29%;">Fokus Pemeriksaan</th>
          <th style="width:21%;">Bukti / Instrumen</th>
          <th style="width:15%;">Pelaksana</th>
        </tr>
      </thead>
      <tbody>
        ${monevHtml || `<tr><td colspan="5" class="tc muted">Belum ada jadwal pemantauan internal.</td></tr>`}
      </tbody>
    </table>

    <h3 class="sec-title" style="margin-top:12px;">4.2 Lembar Pengesahan</h3>
    <p class="body-p">
      Laporan Evaluasi Diri Sekolah (EDS) berbasis 8 Standar Nasional Pendidikan yang terintegrasi
      dengan Rapor Pendidikan ini disahkan setelah dibahas bersama TPMPS, dewan guru, dan komite
      sekolah pada rapat refleksi tanggal <strong>${escapeHtml(tglRapat)}</strong>.
    </p>

    <table class="sig-tbl">
      <tr>
        <td>
          Mengetahui,<br/>
          Ketua Komite Sekolah
          <div style="height:48px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(komite)}</strong><br/>
          Komite ${escapeHtml(schoolName)}
        </td>
        <td>
          ${escapeHtml(kotaClean)}, ${escapeHtml(tglPengesahan)}<br/>
          Kepala ${escapeHtml(schoolName)}
          <div style="height:48px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(kepala)}</strong><br/>
          NIP. ${escapeHtml(nipKepala)}
        </td>
      </tr>
    </table>

    <p style="margin-top:14px;font-size:7.6pt;color:#475569;line-height:1.42;padding-top:8px;border-top:0.5pt dashed #cbd5e1;">
      <strong>Arsip Lampiran Wajib:</strong>
      (1) SK TPMPS Tahun ${escapeHtml(tahunAnggaran)},
      (2) Unduhan Rapor Pendidikan &amp; Rekomendasi Prioritas,
      (3) Daftar bukti fisik per SNP (KSP, supervisi, KIB sarpras, BKU/SPJ), dan
      (4) Berita acara, daftar hadir, serta foto rapat refleksi EDS.
    </p>

    <table class="page-foot">
      <tr>
        <td>${escapeHtml(schoolName)} (Dokumen SPMI Lengkap 8 SNP)</td>
        <td class="tr">Halaman ${pIrb} dari ${totalPages}</td>
      </tr>
    </table>
  </div>

  <!-- LAMPIRAN: FORMAT LAPORAN HASIL MONITORING DAN EVALUASI (MONEV) -->
  <div class="page page-break">
    <div class="running-hdr">EDS Lengkap (8 SNP &amp; Rapor Pendidikan) + Laporan Monev &mdash; Tahun ${escapeHtml(tahunAnggaran)}</div>
    <h2 class="bab-title">LAMPIRAN: FORMAT LAPORAN HASIL MONITORING DAN EVALUASI (MONEV)</h2>
    <p class="body-p">
      Format ini diisi oleh TPMPS pada tengah tahun (Semester 1) dan akhir tahun (Semester 2) untuk
      menilai keterlaksanaan program benahi dari EDS/RKT sekaligus menetapkan Rencana Tindak Lanjut
      (RTL) menuju siklus SPMI tahun berikutnya.
    </p>

    <table class="meta-tbl" style="font-size:8pt;margin-bottom:12px;">
      <tr>
        <td class="k" style="width:28%;padding:6.5px 10px;">Periode Monev</td>
        <td style="padding:6.5px 10px;">
          <span class="chk">${monevPeriode === 'tengah' ? '&#9745;' : '&#9744;'}</span> Tengah Tahun (Juli ${escapeHtml(tahunAnggaran)})
          &nbsp;&nbsp;&nbsp;&nbsp;
          <span class="chk">${monevPeriode === 'akhir' ? '&#9745;' : '&#9744;'}</span> Akhir Tahun (November ${escapeHtml(tahunAnggaran)})
          <span class="muted"> (Pilih salah satu)</span>
        </td>
      </tr>
      <tr>
        <td class="k" style="padding:6.5px 10px;">Dasar Pelaksanaan</td>
        <td style="padding:6.5px 10px;">Dokumen EDS 8 SNP, Lembar Kerja RKT, dan RKAS/ARKAS Tahun Anggaran ${escapeHtml(tahunAnggaran)}</td>
      </tr>
      <tr>
        <td class="k" style="padding:6.5px 10px;">Tanggal Pelaksanaan Monev</td>
        <td style="padding:6.5px 10px;">${escapeHtml(tglMonev)}</td>
      </tr>
      <tr>
        <td class="k" style="padding:6.5px 10px;">Tim Pemantau (TPMPS)</td>
        <td style="padding:6.5px 10px;">${escapeHtml(timPemantauRingkas)}</td>
      </tr>
    </table>

    <h3 class="sec-title">A. Evaluasi Keterlaksanaan Kegiatan Benahi &amp; Dampak Mutu</h3>
    <table class="eds-tbl">
      <thead>
        <tr>
          <th style="width:16%;">Prioritas &amp; SNP</th>
          <th style="width:21%;">Kegiatan Benahi (dari<br/>EDS / RKT)</th>
          <th style="width:15%;">Realisasi<br/>Fisik &amp; Dana</th>
          <th style="width:11%;">Status</th>
          <th style="width:19%;">Temuan Dampak &amp;<br/>Kendala Lapangan</th>
          <th style="width:18%;">Rencana Tindak<br/>Lanjut (RTL) Siklus<br/>Berikutnya</th>
        </tr>
      </thead>
      <tbody>
        ${monevReportHtml}
      </tbody>
    </table>

    <h3 class="sec-title" style="margin-top:14px;">B. Rekomendasi Keputusan Standar untuk Siklus SPMI Tahun Berikutnya</h3>
    <ul class="clean-list" style="font-size:8.2pt;">
      <li><strong>Standar/Program Dipertahankan:</strong> ${escapeHtml(rekDipertahankan)}</li>
      <li><strong>Standar/Program Diperbaiki:</strong> ${escapeHtml(rekDiperbaiki)}</li>
      <li><strong>Bahan Pembanding Rapor Pendidikan Baru:</strong> ${escapeHtml(rekPembanding)}</li>
    </ul>

    <table class="sig-tbl" style="margin-top:26px;">
      <tr>
        <td>
          Ketua TPMPS<br/>
          ${escapeHtml(schoolName)}
          <div style="height:56px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(ketuaTpmpsNama)}</strong><br/>
          NIP. ${escapeHtml(ketuaTpmpsNip)}
        </td>
        <td>
          ${escapeHtml(kotaClean)}, ${escapeHtml(tglMonev)}<br/>
          Kepala ${escapeHtml(schoolName)}
          <div style="height:56px;"></div>
          <strong style="text-decoration:underline;">${escapeHtml(kepala)}</strong><br/>
          NIP. ${escapeHtml(nipKepala)}
        </td>
      </tr>
    </table>

    <table class="page-foot" style="margin-top:28px;">
      <tr>
        <td>${escapeHtml(schoolName)} (Dokumen SPMI Lengkap 8 SNP)</td>
        <td class="tr">Halaman ${pLampiran} dari ${totalPages}</td>
      </tr>
    </table>
  </div>

</body>
</html>`;
}
