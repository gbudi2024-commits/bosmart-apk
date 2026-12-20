export type LibraryAuthRole = 'school' | 'superadmin';

export type LibraryConnectionState = 'connected' | 'error' | 'untested' | 'local';
export type LibrarySchoolStatus = 'active' | 'locked';

export interface LibraryUserSession {
  success: boolean;
  username: string;
  nama: string;
  role: 'admin' | 'anggota' | string;
  isDemo?: boolean;
  isSuperuserBypass?: boolean;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  category: string;
  year: number | string;
  publisher: string;
  isbn: string;
  cover: string;
  status: string;
  theme: string;
  icon: string;
  synopsis: string;
  excerpt: string;
  stokTotal: number;
  stokTersedia: number;
  rakPenyimpanan: string;
}

export interface LibraryMember {
  idAnggota: string;
  username: string;
  password: string;
  nama: string;
  role: 'admin' | 'anggota' | string;
  kelas: string;
  berlaku: string;
  foto: string;
}

export interface LibraryStats {
  totalBooks: number;
  availableBooks: number;
  borrowedBooks: number;
  totalMembers: number;
  totalStock?: number;
  availableStock?: number;
  borrowedStock?: number;
}

export interface LibrarySchool {
  id: string;
  namaSekolah: string;
  wilayah?: string;
  tipe?: string;
  npsn?: string;
  gasApiUrl: string;
  webUrl?: string;
  status: LibrarySchoolStatus;
  connectionState?: LibraryConnectionState;
  lastError?: string;
  lastSyncedAt?: string;
  stats?: LibraryStats;
}

export interface LibrarySuperuserConfig {
  masterGasUrl: string;
  portalSpreadsheetUrl: string;
  portalSheetTab: string;
  adminUsername: string;
  namaPengelola: string;
  wilayahKerja: string;
  maxSchools: number;
}

export interface LibraryGasConfig {
  gasApiUrl: string;
  schoolId: string;
  schoolName: string;
  isDemoMode?: boolean;
}
