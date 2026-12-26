import {
  BkuRecord,
  DataEnrichmentRow,
  IdentitasSekolah,
  RapbsRow,
  RegisterBulananData,
  RekonBulananSheetRow,
  RekonKomponenRow,
  RekonSheetData,
  SummaryBku,
  TaxSheetRow,
} from '../types/bosmart';
import { BULAN_INDO, fmt, getMonthKey, parseDateFlexible, parseExcelNumber } from './formatters';

export function recalculateBkuSaldo(records: BkuRecord[]): BkuRecord[] {
  let running = 0;
  return records.map((r) => {
    const penerimaan = Number(r.penerimaan) || 0;
    const pengeluaran = Number(r.pengeluaran) || 0;
    running = running + penerimaan - pengeluaran;
    return {
      ...r,
      penerimaan,
      pengeluaran,
      saldo: running,
    };
  });
}

export function isTaxTransaction(record: BkuRecord): boolean {
  const uraian = (record.uraian || '').trim().toUpperCase();
  if (!uraian) return false;
  if (
    uraian.includes('PPN') ||
    uraian.includes('PPH') ||
    uraian.includes('PAJAK') ||
    uraian.includes('PUNGUT') ||
    /\bPB\s*1\b/.test(uraian) ||
    uraian.includes('PBB')
  ) {
    return true;
  }
  return uraian.includes('SETOR') && !uraian.includes('TUNAI') && !uraian.includes('BANK');
}

export function isTerimaDanaBosp(record: BkuRecord): boolean {
  const uraian = (record.uraian || '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!uraian) return false;
  if (isTaxTransaction(record)) return false;
  return uraian.includes('TERIMA DANA BOSP');
}

export function calculateSummaryFromBku(records: BkuRecord[]): SummaryBku {
  let penerimaan = 0;
  let pengeluaran = 0;
  records.forEach((r) => {
    if (isTaxTransaction(r)) return;
    if (isTerimaDanaBosp(r)) {
      penerimaan += Number(r.penerimaan) || 0;
    }
    pengeluaran += Number(r.pengeluaran) || 0;
  });
  return {
    penerimaan,
    pengeluaran,
    saldo: penerimaan - pengeluaran,
  };
}

export interface MonthlyReconciliationRow {
  monthCode: string;
  monthName: string;
  penerimaan: number;
  pengeluaran: number;
  surplusDefisit: number;
  saldoKumulatif: number;
  jumlahTransaksi: number;
}

export function calculateReconciliation(records: BkuRecord[]): {
  rows: MonthlyReconciliationRow[];
  totalPenerimaan: number;
  totalPengeluaran: number;
  saldoAkhir: number;
  tahap1Pengeluaran: number;
  tahap2Pengeluaran: number;
  isBalanced: boolean;
} {
  const map = new Map<string, { penerimaan: number; pengeluaran: number; count: number }>();
  for (let i = 1; i <= 12; i++) {
    map.set(String(i).padStart(2, '0'), { penerimaan: 0, pengeluaran: 0, count: 0 });
  }

  records.forEach((r) => {
    const mk = getMonthKey(r.tanggal) || '01';
    const current = map.get(mk) || { penerimaan: 0, pengeluaran: 0, count: 0 };
    current.penerimaan += Number(r.penerimaan) || 0;
    current.pengeluaran += Number(r.pengeluaran) || 0;
    current.count += 1;
    map.set(mk, current);
  });

  let kumulatif = 0;
  let totalPenerimaan = 0;
  let totalPengeluaran = 0;
  let tahap1Pengeluaran = 0;
  let tahap2Pengeluaran = 0;

  const rows: MonthlyReconciliationRow[] = BULAN_INDO.map((name, idx) => {
    const code = String(idx + 1).padStart(2, '0');
    const bucket = map.get(code)!;
    const diff = bucket.penerimaan - bucket.pengeluaran;
    kumulatif += diff;
    totalPenerimaan += bucket.penerimaan;
    totalPengeluaran += bucket.pengeluaran;

    if (idx < 6) tahap1Pengeluaran += bucket.pengeluaran;
    else tahap2Pengeluaran += bucket.pengeluaran;

    return {
      monthCode: code,
      monthName: name,
      penerimaan: bucket.penerimaan,
      pengeluaran: bucket.pengeluaran,
      surplusDefisit: diff,
      saldoKumulatif: kumulatif,
      jumlahTransaksi: bucket.count,
    };
  });

  return {
    rows,
    totalPenerimaan,
    totalPengeluaran,
    saldoAkhir: totalPenerimaan - totalPengeluaran,
    tahap1Pengeluaran,
    tahap2Pengeluaran,
    isBalanced: kumulatif === totalPenerimaan - totalPengeluaran,
  };
}

export interface TaxCategorySummary {
  jenis: string;
  dipungut: number;
  disetor: number;
  sisaBelumSetor: number;
  jumlahTransaksi: number;
}

export interface TaxMatchedRow {
  tanggal: string;
  no_bukti: string;
  uraian: string;
  jenis: string;
  status: 'Pungut' | 'Setor';
  nominal: number;
}

export function calculateTaxSummary(records: BkuRecord[]): {
  categories: TaxCategorySummary[];
  matchedRows: TaxMatchedRow[];
  totalDipungut: number;
  totalDisetor: number;
  totalBelumSetor: number;
} {
  const buckets: Record<string, TaxCategorySummary> = {
    PPN: { jenis: 'PPN (Pajak Pertambahan Nilai)', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH21: { jenis: 'PPh Pasal 21', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH22: { jenis: 'PPh Pasal 22', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH23: { jenis: 'PPh Pasal 23', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    DAERAH: { jenis: 'Pajak Daerah / Restoran', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
  };

  const matchedRows: TaxMatchedRow[] = [];

  records.forEach((r) => {
    const uraian = (r.uraian || '').toUpperCase();
    const isTaxKeyword =
      uraian.includes('PPN') ||
      uraian.includes('PPH') ||
      uraian.includes('PAJAK') ||
      uraian.includes('PUNGUT') ||
      uraian.includes('SETOR');

    if (!isTaxKeyword) return;

    let key = '';
    if (uraian.includes('PPN')) key = 'PPN';
    else if (uraian.includes('21')) key = 'PPH21';
    else if (uraian.includes('22')) key = 'PPH22';
    else if (uraian.includes('23')) key = 'PPH23';
    else if (uraian.includes('DAERAH') || uraian.includes('RESTORAN') || uraian.includes('PB1') || uraian.includes('MAKAN')) {
      key = 'DAERAH';
    } else if (uraian.includes('PAJAK')) {
      key = 'PPN';
    }

    if (!key) return;

    const masuk = Number(r.penerimaan) || 0;
    const keluar = Number(r.pengeluaran) || 0;
    if (masuk === 0 && keluar === 0) return;

    const isSetor = keluar > 0 && (uraian.includes('SETOR') || masuk === 0);
    const nominal = isSetor ? keluar : masuk || keluar;
    const status: 'Pungut' | 'Setor' = isSetor ? 'Setor' : 'Pungut';

    if (status === 'Pungut') {
      buckets[key].dipungut += nominal;
    } else {
      buckets[key].disetor += nominal;
    }
    buckets[key].jumlahTransaksi += 1;

    matchedRows.push({
      tanggal: r.tanggal,
      no_bukti: r.no_bukti,
      uraian: r.uraian,
      jenis: buckets[key].jenis,
      status,
      nominal,
    });
  });

  const categories = Object.values(buckets).map((b) => ({
    ...b,
    sisaBelumSetor: b.dipungut - b.disetor,
  }));

  const totalDipungut = categories.reduce((acc, c) => acc + c.dipungut, 0);
  const totalDisetor = categories.reduce((acc, c) => acc + c.disetor, 0);

  return {
    categories,
    matchedRows,
    totalDipungut,
    totalDisetor,
    totalBelumSetor: totalDipungut - totalDisetor,
  };
}

export function parseCsvToMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function parseTaxSheetNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const raw = String(val ?? '').trim();
  if (!raw || raw === '-') return 0;
  // Handle Indonesian formatted integers like "283.477" or "2.572.900" or "Rp 84.000"
  const cleaned = raw.replace(/rp/gi, '').replace(/\s+/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    const normalized = cleaned.replace(/,/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  return parseExcelNumber(raw);
}

export function hasTaxSheetStructure(matrix: unknown[][]): boolean {
  if (!Array.isArray(matrix) || matrix.length === 0) return false;
  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const joined = r.map(norm).join(' | ');
    if (
      joined.includes('URAIAN') &&
      (joined.includes('JENIS SETORAN') ||
        joined.includes('JUMLAH SETORAN') ||
        joined.includes('MATA ANGGARAN') ||
        joined.includes('KODE BILLING'))
    ) {
      return true;
    }
  }
  return false;
}

export function parseTaxSheetMatrix(matrix: unknown[][]): TaxSheetRow[] {
  if (!Array.isArray(matrix) || matrix.length === 0) return [];

  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

  // Detect header row within first 15 rows
  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const joined = r.map(norm).join(' | ');
    if (
      joined.includes('URAIAN') &&
      (joined.includes('JENIS SETORAN') ||
        joined.includes('JUMLAH SETORAN') ||
        joined.includes('MATA ANGGARAN') ||
        joined.includes('KODE BILLING'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const startIdx = headerIdx >= 0 ? headerIdx + 1 : 4;
  const headerRow = headerIdx >= 0 && Array.isArray(matrix[headerIdx]) ? matrix[headerIdx].map(norm) : [];

  const findCol = (patterns: string[], fallback: number): number => {
    for (const p of patterns) {
      for (let c = 0; c < headerRow.length; c += 1) {
        if (headerRow[c].includes(p)) return c;
      }
    }
    return fallback;
  };

  const colNo = headerRow.length > 0 ? findCol(['NO.'], 0) : 0;
  const colNoReg = findCol(['REGISTRASI', 'NO. BUKTI', 'BUKTI', 'NO REG'], 1);
  const colUraian = findCol(['URAIAN'], 2);
  const colNilai = findCol(['NILAI BELANJA', 'DPP', 'NILAI'], 3);
  const colJenis = findCol(['JENIS SETORAN', 'JENIS PAJAK', 'JENIS'], 4);
  const colJumlah = findCol(['JUMLAH SETORAN', 'JUMLAH PAJAK', 'NOMINAL', 'SETORAN'], 5);
  const colTglTx = findCol(['TANGGAL TRANSAKSI', 'TGL TRANSAKSI', 'TANGGAL'], 6);
  const colMata = findCol(['MATA ANGGARAN', 'MAP', 'KODE AKUN', 'KAP'], 7);
  const colBilling = findCol(['BILLING', 'KODE BILLING', 'NTPN'], 8);
  const colTglBayar = findCol(['TANGGAL BAYAR', 'TGL BAYAR', 'TANGGAL SETOR'], 9);

  // Careful: "NO." might match "NOMOR REGISTRASI" if we aren't exact — re-resolve colNo strictly
  const exactNoIdx = headerRow.findIndex((h) => h === 'NO' || h === 'NO.');
  const finalColNo = exactNoIdx >= 0 ? exactNoIdx : colNo;

  const result: TaxSheetRow[] = [];
  for (let i = startIdx; i < matrix.length; i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;

    const no = String(r[finalColNo] ?? '').trim();
    const noRegistrasi = String(r[colNoReg] ?? '').trim();
    const uraian = String(r[colUraian] ?? '').trim();
    const nilaiBelanja = parseTaxSheetNumber(r[colNilai]);
    const jenisSetoran = String(r[colJenis] ?? '').trim();
    const jumlahSetoran = parseTaxSheetNumber(r[colJumlah]);
    const tanggalTransaksi = String(r[colTglTx] ?? '').trim();
    const mataAnggaran = String(r[colMata] ?? '').trim();
    const kodeBilling = String(r[colBilling] ?? '').trim();
    const tanggalBayar = String(r[colTglBayar] ?? '').trim();

    // Skip blank / stray number rows (e.g., row 26 with only "1" in col A)
    if (!uraian && !jenisSetoran && jumlahSetoran === 0 && !kodeBilling) {
      continue;
    }
    const upperUraian = uraian.toUpperCase();
    const upperNo = no.toUpperCase();
    const upperJenis = jenisSetoran.toUpperCase();
    if (
      upperNo === 'TOTAL' ||
      upperNo === 'JUMLAH' ||
      upperUraian === 'TOTAL' ||
      upperUraian === 'JUMLAH' ||
      upperJenis === 'TOTAL' ||
      upperJenis === 'JUMLAH'
    ) {
      continue;
    }

    result.push({
      no: no || String(result.length + 1),
      noRegistrasi,
      uraian,
      nilaiBelanja,
      jenisSetoran,
      jumlahSetoran,
      tanggalTransaksi,
      mataAnggaran,
      kodeBilling,
      tanggalBayar,
    });
  }

  return result;
}

export function classifyTaxSheetRowKey(row: TaxSheetRow): 'PPN' | 'PPH21' | 'PPH22' | 'PPH23' | 'DAERAH' {
  const mapCode = (row.mataAnggaran || '').replace(/\s+/g, '');
  const jenis = (row.jenisSetoran || '').toUpperCase();
  const uraian = (row.uraian || '').toUpperCase();
  const text = `${jenis} ${uraian}`;

  if (mapCode.includes('411211') || jenis.includes('PPN')) return 'PPN';
  if (mapCode.includes('411121') || /PPH\s*21|PASAL\s*21/.test(jenis)) return 'PPH21';
  if (mapCode.includes('411122') || /PPH\s*22|PASAL\s*22/.test(jenis)) return 'PPH22';
  if (mapCode.includes('411124') || /PPH\s*23|PASAL\s*23/.test(jenis)) return 'PPH23';
  if (
    mapCode.includes('411128') ||
    jenis.includes('DAERAH') ||
    jenis.includes('RESTORAN') ||
    jenis.includes('PB1')
  ) {
    return 'DAERAH';
  }

  if (text.includes('PPN')) return 'PPN';
  if (/PPH\s*21|PASAL\s*21/.test(text)) return 'PPH21';
  if (/PPH\s*22|PASAL\s*22/.test(text)) return 'PPH22';
  if (/PPH\s*23|PASAL\s*23/.test(text)) return 'PPH23';
  if (text.includes('DAERAH') || text.includes('RESTORAN') || text.includes('PB1') || text.includes('HOTEL')) {
    return 'DAERAH';
  }
  return 'PPN';
}

export function isTaxSheetRowPaid(row: TaxSheetRow): boolean {
  const tglBayar = (row.tanggalBayar || '').trim();
  if (tglBayar && tglBayar !== '-') return true;
  const jenis = (row.jenisSetoran || '').toUpperCase();
  return jenis.includes('SUDAH BAYAR') || jenis.includes('LUNAS');
}

export function summarizeTaxSheetRows(rows: TaxSheetRow[]): {
  categories: TaxCategorySummary[];
  totalDipungut: number;
  totalDisetor: number;
  totalBelumSetor: number;
} {
  const buckets: Record<string, TaxCategorySummary> = {
    PPN: { jenis: 'PPN (Pajak Pertambahan Nilai)', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH21: { jenis: 'PPh Pasal 21', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH22: { jenis: 'PPh Pasal 22', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    PPH23: { jenis: 'PPh Pasal 23', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
    DAERAH: { jenis: 'Pajak Daerah / Restoran', dipungut: 0, disetor: 0, sisaBelumSetor: 0, jumlahTransaksi: 0 },
  };

  rows.forEach((row) => {
    const key = classifyTaxSheetRowKey(row);
    const nominal = Number(row.jumlahSetoran) || 0;
    buckets[key].jumlahTransaksi += 1;
    buckets[key].dipungut += nominal;
    if (isTaxSheetRowPaid(row)) {
      buckets[key].disetor += nominal;
    }
  });

  const categories = Object.values(buckets).map((b) => ({
    ...b,
    sisaBelumSetor: b.dipungut - b.disetor,
  }));

  const totalDipungut = categories.reduce((acc, c) => acc + c.dipungut, 0);
  const totalDisetor = categories.reduce((acc, c) => acc + c.disetor, 0);

  return {
    categories,
    totalDipungut,
    totalDisetor,
    totalBelumSetor: totalDipungut - totalDisetor,
  };
}

export interface ComponentUsageItem {
  kode: string;
  namaKomponen: string;
  realisasi: number;
  persentase: number;
  jumlahTransaksi: number;
}

const BOSP_KOMPONEN_LABELS: Record<string, string> = {
  '01': 'Penerimaan Peserta Didik Baru (PPDB)',
  '02': 'Pengembangan Perpustakaan & Layanan Pojok Baca',
  '03': 'Pelaksanaan Kegiatan Pembelajaran & Bermain',
  '04': 'Pelaksanaan Evaluasi/Asesmen Pembelajaran',
  '05': 'Pelaksanaan Administrasi Kegiatan Satuan Pendidikan',
  '06': 'Pengembangan Profesi Pendidik dan Tenaga Kependidikan',
  '07': 'Pembiayaan Langganan Daya dan Jasa',
  '08': 'Pemeliharaan Sarana dan Prasarana Sekolah',
  '09': 'Penyediaan Alat Multimedia Pembelajaran',
  '10': 'Pembayaran Honorarium',
  '11': 'Kegiatan Lainnya / Pajak & Operasional',
};

export function calculateComponentUsage(
  records: BkuRecord[],
  rapbsRows: RapbsRow[]
): {
  items: ComponentUsageItem[];
  totalRealisasi: number;
  totalAnggaranRapbs: number;
  sisaAnggaran: number;
} {
  const grouped = new Map<string, { realisasi: number; count: number; sampleLabel: string }>();
  let totalRealisasi = 0;

  records.forEach((r) => {
    const keluar = Number(r.pengeluaran) || 0;
    if (keluar <= 0) return;

    const kode = (r.kode_kegiatan || '').trim() || 'Lainnya';
    const prefix = kode.split('.')[0].padStart(2, '0');
    const groupKey = kode;

    const prev = grouped.get(groupKey) || {
      realisasi: 0,
      count: 0,
      sampleLabel: BOSP_KOMPONEN_LABELS[prefix] || `Kegiatan Kode ${kode}`,
    };

    prev.realisasi += keluar;
    prev.count += 1;
    grouped.set(groupKey, prev);
    totalRealisasi += keluar;
  });

  const items: ComponentUsageItem[] = Array.from(grouped.entries())
    .map(([kode, info]) => ({
      kode,
      namaKomponen: info.sampleLabel,
      realisasi: info.realisasi,
      persentase: totalRealisasi > 0 ? (info.realisasi / totalRealisasi) * 100 : 0,
      jumlahTransaksi: info.count,
    }))
    .sort((a, b) => b.realisasi - a.realisasi);

  let totalAnggaranRapbs = 0;
  rapbsRows.forEach((row) => {
    const vals = [row.bu, row.bv, row.bw, row.bx, row.by, row.bz, row.ca, row.cb, row.cc, row.cd, row.ce, row.cf];
    vals.forEach((v) => {
      totalAnggaranRapbs += parseExcelNumber(v);
    });
  });

  return {
    items,
    totalRealisasi,
    totalAnggaranRapbs,
    sisaAnggaran: totalAnggaranRapbs > 0 ? totalAnggaranRapbs - totalRealisasi : 0,
  };
}

export function buildDenominationsFromAmount(amount: number) {
  let rem = Math.max(0, Math.round(amount));
  const take = (denom: number) => {
    const count = Math.floor(rem / denom);
    rem -= count * denom;
    return { lembar: count, subtotal: count * denom };
  };

  const k100k = take(100000);
  const k50k = take(50000);
  const k20k = take(20000);
  const k10k = take(10000);
  const k5k = take(5000);
  const k2k = take(2000);
  const k1k = take(1000);

  const l500 = take(500);
  const l200 = take(200);
  const l100 = take(100);

  const subKertasNum =
    k100k.subtotal +
    k50k.subtotal +
    k20k.subtotal +
    k10k.subtotal +
    k5k.subtotal +
    k2k.subtotal +
    k1k.subtotal;

  const subLogamNum = l500.subtotal + l200.subtotal + l100.subtotal;

  return {
    k100k,
    k50k,
    k20k,
    k10k,
    k5k,
    k2k,
    k1k,
    subKertas: `Rp ${fmt(subKertasNum)}`,
    subKertasNum,
    l500,
    l200,
    l100,
    subLogam: `Rp ${fmt(subLogamNum)}`,
    subLogamNum,
    sisaPecahanKecil: rem,
  };
}

export function calculateRegisterBulananLocal(
  records: BkuRecord[],
  bulanPilihan: string,
  identitas: IdentitasSekolah,
  customBankAmount?: number
): RegisterBulananData {
  const targetMonthNum = parseInt(bulanPilihan, 10) || 1;
  let penerimaanBulanIni = 0;
  let pengeluaranBulanIni = 0;
  let saldoSebelumnya = 0;
  let lastPrevDate = '-';

  records.forEach((r) => {
    const d = parseDateFlexible(r.tanggal);
    const monthNum = d ? d.getMonth() + 1 : 1;
    const p = Number(r.penerimaan) || 0;
    const k = Number(r.pengeluaran) || 0;

    if (monthNum < targetMonthNum) {
      saldoSebelumnya += p - k;
      if (d) {
        lastPrevDate = `${String(d.getDate()).padStart(2, '0')} ${BULAN_INDO[d.getMonth()]} ${d.getFullYear()}`;
      }
    } else if (monthNum === targetMonthNum) {
      penerimaanBulanIni += p;
      pengeluaranBulanIni += k;
    }
  });

  const totalPenerimaan = saldoSebelumnya + penerimaanBulanIni;
  const totalPengeluaran = pengeluaranBulanIni;
  const saldoBuku = totalPenerimaan - totalPengeluaran;

  const bankVal = customBankAmount !== undefined ? Math.min(Math.max(0, customBankAmount), Math.max(0, saldoBuku)) : 0;
  const kasTunaiTarget = Math.max(0, saldoBuku - bankVal);
  const denoms = buildDenominationsFromAmount(kasTunaiTarget);
  const totalTunaiTerhitung = denoms.subKertasNum + denoms.subLogamNum;
  const jumlahKas = totalTunaiTerhitung + bankVal;
  const selisih = saldoBuku - jumlahKas;

  if (lastPrevDate === '-' && targetMonthNum > 1) {
    const prevYear = new Date().getFullYear();
    const lastDayPrev = new Date(prevYear, targetMonthNum - 1, 0);
    lastPrevDate = `${lastDayPrev.getDate()} ${BULAN_INDO[targetMonthNum - 2]} ${prevYear}`;
  }

  return {
    identitas,
    tanggalLalu: lastPrevDate,
    jumlahpenerimaan: fmt(totalPenerimaan),
    jumlahpengeluaran: fmt(totalPengeluaran),
    saldobuku: fmt(saldoBuku),
    kasTunai: fmt(totalTunaiTerhitung),
    bank: `Rp ${fmt(bankVal)}`,
    suratBerharga: '-',
    jumlahKas: `Rp ${fmt(jumlahKas)}`,
    selisih: fmt(selisih),
    rincianUang: {
      k100k: denoms.k100k,
      k50k: denoms.k50k,
      k20k: denoms.k20k,
      k10k: denoms.k10k,
      k5k: denoms.k5k,
      k2k: denoms.k2k,
      k1k: denoms.k1k,
      subKertas: denoms.subKertas,
      l500: denoms.l500,
      l200: denoms.l200,
      l100: denoms.l100,
      subLogam: denoms.subLogam,
    },
    raw: {
      penerimaan: totalPenerimaan,
      pengeluaran: totalPengeluaran,
      saldoBuku,
      kasTunai: totalTunaiTerhitung,
      bank: bankVal,
    },
  };
}

export function hasRekonSheetStructure(matrix: unknown[][]): boolean {
  if (!Array.isArray(matrix) || matrix.length === 0) return false;
  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

  let hasKomponen = false;
  let hasBulanan = false;

  for (let i = 0; i < Math.min(matrix.length, 45); i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const joined = r.map(norm).join(' | ');
    if (
      joined.includes('KOMPONEN PENGGUNAAN') ||
      (joined.includes('ANGGARAN') && joined.includes('REALISASI'))
    ) {
      hasKomponen = true;
    }
    if (
      joined.includes('PENERIMAAN') &&
      joined.includes('PENGELUARAN') &&
      joined.includes('SALDO')
    ) {
      hasBulanan = true;
    }
  }
  return hasKomponen || hasBulanan;
}

export function parseRekonSheetMatrix(matrix: unknown[][]): RekonSheetData {
  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

  const text = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim();

  const komponenRows: RekonKomponenRow[] = [];
  let totalAnggaran = 0;
  let totalTahap1 = 0;
  let totalTahap2 = 0;
  let totalRealisasi = 0;
  let foundKomponenTotal = false;

  const bulananRows: RekonBulananSheetRow[] = [];
  let bulananTotalPenerimaan = 0;
  let bulananTotalPengeluaran = 0;
  let bulananSaldoAkhir = 0;
  let bulananSelisih: number | null = null;
  let foundBulananTotal = false;
  let periodeLabel = '';

  let section: 'none' | 'komponen' | 'bulanan' = 'none';

  for (let i = 0; i < matrix.length; i += 1) {
    const rawRow = Array.isArray(matrix[i]) ? matrix[i] : [];
    const colA = text(rawRow[0]);
    const colANorm = norm(rawRow[0]);
    const colB = text(rawRow[1]);
    const colC = text(rawRow[2]);
    const colD = text(rawRow[3]);
    const colE = text(rawRow[4]);
    const joined = rawRow.slice(0, 6).map(norm).join(' | ');

    if (!colA && !colB && !colC && !colD && !colE) {
      continue;
    }

    // Deteksi awal bagian 1: Komponen Penggunaan Dana BOS
    if (
      joined.includes('KOMPONEN PENGGUNAAN') ||
      (colANorm.includes('KOMPONEN') && joined.includes('ANGGARAN'))
    ) {
      section = 'komponen';
      continue;
    }

    // Deteksi awal bagian 2: Rekap Bulanan (Saldo Awal / Penerimaan / Pengeluaran / Saldo)
    if (
      joined.includes('PENERIMAAN') &&
      joined.includes('PENGELUARAN') &&
      joined.includes('SALDO')
    ) {
      section = 'bulanan';
      continue;
    }

    if (section === 'komponen') {
      // Lewati baris sub-header seperti "Tahap 1 | Tahap 2 | Total Realisasi" atau "(s/d per. 30 Juni"
      if (
        !colA &&
        (joined.includes('TAHAP 1') ||
          joined.includes('TOTAL REALISASI') ||
          joined.includes('S/D'))
      ) {
        const sub = [colC, colD, colE].find((v) => /s\/d/i.test(v));
        if (sub) periodeLabel = sub.replace(/^\(|\)$/g, '').trim();
        continue;
      }

      const anggaran = parseTaxSheetNumber(rawRow[1]);
      const tahap1 = parseTaxSheetNumber(rawRow[2]);
      const tahap2 = parseTaxSheetNumber(rawRow[3]);
      const realisasi = parseTaxSheetNumber(rawRow[4]);

      if (colANorm === 'JUMLAH' || colANorm === 'TOTAL' || colANorm === 'JUMLAH TOTAL') {
        totalAnggaran = anggaran;
        totalTahap1 = tahap1;
        totalTahap2 = tahap2;
        totalRealisasi = realisasi;
        foundKomponenTotal = true;
        section = 'none';
        continue;
      }

      if (!colA) continue;

      komponenRows.push({
        komponen: colA,
        anggaran,
        tahap1,
        tahap2,
        totalRealisasi: realisasi || tahap1 + tahap2,
      });
      continue;
    }

    if (section === 'bulanan') {
      const penerimaan = parseTaxSheetNumber(rawRow[1]);
      const pengeluaran = parseTaxSheetNumber(rawRow[2]);
      const saldo = parseTaxSheetNumber(rawRow[3]);

      if (
        colANorm.includes('JUMLAH TOTAL') ||
        colANorm === 'JUMLAH' ||
        colANorm === 'TOTAL'
      ) {
        bulananTotalPenerimaan = penerimaan;
        bulananTotalPengeluaran = pengeluaran;
        bulananSaldoAkhir = saldo;
        if (colE !== '') {
          bulananSelisih = parseTaxSheetNumber(rawRow[4]);
        }
        foundBulananTotal = true;
        section = 'none';
        continue;
      }

      if (!colA) continue;

      bulananRows.push({
        bulan: colA,
        penerimaan,
        pengeluaran,
        saldo,
      });
    }
  }

  if (!foundKomponenTotal && komponenRows.length > 0) {
    totalAnggaran = komponenRows.reduce((s, r) => s + r.anggaran, 0);
    totalTahap1 = komponenRows.reduce((s, r) => s + r.tahap1, 0);
    totalTahap2 = komponenRows.reduce((s, r) => s + r.tahap2, 0);
    totalRealisasi = komponenRows.reduce((s, r) => s + r.totalRealisasi, 0);
  }

  if (!foundBulananTotal && bulananRows.length > 0) {
    bulananTotalPenerimaan = bulananRows[0].penerimaan;
    bulananTotalPengeluaran = bulananRows.reduce((s, r) => s + r.pengeluaran, 0);
    bulananSaldoAkhir = bulananRows[bulananRows.length - 1].saldo;
  } else if (bulananTotalPenerimaan === 0 && bulananRows.length > 0) {
    bulananTotalPenerimaan = bulananRows[0].penerimaan;
  }

  return {
    komponenRows,
    totalAnggaran,
    totalTahap1,
    totalTahap2,
    totalRealisasi,
    bulananRows,
    bulananTotalPenerimaan,
    bulananTotalPengeluaran,
    bulananSaldoAkhir,
    bulananSelisih,
    periodeLabel: periodeLabel || undefined,
  };
}

export function analyzeDecimalValue(val: unknown): { isDecimal: boolean; numericValue: number } {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { isDecimal: false, numericValue: 0 };
    return {
      isDecimal: Math.abs(val - Math.round(val)) > 1e-9,
      numericValue: val,
    };
  }

  const raw = String(val ?? '')
    .replace(/rp/gi, '')
    .replace(/\s+/g, '')
    .trim();

  if (!raw || raw === '-') return { isDecimal: false, numericValue: 0 };

  // Ribuan format Indonesia (mis. "2.500.000", "150.000") -> bilangan bulat
  if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) {
    const n = Number(raw.replace(/\./g, ''));
    return { isDecimal: false, numericValue: Number.isFinite(n) ? n : 0 };
  }

  // Ribuan format Inggris (mis. "2,500,000") -> bilangan bulat
  if (/^-?\d{1,3}(,\d{3})+$/.test(raw)) {
    const n = Number(raw.replace(/,/g, ''));
    return { isDecimal: false, numericValue: Number.isFinite(n) ? n : 0 };
  }

  // Bilangan bulat polos (mis. "50", "110000")
  if (/^-?\d+$/.test(raw)) {
    const n = Number(raw);
    return { isDecimal: false, numericValue: Number.isFinite(n) ? n : 0 };
  }

  // Desimal format Indonesia (mis. "1,363636364" atau "1.234,56")
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(raw) || /^-?\d+,\d+$/.test(raw)) {
    const normalized = raw.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    if (!Number.isFinite(n)) return { isDecimal: false, numericValue: 0 };
    return {
      isDecimal: Math.abs(n - Math.round(n)) > 1e-9,
      numericValue: n,
    };
  }

  // Desimal format Inggris (mis. "1.363636364" atau "1,234.56")
  if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(raw) || /^-?\d+\.\d+$/.test(raw)) {
    const normalized = raw.replace(/,/g, '');
    const n = Number(normalized);
    if (!Number.isFinite(n)) return { isDecimal: false, numericValue: 0 };
    return {
      isDecimal: Math.abs(n - Math.round(n)) > 1e-9,
      numericValue: n,
    };
  }

  return { isDecimal: false, numericValue: 0 };
}

export function hasDataEnrichmentStructure(matrix: unknown[][]): boolean {
  if (!Array.isArray(matrix) || matrix.length === 0) return false;
  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const joined = r.map(norm).join(' | ');
    if (
      joined.includes('URAIAN') &&
      (joined.includes('QTY') || joined.includes('HARGA') || joined.includes('JUMLAH'))
    ) {
      return true;
    }
  }
  return false;
}

export function parseDataEnrichmentMatrix(matrix: unknown[][]): {
  totalRows: number;
  decimalRows: DataEnrichmentRow[];
} {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    return { totalRows: 0, decimalRows: [] };
  }

  const norm = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

  const text = (v: unknown) => String(v ?? '').trim();

  let headerIdx = -1;
  for (let i = 0; i < Math.min(matrix.length, 15); i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const joined = r.map(norm).join(' | ');
    if (
      joined.includes('URAIAN') &&
      (joined.includes('QTY') || joined.includes('HARGA') || joined.includes('JUMLAH'))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headerRow =
    headerIdx >= 0 && Array.isArray(matrix[headerIdx]) ? matrix[headerIdx].map(norm) : [];

  const findCol = (patterns: string[], fallback: number): number => {
    for (const p of patterns) {
      const idx = headerRow.findIndex((h) => h.includes(p));
      if (idx >= 0) return idx;
    }
    return fallback;
  };

  const colTanggal = headerIdx >= 0 ? findCol(['TANGGAL', 'TGL'], 0) : 0;
  const colKode = headerIdx >= 0 ? findCol(['KODE KEGIATAN', 'KEGIATAN'], 1) : 1;
  const colUraian = headerIdx >= 0 ? findCol(['URAIAN', 'BARANG'], 2) : 2;
  const colBukti = headerIdx >= 0 ? findCol(['NO. BUKTI', 'NO BUKTI', 'BUKTI'], 3) : 3;
  const colQty = headerIdx >= 0 ? findCol(['QTY', 'VOLUME', 'KUANTITAS'], 4) : 4;
  const colSatuan = headerIdx >= 0 ? findCol(['SATUAN'], 5) : 5;
  const colHarga = headerIdx >= 0 ? findCol(['HARGA'], 6) : 6;
  const colJumlah = headerIdx >= 0 ? findCol(['JUMLAH', 'TOTAL'], 7) : 7;

  const startIdx = headerIdx >= 0 ? headerIdx + 1 : 1;
  let totalRows = 0;
  const decimalRows: DataEnrichmentRow[] = [];

  for (let i = startIdx; i < matrix.length; i += 1) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;

    const tanggal = text(r[colTanggal]);
    const kodeKegiatan = text(r[colKode]);
    const uraian = text(r[colUraian]);
    const noBukti = text(r[colBukti]);
    const qtyRaw = text(r[colQty]);
    const satuan = text(r[colSatuan]);
    const hargaRaw = text(r[colHarga]);
    const jumlahRaw = text(r[colJumlah]);

    if (!tanggal && !kodeKegiatan && !uraian && !noBukti && !qtyRaw && !hargaRaw && !jumlahRaw) {
      continue;
    }

    totalRows += 1;

    const decimalFields: Array<'qty' | 'harga' | 'jumlah'> = [];
    if (analyzeDecimalValue(r[colQty]).isDecimal) decimalFields.push('qty');
    if (analyzeDecimalValue(r[colHarga]).isDecimal) decimalFields.push('harga');
    if (analyzeDecimalValue(r[colJumlah]).isDecimal) decimalFields.push('jumlah');

    if (decimalFields.length > 0) {
      decimalRows.push({
        tanggal,
        kodeKegiatan,
        uraian,
        noBukti,
        qtyRaw,
        satuan,
        hargaRaw,
        jumlahRaw,
        decimalFields,
      });
    }
  }

  return { totalRows, decimalRows };
}
