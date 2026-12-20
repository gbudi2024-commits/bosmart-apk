import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CloudDownload,
  Copy,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
  Unlock,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { LibrarySchool, LibrarySuperuserConfig } from '../types';
import { MASTER_GAS_CODE_TEMPLATE } from '../../services/superAdminApi';
import { pingLibraryEndpoint } from '../services/libraryGasApi';
import {
  deleteRemoteLibrarySchoolRow,
  exportLibrarySchoolsSummaryXlsx,
  gantiLibrarySuperuserPassword,
  getLibrarySuperuserConfig,
  getManagedLibrarySchools,
  isLibraryUsingDefaultSuperuserPassword,
  pushLibraryPortalConfigToMaster,
  saveLibrarySuperuserConfig,
  saveManagedLibrarySchools,
  saveRemoteLibrarySchoolRow,
  setRemoteLibrarySchoolStatus,
  syncAllLibrarySchools,
  syncLibraryFromPortalSpreadsheet,
  syncSingleLibrarySchool,
  testLibraryMasterGas,
} from '../services/libraryPortalApi';
import { LibraryLogo } from './LibraryLogo';
import { LibraryConfirmDialog, LibraryToast } from './LibraryDialogs';

type AdminTab = 'schools' | 'connections' | 'export' | 'settings';
type FilterMode = 'all' | 'connected' | 'attention' | 'locked';

interface LibrarySuperuserDashboardProps {
  adminName: string;
  onEnterSchool: (school: LibrarySchool) => void;
  onLogout: () => void;
}

export const LibrarySuperuserDashboard: React.FC<
  LibrarySuperuserDashboardProps
> = ({ adminName, onEnterSchool, onLogout }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('schools');
  const [schools, setSchools] = useState<LibrarySchool[]>(() =>
    getManagedLibrarySchools()
  );
  const [config, setConfig] = useState<LibrarySuperuserConfig>(() =>
    getLibrarySuperuserConfig()
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncProgress, setSyncProgress] = useState({ completed: 0, total: 0 });
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const syncAbortRef = useRef<AbortController | null>(null);

  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);
  const notify = (
    message: string,
    type: 'success' | 'error' | 'info' = 'info'
  ) => {
    setToast({ id: Date.now(), message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Modal Tambah/Edit Sekolah
  const [editingSchool, setEditingSchool] = useState<LibrarySchool | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formId, setFormId] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formNpsn, setFormNpsn] = useState('');
  const [formWilayah, setFormWilayah] = useState('Jawa barat');
  const [formTipe, setFormTipe] = useState('SD');
  const [formGasUrl, setFormGasUrl] = useState('');
  const [formWebUrl, setFormWebUrl] = useState('');
  const [testingUrl, setTestingUrl] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<LibrarySchool | null>(null);

  // Settings / Password
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [passKonfirmasi, setPassKonfirmasi] = useState('');
  const [changingPass, setChangingPass] = useState(false);
  const [testingMasterGas, setTestingMasterGas] = useState(false);
  const [showMasterTemplate, setShowMasterTemplate] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  useEffect(() => {
    const syncConfig = () => setConfig(getLibrarySuperuserConfig());
    window.addEventListener('library-config-updated', syncConfig);

    let active = true;
    const cfg = getLibrarySuperuserConfig();
    if (cfg.portalSpreadsheetUrl) {
      setSyncingPortal(true);
      syncLibraryFromPortalSpreadsheet(
        cfg.portalSpreadsheetUrl,
        cfg.maxSchools,
        cfg.portalSheetTab
      )
        .then((res) => {
          if (active && res.success && res.schools) {
            setSchools(res.schools);
          }
        })
        .finally(() => {
          if (active) setSyncingPortal(false);
        });
    }
    return () => {
      active = false;
      window.removeEventListener('library-config-updated', syncConfig);
      syncAbortRef.current?.abort();
    };
  }, []);

  const stats = useMemo(() => {
    const connected = schools.filter(
      (s) => s.connectionState === 'connected'
    ).length;
    const locked = schools.filter((s) => s.status === 'locked').length;
    const attention = schools.filter(
      (s) =>
        s.connectionState === 'error' || !s.gasApiUrl?.startsWith('http')
    ).length;
    const totalBooks = schools.reduce(
      (acc, s) => acc + (s.stats?.totalBooks || 0),
      0
    );
    const totalMembers = schools.reduce(
      (acc, s) => acc + (s.stats?.totalMembers || 0),
      0
    );
    return {
      total: schools.length,
      connected,
      locked,
      attention,
      totalBooks,
      totalMembers,
    };
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schools.filter((s) => {
      if (filterMode === 'connected' && s.connectionState !== 'connected')
        return false;
      if (filterMode === 'locked' && s.status !== 'locked') return false;
      if (
        filterMode === 'attention' &&
        s.connectionState !== 'error' &&
        Boolean(s.gasApiUrl?.startsWith('http'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.namaSekolah.toLowerCase().includes(q) ||
        (s.wilayah || '').toLowerCase().includes(q) ||
        (s.npsn || '').toLowerCase().includes(q)
      );
    });
  }, [schools, searchQuery, filterMode]);

  const handlePullPortal = async () => {
    setSyncingPortal(true);
    try {
      const res = await syncLibraryFromPortalSpreadsheet(
        config.portalSpreadsheetUrl,
        config.maxSchools,
        config.portalSheetTab
      );
      if (res.success && res.schools) {
        setSchools(res.schools);
        notify(res.message, 'success');
      } else {
        notify(res.message, 'error');
      }
    } finally {
      setSyncingPortal(false);
    }
  };

  const handleSyncAll = async () => {
    if (syncingAll) return;
    const controller = new AbortController();
    syncAbortRef.current = controller;
    setSyncingAll(true);
    setSyncProgress({ completed: 0, total: schools.length });

    try {
      const updated = await syncAllLibrarySchools(
        schools,
        (completed, total, partial) => {
          setSyncProgress({ completed, total });
          setSchools(partial);
        },
        { concurrency: 5, signal: controller.signal }
      );
      if (!controller.signal.aborted) {
        setSchools(updated);
        notify(`Sinkronisasi selesai (${updated.length} sekolah).`, 'success');
      }
    } finally {
      setSyncingAll(false);
      syncAbortRef.current = null;
    }
  };

  const handleStopSync = () => {
    syncAbortRef.current?.abort();
    setSyncingAll(false);
    notify('Sinkronisasi massal dihentikan.', 'info');
  };

  const handleSyncOne = async (school: LibrarySchool) => {
    setSyncingIds((prev) => ({ ...prev, [school.id]: true }));
    try {
      const updated = await syncSingleLibrarySchool(school);
      const next = schools.map((s) => (s.id === school.id ? updated : s));
      setSchools(next);
      saveManagedLibrarySchools(next);
      if (updated.connectionState === 'connected') {
        notify(`${school.namaSekolah} berhasil disinkronkan.`, 'success');
      } else if (updated.connectionState === 'local') {
        notify(`${school.namaSekolah} belum memiliki URL GAS (/exec).`, 'info');
      } else {
        notify(
          updated.lastError || `Gagal sinkronisasi ${school.namaSekolah}.`,
          'error'
        );
      }
    } finally {
      setSyncingIds((prev) => ({ ...prev, [school.id]: false }));
    }
  };

  const handleToggleLock = async (school: LibrarySchool) => {
    const nextStatus: LibrarySchool['status'] =
      school.status === 'locked' ? 'active' : 'locked';
    const next: LibrarySchool[] = schools.map((s) =>
      s.id === school.id ? { ...s, status: nextStatus } : s
    );
    setSchools(next);
    saveManagedLibrarySchools(next);

    if (!config.masterGasUrl || !config.masterGasUrl.trim().startsWith('http')) {
      notify(
        nextStatus === 'locked'
          ? `Akses ${school.id} dikunci Superuser (lokal). Pasang URL Master GAS (/exec) agar tulisan "locked" otomatis ditulis ke ${config.portalSheetTab}.`
          : `Kunci ${school.id} dibuka Superuser (lokal). Pasang URL Master GAS (/exec) agar otomatis terhapus dari ${config.portalSheetTab}.`,
        'info'
      );
      return;
    }

    const remote = await setRemoteLibrarySchoolStatus(school.id, nextStatus);
    if (remote.syncedRemote) {
      notify(
        nextStatus === 'locked'
          ? `Akses ${school.id} dikunci — tulisan "locked" otomatis masuk ke Google Sheets (${config.portalSheetTab}).`
          : `Kunci ${school.id} dibuka — tulisan "locked" otomatis dihapus dari Google Sheets (${config.portalSheetTab}).`,
        'success'
      );
    } else {
      notify(
        `Status lokal berubah, namun gagal memperbarui Google Sheets: ${
          remote.message || 'Periksa URL Master GAS Portal Bosmart.'
        }`,
        'error'
      );
    }
  };

  const handleBulkLockStatus = async (nextStatus: LibrarySchool['status']) => {
    const next: LibrarySchool[] = schools.map((s) => ({ ...s, status: nextStatus }));
    setSchools(next);
    saveManagedLibrarySchools(next);

    if (!config.masterGasUrl || !config.masterGasUrl.trim().startsWith('http')) {
      notify(
        nextStatus === 'locked'
          ? `Seluruh sekolah dikunci Superuser (lokal). Pasang URL Master GAS (/exec) untuk sinkron otomatis ke ${config.portalSheetTab}.`
          : `Kunci seluruh sekolah dibuka Superuser (lokal). Pasang URL Master GAS (/exec) untuk hapus "locked" di ${config.portalSheetTab}.`,
        'info'
      );
      return;
    }

    const remote = await setRemoteLibrarySchoolStatus('*', nextStatus);
    if (remote.syncedRemote) {
      notify(
        nextStatus === 'locked'
          ? `Seluruh sekolah dikunci & tulisan "locked" masuk ke ${config.portalSheetTab}.`
          : `Seluruh kunci sekolah dibuka & tulisan "locked" dihapus dari ${config.portalSheetTab}.`,
        'success'
      );
    } else {
      notify(
        `Gagal menyinkronkan ke Google Sheets: ${remote.message || 'Periksa Master GAS.'}`,
        'error'
      );
    }
  };

  const openAddModal = () => {
    setEditingSchool(null);
    setFormId('');
    setFormNama('');
    setFormNpsn('');
    setFormWilayah('Jawa barat');
    setFormTipe('SD');
    setFormGasUrl('');
    setFormWebUrl('');
    setIsAddModalOpen(true);
  };

  const openEditModal = (school: LibrarySchool) => {
    setEditingSchool(school);
    setFormId(school.id);
    setFormNama(school.namaSekolah);
    setFormNpsn(school.npsn || '');
    setFormWilayah(school.wilayah || 'Jawa barat');
    setFormTipe(school.tipe || 'SD');
    setFormGasUrl(school.gasApiUrl || '');
    setFormWebUrl(school.webUrl || '');
    setIsAddModalOpen(true);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = formId.trim();
    const namaSekolah = formNama.trim() || id;
    if (!id) {
      notify('ID Sekolah wajib diisi.', 'error');
      return;
    }

    const cleanGas = formGasUrl.trim();
    if (cleanGas.endsWith('/dev')) {
      notify(
        'URL tidak boleh berakhiran /dev. Gunakan URL Web App berakhiran /exec.',
        'error'
      );
      return;
    }

    if (editingSchool) {
      const savedTarget: LibrarySchool = {
        ...editingSchool,
        id,
        namaSekolah,
        npsn: formNpsn.trim() || undefined,
        wilayah: formWilayah.trim(),
        tipe: formTipe.trim(),
        gasApiUrl: cleanGas,
        webUrl: formWebUrl.trim(),
        connectionState: cleanGas.startsWith('http') ? 'untested' : 'local',
      };
      const next: LibrarySchool[] = schools.map((s) =>
        s.id === editingSchool.id ? savedTarget : s
      );
      setSchools(next);
      saveManagedLibrarySchools(next);
      const remote = await saveRemoteLibrarySchoolRow(savedTarget, editingSchool.id);
      if (remote.syncedRemote) {
        notify(
          `Data ${id} diperbarui & tersinkron online ke ${config.portalSheetTab} Portal Bosmart.`,
          'success'
        );
      } else if (!config.masterGasUrl?.trim()) {
        notify(
          `Data ${id} tersimpan di browser ini. Hubungkan Master GAS (/exec) di Master & Keamanan agar sinkron ke ${config.portalSheetTab}.`,
          'info'
        );
      } else {
        notify(
          `Data ${id} tersimpan lokal, gagal sinkron Portal: ${
            remote.message || 'Periksa Master GAS.'
          }`,
          'error'
        );
      }
    } else {
      if (schools.some((s) => s.id.toUpperCase() === id.toUpperCase())) {
        notify(`ID Sekolah "${id}" sudah ada.`, 'error');
        return;
      }
      const savedTarget: LibrarySchool = {
        id,
        namaSekolah,
        npsn: formNpsn.trim() || undefined,
        wilayah: formWilayah.trim(),
        tipe: formTipe.trim(),
        gasApiUrl: cleanGas,
        webUrl: formWebUrl.trim(),
        status: 'active',
        connectionState: cleanGas.startsWith('http') ? 'untested' : 'local',
      };
      const next: LibrarySchool[] = [...schools, savedTarget];
      setSchools(next);
      saveManagedLibrarySchools(next);
      const remote = await saveRemoteLibrarySchoolRow(savedTarget);
      if (remote.syncedRemote) {
        notify(
          `Sekolah ${id} ditambahkan & tersinkron online ke ${config.portalSheetTab} Portal Bosmart.`,
          'success'
        );
      } else if (!config.masterGasUrl?.trim()) {
        notify(
          `Sekolah ${id} ditambahkan di browser ini. Hubungkan Master GAS (/exec) agar sinkron ke ${config.portalSheetTab}.`,
          'info'
        );
      } else {
        notify(
          `Sekolah ${id} tersimpan lokal, gagal sinkron Portal: ${
            remote.message || 'Periksa Master GAS.'
          }`,
          'error'
        );
      }
    }

    setIsAddModalOpen(false);
  };

  const handleTestFormUrl = async () => {
    if (!formGasUrl.trim()) {
      notify('Masukkan URL Apps Script (/exec) terlebih dahulu.', 'error');
      return;
    }
    setTestingUrl(true);
    try {
      const res = await pingLibraryEndpoint(formGasUrl.trim());
      notify(res.message, res.success ? 'success' : 'error');
    } finally {
      setTestingUrl(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const removedId = deleteTarget.id;
    const next = schools.filter((s) => s.id !== removedId);
    setSchools(next);
    saveManagedLibrarySchools(next);
    setDeleteTarget(null);
    const remote = await deleteRemoteLibrarySchoolRow(removedId);
    notify(
      remote.syncedRemote
        ? `Sekolah ${removedId} dihapus dari Superuser & tab ${config.portalSheetTab} Portal Bosmart.`
        : `Sekolah ${removedId} dihapus dari daftar browser ini.`,
      'info'
    );
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    saveLibrarySuperuserConfig(config);
    const synced = await pushLibraryPortalConfigToMaster(config);
    notify(
      synced
        ? 'Pengaturan Portal & Master Kontroler tersimpan dan tersinkron online.'
        : 'Pengaturan Database Portal & Superuser disimpan di browser ini.',
      'success'
    );
  };

  const handleTestMasterGas = async () => {
    saveLibrarySuperuserConfig(config);
    setTestingMasterGas(true);
    try {
      const res = await testLibraryMasterGas(config.masterGasUrl);
      notify(res.message, res.success ? 'success' : 'error');
    } finally {
      setTestingMasterGas(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passBaru !== passKonfirmasi) {
      notify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }
    setChangingPass(true);
    try {
      const res = await gantiLibrarySuperuserPassword(
        passLama,
        passBaru,
        config.adminUsername
      );
      notify(res.message, res.success ? 'success' : 'error');
      if (res.success) {
        setPassLama('');
        setPassBaru('');
        setPassKonfirmasi('');
      }
    } finally {
      setChangingPass(false);
    }
  };

  const handleCopyMasterTemplate = async () => {
    try {
      await navigator.clipboard.writeText(MASTER_GAS_CODE_TEMPLATE);
      setCopiedTemplate(true);
      setTimeout(() => setCopiedTemplate(false), 2000);
      notify('Kode Master Apps Script berhasil disalin.', 'success');
    } catch {
      notify('Gagal menyalin otomatis. Silakan salin manual dari kotak kode.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar Superuser */}
      <aside className="w-full lg:w-[260px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <LibraryLogo className="w-10 h-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 truncate">
              Library Kontroler
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              Superuser &middot; {schools.length} Sekolah
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 space-y-2 border-b border-slate-100">
          <button
            type="button"
            onClick={openAddModal}
            className="w-full py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>
              Tambah Sekolah ({schools.length}/{config.maxSchools})
            </span>
          </button>

          {syncingAll ? (
            <button
              type="button"
              onClick={handleStopSync}
              className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 shrink-0" />
              <span>
                Hentikan ({syncProgress.completed}/{syncProgress.total})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSyncAll}
              className="w-full py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>Sinkronkan Semua</span>
            </button>
          )}

          <button
            type="button"
            disabled={syncingPortal}
            onClick={handlePullPortal}
            className="w-full py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <CloudDownload
              className={`w-3.5 h-3.5 shrink-0 ${
                syncingPortal ? 'animate-bounce' : ''
              }`}
            />
            <span>
              {syncingPortal
                ? `Menarik ${config.portalSheetTab}...`
                : `Tarik ${config.portalSheetTab}`}
            </span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-3 flex-1 space-y-1">
          <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Menu Superuser
          </p>
          {[
            {
              id: 'schools' as const,
              label: `Daftar Sekolah (${config.portalSheetTab})`,
              icon: Building2,
            },
            {
              id: 'connections' as const,
              label: 'Koneksi Database API',
              icon: Link2,
            },
            {
              id: 'export' as const,
              label: 'Ekspor Rekap Excel',
              icon: FileSpreadsheet,
            },
            {
              id: 'settings' as const,
              label: 'Master & Keamanan',
              icon: Settings,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="pt-2">
            <button
              type="button"
              onClick={onLogout}
              className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Keluar Superuser</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-100 text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700 truncate">
            {config.namaPengelola}
          </p>
          <p className="truncate">{adminName}</p>
          <p className="mt-1.5 text-[10px] text-slate-400">
            &copy; 2026 Cendekia Library &middot; by Give Me Five
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {syncingAll && (
          <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
              <span>Menyinkronkan perpustakaan sekolah secara paralel...</span>
              <span className="tabular-nums">
                {syncProgress.completed} / {syncProgress.total}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{
                  width: `${
                    syncProgress.total > 0
                      ? Math.round(
                          (syncProgress.completed / syncProgress.total) * 100
                        )
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">
              Sekolah Terdaftar
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {stats.total}{' '}
              <span className="text-sm font-medium text-slate-400">
                / {config.maxSchools}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.locked} dikunci aksesnya
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">
              Koneksi Database
            </p>
            <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
              {stats.connected}{' '}
              <span className="text-sm font-medium text-slate-500">
                Terhubung
              </span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.attention} belum isi URL / perlu cek
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">
              Agregat Koleksi Buku
            </p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {stats.totalBooks.toLocaleString('id-ID')}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Akumulasi sekolah tersinkron
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">
              Sumber Daftar Sekolah
            </p>
            <p className="text-sm font-bold text-slate-900 mt-2">
              Portal Bosmart ({config.portalSheetTab})
            </p>
            <p
              className={`text-[11px] mt-1 font-medium ${
                config.masterGasUrl?.trim().startsWith('http')
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {config.masterGasUrl?.trim().startsWith('http')
                ? 'Sinkronisasi Online 2-Arah Aktif'
                : 'Auto-tarik Portal aktif (isi Master GAS untuk edit lintas laptop)'}
            </p>
          </div>
        </div>

        {/* TAB 1: DAFTAR SEKOLAH */}
        {activeTab === 'schools' && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama sekolah, ID, wilayah, atau NPSN..."
                  className="w-full pl-10 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all' as const, label: `Semua (${schools.length})` },
                  {
                    id: 'connected' as const,
                    label: `Terhubung (${stats.connected})`,
                  },
                  {
                    id: 'attention' as const,
                    label: `Perlu Cek (${stats.attention})`,
                  },
                  {
                    id: 'locked' as const,
                    label: `Terkunci (${stats.locked})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      filterMode === f.id
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {stats.locked > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkLockStatus('active')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Buka Akun Semua</span>
                  </button>
                )}
                {stats.locked < schools.length && schools.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleBulkLockStatus('locked')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Kunci Akun Semua</span>
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Sekolah</th>
                    <th className="py-3 px-4">Koneksi Database</th>
                    <th className="py-3 px-4 text-right">Koleksi Buku</th>
                    <th className="py-3 px-4 text-right">Anggota</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredSchools.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-slate-500"
                      >
                        Tidak ada sekolah yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSchools.map((s) => {
                      const hasGas = Boolean(
                        s.gasApiUrl && s.gasApiUrl.startsWith('http')
                      );
                      const isRowSyncing = Boolean(syncingIds[s.id]);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">
                              {s.namaSekolah}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span className="font-mono">{s.id}</span>
                              {s.tipe && <span>&middot; {s.tipe}</span>}
                              {s.wilayah && <span>&middot; {s.wilayah}</span>}
                              {s.npsn && <span>&middot; NPSN {s.npsn}</span>}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {s.connectionState === 'connected' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <Wifi className="w-3.5 h-3.5" />
                                Terhubung
                              </span>
                            ) : s.connectionState === 'error' ? (
                              <span
                                className="inline-flex items-center gap-1 text-rose-600 font-semibold"
                                title={s.lastError}
                              >
                                <WifiOff className="w-3.5 h-3.5" />
                                Gangguan API
                              </span>
                            ) : hasGas ? (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                Siap Uji
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                                Belum Ada /exec
                              </span>
                            )}
                            {s.lastSyncedAt && (
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                Sinkron:{' '}
                                {new Date(s.lastSyncedAt).toLocaleTimeString(
                                  'id-ID',
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  }
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {s.stats ? `${s.stats.totalBooks} buku` : '-'}
                          </td>
                          <td className="py-3.5 px-4 text-right text-slate-600 tabular-nums">
                            {s.stats ? `${s.stats.totalMembers} org` : '-'}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEnterSchool(s)}
                                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <span>Buka Dasbor</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={isRowSyncing}
                                onClick={() => handleSyncOne(s)}
                                title="Sinkronkan Data"
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${
                                    isRowSyncing ? 'animate-spin' : ''
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                title="Edit URL Database Sekolah"
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleLock(s)}
                                title={
                                  s.status === 'locked'
                                    ? 'Buka Kunci'
                                    : 'Kunci Akses'
                                }
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  s.status === 'locked'
                                    ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {s.status === 'locked' ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(s)}
                                title="Hapus Sekolah"
                                className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: KONEKSI GAS API */}
        {activeTab === 'connections' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pemetaan Endpoint Perpustakaan (/exec)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Setiap sekolah membutuhkan URL Web App Apps Script perpustakaan
                berakhiran <code>/exec</code>. Anda juga dapat mengisi kolom{' '}
                <strong>URL GAS</strong> (atau <strong>URL_GAS_EXEC</strong>) pada tab{' '}
                <code>{config.portalSheetTab}</code> di Google Sheets{' '}
                <strong>Portal Bosmart</strong> untuk memetakan sekolah secara otomatis.
              </p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {schools.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      {s.namaSekolah}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {s.gasApiUrl ||
                        '(Belum ada URL /exec — klik Edit untuk mengisi)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Edit URL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSyncOne(s)}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Uji &amp; Sinkron
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: EKSPOR */}
        {activeTab === 'export' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Ekspor Rekapitulasi Perpustakaan Sekolah
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Unduh rekapitulasi jumlah koleksi buku, buku dipinjam, dan jumlah
              anggota seluruh sekolah dalam satu file Excel (<code>.xlsx</code>).
            </p>
            <button
              type="button"
              onClick={() => {
                exportLibrarySchoolsSummaryXlsx(schools);
                notify('File Excel rekapitulasi perpustakaan diunduh.', 'success');
              }}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh Rekap Perpustakaan ({schools.length} Sekolah).xlsx</span>
            </button>
          </div>
        )}

        {/* TAB 4: MASTER & KEAMANAN */}
        {activeTab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveConfig}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-base font-bold text-slate-900">
                Koneksi Portal Bosmart ({config.portalSheetTab}) &amp; Master Script
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Link Google Sheets Portal Bosmart
                </label>
                <input
                  type="url"
                  value={config.portalSpreadsheetUrl}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      portalSpreadsheetUrl: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Daftar sekolah ditarik dari tab <code>{config.portalSheetTab}</code>{' '}
                  (kolom <code>ID Sekolah</code>, <code>Wilayah</code>,{' '}
                  <code>Tipe</code>, <code>URL</code>, <code>URL GAS</code>,{' '}
                  <code>Status</code>), dan akun Superuser tersinkron dengan tab{' '}
                  <code>Super Admin</code> di <strong>Portal Bosmart</strong>.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Tab Cendekia di Portal
                  </label>
                  <input
                    type="text"
                    value={config.portalSheetTab}
                    onChange={(e) =>
                      setConfig({ ...config, portalSheetTab: e.target.value })
                    }
                    placeholder="LINK CENDEKIA"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Username Superuser
                  </label>
                  <input
                    type="text"
                    value={config.adminUsername}
                    onChange={(e) =>
                      setConfig({ ...config, adminUsername: e.target.value })
                    }
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  URL Master Apps Script (/exec) — Sinkronisasi 2-Arah Portal Bosmart
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={config.masterGasUrl}
                    onChange={(e) =>
                      setConfig({ ...config, masterGasUrl: e.target.value })
                    }
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={testingMasterGas}
                    onClick={handleTestMasterGas}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    {testingMasterGas ? 'Menguji...' : 'Tes Koneksi'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Simpan Konfigurasi
                </button>
                <button
                  type="button"
                  onClick={() => setShowMasterTemplate((v) => !v)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  {showMasterTemplate
                    ? 'Tutup Kode Master GAS'
                    : 'Lihat Kode Master GAS'}
                </button>
              </div>

              {showMasterTemplate && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Kode Master Apps Script Portal Bosmart (Schools + LINK ARB + LINK CENDEKIA)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyMasterTemplate}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      {copiedTemplate ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedTemplate ? 'Tersalin' : 'Salin Kode'}</span>
                    </button>
                  </div>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-60">
                    {MASTER_GAS_CODE_TEMPLATE}
                  </pre>
                </div>
              )}
            </form>

            {/* Ganti Password Superuser */}
            <form
              onSubmit={handleChangePassword}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Ganti Password Superuser
                </h2>
              </div>

              {config.masterGasUrl ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  <span>
                    Kontrol 2-arah aktif. Perubahan password akan langsung
                    memperbarui Database <strong>Portal Bosmart</strong>.
                  </span>
                </div>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                  Mode baca Database Portal Bosmart aktif. Anda dapat langsung
                  mengubah password di Database <strong>Portal Bosmart</strong>,
                  atau memasang URL Master Apps Script (/exec) untuk ubah
                  langsung dari aplikasi.
                  {isLibraryUsingDefaultSuperuserPassword() && (
                    <span className="block mt-1 font-medium">
                      Password fallback lokal saat ini: bosmart2026
                    </span>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Lama
                </label>
                <input
                  type="password"
                  required
                  value={passLama}
                  onChange={(e) => setPassLama(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Baru
                </label>
                <input
                  type="password"
                  required
                  value={passBaru}
                  onChange={(e) => setPassBaru(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  required
                  value={passKonfirmasi}
                  onChange={(e) => setPassKonfirmasi(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={changingPass}
                className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {changingPass ? 'Menyimpan...' : 'Perbarui Password Superuser'}
              </button>
            </form>
          </div>
        )}
      </main>

      {/* Modal Tambah / Edit Sekolah */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-xl overflow-hidden">
            <div className="bg-emerald-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <h3 className="text-sm font-bold">
                  {editingSchool
                    ? `Edit Sekolah: ${editingSchool.id}`
                    : 'Tambah Sekolah Perpustakaan'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-emerald-200 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSchool} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID Sekolah
                  </label>
                  <input
                    type="text"
                    required
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    placeholder="Contoh: SDN 2 Cisomang"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Sekolah
                  </label>
                  <input
                    type="text"
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    placeholder="Contoh: SD Negeri 2 Cisomang"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NPSN (Opsional)
                  </label>
                  <input
                    type="text"
                    value={formNpsn}
                    onChange={(e) => setFormNpsn(e.target.value)}
                    placeholder="20206201"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Wilayah
                  </label>
                  <input
                    type="text"
                    value={formWilayah}
                    onChange={(e) => setFormWilayah(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipe
                  </label>
                  <input
                    type="text"
                    value={formTipe}
                    onChange={(e) => setFormTipe(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Web App Apps Script Perpustakaan (/exec)
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formGasUrl}
                    onChange={(e) => setFormGasUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={testingUrl}
                    onClick={handleTestFormUrl}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    {testingUrl ? 'Menguji...' : 'Tes API'}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Web Perpustakaan / Sekolah (Opsional)
                </label>
                <input
                  type="url"
                  value={formWebUrl}
                  onChange={(e) => setFormWebUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Simpan Sekolah
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <LibraryConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Hapus Sekolah dari Daftar?"
        message={`Sekolah "${
          deleteTarget?.namaSekolah || ''
        }" akan dihapus dari daftar lokal (tidak menghapus database perpustakaan sekolah).`}
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <LibraryToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
};
