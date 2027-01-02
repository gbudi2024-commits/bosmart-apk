export interface BkuRecord {
  id_sekolah?: string;
  tanggal: string;
  kode_kegiatan: string;
  kode_rekening: string;
  no_bukti: string;
  uraian: string;
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
  qty?: number;
  kuantitas?: number;
  jumlah?: number;
  satuan?: string;
  harga_satuan?: number;
  tipe_dokumen?: string;
}

export interface IdentitasSekolah {
  id_sekolah?: string;
  npsn?: string;
  namaSekolah: string;
  namaKepsek: string;
  nipKepsek: string;
  skKepsek: string;
  namaBendahara: string;
  nipBendahara: string;
  skBendahara: string;
  namaPbj: string;
  nipPbj: string;
  terkunci?: boolean;
}

export interface SignatureScales {
  kepsek: number;
  bendahara: number;
  pbj: number;
  owner: number;
}

export interface SignaturesConfig {
  kepsek: string;
  bendahara: string;
  pbj: string;
  owner?: string;
  scales?: Partial<SignatureScales>;
}

export interface ShopProfile {
  nama_toko: string;
  logo_toko: string;
  logo_render_url?: string;
  alamat_toko: string;
  pemilik_toko: string;
  telepon_toko: string;
  no_rekening?: string;
}

export interface MenuMakan {
  namaMenu: string;
  harga: number;
  keterangan: string;
  diupdate_pada?: string;
  daftarMenu?: string[];
}

export interface PtkRecord {
  nama: string;
  nip: string;
  jabatan: string;
}

export interface RapbsRow {
  bu: number | string;
  bv: number | string;
  bw: number | string;
  bx: number | string;
  by: number | string;
  bz: number | string;
  ca: number | string;
  cb: number | string;
  cc: number | string;
  cd: number | string;
  ce: number | string;
  cf: number | string;
}

export interface SummaryBku {
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
}

export interface DenominationItem {
  lembar: number;
  subtotal: number;
}

export interface RegisterBulananData {
  identitas: Partial<IdentitasSekolah>;
  tanggalLalu: string;
  jumlahpenerimaan: string;
  jumlahpengeluaran: string;
  saldobuku: string;
  kasTunai: string;
  bank: string;
  suratBerharga?: string;
  jumlahKas: string;
  selisih: string;
  rincianUang: {
    k100k: DenominationItem;
    k50k: DenominationItem;
    k20k: DenominationItem;
    k10k: DenominationItem;
    k5k: DenominationItem;
    k2k: DenominationItem;
    k1k: DenominationItem;
    subKertas: string;
    l500: DenominationItem;
    l200: DenominationItem;
    l100: DenominationItem;
    subLogam: string;
  };
  raw?: {
    penerimaan: number;
    pengeluaran: number;
    saldoBuku: number;
    kasTunai: number;
    bank: number;
  };
}

export interface GasConfig {
  gasApiUrl: string;
  schoolId: string;
  useLocalFallback: boolean;
  externalUrls: {
    rekonsiliasi: string;
    rekapPajak: string;
    komponenPenggunaan: string;
  };
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export type AuthRole = 'school' | 'superadmin';

export type SchoolRegistryStatus = 'active' | 'locked';

export type SchoolConnectionState = 'untested' | 'connected' | 'error' | 'local';

export interface ManagedSchool {
  id: string;
  npsn?: string;
  namaSekolah: string;
  tipe?: string;
  wilayah?: string;
  kecamatan?: string;
  kabupaten?: string;
  kepalaSekolah?: string;
  bendahara?: string;
  username?: string;
  passwordHash?: string;
  password?: string;
  gasApiUrl: string;
  spreadsheetUrl?: string;
  externalUrls: {
    rekonsiliasi: string;
    rekapPajak: string;
    komponenPenggunaan: string;
  };
  useLocalFallback: boolean;
  status: SchoolRegistryStatus;
  aiAutofillEnabled?: boolean;
  connectionState?: SchoolConnectionState;
  lastError?: string;
  lastSyncedAt?: string;
  bkuCount?: number;
  summary?: SummaryBku;
}

export type PrintPaperSize = 'A4' | 'F4' | 'Letter' | 'Legal';

export interface PrintPageSettings {
  enabled: boolean;
  paperSize: PrintPaperSize;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
}

export interface SuperAdminConfig {
  masterGasUrl: string;
  portalSpreadsheetUrl?: string;
  adminUsername: string;
  namaPengelola: string;
  wilayahKerja: string;
  maxSchools: number;
  printSettings?: PrintPageSettings;
}

export interface TaxSheetRow {
  no: string;
  noRegistrasi: string;
  uraian: string;
  nilaiBelanja: number;
  jenisSetoran: string;
  jumlahSetoran: number;
  tanggalTransaksi: string;
  mataAnggaran: string;
  kodeBilling: string;
  tanggalBayar: string;
}

export interface RekonKomponenRow {
  komponen: string;
  anggaran: number;
  tahap1: number;
  tahap2: number;
  totalRealisasi: number;
}

export interface RekonBulananSheetRow {
  bulan: string;
  penerimaan: number;
  pengeluaran: number;
  saldo: number;
}

export interface RekonSheetData {
  komponenRows: RekonKomponenRow[];
  totalAnggaran: number;
  totalTahap1: number;
  totalTahap2: number;
  totalRealisasi: number;
  bulananRows: RekonBulananSheetRow[];
  bulananTotalPenerimaan: number;
  bulananTotalPengeluaran: number;
  bulananSaldoAkhir: number;
  bulananSelisih: number | null;
  periodeLabel?: string;
}

export interface DataEnrichmentRow {
  tanggal: string;
  kodeKegiatan: string;
  uraian: string;
  noBukti: string;
  qtyRaw: string;
  satuan: string;
  hargaRaw: string;
  jumlahRaw: string;
  decimalFields: Array<'qty' | 'harga' | 'jumlah'>;
}

