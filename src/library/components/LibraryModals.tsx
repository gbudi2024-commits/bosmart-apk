import React, { useEffect, useState } from 'react';
import {
  Archive,
  BookCopy,
  BookOpen,
  BookPlus,
  BookmarkPlus,
  CheckCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  IdCard,
  MapPin,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  UserCog,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { LibraryBook, LibraryMember } from '../types';
import { COVER_THEMES } from '../services/libraryGasApi';
import { LibraryLogo } from './LibraryLogo';

const MODAL_CATEGORIES = [
  'Pelajaran',
  'Fiksi',
  'Referensi',
  'Sains & Teknologi',
  'Sejarah',
  'Pengembangan Diri',
  'Bisnis',
];

function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = (evt) => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 300;
        const scale = maxW / img.width;
        canvas.width = maxW;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(evt.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
}

/* ============================================================================
 * 1. MODAL PRATINJAU E-READER & DETAIL BUKU
 * ============================================================================ */
interface ReaderModalProps {
  book: LibraryBook | null;
  isAdmin: boolean;
  onClose: () => void;
  onToggleBorrow: (book: LibraryBook, mode?: 'borrow' | 'return') => void;
}

export const ReaderModal: React.FC<ReaderModalProps> = ({
  book,
  isAdmin,
  onClose,
  onToggleBorrow,
}) => {
  const [fontSize, setFontSize] = useState(16);

  if (!book) return null;

  const canBorrow = book.stokTersedia > 0;
  const canReturn =
    book.stokTersedia < book.stokTotal ||
    book.status.trim().toLowerCase() === 'dipinjam';
  const paragraphs = (book.excerpt || 'Cuplikan bab pertama belum tersedia untuk buku ini.')
    .split('\n\n')
    .filter((p) => p.trim() !== '');

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 shrink-0">
              {book.category}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
              ISBN: {book.isbn || '-'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.max(13, f - 2))}
                className="px-2.5 py-1.5 text-xs font-extrabold hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                A-
              </button>
              <span className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {Math.round((fontSize / 16) * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setFontSize((f) => Math.min(24, f + 2))}
                className="px-2.5 py-1.5 text-xs font-extrabold hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                A+
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-7 overflow-y-auto space-y-6">
          <div className="flex flex-col sm:flex-row gap-5 items-start">
            <div
              className={`w-28 h-40 sm:w-32 sm:h-44 rounded-xl shrink-0 shadow-md flex flex-col justify-between p-3.5 text-white select-none bg-gradient-to-br ${book.theme}`}
            >
              <BookOpen className="w-7 h-7 opacity-90" />
              <div>
                <p className="text-[10px] uppercase tracking-wider opacity-80">{book.year}</p>
                <p className="text-xs font-extrabold leading-tight line-clamp-3 mt-0.5">
                  {book.title}
                </p>
              </div>
            </div>

            <div className="space-y-2 flex-1">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {book.title}
              </h2>
              <p className="text-base font-semibold text-emerald-600 dark:text-emerald-400">
                Oleh {book.author}
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-400 pt-1">
                <span>
                  <strong>ID:</strong> <span className="font-mono">{book.id}</span>
                </span>
                <span>
                  <strong>Tahun:</strong> {book.year}
                </span>
                {book.publisher && book.publisher !== 'Pustaka Digital' && (
                  <span>
                    <strong>Penerbit:</strong> {book.publisher}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5">
                  <Archive className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="text-xs">
                    <p className="text-slate-500 dark:text-slate-400 font-medium">Stok Tersedia / Total</p>
                    <p className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {book.stokTersedia} / {book.stokTotal} eksemplar
                    </p>
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                  <div className="text-xs min-w-0">
                    <p className="text-slate-500 dark:text-slate-400 font-medium">Rak Penyimpanan</p>
                    <p className="font-extrabold text-slate-900 dark:text-white truncate">
                      {book.rakPenyimpanan || 'Belum diatur'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tabular-nums ${
                    canBorrow
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {canBorrow
                    ? book.stokTersedia < book.stokTotal
                      ? `Tersedia Sebagian (${book.stokTersedia}/${book.stokTotal})`
                      : 'Tersedia di Rak'
                    : book.stokTotal === 0
                    ? 'Stok Kosong (0)'
                    : 'Sedang Dipinjam Semua'}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Sinopsis Singkat
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {book.synopsis}
            </p>
          </div>

          <article className="space-y-3 pt-2">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>Pratinjau Bab Pertama</span>
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Gunakan A- / A+ untuk kenyamanan baca
              </span>
            </div>
            <div
              className="text-slate-800 dark:text-slate-200 leading-loose space-y-4 bg-amber-50/40 dark:bg-slate-950/60 p-5 sm:p-6 rounded-xl border border-amber-200/60 dark:border-slate-800"
              style={{ fontSize: `${fontSize}px`, fontFamily: 'Merriweather, Georgia, serif' }}
            >
              {paragraphs.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
          </article>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 font-semibold text-sm cursor-pointer"
          >
            Tutup Pratinjau
          </button>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              {canReturn && (
                <button
                  type="button"
                  onClick={() => onToggleBorrow(book, 'return')}
                  className="px-4 py-2.5 rounded-xl font-bold text-sm text-white bg-amber-600 hover:bg-amber-700 flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Kembalikan Buku</span>
                </button>
              )}
              {canBorrow && (
                <button
                  type="button"
                  onClick={() => onToggleBorrow(book, 'borrow')}
                  className="px-5 py-2.5 rounded-xl font-bold text-sm text-white bg-blue-600 hover:bg-blue-700 flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>Pinjam Buku Ini</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. MODAL TAMBAH BUKU BARU
 * ============================================================================ */
interface AddBookModalProps {
  isOpen: boolean;
  existingCount: number;
  onClose: () => void;
  onSave: (book: LibraryBook) => Promise<void>;
}

export const AddBookModal: React.FC<AddBookModalProps> = ({
  isOpen,
  existingCount,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Pelajaran');
  const [year, setYear] = useState('2026');
  const [publisher, setPublisher] = useState('');
  const [isbn, setIsbn] = useState('');
  const [cover, setCover] = useState('');
  const [stokTotal, setStokTotal] = useState('1');
  const [stokTersedia, setStokTersedia] = useState('1');
  const [stokTersediaEdited, setStokTersediaEdited] = useState(false);
  const [rakPenyimpanan, setRakPenyimpanan] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle('');
    setAuthor('');
    setCategory('Pelajaran');
    setYear('2026');
    setPublisher('');
    setIsbn('');
    setCover('');
    setStokTotal('1');
    setStokTersedia('1');
    setStokTersediaEdited(false);
    setRakPenyimpanan('');
    setSynopsis('');
    setExcerpt('');
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStokTotalChange = (val: string) => {
    setStokTotal(val);
    const parsedTotal = Math.max(0, parseInt(val, 10) || 0);
    if (!stokTersediaEdited) {
      setStokTersedia(String(parsedTotal));
    } else {
      const curAvail = Math.max(0, parseInt(stokTersedia, 10) || 0);
      if (curAvail > parsedTotal) {
        setStokTersedia(String(parsedTotal));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const style = COVER_THEMES[existingCount % COVER_THEMES.length];
      const nextNum = String(existingCount + 1).padStart(3, '0');
      const generatedId = `B${nextNum}`;
      const cleanTitle = title.trim();
      const cleanPub = publisher.trim() || 'Pustaka Digital';
      const cleanSyn = synopsis.trim() || 'Belum ada sinopsis untuk buku ini.';
      const cleanYear = parseInt(year, 10) || 2026;
      const cleanTotal = Math.max(0, parseInt(stokTotal, 10) || 0);
      const cleanAvail = Math.max(
        0,
        Math.min(cleanTotal, parseInt(stokTersedia, 10) || 0)
      );

      await onSave({
        id: generatedId,
        title: cleanTitle,
        author: author.trim(),
        category,
        year: cleanYear,
        publisher: cleanPub,
        isbn: isbn.trim() || '-',
        cover: cover.trim(),
        status: cleanAvail <= 0 ? 'Dipinjam' : 'Tersedia',
        theme: style.theme,
        icon: style.icon,
        synopsis: cleanSyn,
        excerpt:
          excerpt.trim() ||
          `Bab 1: Pengantar ${cleanTitle}.\n\n${cleanSyn}\n\nBuku ini diterbitkan pada tahun ${cleanYear}.`,
        stokTotal: cleanTotal,
        stokTersedia: cleanAvail,
        rakPenyimpanan: rakPenyimpanan.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookPlus className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Tambah Koleksi Buku Baru</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Judul Buku *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Bahasa Inggris Kelas V"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Penulis *
              </label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Nama Penulis / Tim Penyusun"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Kategori *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {MODAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Stok Total *
              </label>
              <input
                type="number"
                required
                min={0}
                value={stokTotal}
                onChange={(e) => handleStokTotalChange(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Stok Tersedia *
              </label>
              <input
                type="number"
                required
                min={0}
                max={Math.max(0, parseInt(stokTotal, 10) || 0)}
                value={stokTersedia}
                onChange={(e) => {
                  setStokTersediaEdited(true);
                  setStokTersedia(e.target.value);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Rak Penyimpanan
              </label>
              <input
                type="text"
                value={rakPenyimpanan}
                onChange={(e) => setRakPenyimpanan(e.target.value)}
                placeholder="Contoh: Rak A-01"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tahun Terbit *
              </label>
              <input
                type="number"
                required
                min={1800}
                max={2035}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ISBN (Opsional)
              </label>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978-602-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                URL Cover (Opsional)
              </label>
              <input
                type="url"
                value={cover}
                onChange={(e) => setCover(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Sinopsis Singkat
            </label>
            <textarea
              rows={2}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="Tuliskan ringkasan singkat mengenai isi buku ini..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Penerbit (Opsional)
              </label>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="Nama Penerbit"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Cuplikan Bab 1 (Opsional)
              </label>
              <input
                type="text"
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Paragraf pembuka untuk E-Reader..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan ke Katalog'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2B. MODAL EDIT BUKU, STOK & RAK PENYIMPANAN
 * ============================================================================ */
interface EditBookModalProps {
  book: LibraryBook | null;
  onClose: () => void;
  onSave: (updatedBook: LibraryBook) => Promise<void>;
}

export const EditBookModal: React.FC<EditBookModalProps> = ({
  book,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [category, setCategory] = useState('Pelajaran');
  const [year, setYear] = useState('2026');
  const [isbn, setIsbn] = useState('');
  const [cover, setCover] = useState('');
  const [stokTotal, setStokTotal] = useState('1');
  const [stokTersedia, setStokTersedia] = useState('1');
  const [rakPenyimpanan, setRakPenyimpanan] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!book) return;
    setTitle(book.title);
    setAuthor(book.author);
    setCategory(book.category || 'Pelajaran');
    setYear(String(book.year || '2026'));
    setIsbn(book.isbn === '-' ? '' : book.isbn);
    setCover(book.cover || '');
    setStokTotal(String(book.stokTotal));
    setStokTersedia(String(book.stokTersedia));
    setRakPenyimpanan(book.rakPenyimpanan || '');
    setSynopsis(
      book.synopsis === 'Belum ada sinopsis untuk buku ini.' ? '' : book.synopsis
    );
  }, [book]);

  if (!book) return null;

  const categoryOptions = Array.from(
    new Set([
      ...(book.category ? [book.category] : []),
      ...MODAL_CATEGORIES,
    ])
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanTotal = Math.max(0, parseInt(stokTotal, 10) || 0);
      const cleanAvail = Math.max(
        0,
        Math.min(cleanTotal, parseInt(stokTersedia, 10) || 0)
      );
      const cleanTitle = title.trim() || book.title;
      const cleanSyn = synopsis.trim() || 'Belum ada sinopsis untuk buku ini.';

      await onSave({
        ...book,
        title: cleanTitle,
        author: author.trim() || book.author,
        category,
        year: parseInt(year, 10) || book.year,
        isbn: isbn.trim() || '-',
        cover: cover.trim(),
        stokTotal: cleanTotal,
        stokTersedia: cleanAvail,
        rakPenyimpanan: rakPenyimpanan.trim(),
        status: cleanAvail <= 0 ? 'Dipinjam' : 'Tersedia',
        synopsis: cleanSyn,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Pencil className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Edit Data, Stok &amp; Rak Buku ({book.id})</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Judul Buku *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Penulis *
              </label>
              <input
                type="text"
                required
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Kategori *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
            <div>
              <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                Stok Total *
              </label>
              <input
                type="number"
                required
                min={0}
                value={stokTotal}
                onChange={(e) => {
                  const val = e.target.value;
                  setStokTotal(val);
                  const numTotal = Math.max(0, parseInt(val, 10) || 0);
                  const curAvail = Math.max(0, parseInt(stokTersedia, 10) || 0);
                  if (curAvail > numTotal) setStokTersedia(String(numTotal));
                }}
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                Stok Tersedia *
              </label>
              <input
                type="number"
                required
                min={0}
                max={Math.max(0, parseInt(stokTotal, 10) || 0)}
                value={stokTersedia}
                onChange={(e) => setStokTersedia(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-emerald-900 dark:text-emerald-200 mb-1">
                Rak Penyimpanan
              </label>
              <input
                type="text"
                value={rakPenyimpanan}
                onChange={(e) => setRakPenyimpanan(e.target.value)}
                placeholder="Contoh: Rak A-01"
                className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 text-sm font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tahun Terbit
              </label>
              <input
                type="number"
                min={1800}
                max={2035}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                ISBN
              </label>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="978-602-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                URL Cover
              </label>
              <input
                type="url"
                value={cover}
                onChange={(e) => setCover(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Sinopsis Singkat
            </label>
            <textarea
              rows={2}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="Ringkasan singkat mengenai isi buku..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. MODAL TAMBAH ANGGOTA BARU
 * ============================================================================ */
interface AddMemberModalProps {
  isOpen: boolean;
  existingCount: number;
  onClose: () => void;
  onSave: (member: LibraryMember) => Promise<void>;
}

export const AddMemberModal: React.FC<AddMemberModalProps> = ({
  isOpen,
  existingCount,
  onClose,
  onSave,
}) => {
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('anggota');
  const [berlaku, setBerlaku] = useState('31 Desember 2027');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadedPhoto, setUploadedPhoto] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNama('');
    setKelas('');
    setUsername('');
    setPassword('');
    setRole('anggota');
    setBerlaku('31 Desember 2027');
    setPhotoUrl('');
    setUploadedPhoto('');
  }, [isOpen]);

  if (!isOpen) return null;

  const previewSrc =
    uploadedPhoto || photoUrl || 'https://placehold.co/120x150/e2e8f0/475569?text=FOTO';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const nextNum = String(existingCount + 1).padStart(3, '0');
      const idAnggota = (role === 'admin' ? 'ADM-' : 'AGT-') + nextNum;
      await onSave({
        idAnggota,
        username: username.trim(),
        password: password.trim(),
        nama: nama.trim(),
        role,
        kelas: kelas.trim(),
        berlaku: berlaku.trim() || '31 Desember 2027',
        foto: uploadedPhoto || photoUrl.trim() || '',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Registrasi Anggota Perpustakaan</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Ghazia Putri"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Kelas / Instansi *</label>
              <input
                type="text"
                required
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                placeholder="Contoh: VI A / Umum"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Username Login *</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: ghazia01"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Password Login *</label>
              <input
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 5 karakter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Peran Akun</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="anggota">Anggota (Katalog &amp; Baca)</option>
                <option value="admin">Admin (Pengelola Penuh)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Berlaku Hingga</label>
              <input
                type="text"
                value={berlaku}
                onChange={(e) => setBerlaku(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <label className="block text-xs font-bold">
              Foto Profil Anggota (Untuk Kartu Anggota)
            </label>
            <div className="flex items-center gap-4">
              <img
                src={previewSrc}
                alt="Pratinjau foto"
                className="w-16 h-20 rounded-xl object-cover border border-slate-300 dark:border-slate-600 bg-white shrink-0"
              />
              <div className="space-y-2 flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const b64 = await resizeImageFile(file);
                      setUploadedPhoto(b64);
                    }
                  }}
                  className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-100 file:text-emerald-800 cursor-pointer"
                />
                <input
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="Atau tempel URL foto (https://...)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. MODAL EDIT IDENTITAS ANGGOTA
 * ============================================================================ */
interface EditMemberModalProps {
  member: LibraryMember | null;
  onClose: () => void;
  onSave: (
    usernameLama: string,
    updatedMember: LibraryMember,
    passwordBaru: string
  ) => Promise<void>;
}

export const EditMemberModal: React.FC<EditMemberModalProps> = ({
  member,
  onClose,
  onSave,
}) => {
  const [idAnggota, setIdAnggota] = useState('');
  const [role, setRole] = useState('anggota');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [username, setUsername] = useState('');
  const [passwordBaru, setPasswordBaru] = useState('');
  const [berlaku, setBerlaku] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadedPhoto, setUploadedPhoto] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!member) return;
    setIdAnggota(member.idAnggota);
    setRole(member.role || 'anggota');
    setNama(member.nama);
    setKelas(member.kelas);
    setUsername(member.username);
    setPasswordBaru('');
    setBerlaku(member.berlaku);
    const isHttp = member.foto.startsWith('http://') || member.foto.startsWith('https://');
    setPhotoUrl(isHttp ? member.foto : '');
    setUploadedPhoto('');
  }, [member]);

  if (!member) return null;

  const fallback = `https://placehold.co/120x150/ecfdf5/047857?text=${encodeURIComponent(
    (nama || member.nama).charAt(0).toUpperCase()
  )}`;
  const previewSrc = uploadedPhoto || photoUrl || member.foto || fallback;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        member.username,
        {
          idAnggota: idAnggota.trim(),
          role,
          nama: nama.trim(),
          kelas: kelas.trim(),
          username: username.trim(),
          password: passwordBaru.trim() || member.password,
          berlaku: berlaku.trim() || '31 Desember 2027',
          foto: uploadedPhoto || photoUrl.trim() || member.foto || '',
        },
        passwordBaru.trim()
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCog className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Edit Identitas Anggota</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Nomor ID Anggota *</label>
              <input
                type="text"
                required
                value={idAnggota}
                onChange={(e) => setIdAnggota(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Peran Akun</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="anggota">Anggota (Katalog &amp; Baca)</option>
                <option value="admin">Admin (Pengelola Penuh)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Kelas / Instansi *</label>
              <input
                type="text"
                required
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold mb-1">Username Login *</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Password Baru (Opsional)</label>
              <input
                type="text"
                value={passwordBaru}
                onChange={(e) => setPasswordBaru(e.target.value)}
                placeholder="Kosongkan jika tidak diubah"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Masa Berlaku Kartu *</label>
            <input
              type="text"
              required
              value={berlaku}
              onChange={(e) => setBerlaku(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <label className="block text-xs font-bold">Perbarui Foto Profil Anggota</label>
            <div className="flex items-center gap-4">
              <img
                src={previewSrc}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = fallback;
                }}
                alt="Pratinjau foto"
                className="w-16 h-20 rounded-xl object-cover border border-slate-300 dark:border-slate-600 bg-white shrink-0"
              />
              <div className="space-y-2 flex-1">
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const b64 = await resizeImageFile(file);
                      setUploadedPhoto(b64);
                    }
                  }}
                  className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-100 file:text-blue-800 cursor-pointer"
                />
                <input
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder="Atau tempel URL foto baru (https://...)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. MODAL PRATINJAU & CETAK KARTU ANGGOTA
 * ============================================================================ */
interface MemberCardModalProps {
  member: LibraryMember | null;
  schoolName: string;
  onClose: () => void;
  onPrint: () => void;
}

export const MemberCardModal: React.FC<MemberCardModalProps> = ({
  member,
  schoolName,
  onClose,
  onPrint,
}) => {
  if (!member) return null;
  const fallback = `https://placehold.co/160x200/f1f5f9/0f172a?text=${encodeURIComponent(
    member.nama.charAt(0).toUpperCase()
  )}`;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <IdCard className="w-5 h-5 text-emerald-600" />
            <span>Pratinjau Kartu Anggota</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-center">
          <div
            id="print-card-area"
            className="w-full max-w-[400px] aspect-[1.586/1] bg-white text-slate-900 rounded-2xl shadow-xl border border-slate-200 overflow-hidden relative flex flex-col justify-between p-5 select-none"
          >
            <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-emerald-600 via-teal-500 to-blue-600" />

            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 pt-1 relative z-10">
              <div className="flex items-center gap-2">
                <LibraryLogo className="w-8 h-8 shrink-0" />
                <div>
                  <p className="text-xs font-extrabold tracking-tight text-slate-900 leading-none">
                    Cendekia<span className="text-emerald-600">Library</span>
                  </p>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 mt-0.5 truncate max-w-[180px]">
                    {schoolName}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-extrabold uppercase tracking-wider">
                {member.role === 'admin' ? 'ADMINISTRATOR' : 'ANGGOTA AKTIF'}
              </span>
            </div>

            <div className="flex items-center gap-4 my-auto py-2 relative z-10">
              <div className="w-20 h-24 rounded-xl border-2 border-slate-200 bg-slate-50 overflow-hidden shrink-0 shadow-xs">
                <img
                  src={member.foto || fallback}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = fallback;
                  }}
                  alt={member.nama}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Nama Lengkap
                  </p>
                  <p className="text-sm font-extrabold text-slate-900 truncate leading-tight">
                    {member.nama}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      No. Anggota
                    </p>
                    <p className="text-xs font-mono font-extrabold text-emerald-700">
                      {member.idAnggota}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Kelas / Instansi
                    </p>
                    <p className="text-xs font-bold text-slate-700 truncate">{member.kelas}</p>
                  </div>
                </div>
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Berlaku Hingga
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">{member.berlaku}</p>
                </div>
              </div>
            </div>

            <div className="flex items-end justify-between border-t border-slate-100 pt-2 relative z-10">
              <div>
                <div className="flex items-center gap-[2px] h-3.5">
                  <span className="w-[2px] h-full bg-slate-800" />
                  <span className="w-[1px] h-full bg-slate-800" />
                  <span className="w-[3px] h-full bg-slate-800" />
                  <span className="w-[1px] h-full bg-slate-800" />
                  <span className="w-[2px] h-full bg-slate-800" />
                  <span className="w-[3px] h-full bg-slate-800" />
                  <span className="w-[2px] h-full bg-slate-800" />
                  <span className="w-[1px] h-full bg-slate-800" />
                  <span className="w-[2px] h-full bg-slate-800" />
                </div>
                <p className="text-[8px] font-mono tracking-widest text-slate-400 mt-0.5">
                  *{member.idAnggota}*
                </p>
              </div>
              <div className="text-right">
                <p className="text-[8px] text-slate-400">Kepala Perpustakaan</p>
                <p className="text-[10px] font-extrabold text-slate-800 italic">Cendekia Library</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Kartu (Print / PDF)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 6. MODAL LAPORAN & EKSPOR
 * ============================================================================ */
interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadBooksCsv: () => void;
  onDownloadMembersCsv: () => void;
  onPrintFullReport: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  onDownloadBooksCsv,
  onDownloadMembersCsv,
  onPrintFullReport,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>Download Laporan Perpustakaan</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Pilih format laporan yang ingin diunduh atau dicetak berdasarkan data terkini sekolah:
        </p>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onDownloadBooksCsv}
            className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 text-left flex items-center justify-between gap-4 transition cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <BookCopy className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-emerald-700">
                  Laporan Koleksi &amp; Sirkulasi Buku (.CSV)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Format Excel berisi daftar buku, kategori, stok, lokasi rak, dan status pinjam.
                </p>
              </div>
            </div>
            <Download className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onDownloadMembersCsv}
            className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left flex items-center justify-between gap-4 transition cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-blue-700">
                  Laporan Data Anggota Terdaftar (.CSV)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Format Excel berisi ID anggota, nama lengkap, kelas/instansi, dan masa berlaku.
                </p>
              </div>
            </div>
            <Download className="w-5 h-5 text-slate-400 group-hover:text-blue-600 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onPrintFullReport}
            className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 text-left flex items-center justify-between gap-4 transition cursor-pointer group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white group-hover:text-indigo-700">
                  Cetak / Simpan Laporan Lengkap (.PDF)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dokumen resmi lengkap dengan kop surat, statistik, tabel buku &amp; anggota.
                </p>
              </div>
            </div>
            <ExternalLink className="w-5 h-5 text-slate-400 group-hover:text-indigo-600 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
