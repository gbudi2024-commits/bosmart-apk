import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BookMarked,
  BookOpen,
  BookX,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  IdCard,
  LayoutGrid,
  Library,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Pencil,
  PlusCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  LibraryBook,
  LibraryMember,
  LibrarySchool,
  LibraryUserSession,
} from '../types';
import {
  addLibraryBook,
  addLibraryMember,
  computeLibraryStats,
  deleteLibraryBook,
  deleteLibraryMember,
  editLibraryBook,
  editLibraryMember,
  fetchLibraryData,
  LIBRARY_CATEGORIES,
  updateLibraryBookStatus,
} from '../services/libraryGasApi';
import { LibraryLogo } from './LibraryLogo';
import { LibraryConfirmDialog, LibraryToast } from './LibraryDialogs';
import {
  AddBookModal,
  AddMemberModal,
  EditBookModal,
  EditMemberModal,
  MemberCardModal,
  ReaderModal,
  ReportModal,
} from './LibraryModals';

interface LibrarySchoolDashboardProps {
  session: LibraryUserSession;
  school?: LibrarySchool;
  onBackToSuperuser?: () => void;
  onLogout: () => void;
}

type ActiveTab = 'all' | 'borrowed' | 'members';

export const LibrarySchoolDashboard: React.FC<LibrarySchoolDashboardProps> = ({
  session,
  school,
  onBackToSuperuser,
  onLogout,
}) => {
  const isAdmin =
    session.role.toLowerCase().includes('admin') ||
    session.role.toLowerCase().includes('superuser') ||
    Boolean(session.isSuperuserBypass);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cendekia_theme_v1') === 'dark';
    } catch {
      return false;
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('all');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [members, setMembers] = useState<LibraryMember[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals
  const [readerBook, setReaderBook] = useState<LibraryBook | null>(null);
  const [addBookOpen, setAddBookOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<LibraryBook | null>(null);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<LibraryMember | null>(null);
  const [cardMember, setCardMember] = useState<LibraryMember | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // Confirmations
  const [deleteBookTarget, setDeleteBookTarget] = useState<LibraryBook | null>(null);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<LibraryMember | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Print report area state
  const [printingReport, setPrintingReport] = useState(false);

  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);
  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setToast({ id: Date.now(), message, type });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const html = document.documentElement;
    if (darkMode) html.classList.add('dark');
    else html.classList.remove('dark');
    try {
      localStorage.setItem('cendekia_theme_v1', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
    return () => {
      html.classList.remove('dark');
    };
  }, [darkMode]);

  const loadData = useCallback(
    async (showSuccessToast = false) => {
      setLoading(true);
      try {
        const res = await fetchLibraryData({
          gasApiUrl: school?.gasApiUrl,
          forceDemo: Boolean(session.isDemo),
        });
        setBooks(res.books);
        setMembers(res.members);
        if (showSuccessToast) {
          notify(
            `Sinkronisasi berhasil: ${res.books.length} buku & ${res.members.length} anggota.`,
            'success'
          );
        }
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Gagal memuat data perpustakaan.',
          'error'
        );
      } finally {
        setLoading(false);
      }
    },
    [notify, school?.gasApiUrl, session.isDemo]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const stats = useMemo(
    () => computeLibraryStats(books, members),
    [books, members]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(LIBRARY_CATEGORIES);
    books.forEach((b) => {
      if (b.category.trim()) set.add(b.category.trim());
    });
    return Array.from(set);
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (
        activeTab === 'borrowed' &&
        b.stokTersedia >= b.stokTotal &&
        b.status.trim().toLowerCase() !== 'dipinjam'
      ) {
        return false;
      }
      if (selectedCategory !== 'Semua' && b.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.rakPenyimpanan.toLowerCase().includes(q)
      );
    });
  }, [books, activeTab, selectedCategory, searchQuery]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.nama.toLowerCase().includes(q) ||
        m.idAnggota.toLowerCase().includes(q) ||
        m.kelas.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
    );
  }, [members, searchQuery]);

  const handleToggleBorrow = async (
    book: LibraryBook,
    mode?: 'borrow' | 'return'
  ) => {
    if (!isAdmin) {
      notify('Hanya Admin yang dapat mengubah status peminjaman.', 'error');
      return;
    }
    const actionMode = mode ?? (book.stokTersedia > 0 ? 'borrow' : 'return');
    const maxCap = Math.max(1, book.stokTotal);
    const nextTersedia =
      actionMode === 'borrow'
        ? Math.max(0, book.stokTersedia - 1)
        : Math.min(maxCap, book.stokTersedia + 1);
    const nextStatus = nextTersedia <= 0 ? 'Dipinjam' : 'Tersedia';

    setBooks((prev) =>
      prev.map((b) =>
        b.id === book.id
          ? { ...b, status: nextStatus, stokTersedia: nextTersedia }
          : b
      )
    );
    if (readerBook?.id === book.id) {
      setReaderBook({ ...book, status: nextStatus, stokTersedia: nextTersedia });
    }

    try {
      await updateLibraryBookStatus(book.id, nextStatus, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
        stokTersediaBaru: nextTersedia,
      });
      notify(
        actionMode === 'borrow'
          ? `"${book.title}" dipinjam. Stok tersedia: ${nextTersedia}/${book.stokTotal}.`
          : `"${book.title}" dikembalikan. Stok tersedia: ${nextTersedia}/${book.stokTotal}.`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal memperbarui status buku.',
        'error'
      );
      loadData(false);
    }
  };

  const handleAddBook = async (newBook: LibraryBook) => {
    setBooks((prev) => [newBook, ...prev]);
    setActiveTab('all');
    setSelectedCategory('Semua');
    try {
      await addLibraryBook(newBook, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(`Buku "${newBook.title}" berhasil ditambahkan.`, 'success');
      if (!session.isDemo) {
        setTimeout(() => loadData(false), 1200);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal menambahkan buku ke server.',
        'error'
      );
    }
  };

  const handleEditBook = async (updatedBook: LibraryBook) => {
    setBooks((prev) =>
      prev.map((b) => (b.id === updatedBook.id ? updatedBook : b))
    );
    if (readerBook?.id === updatedBook.id) {
      setReaderBook(updatedBook);
    }
    try {
      await editLibraryBook(updatedBook, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(
        `Data & stok "${updatedBook.title}" (${updatedBook.stokTersedia}/${updatedBook.stokTotal}) diperbarui.`,
        'success'
      );
      if (!session.isDemo) {
        setTimeout(() => loadData(false), 1200);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal memperbarui data buku.',
        'error'
      );
    }
  };

  const handleConfirmDeleteBook = async () => {
    if (!deleteBookTarget) return;
    setConfirmBusy(true);
    try {
      setBooks((prev) => prev.filter((b) => b.id !== deleteBookTarget.id));
      await deleteLibraryBook(deleteBookTarget.id, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(`Buku "${deleteBookTarget.title}" berhasil dihapus.`, 'success');
      setDeleteBookTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal menghapus buku.',
        'error'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleAddMember = async (newMember: LibraryMember) => {
    setMembers((prev) => [...prev, newMember]);
    setActiveTab('members');
    try {
      await addLibraryMember(newMember, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(`Anggota "${newMember.nama}" berhasil didaftarkan.`, 'success');
      if (!session.isDemo) {
        setTimeout(() => loadData(false), 1200);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal menyimpan anggota ke server.',
        'error'
      );
    }
  };

  const handleEditMember = async (
    usernameLama: string,
    updated: LibraryMember,
    passwordBaru: string
  ) => {
    setMembers((prev) =>
      prev.map((m) => (m.username === usernameLama ? updated : m))
    );
    try {
      await editLibraryMember(usernameLama, updated, passwordBaru, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(`Identitas "${updated.nama}" berhasil diperbarui.`, 'success');
      if (!session.isDemo) {
        setTimeout(() => loadData(false), 1200);
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal memperbarui anggota.',
        'error'
      );
    }
  };

  const handleConfirmDeleteMember = async () => {
    if (!deleteMemberTarget) return;
    setConfirmBusy(true);
    try {
      setMembers((prev) =>
        prev.filter((m) => m.username !== deleteMemberTarget.username)
      );
      await deleteLibraryMember(deleteMemberTarget.username, {
        gasApiUrl: school?.gasApiUrl,
        isDemo: session.isDemo,
      });
      notify(`Anggota "${deleteMemberTarget.nama}" berhasil dihapus.`, 'success');
      setDeleteMemberTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Gagal menghapus anggota.',
        'error'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const triggerCsvDownload = (filename: string, csvContent: string) => {
    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadBooksCsv = () => {
    const headers = [
      'ID Buku',
      'Judul Buku',
      'Penulis',
      'Kategori',
      'Tahun Terbit',
      'ISBN',
      'Status',
      'Stok Total',
      'Stok Tersedia',
      'Rak Penyimpanan',
    ];
    const rows = books.map((b) =>
      [
        b.id,
        b.title,
        b.author,
        b.category,
        String(b.year),
        b.isbn,
        b.status,
        String(b.stokTotal),
        String(b.stokTersedia),
        b.rakPenyimpanan || '-',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const tgl = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(
      `Laporan_Koleksi_Buku_${tgl}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
    setReportOpen(false);
    notify('Laporan Koleksi Buku (.CSV) diunduh.', 'success');
  };

  const handleDownloadMembersCsv = () => {
    const headers = [
      'ID Anggota',
      'Nama Lengkap',
      'Username',
      'Peran',
      'Kelas / Instansi',
      'Berlaku Hingga',
    ];
    const rows = members.map((m) =>
      [
        m.idAnggota,
        m.nama,
        m.username,
        m.role,
        m.kelas,
        m.berlaku,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const tgl = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(
      `Laporan_Data_Anggota_${tgl}.csv`,
      [headers.join(','), ...rows].join('\n')
    );
    setReportOpen(false);
    notify('Laporan Data Anggota (.CSV) diunduh.', 'success');
  };

  const handlePrintCard = () => {
    document.body.classList.remove('printing-report');
    document.body.classList.add('printing-card');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-card');
    }, 500);
  };

  const handlePrintFullReport = () => {
    setReportOpen(false);
    setPrintingReport(true);
    setTimeout(() => {
      document.body.classList.remove('printing-card');
      document.body.classList.add('printing-report');
      window.print();
      setTimeout(() => {
        document.body.classList.remove('printing-report');
        setPrintingReport(false);
      }, 500);
    }, 100);
  };

  const schoolDisplayName = school?.namaSekolah || 'Cendekia Library';
  const topbarTitle =
    activeTab === 'members'
      ? 'Daftar Anggota Perpustakaan'
      : activeTab === 'borrowed'
      ? 'Sirkulasi Buku Dipinjam'
      : 'Semua Katalog Buku';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex transition-colors">
      {/* Print Styles for Card & Full Report */}
      <style>{`
        @media print {
          body.printing-card * { visibility: hidden !important; }
          body.printing-card #print-card-area,
          body.printing-card #print-card-area * { visibility: visible !important; }
          body.printing-card #print-card-area {
            position: fixed !important; left: 50% !important; top: 50% !important;
            transform: translate(-50%, -50%) !important; margin: 0 !important;
            box-shadow: none !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
          }
          body.printing-report * { visibility: hidden !important; }
          body.printing-report #print-report-area,
          body.printing-report #print-report-area * { visibility: visible !important; }
          body.printing-report #print-report-area {
            position: absolute !important; left: 0 !important; top: 0 !important;
            width: 100% !important; padding: 16px !important; background: #fff !important; color: #0f172a !important;
            -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
          }
        }
      `}</style>

      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? 'lg:w-20' : 'w-72'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col min-h-0 flex-1 overflow-y-auto">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <LibraryLogo className="w-10 h-10 shrink-0" />
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-none truncate">
                    Cendekia<span className="text-emerald-600">Library</span>
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 truncate">
                    {schoolDisplayName}
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3.5 space-y-5">
            {onBackToSuperuser && (
              <button
                type="button"
                onClick={onBackToSuperuser}
                className="w-full px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span>Kembali ke Superuser</span>}
              </button>
            )}

            <div className="space-y-1">
              {!sidebarCollapsed && (
                <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Menu Utama
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  activeTab === 'all'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                } ${sidebarCollapsed ? 'lg:justify-center' : ''}`}
              >
                <LayoutGrid className="w-5 h-5 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">Semua Katalog</span>}
              </button>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('borrowed');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                      activeTab === 'borrowed'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    } ${sidebarCollapsed ? 'lg:justify-center' : ''}`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <BookMarked className="w-5 h-5 shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate">Buku Dipinjam</span>
                      )}
                    </span>
                    {!sidebarCollapsed && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-extrabold tabular-nums">
                        {stats.borrowedBooks}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('members');
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                      activeTab === 'members'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    } ${sidebarCollapsed ? 'lg:justify-center' : ''}`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <IdCard className="w-5 h-5 shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="truncate">Daftar Anggota</span>
                      )}
                    </span>
                    {!sidebarCollapsed && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 font-extrabold tabular-nums">
                        {stats.totalMembers}
                      </span>
                    )}
                  </button>
                </>
              )}
            </div>

            {isAdmin && (
              <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                {!sidebarCollapsed && (
                  <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                    Kelola Pustaka
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAddBookOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 transition cursor-pointer ${
                    sidebarCollapsed ? 'lg:justify-center' : ''
                  }`}
                >
                  <PlusCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                  {!sidebarCollapsed && <span>+ Tambah Buku</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAddMemberOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 transition cursor-pointer ${
                    sidebarCollapsed ? 'lg:justify-center' : ''
                  }`}
                >
                  <UserPlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  {!sidebarCollapsed && <span>+ Tambah Anggota</span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportOpen(true);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-700 transition cursor-pointer ${
                    sidebarCollapsed ? 'lg:justify-center' : ''
                  }`}
                >
                  <FileSpreadsheet className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  {!sidebarCollapsed && <span>Laporan &amp; Ekspor</span>}
                </button>
              </div>
            )}

            <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              {!sidebarCollapsed && (
                <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Pengaturan
                </p>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={() => loadData(true)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer ${
                  sidebarCollapsed ? 'lg:justify-center' : ''
                }`}
              >
                <RefreshCw
                  className={`w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 ${
                    loading ? 'animate-spin' : ''
                  }`}
                />
                {!sidebarCollapsed && <span>Sinkronkan Data</span>}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer ${
                  sidebarCollapsed ? 'lg:justify-center' : ''
                }`}
              >
                {darkMode ? (
                  <Sun className="w-5 h-5 text-amber-400 shrink-0" />
                ) : (
                  <Moon className="w-5 h-5 shrink-0" />
                )}
                {!sidebarCollapsed && (
                  <span>{darkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
                )}
              </button>
            </div>
          </nav>
        </div>

        {/* User Profile & Logout */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-900">
          <div
            className={`flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ${
              sidebarCollapsed ? 'lg:justify-center' : ''
            }`}
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {session.nama}
                </p>
                <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {isAdmin ? 'Administrator' : 'Anggota (Mode Baca)'}
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Right Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth >= 1024) {
                    setSidebarCollapsed((v) => !v);
                  } else {
                    setMobileMenuOpen((v) => !v);
                  }
                }}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                {topbarTitle}
              </h2>
            </div>

            <div className="relative flex-1 max-w-md w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'members'
                    ? 'Cari nama anggota, ID anggota, atau kelas...'
                    : 'Cari judul, penulis, ISBN, atau rak penyimpanan...'
                }
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-medium focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {/* Status Banner */}
          {session.isDemo ? (
            <div className="rounded-2xl p-4 sm:px-5 border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold">
                    Mode Demo Lokal Aktif ({schoolDisplayName})
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Perubahan buku atau anggota disimpan pada browser lokal
                    sebagai simulasi.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-200 text-amber-900 shrink-0">
                Mode Demo
              </span>
            </div>
          ) : (
            <div className="rounded-2xl p-4 sm:px-5 border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  {isAdmin ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <BookOpen className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-extrabold">
                    {isAdmin
                      ? `Mode Administrator — ${schoolDisplayName}`
                      : `Akses Anggota — ${schoolDisplayName}`}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    {isAdmin
                      ? 'Kontrol penuh perpustakaan: kelola katalog, peminjaman, anggota, cetak kartu, dan ekspor laporan.'
                      : 'Jelajahi katalog, cari buku, dan baca pratinjau bab pertama.'}
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-200 text-emerald-900 dark:bg-emerald-900 dark:text-emerald-200 shrink-0">
                Sinkronisasi Data Aktif
              </span>
            </div>
          )}

          {/* KPI Stats */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Total Koleksi Buku
                </p>
                <p className="text-3xl font-extrabold mt-1 tabular-nums">
                  {stats.totalBooks}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {(stats.totalStock ?? stats.totalBooks).toLocaleString('id-ID')} total eksemplar
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center">
                <Library className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Stok Tersedia di Rak
                </p>
                <p className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                  {(stats.availableStock ?? stats.availableBooks).toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {stats.availableBooks} judul siap dipinjam
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Sedang Dipinjam
                </p>
                <p className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
                  {(stats.borrowedStock ?? stats.borrowedBooks).toLocaleString('id-ID')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {stats.borrowedBooks} judul dalam sirkulasi
                </p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
                <BookmarkCheck className="w-6 h-6" />
              </div>
            </div>

            {isAdmin && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Anggota Terdaftar
                  </p>
                  <p className="text-3xl font-extrabold text-indigo-600 mt-1 tabular-nums">
                    {stats.totalMembers}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Keanggotaan aktif
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
              </div>
            )}
          </section>

          {/* Books View */}
          {activeTab !== 'members' ? (
            <>
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Kategori Koleksi:
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold">
                    {activeTab === 'borrowed'
                      ? 'Sirkulasi Buku (Sedang Dipinjam)'
                      : selectedCategory === 'Semua'
                      ? 'Menampilkan Semua Koleksi'
                      : `Kategori: ${selectedCategory}`}
                  </h2>
                  <span className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
                    {filteredBooks.length} buku ditampilkan
                  </span>
                </div>

                {loading ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center max-w-lg mx-auto">
                    <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-3" />
                    <h3 className="text-base font-bold">Menghubungkan ke Database...</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Sedang mengambil katalog dan data anggota sekolah.
                    </p>
                  </div>
                ) : filteredBooks.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center max-w-lg mx-auto">
                    <BookX className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                    <h3 className="text-base font-bold">
                      Tidak ada buku yang sesuai
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      Coba ubah kata kunci pencarian atau pilih kategori &quot;Semua&quot;.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('Semua');
                        setSearchQuery('');
                        setActiveTab('all');
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Tampilkan Semua Buku
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {filteredBooks.map((book) => {
                      const canBorrow = book.stokTersedia > 0;
                      const canReturn =
                        book.stokTersedia < book.stokTotal ||
                        book.status.trim().toLowerCase() === 'dipinjam';
                      const hasCover =
                        book.cover.startsWith('http://') ||
                        book.cover.startsWith('https://');
                      return (
                        <article
                          key={book.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
                        >
                          <div>
                            <div
                              className={`relative h-44 bg-gradient-to-br ${book.theme} p-5 flex flex-col justify-between text-white overflow-hidden`}
                            >
                              {hasCover && (
                                <img
                                  src={book.cover}
                                  alt={book.title}
                                  onError={(e) => {
                                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                                  }}
                                  className="absolute inset-0 w-full h-full object-cover opacity-40"
                                />
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

                              <div className="flex items-start justify-between gap-2 relative z-10">
                                <span className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-black/35 text-white">
                                  {book.category}
                                </span>
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums ${
                                    canBorrow
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {canBorrow
                                    ? book.stokTersedia < book.stokTotal
                                      ? `Stok ${book.stokTersedia}/${book.stokTotal}`
                                      : 'Tersedia'
                                    : book.stokTotal === 0
                                    ? 'Stok 0'
                                    : 'Dipinjam'}
                                </span>
                              </div>

                              <div className="relative z-10 mt-auto">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/90">
                                  {book.year} &middot; {book.id}
                                </p>
                                <h3 className="text-base font-extrabold leading-snug line-clamp-2 mt-0.5">
                                  {book.title}
                                </h3>
                              </div>
                            </div>

                            <div className="p-4 space-y-2">
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                                {book.author}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                                {book.synopsis}
                              </p>
                              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                                  <Archive className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>
                                    Stok {book.stokTersedia}/{book.stokTotal}
                                  </span>
                                </span>
                                <span
                                  className="inline-flex items-center gap-1 font-medium truncate max-w-[130px]"
                                  title={book.rakPenyimpanan || 'Belum diatur'}
                                >
                                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                  <span className="truncate">
                                    {book.rakPenyimpanan || 'Rak -'}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="p-3.5 pt-3 flex items-center gap-1.5 border-t border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setReaderBook(book)}
                              className={`${
                                isAdmin ? '' : 'w-full'
                              } py-2 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer`}
                            >
                              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Baca</span>
                            </button>

                            {isAdmin && (
                              <>
                                {canBorrow && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBorrow(book, 'borrow')}
                                    title="Pinjam 1 eksemplar"
                                    className="flex-1 py-2 px-2.5 rounded-xl text-white font-bold text-xs bg-blue-600 hover:bg-blue-700 flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <BookmarkPlus className="w-3.5 h-3.5 shrink-0" />
                                    <span>Pinjam</span>
                                  </button>
                                )}
                                {canReturn && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBorrow(book, 'return')}
                                    title="Kembalikan 1 eksemplar"
                                    className={`${
                                      canBorrow ? 'px-2.5' : 'flex-1 px-2.5'
                                    } py-2 rounded-xl text-white font-bold text-xs bg-amber-600 hover:bg-amber-700 flex items-center justify-center gap-1 cursor-pointer`}
                                  >
                                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                    {!canBorrow && <span>Kembali</span>}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEditingBook(book)}
                                  title="Edit Buku, Stok & Rak"
                                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteBookTarget(book)}
                                  title="Hapus Buku"
                                  className="p-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          ) : (
            /* Members View */
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold">
                    Manajemen Anggota Perpustakaan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Kelola identitas keanggotaan dan cetak kartu anggota sekolah.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddMemberOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Daftarkan Anggota Baru</span>
                </button>
              </div>

              {filteredMembers.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                  Tidak ada data anggota yang sesuai pencarian.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredMembers.map((m) => {
                    const fallback = `https://placehold.co/150x180/ecfdf5/047857?text=${encodeURIComponent(
                      m.nama.charAt(0).toUpperCase()
                    )}`;
                    const isAdm = m.role === 'admin';
                    return (
                      <div
                        key={m.username + m.idAnggota}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start gap-4">
                          <img
                            src={m.foto || fallback}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = fallback;
                            }}
                            alt={m.nama}
                            className="w-16 h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                                {m.idAnggota}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                  isAdm
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {m.role}
                              </span>
                            </div>
                            <h3 className="text-sm font-extrabold truncate mt-1">
                              {m.nama}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                              {m.kelas}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              User: <strong>{m.username}</strong> &middot; s/d{' '}
                              {m.berlaku}
                            </p>
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMember(m)}
                            className="flex-1 py-2 px-2.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCardMember(m)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteMemberTarget(m)}
                            title="Hapus Anggota"
                            className="py-2 px-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>

        {/* Footer */}
        <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-5 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          <p className="font-medium">
            &copy; 2026 <strong className="text-slate-900 dark:text-white">Cendekia Library</strong> &middot; by Give Me Five
          </p>
        </footer>
      </div>

      {/* Print Full Report Container (visible only when printing) */}
      {printingReport && (
        <div id="print-report-area" className="bg-white text-slate-900 p-6">
          <div style={{ maxWidth: 900, margin: '0 auto', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
            <div style={{ borderBottom: '3px solid #059669', paddingBottom: 12, marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, color: '#064e3b' }}>
                  CENDEKIA LIBRARY &mdash; {schoolDisplayName}
                </h1>
                <p style={{ fontSize: 12, color: '#475569', margin: '4px 0 0 0' }}>
                  Laporan Resmi Koleksi Buku, Sirkulasi &amp; Keanggotaan Perpustakaan
                </p>
              </div>
              <div style={{ textAlign: 'right', fontSize: 11, color: '#475569' }}>
                <p style={{ margin: 0 }}>
                  Dicetak: <strong>{new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}</strong>
                </p>
                <p style={{ margin: '2px 0 0 0' }}>
                  Petugas: <strong>{session.nama}</strong>
                </p>
              </div>
            </div>

            <h2 style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
              I. Daftar Koleksi &amp; Status Sirkulasi Buku ({books.length})
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginBottom: 24 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #94a3b8', textAlign: 'left' }}>
                  <th style={{ padding: 6 }}>No</th>
                  <th style={{ padding: 6 }}>ID</th>
                  <th style={{ padding: 6 }}>Judul Buku</th>
                  <th style={{ padding: 6 }}>Penulis</th>
                  <th style={{ padding: 6 }}>Kategori</th>
                  <th style={{ padding: 6 }}>Rak</th>
                  <th style={{ padding: 6 }}>Stok</th>
                  <th style={{ padding: 6 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {books.map((b, i) => (
                  <tr key={b.id + i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: 6 }}>{i + 1}</td>
                    <td style={{ padding: 6 }}>{b.id}</td>
                    <td style={{ padding: 6, fontWeight: 600 }}>{b.title}</td>
                    <td style={{ padding: 6 }}>{b.author}</td>
                    <td style={{ padding: 6 }}>{b.category}</td>
                    <td style={{ padding: 6 }}>{b.rakPenyimpanan || '-'}</td>
                    <td style={{ padding: 6 }}>{b.stokTersedia}/{b.stokTotal}</td>
                    <td style={{ padding: 6 }}>{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2 style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>
              II. Daftar Anggota Perpustakaan Terdaftar ({members.length})
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #94a3b8', textAlign: 'left' }}>
                  <th style={{ padding: 6 }}>No</th>
                  <th style={{ padding: 6 }}>ID Anggota</th>
                  <th style={{ padding: 6 }}>Nama Lengkap</th>
                  <th style={{ padding: 6 }}>Kelas / Instansi</th>
                  <th style={{ padding: 6 }}>Peran</th>
                  <th style={{ padding: 6 }}>Berlaku</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m, i) => (
                  <tr key={m.username + i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: 6 }}>{i + 1}</td>
                    <td style={{ padding: 6 }}>{m.idAnggota}</td>
                    <td style={{ padding: 6, fontWeight: 600 }}>{m.nama}</td>
                    <td style={{ padding: 6 }}>{m.kelas}</td>
                    <td style={{ padding: 6 }}>{m.role}</td>
                    <td style={{ padding: 6 }}>{m.berlaku}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <ReaderModal
        book={readerBook}
        isAdmin={isAdmin}
        onClose={() => setReaderBook(null)}
        onToggleBorrow={handleToggleBorrow}
      />

      <AddBookModal
        isOpen={addBookOpen}
        existingCount={books.length}
        onClose={() => setAddBookOpen(false)}
        onSave={handleAddBook}
      />

      <EditBookModal
        book={editingBook}
        onClose={() => setEditingBook(null)}
        onSave={handleEditBook}
      />

      <AddMemberModal
        isOpen={addMemberOpen}
        existingCount={members.length}
        onClose={() => setAddMemberOpen(false)}
        onSave={handleAddMember}
      />

      <EditMemberModal
        member={editingMember}
        onClose={() => setEditingMember(null)}
        onSave={handleEditMember}
      />

      <MemberCardModal
        member={cardMember}
        schoolName={schoolDisplayName}
        onClose={() => setCardMember(null)}
        onPrint={handlePrintCard}
      />

      <ReportModal
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
        onDownloadBooksCsv={handleDownloadBooksCsv}
        onDownloadMembersCsv={handleDownloadMembersCsv}
        onPrintFullReport={handlePrintFullReport}
      />

      <LibraryConfirmDialog
        isOpen={Boolean(deleteBookTarget)}
        title="Hapus Buku dari Katalog?"
        message={`Buku "${deleteBookTarget?.title || ''}" akan dihapus dari katalog sekolah. Lanjutkan?`}
        confirmLabel="Ya, Hapus Buku"
        busy={confirmBusy}
        onCancel={() => setDeleteBookTarget(null)}
        onConfirm={handleConfirmDeleteBook}
      />

      <LibraryConfirmDialog
        isOpen={Boolean(deleteMemberTarget)}
        title="Hapus Anggota Perpustakaan?"
        message={`Anggota "${deleteMemberTarget?.nama || ''}" (${deleteMemberTarget?.idAnggota || ''}) akan dihapus. Lanjutkan?`}
        confirmLabel="Ya, Hapus Anggota"
        busy={confirmBusy}
        onCancel={() => setDeleteMemberTarget(null)}
        onConfirm={handleConfirmDeleteMember}
      />

      <LibraryToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
