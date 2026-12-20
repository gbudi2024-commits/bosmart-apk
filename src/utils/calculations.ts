import {
  BkuRecord,
  IdentitasSekolah,
  RapbsRow,
  RegisterBulananData,
  SummaryBku,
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
