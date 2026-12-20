import {
  RktArkasAggItem,
  RktCustomProfile,
  RktDocumentData,
  RktIrbItem,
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
  'Agu',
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
  if (!Number.isFinite(amount) || amount <= 0) return '-';
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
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
    skorLalu = (curNum - delNum).toFixed(1).replace('.', ',');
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
    misi1: 'Mengembangkan pembelajaran yang berpusat pada peserta didik melalui pendekatan pembelajaran aktif dan berdiferensiasi.',
    misi2: 'Meningkatkan budaya literasi, numerasi, dan penguatan karakter profil pelajar secara berkelanjutan.',
    misi3: 'Mewujudkan lingkungan sekolah yang aman, ramah anak, inklusif, sehat, dan berdaya dukung sarana memadai.',
    misi4: 'Menumbuhkan kemampuan peserta didik untuk berinovasi, berinisiatif, berkomunikasi sosial secara santun dan efektif, sadar aturan, dan berkompetisi sehat.',
    jumlahSiswa: siswaEst,
    siswaLaki: '',
    siswaPerempuan: '',
    jumlahRombel: jenjang === 'SD' ? '6' : jenjang === 'SMP' || jenjang === 'SMA' || jenjang === 'SMK' ? '3' : '',
    jumlahKepala: master?.kepala ? '1' : '1',
    jumlahGuru: estimatedGuru,
    jumlahTendik: estimatedTendik,
    ruangKelas: countSarpras(/ruang\s*kelas|\brkb\b|\bkelas\b/),
    ruangPerpus: countSarpras(/perpustakaan|\bperpus\b/),
    ruangUks: countSarpras(/\buks\b|ruang\s*kesehatan/),
    toiletUnit: countSarpras(/toilet|\bwc\b|jamban|kamar\s*mandi|sanitasi/),
    perangkatTik: countSarpras(/laptop|chromebook|komputer|\btik\b|\bpc\b|proyektor|lcd|infocus|printer|scanner/),
    pejabatMengetahuiLabel: 'Pengawas Sekolah / Kepala Dinas Pendidikan',
    logoDataUrl: '',
  };
}

function normText(s?: string): string {
  return String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMonthsSummary(months: string[]): string {
  if (!months || months.length === 0) return 'Tahun Anggaran 2027';
  const uniqueOrdered = MONTHS_ORDER.filter((m) =>
    months.some((raw) => normText(raw) === normText(m))
  );
  if (uniqueOrdered.length === 0) return 'Tahun Anggaran 2027';
  if (uniqueOrdered.length === 12) return 'Januari – Desember 2027';
  if (uniqueOrdered.length === 1) return `${uniqueOrdered[0]} 2027`;
  const indices = uniqueOrdered.map((m) => MONTHS_ORDER.indexOf(m));
  const isContiguous = indices.every((v, i) => i === 0 || v === indices[i - 1] + 1);
  if (isContiguous) {
    return `${uniqueOrdered[0]} – ${uniqueOrdered[uniqueOrdered.length - 1]} 2027`;
  }
  return `${uniqueOrdered.map((m) => MONTHS_SHORT[MONTHS_ORDER.indexOf(m)]).join(', ')} 2027`;
}

function expandSnpLabel(rawSnp?: string): string {
  const s = String(rawSnp || '').replace(/^-$/, '').trim();
  if (!s) return 'Standar Proses';
  if (/^standar\b/i.test(s)) return s;
  const lower = s.toLowerCase();
  if (lower === 'ptk') return 'Standar PTK';
  if (lower === 'sarpras') return 'Standar Sarpras';
  if (lower === 'isi') return 'Standar Isi';
  if (lower === 'proses') return 'Standar Proses';
  if (lower === 'skl') return 'Standar Kompetensi Lulusan (SKL)';
  if (lower === 'penilaian') return 'Standar Penilaian';
  if (lower === 'pengelolaan') return 'Standar Pengelolaan';
  if (lower === 'pembiayaan') return 'Standar Pembiayaan';
  return `Standar ${s}`;
}

function inferPenanggungJawab(snp: string, kegiatan: string): string {
  const combined = `${snp} ${kegiatan}`.toLowerCase();
  if (combined.includes('ptk') || combined.includes('kombel') || combined.includes('komunitas belajar') || combined.includes('kompetensi guru')) {
    return 'Ketua KomBel & Kepala Sekolah';
  }
  if (combined.includes('sarpras') || combined.includes('sarana') || combined.includes('tik') || combined.includes('buku') || combined.includes('perpustakaan')) {
    return 'Penanggung Jawab Sarpras & Perpustakaan';
  }
  if (combined.includes('penilaian') || combined.includes('asesmen') || combined.includes('anbk')) {
    return 'Tim Kurikulum & Guru Kelas/Mapel';
  }
  if (combined.includes('pembiayaan') || combined.includes('rkas') || combined.includes('bosp')) {
    return 'Kepala Sekolah & Bendahara BOSP';
  }
  if (combined.includes('perundungan') || combined.includes('kekerasan') || combined.includes('tppk') || combined.includes('karakter') || combined.includes('kebinekaan')) {
    return 'Tim TPPK, Pembina & Guru Kelas';
  }
  if (combined.includes('literasi') || combined.includes('numerasi')) {
    return 'Koordinator Literasi/Numerasi & Guru Kelas';
  }
  return 'Kepala Sekolah & Tim Pengembang Sekolah';
}

function buildSasaranTargetText(item: RktIrbItem): string {
  const kat = String(item.kategori || '').trim();
  const skor = String(item.skor || '').trim();
  const idClean = String(item.identifikasi || '').replace(/^[A-Z]\.\d+(?:\.\d+)*\s*/i, '').trim();
  const scope = /guru|pendidik|pembelajaran|kepala/i.test(idClean)
    ? 'Seluruh guru dan siswa'
    : 'Seluruh warga sekolah & siswa';

  if (kat && kat !== '-') {
    const scorePart = skor && skor !== '-' ? ` (skor ${skor})` : '';
    if (kat.toLowerCase() === 'baik') {
      return `${scope}; mempertahankan dan meningkatkan capaian ${idClean || 'mutu layanan'}${scorePart}.`;
    }
    return `${scope}; capaian ${idClean || 'indikator prioritas'}${scorePart} meningkat menuju kategori Baik.`;
  }
  return `${scope}; pelaksanaan ${item.kegiatanBenahi || 'program pembenahan'} tercapai 100% sesuai target.`;
}

function summarizePenjelasanForMatrix(item: RktRkjpItem): string {
  const raw = String(item.penjelasan || '').trim();
  const keg = String(item.kegiatanBenahi || '').trim();
  if (!raw || raw === '-') return keg || '-';
  // Ambil kalimat pertama / judul inspirasi bila sangat panjang agar matriks tetap proporsional
  const firstBreak = raw.split(/\s+—\s+|\n/)[0]?.trim() || '';
  if (firstBreak && firstBreak.length >= 12) {
    if (keg && normText(keg) !== normText(firstBreak)) {
      return `${keg}: ${firstBreak}`;
    }
    return firstBreak;
  }
  return raw.length > 180 ? `${raw.slice(0, 177).trim()}...` : raw;
}

function matchArkasAgg(rkjp: RktRkjpItem, arkasAgg: RktArkasAggItem[]): RktArkasAggItem | null {
  const kode = String(rkjp.kodeKegiatan || '').trim();
  const kegNorm = normText(rkjp.kegiatanBenahi);
  if (kode && kode !== '-') {
    const byKode = arkasAgg.find((a) => a.kodeKegiatan === kode);
    if (byKode) return byKode;
  }
  if (kegNorm) {
    const byKeg = arkasAgg.find((a) => normText(a.kegiatanBenahi) === kegNorm);
    if (byKeg) return byKeg;
  }
  return null;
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
  const schoolName = String(master?.sekolah || '').trim() || '[NAMA SEKOLAH / SATUAN PENDIDIKAN]';
  const schoolUpper = schoolName.toUpperCase();
  const npsn = String(master?.npsn || '').trim() || '[....................]';
  const kabupatenRaw = String(master?.kabupaten || options.kotaAnalisis || '').trim();
  const kabupatenClean = kabupatenRaw.replace(/^(kabupaten|kab\.?|kota)\s+/i, '').trim() || '[....................]';
  const kotaTitimangsa =
    String(options.kotaAnalisis || '').trim() ||
    String(data.kotaTitimangsa || '').trim() ||
    kabupatenClean;
  const tanggalIndo = formatTanggalIndoFromIso(options.tglAnalisis);
  const tahunPelajaran = String(profile.tahunPelajaran || '2026/2027').trim();
  const tahunPendek = tahunPelajaran.split('/')[0] || '2026';

  const kepala = String(master?.kepala || '').trim() || '[Nama Kepala Sekolah, Gelar]';
  const nipKepala = String(master?.nipKepala || '').trim() || '[..............................]';
  const komite = String(master?.komite || '').trim() || '[Nama Ketua Komite]';
  const pengawas = String(master?.pengawas || '').trim() || '[Nama Pejabat / Pengawas, Gelar]';
  const nipPengawas = String(master?.nipPengawas || '').trim() || '[..............................]';

  const kecamatanClean = cleanKecamatanLabel(master?.kecamatan);
  const rawJalan = profile.alamatJalan.trim();
  const isRedundantKecJalan =
    Boolean(rawJalan) &&
    /^(kecamatan|kec\.?)\s+/i.test(rawJalan) &&
    Boolean(kecamatanClean) &&
    normText(rawJalan).includes(normText(kecamatanClean));
  const alamatJalanClean = isRedundantKecJalan ? '' : rawJalan;

  const desaClean = String(profile.desaKelurahan || '').trim();
  const alamatParts = [
    alamatJalanClean,
    desaClean ? `Desa/Kel. ${desaClean}` : '',
    kecamatanClean ? `Kecamatan ${kecamatanClean}` : '',
    profile.kodePos.trim() ? `Kode Pos ${profile.kodePos.trim()}` : '',
  ].filter(Boolean);
  const alamatStr =
    alamatParts.length > 0
      ? alamatParts.join(', ')
      : '[Alamat belum dilengkapi — atur melalui Pratinjau]';
  const kabLabelFull = kabupatenRaw || (kabupatenClean && !kabupatenClean.startsWith('[') ? `Kabupaten ${kabupatenClean}` : '');
  const alamatLengkapBab2 =
    [
      alamatParts.join(', '),
      kabLabelFull,
      profile.provinsi.trim() ? `Prov. ${profile.provinsi.trim()}` : '',
    ]
      .filter(Boolean)
      .join(', ') || '[Alamat belum dilengkapi]';

  const emailStr = profile.email.trim();
  const websiteStr = profile.website.trim();
  const contactLine = [
    emailStr ? `Email : ${escapeHtml(emailStr)}` : '',
    websiteStr ? `Website : ${escapeHtml(websiteStr)}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const irbItems = data.irbItems || [];
  const rkjpItems = data.rkjpItems || [];
  const arkasAgg = data.arkasAgg || [];
  const sarprasItems = data.sarprasItems || [];
  const paguBospNum = parseIndoAmount(master?.penerimaanBosp);
  const totalArkasBudget = arkasAgg.reduce((sum, a) => sum + (Number(a.totalBudget) || 0), 0);

  const irbRowsHtml =
    irbItems.length > 0
      ? irbItems
          .map((item, idx) => {
            const benahiSummary =
              item.benahiList && item.benahiList.length > 0
                ? `${item.kegiatanBenahi ? `${escapeHtml(item.kegiatanBenahi)}: ` : ''}${item.benahiList
                    .map((b) => escapeHtml(b))
                    .join('; ')}`
                : escapeHtml(item.kegiatanBenahi || '-');
            const indLabel = item.kategori && item.kategori !== '-'
              ? `${escapeHtml(item.identifikasi)}<br/><span class="muted">(${escapeHtml(item.kategori)}${item.skor && item.skor !== '-' ? ` · ${escapeHtml(item.skor)}` : ''})</span>`
              : escapeHtml(item.identifikasi);
            return `
              <tr>
                <td class="tc">${idx + 1}</td>
                <td>${indLabel}</td>
                <td>${escapeHtml(item.akarMasalah || '-')}</td>
                <td>${benahiSummary}</td>
                <td>${escapeHtml(buildSasaranTargetText(item))}</td>
              </tr>`;
          })
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td>Belum ada data pada sheet Identifikasi Rapor Pendidikan (IRB).</td>
          <td>-</td>
          <td>-</td>
          <td>-</td>
        </tr>`;

  const matrixSourceRows: Array<{
    standar: string;
    program: string;
    waktu: string;
    pj: string;
    sumberDana: string;
  }> =
    rkjpItems.length > 0
      ? rkjpItems.map((rk) => {
          const matchedArkas = matchArkasAgg(rk, arkasAgg);
          const waktu = matchedArkas
            ? formatMonthsSummary(matchedArkas.months)
            : 'Tahun Pelajaran ' + tahunPelajaran;
          const isBudgeted = String(rk.membutuhkanBiaya || '').trim().toLowerCase() === 'ya';
          const budgetNote =
            matchedArkas && matchedArkas.totalBudget > 0
              ? `<br/><span class="muted">(Rp ${matchedArkas.totalBudget.toLocaleString('id-ID')})</span>`
              : '';
          const sumberDana = isBudgeted
            ? `BOSP Reguler${budgetNote}`
            : 'Program Sekolah (Non-RKAS)';
          return {
            standar: expandSnpLabel(rk.snp),
            program: summarizePenjelasanForMatrix(rk),
            waktu,
            pj: inferPenanggungJawab(rk.snp, rk.kegiatanBenahi),
            sumberDana,
          };
        })
      : irbItems.map((ir) => ({
          standar: 'Standar Proses',
          program: ir.kegiatanBenahi || '-',
          waktu: `Tahun Pelajaran ${tahunPelajaran}`,
          pj: inferPenanggungJawab('', ir.kegiatanBenahi),
          sumberDana: String(ir.tindakLanjut || '').toLowerCase().startsWith('ya')
            ? 'BOSP Reguler'
            : 'Program Sekolah',
        }));

  const matrixRowsHtml =
    matrixSourceRows.length > 0
      ? matrixSourceRows
          .map(
            (row, idx) => `
            <tr>
              <td class="tc">${idx + 1}</td>
              <td>${escapeHtml(row.standar)}</td>
              <td>${escapeHtml(row.program)}</td>
              <td>${escapeHtml(row.waktu)}</td>
              <td>${escapeHtml(row.pj)}</td>
              <td class="tc">${row.sumberDana}</td>
            </tr>`
          )
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td>Standar Proses</td>
          <td>Belum ada data pada sheet RKJP / IRB.</td>
          <td>-</td>
          <td>-</td>
          <td class="tc">BOSP Reguler</td>
        </tr>`;

  const logoBlock = profile.logoDataUrl
    ? `<img src="${escapeHtml(profile.logoDataUrl)}" alt="Logo Sekolah" style="max-height:110px; max-width:140px; object-fit:contain;" />`
    : `<div style="height:90px; line-height:90px; color:#64748b; font-style:italic; font-size:11pt;">[LOGO SEKOLAH / PEMERINTAH DAERAH]</div>`;

  const renderPengesahanBlock = () => `
    <p class="body-p indent">
      Setelah memperhatikan pertimbangan dari Komite Sekolah dan hasil evaluasi Rapor Pendidikan
      satuan pendidikan, dengan ini Rencana Kerja Tahunan (RKT) <strong>${escapeHtml(schoolName)}</strong>
      Tahun Pelajaran ${escapeHtml(tahunPelajaran)} ditetapkan dan disahkan untuk dilaksanakan sebagai
      pedoman operasional penyelenggaraan pendidikan dan penyusunan Rencana Kegiatan dan Anggaran
      Sekolah (RKAS).
    </p>
    <div class="sig-wrap" style="page-break-inside:avoid; break-inside:avoid; margin-top:16px;">
      <table class="plain-table" style="page-break-inside:avoid; break-inside:avoid;">
        <tr>
          <td style="width:48%;"></td>
          <td style="width:52%;">
            <table class="plain-table">
              <tr><td style="width:118px; white-space:nowrap;">Ditetapkan di</td><td style="width:12px;">:</td><td>${escapeHtml(kotaTitimangsa)}</td></tr>
              <tr><td style="white-space:nowrap;">Pada tanggal</td><td>:</td><td>${escapeHtml(tanggalIndo)}</td></tr>
            </table>
          </td>
        </tr>
      </table>
      <table class="plain-table sig-table" style="margin-top:18px; page-break-inside:avoid; break-inside:avoid;">
        <tr>
          <td style="width:50%; text-align:center; vertical-align:top;">
            Menyetujui,<br/>Ketua Komite Sekolah
            <div style="height:56px;"></div>
            <strong><u>${escapeHtml(komite)}</u></strong>
          </td>
          <td style="width:50%; text-align:center; vertical-align:top;">
            Menetapkan,<br/>Kepala Sekolah
            <div style="height:56px;"></div>
            <strong><u>${escapeHtml(kepala)}</u></strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>
      <div style="text-align:center; margin-top:20px; page-break-inside:avoid; break-inside:avoid;">
        Mengetahui,<br/>
        ${escapeHtml(profile.pejabatMengetahuiLabel || 'Pengawas Sekolah / Kepala Dinas Pendidikan')}
        <div style="height:56px;"></div>
        <strong><u>${escapeHtml(pengawas)}</u></strong><br/>
        NIP. ${escapeHtml(nipPengawas)}
      </div>
    </div>`;

  const sarprasTopList = sarprasItems
    .filter((s) => s.jumlahBaik > 0 || s.jumlahRusakRingan > 0 || s.jumlahRusakBerat > 0)
    .slice(0, 6)
    .map((s) => {
      const total = s.jumlahBaik + s.jumlahRusakRingan + s.jumlahRusakBerat;
      return `${s.jenisAlat} (${total} unit${s.jumlahBaik > 0 ? `, baik ${s.jumlahBaik}` : ''})`;
    });
  const sarprasSheetNote =
    sarprasTopList.length > 0
      ? `Rekap Analisis Sarpras: ${sarprasTopList.join('; ')}.`
      : '';

  const siswaParts: string[] = [];
  if (profile.jumlahSiswa.trim()) {
    const genderDetail =
      profile.siswaLaki.trim() || profile.siswaPerempuan.trim()
        ? ` (${profile.siswaLaki.trim() || '-'} laki-laki, ${profile.siswaPerempuan.trim() || '-'} perempuan)`
        : '';
    siswaParts.push(`Total ${escapeHtml(profile.jumlahSiswa.trim())} siswa${escapeHtml(genderDetail)}`);
  } else {
    siswaParts.push('Peserta didik terdaftar pada Dapodik');
  }
  if (profile.jumlahRombel.trim()) {
    siswaParts.push(`terbagi dalam ${escapeHtml(profile.jumlahRombel.trim())} rombongan belajar`);
  }

  const gtkParts: string[] = [];
  if (profile.jumlahKepala.trim()) gtkParts.push(`Kepala Sekolah ${escapeHtml(profile.jumlahKepala.trim())} orang`);
  if (profile.jumlahGuru.trim()) gtkParts.push(`Guru Kelas/Mapel ${escapeHtml(profile.jumlahGuru.trim())} orang`);
  if (profile.jumlahTendik.trim()) gtkParts.push(`Tendik ${escapeHtml(profile.jumlahTendik.trim())} orang`);
  if (data.gtkTotal > 0) {
    gtkParts.push(`tercatat ${data.gtkTotal} GTK pada sheet Data Pegawai`);
  }

  const sarprasProfileParts = [
    profile.ruangKelas.trim() ? `Ruang Kelas ${escapeHtml(profile.ruangKelas.trim())} ruang` : '',
    profile.ruangPerpus.trim() ? `Perpustakaan ${escapeHtml(profile.ruangPerpus.trim())} ruang` : '',
    profile.ruangUks.trim() ? `Ruang UKS ${escapeHtml(profile.ruangUks.trim())} ruang` : '',
    profile.toiletUnit.trim() ? `Toilet ${escapeHtml(profile.toiletUnit.trim())} unit` : '',
    profile.perangkatTik.trim() ? `Perangkat TIK ${escapeHtml(profile.perangkatTik.trim())} unit` : '',
  ].filter(Boolean);
  const sarprasFullText = [
    sarprasProfileParts.join(', '),
    sarprasSheetNote ? escapeHtml(sarprasSheetNote) : '',
  ]
    .filter(Boolean)
    .join('. ') || 'Kondisi sarana prasarana mengacu pada pencatatan inventaris sekolah & sheet Analisis Sarpras.';

  const wordNs = options.forWord
    ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
    : '';
  const wordHeadMeta = options.forWord
    ? `<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->`
    : '';

  return `<!DOCTYPE html>
<html${wordNs}>
<head>
  <meta charset="utf-8" />
  <title>RKT PBD ${escapeHtml(tahunPelajaran)} - ${escapeHtml(schoolName)}</title>
  ${wordHeadMeta}
  <style type="text/css">
    @page {
      size: A4 portrait;
      margin: 18mm 18mm 18mm 20mm;
    }
    body, table, tr, td, div, p, span {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    @media print {
      body, table, tr, td, div, p, span {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
    }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 11.2pt;
      line-height: 1.48;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .page-break {
      page-break-before: always;
    }
    .sig-wrap {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    h2, h3, h4, h3.sec-title, .keep-with-next {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: avoid !important;
      break-after: avoid !important;
    }
    p, li {
      orphans: 3;
      widows: 3;
    }
    .cover-wrap {
      text-align: center;
      padding-top: 32px;
    }
    .cover-title {
      font-size: 16pt;
      font-weight: bold;
      letter-spacing: 0.4px;
      margin: 0 0 6px 0;
    }
    .cover-sub {
      font-size: 13pt;
      font-weight: bold;
      margin: 0 0 28px 0;
    }
    .cover-school {
      font-size: 14pt;
      font-weight: bold;
      margin: 0 0 6px 0;
    }
    .cover-npsn {
      font-size: 11.5pt;
      font-weight: bold;
      margin: 0 0 42px 0;
    }
    .cover-logo {
      margin: 24px auto 48px auto;
      text-align: center;
    }
    .cover-gov {
      font-size: 12pt;
      font-weight: bold;
      margin: 0 0 4px 0;
    }
    .cover-addr {
      font-size: 10pt;
      color: #374151;
      margin: 10px auto 0 auto;
      line-height: 1.45;
    }
    h2.doc-title {
      text-align: center;
      font-size: 13.5pt;
      font-weight: bold;
      margin: 0 0 16px 0;
      text-transform: uppercase;
    }
    h3.sec-title {
      font-size: 11.5pt;
      font-weight: bold;
      margin: 14px 0 6px 0;
    }
    p.body-p {
      text-align: justify;
      margin: 0 0 10px 0;
    }
    p.indent {
      text-indent: 28px;
    }
    ol.std-list, ul.std-list {
      margin: 4px 0 10px 22px;
      padding-left: 16px;
    }
    ol.std-list li, ul.std-list li {
      margin-bottom: 4px;
      text-align: justify;
    }
    table.plain-table {
      width: 100%;
      border-collapse: collapse;
      border: none;
    }
    table.plain-table td {
      border: none;
      padding: 2px 4px;
      vertical-align: top;
      font-size: 11.2pt;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin-top: 8px;
      margin-bottom: 14px;
      font-size: 9.6pt;
      line-height: 1.38;
    }
    table.data-table tr {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    table.data-table tr.tbl-hdr-row {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: avoid !important;
      break-after: avoid !important;
    }
    table.data-table td {
      border: 1px solid #334155;
      padding: 5px 6px;
      vertical-align: top;
      text-align: left;
    }
    table.data-table td.tbl-hdr-cell {
      background-color: #1e4d6b;
      color: #ffffff;
      font-weight: bold;
      border: 1px solid #0f172a;
      padding: 6px 6px;
      text-align: center;
      vertical-align: middle;
    }
    table.data-table tbody tr:nth-child(odd):not(.tbl-hdr-row) td {
      background-color: #f8fafc;
    }
    .tc {
      text-align: center !important;
    }
    .muted {
      font-size: 8.6pt;
      color: #475569;
    }
  </style>
</head>
<body>

  <!-- HALAMAN 1: SAMPUL -->
  <div class="cover-wrap">
    <p class="cover-title">RENCANA KERJA TAHUNAN (RKT)</p>
    <p class="cover-sub">TAHUN PELAJARAN ${escapeHtml(tahunPelajaran)}</p>

    <p class="cover-school">${escapeHtml(schoolUpper)}</p>
    <p class="cover-npsn">NPSN : ${escapeHtml(npsn)}</p>

    <div class="cover-logo">
      ${logoBlock}
    </div>

    <p class="cover-gov">PEMERINTAH KABUPATEN/KOTA ${escapeHtml(kabupatenClean.toUpperCase())}</p>
    <p class="cover-gov">DINAS PENDIDIKAN</p>
    <p class="cover-addr">
      Alamat : ${escapeHtml(alamatStr)}${contactLine ? `<br/>${contactLine}` : ''}
    </p>
  </div>

  <!-- HALAMAN 2: LEMBAR PENGESAHAN -->
  <div class="page-break">
    <h2 class="doc-title">LEMBAR PENGESAHAN</h2>
    ${renderPengesahanBlock()}
  </div>

  <!-- HALAMAN 3: KATA PENGANTAR -->
  <div class="page-break">
    <h2 class="doc-title">KATA PENGANTAR</h2>
    <p class="body-p indent">
      Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya
      sehingga dokumen Rencana Kerja Tahunan (RKT) ${escapeHtml(schoolName)} Tahun Pelajaran
      ${escapeHtml(tahunPelajaran)} dapat tersusun dengan baik. Dokumen ini merupakan penjabaran
      operasional dari Rencana Kerja Jangka Menengah (RKJM) sekolah yang disusun melalui mekanisme
      Perencanaan Berbasis Data (PBD) berdasarkan hasil Rapor Pendidikan terbaru.
    </p>
    <p class="body-p indent">
      RKT ini memuat sasaran program, kegiatan prioritas, jadwal pelaksanaan, penanggung jawab,
      serta rencana kebutuhan pembiayaan yang akan menjadi acuan dalam penyusunan Rencana Kegiatan
      dan Anggaran Sekolah (RKAS). Kami mengucapkan terima kasih kepada Tim Pengembang Sekolah,
      dewan guru, tenaga kependidikan, Komite Sekolah, serta Pengawas Pembina atas kerja sama dalam
      penyusunan dokumen ini.
    </p>
    <div class="sig-wrap" style="page-break-inside:avoid; break-inside:avoid;">
      <p class="body-p indent">
        Semoga dokumen RKT ini dapat dilaksanakan secara konsisten, akuntabel, dan memberikan dampak
        nyata bagi peningkatan mutu layanan pembelajaran di sekolah.
      </p>
      <table class="plain-table" style="margin-top:22px; page-break-inside:avoid; break-inside:avoid;">
        <tr>
          <td style="width:55%;"></td>
          <td style="width:45%;">
            ${escapeHtml(kotaTitimangsa)}, ${escapeHtml(tanggalIndo)}<br/>
            Penyusun,
            <div style="height:54px;"></div>
            <strong>Tim Pengembang Sekolah</strong>
          </td>
        </tr>
      </table>
    </div>
  </div>

  <!-- HALAMAN 4: BAB I PENDAHULUAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB I<br/>PENDAHULUAN</h2>

    <h3 class="sec-title">A. Latar Belakang</h3>
    <p class="body-p indent">
      Peningkatan mutu pendidikan di satuan pendidikan memerlukan perencanaan yang terarah,
      terukur, dan berbasis pada data kondisi riil sekolah. Rencana Kerja Tahunan (RKT) disusun
      sebagai pedoman kerja selama satu tahun pelajaran untuk menjawab berbagai tantangan mutu
      layanan pendidikan, khususnya pada capaian literasi, numerasi, penguatan karakter, kualitas
      pembelajaran, serta iklim keamanan dan kebinekaan sekolah.
    </p>
    <p class="body-p indent">
      Penyusunan RKT Tahun Pelajaran ${escapeHtml(tahunPelajaran)} mengacu pada prinsip Perencanaan
      Berbasis Data (PBD) melalui tahapan Identifikasi, Refleksi, dan Benahi (IRB) dari capaian
      Rapor Pendidikan satuan pendidikan agar setiap program dan alokasi anggaran tepat sasaran.
    </p>

    <h3 class="sec-title">B. Dasar Hukum</h3>
    <ol class="std-list">
      <li>Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional.</li>
      <li>Peraturan Pemerintah Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan sebagaimana telah diubah dengan Peraturan Pemerintah Nomor 4 Tahun 2022.</li>
      <li>Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi tentang Standar Pengelolaan pada Pendidikan Anak Usia Dini, Jenjang Pendidikan Dasar, dan Jenjang Pendidikan Menengah.</li>
      <li>Peraturan Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi tentang Petunjuk Teknis Pengelolaan Dana Bantuan Operasional Satuan Pendidikan (BOSP).</li>
      <li>Rencana Kerja Jangka Menengah (RKJM) dan hasil Rapor Pendidikan ${escapeHtml(schoolName)}.</li>
    </ol>

    <h3 class="sec-title">C. Tujuan Penyusunan RKT</h3>
    <ol class="std-list">
      <li>Menjadi pedoman operasional bagi kepala sekolah, guru, tenaga kependidikan, dan komite sekolah dalam melaksanakan program selama satu tahun pelajaran.</li>
      <li>Menjamin keterkaitan antara hasil evaluasi Rapor Pendidikan dengan program benahi dan penganggaran dalam RKAS.</li>
      <li>Meningkatkan efektivitas, efisiensi, transparansi, dan akuntabilitas pengelolaan sumber daya sekolah.</li>
      <li>Menjadi tolok ukur keberhasilan pelaksanaan program kerja sekolah pada akhir tahun pelajaran.</li>
    </ol>
  </div>

  <!-- HALAMAN 5: BAB II PROFIL SATUAN PENDIDIKAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB II<br/>PROFIL SATUAN PENDIDIKAN</h2>

    <h3 class="sec-title">A. Identitas Sekolah</h3>
    <table class="plain-table" style="margin-bottom:10px;">
      <tr><td style="width:190px;"><strong>Nama Sekolah</strong></td><td style="width:14px;">:</td><td>${escapeHtml(schoolName)}</td></tr>
      <tr><td><strong>NPSN</strong></td><td>:</td><td>${escapeHtml(npsn)}</td></tr>
      <tr><td><strong>Jenjang / Status</strong></td><td>:</td><td>${escapeHtml(profile.jenjang || 'SD')} / ${escapeHtml(profile.statusSekolah || 'Negeri')}</td></tr>
      <tr><td><strong>Akreditasi</strong></td><td>:</td><td>${escapeHtml(profile.akreditasi.trim() || '-')}</td></tr>
      <tr><td><strong>Alamat Lengkap</strong></td><td>:</td><td>${escapeHtml(alamatLengkapBab2)}</td></tr>
      <tr><td><strong>Kabupaten/Kota &amp; Provinsi</strong></td><td>:</td><td>${escapeHtml(kabupatenRaw || kabupatenClean)}${profile.provinsi.trim() ? `, ${escapeHtml(profile.provinsi.trim())}` : ''}</td></tr>
      <tr><td><strong>Kurikulum yang Digunakan</strong></td><td>:</td><td>${escapeHtml(profile.kurikulum || 'Kurikulum Merdeka / Kurikulum Nasional')}</td></tr>
    </table>

    <h3 class="sec-title">B. Visi, Misi, dan Tujuan Sekolah</h3>
    <p class="body-p" style="margin-bottom:4px;"><strong>1. Visi Sekolah:</strong></p>
    <p class="body-p" style="font-style:italic; padding-left:14px;">"${escapeHtml(profile.visi)}"</p>
    <p class="body-p" style="margin-bottom:4px;"><strong>2. Misi Sekolah:</strong></p>
    <ul class="std-list">
      ${[profile.misi1, profile.misi2, profile.misi3]
        .filter((m) => m.trim() !== '')
        .map((m) => `<li>${escapeHtml(m.trim())}</li>`)
        .join('')}
    </ul>

    <h3 class="sec-title">C. Data Ringkas Peserta Didik, GTK, dan Sarana Prasarana</h3>
    <p class="body-p">
      <strong>1. Data Peserta Didik:</strong> ${siswaParts.join(', ')}.
    </p>
    <p class="body-p">
      <strong>2. Data Pendidik dan Tenaga Kependidikan (GTK):</strong> ${gtkParts.length > 0 ? `${gtkParts.join('; ')}.` : 'Data GTK mengacu pada Dapodik dan Data Pegawai aktif.'}
    </p>
    <p class="body-p">
      <strong>3. Kondisi Sarana Prasarana:</strong> ${sarprasFullText}
    </p>
    ${
      paguBospNum > 0 || totalArkasBudget > 0
        ? `<p class="body-p"><strong>4. Dukungan Anggaran (BOSP &amp; ARKAS):</strong>${paguBospNum > 0 ? ` Pagu Penerimaan BOSP sebesar <strong>${escapeHtml(formatRupiahIndo(paguBospNum))}</strong>` : ''}${totalArkasBudget > 0 ? `${paguBospNum > 0 ? ' dengan total rencana belanja RKAS/ARKAS' : ' Total rencana belanja RKAS/ARKAS'} sebesar <strong>${escapeHtml(formatRupiahIndo(totalArkasBudget))}</strong>` : ''}.</p>`
        : ''
    }
  </div>

  <!-- HALAMAN 6: BAB III A ANALISIS IRB -->
  <div class="page-break">
    <h2 class="doc-title">BAB III<br/>RENCANA KERJA TAHUNAN (BERBASIS DATA)</h2>

    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title">A. Analisis Identifikasi, Refleksi, dan Benahi (IRB) Rapor Pendidikan</h3>
      <p class="body-p indent">
        Berdasarkan hasil analisis Rapor Pendidikan, satuan pendidikan menetapkan indikator prioritas
        yang perlu ditingkatkan beserta akar masalah dan program benahi untuk Tahun Pelajaran
        ${escapeHtml(tahunPelajaran)} sebagaimana tercantum pada tabel berikut.
      </p>
    </div>

    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:6%;">No</td>
          <td class="tbl-hdr-cell" style="width:19%;">Indikator Prioritas<br/>(Identifikasi)</td>
          <td class="tbl-hdr-cell" style="width:23%;">Akar Masalah<br/>(Refleksi)</td>
          <td class="tbl-hdr-cell" style="width:31%;">Program / Kegiatan<br/>(Benahi)</td>
          <td class="tbl-hdr-cell" style="width:21%;">Sasaran &amp; Target<br/>Capaian</td>
        </tr>
        ${irbRowsHtml}
      </tbody>
    </table>
  </div>

  <!-- HALAMAN 7: BAB III B MATRIKS RKT & BAB IV PENUTUP -->
  <div class="page-break">
    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title" style="margin-top:0;">B. Matriks Rencana Kerja Tahunan (RKT) dan Jadwal Pelaksanaan</h3>
      <p class="body-p indent">
        Rincian program kerja, penanggung jawab, jadwal pelaksanaan (Semester 1: Juli–Desember;
        Semester 2: Januari–Juni), serta rencana sumber pembiayaan dijabarkan pada matriks berikut:
      </p>
    </div>

    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:6%;">No</td>
          <td class="tbl-hdr-cell" style="width:17%;">Standar / Bidang</td>
          <td class="tbl-hdr-cell" style="width:33%;">Program &amp; Uraian Kegiatan</td>
          <td class="tbl-hdr-cell" style="width:15%;">Waktu<br/>Pelaksanaan</td>
          <td class="tbl-hdr-cell" style="width:17%;">Penanggung<br/>Jawab</td>
          <td class="tbl-hdr-cell" style="width:12%;">Sumber<br/>Dana</td>
        </tr>
        ${matrixRowsHtml}
      </tbody>
    </table>

    <h2 class="doc-title" style="margin-top:22px;">BAB IV<br/>PENUTUP</h2>

    <h3 class="sec-title">A. Evaluasi dan Tindak Lanjut</h3>
    <p class="body-p indent">
      Pelaksanaan Rencana Kerja Tahunan (RKT) ini dipantau dan dievaluasi secara berkala setiap
      akhir semester melalui rapat evaluasi dewan guru bersama Komite Sekolah. Hasil evaluasi
      digunakan sebagai bahan perbaikan pelaksanaan program pada semester berikutnya serta menjadi
      masukan penyusunan RKT tahun pelajaran mendatang.
    </p>

    <h3 class="sec-title">B. Kesimpulan</h3>
    <p class="body-p indent">
      Keberhasilan pencapaian seluruh program dalam RKT Tahun Pelajaran ${escapeHtml(tahunPelajaran)}
      sangat bergantung pada komitmen, sinergi, dan tanggung jawab bersama antara kepala sekolah,
      pendidik, tenaga kependidikan, peserta didik, orang tua, serta pemangku kepentingan terkait
      di lingkungan ${escapeHtml(schoolName)} pada tahun anggaran ${escapeHtml(tahunPendek)}/${escapeHtml(String(Number(tahunPendek) + 1 || '2027'))}.
    </p>
  </div>

  <!-- HALAMAN 8: PENETAPAN & PENGESAHAN AKHIR -->
  <div class="page-break">
    ${renderPengesahanBlock()}
  </div>

</body>
</html>`
    .replace(/<td class="tbl-hdr-cell"/gi, '<td bgcolor="#1e4d6b" class="tbl-hdr-cell"')
    .replace(/style="width:([^"]*);"/gi, (m, w) => (m ? `style="width:${w};"` : m));
}
