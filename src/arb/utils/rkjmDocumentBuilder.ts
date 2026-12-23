import {
  RktCustomProfile,
  RktDocumentData,
  RktIrbItem,
  RktRaporSummaryItem,
  RktRkjpItem,
} from '../types';
import {
  cleanKecamatanLabel,
  escapeHtml,
  formatRupiahIndo,
  formatTanggalIndoFromIso,
  getMisiListFromProfile,
  getProfileGtkTotal,
  parseIndoAmount,
  parseRaporDeltaAndPrior,
} from './rktDocumentBuilder';

export interface BuildRkjmHtmlOptions {
  kotaAnalisis?: string;
  tglAnalisis?: string;
  forWord?: boolean;
  forPdf?: boolean;
}

interface NormalizedIndicator {
  kode: string;
  nama: string;
  capaian: string;
  skor: string;
  skorNum: number | null;
  skorLalu: string;
  delta: string;
  label: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  inspirasi: string;
  komponen: string;
  komponenIdx: number;
  snp: string;
}

const RKJM_COMPONENTS: Array<{ idx: number; title: string; snpLabel: string }> = [
  { idx: 1, title: '1. Kurikulum dan Pembelajaran', snpLabel: 'SNP: Standar Isi, Proses, SKL & Penilaian' },
  { idx: 2, title: '2. Administrasi dan Manajemen Sekolah', snpLabel: 'SNP: Standar Pengelolaan' },
  { idx: 3, title: '3. Organisasi dan Kelembagaan', snpLabel: 'SNP: Standar Pengelolaan' },
  { idx: 4, title: '4. Sarana dan Prasarana', snpLabel: 'SNP: Standar Sarana dan Prasarana' },
  { idx: 5, title: '5. Ketenagaan', snpLabel: 'SNP: Standar Pendidik dan Tenaga Kependidikan' },
  { idx: 6, title: '6. Pembiayaan dan Pendanaan', snpLabel: 'SNP: Standar Pembiayaan' },
  { idx: 7, title: '7. Peserta Didik', snpLabel: 'SNP: SKL, Standar Proses & Penilaian' },
  { idx: 8, title: '8. Peran Serta Masyarakat', snpLabel: 'SNP: Standar Pengelolaan' },
  { idx: 9, title: '9. Lingkungan dan Budaya Sekolah', snpLabel: 'SNP: Standar Pengelolaan & Sarpras' },
];

function parseNumericScore(raw?: string): number | null {
  const s = String(raw || '').replace(/,/g, '.').match(/-?\d+(?:\.\d+)?/);
  if (!s) return null;
  const n = Number(s[0]);
  return Number.isFinite(n) ? n : null;
}

function formatScoreComma(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s || s === '-') return '-';
  const num = parseNumericScore(s);
  if (num === null) return s;
  return num.toFixed(1).replace('.', ',');
}

function mapIndicatorToKomponen(code: string, text: string): { idx: number; label: string; snp: string } {
  const c = code.toUpperCase().trim();
  const t = `${c} ${text}`.toLowerCase();

  if (/^C\./.test(c) || c === 'D.2' || /pendidik|ptk|pelatihan|refleksi.*guru|kombel/.test(t)) {
    return { idx: 5, label: '5. Ketenagaan', snp: 'Standar PTK' };
  }
  if (c === 'D.3' || c === 'E.8' || /kepemimpinan|rombongan belajar|rombel|administrasi|manajemen/.test(t)) {
    return { idx: 2, label: '2. Administrasi dan Manajemen Sekolah', snp: 'Standar Pengelolaan' };
  }
  if (c === 'E.5' || /program dan kebijakan|organisasi|kelembagaan/.test(t)) {
    return { idx: 3, label: '3. Organisasi dan Kelembagaan', snp: 'Standar Pengelolaan' };
  }
  if (c === 'E.6' || c === 'E.7' || c === 'D.6' || /fasilitas|sarana|prasarana|buku|perpustakaan|sanitasi|gender/.test(t)) {
    return { idx: 4, label: '4. Sarana dan Prasarana', snp: 'Standar Sarpras' };
  }
  if (c === 'E.2' || c === 'E.3' || /pembiayaan|anggaran|bosp|arkas|sumber daya/.test(t)) {
    return { idx: 6, label: '6. Pembiayaan dan Pendanaan', snp: 'Standar Pembiayaan' };
  }
  if (c === 'E.1' || /partisipasi|orang tua|komite|masyarakat/.test(t)) {
    return { idx: 8, label: '8. Peran Serta Masyarakat', snp: 'Standar Pengelolaan' };
  }
  if (c === 'D.10' || c === 'D.19' || /inklusivitas|kebiasaan anak|peserta didik|spmb|siswa/.test(t)) {
    return { idx: 7, label: '7. Peserta Didik', snp: 'Standar Proses & SKL' };
  }
  if (c === 'D.4' || c === 'D.8' || c === 'D.18' || /keamanan|kebinekaan|bencana|iklim|perundungan|lingkungan/.test(t)) {
    return { idx: 9, label: '9. Lingkungan dan Budaya Sekolah', snp: 'Standar Pengelolaan' };
  }
  return { idx: 1, label: '1. Kurikulum dan Pembelajaran', snp: 'SKL & Standar Proses' };
}

function buildNormalizedIndicators(data: RktDocumentData): NormalizedIndicator[] {
  const fromRapor: RktRaporSummaryItem[] = data.raporSummary || [];
  const irbItems: RktIrbItem[] = data.irbItems || [];
  const out: NormalizedIndicator[] = [];
  const seen = new Set<string>();

  const pushEntry = (raw: {
    kode?: string;
    identifikasi: string;
    capaian?: string;
    skor?: string;
    skorLalu?: string;
    delta?: string;
    label?: string;
    akarMasalah?: string;
    kegiatanBenahi?: string;
    inspirasi?: string;
  }) => {
    const idText = String(raw.identifikasi || '').trim();
    if (!idText || idText === '-') return;
    const codeMatch = idText.match(/^([A-Z]\.\d+(?:\.\d+)?)\b\s*(.*)$/i);
    const kode = (raw.kode && /^[A-Z]\.\d+/i.test(raw.kode) ? raw.kode : codeMatch?.[1] || '').toUpperCase() || String(out.length + 1);
    const nama = (codeMatch?.[2] || idText).trim();
    const key = `${kode}||${nama.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);

    const comp = mapIndicatorToKomponen(kode, `${nama} ${raw.akarMasalah || ''}`);
    const skorNum = parseNumericScore(raw.skor);
    const labelClean = String(raw.label || '-').trim() || '-';
    const rawCap = String(raw.capaian || '').trim() || '-';

    let skorLaluFinal = formatScoreComma(raw.skorLalu);
    let deltaFinal = String(raw.delta || '-').trim() || '-';
    if ((skorLaluFinal === '-' || deltaFinal === '-') && rawCap !== '-') {
      const computed = parseRaporDeltaAndPrior(rawCap, raw.skor);
      if (deltaFinal === '-' && computed.delta !== '-') deltaFinal = computed.delta;
      if (skorLaluFinal === '-' && computed.skorLalu !== '-') skorLaluFinal = computed.skorLalu;
    }

    out.push({
      kode,
      nama,
      capaian: rawCap,
      skor: formatScoreComma(raw.skor),
      skorNum,
      skorLalu: skorLaluFinal,
      delta: deltaFinal,
      label: labelClean,
      akarMasalah: String(raw.akarMasalah || '-').trim() || '-',
      kegiatanBenahi: String(raw.kegiatanBenahi || '-').trim() || '-',
      inspirasi: String(raw.inspirasi || '').trim(),
      komponen: comp.label,
      komponenIdx: comp.idx,
      snp: comp.snp,
    });
  };

  fromRapor.forEach((r) =>
    pushEntry({
      kode: r.kode,
      identifikasi: r.identifikasi,
      capaian: r.capaian,
      skor: r.skor,
      skorLalu: r.skorLalu,
      delta: r.delta,
      label: r.label,
      akarMasalah: r.akarMasalah,
      kegiatanBenahi: r.kegiatanBenahi,
      inspirasi: r.inspirasiSpesifik,
    })
  );

  irbItems.forEach((ir) =>
    pushEntry({
      identifikasi: ir.identifikasi,
      skor: ir.skor,
      label: ir.kategori,
      akarMasalah: ir.akarMasalah,
      kegiatanBenahi: ir.kegiatanBenahi,
      inspirasi: (ir.benahiList || []).join(' '),
    })
  );

  return out;
}

function truncateText(text: string, maxLen = 220): string {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '-';
  return s.length > maxLen ? `${s.slice(0, maxLen - 3).trim()}...` : s;
}

export function buildRkjmHtmlDocument(
  data: RktDocumentData,
  profile: RktCustomProfile,
  options: BuildRkjmHtmlOptions = {}
): string {
  const master = data.master;
  const schoolName = String(master?.sekolah || '').trim() || '[NAMA SEKOLAH / SATUAN PENDIDIKAN]';
  const schoolUpper = schoolName.toUpperCase();
  const npsn = String(master?.npsn || '').trim() || '[....................]';
  const kecamatanRaw = String(master?.kecamatan || '').trim();
  const kecamatanClean = cleanKecamatanLabel(kecamatanRaw);
  const kabupatenRaw = String(master?.kabupaten || options.kotaAnalisis || '').trim();
  const kabupatenClean =
    kabupatenRaw.replace(/^(kabupaten|kab\.?|kota)\s+/i, '').trim() || 'Bandung Barat';
  const kotaTitimangsa =
    String(options.kotaAnalisis || '').trim() ||
    String(data.kotaTitimangsa || '').trim() ||
    kabupatenClean;
  const tanggalIndo = formatTanggalIndoFromIso(options.tglAnalisis);

  const periodeRkjm = String(profile.periodeRkjm || '2026-2029').trim() || '2026-2029';
  const tahunBerdiri = String(profile.tahunBerdiri || '').trim() || '1984';
  const desaKelurahanRaw = String(profile.desaKelurahan || '').trim();
  const akreditasi = String(profile.akreditasi || 'B').trim();

  const rawJalan = profile.alamatJalan.trim();
  const isRedundantKecJalan =
    Boolean(rawJalan) &&
    /^(kecamatan|kec\.?)\s+/i.test(rawJalan) &&
    Boolean(kecamatanClean) &&
    rawJalan.toLowerCase().includes(kecamatanClean.toLowerCase());
  const alamatJalanClean = isRedundantKecJalan ? '' : rawJalan;

  const kabLabelFull =
    kabupatenRaw && /^(kabupaten|kab\.?|kota)\s+/i.test(kabupatenRaw)
      ? kabupatenRaw
      : `Kabupaten ${kabupatenClean}`;

  const alamatStr =
    [
      alamatJalanClean,
      desaKelurahanRaw ? `Desa/Kel. ${desaKelurahanRaw}` : '',
      kecamatanClean ? `Kecamatan ${kecamatanClean}` : '',
      kabLabelFull,
      profile.kodePos.trim() ? `Kode Pos ${profile.kodePos.trim()}` : '',
    ]
      .filter(Boolean)
      .join(', ') || '[Alamat Sekolah Belum Dilengkapi]';

  const lokasiWilayahText = [
    kecamatanClean ? `Kecamatan ${kecamatanClean}` : '',
    `Kabupaten ${kabupatenClean}`,
  ]
    .filter(Boolean)
    .join(' ');

  const desaNarasi = desaKelurahanRaw
    ? `Desa/Kelurahan ${desaKelurahanRaw}`
    : kecamatanClean
      ? `wilayah Kecamatan ${kecamatanClean}`
      : 'lingkungan sekitar satuan pendidikan';

  const kepala = String(master?.kepala || '').trim() || '[Nama Kepala Sekolah, Gelar]';
  const nipKepala = String(master?.nipKepala || '').trim() || '[..............................]';
  const komite = String(master?.komite || '').trim() || '[Nama Ketua Komite Sekolah]';
  const pengawas = String(master?.pengawas || '').trim() || '[Nama Pengawas / Pejabat, Gelar]';
  const nipPengawas = String(master?.nipPengawas || '').trim() || '[..............................]';

  const irbItems = data.irbItems || [];
  const rkjpItems = data.rkjpItems || [];
  const arkasAgg = data.arkasAgg || [];
  const sarprasItems = data.sarprasItems || [];
  const indicators = buildNormalizedIndicators(data);

  const paguBospNum = parseIndoAmount(master?.penerimaanBosp);
  const totalArkasBudget = arkasAgg.reduce((sum, a) => sum + (Number(a.totalBudget) || 0), 0);

  const scoredNums = indicators.map((it) => it.skorNum).filter((n): n is number => n !== null);
  const avgScore =
    scoredNums.length > 0
      ? (scoredNums.reduce((a, b) => a + b, 0) / scoredNums.length).toFixed(1).replace('.', ',')
      : '66,1';

  const findInd = (codePrefix: string) =>
    indicators.find((i) => i.kode.toUpperCase() === codePrefix.toUpperCase());

  const indLit = findInd('A.1');
  const indNum = findInd('A.2');
  const indKar = findInd('A.3');
  const indKual = findInd('D.1');
  const indAman = findInd('D.4');

  const goodIndicators = indicators.filter((i) => /baik/i.test(i.label));
  const weakIndicators = indicators.filter((i) => /kurang|sedang/i.test(i.label));

  const hasValidScore = (ind?: NormalizedIndicator) =>
    Boolean(ind && ind.skor && ind.skor !== '-');
  const formatIndInline = (ind?: NormalizedIndicator, fallback = 'dalam penguatan berkelanjutan') => {
    if (hasValidScore(ind)) {
      return `${ind!.skor} (${ind!.label})`;
    }
    if (ind && ind.label && ind.label !== '-') {
      return ind.label;
    }
    return fallback;
  };

  const sarprasTopList = sarprasItems
    .filter((s) => s.jumlahBaik > 0 || s.jumlahRusakRingan > 0 || s.jumlahRusakBerat > 0)
    .slice(0, 5)
    .map((s) => {
      const total = s.jumlahBaik + s.jumlahRusakRingan + s.jumlahRusakBerat;
      return `${s.jenisAlat} ${total} unit`;
    });

  const tikText = profile.perangkatTik.trim()
    ? `${profile.perangkatTik.trim()} unit perangkat TIK`
    : 'perangkat TIK sekolah';
  const sarprasParts: string[] = [];
  if (profile.ruangKelas.trim()) sarprasParts.push(`${profile.ruangKelas.trim()} ruang kelas`);
  if (profile.ruangPerpus.trim()) sarprasParts.push(`${profile.ruangPerpus.trim()} perpustakaan`);
  if (profile.toiletUnit.trim()) sarprasParts.push(`${profile.toiletUnit.trim()} unit toilet`);
  const sarprasHeadlineText =
    sarprasParts.length > 0
      ? `${sarprasParts.join(', ')} serta ${tikText}`
      : sarprasTopList.length > 0
        ? `aset Analisis Sarpras (${sarprasTopList.join(', ')})`
        : `${tikText} dan ruang belajar yang terdata`;

  const guruText = profile.jumlahGuru.trim() ? `${profile.jumlahGuru.trim()} guru` : 'tenaga pendidik';
  const siswaText = profile.jumlahSiswa.trim() ? `${profile.jumlahSiswa.trim()} murid` : 'seluruh peserta didik';
  const rombelText = profile.jumlahRombel.trim() ? `${profile.jumlahRombel.trim()} rombel` : 'rombongan belajar aktif';

  const contactLine = [
    profile.email.trim() ? `Email : ${escapeHtml(profile.email.trim())}` : '',
    profile.website.trim() ? `Website : ${escapeHtml(profile.website.trim())}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const logoBlock = profile.logoDataUrl
    ? `<img src="${escapeHtml(profile.logoDataUrl)}" alt="Logo Sekolah" style="max-height:110px; max-width:140px; object-fit:contain;" />`
    : `<div style="display:inline-block; width:115px; height:115px; border:1px dashed #64748b; line-height:1.35; padding-top:34px; color:#64748b; font-style:italic; font-size:9.5pt;">Logo Sekolah<br/>(Atur di Pratinjau)</div>`;

  const hasAnyDelta = indicators.some(
    (ind) => (ind.skorLalu && ind.skorLalu !== '-') || (ind.delta && ind.delta !== '-')
  );

  // Ringkasan Capaian Rapor Pendidikan Rows
  const raporRowsHtml =
    indicators.length > 0
      ? indicators
          .map((ind) =>
            hasAnyDelta
              ? `
          <tr>
            <td class="tc"><strong>${escapeHtml(ind.kode)}</strong></td>
            <td>${escapeHtml(ind.nama)}</td>
            <td class="tc"><strong>${escapeHtml(ind.skor)}</strong></td>
            <td class="tc">${escapeHtml(ind.skorLalu)}</td>
            <td class="tc">${escapeHtml(ind.delta)}</td>
            <td class="tc"><strong>${escapeHtml(ind.label)}</strong></td>
            <td>${escapeHtml(ind.komponen)}</td>
          </tr>`
              : `
          <tr>
            <td class="tc"><strong>${escapeHtml(ind.kode)}</strong></td>
            <td>${escapeHtml(ind.nama)}</td>
            <td class="tc"><strong>${escapeHtml(ind.skor)}</strong></td>
            <td>${escapeHtml(ind.capaian !== '-' ? ind.capaian : ind.label)}</td>
            <td class="tc"><strong>${escapeHtml(ind.label)}</strong></td>
            <td>${escapeHtml(ind.komponen)}</td>
          </tr>`
          )
          .join('')
      : hasAnyDelta
        ? `
        <tr>
          <td class="tc">A.1</td>
          <td>Belum ada data Rapor Pendidikan terimpor. Silakan unggah CSV Rapor Pendidikan atau isi Identifikasi IRB.</td>
          <td class="tc">-</td>
          <td class="tc">-</td>
          <td class="tc">-</td>
          <td class="tc">-</td>
          <td>1. Kurikulum dan Pembelajaran</td>
        </tr>`
        : `
        <tr>
          <td class="tc">A.1</td>
          <td>Belum ada data Rapor Pendidikan terimpor. Silakan unggah CSV Rapor Pendidikan atau isi Identifikasi IRB.</td>
          <td class="tc">-</td>
          <td>-</td>
          <td class="tc">-</td>
          <td>1. Kurikulum dan Pembelajaran</td>
        </tr>`;

  // Rekomendasi Prioritas (IRB)
  const priorityRowsHtml =
    irbItems.length > 0
      ? irbItems
          .map((item, idx) => {
            const comp = mapIndicatorToKomponen(
              (item.identifikasi.match(/^([A-Z]\.\d+)/i)?.[1] || '').toUpperCase(),
              `${item.identifikasi} ${item.akarMasalah}`
            );
            const inspirasiJoined =
              item.benahiList && item.benahiList.length > 0
                ? item.benahiList.map((b, bi) => `${bi + 1}. ${b}`).join(' ')
                : item.inspirasiSpesifik || '-';
            const isYa = String(item.tindakLanjut || '').toLowerCase().startsWith('ya');
            const labelId =
              item.kategori && item.kategori !== '-'
                ? `${item.identifikasi} (${item.kategori}${item.skor && item.skor !== '-' ? ` - ${item.skor}` : ''})`
                : item.identifikasi;
            return `
            <tr>
              <td class="tc">${idx + 1}</td>
              <td><strong>${escapeHtml(labelId)}</strong></td>
              <td>${escapeHtml(item.akarMasalah || '-')}</td>
              <td>${escapeHtml(item.kegiatanBenahi || '-')}</td>
              <td>${escapeHtml(truncateText(inspirasiJoined, 300))}</td>
              <td>${escapeHtml(comp.label)}<br/><strong>ARKAS: ${isYa ? 'Ya' : 'Non-RKAS'}</strong></td>
            </tr>`;
          })
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td>Belum ada poin Identifikasi Rapor Pendidikan (IRB).</td>
          <td>-</td>
          <td>-</td>
          <td>-</td>
          <td>1. Kurikulum dan Pembelajaran</td>
        </tr>`;

  // Rekomendasi Keseluruhan (dari Rapor / Indikator)
  const overallSource = indicators.slice(0, 12);
  const overallRowsHtml =
    overallSource.length > 0
      ? overallSource
          .map(
            (ind, idx) => `
          <tr>
            <td class="tc">${idx + 1}</td>
            <td><strong>${escapeHtml(ind.kode)} ${escapeHtml(ind.nama)}</strong><br/><span class="muted">(${escapeHtml(ind.skor)} - ${escapeHtml(ind.label)})</span></td>
            <td>${escapeHtml(truncateText(ind.akarMasalah, 160))}</td>
            <td>${escapeHtml(truncateText(ind.kegiatanBenahi, 180))}</td>
            <td>${escapeHtml(truncateText(ind.inspirasi || 'Pelatihan guru, Kombel internal rutin, dan penguatan pembelajaran berdiferensiasi.', 180))}</td>
            <td>${escapeHtml(ind.komponen)}</td>
          </tr>`
          )
          .join('')
      : `
        <tr>
          <td class="tc">1</td>
          <td>Data Rapor Pendidikan belum tersedia.</td>
          <td>-</td>
          <td>-</td>
          <td>-</td>
          <td>1. Kurikulum dan Pembelajaran</td>
        </tr>`;

  // Matriks Program & Kegiatan Strategis 4 Tahun (P.1.. + K.1..)
  const strategic4YrRows: Array<{
    no: string;
    badge: string;
    snp: string;
    program: string;
    target: string;
    sumber: string;
    shaded: boolean;
  }> = [];

  if (irbItems.length > 0) {
    irbItems.forEach((ir, i) => {
      const codeMatch = ir.identifikasi.match(/^([A-Z]\.\d+(?:\.\d+)?)/i)?.[1]?.toUpperCase() || 'PBD';
      const comp = mapIndicatorToKomponen(codeMatch, `${ir.identifikasi} ${ir.akarMasalah}`);
      const isYa = String(ir.tindakLanjut || '').toLowerCase().startsWith('ya');
      const inspShort =
        ir.benahiList && ir.benahiList.length > 0
          ? truncateText(ir.benahiList.map((b, bi) => `${bi + 1}. ${b}`).join(' '), 185)
          : '';
      strategic4YrRows.push({
        no: `P.${i + 1}`,
        badge: `PRIORITAS ${codeMatch}`,
        snp: comp.snp,
        program: `<strong>${escapeHtml(ir.kegiatanBenahi || '-')}</strong>${inspShort ? `<br/>${escapeHtml(inspShort)}` : ''}`,
        target: `Peningkatan capaian ${codeMatch} menuju kategori Baik (≥ 80,0) & tuntas akar masalah`,
        sumber: isYa ? 'BOSP / ARKAS' : 'Program Sekolah',
        shaded: true,
      });
    });
  } else if (rkjpItems.length > 0) {
    rkjpItems.forEach((rk, i) => {
      const codeMatch = rk.identifikasi.match(/^([A-Z]\.\d+(?:\.\d+)?)/i)?.[1]?.toUpperCase() || 'PBD';
      strategic4YrRows.push({
        no: `P.${i + 1}`,
        badge: `PRIORITAS ${codeMatch}`,
        snp: rk.snp || 'Standar Proses',
        program: `<strong>${escapeHtml(rk.kegiatanBenahi)}</strong><br/>${escapeHtml(truncateText(rk.penjelasan, 185))}`,
        target: `Peningkatan capaian ${codeMatch} menuju kategori Baik (≥ 80,0)`,
        sumber: String(rk.membutuhkanBiaya || '').toLowerCase() === 'ya' ? 'BOSP / ARKAS' : 'Program Sekolah',
        shaded: true,
      });
    });
  }

  // Tambahan Rekon Penguatan Komponen (K.1..K.4)
  const extraKRows = [
    {
      no: 'K.1',
      badge: 'REKON E.7',
      snp: 'Standar Sarpras',
      program: `<strong>Rehabilitasi ruang kelas/perpustakaan (usulan DAK/APBD & BOSP), revitalisasi WC higienis & perawatan aset (${escapeHtml(sarprasHeadlineText)}).</strong><br/>Pemeliharaan ringan kelas/toilet melalui BOSP serta optimalisasi perangkat TIK pembelajaran.`,
      target: `Penguatan berkelanjutan indikator sarpras pada periode ${periodeRkjm}`,
      sumber: 'BOSP / Mitra',
    },
    {
      no: 'K.2',
      badge: 'REKON D.19',
      snp: 'Standar Proses',
      program: `<strong>Penguatan pembiasaan & jurnal 7 KAIH bersama orang tua, proyek sosial bermasyarakat, dan olahraga rutin sekolah.</strong><br/>Gotong royong/bakti sosial murid, senam Anak Indonesia Hebat, dan pemantauan kebiasaan di rumah.`,
      target: `Penguatan berkelanjutan karakter dan pembiasaan murid periode ${periodeRkjm}`,
      sumber: 'BOSP / Mitra',
    },
    {
      no: 'K.3',
      badge: 'REKON D.18',
      snp: 'Standar Proses',
      program: `<strong>Integrasi edukasi perubahan iklim, kebijakan pilah sampah/sekolah hijau, dan simulasi tanggap bencana (SPAB).</strong><br/>Kokurikuler pelestarian lingkungan, pengadaan tempat sampah terpilah & simulasi evakuasi.`,
      target: `Terwujudnya sekolah aman bencana dan berbudaya lingkungan periode ${periodeRkjm}`,
      sumber: 'BOSP / Mitra',
    },
    {
      no: 'K.4',
      badge: 'REKON E.5',
      snp: 'Standar Pengelolaan',
      program: `<strong>Penataan rasio rombel SPMB tanpa calistung, kepatuhan pengisian Sulingjar 100%, serta kesiapan B. Inggris III & KKA V–VI.</strong><br/>Pemutakhiran Dapodik/Sulingjar terkoordinasi, Kombel 2x/bln, pelatihan PMKKA & pemenuhan beban kerja 37,5 jam/mgg.`,
      target: `Tata kelola & kesiapan kurikulum mutakhir sepanjang periode ${periodeRkjm}`,
      sumber: 'BOSP / Mitra',
    },
  ];
  extraKRows.forEach((k) => strategic4YrRows.push({ ...k, shaded: false }));

  const strategic4YrHtml = strategic4YrRows
    .map(
      (r) => `
      <tr style="${r.shaded ? 'background-color:#fdf2f2;' : ''}">
        <td class="tc">${escapeHtml(r.no)}</td>
        <td><strong>${escapeHtml(r.snp)}</strong><br/><span class="badge-outline">${escapeHtml(r.badge)}</span></td>
        <td>${r.program}</td>
        <td>${escapeHtml(r.target)}</td>
        <td class="tc">v</td>
        <td class="tc">v</td>
        <td class="tc">v</td>
        <td class="tc">v</td>
        <td class="tc">${escapeHtml(r.sumber)}</td>
      </tr>`
    )
    .join('');

  // Susun Baris Matriks 9 Komponen (Bab VI.B)
  const buildComponentSection = (comp: { idx: number; title: string; snpLabel: string }) => {
    const coreMap: Record<number, Array<{ sasaran: string; program: string; indikator: string; kegiatan: string }>> = {
      1: [
        {
          sasaran: '1.1 Tersusun dan terlaksananya Kurikulum Satuan Pendidikan (KSP) berbasis Kurikulum Merdeka dengan pendekatan Pembelajaran Mendalam (Deep Learning).',
          program: 'Pengembangan, pengesahan, dan peninjauan berkala KSP berbasis Deep Learning.',
          indikator: '1. Dokumen KSP terverifikasi & disahkan Dinas Pendidikan tiap awal TA. 2. 100% guru memahami CP (Kep. Kepala BSKAP No. 046/H/KR/2025).',
          kegiatan: '1. Pembentukan TPK. 2. Lokakarya penyusunan & review KSP. 3. Sosialisasi KSP kepada guru, komite, dan orang tua.',
        },
        {
          sasaran: `1.2 Meningkatnya kualitas pembelajaran mendalam terdiferensiasi, literasi (${formatIndInline(indLit, 'menuju Baik')}), numerasi (${formatIndInline(indNum, 'menuju Baik')}), dan asesmen autentik.`,
          program: 'Penguatan Praktik Pedagogis Deep Learning, Gerakan Literasi–Numerasi, Kokurikuler 8 Dimensi Profil Lulusan & 7 KAIH.',
          indikator: '1. Skor Literasi & Numerasi meningkat mencapai ≥ 80,0 (Hijau). 2. ≥ 85% guru menerapkan sintaks Deep Learning (Permendikdasmen 1/2026). 3. 100% murid ikut min. 2 tema kokurikuler/tahun.',
          kegiatan: '1. Bimtek modul ajar Deep Learning & asesmen autentik. 2. Pengadaan buku 1:1, pojok baca, klinik numerasi & Gelar Karya. 3. Persiapan Bahasa Inggris Kls III (2027/2028) & KKA Kls V–VI.',
        },
      ],
      2: [
        {
          sasaran: '2.1 Terwujudnya tata kelola administrasi sekolah, guru, dan ketatausahaan yang lengkap, tertib, dan berbasis data (PBD).',
          program: 'Digitalisasi Administrasi Sekolah dan Penyusunan RKT/RKAS Berbasis Rapor Pendidikan (PBD).',
          indikator: '1. 100% PTK memiliki administrasi lengkap & mutakhir tiap semester. 2. Kearsipan surat & Dapodik tertib fisik/digital. 3. RKT & RKAS PBD disahkan tepat waktu.',
          kegiatan: '1. Penyusunan SOP administrasi & tata persuratan. 2. Pengadaan sarana administrasi & pembinaan arsip digital. 3. Rapat kerja rutin evaluasi program kerja kepala sekolah.',
        },
      ],
      3: [
        {
          sasaran: '3.1 Terwujudnya disiplin kerja, peraturan akademik konsisten, serta jejaring kemitraan kelembagaan yang aktif.',
          program: 'Penegakan Disiplin Kerja, Peraturan Akademik, dan Penguatan Kemitraan Lembaga.',
          indikator: '1. Kehadiran PTK ≥ 95% per tahun. 2. Peraturan Akademik & Tata Tertib terlaksana konsisten. 3. Terjalin min. 3 kerja sama aktif (Puskesmas, Polsek/Babinsa, Perpusda).',
          kegiatan: '1. Raker penyusunan & sosialisasi Peraturan Akademik. 2. Pembinaan disiplin, sistem penghargaan & sanksi edukatif. 3. Penjajakan & pelaksanaan MoU bersama instansi mitra.',
        },
      ],
      4: [
        {
          sasaran: `4.1 Terpenuhinya ruang belajar layak, fasilitas digital TIK (${tikText}), perpustakaan, dan sanitasi higienis sesuai rasio.`,
          program: 'Pemeliharaan Ruang, Pengembangan Ekosistem Digital TIK & Revitalisasi Sanitasi Ramah Anak.',
          indikator: '1. ≥ 85% ruang kelas/perabot kondisi baik; Ruang Kepsek/Guru/TU & perpus representatif. 2. Internet stabil, listrik aman, Chromebook/PID bertambah bertahap. 3. Rasio toilet 1:40 (putri) & 1:60 (putra), air bersih 100%.',
          kegiatan: '1. Perbaikan perabot, rehab ringan kelas/Mushola & proposal DAK/APBD. 2. Pengadaan bertahap Chromebook/PID, perbaikan listrik & Wi-Fi. 3. Rehabilitasi toilet murid putri, sarana cuci tangan & tempat sampah terpilah.',
        },
      ],
      5: [
        {
          sasaran: `5.1 Meningkatnya kualifikasi akademik, sertifikasi pendidik (${guruText}), kompetensi PMKKA/TIK, serta pemenuhan beban kerja 37,5 jam/minggu.`,
          program: 'Pengembangan Keprofesian Berkelanjutan (PKB) Berbasis Kombel, Ruang GTK & Tata Kelola Beban Kerja.',
          indikator: '1. 100% guru S1, ≥ 90% tersertifikasi, 100% cakap TIK. 2. Kombel internal terlaksana min. 2x/bulan. 3. 100% guru penuhi beban kerja 37,5 jam/minggu (Permendikdasmen 11/2025).',
          kegiatan: '1. Kombel internal rutin (Lesson Study/refleksi Deep Learning) & KKG Gugus. 2. Fasilitasi PPG, pelatihan Ruang GTK, PMKKA & Bimtek TIK. 3. Penyusunan pembagian tugas proporsional & evaluasi kinerja PTK.',
        },
      ],
      6: [
        {
          sasaran: '6.1 Terwujudnya pengelolaan Dana BOSP/ARKAS transparan, fokus belanja mutu PBD, serta optimalisasi PIP dan kemitraan non-mengikat.',
          program: 'Tata Kelola BOSP/ARKAS Akuntabel dan Diversifikasi Sumber Pendanaan Sah.',
          indikator: '1. RKAS berbasis PBD disahkan tepat waktu melalui ARKAS. 2. 100% LPJ/BKU BOSP bebas temuan (WTP). 3. Murid berhak terdata PIP; min. 1 kemitraan non-BOSP/CSR per tahun.',
          kegiatan: '1. Penyusunan RKAS partisipatif bersama Tim BOS & Komite. 2. Penatausahaan BKU/SIPLah & publikasi papan transparansi dana. 3. Pendataan berkala usulan PIP & penggalangan CSR non-mengikat.',
        },
      ],
      7: [
        {
          sasaran: `7.1 Terselenggaranya SPMB transparan tanpa tes calistung, pembinaan prestasi (${siswaText}), pendampingan TKA kelas akhir, dan layanan BK inklusif.`,
          program: 'Penyelenggaraan SPMB Ramah Anak, Pembinaan Prestasi, Simulasi TKA & Layanan BK.',
          indikator: '1. 100% SPMB sesuai Permendikdasmen 3/2025; kehadiran ≥ 98%; DO 0%; kelulusan 100%. 2. 100% peserta TKA terlatih literasi–numerasi (Permendikdasmen 9/2025). 3. Min. 3 ekskul unggulan aktif berprestasi.',
          kegiatan: '1. Sosialisasi juknis SPMB ke PAUD/TK/RA & MPLS ramah anak. 2. Pembinaan & simulasi TKA serta lomba OSN/FTBI/O2SN/FLS2N/Pramuka. 3. Layanan BK, pendampingan kesulitan belajar & pengayaan.',
        },
      ],
      8: [
        {
          sasaran: '8.1 Meningkatnya partisipasi aktif Komite Sekolah, paguyuban orang tua, dan masyarakat dalam mendukung program sekolah.',
          program: 'Optimalisasi Peran Komite Sekolah, Program Kehumasan, dan Kelas Parenting Kolaboratif.',
          indikator: '1. Program kehumasan & kanal informasi sekolah aktif. 2. Rapat rutin Komite & orang tua min. 2x/semester. 3. Tingkat kepuasan orang tua & masyarakat > 85%.',
          kegiatan: '1. Revitalisasi 4 fungsi Komite Sekolah & rapat rutin. 2. Kelas Parenting (edukasi pendampingan gawai bijak & pola asuh). 3. Publikasi prestasi & pelibatan orang tua dalam Gelar Karya.',
        },
      ],
      9: [
        {
          sasaran: '9.1 Terwujudnya lingkungan sekolah aman, asri, berpagar, sehat (PHBS), ramah anak, dan bebas kekerasan melalui Tim TPPK.',
          program: 'Penguatan Tim TPPK, Sekolah Ramah Anak, Pembangunan Pagar, dan Penataan Taman Sekolah.',
          indikator: '1. SK TPPK aktif (Permendikbudristek 46/2023) dengan kasus kekerasan 0. 2. Pagar pengaman & taman edukatif terbangun bertahap. 3. Pembiasaan PHBS, UKS & Jumat Bersih konsisten.',
          kegiatan: '1. Program kerja TPPK & sosialisasi anti-perundungan. 2. Pembangunan bertahap pagar sekolah & penataan taman hijau. 3. Jumat Bersih, pembinaan UKS bersama Puskesmas & sinergi keamanan.',
        },
      ],
    };

    const rows: string[] = (coreMap[comp.idx] || []).map(
      (r) => `
      <tr>
        <td><strong>${escapeHtml(r.sasaran)}</strong></td>
        <td>${escapeHtml(r.program)}</td>
        <td>${escapeHtml(r.indikator)}</td>
        <td>${escapeHtml(r.kegiatan)}</td>
      </tr>`
    );

    // Sisipkan PRIORITAS PBD yang terpetakan ke komponen ini
    irbItems.forEach((ir) => {
      const code = (ir.identifikasi.match(/^([A-Z]\.\d+(?:\.\d+)?)/i)?.[1] || 'PBD').toUpperCase();
      const mapped = mapIndicatorToKomponen(code, `${ir.identifikasi} ${ir.akarMasalah}`);
      if (mapped.idx === comp.idx) {
        const isYa = String(ir.tindakLanjut || '').toLowerCase().startsWith('ya');
        const insp =
          ir.benahiList && ir.benahiList.length > 0
            ? truncateText(ir.benahiList.map((b, bi) => `${bi + 1}. ${b}`).join(' '), 250)
            : ir.inspirasiSpesifik || '-';
        rows.push(`
        <tr>
          <td><span class="badge-red">PRIORITAS PBD (${escapeHtml(code)})</span><br/>Peningkatan capaian ${escapeHtml(ir.identifikasi)}</td>
          <td><strong>[Benahi Prioritas]</strong> ${escapeHtml(ir.kegiatanBenahi || '-')}</td>
          <td>Teratasinya akar masalah (${escapeHtml(ir.akarMasalah || '-')}) &amp; peningkatan skor indikator ${escapeHtml(code)} menuju kategori Baik (≥ 80,0).</td>
          <td>${escapeHtml(insp)} <em>(Integrasi ARKAS: ${isYa ? 'Ya' : 'Non-RKAS'})</em></td>
        </tr>`);
      }
    });

    // Sisipkan REKON KESELURUHAN yang terpetakan ke komponen ini
    indicators.slice(0, 10).forEach((ind) => {
      if (ind.komponenIdx === comp.idx) {
        rows.push(`
        <tr>
          <td><span class="badge-blue">REKON KESELURUHAN (${escapeHtml(ind.kode)})</span><br/>Pembenahan ${escapeHtml(ind.kode)} ${escapeHtml(ind.nama)} (${escapeHtml(ind.skor)} - ${escapeHtml(ind.label)})</td>
          <td>${escapeHtml(truncateText(ind.kegiatanBenahi, 160))}</td>
          <td>Tindak lanjut akar masalah (${escapeHtml(truncateText(ind.akarMasalah, 120))}) secara berkelanjutan selama periode ${escapeHtml(periodeRkjm)}.</td>
          <td>${escapeHtml(truncateText(ind.inspirasi || 'Pelatihan guru, penguatan komunitas belajar, dan pemantauan implementasi berkala.', 160))}</td>
        </tr>`);
      }
    });

    const headerBlock = `
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:22%;">Sasaran</td>
          <td class="tbl-hdr-cell" style="width:24%;">Program</td>
          <td class="tbl-hdr-cell" style="width:26%;">Indikator Keberhasilan</td>
          <td class="tbl-hdr-cell" style="width:28%;">Kegiatan</td>
        </tr>`;

    const tableHtml = `
      <table class="data-table">
        <tbody>
          ${headerBlock}
          ${rows.join('')}
        </tbody>
      </table>`;

    if (rows.length <= 3) {
      return `
      <div class="comp-block" style="page-break-inside:avoid; break-inside:avoid;">
        <h4 class="comp-title">${escapeHtml(comp.title)} (${escapeHtml(comp.snpLabel)})</h4>
        ${tableHtml}
      </div>`;
    }

    return `
      <h4 class="comp-title">${escapeHtml(comp.title)} (${escapeHtml(comp.snpLabel)})</h4>
      ${tableHtml}`;
  };

  // Highlight SWOT WO rows from IRB
  const swotWoLines =
    irbItems.length > 0
      ? irbItems
          .slice(0, 3)
          .map(
            (it, i) =>
              `${i + 1}. [${escapeHtml(it.identifikasi.split(' ')[0] || 'PBD')}] ${escapeHtml(truncateText(it.kegiatanBenahi, 130))}`
          )
          .join('<br/>')
      : '1. Penguatan pembelajaran berdiferensiasi dan refleksi praktik mengajar guru.<br/>2. Pembenahan bertahap sarana sanitasi, perpustakaan, dan perangkat TIK.';

  const goodTopStr =
    goodIndicators.length > 0
      ? goodIndicators
          .slice(0, 3)
          .map((g) => `${g.kode} ${g.nama} [${g.skor} (${g.label})]`)
          .join(', ')
      : 'A.2 Kemampuan Numerasi & D.4 Iklim Keamanan';

  const weakTopStr =
    weakIndicators.length > 0
      ? weakIndicators
          .slice(0, 4)
          .map((w) => `${w.kode} ${w.nama} [${w.skor} (${w.label})]`)
          .join(', ')
      : 'indikator literasi, fasilitas satuan pendidikan, dan pembiasaan karakter';

  const baganPrioritasLines =
    irbItems.length > 0
      ? irbItems
          .slice(0, 3)
          .map(
            (ir) =>
              `<li><strong>[PBD] ${escapeHtml(ir.identifikasi.split(' ')[0] || 'Prioritas')}:</strong> ${escapeHtml(truncateText(ir.kegiatanBenahi, 70))}</li>`
          )
          .join('')
      : '<li><strong>[PBD] Prioritas:</strong> Peningkatan kompetensi literasi, numerasi, karakter &amp; refleksi guru.</li>';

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
  <title>RKJM ${escapeHtml(periodeRkjm)} - ${escapeHtml(schoolName)}</title>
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
      font-family: Tahoma, Verdana, "Segoe UI", Arial, sans-serif;
      font-size: 10.2pt;
      line-height: 1.44;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
    }
    .page-break {
      page-break-before: always;
    }
    .sig-wrap, .sig-keep, .bagan-wrap, .comp-block {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    h2, h3, h4, h3.sec-title, h4.comp-title, .keep-with-next {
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
      padding-top: 42px;
    }
    .cover-title {
      font-size: 16pt;
      font-weight: bold;
      margin: 14px 0 4px 0;
      line-height: 1.35;
    }
    .cover-periode {
      font-size: 14pt;
      font-weight: bold;
      margin: 10px 0 26px 0;
    }
    .cover-school {
      font-size: 18pt;
      font-weight: bold;
      margin: 0 0 8px 0;
    }
    .cover-npsn {
      font-size: 11pt;
      font-weight: bold;
      margin: 0 0 28px 0;
    }
    .cover-logo {
      margin: 26px auto 34px auto;
      text-align: center;
    }
    .cover-addr {
      font-size: 10pt;
      color: #334155;
      margin-top: 24px;
      line-height: 1.45;
    }
    h2.doc-title {
      text-align: center;
      font-size: 12.8pt;
      font-weight: bold;
      margin: 0 0 12px 0;
      text-transform: uppercase;
      line-height: 1.32;
    }
    h3.sec-title {
      font-size: 10.8pt;
      font-weight: bold;
      margin: 12px 0 5px 0;
    }
    h4.comp-title {
      font-size: 10.3pt;
      font-weight: bold;
      margin: 12px 0 5px 0;
      color: #111827;
    }
    p.body-p {
      text-align: justify;
      margin: 0 0 8px 0;
    }
    p.indent {
      text-indent: 26px;
    }
    ol.std-list, ul.std-list {
      margin: 4px 0 8px 18px;
      padding-left: 16px;
    }
    ol.std-list li, ul.std-list li {
      margin-bottom: 3px;
      text-align: justify;
    }
    table.plain-table {
      width: 100%;
      border-collapse: collapse;
      border: none;
    }
    table.plain-table td {
      border: none;
      padding: 3px 4px;
      vertical-align: top;
      font-size: 10.2pt;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin-top: 5px;
      margin-bottom: 10px;
      font-size: 8.8pt;
      line-height: 1.32;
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
      padding: 4.5px 5px;
      vertical-align: top;
      text-align: left;
    }
    table.data-table td.tbl-hdr-cell {
      background-color: #990000;
      color: #ffffff;
      font-weight: bold;
      border: 1px solid #1e293b;
      padding: 5.5px 5px;
      text-align: center;
      vertical-align: middle;
    }
    .tc {
      text-align: center !important;
    }
    .muted {
      font-size: 8pt;
      color: #475569;
    }
    .badge-red {
      display: inline-block;
      border: 1px solid #990000;
      background: #fee2e2;
      color: #7f1d1d;
      font-size: 7.3pt;
      font-weight: bold;
      padding: 1px 4px;
      margin-bottom: 2px;
    }
    .badge-blue {
      display: inline-block;
      border: 1px solid #1e40af;
      background: #dbeafe;
      color: #1e3a8a;
      font-size: 7.3pt;
      font-weight: bold;
      padding: 1px 4px;
      margin-bottom: 2px;
    }
    .badge-outline {
      display: inline-block;
      border: 1px solid #990000;
      color: #990000;
      font-size: 7.3pt;
      font-weight: bold;
      padding: 1px 4px;
      margin-top: 2px;
    }
    table.bagan-box {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      word-wrap: break-word;
      overflow-wrap: break-word;
      font-size: 7.5pt;
      line-height: 1.22;
    }
    table.bagan-box td {
      border: 1px solid #334155;
      padding: 3.5px 5px;
      vertical-align: top;
    }
    .bagan-hdr {
      background-color: #990000;
      color: #ffffff;
      font-weight: bold;
      text-align: center !important;
    }
    .bagan-subhdr {
      background-color: #f1f5f9;
      font-weight: bold;
      text-align: center !important;
    }
    .arrow-row {
      text-align: center;
      font-size: 10pt;
      line-height: 1;
      font-weight: bold;
      margin: 2px 0;
      color: #111827;
    }
  </style>
</head>
<body>

  <!-- HALAMAN 1: SAMPUL -->
  <div class="cover-wrap">
    <div class="cover-logo">
      ${logoBlock}
    </div>

    <p class="cover-title">DOKUMEN<br/>RENCANA KERJA JANGKA MENENGAH<br/>(RKJM 4 TAHUN)</p>
    <p class="cover-periode">Periode : ${escapeHtml(periodeRkjm)}</p>

    <p class="cover-school">${escapeHtml(schoolUpper)}</p>
    <p class="cover-npsn">NPSN : ${escapeHtml(npsn)}</p>

    <p class="cover-addr">
      ${escapeHtml(alamatStr)}${contactLine ? `<br/>${contactLine}` : ''}
    </p>
  </div>

  <!-- HALAMAN 2: KATA PENGANTAR -->
  <div class="page-break">
    <h2 class="doc-title">KATA PENGANTAR</h2>

    <p class="body-p indent">
      Puji syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas limpahan rahmat, taufik,
      dan karunia-Nya sehingga penyusunan Dokumen Rencana Kerja Jangka Menengah (RKJM)
      ${escapeHtml(schoolUpper)}${lokasiWilayahText ? ` ${escapeHtml(lokasiWilayahText)}` : ''}
      periode ${escapeHtml(periodeRkjm)} ini dapat diselesaikan dengan baik.
    </p>
    <p class="body-p indent">
      Dokumen RKJM ini disusun sebagai pedoman kerja dan arah strategis penyelenggaraan pendidikan
      selama empat tahun ke depan. Seluruh sasaran, program, indikator keberhasilan, dan kegiatan
      operasional dalam dokumen ini telah diselaraskan dengan delapan Standar Nasional Pendidikan (SNP),
      hasil Evaluasi Diri Sekolah (EDS), Perencanaan Berbasis Data (PBD) berdasarkan impor
      ${indicators.length || 'capaian'} indikator Rapor Pendidikan (${irbItems.length} poin Prioritas IRB &amp;
      ${rkjpItems.length} program RKJP), serta kebijakan Kurikulum Merdeka dengan pendekatan Pembelajaran
      Mendalam (<em>Deep Learning</em>) guna mewujudkan Visi sekolah dan Delapan Dimensi Profil Lulusan.
    </p>
    <p class="body-p indent">
      Penyusunan dokumen RKJM ini dapat terlaksana berkat dukungan, bimbingan, dan kerja sama dari
      berbagai pihak. Oleh karena itu, kami menyampaikan terima kasih kepada:
    </p>
    <ol class="std-list">
      <li>Kepala Dinas Pendidikan Kabupaten/Kota ${escapeHtml(kabupatenClean)} beserta jajaran atas arahan dan pembinaan kebijakan pendidikan dasar;</li>
      <li>Pengawas Pembina Sekolah${kecamatanClean ? ` Kecamatan ${escapeHtml(kecamatanClean)}` : ''} atas bimbingan teknis dan pendampingan penyusunan program sekolah;</li>
      <li>Ketua dan Pengurus Komite Sekolah serta seluruh orang tua/wali murid ${escapeHtml(schoolUpper)} atas dukungan moril maupun partisipasi aktifnya;</li>
      <li>Dewan pendidik, tenaga kependidikan, dan Tim Pengembang Sekolah ${escapeHtml(schoolUpper)} atas dedikasi selama proses penyusunan; serta</li>
      <li>Pemerintah ${desaKelurahanRaw ? `Desa/Kelurahan ${escapeHtml(desaKelurahanRaw)}` : 'Desa/Kelurahan setempat'} dan seluruh pemangku kepentingan masyarakat sekitar yang senantiasa bersinergi demi kemajuan sekolah.</li>
    </ol>
    <div class="sig-wrap" style="page-break-inside:avoid; break-inside:avoid;">
      <p class="body-p indent">
        Semoga dokumen ini dapat menjadi acuan nyata dalam meningkatkan mutu layanan pendidikan dan
        prestasi ${escapeHtml(schoolUpper)}.
      </p>

      <table class="plain-table" style="margin-top:20px; page-break-inside:avoid; break-inside:avoid;">
        <tr>
          <td style="width:52%;"></td>
          <td style="width:48%;">
            ${escapeHtml(kotaTitimangsa)}, ${escapeHtml(tanggalIndo)}<br/>
            Kepala ${escapeHtml(schoolUpper)},
            <div style="height:54px;"></div>
            <strong><u>${escapeHtml(kepala)}</u></strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>
    </div>
  </div>

  <!-- HALAMAN 3: DAFTAR ISI -->
  <div class="page-break">
    <h2 class="doc-title">DAFTAR ISI</h2>
    <table class="plain-table" style="line-height:1.7;">
      <tr><td><strong>KATA PENGANTAR</strong></td></tr>
      <tr><td><strong>BAB I PENDAHULUAN</strong></td></tr>
      <tr><td style="padding-left:20px;">A. Latar Belakang dan Sejarah Berdirinya ${escapeHtml(schoolUpper)}</td></tr>
      <tr><td style="padding-left:20px;">B. Manfaat dan Tujuan Penyusunan RKJM</td></tr>
      <tr><td style="padding-left:20px;">C. Landasan Hukum</td></tr>
      <tr><td><strong>BAB II VISI, MISI, TUJUAN, DAN RENCANA STRATEGIS SEKOLAH</strong></td></tr>
      <tr><td style="padding-left:20px;">A. Visi &amp; B. Misi</td></tr>
      <tr><td style="padding-left:20px;">C. Tujuan Sekolah (Jangka Pendek &amp; Jangka Panjang)</td></tr>
      <tr><td style="padding-left:20px;">D. Penyelarasan Pembelajaran Mendalam &amp; 8 Dimensi Profil Lulusan</td></tr>
      <tr><td style="padding-left:20px;">E. Rencana Strategis (${escapeHtml(periodeRkjm)})</td></tr>
      <tr><td><strong>BAB III PROFIL SEKOLAH (9 KOMPONEN &amp; RINGKASAN RAPOR PENDIDIKAN)</strong></td></tr>
      <tr><td><strong>BAB IV HARAPAN SEKOLAH (${escapeHtml(periodeRkjm)})</strong></td></tr>
      <tr><td><strong>BAB V ANALISIS LINGKUNGAN SEKOLAH &amp; INTEGRASI RAPOR PENDIDIKAN</strong></td></tr>
      <tr><td style="padding-left:20px;">A. Analisis Lingkungan Internal &amp; Tabel IFAS</td></tr>
      <tr><td style="padding-left:20px;">B. Analisis Lingkungan Eksternal &amp; Tabel EFAS</td></tr>
      <tr><td style="padding-left:20px;">C. Matriks Strategi Kombinasi SWOT (SO, ST, WO, WT)</td></tr>
      <tr><td style="padding-left:20px;">D. Analisis Kondisi Saat Ini &amp; E. Kondisi Masa Datang (8 SNP)</td></tr>
      <tr><td style="padding-left:20px;">F. Rekomendasi Prioritas Rapor Pendidikan (Hasil IRB)</td></tr>
      <tr><td style="padding-left:20px;">G. Rekomendasi Keseluruhan Rapor Pendidikan</td></tr>
      <tr><td style="padding-left:20px;">H. Matriks Program dan Kegiatan Strategis (4 Tahun: ${escapeHtml(periodeRkjm)})</td></tr>
      <tr><td style="padding-left:20px;">I. Monitoring dan Evaluasi (MONEV)</td></tr>
      <tr><td><strong>BAB VI PROGRAM STRATEGIS</strong></td></tr>
      <tr><td style="padding-left:20px;">A. Bagan Program Strategis (${escapeHtml(periodeRkjm)})</td></tr>
      <tr><td style="padding-left:20px;">B. Matriks Program Strategis 9 Komponen (Terintegrasi PBD)</td></tr>
      <tr><td><strong>BAB VII PENUTUP &amp; LEMBAR PENGESAHAN</strong></td></tr>
    </table>
  </div>

  <!-- HALAMAN 4: BAB I PENDAHULUAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB I<br/>PENDAHULUAN</h2>

    <h3 class="sec-title">A. Latar Belakang dan Sejarah Berdirinya ${escapeHtml(schoolUpper)}</h3>
    <p class="body-p indent">
      ${escapeHtml(schoolUpper)} didirikan pada tahun ${escapeHtml(tahunBerdiri)} berlokasi di ${escapeHtml(alamatStr)}.
      Satuan pendidikan ini didirikan dalam upaya menyediakan layanan pendidikan dasar bermutu bagi
      masyarakat di ${escapeHtml(desaNarasi)}.
    </p>
    <p class="body-p indent">
      Dari tahun ke tahun ${escapeHtml(schoolUpper)} senantiasa mengalami perkembangan kualitas maupun
      kuantitas, tercermin dari status akreditasi terakhir bernilai <strong>${escapeHtml(akreditasi)}</strong>,
      prestasi akademik dan nonakademik peserta didik pada tingkat kecamatan hingga kabupaten, serta
      peningkatan layanan pembelajaran. Sejalan dengan implementasi Kurikulum Merdeka berpendekatan
      Pembelajaran Mendalam (<em>Deep Learning</em>) dan Perencanaan Berbasis Data (PBD) Rapor Pendidikan,
      sekolah menyusun RKJM periode ${escapeHtml(periodeRkjm)} agar seluruh program pengembangan sekolah
      terlaksana secara terarah, terukur, dan berkelanjutan.
    </p>

    <h3 class="sec-title">B. Manfaat dan Tujuan Penyusunan RKJM</h3>
    <p class="body-p indent">
      RKJM berfungsi sebagai pedoman kerja pengembangan mutu sekolah selama empat tahun, dasar
      monitoring dan evaluasi berkala, serta acuan pengajuan sumber daya pendidikan. Penyusunan RKJM
      dilakukan secara terintegrasi, multi-tahun, dimutakhirkan tiap tahun berdasarkan Rapor Pendidikan
      terkini, multi-sumber, partisipatif, dan akuntabel.
    </p>

    <h3 class="sec-title">C. Landasan Hukum</h3>
    <ol class="std-list">
      <li>Undang-Undang Nomor 17 Tahun 2003 tentang Keuangan Negara;</li>
      <li>Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;</li>
      <li>Undang-Undang Nomor 14 Tahun 2005 tentang Guru dan Dosen;</li>
      <li>Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah sebagaimana telah diubah terakhir dengan UU Nomor 6 Tahun 2023;</li>
      <li>Undang-Undang Nomor 59 Tahun 2024 tentang RPJPN Tahun 2025–2045;</li>
      <li>Peraturan Pemerintah Nomor 47 Tahun 2008 tentang Wajib Belajar;</li>
      <li>Peraturan Pemerintah Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan sebagaimana telah diubah dengan PP Nomor 4 Tahun 2022;</li>
      <li>Peraturan Presiden Nomor 87 Tahun 2017 tentang Penguatan Pendidikan Karakter, Nomor 188 Tahun 2024 tentang Kemendikdasmen, dan Nomor 12 Tahun 2025 tentang RPJMN 2025–2029;</li>
      <li>Permendikbudristek Nomor 21 Tahun 2022 tentang Standar Penilaian Pendidikan, Nomor 46 Tahun 2023 tentang Pencegahan dan Penanganan Kekerasan (TPPK), serta Nomor 12 Tahun 2024 jo. Permendikdasmen Nomor 13 Tahun 2025 tentang Kurikulum;</li>
      <li>Permendikdasmen Nomor 3 Tahun 2025 tentang SPMB, Nomor 9 Tahun 2025 tentang Tes Kemampuan Akademik (TKA), Nomor 10 Tahun 2025 tentang SKL, Nomor 11 Tahun 2025 tentang Beban Kerja Guru, Nomor 12 Tahun 2025 tentang Standar Isi, Nomor 26 Tahun 2025 tentang Standar Pengelolaan, dan Nomor 1 Tahun 2026 tentang Standar Proses;</li>
      <li>Keputusan Kepala BSKAP Nomor 046/H/KR/2025 tentang Capaian Pembelajaran.</li>
    </ol>
  </div>

  <!-- HALAMAN 5: BAB II VISI, MISI, TUJUAN, DAN RENCANA STRATEGIS -->
  <div class="page-break" style="font-size:9.8pt; line-height:1.38;">
    <h2 class="doc-title" style="margin-bottom:8px;">BAB II<br/>VISI, MISI, TUJUAN, DAN RENCANA STRATEGIS SEKOLAH</h2>

    <h3 class="sec-title" style="margin:6px 0 3px 0;">A. Visi</h3>
    <p class="body-p" style="margin-bottom:4px;">
      Visi ${escapeHtml(schoolUpper)}${lokasiWilayahText ? ` ${escapeHtml(lokasiWilayahText)}` : ''} adalah:
    </p>
    <p class="body-p" style="text-align:center; font-weight:bold; font-size:10.5pt; padding:3px 10px; margin-bottom:6px;">
      “ ${escapeHtml(profile.visi)} ”
    </p>

    <h3 class="sec-title" style="margin:6px 0 3px 0;">B. Misi</h3>
    <ol class="std-list" style="margin:2px 0 6px 18px;">
      ${getMisiListFromProfile(profile)
        .filter((m) => String(m || '').trim() !== '')
        .map((m) => `<li style="margin-bottom:2px;">${escapeHtml(m.trim())}</li>`)
        .join('')}
    </ol>

    <h3 class="sec-title" style="margin:6px 0 3px 0;">C. Tujuan &amp; Penyelarasan Deep Learning serta Delapan Dimensi Profil Lulusan</h3>
    <p class="body-p indent" style="margin-bottom:6px;">
      Seluruh tujuan jangka pendek (1 tahun) dan jangka panjang (3–5 tahun) ${escapeHtml(schoolUpper)}
      diarahkan untuk mengoperasionalkan <strong>3 Prinsip Pembelajaran Mendalam</strong> (berkesadaran,
      bermakna, menggembirakan), <strong>3 Pengalaman Belajar</strong> (memahami, mengaplikasi,
      merefleksi), dan <strong>4 Kerangka Pembelajaran</strong> (praktik pedagogis, kemitraan
      pembelajaran, lingkungan pembelajaran, dan pemanfaatan digital) guna mewujudkan <strong>Delapan
      Dimensi Profil Lulusan</strong> sesuai Permendikdasmen Nomor 10 Tahun 2025 (Keimanan &amp;
      Ketakwaan kepada Tuhan YME, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian,
      Kesehatan, dan Komunikasi) serta menaikkan capaian Rapor Pendidikan menuju kategori Baik/Unggul (≥ 80,0).
    </p>

    <h3 class="sec-title" style="margin:6px 0 3px 0;">D. Rencana Strategis (${escapeHtml(periodeRkjm)})</h3>
    <ol class="std-list" style="margin:2px 0 4px 18px;">
      <li style="margin-bottom:2px;">Memiliki Kurikulum Satuan Pendidikan (KSP), ATP, dan modul ajar berdiferensiasi berbasis Pembelajaran Mendalam (<em>Deep Learning</em>);</li>
      <li style="margin-bottom:2px;">Melaksanakan asesmen formatif-sumatif autentik serta pendampingan Tes Kemampuan Akademik (TKA) kelas akhir;</li>
      <li style="margin-bottom:2px;">Menyiapkan penyelenggaraan Bahasa Inggris wajib kelas III (mulai TA 2027/2028) serta pilihan Koding dan Kecerdasan Artifisial (KKA) kelas V–VI;</li>
      <li style="margin-bottom:2px;">Melaksanakan kegiatan kokurikuler lintas disiplin dan pembiasaan Tujuh Kebiasaan Anak Indonesia Hebat (7 KAIH);</li>
      <li style="margin-bottom:2px;">Menindaklanjuti seluruh Rekomendasi Prioritas (${irbItems.length} item IRB) dan Rekomendasi Keseluruhan Rapor Pendidikan melalui RKT dan RKAS/ARKAS berbasis PBD;</li>
      <li style="margin-bottom:2px;">Mewujudkan sekolah ramah anak, bebas kekerasan (TPPK), sanitasi higienis sesuai rasio, sarana TIK memadai, serta kemitraan aktif bersama Komite Sekolah dan masyarakat.</li>
    </ol>
  </div>

  <!-- HALAMAN 6: BAB III PROFIL SEKOLAH -->
  <div class="page-break">
    <h2 class="doc-title">BAB III<br/>PROFIL SEKOLAH</h2>

    <p class="body-p indent">
      Profil sekolah menyajikan gambaran faktual kondisi ${escapeHtml(schoolUpper)} pada sembilan
      komponen pengembangan sekolah yang telah dimutakhirkan dengan capaian Rapor Pendidikan terbaru
      (rata-rata skor indikator terhitung: <strong>${escapeHtml(avgScore)}</strong>):
    </p>
    <ol class="std-list">
      <li><strong>Kurikulum dan Pembelajaran:</strong> ${escapeHtml(profile.kurikulum || 'KSP berbasis Kurikulum Merdeka')} dan Deep Learning terus disempurnakan; capaian Literasi Rapor Pendidikan sebesar <strong>${escapeHtml(formatIndInline(indLit))}</strong>, Numerasi <strong>${escapeHtml(formatIndInline(indNum))}</strong>, Kualitas Pembelajaran <strong>${escapeHtml(formatIndInline(indKual))}</strong>, dan Karakter <strong>${escapeHtml(formatIndInline(indKar))}</strong>; rasio buku teks dan pemanfaatan perpustakaan terus ditingkatkan.</li>
      <li><strong>Administrasi dan Manajemen Sekolah:</strong> Program kerja, laporan akhir tahun, dan perencanaan PBD telah berjalan; sistem kearsipan digital dan kelengkapan administrasi tata usaha terus diperkuat.</li>
      <li><strong>Organisasi dan Kelembagaan:</strong> Struktur organisasi lengkap, tata tertib sekolah berjalan, dan kemitraan dengan Puskesmas, Polsek/Babinsa, serta Perpustakaan Daerah terjalin baik.</li>
      <li><strong>Sarana dan Prasarana:</strong> Lahan dan bangunan utama mendukung pembelajaran dengan ${escapeHtml(sarprasHeadlineText)}; penguatan ruang belajar, perpustakaan, serta rasio sanitasi ideal menjadi fokus perbaikan.</li>
      <li><strong>Ketenagaan:</strong> Terdiri atas ${escapeHtml(guruText)}${getProfileGtkTotal(profile, data.gtkTotal) > 0 ? ` (${getProfileGtkTotal(profile, data.gtkTotal)} GTK)` : ''}; penguatan Kombel internal rutin, pemanfaatan Ruang GTK, dan pelatihan PMKKA menjadi prioritas.</li>
      <li><strong>Pembiayaan dan Pendanaan:</strong> Bersumber dari Dana BOSP/ARKAS${paguBospNum > 0 ? ` (pagu BOSP ${escapeHtml(formatRupiahIndo(paguBospNum))}${totalArkasBudget > 0 ? `, rencana belanja ARKAS ${escapeHtml(formatRupiahIndo(totalArkasBudget))}` : ''})` : ''} yang dikelola transparan dan tepat waktu serta partisipasi sukarela tidak mengikat; proporsi belanja peningkatan mutu dan usulan PIP terus dioptimalkan.</li>
      <li><strong>Peserta Didik:</strong> SPMB terlaksana tertib tanpa tes calistung untuk ${escapeHtml(siswaText)} (${escapeHtml(rombelText)}), kehadiran aktif, angka putus sekolah 0%, dan layanan inklusivitas terus diperkuat.</li>
      <li><strong>Peran Serta Masyarakat:</strong> Komite Sekolah mendukung fungsi pertimbangan, pengontrol, penghubung, dan fasilitator; pelibatan orang tua dalam perencanaan dan parenting gawai bijak perlu ditingkatkan.</li>
      <li><strong>Lingkungan dan Budaya Sekolah:</strong> ${hasValidScore(indAman) ? `Iklim Keamanan pada Rapor Pendidikan mencapai <strong>${escapeHtml(formatIndInline(indAman))}</strong>; ` : ''}penguatan TPPK, pengamanan lingkungan, dan penataan taman sekolah menjadi fokus pengembangan.</li>
    </ol>

    <h3 class="sec-title">Ringkasan Capaian Rapor Pendidikan Sekolah (Hasil Impor Otomatis)</h3>
    <table class="data-table">
      <tbody>
        ${
          hasAnyDelta
            ? `<tr class="tbl-hdr-row">
                <td class="tbl-hdr-cell" style="width:8%;">Kode</td>
                <td class="tbl-hdr-cell" style="width:27%;">Indikator Rapor Pendidikan</td>
                <td class="tbl-hdr-cell" style="width:10%;">Skor Kini</td>
                <td class="tbl-hdr-cell" style="width:10%;">Skor Lalu</td>
                <td class="tbl-hdr-cell" style="width:9%;">Delta</td>
                <td class="tbl-hdr-cell" style="width:13%;">Label</td>
                <td class="tbl-hdr-cell" style="width:23%;">Komponen RKJM</td>
              </tr>`
            : `<tr class="tbl-hdr-row">
                <td class="tbl-hdr-cell" style="width:8%;">Kode</td>
                <td class="tbl-hdr-cell" style="width:26%;">Indikator Rapor Pendidikan</td>
                <td class="tbl-hdr-cell" style="width:9%;">Skor</td>
                <td class="tbl-hdr-cell" style="width:22%;">Capaian Rapor Pendidikan</td>
                <td class="tbl-hdr-cell" style="width:12%;">Label</td>
                <td class="tbl-hdr-cell" style="width:23%;">Komponen RKJM</td>
              </tr>`
        }
        ${raporRowsHtml}
      </tbody>
    </table>
  </div>

  <!-- HALAMAN 7: BAB IV HARAPAN SEKOLAH -->
  <div class="page-break">
    <h2 class="doc-title">BAB IV<br/>HARAPAN SEKOLAH</h2>
    <p class="body-p indent">
      Berdasarkan potret kondisi nyata dan hasil Rapor Pendidikan pada Bab III, ${escapeHtml(schoolUpper)}
      menetapkan harapan pengembangan selama empat tahun (${escapeHtml(periodeRkjm)}) sebagai berikut:
    </p>
    <ol class="std-list">
      <li><strong>Kurikulum dan Pembelajaran:</strong> Dokumen KSP berpendekatan Deep Learning mutakhir; minimal 85% guru menerapkan Pembelajaran Mendalam dan asesmen autentik; skor Literasi dan Numerasi meningkat mencapai ≥ 80,0 (Baik/Hijau); rasio buku 1:1; serta kesiapan penuh Bahasa Inggris kelas III (TA 2027/2028) dan pilihan KKA kelas V–VI.</li>
      <li><strong>Administrasi dan Manajemen:</strong> Administrasi guru, tata usaha, RKT, dan RKAS berbasis data (PBD) tersusun lengkap, tepat waktu, dan terdokumentasi digital.</li>
      <li><strong>Organisasi dan Kelembagaan:</strong> Peraturan Akademik ditegakkan konsisten, kehadiran PTK ≥ 95%, dan kemitraan aktif dengan minimal 3 instansi mitra terjaga berkelanjutan.</li>
      <li><strong>Sarana dan Prasarana:</strong> Minimal 85% ruang dan perabot dalam kondisi baik, perangkat TIK bertambah bertahap, jaringan internet stabil, ruang perpustakaan/multimedia tersedia, dan toilet memenuhi rasio ideal (1:40 putri, 1:60 putra).</li>
      <li><strong>Ketenagaan:</strong> 100% guru berkualifikasi S1/D-IV, ≥ 90% tersertifikasi, 100% cakap TIK, Kombel internal berjalan rutin minimal 2x/bulan, dan 100% guru memenuhi beban kerja 37,5 jam/minggu sesuai Permendikdasmen Nomor 11 Tahun 2025.</li>
      <li><strong>Pembiayaan dan Pendanaan:</strong> Pengelolaan BOSP melalui ARKAS 100% transparan dan bebas temuan (WTP), alokasi peningkatan mutu meningkat, usulan PIP optimal, dan kemitraan CSR non-mengikat terjalin.</li>
      <li><strong>Peserta Didik:</strong> SPMB 100% tanpa tes calistung (Permendikdasmen 3/2025), kehadiran ≥ 98%, kelulusan 100%, putus sekolah 0%, lulusan lanjut jenjang berikutnya ≥ 95%, prestasi menembus kabupaten/provinsi, dan seluruh murid kelas akhir siap mengikuti TKA.</li>
      <li><strong>Peran Serta Masyarakat:</strong> Komite Sekolah optimal menjalankan empat fungsinya, rapat orang tua dan kelas parenting gawai bijak rutin terlaksana, dan kepuasan masyarakat &gt; 85%.</li>
      <li><strong>Lingkungan dan Budaya Sekolah:</strong> Pagar dan taman sekolah terbangun, Tim TPPK aktif mewujudkan Sekolah Ramah Anak dengan kasus kekerasan 0, serta budaya PHBS dan 7 KAIH mengakar kuat.</li>
    </ol>
  </div>

  <!-- HALAMAN 8: BAB V ANALISIS LINGKUNGAN SEKOLAH & INTEGRASI RAPOR PENDIDIKAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB V<br/>ANALISIS LINGKUNGAN SEKOLAH &amp; INTEGRASI RAPOR PENDIDIKAN</h2>

    <h3 class="sec-title">A. Analisis Lingkungan Internal &amp; Tabel IFAS (Otomatis dari Rapor Pendidikan)</h3>
    <p class="body-p">
      <strong>Kekuatan Utama (Strengths):</strong> Kualifikasi ${escapeHtml(guruText)}, budaya 5S/ibadah,
      pembinaan ekstrakurikuler, serta ${goodIndicators.length} indikator Rapor Pendidikan berkategori
      <strong>Baik</strong> (unggulan: ${escapeHtml(goodTopStr)}).
    </p>
    <p class="body-p">
      <strong>Kelemahan Utama (Weaknesses):</strong> Penguatan fasilitas (${escapeHtml(tikText)}),
      revitalisasi sanitasi/perpustakaan, serta ${weakIndicators.length} indikator Rapor Pendidikan yang
      masih perlu pembenahan prioritas (${escapeHtml(weakTopStr)}).
    </p>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:6%;">No</td>
          <td class="tbl-hdr-cell" style="width:40%;">Faktor Strategis Internal</td>
          <td class="tbl-hdr-cell" style="width:15%;">Kategori</td>
          <td class="tbl-hdr-cell" style="width:9%;">Bobot</td>
          <td class="tbl-hdr-cell" style="width:9%;">Rating</td>
          <td class="tbl-hdr-cell" style="width:9%;">Skor</td>
          <td class="tbl-hdr-cell" style="width:12%;">Bukti / Catatan</td>
        </tr>
        <tr><td class="tc">1</td><td>Kualifikasi S1 &amp; Kompetensi Pendidik/Tendik</td><td class="tc">Kekuatan (S)</td><td class="tc">0,20</td><td class="tc">4</td><td class="tc"><strong>0,80</strong></td><td>${escapeHtml(guruText)}</td></tr>
        <tr><td class="tc">2</td><td>Capaian Indikator Unggulan Rapor Pendidikan</td><td class="tc">Kekuatan (S)</td><td class="tc">0,20</td><td class="tc">3</td><td class="tc"><strong>0,60</strong></td><td>${escapeHtml(formatIndInline(goodIndicators[0] || indNum))}</td></tr>
        <tr><td class="tc">3</td><td>Budaya Sekolah Ramah Anak &amp; Tata Kelola BOSP</td><td class="tc">Kekuatan (S)</td><td class="tc">0,15</td><td class="tc">3</td><td class="tc"><strong>0,45</strong></td><td>${escapeHtml(hasValidScore(indAman) ? formatIndInline(indAman) : 'TPPK & BOSP Aktif')}</td></tr>
        <tr><td class="tc">4</td><td>Keterbatasan Perangkat TIK &amp; Sanitasi Ideal</td><td class="tc">Kelemahan (W)</td><td class="tc">0,15</td><td class="tc">2</td><td class="tc"><strong>0,30</strong></td><td>${escapeHtml(tikText)}</td></tr>
        <tr><td class="tc">5</td><td>Indikator Prioritas PBD Kategori Sedang/Kurang</td><td class="tc">Kelemahan (W)</td><td class="tc">0,15</td><td class="tc">1</td><td class="tc"><strong>0,15</strong></td><td>${escapeHtml(formatIndInline(weakIndicators[0] || indLit))}</td></tr>
        <tr><td class="tc">6</td><td>Penguatan Fasilitas Ruang &amp; Kebiasaan Belajar</td><td class="tc">Kelemahan (W)</td><td class="tc">0,15</td><td class="tc">1</td><td class="tc"><strong>0,15</strong></td><td>Fokus RKJM ${escapeHtml(periodeRkjm)}</td></tr>
        <tr style="background:#f1f5f9; font-weight:bold;"><td colspan="3" style="text-align:right !important;">JUMLAH TOTAL IFAS</td><td class="tc">1,00</td><td class="tc"></td><td class="tc">2,45</td><td>Perlu Pembenahan Internal</td></tr>
      </tbody>
    </table>

    <h3 class="sec-title">B. Analisis Lingkungan Eksternal &amp; Tabel EFAS</h3>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:6%;">No</td>
          <td class="tbl-hdr-cell" style="width:40%;">Faktor Strategis Eksternal</td>
          <td class="tbl-hdr-cell" style="width:15%;">Kategori</td>
          <td class="tbl-hdr-cell" style="width:9%;">Bobot</td>
          <td class="tbl-hdr-cell" style="width:9%;">Rating</td>
          <td class="tbl-hdr-cell" style="width:9%;">Skor</td>
          <td class="tbl-hdr-cell" style="width:12%;">Dampak Strategis</td>
        </tr>
        <tr><td class="tc">1</td><td>Dukungan Kemitraan Komite, Puskesmas &amp; Perpusda</td><td class="tc">Peluang (O)</td><td class="tc">0,20</td><td class="tc">4</td><td class="tc"><strong>0,80</strong></td><td>Kemitraan rutin berjalan</td></tr>
        <tr><td class="tc">2</td><td>Akses Gratis Ruang GTK, Pelatihan PMKKA &amp; KKG Gugus</td><td class="tc">Peluang (O)</td><td class="tc">0,20</td><td class="tc">3</td><td class="tc"><strong>0,60</strong></td><td>Akselerasi Deep Learning</td></tr>
        <tr><td class="tc">3</td><td>Fleksibilitas Anggaran BOSP Berbasis PBD</td><td class="tc">Peluang (O)</td><td class="tc">0,15</td><td class="tc">3</td><td class="tc"><strong>0,45</strong></td><td>Dukung belanja mutu</td></tr>
        <tr><td class="tc">4</td><td>Pengaruh Gawai Tanpa Pengawasan di Rumah</td><td class="tc">Ancaman (T)</td><td class="tc">0,15</td><td class="tc">2</td><td class="tc"><strong>0,30</strong></td><td>Perlu kelas parenting</td></tr>
        <tr><td class="tc">5</td><td>Persaingan Daya Tarik SPMB Satuan Pendidikan Sekitar</td><td class="tc">Ancaman (T)</td><td class="tc">0,15</td><td class="tc">2</td><td class="tc"><strong>0,30</strong></td><td>Penguatan citra &amp; prestasi</td></tr>
        <tr><td class="tc">6</td><td>Risiko Perundungan Luar &amp; Kondisi Sosio-Ekonomi</td><td class="tc">Ancaman (T)</td><td class="tc">0,15</td><td class="tc">2</td><td class="tc"><strong>0,30</strong></td><td>Penguatan TPPK &amp; PIP</td></tr>
        <tr style="background:#f1f5f9; font-weight:bold;"><td colspan="3" style="text-align:right !important;">JUMLAH TOTAL EFAS</td><td class="tc">1,00</td><td class="tc"></td><td class="tc">2,75</td><td>Respons Eksternal Baik</td></tr>
      </tbody>
    </table>

    <h3 class="sec-title">C. Matriks Strategi Kombinasi SWOT (Terintegrasi Rekomendasi Prioritas)</h3>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:20%;">FAKTOR</td>
          <td class="tbl-hdr-cell" style="width:40%;">STRENGTHS (S): Kompetensi Guru • Indikator Baik Rapor Pendidikan • Budaya 5S</td>
          <td class="tbl-hdr-cell" style="width:40%;">WEAKNESSES (W): Indikator Prioritas PBD • Perangkat TIK • Sanitasi</td>
        </tr>
        <tr>
          <td><strong>OPPORTUNITIES (O):</strong><br/>- Dukungan Komite &amp; Mitra<br/>- Ruang GTK, PMKKA &amp; KKG<br/>- Fleksibilitas BOSP Berbasis PBD</td>
          <td><strong>STRATEGI SO:</strong><br/>1. Gerakan Sekolah Literasi–Numerasi menyenangkan &amp; simulasi TKA kelas akhir.<br/>2. Gelar Karya Kokurikuler Penguatan 8 Dimensi Profil Lulusan &amp; 7 KAIH bersama Komite.</td>
          <td><strong>STRATEGI WO (Prioritas PBD):</strong><br/>${swotWoLines}</td>
        </tr>
        <tr>
          <td><strong>THREATS (T):</strong><br/>- Dampak Gawai di Rumah<br/>- Persaingan SPMB Sekitar<br/>- Perundungan &amp; Sosio-Ekonomi</td>
          <td><strong>STRATEGI ST:</strong><br/>1. Penguatan Tim TPPK &amp; kelas parenting pendampingan gawai bijak.<br/>2. Publikasi prestasi murid &amp; keunggulan sekolah untuk daya tarik SPMB.</td>
          <td><strong>STRATEGI WT:</strong><br/>1. Rehabilitasi toilet sesuai rasio, pembangunan pagar &amp; penataan taman ramah anak.<br/>2. Optimalisasi usulan PIP murid kurang mampu &amp; layanan BK terpadu.</td>
        </tr>
      </tbody>
    </table>

    <h3 class="sec-title">D. Analisis Kondisi Saat Ini &amp; E. Kondisi Masa Datang (8 SNP)</h3>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:20%;">Standar Nasional Pendidikan</td>
          <td class="tbl-hdr-cell" style="width:40%;">D. Kondisi Saat Ini (Eksisting)</td>
          <td class="tbl-hdr-cell" style="width:40%;">E. Kondisi Masa Datang (Target ${escapeHtml(periodeRkjm)})</td>
        </tr>
        <tr><td><strong>1. Standar Kompetensi Lulusan (SKL)</strong></td><td>Literasi (${escapeHtml(formatIndInline(indLit))}), Numerasi (${escapeHtml(formatIndInline(indNum))}), Karakter (${escapeHtml(formatIndInline(indKar))}).</td><td>Skor Literasi, Numerasi, &amp; Karakter konsisten Baik (≥ 80,0); lulusan unggul 8 Dimensi Profil Lulusan.</td></tr>
        <tr><td><strong>2. Standar Isi</strong></td><td>KSP berbasis Kurikulum Merdeka berjalan; penyesuaian B. Inggris III &amp; KKA V–VI disiapkan.</td><td>KSP berpendekatan Deep Learning mutakhir, terintegrasi muatan lokal &amp; kesiapan penuh KKA/B. Inggris.</td></tr>
        <tr><td><strong>3. Standar Proses</strong></td><td>Kualitas Pembelajaran (${escapeHtml(formatIndInline(indKual))}); pembelajaran aktif terus ditingkatkan.</td><td>≥ 85% guru menerapkan 3 prinsip Deep Learning (berkesadaran, bermakna, menggembirakan) secara konsisten.</td></tr>
        <tr><td><strong>4. Standar Penilaian</strong></td><td>Asesmen formatif–sumatif rutin dilaksanakan sesuai capaian pembelajaran.</td><td>Asesmen autentik terstandar dan 100% murid siap menghadapi Tes Kemampuan Akademik (TKA).</td></tr>
        <tr><td><strong>5. Standar PTK</strong></td><td>Didukung ${escapeHtml(guruText)}${getProfileGtkTotal(profile, data.gtkTotal) > 0 ? ` (${getProfileGtkTotal(profile, data.gtkTotal)} GTK)` : ''}; pelatihan PMKKA &amp; Kombel internal sedang diperkuat.</td><td>100% guru S1, ≥ 90% tersertifikasi, cakap TIK, Kombel rutin 2x/bln, beban kerja 37,5 jam/mgg terpenuhi.</td></tr>
        <tr><td><strong>6. Standar Sarpras</strong></td><td>Didukung ${escapeHtml(sarprasHeadlineText)}; butuh revitalisasi sanitasi &amp; perpustakaan.</td><td>≥ 85% sarana layak, perangkat TIK memadai, perpustakaan representatif, sanitasi higienis sesuai rasio.</td></tr>
        <tr><td><strong>7. Standar Pengelolaan</strong></td><td>Perencanaan berbasis PBD &amp; Tim TPPK telah dibentuk dan aktif berjalan.</td><td>Tata kelola digital terintegrasi, Sekolah Ramah Anak (0 kasus kekerasan), dan kemitraan aktif ≥ 3 mitra.</td></tr>
        <tr><td><strong>8. Standar Pembiayaan</strong></td><td>Pengelolaan Dana BOSP melalui ARKAS berjalan transparan${paguBospNum > 0 ? ` (pagu ${escapeHtml(formatRupiahIndo(paguBospNum))})` : ''} setiap tahun anggaran.</td><td>Anggaran 100% berbasis prioritas PBD, pelaporan WTP bebas temuan, PIP &amp; kemitraan CSR optimal.</td></tr>
      </tbody>
    </table>

    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title">F. Rekomendasi Prioritas Rapor Pendidikan (Hasil IRB)</h3>
      <p class="body-p indent">
        Berikut daftar ${irbItems.length} Rekomendasi Prioritas hasil Identifikasi Rapor Pendidikan yang menjadi
        fokus utama intervensi pada RKJM, RKT, dan RKAS/ARKAS periode ${escapeHtml(periodeRkjm)}:
      </p>
    </div>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:5%;">No</td>
          <td class="tbl-hdr-cell" style="width:18%;">Identifikasi (Prioritas)</td>
          <td class="tbl-hdr-cell" style="width:19%;">Akar Masalah</td>
          <td class="tbl-hdr-cell" style="width:20%;">Kegiatan Benahi</td>
          <td class="tbl-hdr-cell" style="width:24%;">Inspirasi Kegiatan Benahi</td>
          <td class="tbl-hdr-cell" style="width:14%;">Komponen &amp; ARKAS</td>
        </tr>
        ${priorityRowsHtml}
      </tbody>
    </table>

    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title">G. Rekomendasi Keseluruhan Rapor Pendidikan</h3>
      <p class="body-p indent">
        Rekapitulasi pembenahan menyeluruh dari indikator Rapor Pendidikan diintegrasikan ke dalam peta
        jalan 4 tahun (${escapeHtml(periodeRkjm)}) sebagai berikut:
      </p>
    </div>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:5%;">No</td>
          <td class="tbl-hdr-cell" style="width:19%;">Identifikasi</td>
          <td class="tbl-hdr-cell" style="width:20%;">Akar Masalah</td>
          <td class="tbl-hdr-cell" style="width:20%;">Kegiatan Benahi</td>
          <td class="tbl-hdr-cell" style="width:22%;">Inspirasi Kegiatan</td>
          <td class="tbl-hdr-cell" style="width:14%;">Komponen RKJM</td>
        </tr>
        ${overallRowsHtml}
      </tbody>
    </table>

    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title">H. Matriks Program dan Kegiatan Strategis (4 Tahun: ${escapeHtml(periodeRkjm)})</h3>
      <p class="body-p">
        Keterangan: T1–T4 merupakan tahun ke-1 hingga tahun ke-4 periode ${escapeHtml(periodeRkjm)}.
        Baris berarsir merupakan program <strong>Prioritas PBD</strong> dari Rapor Pendidikan.
      </p>
    </div>
    <table class="data-table">
      <tbody>
        <tr class="tbl-hdr-row">
          <td class="tbl-hdr-cell" style="width:6%;">No</td>
          <td class="tbl-hdr-cell" style="width:15%;">SNP &amp; Kode Rapor</td>
          <td class="tbl-hdr-cell" style="width:36%;">Program &amp; Kegiatan Benahi</td>
          <td class="tbl-hdr-cell" style="width:19%;">Target Keberhasilan</td>
          <td class="tbl-hdr-cell" style="width:3.5%;">T1</td>
          <td class="tbl-hdr-cell" style="width:3.5%;">T2</td>
          <td class="tbl-hdr-cell" style="width:3.5%;">T3</td>
          <td class="tbl-hdr-cell" style="width:3.5%;">T4</td>
          <td class="tbl-hdr-cell" style="width:10%;">Sumber</td>
        </tr>
        ${strategic4YrHtml}
      </tbody>
    </table>

    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid;">
      <h3 class="sec-title">I. Monitoring dan Evaluasi (MONEV)</h3>
      <p class="body-p indent">
        Monitoring dan evaluasi dilaksanakan secara internal (Kepala Sekolah &amp; Tim Pengembang Sekolah)
        dan eksternal (Pengawas Pembina &amp; Komite Sekolah) minimal 2 kali per tahun untuk mengukur
        ketercapaian 8 SNP, implementasi Pembelajaran Mendalam, tindak lanjut Rekomendasi Prioritas &amp;
        Keseluruhan Rapor Pendidikan, akuntabilitas ARKAS/BOSP, serta hasil TKA peserta didik.
      </p>
    </div>
  </div>

  <!-- HALAMAN 9: BAB VI PROGRAM STRATEGIS -->
  <div class="page-break">
    <div class="bagan-wrap" style="page-break-inside:avoid; break-inside:avoid;">
      <h2 class="doc-title" style="margin:0 0 6px 0; font-size:12.2pt;">BAB VI<br/>PROGRAM STRATEGIS</h2>
      <h3 class="sec-title" style="margin:4px 0 6px 0; font-size:10.3pt;">A. Bagan Program Strategis (${escapeHtml(periodeRkjm)})</h3>
      <table class="bagan-box">
        <tr>
          <td colspan="2" class="bagan-hdr">
            BAGAN PROGRAM STRATEGIS RKJM PERIODE ${escapeHtml(periodeRkjm)}<br/>
            ${escapeHtml(schoolUpper)} — KURIKULUM MERDEKA PENDEKATAN DEEP LEARNING &amp; INTEGRASI RAPOR PENDIDIKAN
          </td>
        </tr>
      </table>
      <div class="arrow-row">↓</div>
      <table class="bagan-box">
        <tr>
          <td colspan="3" class="bagan-subhdr">LANDASAN PERENCANAAN &amp; HASIL IMPOR RAPOR PENDIDIKAN (PBD)</td>
        </tr>
        <tr>
          <td style="width:34%;"><strong>Visi Sekolah</strong><br/>${escapeHtml(truncateText(profile.visi, 102))}</td>
          <td style="width:34%;"><strong>Regulasi 2025–2026</strong><br/>Permendikdasmen No. 3, 9, 10, 11, 12, 13, 26/2025; No. 1/2026; BSKAP 046/2025</td>
          <td style="width:32%;"><strong>Data Rapor Pendidikan</strong><br/>Rata-rata Skor: ${escapeHtml(avgScore)} | ${irbItems.length} Prioritas IRB | ${indicators.length} Indikator</td>
        </tr>
      </table>
      <div class="arrow-row">↓</div>
      <table class="bagan-box">
        <tr>
          <td colspan="3" class="bagan-subhdr">KERANGKA PENDEKATAN PEMBELAJARAN MENDALAM (DEEP LEARNING)</td>
        </tr>
        <tr>
          <td style="width:33%;"><strong>3 Prinsip Pembelajaran</strong><br/>1. Berkesadaran (Mindful)<br/>2. Bermakna (Meaningful)<br/>3. Menggembirakan (Joyful)</td>
          <td style="width:34%;"><strong>3 Pengalaman Belajar</strong><br/>1. Memahami (Konseptual)<br/>2. Mengaplikasi (Kontekstual)<br/>3. Merefleksi (Regulasi Diri)</td>
          <td style="width:33%;"><strong>4 Kerangka Pembelajaran</strong><br/>1. Praktik Pedagogis • 2. Kemitraan<br/>3. Lingkungan Belajar • 4. Digital</td>
        </tr>
      </table>
      <div class="arrow-row">↓</div>
      <table class="bagan-box">
        <tr>
          <td class="bagan-hdr" style="width:50%;">I. BIDANG KURIKULUM, PEMBELAJARAN &amp; KESISWAAN<br/><span style="font-weight:normal; font-size:7pt;">Komponen 1 &amp; 7 | SNP: SKL, Isi, Proses, Penilaian</span></td>
          <td class="bagan-hdr" style="width:50%;">II. BIDANG TATA KELOLA, SDM &amp; PEMBIAYAAN<br/><span style="font-weight:normal; font-size:7pt;">Komponen 2, 3, 5 &amp; 6 | SNP: PTK, Pengelolaan, Pembiayaan</span></td>
        </tr>
        <tr>
          <td>
            <ul style="margin:1px 0 1px 13px; padding:0;">
              <li>KSP Deep Learning, modul ajar berdiferensiasi &amp; asesmen autentik</li>
              <li>Literasi (${escapeHtml(formatIndInline(indLit, 'Penguatan'))}), Numerasi (${escapeHtml(formatIndInline(indNum, 'Penguatan'))}) &amp; Simulasi TKA</li>
              <li>Kokurikuler 8 Dimensi Profil Lulusan &amp; 7 KAIH</li>
              <li>Kesiapan B. Inggris (Kls III) &amp; KKA (Kls V–VI), SPMB tanpa calistung</li>
            </ul>
          </td>
          <td>
            <ul style="margin:1px 0 1px 13px; padding:0;">
              <li>Digitalisasi administrasi, RKT/RKAS PBD &amp; BOSP/ARKAS WTP</li>
              <li>Kombel internal (2x/bln), Ruang GTK, pelatihan PMKKA &amp; PPG</li>
              <li>Pemenuhan beban kerja guru 37,5 jam/mgg (Permendikdasmen 11/2025)</li>
              <li>Optimalisasi usulan PIP &amp; disiplin/Peraturan Akademik</li>
            </ul>
          </td>
        </tr>
        <tr>
          <td class="bagan-hdr">III. BIDANG SARANA PRASARANA &amp; BUDAYA SEKOLAH<br/><span style="font-weight:normal; font-size:7pt;">Komponen 4 &amp; 9 | SNP: Sarpras, Pengelolaan</span></td>
          <td class="bagan-hdr">IV. BIDANG PERAN SERTA MASYARAKAT &amp; FOKUS PRIORITAS PBD<br/><span style="font-weight:normal; font-size:7pt;">Komponen 8 &amp; Sorotan Rekomendasi Prioritas (IRB)</span></td>
        </tr>
        <tr>
          <td>
            <ul style="margin:1px 0 1px 13px; padding:0;">
              <li>Pemeliharaan kelas/perabot/Mushola &amp; penambahan perangkat TIK</li>
              <li>Revitalisasi toilet ideal (1:40 Pi, 1:60 Pa) &amp; air bersih 100%</li>
              <li>Pembangunan pagar sekolah &amp; penataan taman hijau</li>
              <li>Penguatan Tim TPPK, Sekolah Ramah Anak &amp; pembiasaan PHBS</li>
            </ul>
          </td>
          <td>
            <ul style="margin:1px 0 1px 13px; padding:0;">
              <li>Revitalisasi Komite, Kelas Parenting gawai bijak &amp; MoU UKS/Polsek/Perpusda</li>
              ${baganPrioritasLines}
            </ul>
          </td>
        </tr>
      </table>
      <div class="arrow-row">↓</div>
      <table class="bagan-box">
        <tr>
          <td class="bagan-subhdr">
            MONEV BERKELANJUTAN (2x/TAHUN) → MUARA: DELAPAN DIMENSI PROFIL LULUSAN (PERMENDIKDASMEN 10/2025)<br/>
            <span style="font-weight:normal;">1. Keimanan &amp; Ketakwaan • 2. Kewargaan • 3. Penalaran Kritis • 4. Kreativitas • 5. Kolaborasi • 6. Kemandirian • 7. Kesehatan • 8. Komunikasi</span>
          </td>
        </tr>
      </table>
    </div>

    <div class="page-break"></div>
    <div class="keep-with-next" style="page-break-inside:avoid; break-inside:avoid; page-break-after:avoid; break-after:avoid;">
      <h3 class="sec-title" style="margin-top:0;">B. Matriks Program Strategis 9 Komponen (Terintegrasi Rekon Prioritas &amp; Keseluruhan)</h3>
      <p class="body-p indent">
        Matriks di bawah ini menggabungkan program inti RKJM dengan seluruh poin hasil impor Rekomendasi
        Prioritas dan Rekomendasi Keseluruhan Rapor Pendidikan yang dipetakan otomatis ke sembilan
        komponen sekolah:
      </p>
    </div>
    ${RKJM_COMPONENTS.map((comp) => buildComponentSection(comp)).join('')}
  </div>

  <!-- HALAMAN 10: BAB VII PENUTUP & PENGESAHAN -->
  <div class="page-break">
    <h2 class="doc-title">BAB VII<br/>PENUTUP</h2>

    <p class="body-p indent">
      Rencana Kerja Jangka Menengah (RKJM) ${escapeHtml(schoolUpper)} periode ${escapeHtml(periodeRkjm)} ini
      merupakan pedoman perencanaan strategis yang bersifat dinamis dan dimutakhirkan secara berkelanjutan
      selaras dengan hasil Rapor Pendidikan tahunan serta kebijakan pendidikan nasional. Keberhasilan
      pencapaian seluruh sasaran dan tindak lanjut Rekomendasi Prioritas maupun Rekomendasi Keseluruhan
      menuntut sinergi erat antara kepala sekolah, dewan pendidik, tenaga kependidikan, pengawas sekolah,
      Komite Sekolah, orang tua murid, serta instansi terkait.
    </p>
    <p class="body-p indent">
      Dengan tersusunnya dokumen RKJM ini, ${escapeHtml(schoolUpper)} bersama seluruh pemangku kepentingan
      berkomitmen mengawal dan melaksanakan seluruh program yang telah ditetapkan guna mewujudkan layanan
      pendidikan dasar yang bermutu, inklusif, dan melahirkan lulusan unggul sesuai Delapan Dimensi Profil Lulusan.
    </p>

    <div class="sig-wrap" style="page-break-inside:avoid; break-inside:avoid; margin-top:18px;">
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

      <table class="plain-table" style="margin-top:14px; page-break-inside:avoid; break-inside:avoid;">
        <tr>
          <td style="width:50%; text-align:center; vertical-align:top;">
            Menyetujui,<br/>Ketua Komite Sekolah
            <div style="height:54px;"></div>
            <strong><u>${escapeHtml(komite)}</u></strong>
          </td>
          <td style="width:50%; text-align:center; vertical-align:top;">
            Menetapkan,<br/>Kepala Sekolah
            <div style="height:54px;"></div>
            <strong><u>${escapeHtml(kepala)}</u></strong><br/>
            NIP. ${escapeHtml(nipKepala)}
          </td>
        </tr>
      </table>

      <div style="text-align:center; margin-top:18px; font-size:10.2pt; page-break-inside:avoid; break-inside:avoid;">
        Mengetahui,<br/>
        ${escapeHtml(profile.pejabatMengetahuiLabel || 'Pengawas Sekolah / Kepala Dinas Pendidikan')}
        <div style="height:54px;"></div>
        <strong><u>${escapeHtml(pengawas)}</u></strong><br/>
        NIP. ${escapeHtml(nipPengawas)}
      </div>
    </div>
  </div>

</body>
</html>`
    .replace(/<td class="tbl-hdr-cell"/gi, '<td bgcolor="#990000" class="tbl-hdr-cell"')
    .replace(/<td([^>]*)class="bagan-hdr"([^>]*)style="([^"]*)"/gi, '<td bgcolor="#990000"$1class="bagan-hdr"$2style="background-color:#990000; color:#ffffff; font-weight:bold; text-align:center; -webkit-print-color-adjust:exact; print-color-adjust:exact; $3"')
    .replace(/<td([^>]*)class="bagan-hdr"(?![^>]*style=)([^>]*)>/gi, '<td bgcolor="#990000"$1class="bagan-hdr"$2 style="background-color:#990000; color:#ffffff; font-weight:bold; text-align:center; -webkit-print-color-adjust:exact; print-color-adjust:exact;">')
    .replace(/<td([^>]*)class="bagan-subhdr"([^>]*)>/gi, '<td bgcolor="#f1f5f9"$1class="bagan-subhdr"$2 style="background-color:#f1f5f9; color:#111827; font-weight:bold; text-align:center; -webkit-print-color-adjust:exact; print-color-adjust:exact;">')
    .replace(/<tr style="background-color:#fdf2f2;">/gi, '<tr bgcolor="#fdf2f2" style="background-color:#fdf2f2; -webkit-print-color-adjust:exact; print-color-adjust:exact;">')
    .replace(/<tr style="background:#f1f5f9; font-weight:bold;">/gi, '<tr bgcolor="#f1f5f9" style="background-color:#f1f5f9; font-weight:bold; -webkit-print-color-adjust:exact; print-color-adjust:exact;">')
    .replace(/<span class="badge-red">/gi, '<span class="badge-red" style="display:inline-block; border:1px solid #990000; background-color:#fee2e2; color:#7f1d1d; font-size:7.3pt; font-weight:bold; padding:1px 4px; -webkit-print-color-adjust:exact; print-color-adjust:exact;">')
    .replace(/<span class="badge-blue">/gi, '<span class="badge-blue" style="display:inline-block; border:1px solid #1e40af; background-color:#dbeafe; color:#1e3a8a; font-size:7.3pt; font-weight:bold; padding:1px 4px; -webkit-print-color-adjust:exact; print-color-adjust:exact;">');
}
