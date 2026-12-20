import {
  LibraryBook,
  LibraryGasConfig,
  LibraryMember,
  LibraryStats,
  LibraryUserSession,
} from '../types';

export const DEFAULT_LIBRARY_GAS_URL =
  'https://script.google.com/macros/s/AKfycbxTOtmv1bHWwoLJLDEkYJLNr3KaA5dqQjqCDfxlj_jjBd7Kz7rVTynvlz2dZ0DamDZZ/exec';

const LIBRARY_GAS_CONFIG_KEY = 'cendekia_library_gas_config_v1';
const DEMO_BOOKS_KEY = 'cendekia_demo_books_v2';
const DEMO_MEMBERS_KEY = 'cendekia_demo_members_v2';

export const LIBRARY_CATEGORIES = [
  'Semua',
  'Pelajaran',
  'Fiksi',
  'Referensi',
  'Sains & Teknologi',
  'Sejarah',
  'Pengembangan Diri',
  'Bisnis',
];

export const COVER_THEMES = [
  { theme: 'from-blue-600 to-indigo-700', icon: 'book-open' },
  { theme: 'from-emerald-600 to-teal-800', icon: 'bookmark' },
  { theme: 'from-amber-500 to-orange-600', icon: 'sun' },
  { theme: 'from-purple-600 to-pink-600', icon: 'feather' },
  { theme: 'from-cyan-600 to-blue-800', icon: 'layers' },
];

export const DEMO_BOOKS: LibraryBook[] = [
  {
    id: 'BK-001',
    title: 'Filosofi Teras: Stoikisme untuk Hidup Tenang',
    author: 'Henry Manampiring',
    category: 'Pengembangan Diri',
    year: 2019,
    publisher: 'Kompas Penerbit Buku',
    isbn: '978-602-412-518-9',
    cover: '',
    status: 'Tersedia',
    theme: 'from-amber-500 to-orange-600',
    icon: 'compass',
    synopsis:
      'Sebuah pengantar praktis filsafat Yunani-Romawi kuno (Stoikisme) yang relevan untuk mengatasi kecemasan berlebihan dan menjaga ketenangan mental di era modern.',
    excerpt:
      'Pernahkah kamu merasa cemas memikirkan hal-hal yang belum tentu terjadi? Atau merasa marah karena kemacetan lalu lintas dan komentar orang lain di media sosial?\n\nLebih dari dua ribu tahun lalu, para filsuf Stoa telah merumuskan sebuah prinsip sederhana namun revolusioner: Dikotomi Kendali.',
    stokTotal: 5,
    stokTersedia: 4,
    rakPenyimpanan: 'Rak A-01',
  },
  {
    id: 'BK-002',
    title: 'Algoritma & Kecerdasan Buatan Masa Depan',
    author: 'Dr. Rina Kusumawardani',
    category: 'Sains & Teknologi',
    year: 2024,
    publisher: 'Pustaka Informatika',
    isbn: '978-623-01-3421-0',
    cover: '',
    status: 'Tersedia',
    theme: 'from-blue-600 to-indigo-700',
    icon: 'cpu',
    synopsis:
      'Panduan komprehensif mengenai cara kerja pembelajaran mesin, jaringan saraf tiruan, serta dampak etis kecerdasan buatan terhadap kehidupan manusia sehari-hari.',
    excerpt:
      'Bab 1: Ketika Mesin Mulai Belajar.\n\nSelama puluhan tahun, komputer hanya mampu menjalankan instruksi eksplisit yang ditulis baris demi baris oleh manusia.',
    stokTotal: 3,
    stokTersedia: 3,
    rakPenyimpanan: 'Rak B-04',
  },
  {
    id: 'BK-003',
    title: 'Jejak Rempah Nusantara: Poros Maritim Dunia',
    author: 'Prof. Bambang Purwanto',
    category: 'Sejarah',
    year: 2021,
    publisher: 'Nusantara Historika',
    isbn: '978-602-381-904-2',
    cover: '',
    status: 'Dipinjam',
    theme: 'from-emerald-600 to-teal-800',
    icon: 'ship',
    synopsis:
      'Menelusuri kembali jalur perdagangan maritim kuno yang menjadikan kepulauan Nusantara pusat pertemuan pedagang, budaya, dan peradaban dunia.',
    excerpt:
      'Angin muson berembus teratur setiap enam bulan sekali, membawa layar-layar kapal kayu melintasi Samudra Hindia dan Laut Jawa.',
    stokTotal: 2,
    stokTersedia: 0,
    rakPenyimpanan: 'Rak C-02',
  },
  {
    id: 'BK-004',
    title: 'Laskar Pelangi',
    author: 'Andrea Hirata',
    category: 'Fiksi',
    year: 2005,
    publisher: 'Bentang Pustaka',
    isbn: '978-979-3062-79-2',
    cover: '',
    status: 'Tersedia',
    theme: 'from-purple-600 to-pink-600',
    icon: 'feather',
    synopsis:
      'Kisah mengharukan dan penuh inspirasi tentang perjuangan sepuluh anak Belitung dalam mengejar pendidikan dan mimpi di tengah keterbatasan.',
    excerpt:
      'Pagi itu, waktu aku masih kecil, aku duduk di bangku panjang di depan sebuah kelas. Sebatang pohon filicium tua yang rindang meneduhiku.',
    stokTotal: 6,
    stokTersedia: 6,
    rakPenyimpanan: 'Rak F-01',
  },
];

export const DEMO_MEMBERS: LibraryMember[] = [
  {
    idAnggota: 'ADM-001',
    username: 'admin',
    password: 'admin123',
    nama: 'Budyanto Warizman',
    role: 'admin',
    kelas: 'Kepala Perpustakaan',
    berlaku: 'Seumur Hidup',
    foto: '',
  },
  {
    idAnggota: 'AGT-001',
    username: 'siswa01',
    password: '12345',
    nama: 'Ghazia Putri',
    role: 'anggota',
    kelas: 'XII IPA 1',
    berlaku: '31 Desember 2027',
    foto: '',
  },
];

export function getLibraryGasConfig(): LibraryGasConfig {
  try {
    const raw = localStorage.getItem(LIBRARY_GAS_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LibraryGasConfig>;
      return {
        gasApiUrl: parsed.gasApiUrl ?? DEFAULT_LIBRARY_GAS_URL,
        schoolId: parsed.schoolId || 'SDN 2 Cisomang',
        schoolName: parsed.schoolName || 'SD Negeri 2 Cisomang',
        isDemoMode: parsed.isDemoMode ?? false,
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    gasApiUrl: DEFAULT_LIBRARY_GAS_URL,
    schoolId: 'SDN 2 Cisomang',
    schoolName: 'SD Negeri 2 Cisomang',
    isDemoMode: false,
  };
}

export function saveLibraryGasConfig(config: LibraryGasConfig): void {
  try {
    localStorage.setItem(LIBRARY_GAS_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

function normalizeBookRecord(raw: Partial<LibraryBook> & Record<string, unknown>, idx: number): LibraryBook {
  const style = COVER_THEMES[idx % COVER_THEMES.length];
  const rawStatus = String(raw.status || 'Tersedia').trim() || 'Tersedia';
  const stokTotal =
    typeof raw.stokTotal === 'number' && Number.isFinite(raw.stokTotal)
      ? Math.max(0, Math.floor(raw.stokTotal))
      : 1;
  const stokTersedia =
    typeof raw.stokTersedia === 'number' && Number.isFinite(raw.stokTersedia)
      ? Math.max(0, Math.min(stokTotal, Math.floor(raw.stokTersedia)))
      : rawStatus.toLowerCase() === 'dipinjam'
      ? 0
      : stokTotal;

  return {
    id: String(raw.id || `BK-${idx + 1}`),
    title: String(raw.title || 'Tanpa Judul'),
    author: String(raw.author || 'Anonim'),
    category: String(raw.category || 'Fiksi'),
    year: raw.year ?? 2026,
    publisher: String(raw.publisher || 'Pustaka Digital'),
    isbn: String(raw.isbn || '-'),
    cover: String(raw.cover || ''),
    status: stokTersedia <= 0 ? 'Dipinjam' : rawStatus,
    theme: String(raw.theme || style.theme),
    icon: String(raw.icon || style.icon),
    synopsis: String(raw.synopsis || 'Belum ada sinopsis untuk buku ini.'),
    excerpt: String(raw.excerpt || ''),
    stokTotal,
    stokTersedia,
    rakPenyimpanan: String(raw.rakPenyimpanan || ''),
  };
}

export function getDemoBooks(): LibraryBook[] {
  try {
    const raw = localStorage.getItem(DEMO_BOOKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => normalizeBookRecord(item, idx));
      }
    }
  } catch {
    // ignore
  }
  saveDemoBooks(DEMO_BOOKS);
  return [...DEMO_BOOKS];
}

export function saveDemoBooks(books: LibraryBook[]): void {
  try {
    localStorage.setItem(DEMO_BOOKS_KEY, JSON.stringify(books));
  } catch {
    // ignore
  }
}

export function getDemoMembers(): LibraryMember[] {
  try {
    const raw = localStorage.getItem(DEMO_MEMBERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  saveDemoMembers(DEMO_MEMBERS);
  return [...DEMO_MEMBERS];
}

export function saveDemoMembers(members: LibraryMember[]): void {
  try {
    localStorage.setItem(DEMO_MEMBERS_KEY, JSON.stringify(members));
  } catch {
    // ignore
  }
}

function formatTanggalBerlaku(val: unknown): string {
  const s = String(val || '').trim();
  if (!s) return '31 Desember 2027';
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  }
  return s;
}

function isTemplateHeaderIndexRow(row: Record<string, unknown>): boolean {
  return (
    String(row.id ?? '').trim() === '1' &&
    String(row.judul ?? '').trim() === '2' &&
    String(row.penulis ?? '').trim() === '3' &&
    String(row.tahun ?? '').trim() === '5'
  );
}

function pickRowField(row: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(row);
  for (const candidate of candidates) {
    if (candidate in row && row[candidate] !== undefined && row[candidate] !== null && String(row[candidate]).trim() !== '') {
      return row[candidate];
    }
    const normalizedCandidate = candidate.toLowerCase().replace(/[\s_]+/g, '');
    const matchedKey = keys.find(
      (k) => k.trim().toLowerCase().replace(/[\s_]+/g, '') === normalizedCandidate
    );
    if (
      matchedKey &&
      row[matchedKey] !== undefined &&
      row[matchedKey] !== null &&
      String(row[matchedKey]).trim() !== ''
    ) {
      return row[matchedKey];
    }
  }
  return undefined;
}

function parseOptionalNonNegInt(val: unknown): number | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (s === '') return null;
  const parsed = Number(s);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.floor(parsed));
}

export function computeLibraryStats(
  books: LibraryBook[],
  members: LibraryMember[]
): LibraryStats {
  const totalBooks = books.length;
  const availableBooks = books.filter((b) => b.stokTersedia > 0).length;
  const borrowedBooks = books.filter(
    (b) => b.stokTersedia < b.stokTotal || b.status.trim().toLowerCase() === 'dipinjam'
  ).length;
  const totalStock = books.reduce((sum, b) => sum + b.stokTotal, 0);
  const availableStock = books.reduce((sum, b) => sum + b.stokTersedia, 0);
  const borrowedStock = books.reduce(
    (sum, b) => sum + Math.max(0, b.stokTotal - b.stokTersedia),
    0
  );

  return {
    totalBooks,
    availableBooks,
    borrowedBooks,
    totalMembers: members.length,
    totalStock,
    availableStock,
    borrowedStock,
  };
}

export async function fetchLibraryData(options: {
  gasApiUrl?: string;
  forceDemo?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
} = {}): Promise<{ books: LibraryBook[]; members: LibraryMember[]; stats: LibraryStats }> {
  const cfg = getLibraryGasConfig();
  const useDemo = options.forceDemo ?? cfg.isDemoMode ?? false;
  const targetUrl = (options.gasApiUrl ?? cfg.gasApiUrl ?? '').trim();

  if (useDemo || !targetUrl || !targetUrl.startsWith('http')) {
    const books = getDemoBooks();
    const members = getDemoMembers();
    return { books, members, stats: computeLibraryStats(books, members) };
  }

  if (targetUrl.endsWith('/dev')) {
    throw new Error('URL Apps Script berakhiran /dev. Gunakan URL Web App berakhiran /exec.');
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);

  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException('Dibatalkan', 'AbortError');
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Koneksi ke database terlalu lama (timeout 15 detik). Tekan "Sinkronkan Data" untuk mencoba lagi.'
      );
    }
    throw new Error(
      `Gagal terhubung ke server Apps Script (${
        err instanceof Error ? err.message : 'CORS/Jaringan'
      }).`
    );
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal memuat data perpustakaan.`);
  }

  const rawText = (await response.text()).trim();
  if (rawText.startsWith('<')) {
    throw new Error(
      'Server mengembalikan halaman HTML (bukan JSON). Pastikan Web App di-deploy dengan akses "Anyone".'
    );
  }

  const result = JSON.parse(rawText) as {
    status?: string;
    data?: Record<string, unknown>[];
    users?: Record<string, unknown>[];
    message?: string;
  };

  if (result.status !== 'success' || !Array.isArray(result.data)) {
    throw new Error(result.message || 'Format respons database perpustakaan tidak sesuai.');
  }

  const books: LibraryBook[] = result.data
    .filter(
      (row) =>
        row.judul &&
        String(row.judul).trim() !== '' &&
        !isTemplateHeaderIndexRow(row)
    )
    .map((row, idx) => {
      const style = COVER_THEMES[idx % COVER_THEMES.length];
      const titleStr = String(row.judul || 'Tanpa Judul').trim();
      const sinopsisStr = String(
        row.sinopsis || 'Belum ada sinopsis untuk buku ini.'
      ).trim();
      const rawStatus = String(row.status || 'Tersedia').trim() || 'Tersedia';
      const isStatusBorrowed = rawStatus.toLowerCase() === 'dipinjam';

      const parsedTotal = parseOptionalNonNegInt(
        pickRowField(row, ['stok_total', 'stokTotal', 'Stok_Total', 'stok'])
      );
      const parsedAvail = parseOptionalNonNegInt(
        pickRowField(row, ['stok_tersedia', 'stokTersedia', 'Stok_Tersedia'])
      );

      let stokTotal: number;
      let stokTersedia: number;

      if (parsedTotal === null && parsedAvail === null) {
        stokTotal = 1;
        stokTersedia = isStatusBorrowed ? 0 : 1;
      } else if (parsedTotal !== null && parsedAvail === null) {
        stokTotal = parsedTotal;
        stokTersedia = isStatusBorrowed ? 0 : parsedTotal;
      } else if (parsedTotal === null && parsedAvail !== null) {
        stokTotal = Math.max(1, parsedAvail);
        stokTersedia = parsedAvail;
      } else {
        stokTotal = parsedTotal as number;
        stokTersedia =
          stokTotal > 0 ? Math.min(stokTotal, parsedAvail as number) : 0;
      }

      const effectiveStatus = stokTersedia <= 0 ? 'Dipinjam' : 'Tersedia';
      const rakPenyimpanan = String(
        pickRowField(row, [
          'rak_penyimpanan',
          'rakPenyimpanan',
          'Rak_Penyimpanan',
          'rak',
          'lokasi_rak',
        ]) || ''
      ).trim();

      return {
        id: String(row.id || `BK-${idx + 1}`),
        title: titleStr,
        author: String(row.penulis || 'Anonim').trim(),
        category: String(row.kategori || 'Fiksi').trim(),
        year: (row.tahun as string | number) || 2026,
        publisher: String(row.penerbit || 'Pustaka Digital').trim(),
        isbn: String(row.isbn || '-').trim(),
        cover: String(row.cover || '').trim(),
        status: effectiveStatus,
        theme: style.theme,
        icon: style.icon,
        synopsis: sinopsisStr,
        excerpt: String(
          row.cuplikan || `Bab 1: Pengantar ${titleStr}.\n\n${sinopsisStr}`
        ),
        stokTotal,
        stokTersedia,
        rakPenyimpanan,
      };
    });

  const members: LibraryMember[] = Array.isArray(result.users)
    ? result.users
        .filter((u) => u.username && String(u.username).trim() !== '')
        .map((u, idx) => ({
          idAnggota: String(
            u.id_anggota || `AGT-${String(idx + 1).padStart(3, '0')}`
          ),
          username: String(u.username || '').trim(),
          password: String(u.password || ''),
          nama: String(u.nama || u.username).trim(),
          role: String(u.role || 'anggota').toLowerCase().trim(),
          kelas: String(u.kelas_instansi || 'Umum').trim(),
          berlaku: formatTanggalBerlaku(u.berlaku_hingga),
          foto: String(u.foto || '').trim(),
        }))
    : [];

  return { books, members, stats: computeLibraryStats(books, members) };
}

async function postLibraryAction<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  options: { gasApiUrl?: string; timeoutMs?: number } = {}
): Promise<T> {
  const cfg = getLibraryGasConfig();
  const targetUrl = (options.gasApiUrl ?? cfg.gasApiUrl ?? '').trim();
  if (!targetUrl || !targetUrl.startsWith('http')) {
    throw new Error('URL database sekolah belum terpasang.');
  }
  if (targetUrl.endsWith('/dev')) {
    throw new Error('Gunakan URL Web App berakhiran /exec, bukan /dev.');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 15000);

  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });
    const text = (await res.text()).trim();
    if (text.startsWith('<')) {
      throw new Error('Apps Script mengembalikan HTML. Periksa izin deployment Web App.');
    }
    const json = JSON.parse(text) as { status?: string; message?: string } & T;
    return json;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function loginLibraryUser(
  username: string,
  password: string,
  options: { gasApiUrl?: string; forceDemo?: boolean } = {}
): Promise<{ success: boolean; user?: LibraryUserSession; message?: string }> {
  const cfg = getLibraryGasConfig();
  const useDemo = options.forceDemo ?? cfg.isDemoMode ?? false;
  const targetUrl = (options.gasApiUrl ?? cfg.gasApiUrl ?? '').trim();

  if (useDemo || !targetUrl || !targetUrl.startsWith('http')) {
    const demoMembers = getDemoMembers();
    const found = demoMembers.find(
      (m) => m.username === username && String(m.password) === password
    );
    if (found) {
      return {
        success: true,
        user: {
          success: true,
          username: found.username,
          nama: found.nama,
          role: found.role,
          isDemo: true,
        },
      };
    }
    if (username === 'admin' && password === 'admin123') {
      return {
        success: true,
        user: {
          success: true,
          username: 'admin',
          nama: 'Administrator Pustaka',
          role: 'admin',
          isDemo: true,
        },
      };
    }
    if (username === 'siswa01' && password === '12345') {
      return {
        success: true,
        user: {
          success: true,
          username: 'siswa01',
          nama: 'Anggota Perpustakaan',
          role: 'anggota',
          isDemo: true,
        },
      };
    }
    return { success: false, message: 'Username atau password salah (Mode Demo: admin / admin123).' };
  }

  const result = await postLibraryAction<{
    status?: string;
    message?: string;
    user?: { username: string; nama: string; role: string };
  }>({ action: 'login', username, password }, { gasApiUrl: targetUrl });

  if (result.status === 'success' && result.user) {
    return {
      success: true,
      user: {
        success: true,
        username: result.user.username,
        nama: result.user.nama || result.user.username,
        role: String(result.user.role || 'anggota').toLowerCase().trim(),
        isDemo: false,
      },
    };
  }
  return {
    success: false,
    message: result.message || 'Username atau password tidak terdaftar di database sekolah.',
  };
}

export async function addLibraryBook(
  book: LibraryBook,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    const list = getDemoBooks();
    saveDemoBooks([book, ...list]);
    return;
  }

  await postLibraryAction(
    {
      action: 'tambah',
      id: book.id,
      judul: book.title,
      penulis: book.author,
      kategori: book.category,
      tahun: book.year,
      penerbit: book.publisher,
      isbn: book.isbn,
      cover: book.cover,
      status: book.status,
      sinopsis: book.synopsis,
      cuplikan: book.excerpt,
      stok_total: book.stokTotal,
      stok_tersedia: book.stokTersedia,
      rak_penyimpanan: book.rakPenyimpanan,
    },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function editLibraryBook(
  book: LibraryBook,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    const list = getDemoBooks().map((b) => (b.id === book.id ? book : b));
    saveDemoBooks(list);
    return;
  }

  await postLibraryAction(
    {
      action: 'edit_buku',
      id: book.id,
      judul: book.title,
      penulis: book.author,
      kategori: book.category,
      tahun: book.year,
      penerbit: book.publisher,
      isbn: book.isbn,
      cover: book.cover,
      status: book.status,
      sinopsis: book.synopsis,
      cuplikan: book.excerpt,
      stok_total: book.stokTotal,
      stok_tersedia: book.stokTersedia,
      rak_penyimpanan: book.rakPenyimpanan,
    },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function updateLibraryBookStatus(
  id: string,
  statusBaru: string,
  options: {
    gasApiUrl?: string;
    isDemo?: boolean;
    stokTersediaBaru?: number;
  } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    const list = getDemoBooks().map((b) =>
      b.id === id
        ? {
            ...b,
            status: statusBaru,
            stokTersedia:
              options.stokTersediaBaru !== undefined
                ? options.stokTersediaBaru
                : statusBaru.toLowerCase() === 'dipinjam'
                ? 0
                : b.stokTotal,
          }
        : b
    );
    saveDemoBooks(list);
    return;
  }

  await postLibraryAction(
    {
      action: 'ubah_status',
      id,
      statusBaru,
      ...(options.stokTersediaBaru !== undefined
        ? { stokTersediaBaru: options.stokTersediaBaru }
        : {}),
    },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function deleteLibraryBook(
  id: string,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    saveDemoBooks(getDemoBooks().filter((b) => b.id !== id));
    return;
  }

  await postLibraryAction({ action: 'hapus_buku', id }, { gasApiUrl: options.gasApiUrl });
}

export async function addLibraryMember(
  member: LibraryMember,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    saveDemoMembers([...getDemoMembers(), member]);
    return;
  }

  await postLibraryAction(
    {
      action: 'tambah_anggota',
      id_anggota: member.idAnggota,
      username: member.username,
      password: member.password,
      nama: member.nama,
      role: member.role,
      kelas_instansi: member.kelas,
      berlaku_hingga: member.berlaku,
      foto: member.foto,
    },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function editLibraryMember(
  usernameLama: string,
  member: LibraryMember,
  passwordBaru: string,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    const next = getDemoMembers().map((m) =>
      m.username === usernameLama
        ? {
            ...m,
            ...member,
            password: passwordBaru || m.password,
          }
        : m
    );
    saveDemoMembers(next);
    return;
  }

  await postLibraryAction(
    {
      action: 'edit_anggota',
      usernameLama,
      username: member.username,
      password: passwordBaru,
      nama: member.nama,
      role: member.role,
      id_anggota: member.idAnggota,
      foto: member.foto,
      kelas_instansi: member.kelas,
      berlaku_hingga: member.berlaku,
    },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function deleteLibraryMember(
  username: string,
  options: { gasApiUrl?: string; isDemo?: boolean } = {}
): Promise<void> {
  const cfg = getLibraryGasConfig();
  if (options.isDemo ?? cfg.isDemoMode ?? !cfg.gasApiUrl) {
    saveDemoMembers(getDemoMembers().filter((m) => m.username !== username));
    return;
  }

  await postLibraryAction(
    { action: 'hapus_anggota', username },
    { gasApiUrl: options.gasApiUrl }
  );
}

export async function pingLibraryEndpoint(
  gasApiUrl: string
): Promise<{ success: boolean; message: string; stats?: LibraryStats }> {
  try {
    const res = await fetchLibraryData({ gasApiUrl, forceDemo: false, timeoutMs: 12000 });
    return {
      success: true,
      stats: res.stats,
      message: `Terhubung! (${res.stats.totalBooks} buku, ${res.stats.totalMembers} anggota).`,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi server perpustakaan.',
    };
  }
}
