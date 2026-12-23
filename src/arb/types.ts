export type ArbAuthRole = 'school' | 'superadmin';

export type ArbConnectionState = 'connected' | 'error' | 'untested' | 'local';
export type ArbSchoolStatus = 'active' | 'locked';

export type AnalisisLockKey = 'honor' | 'gugus' | 'workshop' | 'buku' | 'sarpras';

export type AnalisisLocks = Record<AnalisisLockKey, boolean>;

export interface ArbUserSession {
  success: boolean;
  username?: string;
  nama: string;
  role: string;
  isDemo?: boolean;
  isSuperAdminBypass?: boolean;
}

export interface ArbGrafikProporsi {
  pemeliharaan: number;
  buku: number;
  honor: number;
  raporPendidikan: number;
  lainnya: number;
  total: number;
  persenPemeliharaan: number;
  persenBuku: number;
  persenHonor: number;
  persenRapor: number;
  persenLainnya: number;
}

export interface ArbSnpActivityItem {
  rowNumber: number;
  identifikasi: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  penjelasan: string;
  arkasText: string;
  membutuhkanBiaya: boolean;
  totalBudget: number;
  rkasItemCount: number;
}

export interface ArbSnpBucketItem {
  key: string;
  label: string;
  shortLabel: string;
  totalCount: number;
  costCount: number;
  nonCostCount: number;
  totalBudget: number;
  rkasItemCount: number;
  percentCount: number;
  percentBudget: number;
  activities: ArbSnpActivityItem[];
}

export interface ArbSnpChartData {
  filledStandards: number;
  totalStandards: number;
  totalActivities: number;
  costActivities: number;
  nonCostActivities: number;
  totalBudget: number;
  standards: ArbSnpBucketItem[];
}

export interface ArbSchool {
  id: string; // e.g. "SDN 2 Cisomang" or ID Sekolah from LINK ARB
  namaSekolah: string;
  wilayah?: string;
  tipe?: string;
  npsn?: string;
  kepalaSekolah?: string;
  bendahara?: string;
  username?: string;
  passwordHash?: string;
  password?: string;
  gasApiUrl: string;
  webUrl?: string;
  spreadsheetUrl?: string;
  status: ArbSchoolStatus;
  identityLocked?: boolean;
  raporUploaded?: boolean;
  raporUploadLocked?: boolean;
  analisisLocks?: AnalisisLocks;
  analisisLockNote?: string;
  gasSupportsLocks?: boolean;
  connectionState?: ArbConnectionState;
  lastError?: string;
  lastSyncedAt?: string;
  grafik?: ArbGrafikProporsi;
}

export interface ArbSuperAdminConfig {
  masterGasUrl: string;
  portalSpreadsheetUrl: string;
  adminUsername: string;
  namaPengelola: string;
  wilayahKerja: string;
  maxSchools: number;
}

export interface MasterSekolahData {
  npsn: string;
  sekolah: string;
  kepala: string;
  nipKepala: string;
  bendahara: string;
  nipBendahara: string;
  komite: string;
  pengawas: string;
  nipPengawas: string;
  kecamatan?: string;
  kabupaten?: string;
  penerimaanBosp: number | string;
  identityUnlocked?: boolean;
  raporUploaded?: boolean;
  raporUploadUnlocked?: boolean;
  analisisLocks?: AnalisisLocks;
  analisisLockNote?: string;
}

export interface RaporIdentifikasiItem {
  identifikasi: string;
  capaian: string;
  skor: string;
  labelKategori?: string;
  kategoriAP: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  inspirasiSpesifik: string;
  inspirasiList: string[];
  arkasList: string[];
}

export interface IrbRecordItem {
  identifikasi: string;
  skor: string;
  kategori: string;
  refleksi: string;
  kegiatanBenahi: string;
  inspirasiSpesifik?: string;
  inspirasiList: string[];
  padananRWList: string[];
  tindakLanjut: string;
}

export interface SnpRefItem {
  kode: string;
  snp: string;
  program?: string;
  uraian: string;
}

export interface RkjpItem {
  kegiatanBenahi: string;
  penjelasan: string;
  penjelasanOptions?: string[];
  arkasOptions?: SnpRefItem[];
  kegiatanArkas: string;
  kodeKegiatan: string;
  programArkas?: string;
  snp?: string;
}

export interface LastLkaEntry {
  rowNumber?: number;
  kodeKegiatan: string;
  kegiatanBenahi: string;
  penjelasan?: string;
  kegiatanArkas: string;
  uraianArkas: string;
  bulan: string;
  bulanList?: string[];
  jumlahBarang?: number | string;
  satuanBarang?: string;
  hargaSatuan?: number | string;
  totalHarga?: number | string;
}

export interface LastPetaBenahiEntry {
  rowNumber?: number;
  identifikasi: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  snp?: string;
  inspirasiText: string;
  penjelasanImplementasi?: string;
  membutuhkanBiaya: string;
  arkasText: string;
  kodeKegiatan?: string;
}

export interface LastIrbEntry {
  rowNumber?: number;
  noUrut?: string;
  identifikasi: string;
  skor?: string;
  kategori?: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  tindakLanjut: string;
}

export interface ArbDownloadLinkPair {
  pdf: string;
  xlsx: string;
}

export interface ArbDownloadLinks {
  supportsPrivateDownload?: boolean;
  irb?: ArbDownloadLinkPair | null;
  rkjp?: ArbDownloadLinkPair | null;
  arkas?: ArbDownloadLinkPair | null;
  honor?: ArbDownloadLinkPair | null;
  kegiatanGugus?: ArbDownloadLinkPair | null;
  buku?: ArbDownloadLinkPair | null;
  sarpras?: ArbDownloadLinkPair | null;
}

export interface ArbDownloadedFile {
  fileName: string;
  mimeType: string;
  base64: string;
}

export interface AnalisisGugusKodeItem {
  kode: string;
  rekening: string;
  uraian: string;
}

export interface AnalisisGugusData {
  lombaMap: Record<string, string[]>;
  kodeList: AnalisisGugusKodeItem[];
}

export interface AnalisisWorkshopItem {
  rowNumber?: number;
  no?: number | string;
  nama: string;
  bentuk: string;
  peserta: string;
  jumlahKegiatan?: number | string;
  jumlahPeserta?: number | string;
  biayaPeserta?: number | string;
  jumlahTotal?: number | string;
  waktuPelaksanaan?: string;
  kodeKegiatan?: string;
}

export interface AnalisisWorkshopData {
  items: AnalisisWorkshopItem[];
  targetAnggaran?: number | null;
  anggaranWorkshop?: number | null;
  dianggarkan?: number | null;
}

export interface RktIrbItem {
  no?: string;
  identifikasi: string;
  skor: string;
  kategori: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  benahiList: string[];
  inspirasiSpesifik?: string;
  tindakLanjut: string;
}

export interface RktRkjpItem {
  identifikasi: string;
  akarMasalah: string;
  kegiatanBenahi: string;
  snp: string;
  penjelasan: string;
  membutuhkanBiaya: string;
  arkasText: string;
  kodeKegiatan: string;
}

export interface RktArkasAggItem {
  kegiatanBenahi: string;
  kodeKegiatan: string;
  months: string[];
  totalBudget: number;
}

export interface RktSarprasItem {
  jenisAlat: string;
  jumlahBaik: number;
  jumlahRusakRingan: number;
  jumlahRusakBerat: number;
  kebutuhanIdeal: number;
}

export interface RktRaporSummaryItem {
  kode: string;
  identifikasi: string;
  capaian: string;
  skor: string;
  skorLalu?: string;
  delta?: string;
  label: string;
  akarMasalah?: string;
  kegiatanBenahi?: string;
  inspirasiSpesifik?: string;
}

export interface RktArkasRevenueItem {
  kode: string;
  sumberDana: string;
  uraian?: string;
  tahap1: number;
  tahap2: number;
  jumlah: number;
}

export interface RktArkasBelanjaRow {
  kodeKegiatan: string;
  kodeRekening: string;
  jenisBelanja: 'Belanja Operasi' | 'Belanja Modal';
  komponen: string;
  programKegiatan: string;
  uraianItems: string[];
  itemCount: number;
  tahap1: number;
  tahap2: number;
  jumlah: number;
  sumberDana?: string;
}

export interface RktArkasSummary {
  tahunAnggaran?: string;
  alamat?: string;
  kabupaten?: string;
  provinsi?: string;
  pendapatanTahap1: number;
  pendapatanTahap2: number;
  pendapatanTotal: number;
  operasiPersen?: string;
  operasiTahap1: number;
  operasiTahap2: number;
  operasiTotal: number;
  modalPersen?: string;
  modalTahap1: number;
  modalTahap2: number;
  modalTotal: number;
  belanjaTahap1: number;
  belanjaTahap2: number;
  belanjaTotal: number;
  selisihTahap1: number;
  selisihTahap2: number;
  selisihTotal: number;
  statusKeseimbangan: string;
}

export interface RktArkasSheetData {
  hasSheet: boolean;
  revenues: RktArkasRevenueItem[];
  belanjaRows: RktArkasBelanjaRow[];
  summary: RktArkasSummary | null;
}

export interface RktDocumentData {
  supportsRktPdf?: boolean;
  master: MasterSekolahData | null;
  irbItems: RktIrbItem[];
  rkjpItems: RktRkjpItem[];
  arkasAgg: RktArkasAggItem[];
  arkasSheetData?: RktArkasSheetData;
  gtkTotal: number;
  sarprasItems: RktSarprasItem[];
  siswaEstimate?: number | null;
  kotaTitimangsa?: string;
  raporSummary?: RktRaporSummaryItem[];
}

export interface RktCustomProfile {
  tahunPelajaran: string;
  periodeRkjm?: string;
  tahunBerdiri?: string;
  desaKelurahan?: string;
  jenjang: string;
  statusSekolah: string;
  akreditasi: string;
  alamatJalan: string;
  kodePos: string;
  provinsi: string;
  email: string;
  website: string;
  kurikulum: string;
  visi: string;
  misi1: string;
  misi2: string;
  misi3: string;
  misi4?: string;
  misiList?: string[];
  jumlahSiswa: string;
  siswaLaki: string;
  siswaPerempuan: string;
  jumlahRombel: string;
  jumlahKepala: string;
  jumlahGuru: string;
  jumlahTendik: string;
  ruangKelas: string;
  ruangPerpus: string;
  ruangUks: string;
  toiletUnit: string;
  perangkatTik: string;
  pejabatMengetahuiLabel: string;
  logoDataUrl: string;
  edsNomorSkTpmps?: string;
  edsTanggalRapat?: string;
  edsKetuaTpmpsNip?: string;
  edsTpmps?: EdsTpmpsMember[];
  edsSnpItems?: EdsSnpMappingItem[];
  edsInternalItems?: EdsInternalEvidence[];
  edsMonevItems?: EdsMonevItem[];
  edsMonevPeriode?: 'tengah' | 'akhir';
  edsMonevTanggal?: string;
  edsMonevReportItems?: EdsLaporanMonevItem[];
  edsMonevDipertahankan?: string;
  edsMonevDiperbaiki?: string;
  edsMonevPembanding?: string;
  penetapanNomorDokumen?: string;
  penetapanTanggalRapat?: string;
  penetapanTanggalTetap?: string;
  penetapanSnpMatrix?: PenetapanSnpMatrixItem[];
  penetapanInternalItems?: PenetapanSnpInternalItem[];
}

export interface PenetapanSnpMatrixItem {
  nomor: number;
  standar: string;
  pernyataan: string;
  indikatorRapor: string;
  baselineTarget: string;
  alatUkur: string;
  pj: string;
  arah: string;
}

export interface PenetapanSnpInternalItem {
  kode: string;
  bidang: string;
  standarOperasional: string;
  target: string;
  buktiPantauan: string;
  pj: string;
}

export interface EdsTpmpsMember {
  nama: string;
  jabatan: string;
  peran: string;
  tugas: string;
  fokusSnp?: string;
}

export interface EdsSnpMappingItem {
  nomor: number;
  standar: string;
  indikatorRapor: string;
  kondisiDanSkor: string;
  buktiInternal: string;
  kesenjangan: string;
  status: string;
}

export interface EdsInternalEvidence {
  aspek: string;
  temuan: string;
  bukti: string;
  kaitan: string;
}

export interface EdsMonevItem {
  periode: string;
  cakupanSnp?: string;
  fokus: string;
  instrumen: string;
  pelaksana: string;
}

export interface EdsLaporanMonevItem {
  prioritasSnp: string;
  kegiatanBenahi: string;
  realisasi: string;
  status: 'Terlaksana' | 'Sebagian' | 'Belum';
  temuan: string;
  rtl: string;
}

export interface ArbGasConfig {
  gasApiUrl: string;
  schoolId: string;
  schoolName: string;
  apiSecretToken?: string;
  isDemoMode?: boolean;
}
