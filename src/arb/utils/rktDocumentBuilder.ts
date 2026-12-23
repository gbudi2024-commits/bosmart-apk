import {
  RktArkasAggItem,
  RktArkasBelanjaRow,
  RktArkasRevenueItem,
  RktCustomProfile,
  RktDocumentData,
  RktIrbItem,
  RktRaporSummaryItem,
  RktRkjpItem,
} from '../types';

const MONTHS_ORDER = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agt',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatTanggalIndoFromIso(isoDate?: string): string {
  const clean = String(isoDate || '').trim();
  if (!clean) {
    const now = new Date();
    return `${now.getDate()} ${MONTHS_ORDER[now.getMonth()]} ${now.getFullYear()}`;
  }
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  const tahun = parts[0];
  const bulanIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  const tanggal = parseInt(parts[2], 10);
  if (Number.isNaN(tanggal)) return clean;
  return `${tanggal} ${MONTHS_ORDER[bulanIdx]} ${tahun}`;
}

export function cleanKecamatanLabel(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/^(kecamatan|kec\.?)\s+/i, '').trim();
}

export function parseIndoAmount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const digits = String(raw || '').replace(/[^\d]/g, '');
  const n = Number(digits);
  return Number.isFinite(n) ? n : 0;
}

export function formatRupiahIndo(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp 0';
  const abs = Math.abs(Math.round(amount));
  const prefix = amount < 0 ? '-Rp ' : 'Rp ';
  return `${prefix}${abs.toLocaleString('id-ID')}`;
}

export function formatRupiahZero(amount: number): string {
  if (!Number.isFinite(amount) || Math.round(amount) === 0) return 'Rp 0';
  return formatRupiahIndo(amount);
}

export function parseRaporDeltaAndPrior(
  rawCapaian?: string,
  rawSkor?: string
): { delta: string; skorLalu: string } {
  const cap = String(rawCapaian || '').trim();
  const skorClean = String(rawSkor || '').trim();
  let delNum: number | null = null;
  let deltaStr = '';

  const wordMatch = cap.match(/\b(naik|meningkat|turun|menurun)\s+(\d+(?:[.,]\d+)?)/i);
  if (wordMatch) {
    const val = parseFloat(wordMatch[2].replace(',', '.'));
    if (Number.isFinite(val)) {
      const isUp = /naik|meningkat/i.test(wordMatch[1]);
      delNum = isUp ? val : -val;
      deltaStr = `${isUp ? '+' : '-'}${val.toFixed(1).replace('.', ',')}`;
    }
  } else {
    const signMatch = cap.match(/([+-]\s*\d+(?:[.,]\d+)?)(?!\s*%)/);
    if (signMatch) {
      const cleanedSign = signMatch[1].replace(/\s+/g, '').replace(',', '.');
      const val = parseFloat(cleanedSign);
      if (Number.isFinite(val)) {
        delNum = val;
        deltaStr = `${val > 0 ? '+' : val < 0 ? '-' : ''}${Math.abs(val).toFixed(1).replace('.', ',')}`;
      }
    } else if (/\b(tetap|sama|tidak berubah)\b/i.test(cap)) {
      delNum = 0;
      deltaStr = '0,0';
    }
  }

  let skorLalu = '-';
  const curNum = parseFloat(skorClean.replace(',', '.'));
  if (delNum !== null && Number.isFinite(curNum)) {
    skorLalu = (curNum - delNum).toFixed(2).replace('.', ',').replace(/0$/, '');
  }

  return {
    delta: deltaStr || '-',
    skorLalu,
  };
}

export function inferJenjangDanStatus(namaSekolah?: string): {
  jenjang: string;
  status: string;
} {
  const s = String(namaSekolah || '').trim();
  const upper = s.toUpperCase();

  let jenjang = 'SD';
  if (/\bSMK[NS]?\b|\bSMK\b/i.test(upper)) jenjang = 'SMK';
  else if (/\bSMA[NS]?\b|\bMA\b|\bSMA\b/i.test(upper)) jenjang = 'SMA';
  else if (/\bSMP[NS]?\b|\bMTS[N]?\b|\bSMP\b/i.test(upper)) jenjang = 'SMP';
  else if (/\bTK\b|\bPAUD\b|\bKB\b/i.test(upper)) jenjang = 'PAUD / TK';

  const isNegeri = /\b(NEGERI|SDN|SMPN|SMAN|SMKN|MIN|MTSN|MAN|TKN)\b/i.test(upper);
  const status = isNegeri ? 'Negeri' : s ? 'Swasta' : 'Negeri / Swasta';
  return { jenjang, status };
}

export function buildDefaultRktProfile(data: RktDocumentData | null): RktCustomProfile {
  const master = data?.master;
  const { jenjang, status } = inferJenjangDanStatus(master?.sekolah);
  const schoolName = String(master?.sekolah || '').trim() || '[Nama Sekolah]';
  const gtkTotal = Math.max(0, Number(data?.gtkTotal || 0));
  const siswaEst = data?.siswaEstimate && data.siswaEstimate > 0 ? String(data.siswaEstimate) : '';
  const estimatedGuru = gtkTotal > 1 ? String(Math.max(1, gtkTotal - 2)) : gtkTotal === 1 ? '1' : '';
  const estimatedTendik = gtkTotal > 2 ? '1' : '';

  const sarpras = data?.sarprasItems || [];
  const countSarpras = (keywords: RegExp) => {
    const matched = sarpras.filter((it) => keywords.test(it.jenisAlat.toLowerCase()));
    if (matched.length === 0) return '';
    const sum = matched.reduce((acc, it) => acc + (Number(it.jumlahBaik) || 0), 0);
    return sum > 0 ? String(sum) : '';
  };

  return {
    tahunPelajaran: '2026/2027',
    periodeRkjm: '2026-2029',
    tahunBerdiri: '',
    desaKelurahan: '',
    jenjang,
    statusSekolah: status,
    akreditasi: 'B',
    alamatJalan: '',
    kodePos: '',
    provinsi: 'Jawa Barat',
    email: '',
    website: '',
    kurikulum: 'Kurikulum Merdeka / Kurikulum Nasional',
    visi: `Terwujudnya peserta didik ${schoolName} yang berakhlak mulia, bernalar kritis, cakap literasi dan numerasi, serta berbudaya lingkungan aman dan inklusif.`,
    misi1: 'Menghasilkan peserta didik yang beriman dan bertakwa kepada Tuhan Yang Maha Esa serta berakhlak mulia;',
    misi2: 'Mempersiapkan peserta didik yang memiliki komitmen menjaga kesehatan, kebersihan, ketertiban, dan keindahan;',
    misi3: 'Meningkatkan sikap jujur, disiplin, bertanggung jawab, giat belajar, berprestasi, dan bernalar kritis;',
    misi4: 'Menumbuhkan kemampuan berinovasi, berkomunikasi santun dan efektif, sadar aturan, dan berkompetisi sehat.',
    misiList: [
      'Menghasilkan peserta didik yang beriman dan bertakwa kepada Tuhan Yang Maha Esa serta berakhlak mulia;',
      'Mempersiapkan peserta didik yang memiliki komitmen menjaga kesehatan, kebersihan, ketertiban, dan keindahan;',
      'Meningkatkan sikap jujur, disiplin, bertanggung jawab, giat belajar, berprestasi, dan bernalar kritis;',
      'Menumbuhkan kemampuan berinovasi, berkomunikasi santun dan efektif, sadar aturan, dan berkompetisi sehat.',
    ],
    jumlahSiswa: siswaEst,
    siswaLaki: '',
    siswaPerempuan: '',
    jumlahRombel: jenjang === 'SD' ? '6' : jenjang === 'SMP' || jenjang === 'SMA' || jenjang === 'SMK' ? '3' : '',
    jumlahKepala: '1',
    jumlahGuru: estimatedGuru,
    jumlahTendik: estimatedTendik,
    ruangKelas: countSarpras(/ruang\s*kelas|\brkb\b|\bkelas\b/),
    ruangPerpus: countSarpras(/perpustakaan|\bperpus\b/),
    ruangUks: countSarpras(/\buks\b|ruang\s*kesehatan/),
    toiletUnit: countSarpras(/toilet|\bwc\b|jamban|kamar\s*mandi|sanitasi/),
    perangkatTik: countSarpras(/laptop|chromebook|komputer|\btik\b|\bpc\b|proyektor|lcd|infocus|printer|scanner/),
    pejabatMengetahuiLabel: 'Pengawas Pembina SD',
    logoDataUrl: '',
  };
}

export function getMisiListFromProfile(profile: RktCustomProfile): string[] {
  if (Array.isArray(profile.misiList) && profile.misiList.length > 0) {
    return profile.misiList.map((m) => String(m ?? ''));
  }
  return [
    String(profile.misi1 || ''),
    String(profile.misi2 || ''),
    String(profile.misi3 || ''),
    String(profile.misi4 || ''),
  ];
}

export function getProfileGtkTotal(
  profile: RktCustomProfile,
  fallbackGtkTotal = 0
): number {
  const kepala = parseInt(String(profile.jumlahKepala || '').replace(/\D/g, ''), 10) || 0;
  const guru = parseInt(String(profile.jumlahGuru || '').replace(/\D/g, ''), 10) || 0;
  const tendik = parseInt(String(profile.jumlahTendik || '').replace(/\D/g, ''), 10) || 0;
  const sum = kepala + guru + tendik;
  return sum > 0 ? sum : Math.max(0, Number(fallbackGtkTotal || 0));
}

function normText(s?: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNumScore(raw?: string): number | null {
  const s = String(raw || '').replace(/,/g, '.').match(/-?\d+(?:\.\d+)?/);
  if (!s) return null;
  const n = Number(s[0]);
  return Number.isFinite(n) ? n : null;
}

function formatScoreId(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s || s === '-') return '-';
  const num = parseNumScore(s);
  if (num === null) return s;
  return num.toFixed(2).replace('.', ',').replace(/,(\d)0$/, ',$1').replace(/,00$/, ',0');
}

function extractIndCode(raw?: string): string {
  const m = String(raw || '').trim().match(/^([A-Z]\.\d+(?:\.\d+)?)\b/i);
  return m ? m[1].toUpperCase() : '';
}

function inferPicFromEntry(text: string): string {
  const t = text.toLowerCase();
  if (/kombel|refleksi|kompetensi guru|pendidik|d\.2|c\.3|c\.4/.test(t)) return 'KS & Ketua Kombel';
  if (/tppk|kekerasan|kebinekaan|toleransi|d\.8|d\.4|iklim/.test(t)) return 'Tim TPPK & KS';
  if (/bencana|spab|uks|sanitasi|d\.18/.test(t)) return 'Tim UKS / SPAB';
  if (/literasi|bahasa|a\.1|d\.1/.test(t)) return 'TPK & Guru Kelas';
  if (/numerasi|bilangan|a\.2/.test(t)) return 'TPK & Guru Kelas';
  if (/karakter|pjok|a\.3|d\.19/.test(t)) return 'Guru PJOK & Ortu';
  if (/buku|perpustakaan|sarpras|e\.6|e\.7/.test(t)) return 'PJ Sarpras & Perpus';
  if (/bosp|arkas|rkas|e\.2|e\.3/.test(t)) return 'Bendahara BOS & KS';
  return 'Tim Pengembang Sekolah';
}

function computeTargetLabel(kode: string, skor: string, label: string): string {
  const kat = String(label || '').trim().toLowerCase();
  if (kat.includes('tidak tersedia') || kat === '-' || skor === '-') {
    return 'Terdata 100%';
  }
  const num = parseNumScore(skor);
  if (kode === 'D.19') {
    const targetVal = num !== null && num >= 6.6 ? Math.min(10, num + 0.5) : 6.6;
    return `≥ ${targetVal.toFixed(1).replace('.', ',')}`;
  }
  if (kode === 'E.8') {
    return '≥ 98,0 (Baik)';
  }
  if (num !== null) {
    if (num >= 75) return '≥ 80,0 (Baik)';
    if (num >= 70) return '≥ 76,0 (Baik)';
    if (num >= 62) return '≥ 75,0 (Baik)';
    return '≥ 70,0 (Baik)';
  }
  return 'Baik';
}

function formatMonthCheck(months: string[], monthIndex: number): boolean {
  const target = MONTHS_ORDER[monthIndex].toLowerCase();
  const short = MONTHS_SHORT[monthIndex].toLowerCase();
  const altShort = monthIndex === 7 ? 'agu' : short;
  return months.some((raw) => {
    const n = normText(raw);
    return n === target || n === short || n === altShort || n.startsWith(target.slice(0, 3));
  });
}

function formatPercentId(part: number, total: number, existing?: string): string {
  const clean = String(existing || '').trim();
  if (clean && /\d/.test(clean)) return clean.includes('%') ? clean : `${clean}%`;
  if (!total || total <= 0) return '0,0%';
  return `${((part / total) * 100).toFixed(1).replace('.', ',')}%`;
}

export interface BuildRktHtmlOptions {
  kotaAnalisis?: string;
  tglAnalisis?: string;
  forWord?: boolean;
  forPdf?: boolean;
}

export function buildRktHtmlDocument(
  data: RktDocumentData,
  profile: RktCustomProfile,
  options: BuildRktHtmlOptions = {}
): string {
  const master = data.master;
  const arkasSheet = data.arkasSheetData;
  const arkasSummary = arkasSheet?.summary || null;

  const schoolName = String(master?.sekolah || '').trim() || '[NAMA SEKOLAH / SATUAN PENDIDIKAN]';
  const schoolUpper = schoolName.toUpperCase();
  const npsn = String(master?.npsn || '').trim() || '[....................]';
  const tahunPelajaran = String(profile.tahunPelajaran || '2026/2027').trim();
  const tahunParts = tahunPelajaran.split('/');
  const tahunRapor = tahunParts[0] || '2026';
  const tahunAnggaran =
    String(arkasSummary?.tahunAnggaran || '').trim() ||
    tahunParts[1] ||
    '2027';
  const periodeRkjm = String(profile.periodeRkjm || `${tahunRapor}-${Number(tahunRapor) + 3 || 2029}`).trim();

  const kabupatenRaw = String(master?.kabupaten || arkasSummary?.kabupaten || options.kotaAnalisis || '').trim();
  const kabupatenClean = kabupatenRaw.replace(/^(kabupaten|kab\.?|kota)\s+/i, '').trim() || '[....................]';
  const kabShortUpper = kabupatenRaw
    ? kabupatenRaw.replace(/^kabupaten\s+/i, 'KAB. ').toUpperCase()
    : `KAB. ${kabupatenClean.toUpperCase()}`;
  const kotaTitimangsa =
    String(options.kotaAnalisis || '').trim() ||
    String(data.kotaTitimangsa || '').trim() ||
    cleanKecamatanLabel(master?.kecamatan) ||
    kabupatenClean;
  const tanggalIndo = formatTanggalIndoFromIso(options.tglAnalisis);

  const kepala = String(master?.kepala || '').trim() || '[Nama Kepala Sekolah, Gelar]';
  const nipKepala = String(master?.nipKepala || '').trim() || '[..............................]';
  const komite = String(master?.komite || '').trim() || '[Nama Ketua Komite]';
  const pengawas = String(master?.pengawas || '').trim() || '[Nama Pengawas Pembina, Gelar]';
  const nipPengawas = String(master?.nipPengawas || '').trim() || '[..............................]';

  const kecamatanClean = cleanKecamatanLabel(master?.kecamatan);
  const rawJalan = profile.alamatJalan.trim() || String(arkasSummary?.alamat || '').trim();
  const isRedundantKecJalan =
    Boolean(rawJalan) &&
    /^(kecamatan|kec\.?)\s+/i.test(rawJalan) &&
    Boolean(kecamatanClean) &&
    normText(rawJalan).includes(normText(kecamatanClean));
  const alamatJalanClean = isRedundantKecJalan ? '' : rawJalan;

  const desaClean = String(profile.desaKelurahan || '').trim();
  const alamatParts = [
    alamatJalanClean,
    desaClean ? `Desa ${desaClean}` : '',
    kecamatanClean && !normText(alamatJalanClean).includes(normText(kecamatanClean))
      ? `Kec. ${kecamatanClean}`
      : '',
    kabupatenClean && !kabupatenClean.startsWith('[') && !normText(alamatJalanClean).includes(normText(kabupatenClean))
      ? `Kab. ${kabupatenClean}`
      : '',
  ].filter(Boolean);
  const alamatLengkap = alamatParts.join(', ') || '[Alamat Sekolah belum dilengkapi]';

  const pengawasLabelFull =
    String(profile.pejabatMengetahuiLabel || '').trim() ||
    `Pengawas Pembina ${profile.jenjang || 'SD'}${kecamatanClean ? ` Kecamatan ${kecamatanClean}` : ''}`;
  const pengawasLabelDisplay =
    kecamatanClean && !normText(pengawasLabelFull).includes(normText(kecamatanClean))
      ? `${pengawasLabelFull} Kecamatan ${kecamatanClean}`
      : pengawasLabelFull;

  // ====== 1. RINGKASAN RAPOR PENDIDIKAN (BAB II.B & KATA PENGANTAR) ======
  const rawRapor: RktRaporSummaryItem[] = data.raporSummary || [];
  const irbItems: RktIrbItem[] = data.irbItems || [];
  const rkjpItems: RktRkjpItem[] = data.rkjpItems || [];
  const arkasAgg: RktArkasAggItem[] = data.arkasAgg || [];

  const raporRows =
    rawRapor.length > 0
      ? rawRapor.map((r) => {
          const parsedDelta =
            r.skorLalu && r.skorLalu !== '-'
              ? { skorLalu: r.skorLalu, delta: r.delta || '-' }
              : parseRaporDeltaAndPrior(r.capaian, r.skor);
          const kode = String(r.kode || extractIndCode(r.identifikasi) || '').trim();
          const labelClean = String(r.label || '-').trim();
          return {
            kode: kode || '-',
            nama: String(r.identifikasi || '-').replace(/^[A-Z]\.\d+(?:\.\d+)?\s*/i, '').trim() || String(r.identifikasi || '-'),
            skorKini: formatScoreId(r.skor),
            skorLalu: parsedDelta.skorLalu && parsedDelta.skorLalu !== '-' ? formatScoreId(parsedDelta.skorLalu) : '-',
            label: labelClean,
            target: computeTargetLabel(kode, r.skor, labelClean),
            akarMasalah: String(r.akarMasalah || '').trim(),
          };
        })
      : irbItems.map((it, idx) => {
          const kode = extractIndCode(it.identifikasi) || String(idx + 1);
          return {
            kode,
            nama: String(it.identifikasi || '-').replace(/^[A-Z]\.\d+(?:\.\d+)?\s*/i, '').trim() || '-',
            skorKini: formatScoreId(it.skor),
            skorLalu: '-',
            label: String(it.kategori || '-').trim(),
            target: computeTargetLabel(kode, it.skor, it.kategori),
            akarMasalah: String(it.akarMasalah || '').trim(),
          };
        });

  const countByLabel = (kw: string) =>
    raporRows.filter((r) => r.label.toLowerCase().includes(kw));
  const listBaik = countByLabel('baik');
  const listSedang = countByLabel('sedang');
  const listKurang = countByLabel('kurang');
  const listTidakTersedia = countByLabel('tidak tersedia');

  const strengthsText =
    listBaik.length > 0
      ? listBaik
          .slice(0, 5)
          .map((x) => `${x.nama} (${x.kode}: ${x.skorKini} — ${x.label})`)
          .join(', ')
      : 'Komitmen satuan pendidikan dalam pelaksanaan Perencanaan Berbasis Data (PBD)';

  const litRow = raporRows.find((r) => r.kode === 'A.1');
  const numRow = raporRows.find((r) => r.kode === 'A.2');

  // ====== 2. PETA BENAHI RKT PBD (BAB III.A) ======
  const budgetedIrbItems = irbItems.filter((it) => {
    const tl = String(it.tindakLanjut || '').toLowerCase();
    return tl === '' || tl === '-' || tl.includes('ya');
  });
  const nonCostIrbItems = irbItems.filter((it) => {
    const tl = String(it.tindakLanjut || '').toLowerCase();
    return tl.startsWith('tidak') && !tl.includes('ya');
  });
  const nonCostRkjpItems = rkjpItems.filter(
    (rk) => String(rk.membutuhkanBiaya || '').trim().toLowerCase() === 'tidak'
  );

  const petaSource = budgetedIrbItems.length > 0 ? budgetedIrbItems : irbItems;
  const findMatchingCodesForIrb = (irb: RktIrbItem): string => {
    const benNorm = normText(irb.kegiatanBenahi);
    const idCode = extractIndCode(irb.identifikasi);
    const matchedCodes = Array.from(
      new Set(
        rkjpItems
          .filter((rk) => {
            const sameBen = benNorm && normText(rk.kegiatanBenahi) === benNorm;
            const sameInd = idCode && extractIndCode(rk.identifikasi) === idCode;
            return sameBen || sameInd;
          })
          .map((rk) => String(rk.kodeKegiatan || '').trim())
          .filter((c) => c && c !== '-' && !c.startsWith('#'))
      )
    );
    if (matchedCodes.length > 0) return matchedCodes.slice(0, 2).join(' / ');
    const aggCodes = Array.from(
      new Set(
        arkasAgg
          .filter((a) => benNorm && normText(a.kegiatanBenahi) === benNorm)
          .map((a) => String(a.kodeKegiatan || '').trim())
          .filter(Boolean)
      )
    );
    return aggCodes.length > 0 ? aggCodes.slice(0, 2).join(' / ') : '03.03.06 / 04.06.01';
  };

  const petaBenahiRowsHtml =
    petaSource.length > 0
      ? petaSource
          .map((item, idx) => {
            const kodeInd = extractIndCode(item.identifikasi) || `P${idx + 1}`;
            const isMendesak =
              String(item.kategori || '').toLowerCase().includes('kurang') ||
              String(item.kategori || '').toLowerCase().includes('darurat');
            const badgeText = isMendesak ? `MENDESAK ${kodeInd}` : `PRIORITAS ${kodeInd}`;
            const badgeCls = isMendesak ? 'badge-mendesak' : 'badge-prioritas';
            const katInfo =
              item.kategori && item.kategori !== '-'
                ? ` (${item.skor && item.skor !== '-' ? `${escapeHtml(formatScoreId(item.skor))} - ` : ''}${escapeHtml(item.kategori)})`
                : '';
            const benahiTitle = escapeHtml(item.kegiatanBenahi || '-');
            const inspirasiHtml =
              item.benahiList && item.benahiList.length > 0
                ? `<div style="margin-top:4px; font-weight:normal; text-align:justify;">${item.benahiList
                    .map((line, i) => `${i + 1}. ${escapeHtml(line)}`)
                    .join(' ')}</div>`
                : '';
            const kodeArkasStr = findMatchingCodesForIrb(item);
            const pic = inferPicFromEntry(`${kodeInd} ${item.identifikasi} ${item.kegiatanBenahi}`);
            return `
              <tr class="peta-row">
                <td class="tc vm" style="width:5%;">${idx + 1}</td>
                <td style="width:21%;">
                  <span class="${badgeCls}">${escapeHtml(badgeText)}</span>
                  <div style="font-weight:bold; margin-top:4px;">${escapeHtml(item.identifikasi)}${katInfo}</div>
                  <div style="margin-top:3px; font-size:8.4pt;"><em>Akar:</em> ${escapeHtml(item.akarMasalah || '-')}</div>
                </td>
                <td style="width:43%;">
                  <div style="font-weight:bold;">${benahiTitle}</div>
                  ${inspirasiHtml}
                </td>
                <td class="tc vm" style="width:15%; font-weight:bold; font-size:8.4pt;">
                  ${escapeHtml(kodeArkasStr)}<br/>
                  <span style="font-weight:normal; font-size:8pt;">BOSP/ARKAS</span>
                </td>
                <td style="width:16%; font-size:8.4pt;">
                  <strong>${escapeHtml(pic)}</strong><br/>
                  Target: Skor ${escapeHtml(kodeInd)} naik menuju Baik
                </td>
              </tr>`;
          })
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td colspan="4" class="tc muted">Belum ada data kegiatan benahi pada sheet Identifikasi Rapor Pendidikan (IRB).</td>
        </tr>`;

  // ====== 3. BAB IV KEUANGAN & PENDANAAN (SINKRONISASI SHEET ARKAS) ======
  const paguMasterFallback = parseIndoAmount(master?.penerimaanBosp);
  const effPendapatanTahap1 =
    arkasSummary && arkasSummary.pendapatanTahap1 > 0
      ? arkasSummary.pendapatanTahap1
      : arkasSummary && arkasSummary.pendapatanTotal > 0
      ? Math.round(arkasSummary.pendapatanTotal / 2)
      : Math.round(paguMasterFallback / 2);
  const effPendapatanTahap2 =
    arkasSummary && arkasSummary.pendapatanTahap2 > 0
      ? arkasSummary.pendapatanTahap2
      : arkasSummary && arkasSummary.pendapatanTotal > 0
      ? arkasSummary.pendapatanTotal - effPendapatanTahap1
      : paguMasterFallback - effPendapatanTahap1;
  const effPendapatanTotal =
    arkasSummary && arkasSummary.pendapatanTotal > 0
      ? arkasSummary.pendapatanTotal
      : effPendapatanTahap1 + effPendapatanTahap2;

  const BOSP_PER_SISWA_RATE = 960000;
  const siswaNum = parseInt(String(profile.jumlahSiswa || '').replace(/\D/g, ''), 10) || 0;
  const perSiswaNote =
    siswaNum > 0 && effPendapatanTotal > 0
      ? ` (${siswaNum} siswa × ${formatRupiahIndo(BOSP_PER_SISWA_RATE)}/tahun; Tahap I: ${formatRupiahZero(effPendapatanTahap1)}, Tahap II: ${formatRupiahZero(effPendapatanTahap2)})`
      : '';

  const sheetRevenues: RktArkasRevenueItem[] = arkasSheet?.revenues || [];
  const revenueRows: RktArkasRevenueItem[] =
    sheetRevenues.length > 0
      ? sheetRevenues
      : [
          {
            kode: '4.3.1.01',
            sumberDana: 'Dana BOSP Reguler',
            uraian: `Penyaluran Dana BOSP Reguler sesuai pagu ARKAS TA ${tahunAnggaran}${perSiswaNote}`,
            tahap1: effPendapatanTahap1,
            tahap2: effPendapatanTahap2,
            jumlah: effPendapatanTotal,
          },
          {
            kode: '4.3.1.00',
            sumberDana: 'SiLPA Tahun Sebelumnya',
            uraian: 'Sisa Lebih Pembiayaan Anggaran BOSP tahun sebelumnya (sesuai BKU tutup buku)',
            tahap1: 0,
            tahap2: 0,
            jumlah: 0,
          },
          {
            kode: '4.3.1.12',
            sumberDana: 'Dana BOSP Kinerja / Afirmasi',
            uraian: 'Alokasi BOSP Kinerja / Afirmasi (apabila ditetapkan)',
            tahap1: 0,
            tahap2: 0,
            jumlah: 0,
          },
          {
            kode: '4.3.1.99',
            sumberDana: 'Sumber Dana Lain yang Sah',
            uraian: 'Bantuan APBD / DAK Fisik / CSR / dukungan masyarakat yang tidak mengikat',
            tahap1: 0,
            tahap2: 0,
            jumlah: 0,
          },
        ];

  const revenueRowsHtml = revenueRows
    .map(
      (rev, idx) => `
      <tr>
        <td class="tc vm">${idx + 1}</td>
        <td style="font-weight:bold;">${escapeHtml(rev.sumberDana)}</td>
        <td>${escapeHtml(rev.uraian || `Sumber penerimaan kode ${rev.kode}`)}</td>
        <td class="tr vm">${escapeHtml(formatRupiahZero(rev.tahap1))}</td>
        <td class="tr vm">${escapeHtml(formatRupiahZero(rev.tahap2))}</td>
        <td class="tr vm" style="font-weight:bold;">${escapeHtml(formatRupiahZero(rev.jumlah))}</td>
      </tr>`
    )
    .join('');

  const sheetBelanjaRows: RktArkasBelanjaRow[] = arkasSheet?.belanjaRows || [];
  const hasBelanjaFromArkasSheet = sheetBelanjaRows.length > 0;

  const fallbackBelanjaRows: RktArkasBelanjaRow[] =
    !hasBelanjaFromArkasSheet && arkasAgg.length > 0
      ? arkasAgg.map((agg) => {
          const t1Count = agg.months.filter((m) =>
            MONTHS_ORDER.slice(0, 6).some((x) => normText(x) === normText(m))
          ).length;
          const totalM = Math.max(1, agg.months.length);
          const estT1 = Math.round((agg.totalBudget * t1Count) / totalM);
          return {
            kodeKegiatan: agg.kodeKegiatan || '-',
            kodeRekening: '-',
            jenisBelanja: 'Belanja Operasi',
            komponen: 'Program PBD / RKAS',
            programKegiatan: agg.kegiatanBenahi || '-',
            uraianItems: [],
            itemCount: 1,
            tahap1: estT1,
            tahap2: agg.totalBudget - estT1,
            jumlah: agg.totalBudget,
            sumberDana: 'BOSP Reguler',
          };
        })
      : [];

  const activeBelanjaRows = hasBelanjaFromArkasSheet ? sheetBelanjaRows : fallbackBelanjaRows;

  const calcOp1 = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Operasi')
    .reduce((s, r) => s + r.tahap1, 0);
  const calcOp2 = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Operasi')
    .reduce((s, r) => s + r.tahap2, 0);
  const calcOpTot = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Operasi')
    .reduce((s, r) => s + r.jumlah, 0);
  const calcMd1 = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Modal')
    .reduce((s, r) => s + r.tahap1, 0);
  const calcMd2 = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Modal')
    .reduce((s, r) => s + r.tahap2, 0);
  const calcMdTot = activeBelanjaRows
    .filter((r) => r.jenisBelanja === 'Belanja Modal')
    .reduce((s, r) => s + r.jumlah, 0);

  const effOp1 = arkasSummary && arkasSummary.operasiTotal > 0 ? arkasSummary.operasiTahap1 : calcOp1;
  const effOp2 = arkasSummary && arkasSummary.operasiTotal > 0 ? arkasSummary.operasiTahap2 : calcOp2;
  const effOpTot = arkasSummary && arkasSummary.operasiTotal > 0 ? arkasSummary.operasiTotal : calcOpTot;
  const effMd1 = arkasSummary && arkasSummary.modalTotal > 0 ? arkasSummary.modalTahap1 : calcMd1;
  const effMd2 = arkasSummary && arkasSummary.modalTotal > 0 ? arkasSummary.modalTahap2 : calcMd2;
  const effMdTot = arkasSummary && arkasSummary.modalTotal > 0 ? arkasSummary.modalTotal : calcMdTot;

  const effBelanja1 =
    arkasSummary && arkasSummary.belanjaTotal > 0 ? arkasSummary.belanjaTahap1 : effOp1 + effMd1;
  const effBelanja2 =
    arkasSummary && arkasSummary.belanjaTotal > 0 ? arkasSummary.belanjaTahap2 : effOp2 + effMd2;
  const effBelanjaTot =
    arkasSummary && arkasSummary.belanjaTotal > 0 ? arkasSummary.belanjaTotal : effOpTot + effMdTot;

  const opPctStr = formatPercentId(effOpTot, effBelanjaTot, arkasSummary?.operasiPersen);
  const mdPctStr = formatPercentId(effMdTot, effBelanjaTot, arkasSummary?.modalPersen);

  const effSelisih1 = effPendapatanTahap1 - effBelanja1;
  const effSelisih2 = effPendapatanTahap2 - effBelanja2;
  const effSelisihTot = effPendapatanTotal - effBelanjaTot;
  const statusKeseimbangan =
    arkasSummary?.statusKeseimbangan ||
    (effSelisihTot === 0
      ? 'SEIMBANG'
      : effSelisihTot > 0
      ? 'SURPLUS (SISA PAGU)'
      : 'BELUM SEIMBANG (DEFISIT)');

  const belanjaRowsHtml =
    activeBelanjaRows.length > 0
      ? activeBelanjaRows
          .map((row, idx) => {
            const visibleItems = row.uraianItems.slice(0, 4);
            const extraCount = Math.max(0, row.itemCount - visibleItems.length);
            const detailStr = visibleItems.join(', ');
            const descLine = [
              row.programKegiatan ? `${escapeHtml(row.programKegiatan)}:` : '',
              detailStr ? escapeHtml(detailStr) : '',
              extraCount > 0 ? `(+${extraCount} item ARKAS)` : '',
            ]
              .filter(Boolean)
              .join(' ');
            return `
              <tr>
                <td class="tc vm">${idx + 1}</td>
                <td class="tc vm" style="font-size:8pt; font-weight:bold;">
                  ${escapeHtml(row.kodeKegiatan)}<br/>
                  <span style="font-weight:bold;">${escapeHtml(row.kodeRekening)}</span>
                </td>
                <td class="tc vm" style="font-weight:bold; font-size:8.2pt;">${escapeHtml(row.jenisBelanja)}</td>
                <td style="font-size:8.2pt; line-height:1.3;">
                  <strong>${escapeHtml(row.komponen)}</strong>
                  ${descLine ? `<br/>${descLine}` : ''}
                  <br/><em>Sumber: ${escapeHtml(row.sumberDana || 'BOSP Reguler')}</em>
                </td>
                <td class="tr vm" style="font-size:8.2pt;">${escapeHtml(formatRupiahZero(row.tahap1))}</td>
                <td class="tr vm" style="font-size:8.2pt;">${escapeHtml(formatRupiahZero(row.tahap2))}</td>
                <td class="tr vm" style="font-weight:bold; font-size:8.2pt;">${escapeHtml(formatRupiahZero(row.jumlah))}</td>
              </tr>`;
          })
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td colspan="6" class="tc muted">Data rincian belanja belum tersedia pada sheet ARKAS maupun Lembar Kerja ARKAS.</td>
        </tr>`;

  // ====== 4. BAB IV.D KEGIATAN TANPA BIAYA ======
  const nonCostBullets: string[] = [
    'Pencatatan jurnal refleksi singkat pascamengajar oleh setiap guru (D.2.2).',
    'Pembiasaan membaca senyap 15 menit harian sebelum pembelajaran dimulai.',
    'Pembudayaan etika 5S dan pembiasaan muatan lokal bahasa daerah.',
    'Gerakan pembiasaan Tujuh Kebiasaan Anak Indonesia Hebat (7 KAIH) & senam rutin.',
    'Kepatuhan pengisian Survei Lingkungan Belajar (Sulingjar) 100% oleh KS & PTK.',
    'Supervisi klinis Kepala Sekolah dan pengawasan harian ramah anak oleh Tim TPPK.',
  ];
  nonCostIrbItems.forEach((it) => {
    const k = extractIndCode(it.identifikasi) || 'PBD';
    nonCostBullets.push(`[Peta Benahi ${k}] ${it.kegiatanBenahi}`);
  });
  nonCostRkjpItems.forEach((rk) => {
    const k = extractIndCode(rk.identifikasi) || 'PBD';
    const label = `[Peta Benahi ${k}] ${rk.kegiatanBenahi}`;
    if (!nonCostBullets.some((b) => normText(b) === normText(label))) {
      nonCostBullets.push(label);
    }
  });

  // ====== 5. BAB V JADWAL PELAKSANAAN 12 BULAN ======
  const jadwalSourceMap = new Map<string, { label: string; months: string[] }>();
  arkasAgg.forEach((a) => {
    const code = String(a.kodeKegiatan || '').trim();
    const title = String(a.kegiatanBenahi || '').trim();
    if (!code && !title) return;
    const key = normText(`${code}||${title}`);
    if (!jadwalSourceMap.has(key)) {
      jadwalSourceMap.set(key, {
        label: `${code ? `[${code}] ` : ''}${title || 'Kegiatan Sekolah'}`,
        months: [...(a.months || [])],
      });
    } else {
      const existing = jadwalSourceMap.get(key)!;
      (a.months || []).forEach((m) => {
        if (!existing.months.includes(m)) existing.months.push(m);
      });
    }
  });
  const jadwalRows = Array.from(jadwalSourceMap.values());
  const jadwalRowsHtml =
    jadwalRows.length > 0
      ? jadwalRows
          .map((item, idx) => {
            const cells = MONTHS_SHORT.map((_, mIdx) => {
              const checked = formatMonthCheck(item.months, mIdx);
              return `<td class="tc vm" style="padding:3px 1px; font-size:8pt; font-weight:bold;">${checked ? '&#10003;' : ''}</td>`;
            }).join('');
            return `
              <tr>
                <td class="tc vm" style="font-size:8pt;">${idx + 1}</td>
                <td style="font-size:8pt; line-height:1.25;">${escapeHtml(item.label)}</td>
                ${cells}
              </tr>`;
          })
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td colspan="13" class="tc muted">Belum ada data jadwal bulanan pada sheet Lembar Kerja ARKAS.</td>
        </tr>`;

  // ====== 6. PROFIL PTK & TIK RINGKAS (BAB II.A) ======
  const totalGtkDisplay = getProfileGtkTotal(profile, data.gtkTotal);
  const profilPtkParts = [
    totalGtkDisplay > 0 ? `${totalGtkDisplay} GTK` : '',
    profile.perangkatTik.trim() ? `${profile.perangkatTik.trim()} Perangkat TIK` : '',
    profile.jumlahRombel.trim() ? `${profile.jumlahRombel.trim()} Rombel` : '',
    profile.jumlahSiswa.trim() ? `${profile.jumlahSiswa.trim()} Siswa` : '',
  ].filter(Boolean);
  const profilPtkTikText = profilPtkParts.join('; ') || 'Data GTK & sarana sesuai Dapodik dan Analisis Sarpras';
  const berdiriAkreditasi = [
    profile.tahunBerdiri?.trim() ? `Berdiri ${profile.tahunBerdiri.trim()}` : '',
    profile.akreditasi.trim() ? `Akreditasi ${profile.akreditasi.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' / ') || '-';

  const misiItems = getMisiListFromProfile(profile)
    .map((m) => m.trim())
    .filter(Boolean);

  // ====== 7. BAB III.B MATRIKS 9 KOMPONEN / 8 SNP ======
  const nineComponents = [
    {
      komp: '1. Kurikulum & Pembelajaran (SKL, Isi, Proses, Penilaian)',
      prog: `KSP Tahun Anggaran ${tahunAnggaran} (BSKAP 046/2025) berpendekatan Deep Learning; buku 1:1 & nonteks; literasi 15 menit & muatan lokal bahasa daerah; 2 tema kokurikuler 8 Dimensi Profil Lulusan; ANBK/TKA.`,
      ind: `KSP disahkan Dinas; ≥ 85% guru terapkan Deep Learning; ${litRow ? `A.1 ${litRow.target}` : 'A.1 Baik'}; ${numRow ? `A.2 ${numRow.target}` : 'A.2 Baik'}. (PIC: TPK)`,
    },
    {
      komp: '2. Administrasi & Manajemen (Standar Pengelolaan)',
      prog: `Penyusunan RKT & RKAS PBD Tahun Anggaran ${tahunAnggaran}; pemutakhiran Dapodik, e-Rapor, Info GTK & Sulingjar 100%; digitalisasi arsip & rapat dinas bulanan.`,
      ind: 'Dapodik & Sulingjar 100% valid tepat waktu; arsip lengkap. (PIC: KS & Operator)',
    },
    {
      komp: '3. Organisasi & Kelembagaan (Standar Pengelolaan)',
      prog: 'Sosialisasi Peraturan Akademik & disiplin PTK; kemitraan aktif (MoU) dengan Puskesmas, Polsek/Babinsa, BPBD, dan Perpusda.',
      ind: 'Kehadiran PTK ≥ 95%; minimal 3 kemitraan berjalan aktif. (PIC: KS & Humas)',
    },
    {
      komp: '4. Sarana & Prasarana (Standar Sarpras)',
      prog: `Perbaikan ringan kelas, perabot, pojok baca & toilet higienis via BOSP; usulan DAK Fisik/APBD/CSR; perawatan ${profile.perangkatTik.trim() ? `${profile.perangkatTik.trim()} perangkat TIK` : 'perangkat TIK'}, listrik & Wi-Fi.`,
      ind: 'E.7 naik menuju Baik; toilet higienis 100% layak; internet stabil. (PIC: Sarpras)',
    },
    {
      komp: '5. Ketenagaan (Standar PTK)',
      prog: 'Kombel internal 2x/bln (refleksi & Lesson Study Deep Learning); KKG Gugus; Ruang GTK & PMKKA; penataan beban kerja 37,5 jam/mgg (Permendikdasmen 11/2025).',
      ind: 'Kombel ≥ 20x/thn; 100% guru penuhi 37,5 jam/mgg; peningkatan kompetensi PTK. (PIC: KS & Kombel)',
    },
    {
      komp: '6. Pembiayaan & Pendanaan (Standar Pembiayaan)',
      prog: `Penyusunan RKAS Tahun Anggaran ${tahunAnggaran} di ARKAS Tahap I & II; belanja operasi & modal berbasis PBD; transaksi SIPLah; LPJ/BKU tepat waktu; papan transparansi.`,
      ind: 'LPJ/BKU Tahap I & II 100% tepat waktu & bebas temuan; keseimbangan RKAS terjaga. (PIC: Bendahara BOS)',
    },
    {
      komp: '7. Peserta Didik (SKL, Proses, Penilaian)',
      prog: 'SPMB tanpa tes calistung (Permendikdasmen 3/2025) & MPLS Ramah Anak; simulasi TKA/ANBK; ekskul Pramuka/olahraga/seni; 7 KAIH & layanan inklusif.',
      ind: 'SPMB 100% sesuai juknis; DO 0%; lulus 100%; D.19 meningkat. (PIC: Kesiswaan & PJOK)',
    },
    {
      komp: '8. Peran Serta Masyarakat (Standar Pengelolaan)',
      prog: 'Rapat Komite Sekolah & orang tua min. 2x per tahap; Kelas Parenting (gawai bijak, perlindungan anak & 7 KAIH); pelibatan orang tua pada Gelar Karya.',
      ind: 'Rapat Komite & Parenting ≥ 4x/thn; kepuasan orang tua > 85%. (PIC: Humas & Komite)',
    },
    {
      komp: '9. Lingkungan & Budaya Sekolah (Pengelolaan & Sarpras)',
      prog: 'Aktivasi SK/SOP Tim TPPK (Permendikbudristek 46/2023) & lingkungan belajar ramah anak; Jumat Bersih, UKS/PHBS, pilah sampah & simulasi SPAB.',
      ind: '0 insiden; budaya 5S & PHBS konsisten; D.4 ≥ 76,0 (Baik). (PIC: Tim TPPK & UKS)',
    },
  ];

  const nineComponentsHtml = nineComponents
    .map(
      (c, i) => `
      <tr>
        <td class="tc vm">${i + 1}</td>
        <td style="font-weight:bold;">${escapeHtml(c.komp)}</td>
        <td>${escapeHtml(c.prog)}</td>
        <td>${escapeHtml(c.ind)}</td>
      </tr>`
    )
    .join('');

  const raporRowsHtml =
    raporRows.length > 0
      ? raporRows
          .map(
            (row) => `
          <tr>
            <td class="tc vm" style="font-weight:bold;">${escapeHtml(row.kode)}</td>
            <td>${escapeHtml(row.nama)}</td>
            <td class="tc vm" style="font-weight:bold;">${escapeHtml(row.skorKini)}</td>
            <td class="tc vm">${escapeHtml(row.skorLalu)}</td>
            <td class="tc vm" style="font-weight:bold;">${escapeHtml(row.label)}</td>
            <td class="tc vm">${escapeHtml(row.target)}</td>
          </tr>`
          )
          .join('')
      : `
        <tr>
          <td colspan="6" class="tc muted">Belum ada ringkasan indikator Rapor Pendidikan.</td>
        </tr>`;

  // ====== 8. LOGO & TTD ======
  const logoBlock = profile.logoDataUrl
    ? `<img src="${escapeHtml(profile.logoDataUrl)}" alt="Logo Sekolah" style="max-height:115px; max-width:140px; object-fit:contain;" />`
    : `<div style="height:90px; line-height:90px; color:#64748b; font-style:italic; font-size:10pt;">[LOGO SEKOLAH]</div>`;

  const wordNs = options.forWord
    ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
    : '';
  const wordHeadMeta = options.forWord
    ? `<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->`
    : '';

  const unbalancedMsg =
    effSelisihTot === 0
      ? `berada pada status <strong>SEIMBANG</strong> (selisih <strong>Rp 0</strong>)`
      : `berada pada status <strong>${escapeHtml(statusKeseimbangan)}</strong> dengan selisih <strong>${escapeHtml(formatRupiahIndo(effSelisihTot))}</strong>`;

  return `<!DOCTYPE html>
<html${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>RKT ${escapeHtml(tahunAnggaran)} - ${escapeHtml(schoolName)}</title>
  ${wordHeadMeta}
  <style type="text/css">
    @page {
      size: A4 portrait;
      margin: 16mm 16mm 16mm 18mm;
    }
    * { box-sizing: border-box; }
    body, table, tr, td, th, div, p, span {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10.2pt;
      line-height: 1.44;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .page-break { page-break-before: always; break-before: page; }
    .sig-wrap, .keep-together { page-break-inside: avoid !important; break-inside: avoid !important; }
    h2, h3, h4, .keep-with-next {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: avoid !important;
      break-after: avoid !important;
    }
    p, li { orphans: 3; widows: 3; }

    /* COVER */
    .cover-wrap { text-align: center; padding-top: 64px; }
    .cover-title { font-size: 17pt; font-weight: bold; margin: 14px 0 6px 0; line-height: 1.32; }
    .cover-year { font-size: 15pt; font-weight: bold; margin: 4px 0 18px 0; }
    .cover-subtitle { font-size: 10.5pt; font-style: italic; color: #1f2937; max-width: 480px; margin: 0 auto 28px auto; line-height: 1.45; }
    .cover-school { font-size: 18pt; font-weight: bold; margin: 0 0 8px 0; letter-spacing: 0.3px; }
    .cover-npsn { font-size: 11.5pt; font-weight: bold; margin: 0 0 28px 0; }
    .cover-logo { margin: 18px auto 34px auto; text-align: center; }
    .cover-gov { font-size: 12.5pt; font-weight: bold; margin: 0 0 4px 0; }

    /* HEADINGS & TEXT */
    h2.doc-title {
      text-align: center;
      font-size: 12.5pt;
      font-weight: bold;
      margin: 0 0 14px 0;
      text-transform: uppercase;
      line-height: 1.3;
    }
    h3.sec-title {
      font-size: 10.8pt;
      font-weight: bold;
      margin: 14px 0 6px 0;
    }
    p.body-p { text-align: justify; margin: 0 0 10px 0; }
    p.indent { text-indent: 26px; }
    ol.std-list, ul.std-list { margin: 4px 0 10px 18px; padding-left: 16px; }
    ol.std-list li, ul.std-list li { margin-bottom: 5px; text-align: justify; }

    /* TABLES */
    table.plain-table { width: 100%; border-collapse: collapse; border: none; }
    table.plain-table td { border: none; padding: 2px 4px; vertical-align: top; font-size: 10.2pt; }

    table.data-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin: 8px 0 12px 0;
      font-size: 8.8pt;
      line-height: 1.32;
    }
    table.data-table thead { display: table-header-group; }
    table.data-table tr { page-break-inside: avoid; break-inside: avoid; }
    table.data-table th,
    table.data-table td.tbl-hdr-cell {
      background-color: #990000 !important;
      color: #ffffff !important;
      font-weight: bold;
      border: 1px solid #334155;
      padding: 6px 5px;
      text-align: center;
      vertical-align: middle;
    }
    table.data-table td {
      border: 1px solid #334155;
      padding: 5px 6px;
      vertical-align: top;
      text-align: left;
    }
    table.data-table tbody tr:nth-child(even) td { background-color: #fdf6f6; }
    table.data-table tr.subtotal-row td { background-color: #f1f5f9 !important; font-weight: bold; }
    table.data-table tr.total-row td { background-color: #fde8e8 !important; font-weight: bold; }
    table.data-table.peta-table tr.peta-row td { background-color: #fdf6f6; }

    /* BOXES & BADGES */
    .visi-box {
      background-color: #f1f5f9;
      border: 1px solid #94a3b8;
      padding: 10px 14px;
      text-align: center;
      font-weight: bold;
      font-size: 11pt;
      margin: 10px 0 14px 0;
    }
    .badge-prioritas {
      display: inline-block;
      border: 1px solid #990000;
      background-color: #ffffff;
      color: #990000;
      font-size: 7.4pt;
      font-weight: bold;
      padding: 1px 5px;
    }
    .badge-mendesak {
      display: inline-block;
      border: 1px solid #7f1d1d;
      background-color: #990000;
      color: #ffffff;
      font-size: 7.4pt;
      font-weight: bold;
      padding: 1px 5px;
    }

    /* TOC */
    table.toc-table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    table.toc-table td { padding: 4px 2px; font-size: 10.2pt; border-bottom: 1px dotted #94a3b8; }
    table.toc-table tr.toc-main td { font-weight: bold; padding-top: 7px; }
    table.toc-table tr.toc-sub td:first-child { padding-left: 20px; font-weight: normal; }

    .tc { text-align: center !important; }
    .tr { text-align: right !important; }
    .vm { vertical-align: middle !important; }
    .muted { font-size: 8.2pt; color: #475569; }
  </style>
</head>
<body>

  <!-- HALAMAN 1: SAMPUL -->
  <div class="cover-wrap">
    <div class="cover-logo">
      ${logoBlock}
    </div>
    <p class="cover-title">DOKUMEN<br/>RENCANA KERJA TAHUNAN (RKT)</p>
    <p class="cover-year">TAHUN ${escapeHtml(tahunAnggaran)}</p>
    <p class="cover-subtitle">
      (Terintegrasi Bedah Rapor Pendidikan Tahun ${escapeHtml(tahunRapor)}, Kurikulum Merdeka Pendekatan Pembelajaran Mendalam &amp; RKAS/ARKAS)
    </p>
    <p class="cover-school">${escapeHtml(schoolUpper)}</p>
    <p class="cover-npsn">NPSN: ${escapeHtml(npsn)}</p>
    <div style="margin-top:46px;">
      <p class="cover-gov">DINAS PENDIDIKAN</p>
      <p class="cover-gov">${escapeHtml(kabShortUpper)}</p>
      <p class="cover-gov">TAHUN ${escapeHtml(tahunAnggaran)}</p>
    </div>
  </div>

  <!-- HALAMAN 2: LEMBAR PENGESAHAN -->
  <div class="page-break">
    <h2 class="doc-title">LEMBAR PENGESAHAN</h2>
    <p class="body-p indent">
      Setelah memperhatikan pertimbangan Komite Sekolah, hasil bedah Rapor Pendidikan Tahun
      ${escapeHtml(tahunRapor)}, serta keselarasan dengan Rencana Kerja Jangka Menengah (RKJM) dan
      Kurikulum Satuan Pendidikan (KSP), maka Dokumen Rencana Kerja Tahunan (RKT)
      <strong>${escapeHtml(schoolUpper)}</strong> Tahun Anggaran ${escapeHtml(tahunAnggaran)} ini
      ditetapkan dan disahkan sebagai pedoman pelaksanaan program kerja dan penyusunan RKAS/ARKAS
      Tahun Anggaran ${escapeHtml(tahunAnggaran)}.
    </p>

    <div class="sig-wrap" style="margin-top:20px;">
      <table class="plain-table">
        <tr>
          <td style="width:52%;"></td>
          <td style="width:48%;">
            <table class="plain-table">
              <tr><td style="width:104px; white-space:nowrap;">Ditetapkan di</td><td style="width:10px;">:</td><td>${escapeHtml(kotaTitimangsa)}</td></tr>
              <tr><td style="white-space:nowrap;">Pada tanggal</td><td>:</td><td>${escapeHtml(tanggalIndo)}</td></tr>
            </table>
          </td>
        </tr>
      </table>

      <table class="plain-table" style="margin-top:20px;">
        <tr>
          <td style="width:50%; text-align:center;">
            Menyetujui,<br/>
            Ketua Komite Sekolah<br/>
            ${escapeHtml(schoolUpper)}
            <div style="height:64px;"></div>
            <strong>${escapeHtml(komite)}</strong>
          </td>
          <td style="width:50%; text-align:center;">
            Menetapkan,<br/>
            Kepala ${escapeHtml(schoolUpper)}
            <div style="height:64px;"></div>
            <strong>${escapeHtml(kepala)}</strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>

      <div style="text-align:center; margin-top:28px;">
        Mengetahui,<br/>
        ${escapeHtml(pengawasLabelDisplay)}<br/>
        Dinas Pendidikan ${escapeHtml(kabupatenRaw || `Kab. ${kabupatenClean}`)}
        <div style="height:64px;"></div>
        <strong>${escapeHtml(pengawas)}</strong><br/>
        NIP. ${escapeHtml(nipPengawas)}
      </div>
    </div>
  </div>

  <!-- HALAMAN 3: KATA PENGANTAR -->
  <div class="page-break">
    <h2 class="doc-title">KATA PENGANTAR</h2>
    <p class="body-p indent">
      Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas limpahan rahmat dan karunia-Nya
      sehingga Dokumen Rencana Kerja Tahunan (RKT) <strong>${escapeHtml(schoolUpper)}</strong>
      ${kecamatanClean ? `Kecamatan ${escapeHtml(kecamatanClean)}` : ''}
      ${kabupatenRaw ? ` ${escapeHtml(kabupatenRaw)}` : ''} Tahun Anggaran ${escapeHtml(tahunAnggaran)}
      dapat tersusun dengan baik.
    </p>
    <p class="body-p indent">
      Dokumen RKT ini merupakan penjabaran operasional RKJM Periode ${escapeHtml(periodeRkjm)} yang
      disusun dengan pendekatan Perencanaan Berbasis Data (PBD) berdasarkan hasil bedah Rapor
      Pendidikan Tahun ${escapeHtml(tahunRapor)} (${raporRows.length} indikator utama:
      ${listBaik.length} Baik, ${listSedang.length} Sedang, ${listKurang.length} Kurang,
      ${listTidakTersedia.length} Tidak Tersedia; serta ${petaSource.length} program Peta Benahi).
      Seluruh kegiatan, jadwal pelaksanaan (Tahap I dan Tahap II), serta rincian rencana pendapatan
      dan belanja telah disinkronkan dengan Kurikulum Merdeka berpendekatan Pembelajaran Mendalam
      (<em>Deep Learning</em>), Delapan Dimensi Profil Lulusan, 7 KAIH, serta struktur RKAS/ARKAS
      Tahun Anggaran ${escapeHtml(tahunAnggaran)}.
    </p>
    <div class="sig-wrap">
      <p class="body-p indent">
        Kami mengucapkan terima kasih kepada Kepala Dinas Pendidikan
        ${escapeHtml(kabupatenRaw || `Kab. ${kabupatenClean}`)}, Pengawas Pembina
        ${kecamatanClean ? `Kecamatan ${escapeHtml(kecamatanClean)}` : ''}, Ketua dan Pengurus Komite
        Sekolah, dewan pendidik, tenaga kependidikan, serta orang tua murid atas dukungan dan
        sinerginya. Semoga dokumen ini menjadi pedoman kerja nyata peningkatan mutu pendidikan di
        ${escapeHtml(schoolUpper)}.
      </p>
      <table class="plain-table" style="margin-top:26px;">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            ${escapeHtml(kotaTitimangsa)}, ${escapeHtml(tanggalIndo)}<br/>
            Kepala ${escapeHtml(schoolUpper)},
            <div style="height:64px;"></div>
            <strong>${escapeHtml(kepala)}</strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>
    </div>
  </div>

  <!-- HALAMAN 4: DAFTAR ISI -->
  <div class="page-break">
    <h2 class="doc-title">DAFTAR ISI</h2>
    <table class="toc-table">
      <tr class="toc-main"><td>LEMBAR PENGESAHAN</td><td class="tr" style="width:52px;">i</td></tr>
      <tr class="toc-main"><td>KATA PENGANTAR</td><td class="tr">ii</td></tr>
      <tr class="toc-main"><td>DAFTAR ISI</td><td class="tr">iii</td></tr>
      <tr class="toc-main"><td>BAB I PENDAHULUAN</td><td class="tr">Bab I</td></tr>
      <tr class="toc-sub"><td>A. Latar Belakang &amp; Tujuan</td><td class="tr">I.A</td></tr>
      <tr class="toc-sub"><td>B. Landasan Hukum</td><td class="tr">I.B</td></tr>
      <tr class="toc-main"><td>BAB II PROFIL SEKOLAH &amp; BEDAH RAPOR PENDIDIKAN ${escapeHtml(tahunRapor)}</td><td class="tr">Bab II</td></tr>
      <tr class="toc-sub"><td>A. Identitas Sekolah, Visi &amp; Misi</td><td class="tr">II.A</td></tr>
      <tr class="toc-sub"><td>B. Ringkasan Capaian Indikator Rapor Pendidikan</td><td class="tr">II.B</td></tr>
      <tr class="toc-sub"><td>C. Hasil Bedah Identifikasi, Refleksi &amp; Benahi (IRB)</td><td class="tr">II.C</td></tr>
      <tr class="toc-main"><td>BAB III PROGRAM KERJA SEKOLAH TAHUN ${escapeHtml(tahunAnggaran)} (PBD &amp; KURIKULUM)</td><td class="tr">Bab III</td></tr>
      <tr class="toc-sub"><td>A. Peta Benahi RKT PBD &amp; Kode ARKAS</td><td class="tr">III.A</td></tr>
      <tr class="toc-sub"><td>B. Matriks Program Operasional 9 Komponen / 8 SNP</td><td class="tr">III.B</td></tr>
      <tr class="toc-main"><td>BAB IV KEUANGAN DAN PENDANAAN (RKAS/ARKAS)</td><td class="tr">Bab IV</td></tr>
      <tr class="toc-sub"><td>A. Rencana Pendapatan (Sumber Dana)</td><td class="tr">IV.A</td></tr>
      <tr class="toc-sub"><td>B. Rencana Belanja RKAS/ARKAS (Operasi &amp; Modal)</td><td class="tr">IV.B</td></tr>
      <tr class="toc-sub"><td>C. Ringkasan Keseimbangan Keuangan</td><td class="tr">IV.C</td></tr>
      <tr class="toc-sub"><td>D. Kegiatan Tanpa Biaya (Non-Biaya)</td><td class="tr">IV.D</td></tr>
      <tr class="toc-main"><td>BAB V JADWAL PELAKSANAAN PROGRAM ANGGARAN ${escapeHtml(tahunAnggaran)}</td><td class="tr">Bab V</td></tr>
      <tr class="toc-main"><td>BAB VI MONITORING DAN EVALUASI</td><td class="tr">Bab VI</td></tr>
      <tr class="toc-main"><td>BAB VII PENUTUP</td><td class="tr">Bab VII</td></tr>
      <tr class="toc-sub"><td>A. Simpulan</td><td class="tr">VII.A</td></tr>
      <tr class="toc-sub"><td>B. Saran dan Rekomendasi</td><td class="tr">VII.B</td></tr>
    </table>
  </div>

  <!-- HALAMAN 5: BAB I PENDAHULUAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB I<br/>PENDAHULUAN</h2>

    <h3 class="sec-title">A. Latar Belakang dan Tujuan</h3>
    <p class="body-p indent">
      <strong>${escapeHtml(schoolUpper)}</strong> (NPSN ${escapeHtml(npsn)}) di ${escapeHtml(alamatLengkap)}
      berkomitmen menyelenggarakan layanan pendidikan dasar bermutu. Berdasarkan hasil bedah Rapor
      Pendidikan Tahun ${escapeHtml(tahunRapor)}, satuan pendidikan memiliki modal kekuatan pada capaian:
      ${escapeHtml(strengthsText)}.
    </p>
    <p class="body-p indent">
      Tantangan prioritas yang wajib dibenahi pada Tahun Anggaran ${escapeHtml(tahunAnggaran)} meliputi:
      (1) ${litRow ? `Literasi (${litRow.kode}) kategori ${escapeHtml(litRow.label)} (${escapeHtml(litRow.skorKini)})` : 'Penguatan Literasi (A.1)'};
      (2) ${numRow ? `Numerasi (${numRow.kode}) kategori ${escapeHtml(numRow.label)} (${escapeHtml(numRow.skorKini)})` : 'Penguatan Numerasi (A.2)'};
      (3) ${listKurang.length > 0 ? `indikator Kurang/Darurat pada ${listKurang.map((k) => `${k.kode} ${k.nama} (${k.skorKini})`).join(', ')}` : 'indikator dengan capaian di bawah target Baik'};
      (4) ${listTidakTersedia.length > 0 ? `indikator Sulingjar/pendukung yang belum terdata (${listTidakTersedia.map((t) => t.kode).join(', ')})` : 'kelengkapan data Sulingjar dan Dapodik 100%'}.
      Penyusunan RKT ini bertujuan menjabarkan RKJM Periode ${escapeHtml(periodeRkjm)} ke dalam rencana
      aksi 12 bulan (Tahap I: Januari–Juni dan Tahap II: Juli–Desember) yang terintegrasi dengan
      Kurikulum Merdeka berpendekatan Pembelajaran Mendalam (<em>Deep Learning</em>) serta menjadi
      acuan langsung penyusunan RKAS/ARKAS Tahun Anggaran ${escapeHtml(tahunAnggaran)}.
    </p>

    <h3 class="sec-title">B. Landasan Hukum</h3>
    <ol class="std-list">
      <li>Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional &amp; UU Nomor 17 Tahun 2003 tentang Keuangan Negara;</li>
      <li>Peraturan Pemerintah Nomor 57 Tahun 2021 jo. PP Nomor 4 Tahun 2022 tentang Standar Nasional Pendidikan;</li>
      <li>Permendagri Nomor 90 Tahun 2019 (Kodefikasi Rekening Belanja) &amp; Permendagri Nomor 1 Tahun 2023 tentang Tata Naskah Dinas;</li>
      <li>Permendikbudristek Nomor 46 Tahun 2023 tentang Tim TPPK serta Nomor 12 Tahun 2024 jo. Permendikdasmen Nomor 13 Tahun 2025 tentang Kurikulum;</li>
      <li>Permendikdasmen Nomor 3/2025 (SPMB), Nomor 9/2025 (TKA), Nomor 10/2025 (SKL &amp; 8 Dimensi Profil Lulusan), Nomor 11/2025 (Beban Kerja Guru 37,5 Jam/Minggu), Nomor 26/2025 (Standar Pengelolaan), Nomor 1/2026 (Standar Proses), &amp; Kep. BSKAP Nomor 046/H/KR/2025.</li>
    </ol>
  </div>

  <!-- HALAMAN 6: BAB II PROFIL SEKOLAH & BEDAH RAPOR PENDIDIKAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB II<br/>PROFIL SEKOLAH DAN BEDAH RAPOR PENDIDIKAN ${escapeHtml(tahunRapor)}</h2>

    <h3 class="sec-title">A. Identitas Satuan Pendidikan, Visi, dan Misi</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:28%;">Uraian</th>
          <th style="width:72%;">Keterangan</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><strong>Nama Sekolah / NPSN</strong></td><td>${escapeHtml(schoolUpper)} / NPSN: ${escapeHtml(npsn)}</td></tr>
        <tr><td><strong>Alamat</strong></td><td>${escapeHtml(alamatLengkap)}</td></tr>
        <tr><td><strong>Kepala Sekolah / NIP</strong></td><td>${escapeHtml(kepala)} / NIP. ${escapeHtml(nipKepala)}</td></tr>
        <tr><td><strong>Berdiri / Akreditasi</strong></td><td>${escapeHtml(berdiriAkreditasi)}</td></tr>
        <tr><td><strong>Profil PTK &amp; TIK</strong></td><td>${escapeHtml(profilPtkTikText)}</td></tr>
        <tr><td><strong>Siklus Perencanaan &amp; Anggaran</strong></td><td>Tahun Anggaran ${escapeHtml(tahunAnggaran)} — RKJM Periode ${escapeHtml(periodeRkjm)}</td></tr>
      </tbody>
    </table>

    <div class="visi-box">“ ${escapeHtml(profile.visi)} ”</div>

    <p class="body-p" style="margin-bottom:4px;"><strong>Misi Sekolah:</strong></p>
    <ol class="std-list">
      ${misiItems.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
    </ol>

    <div class="keep-with-next">
      <h3 class="sec-title">B. Ringkasan Capaian Indikator Rapor Pendidikan Tahun ${escapeHtml(tahunRapor)}</h3>
    </div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:8%;">Kode</th>
          <th style="width:36%;">Indikator Rapor Pendidikan</th>
          <th style="width:11%;">Skor Kini</th>
          <th style="width:11%;">Skor Lalu</th>
          <th style="width:16%;">Kategori</th>
          <th style="width:18%;">Target TA ${escapeHtml(tahunAnggaran)}</th>
        </tr>
      </thead>
      <tbody>
        ${raporRowsHtml}
      </tbody>
    </table>

    <div class="keep-together">
      <h3 class="sec-title">C. Hasil Bedah Identifikasi, Refleksi, dan Benahi (IRB)</h3>
      <ol class="std-list">
        <li>
          <strong>Kekuatan Utama (${listBaik.length} Indikator Baik):</strong>
          ${listBaik.length > 0 ? listBaik.map((x) => `${escapeHtml(x.kode)} ${escapeHtml(x.nama)} (${escapeHtml(x.skorKini)})`).join(', ') : 'Pengelolaan layanan dasar sekolah dan pelaksanaan PBD'}.
        </li>
        <li>
          <strong>Akar Masalah Daya Ungkit Tertinggi:</strong>
          ${irbItems.length > 0 ? irbItems.slice(0, 3).map((x) => escapeHtml(x.akarMasalah)).join('; ') : 'Peningkatan kompetensi refleksi mengajar dan kualitas pembelajaran literasi-numerasi'}.
        </li>
        <li>
          <strong>Fokus Pembenahan Darurat &amp; Kelengkapan Data:</strong>
          ${listKurang.length > 0 ? `Penanganan segera ${listKurang.map((k) => `${escapeHtml(k.kode)} ${escapeHtml(k.nama)} (${escapeHtml(k.skorKini)})`).join(', ')}; ` : ''}
          akselerasi kategori Sedang menuju Baik; serta kepatuhan pengisian Sulingjar 100% agar indikator yang belum terdata (${listTidakTersedia.map((t) => escapeHtml(t.kode)).join(', ') || 'seluruh indikator'}) terbit pada Rapor tahun depan.
        </li>
      </ol>
    </div>
  </div>

  <!-- BAB III: PROGRAM KERJA SEKOLAH -->
  <div class="page-break">
    <h2 class="doc-title">BAB III<br/>PROGRAM KERJA SEKOLAH TAHUN ${escapeHtml(tahunAnggaran)} (PBD &amp; KURIKULUM MERDEKA)</h2>

    <div class="keep-with-next">
      <h3 class="sec-title">A. Peta Benahi RKT PBD &amp; Kode ARKAS</h3>
      <p class="body-p">
        Berikut <strong>${petaSource.length} kegiatan benahi</strong> hasil bedah Rapor Pendidikan
        yang membutuhkan biaya dan dipetakan ke RKAS/ARKAS:
      </p>
    </div>
    <table class="data-table peta-table">
      <thead>
        <tr>
          <th style="width:5%;">No</th>
          <th style="width:21%;">Masalah &amp; Akar Rapor</th>
          <th style="width:43%;">Kegiatan Benahi &amp; Implementasi Deep Learning</th>
          <th style="width:15%;">Kode ARKAS &amp; Sumber</th>
          <th style="width:16%;">PIC &amp; Target TA ${escapeHtml(tahunAnggaran)}</th>
        </tr>
      </thead>
      <tbody>
        ${petaBenahiRowsHtml}
      </tbody>
    </table>

    <div class="page-break">
      <div class="keep-with-next">
        <h3 class="sec-title" style="margin-top:0;">B. Matriks Program Operasional Tahun Anggaran ${escapeHtml(tahunAnggaran)} (9 Komponen / 8 SNP)</h3>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:6%;">No</th>
            <th style="width:26%;">Komponen &amp; SNP</th>
            <th style="width:42%;">Program &amp; Kegiatan Utama (Strategis &amp; Rutin)</th>
            <th style="width:26%;">Indikator Keberhasilan &amp; PIC</th>
          </tr>
        </thead>
        <tbody>
          ${nineComponentsHtml}
        </tbody>
      </table>
    </div>
  </div>

  <!-- BAB IV: KEUANGAN & PENDANAAN (SINKRONISASI ARKAS) -->
  <div class="page-break">
    <h2 class="doc-title">BAB IV<br/>KEUANGAN DAN PENDANAAN<br/>(SINKRONISASI RKAS / ARKAS TAHUN ANGGARAN ${escapeHtml(tahunAnggaran)})</h2>
    <p class="body-p indent">
      Rencana keuangan dan pendanaan <strong>${escapeHtml(schoolUpper)}</strong> Tahun Anggaran
      ${escapeHtml(tahunAnggaran)} disusun secara transparan, akuntabel, dan seimbang sesuai
      struktur Rencana Kegiatan dan Anggaran Sekolah (RKAS/ARKAS) yang terbagi menjadi Tahap I
      (Januari–Juni) dan Tahap II (Juli–Desember).
    </p>

    <div class="keep-with-next">
      <h3 class="sec-title">A. Rencana Pendapatan (Sumber Dana) Tahun Anggaran ${escapeHtml(tahunAnggaran)}</h3>
    </div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:5%;">No</th>
          <th style="width:21%;">Sumber Dana</th>
          <th style="width:32%;">Uraian / Keterangan</th>
          <th style="width:14%;">Tahap I<br/>(Jan–Jun)</th>
          <th style="width:14%;">Tahap II<br/>(Jul–Des)</th>
          <th style="width:14%;">Jumlah (Rp)</th>
        </tr>
      </thead>
      <tbody>
        ${revenueRowsHtml}
        <tr class="total-row">
          <td colspan="3" class="tr">TOTAL RENCANA PENDAPATAN (A)</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effPendapatanTahap1))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effPendapatanTahap2))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effPendapatanTotal))}</td>
        </tr>
      </tbody>
    </table>

    <div class="keep-with-next">
      <h3 class="sec-title">B. Rencana Belanja RKAS / ARKAS Tahun Anggaran ${escapeHtml(tahunAnggaran)}</h3>
    </div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:5%;">No</th>
          <th style="width:16%;">Kode Keg. &amp;<br/>Kode Rekening</th>
          <th style="width:10%;">Jenis<br/>Belanja</th>
          <th style="width:33%;">Komponen BOSP, Program RKT &amp; Sumber</th>
          <th style="width:12%;">Tahap I<br/>(Jan–Jun)</th>
          <th style="width:12%;">Tahap II<br/>(Jul–Des)</th>
          <th style="width:12%;">Jumlah (Rp)</th>
        </tr>
      </thead>
      <tbody>
        ${belanjaRowsHtml}
        <tr class="subtotal-row">
          <td colspan="4" class="tr">Subtotal Belanja Operasi (5.1) — ${escapeHtml(opPctStr)}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effOp1))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effOp2))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effOpTot))}</td>
        </tr>
        <tr class="subtotal-row">
          <td colspan="4" class="tr">Subtotal Belanja Modal (5.2) — ${escapeHtml(mdPctStr)}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effMd1))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effMd2))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effMdTot))}</td>
        </tr>
        <tr class="total-row">
          <td colspan="4" class="tr">TOTAL RENCANA BELANJA (B)</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effBelanja1))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effBelanja2))}</td>
          <td class="tr">${escapeHtml(formatRupiahZero(effBelanjaTot))}</td>
        </tr>
      </tbody>
    </table>

    <div class="keep-together">
      <h3 class="sec-title">C. Ringkasan Keseimbangan Keuangan (Pendapatan – Belanja)</h3>
      <p class="body-p indent">
        Berdasarkan rincian Tabel IV.A dan IV.B di atas, total rencana pendapatan Tahun Anggaran
        ${escapeHtml(tahunAnggaran)} adalah sebesar <strong>${escapeHtml(formatRupiahZero(effPendapatanTotal))}</strong>
        (Tahap I: ${escapeHtml(formatRupiahZero(effPendapatanTahap1))}; Tahap II: ${escapeHtml(formatRupiahZero(effPendapatanTahap2))})
        dan total rencana belanja sebesar <strong>${escapeHtml(formatRupiahZero(effBelanjaTot))}</strong>
        (Belanja Operasi ${escapeHtml(opPctStr)} dan Belanja Modal ${escapeHtml(mdPctStr)}), sehingga posisi
        anggaran ${unbalancedMsg}.
      </p>
      <table class="data-table">
        <thead>
          <tr>
            <th style="width:6%;">No</th>
            <th style="width:52%;">Uraian Ringkasan Keuangan RKAS Tahun Anggaran ${escapeHtml(tahunAnggaran)}</th>
            <th style="width:14%;">Tahap I<br/>(Jan–Jun)</th>
            <th style="width:14%;">Tahap II<br/>(Jul–Des)</th>
            <th style="width:14%;">Jumlah (Rp)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="tc vm">1</td>
            <td><strong>Total Rencana Pendapatan (A)</strong></td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effPendapatanTahap1))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effPendapatanTahap2))}</td>
            <td class="tr vm"><strong>${escapeHtml(formatRupiahZero(effPendapatanTotal))}</strong></td>
          </tr>
          <tr>
            <td class="tc vm">2a</td>
            <td>Rencana Belanja Operasi (5.1) — ${escapeHtml(opPctStr)}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effOp1))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effOp2))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effOpTot))}</td>
          </tr>
          <tr>
            <td class="tc vm">2b</td>
            <td>Rencana Belanja Modal (5.2) — ${escapeHtml(mdPctStr)}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effMd1))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effMd2))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effMdTot))}</td>
          </tr>
          <tr class="subtotal-row">
            <td class="tc vm">2</td>
            <td>Total Rencana Belanja (B = 2a + 2b)</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effBelanja1))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effBelanja2))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effBelanjaTot))}</td>
          </tr>
          <tr class="total-row">
            <td class="tc vm">3</td>
            <td>Surplus / (Defisit) / Saldo Keseimbangan (A – B) — ${escapeHtml(statusKeseimbangan)}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effSelisih1))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effSelisih2))}</td>
            <td class="tr vm">${escapeHtml(formatRupiahZero(effSelisihTot))}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="keep-together">
      <h3 class="sec-title">D. Kegiatan Tanpa Biaya (Non-Biaya / Optimalisasi Budaya &amp; SDM)</h3>
      <ul class="std-list">
        ${nonCostBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
      </ul>
    </div>
  </div>

  <!-- BAB V: JADWAL PELAKSANAAN PROGRAM ANGGARAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB V<br/>JADWAL PELAKSANAAN PROGRAM ANGGARAN ${escapeHtml(tahunAnggaran)}</h2>
    <p class="body-p">
      Jadwal berikut disusun mengikuti siklus Tahun Anggaran ${escapeHtml(tahunAnggaran)}
      (Tahap I: Januari–Juni dan Tahap II: Juli–Desember) berdasarkan rincian kegiatan ARKAS
      tahunan (${jadwalRows.length} kegiatan):
    </p>
    <table class="data-table">
      <thead>
        <tr>
          <th rowspan="2" style="width:5%;">No</th>
          <th rowspan="2" style="width:41%;">Program / Kegiatan Benahi (Kode ARKAS)</th>
          <th colspan="6" style="width:27%;">Tahap I (Jan–Jun)</th>
          <th colspan="6" style="width:27%;">Tahap II (Jul–Des)</th>
        </tr>
        <tr>
          ${MONTHS_SHORT.map((m) => `<th style="width:4.5%; padding:4px 1px; font-size:7.6pt;">${m}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${jadwalRowsHtml}
      </tbody>
    </table>
  </div>

  <!-- BAB VI: MONITORING DAN EVALUASI -->
  <div class="page-break">
    <h2 class="doc-title">BAB VI<br/>MONITORING DAN EVALUASI</h2>
    <ol class="std-list" style="list-style-type: upper-alpha;">
      <li>
        <strong>MONEV Internal:</strong> Dilaksanakan Kepala Sekolah bersama Tim Pengembang Sekolah
        dan Bendahara BOS setiap triwulan serta akhir Tahap I (Juni) dan Tahap II (Desember) guna
        mengevaluasi realisasi fisik program dan serapan anggaran RKAS/ARKAS.
      </li>
      <li>
        <strong>MONEV Eksternal:</strong> Dilaksanakan bersama Pengawas Pembina
        ${kecamatanClean ? `Kecamatan ${escapeHtml(kecamatanClean)}` : ''} dan Komite Sekolah
        minimal 2 kali per Tahun Anggaran (Juni dan Desember).
      </li>
      <li>
        <strong>Bukti Fisik &amp; Tindak Lanjut:</strong> Notula Kombel, jurnal refleksi guru,
        dokumen KSP, laporan Tim TPPK, dokumentasi perbaikan sarpras, BKU/LPJ ARKAS Tahap I &amp; II,
        serta verifikasi kenaikan skor Rapor Pendidikan tahun berikutnya.
      </li>
    </ol>
  </div>

  <!-- BAB VII: PENUTUP -->
  <div class="page-break">
    <h2 class="doc-title">BAB VII<br/>PENUTUP</h2>

    <h3 class="sec-title">A. Simpulan</h3>
    <ol class="std-list">
      <li>RKT ${escapeHtml(schoolUpper)} Tahun ${escapeHtml(tahunAnggaran)} disusun berdasarkan hasil bedah Rapor Pendidikan melalui Perencanaan Berbasis Data.</li>
      <li>Kegiatan benahi yang membutuhkan biaya diselaraskan dengan RKAS/ARKAS, sedangkan jadwal pelaksanaannya dibagi dalam Tahap I (Januari–Juni) dan Tahap II (Juli–Desember).</li>
      <li>Monitoring dan evaluasi berkala menjadi alat untuk memastikan program terlaksana, anggaran akuntabel, dan mutu pembelajaran meningkat.</li>
    </ol>

    <div class="sig-wrap">
      <h3 class="sec-title">B. Saran dan Rekomendasi</h3>
      <ol class="std-list">
        <li>Kepala Sekolah, guru, dan tenaga kependidikan melaksanakan program sesuai jadwal serta mendokumentasikan bukti pelaksanaannya.</li>
        <li>Bendahara BOS merealisasikan dan melaporkan anggaran sesuai RKAS/ARKAS secara tertib dan transparan.</li>
        <li>Komite Sekolah dan orang tua mendukung pelaksanaan program serta turut mengawasi hasilnya.</li>
        <li>Pengawas Pembina ${kecamatanClean ? `Kecamatan ${escapeHtml(kecamatanClean)}` : ''} memberikan pendampingan, dan hasil evaluasi dipakai sebagai dasar penyusunan RKT tahun berikutnya.</li>
      </ol>

      <table class="plain-table" style="margin-top:28px;">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            ${escapeHtml(kotaTitimangsa)}, ${escapeHtml(tanggalIndo)}<br/>
            Kepala ${escapeHtml(schoolUpper)},
            <div style="height:64px;"></div>
            <strong>${escapeHtml(kepala)}</strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>
    </div>
  </div>

</body>
</html>`;
}
