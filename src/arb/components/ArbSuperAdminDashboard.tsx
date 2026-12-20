import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CloudDownload,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  Unlock,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnalisisLockKey, AnalisisLocks, ArbSchool, ArbSuperAdminConfig } from '../types';
import { MASTER_GAS_CODE_TEMPLATE } from '../../services/superAdminApi';
import { pingArbEndpoint } from '../services/arbGasApi';
import {
  ANALISIS_LOCK_MODULES,
  countLockedAnalisis,
  deleteRemoteArbSchoolRow,
  exportArbSchoolsSummaryXlsx,
  gantiArbSuperAdminPassword,
  getArbSuperAdminConfig,
  getManagedArbSchools,
  isArbUsingDefaultSuperAdminPassword,
  normalizeAnalisisLocks,
  pushArbPortalConfigToMaster,
  resetArbBrowserStorage,
  saveArbSuperAdminConfig,
  saveManagedArbSchools,
  saveRemoteArbSchoolRow,
  SCHOOL_GAS_FULL_CODE,
  SCHOOL_GAS_PRIVATE_DOWNLOAD_PATCH,
  SCHOOL_GAS_UNLOCK_PATCH,
  setRemoteArbAnalisisLock,
  setRemoteArbIdentityLockStatus,
  setRemoteArbRaporLockStatus,
  setRemoteArbSchoolStatus,
  setSchoolGasAnalisisLock,
  setSchoolGasIdentityLock,
  setSchoolGasRaporLock,
  syncAllArbSchools,
  syncArbFromPortalSpreadsheet,
  syncSingleArbSchool,
  testArbMasterGas,
} from '../services/arbPortalApi';
import { ArbLogo } from './ArbLogo';
import { ArbConfirmDialog, ArbToast } from './ArbDialogs';

type AdminTab = 'schools' | 'connections' | 'export' | 'settings';
type FilterMode = 'all' | 'connected' | 'attention' | 'locked';

const formatRupiah = (n: number | undefined): string =>
  typeof n === 'number' && !Number.isNaN(n)
    ? `Rp ${Math.round(n).toLocaleString('id-ID')}`
    : '-';

interface ArbSuperAdminDashboardProps {
  adminName: string;
  onEnterSchool: (school: ArbSchool) => void;
  onLogout: () => void;
}

export const ArbSuperAdminDashboard: React.FC<ArbSuperAdminDashboardProps> = ({
  adminName,
  onEnterSchool,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('schools');
  const [schools, setSchools] = useState<ArbSchool[]>(() => getManagedArbSchools());
  const [config, setConfig] = useState<ArbSuperAdminConfig>(() => getArbSuperAdminConfig());

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncProgress, setSyncProgress] = useState({ completed: 0, total: 0 });
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [syncingIds, setSyncingIds] = useState<Record<string, boolean>>({});
  const [togglingIdentityIds, setTogglingIdentityIds] = useState<Record<string, boolean>>({});
  const [bulkIdentityBusy, setBulkIdentityBusy] = useState(false);
  const [togglingRaporIds, setTogglingRaporIds] = useState<Record<string, boolean>>({});
  const [bulkRaporBusy, setBulkRaporBusy] = useState(false);
  const syncAbortRef = useRef<AbortController | null>(null);

  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);
  const notify = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.type === 'error' ? 6000 : 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Modal Tambah/Edit Sekolah
  const [editingSchool, setEditingSchool] = useState<ArbSchool | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formId, setFormId] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formWilayah, setFormWilayah] = useState('Jawa barat');
  const [formTipe, setFormTipe] = useState('SD');
  const [formGasUrl, setFormGasUrl] = useState('');
  const [formWebUrl, setFormWebUrl] = useState('');
  const [testingUrl, setTestingUrl] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ArbSchool | null>(null);
  const [confirmBrowserResetStep, setConfirmBrowserResetStep] = useState<0 | 1 | 2>(0);

  // Settings / Password state
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [passKonfirmasi, setPassKonfirmasi] = useState('');
  const [changingPass, setChangingPass] = useState(false);
  const [testingMasterGas, setTestingMasterGas] = useState(false);
  const [showMasterTemplate, setShowMasterTemplate] = useState(false);
  const [showSchoolUnlockPatch, setShowSchoolUnlockPatch] = useState(false);
  const [showPrivateDownloadPatch, setShowPrivateDownloadPatch] = useState(false);
  const [showFullSchoolCode, setShowFullSchoolCode] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  // Modal Kunci & Keterangan 5 Form Analisis
  const [analisisModalTarget, setAnalisisModalTarget] = useState<ArbSchool | 'ALL' | null>(null);
  const [draftAnalisisLocks, setDraftAnalisisLocks] = useState<AnalisisLocks>(() =>
    normalizeAnalisisLocks()
  );
  const [draftAnalisisNote, setDraftAnalisisNote] = useState('');
  const [savingAnalisisLock, setSavingAnalisisLock] = useState(false);

  const hydrateUnsyncedSchools = async (
    targetList: ArbSchool[],
    controller: AbortController
  ) => {
    const needsSync = targetList.some(
      (s) =>
        Boolean(s.gasApiUrl?.trim().startsWith('http')) &&
        !s.gasApiUrl.trim().endsWith('/dev') &&
        (!s.lastSyncedAt ||
          !s.grafik ||
          s.connectionState === 'untested' ||
          s.gasSupportsLocks === undefined)
    );
    if (!needsSync || controller.signal.aborted) return;

    setSyncingAll(true);
    setSyncProgress({ completed: 0, total: targetList.length });
    try {
      const updated = await syncAllArbSchools(
        targetList,
        (completed, total, partial) => {
          if (!controller.signal.aborted) {
            setSyncProgress({ completed, total });
            setSchools(partial);
          }
        },
        { concurrency: 5, signal: controller.signal, onlyUnsynced: true }
      );
      if (!controller.signal.aborted) {
        setSchools(updated);
      }
    } finally {
      if (syncAbortRef.current === controller) {
        syncAbortRef.current = null;
      }
      setSyncingAll(false);
    }
  };

  useEffect(() => {
    const syncConfig = () => setConfig(getArbSuperAdminConfig());
    window.addEventListener('arb-config-updated', syncConfig);

    let cancelled = false;
    const controller = new AbortController();
    syncAbortRef.current = controller;
    setSyncingPortal(true);
    syncArbFromPortalSpreadsheet(undefined, config.maxSchools)
      .then(async (res) => {
        if (cancelled) return;
        if (res.success && res.schools) {
          setSchools(res.schools);
          setSyncingPortal(false);
          await hydrateUnsyncedSchools(res.schools, controller);
        } else {
          notify(res.message, 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setSyncingPortal(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('arb-config-updated', syncConfig);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const connected = schools.filter((s) => s.connectionState === 'connected').length;
    const locked = schools.filter((s) => s.status === 'locked').length;
    const identityUnlocked = schools.filter((s) => s.identityLocked === false).length;
    const raporUnlocked = schools.filter((s) => s.raporUploadLocked !== true).length;
    const attention = schools.filter(
      (s) => s.connectionState === 'error' || !s.gasApiUrl?.startsWith('http')
    ).length;
    const totalPagu = schools.reduce((acc, s) => acc + (s.grafik?.total || 0), 0);
    return {
      total: schools.length,
      connected,
      locked,
      identityUnlocked,
      raporUnlocked,
      attention,
      totalPagu,
    };
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schools.filter((s) => {
      if (filterMode === 'connected' && s.connectionState !== 'connected') return false;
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
      const res = await syncArbFromPortalSpreadsheet(config.portalSpreadsheetUrl, config.maxSchools);
      if (res.success && res.schools) {
        setSchools(res.schools);
        notify(res.message, 'success');
        setSyncingPortal(false);
        syncAbortRef.current?.abort();
        const controller = new AbortController();
        syncAbortRef.current = controller;
        await hydrateUnsyncedSchools(res.schools, controller);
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
      const updated = await syncAllArbSchools(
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

  const handleSyncOne = async (school: ArbSchool) => {
    setSyncingIds((prev) => ({ ...prev, [school.id]: true }));
    try {
      const updated = await syncSingleArbSchool(school);
      const next = schools.map((s) => (s.id === school.id ? updated : s));
      setSchools(next);
      saveManagedArbSchools(next);
      if (updated.connectionState === 'connected') {
        notify(`${school.namaSekolah} berhasil disinkronkan.`, 'success');
      } else if (updated.connectionState === 'local') {
        notify(`${school.namaSekolah} belum memiliki URL GAS (/exec).`, 'info');
      } else {
        notify(updated.lastError || `Gagal sinkronisasi ${school.namaSekolah}.`, 'error');
      }
    } finally {
      setSyncingIds((prev) => ({ ...prev, [school.id]: false }));
    }
  };

  const handleToggleLock = async (school: ArbSchool) => {
    const nextStatus: ArbSchool['status'] = school.status === 'locked' ? 'active' : 'locked';
    const next: ArbSchool[] = schools.map((s) =>
      s.id === school.id ? { ...s, status: nextStatus } : s
    );
    setSchools(next);
    saveManagedArbSchools(next);

    if (!config.masterGasUrl || !config.masterGasUrl.trim().startsWith('http')) {
      notify(
        nextStatus === 'locked'
          ? `Akses ${school.id} dikunci Superuser (lokal). Pasang URL Master GAS (/exec) agar tulisan "locked" otomatis ditulis ke Google Sheets.`
          : `Kunci ${school.id} dibuka Superuser (lokal). Pasang URL Master GAS (/exec) agar otomatis terhapus dari Google Sheets.`,
        'info'
      );
      return;
    }

    const remote = await setRemoteArbSchoolStatus(school.id, nextStatus);
    if (remote.syncedRemote) {
      notify(
        nextStatus === 'locked'
          ? `Akses ${school.id} dikunci — tulisan "locked" otomatis masuk ke Google Sheets (LINK ARB).`
          : `Kunci ${school.id} dibuka — tulisan "locked" otomatis dihapus dari Google Sheets (LINK ARB).`,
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

  const handleBulkLockStatus = async (nextStatus: ArbSchool['status']) => {
    const next: ArbSchool[] = schools.map((s) => ({ ...s, status: nextStatus }));
    setSchools(next);
    saveManagedArbSchools(next);

    if (!config.masterGasUrl || !config.masterGasUrl.trim().startsWith('http')) {
      notify(
        nextStatus === 'locked'
          ? 'Seluruh sekolah dikunci Superuser (lokal). Pasang URL Master GAS (/exec) untuk sinkron otomatis ke Google Sheets.'
          : 'Kunci seluruh sekolah dibuka Superuser (lokal). Pasang URL Master GAS (/exec) untuk hapus "locked" di Google Sheets.',
        'info'
      );
      return;
    }

    const remote = await setRemoteArbSchoolStatus('*', nextStatus);
    if (remote.syncedRemote) {
      notify(
        nextStatus === 'locked'
          ? 'Seluruh sekolah dikunci & tulisan "locked" masuk ke Google Sheets.'
          : 'Seluruh kunci sekolah dibuka & tulisan "locked" dihapus dari Google Sheets.',
        'success'
      );
    } else {
      notify(
        `Gagal menyinkronkan ke Google Sheets: ${remote.message || 'Periksa Master GAS.'}`,
        'error'
      );
    }
  };

  const handleToggleIdentityLock = async (school: ArbSchool) => {
    if (togglingIdentityIds[school.id]) return;
    const prevIdentityLocked = school.identityLocked;
    const nextIdentityLocked = school.identityLocked === false;
    const hasMaster = Boolean(config.masterGasUrl && config.masterGasUrl.trim().startsWith('http'));
    const hasSchoolGas = Boolean(
      school.gasApiUrl &&
        school.gasApiUrl.trim().startsWith('http') &&
        !school.gasApiUrl.trim().endsWith('/dev')
    );

    setTogglingIdentityIds((prev) => ({ ...prev, [school.id]: true }));
    const optimisticNext: ArbSchool[] = schools.map((s) =>
      s.id === school.id ? { ...s, identityLocked: nextIdentityLocked } : s
    );
    setSchools(optimisticNext);

    try {
      const [remote, directSchool] = await Promise.all([
        hasMaster
          ? setRemoteArbIdentityLockStatus(school.id, nextIdentityLocked)
          : Promise.resolve<{ syncedRemote: boolean; message?: string }>({ syncedRemote: false }),
        hasSchoolGas
          ? setSchoolGasIdentityLock(school.gasApiUrl, nextIdentityLocked)
          : Promise.resolve<{ syncedSchoolGas: boolean; message?: string }>({
              syncedSchoolGas: false,
            }),
      ]);

      const remoteSucceeded = remote.syncedRemote || directSchool.syncedSchoolGas;
      if (!remoteSucceeded && (hasMaster || hasSchoolGas)) {
        const reverted: ArbSchool[] = schools.map((s) =>
          s.id === school.id
            ? {
                ...s,
                identityLocked: prevIdentityLocked,
                gasSupportsLocks:
                  directSchool.message?.toLowerCase().includes('action tidak dikenali')
                    ? false
                    : s.gasSupportsLocks,
              }
            : s
        );
        setSchools(reverted);
        saveManagedArbSchools(reverted);
        const errDetail = directSchool.message || remote.message || 'Gagal menghubungi server.';
        const legacyHint = errDetail.toLowerCase().includes('action tidak dikenali')
          ? ' Code.gs sekolah masih versi lama — perbarui Code.gs sekolah ke v26.11.2026 atau pasang Master GAS (/exec).'
          : !hasMaster
          ? ' Pasang Master GAS (/exec) atau perbarui Code.gs sekolah ke v26.11.2026.'
          : '';
        notify(
          `Gagal ${nextIdentityLocked ? 'mengunci' : 'membuka'} identitas ${school.namaSekolah}: ${errDetail}.${legacyHint}`,
          'error'
        );
        return;
      }

      const committed: ArbSchool[] = schools.map((s) =>
        s.id === school.id
          ? {
              ...s,
              identityLocked: nextIdentityLocked,
              gasSupportsLocks: directSchool.syncedSchoolGas ? true : s.gasSupportsLocks,
            }
          : s
      );
      setSchools(committed);
      saveManagedArbSchools(committed);

      if (remote.syncedRemote && directSchool.syncedSchoolGas) {
        notify(
          nextIdentityLocked
            ? `Identitas ${school.id} dikunci kembali (tersinkron ke LINK ARB & Google Sheets sekolah).`
            : `Kunci identitas ${school.id} dibuka — operator sekolah kini bisa mengubah data identitas & pagu BOSP.`,
          'success'
        );
      } else if (remote.syncedRemote) {
        notify(
          nextIdentityLocked
            ? `Identitas ${school.id} dikunci kembali di Portal Bosmart (LINK ARB).`
            : `Kunci identitas ${school.id} dibuka di Portal Bosmart (LINK ARB) — operator bisa edit identitas & pagu BOSP.`,
          'success'
        );
      } else if (directSchool.syncedSchoolGas) {
        notify(
          nextIdentityLocked
            ? `Identitas ${school.id} dikunci kembali langsung di Google Sheets sekolah.`
            : `Kunci identitas ${school.id} dibuka langsung di Google Sheets sekolah — operator di laptop lain kini bisa edit identitas.`,
          'success'
        );
      } else {
        notify(
          nextIdentityLocked
            ? `Kunci identitas ${school.id} ditutup lokal (sekolah ini belum memiliki URL GAS /exec).`
            : `Kunci identitas ${school.id} dibuka lokal (sekolah ini belum memiliki URL GAS /exec).`,
          'info'
        );
      }
    } finally {
      setTogglingIdentityIds((prev) => ({ ...prev, [school.id]: false }));
    }
  };

  const handleBulkIdentityLock = async (identityLocked: boolean) => {
    if (bulkIdentityBusy) return;
    setBulkIdentityBusy(true);
    try {
      const hasMaster = Boolean(config.masterGasUrl && config.masterGasUrl.trim().startsWith('http'));
      const targets = schools.filter(
        (s) => s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
      );
      const masterPromise = hasMaster
        ? setRemoteArbIdentityLockStatus('*', identityLocked)
        : Promise.resolve<{ syncedRemote: boolean; message?: string }>({ syncedRemote: false });

      const directSyncedIds = new Set<string>();
      const directFailedIds = new Set<string>();
      let firstErrorMsg = '';

      const [remote] = await Promise.all([
        masterPromise,
        (async () => {
          const pool = Math.min(5, targets.length);
          let idx = 0;
          const worker = async () => {
            while (idx < targets.length) {
              const item = targets[idx++];
              const res = await setSchoolGasIdentityLock(item.gasApiUrl, identityLocked);
              if (res.syncedSchoolGas) {
                directSyncedIds.add(item.id);
              } else {
                directFailedIds.add(item.id);
                if (!firstErrorMsg && res.message) firstErrorMsg = res.message;
              }
            }
          };
          await Promise.all(Array.from({ length: Math.max(1, pool) }, () => worker()));
        })(),
      ]);

      let updatedCount = 0;
      let failedCount = 0;
      const next: ArbSchool[] = schools.map((s) => {
        const hasGas = Boolean(
          s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
        );
        const canApply =
          remote.syncedRemote || directSyncedIds.has(s.id) || (!hasMaster && !hasGas);
        if (canApply) {
          updatedCount += 1;
          return {
            ...s,
            identityLocked,
            gasSupportsLocks: directSyncedIds.has(s.id) ? true : s.gasSupportsLocks,
          };
        }
        failedCount += 1;
        return s;
      });
      setSchools(next);
      saveManagedArbSchools(next);

      if (remote.syncedRemote || directSyncedIds.size > 0) {
        const via = [
          remote.syncedRemote ? 'LINK ARB' : '',
          directSyncedIds.size > 0 ? `${directSyncedIds.size} GAS sekolah` : '',
        ]
          .filter(Boolean)
          .join(' & ');
        if (failedCount > 0 && !remote.syncedRemote) {
          notify(
            `${updatedCount} sekolah ${identityLocked ? 'dikunci' : 'dibuka'} (${via}). ${failedCount} sekolah gagal (Code.gs perlu v26.11.2026 atau pasang Master GAS).`,
            'info'
          );
        } else {
          notify(
            identityLocked
              ? `Seluruh identitas sekolah dikunci kembali (${via}).`
              : `Seluruh kunci identitas sekolah dibuka (${via}).`,
            'success'
          );
        }
      } else if (hasMaster || targets.length > 0) {
        notify(
          `Gagal ${identityLocked ? 'mengunci' : 'membuka'} identitas massal (${
            firstErrorMsg || remote.message || 'Code.gs sekolah masih versi lama'
          }). Pasang Master GAS (/exec) atau perbarui Code.gs sekolah ke v26.11.2026.`,
          'error'
        );
      } else {
        notify(
          identityLocked
            ? 'Seluruh kunci identitas ditutup lokal (belum ada URL GAS sekolah).'
            : 'Seluruh kunci identitas dibuka lokal (belum ada URL GAS sekolah).',
          'info'
        );
      }
    } finally {
      setBulkIdentityBusy(false);
    }
  };

  const handleToggleRaporLock = async (school: ArbSchool) => {
    if (togglingRaporIds[school.id]) return;
    const prevRaporLocked = school.raporUploadLocked;
    const nextRaporLocked = school.raporUploadLocked !== true;
    const hasMaster = Boolean(config.masterGasUrl && config.masterGasUrl.trim().startsWith('http'));
    const hasSchoolGas = Boolean(
      school.gasApiUrl &&
        school.gasApiUrl.trim().startsWith('http') &&
        !school.gasApiUrl.trim().endsWith('/dev')
    );

    setTogglingRaporIds((prev) => ({ ...prev, [school.id]: true }));
    const optimisticNext: ArbSchool[] = schools.map((s) =>
      s.id === school.id ? { ...s, raporUploadLocked: nextRaporLocked } : s
    );
    setSchools(optimisticNext);

    try {
      const [remote, directSchool] = await Promise.all([
        hasMaster
          ? setRemoteArbRaporLockStatus(school.id, nextRaporLocked)
          : Promise.resolve<{ syncedRemote: boolean; message?: string }>({ syncedRemote: false }),
        hasSchoolGas
          ? setSchoolGasRaporLock(school.gasApiUrl, nextRaporLocked)
          : Promise.resolve<{ syncedSchoolGas: boolean; message?: string }>({
              syncedSchoolGas: false,
            }),
      ]);

      const remoteSucceeded = remote.syncedRemote || directSchool.syncedSchoolGas;
      if (!remoteSucceeded && (hasMaster || hasSchoolGas)) {
        const reverted: ArbSchool[] = schools.map((s) =>
          s.id === school.id
            ? {
                ...s,
                raporUploadLocked: prevRaporLocked,
                gasSupportsLocks:
                  directSchool.message?.toLowerCase().includes('action tidak dikenali')
                    ? false
                    : s.gasSupportsLocks,
              }
            : s
        );
        setSchools(reverted);
        saveManagedArbSchools(reverted);
        const errDetail = directSchool.message || remote.message || 'Gagal menghubungi server.';
        const legacyHint = errDetail.toLowerCase().includes('action tidak dikenali')
          ? ' Code.gs sekolah perlu diperbarui ke versi terbaru atau pasang Master GAS (/exec).'
          : !hasMaster
          ? ' Pasang Master GAS (/exec) atau perbarui Code.gs sekolah ke versi terbaru.'
          : '';
        notify(
          `Gagal ${nextRaporLocked ? 'mengunci' : 'membuka'} upload Rapor ${school.namaSekolah}: ${errDetail}.${legacyHint}`,
          'error'
        );
        return;
      }

      const committed: ArbSchool[] = schools.map((s) =>
        s.id === school.id
          ? {
              ...s,
              raporUploadLocked: nextRaporLocked,
              gasSupportsLocks: directSchool.syncedSchoolGas ? true : s.gasSupportsLocks,
            }
          : s
      );
      setSchools(committed);
      saveManagedArbSchools(committed);

      if (remote.syncedRemote && directSchool.syncedSchoolGas) {
        notify(
          nextRaporLocked
            ? `Upload Rapor ${school.id} dikunci (tersinkron ke LINK ARB & Google Sheets sekolah).`
            : `Upload Rapor ${school.id} dibuka — operator sekolah kini bisa mengunggah Rapor Pendidikan.`,
          'success'
        );
      } else if (remote.syncedRemote) {
        notify(
          nextRaporLocked
            ? `Upload Rapor ${school.id} dikunci di Portal Bosmart (LINK ARB).`
            : `Upload Rapor ${school.id} dibuka di Portal Bosmart (LINK ARB).`,
          'success'
        );
      } else if (directSchool.syncedSchoolGas) {
        notify(
          nextRaporLocked
            ? `Upload Rapor ${school.id} dikunci langsung di Google Sheets sekolah.`
            : `Upload Rapor ${school.id} dibuka langsung di Google Sheets sekolah.`,
          'success'
        );
      } else {
        notify(
          nextRaporLocked
            ? `Upload Rapor ${school.id} dikunci lokal (sekolah belum memiliki URL GAS /exec).`
            : `Upload Rapor ${school.id} dibuka lokal (sekolah belum memiliki URL GAS /exec).`,
          'info'
        );
      }
    } finally {
      setTogglingRaporIds((prev) => ({ ...prev, [school.id]: false }));
    }
  };

  const handleBulkRaporLock = async (raporUploadLocked: boolean) => {
    if (bulkRaporBusy) return;
    setBulkRaporBusy(true);
    try {
      const hasMaster = Boolean(config.masterGasUrl && config.masterGasUrl.trim().startsWith('http'));
      const targets = schools.filter(
        (s) => s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
      );
      const masterPromise = hasMaster
        ? setRemoteArbRaporLockStatus('*', raporUploadLocked)
        : Promise.resolve<{ syncedRemote: boolean; message?: string }>({ syncedRemote: false });

      const directSyncedIds = new Set<string>();
      let firstErrorMsg = '';

      const [remote] = await Promise.all([
        masterPromise,
        (async () => {
          const pool = Math.min(5, targets.length);
          let idx = 0;
          const worker = async () => {
            while (idx < targets.length) {
              const item = targets[idx++];
              const res = await setSchoolGasRaporLock(item.gasApiUrl, raporUploadLocked);
              if (res.syncedSchoolGas) {
                directSyncedIds.add(item.id);
              } else if (!firstErrorMsg && res.message) {
                firstErrorMsg = res.message;
              }
            }
          };
          await Promise.all(Array.from({ length: Math.max(1, pool) }, () => worker()));
        })(),
      ]);

      let updatedCount = 0;
      let failedCount = 0;
      const next: ArbSchool[] = schools.map((s) => {
        const hasGas = Boolean(
          s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
        );
        const canApply =
          remote.syncedRemote || directSyncedIds.has(s.id) || (!hasMaster && !hasGas);
        if (canApply) {
          updatedCount += 1;
          return {
            ...s,
            raporUploadLocked,
            gasSupportsLocks: directSyncedIds.has(s.id) ? true : s.gasSupportsLocks,
          };
        }
        failedCount += 1;
        return s;
      });
      setSchools(next);
      saveManagedArbSchools(next);

      if (remote.syncedRemote || directSyncedIds.size > 0) {
        const via = [
          remote.syncedRemote ? 'LINK ARB' : '',
          directSyncedIds.size > 0 ? `${directSyncedIds.size} GAS sekolah` : '',
        ]
          .filter(Boolean)
          .join(' & ');
        if (failedCount > 0 && !remote.syncedRemote) {
          notify(
            `Upload Rapor ${updatedCount} sekolah ${raporUploadLocked ? 'dikunci' : 'dibuka'} (${via}). ${failedCount} sekolah perlu update Code.gs atau Master GAS.`,
            'info'
          );
        } else {
          notify(
            raporUploadLocked
              ? `Seluruh upload Rapor sekolah dikunci (${via}).`
              : `Seluruh upload Rapor sekolah dibuka (${via}).`,
            'success'
          );
        }
      } else if (hasMaster || targets.length > 0) {
        notify(
          `Gagal ${raporUploadLocked ? 'mengunci' : 'membuka'} upload Rapor massal (${
            firstErrorMsg || remote.message || 'Code.gs sekolah belum mendukung'
          }).`,
          'error'
        );
      } else {
        notify(
          raporUploadLocked
            ? 'Seluruh upload Rapor dikunci lokal.'
            : 'Seluruh upload Rapor dibuka lokal.',
          'info'
        );
      }
    } finally {
      setBulkRaporBusy(false);
    }
  };

  const openAnalisisLockModal = (target: ArbSchool | 'ALL') => {
    setAnalisisModalTarget(target);
    if (target === 'ALL') {
      const sample = schools.find((s) => countLockedAnalisis(s.analisisLocks) > 0);
      setDraftAnalisisLocks(normalizeAnalisisLocks(sample?.analisisLocks));
      setDraftAnalisisNote(sample?.analisisLockNote || '');
    } else {
      setDraftAnalisisLocks(normalizeAnalisisLocks(target.analisisLocks));
      setDraftAnalisisNote(target.analisisLockNote || '');
    }
  };

  const toggleDraftAnalisisLock = (key: AnalisisLockKey) => {
    setDraftAnalisisLocks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setAllDraftAnalisisLocks = (locked: boolean) => {
    setDraftAnalisisLocks({
      honor: locked,
      gugus: locked,
      workshop: locked,
      buku: locked,
      sarpras: locked,
    });
  };

  const handleSaveAnalisisLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!analisisModalTarget) return;
    const normalized = normalizeAnalisisLocks(draftAnalisisLocks);
    const cleanNote = draftAnalisisNote.trim();
    setSavingAnalisisLock(true);
    try {
      const isAll = analisisModalTarget === 'ALL';
      const hasMaster = Boolean(config.masterGasUrl && config.masterGasUrl.trim().startsWith('http'));
      const targetId = isAll ? '*' : analisisModalTarget.id;
      const masterPromise = hasMaster
        ? setRemoteArbAnalisisLock(targetId, normalized, cleanNote)
        : Promise.resolve<{ syncedRemote: boolean; message?: string }>({ syncedRemote: false });

      const directSyncedIds = new Set<string>();
      const directLegacyIds = new Set<string>();
      let firstDirectErr = '';

      if (isAll) {
        const targets = schools.filter(
          (s) => s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
        );
        const pool = Math.min(5, targets.length);
        let idx = 0;
        const worker = async () => {
          while (idx < targets.length) {
            const item = targets[idx++];
            const res = await setSchoolGasAnalisisLock(item.gasApiUrl, normalized, cleanNote);
            if (res.syncedSchoolGas) {
              directSyncedIds.add(item.id);
            } else {
              if (!firstDirectErr && res.message) firstDirectErr = res.message;
              if (res.message?.toLowerCase().includes('action tidak dikenali')) {
                directLegacyIds.add(item.id);
              }
            }
          }
        };
        await Promise.all([
          masterPromise,
          ...Array.from({ length: Math.max(1, pool) }, () => worker()),
        ]);
      } else if (
        analisisModalTarget.gasApiUrl?.trim().startsWith('http') &&
        !analisisModalTarget.gasApiUrl?.trim().endsWith('/dev')
      ) {
        const [, schoolRes] = await Promise.all([
          masterPromise,
          setSchoolGasAnalisisLock(analisisModalTarget.gasApiUrl, normalized, cleanNote),
        ]);
        if (schoolRes.syncedSchoolGas) {
          directSyncedIds.add(analisisModalTarget.id);
        } else if (schoolRes.message) {
          firstDirectErr = schoolRes.message;
          if (schoolRes.message.toLowerCase().includes('action tidak dikenali')) {
            directLegacyIds.add(analisisModalTarget.id);
          }
        }
      } else {
        await masterPromise;
      }

      const remote = await masterPromise;
      const lockedTotal = countLockedAnalisis(normalized);

      let appliedCount = 0;
      let failedCount = 0;
      const next: ArbSchool[] = schools.map((s) => {
        if (!isAll && s.id !== analisisModalTarget.id) return s;
        const hasGas = Boolean(
          s.gasApiUrl && s.gasApiUrl.trim().startsWith('http') && !s.gasApiUrl.trim().endsWith('/dev')
        );
        const canApply =
          remote.syncedRemote || directSyncedIds.has(s.id) || (!hasMaster && !hasGas);
        if (canApply) {
          appliedCount += 1;
          return {
            ...s,
            analisisLocks: normalized,
            analisisLockNote: cleanNote,
            gasSupportsLocks: directSyncedIds.has(s.id) ? true : s.gasSupportsLocks,
          };
        }
        failedCount += 1;
        return directLegacyIds.has(s.id) ? { ...s, gasSupportsLocks: false } : s;
      });
      setSchools(next);
      saveManagedArbSchools(next);

      if (!isAll && failedCount > 0 && !remote.syncedRemote) {
        const errDetail = firstDirectErr || remote.message || 'Gagal menyinkronkan ke GAS sekolah.';
        notify(
          `Kunci Analisis ${analisisModalTarget.namaSekolah} belum tersimpan: ${errDetail}. Perbarui Code.gs sekolah ke v26.11.2026 atau pasang Master GAS (/exec).`,
          'error'
        );
        return;
      }

      if (remote.syncedRemote || directSyncedIds.size > 0) {
        const via = [
          remote.syncedRemote ? 'LINK ARB' : '',
          directSyncedIds.size > 0
            ? isAll
              ? `${directSyncedIds.size} GAS sekolah`
              : 'Google Sheets sekolah'
            : '',
        ]
          .filter(Boolean)
          .join(' & ');
        if (failedCount > 0 && !remote.syncedRemote) {
          notify(
            `Tersimpan untuk ${appliedCount} sekolah (${via}). ${failedCount} sekolah masih memakai Code.gs lama & belum mendukung Kunci Analisis.`,
            'info'
          );
        } else {
          notify(
            lockedTotal > 0
              ? `Kunci Analisis (${lockedTotal}/5 form) + keterangan disimpan & tersinkron ke ${via}.`
              : `Seluruh 5 form Analisis dibuka kembali & tersinkron ke ${via}.`,
            'success'
          );
        }
        setAnalisisModalTarget(null);
      } else if (hasMaster || failedCount > 0) {
        notify(
          `Gagal menyimpan Kunci Analisis ke server (${
            firstDirectErr || remote.message || 'Code.gs sekolah masih versi lama'
          }). Pasang Master GAS atau perbarui Code.gs sekolah ke v26.11.2026.`,
          'error'
        );
      } else {
        notify(
          lockedTotal > 0
            ? `Kunci Analisis (${lockedTotal}/5 form) tersimpan lokal (belum ada URL GAS sekolah).`
            : 'Seluruh 5 form Analisis dibuka (lokal).',
          'info'
        );
        setAnalisisModalTarget(null);
      }
    } finally {
      setSavingAnalisisLock(false);
    }
  };

  const openAddModal = () => {
    setEditingSchool(null);
    setFormId('');
    setFormNama('');
    setFormWilayah('Jawa barat');
    setFormTipe('SD');
    setFormGasUrl('');
    setFormWebUrl('');
    setIsAddModalOpen(true);
  };

  const openEditModal = (school: ArbSchool) => {
    setEditingSchool(school);
    setFormId(school.id);
    setFormNama(school.namaSekolah);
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
      notify('URL GAS tidak boleh berakhiran /dev. Gunakan URL Web App berakhiran /exec.', 'error');
      return;
    }

    if (editingSchool) {
      const savedTarget: ArbSchool = {
        ...editingSchool,
        id,
        namaSekolah,
        wilayah: formWilayah.trim(),
        tipe: formTipe.trim(),
        gasApiUrl: cleanGas,
        webUrl: formWebUrl.trim(),
        connectionState: cleanGas.startsWith('http') ? 'untested' : 'local',
      };
      const next: ArbSchool[] = schools.map((s) =>
        s.id === editingSchool.id ? savedTarget : s
      );
      setSchools(next);
      saveManagedArbSchools(next);
      const remote = await saveRemoteArbSchoolRow(savedTarget, editingSchool.id);
      if (remote.syncedRemote) {
        notify(`Data ${id} diperbarui & tersinkron online ke semua perangkat.`, 'success');
      } else if (!config.masterGasUrl?.trim()) {
        notify(
          `Data ${id} tersimpan di browser ini. Hubungkan Master GAS (/exec) di Master & Keamanan agar sinkron ke semua laptop.`,
          'info'
        );
      } else {
        notify(
          `Data ${id} tersimpan lokal, gagal sinkron Portal: ${remote.message || 'Periksa Master GAS.'}`,
          'error'
        );
      }
    } else {
      if (schools.some((s) => s.id.toUpperCase() === id.toUpperCase())) {
        notify(`ID Sekolah "${id}" sudah ada.`, 'error');
        return;
      }
      const savedTarget: ArbSchool = {
        id,
        namaSekolah,
        wilayah: formWilayah.trim(),
        tipe: formTipe.trim(),
        gasApiUrl: cleanGas,
        webUrl: formWebUrl.trim(),
        status: 'active',
        connectionState: cleanGas.startsWith('http') ? 'untested' : 'local',
      };
      const next: ArbSchool[] = [...schools, savedTarget];
      setSchools(next);
      saveManagedArbSchools(next);
      const remote = await saveRemoteArbSchoolRow(savedTarget);
      if (remote.syncedRemote) {
        notify(`Sekolah ${id} ditambahkan & tersinkron online ke semua perangkat.`, 'success');
      } else if (!config.masterGasUrl?.trim()) {
        notify(
          `Sekolah ${id} ditambahkan di browser ini. Hubungkan Master GAS (/exec) di Master & Keamanan agar sinkron ke semua laptop.`,
          'info'
        );
      } else {
        notify(
          `Sekolah ${id} tersimpan lokal, gagal sinkron Portal: ${remote.message || 'Periksa Master GAS.'}`,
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
      const res = await pingArbEndpoint(formGasUrl.trim());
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
    saveManagedArbSchools(next);
    setDeleteTarget(null);
    const remote = await deleteRemoteArbSchoolRow(removedId);
    notify(
      remote.syncedRemote
        ? `Sekolah ${removedId} dihapus dari Superuser & Google Sheets Portal.`
        : `Sekolah ${removedId} dihapus dari daftar browser ini.`,
      'info'
    );
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    saveArbSuperAdminConfig(config);
    const synced = await pushArbPortalConfigToMaster(config);
    notify(
      synced
        ? 'Pengaturan Portal & Master Kontroler tersimpan dan tersinkron online.'
        : 'Pengaturan Portal & Master Kontroler disimpan di browser ini.',
      'success'
    );
  };

  const handleTestMasterGas = async () => {
    saveArbSuperAdminConfig(config);
    setTestingMasterGas(true);
    try {
      const res = await testArbMasterGas(config.masterGasUrl);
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
      const res = await gantiArbSuperAdminPassword(passLama, passBaru, config.adminUsername);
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
      {/* Sidebar Super Admin */}
      <aside className="w-full lg:w-[260px] bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <ArbLogo className="w-10 h-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 truncate">ARB Kontroler</h1>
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
            <span>Tambah Sekolah ({schools.length}/{config.maxSchools})</span>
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
            <CloudDownload className={`w-3.5 h-3.5 shrink-0 ${syncingPortal ? 'animate-bounce' : ''}`} />
            <span>{syncingPortal ? 'Menarik LINK ARB...' : 'Tarik LINK ARB'}</span>
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-3 flex-1 space-y-1">
          <p className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Menu Superuser
          </p>
          {[
            { id: 'schools' as const, label: 'Daftar Sekolah (LINK ARB)', icon: Building2 },
            { id: 'connections' as const, label: 'Koneksi GAS API', icon: Link2 },
            { id: 'export' as const, label: 'Ekspor & Rekap Excel', icon: FileSpreadsheet },
            { id: 'settings' as const, label: 'Master & Keamanan', icon: Settings },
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
          <p className="font-semibold text-slate-700 truncate">{config.namaPengelola}</p>
          <p className="truncate">{adminName}</p>
          <p className="mt-1.5 text-[10px] text-slate-400">
            &copy; 2026 ARB &amp; RKAS PBD &middot; by Give Me Five
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Progress bar when syncing all */}
        {syncingAll && (
          <div className="bg-white border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-900">
              <span>Menyinkronkan sekolah secara paralel (worker pool 5)...</span>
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
                      ? Math.round((syncProgress.completed / syncProgress.total) * 100)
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
            <p className="text-xs font-medium text-slate-500">Sekolah Terdaftar</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {stats.total}{' '}
              <span className="text-sm font-medium text-slate-400">/ {config.maxSchools}</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.locked} akun terkunci &middot; {stats.identityUnlocked} identitas &middot;{' '}
              {stats.raporUnlocked} rapor dibuka
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">Status GAS API</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
              {stats.connected}{' '}
              <span className="text-sm font-medium text-slate-500">Terhubung</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats.attention} belum isi URL / gangguan
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">Agregat Total Anggaran</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
              {formatRupiah(stats.totalPagu)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">Akumulasi sekolah tersinkron</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-4">
            <p className="text-xs font-medium text-slate-500">Sumber Daftar Sekolah</p>
            <p className="text-sm font-bold text-slate-900 mt-2">Portal Bosmart (LINK ARB)</p>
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
                  { id: 'connected' as const, label: `Terhubung (${stats.connected})` },
                  { id: 'attention' as const, label: `Perlu Cek (${stats.attention})` },
                  { id: 'locked' as const, label: `Terkunci (${stats.locked})` },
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
                {stats.identityUnlocked < schools.length && schools.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkIdentityBusy}
                    onClick={() => handleBulkIdentityLock(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {bulkIdentityBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                    <span>Buka Identitas Semua</span>
                  </button>
                )}
                {stats.identityUnlocked > 0 && (
                  <button
                    type="button"
                    disabled={bulkIdentityBusy}
                    onClick={() => handleBulkIdentityLock(true)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {bulkIdentityBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Lock className="w-3 h-3" />
                    )}
                    <span>Kunci Identitas Semua</span>
                  </button>
                )}
                {stats.raporUnlocked < schools.length && schools.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkRaporBusy}
                    onClick={() => handleBulkRaporLock(false)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {bulkRaporBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                    <span>Buka Rapor Semua</span>
                  </button>
                )}
                {stats.raporUnlocked > 0 && (
                  <button
                    type="button"
                    disabled={bulkRaporBusy}
                    onClick={() => handleBulkRaporLock(true)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {bulkRaporBusy ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Lock className="w-3 h-3" />
                    )}
                    <span>Kunci Rapor Semua</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openAnalisisLockModal('ALL')}
                  title="Atur 5 saklar kunci Form Analisis + pesan keterangan untuk seluruh sekolah"
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>Kunci Analisis Semua</span>
                </button>
                {config.portalSpreadsheetUrl && (
                  <a
                    href={config.portalSpreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 whitespace-nowrap"
                    title="Atur kolom Status (active / locked) dan Kunci Identitas (unlocked) langsung di Google Sheets Portal Bosmart"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Gembok di Google Sheets</span>
                  </a>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Sekolah</th>
                    <th className="py-3 px-4">Koneksi GAS</th>
                    <th className="py-3 px-4 text-right">Total RKAS / BOSP</th>
                    <th className="py-3 px-4 text-right">Rapor (%)</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredSchools.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        Tidak ada sekolah yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSchools.map((s) => {
                      const hasGas = Boolean(s.gasApiUrl && s.gasApiUrl.startsWith('http'));
                      const isRowSyncing = Boolean(syncingIds[s.id]);
                      const isTogglingId = Boolean(togglingIdentityIds[s.id]);
                      const isTogglingRapor = Boolean(togglingRaporIds[s.id]);
                      const isRaporLocked = s.raporUploadLocked === true;
                      const lockedAnalisisNames = ANALISIS_LOCK_MODULES.filter((m) =>
                        Boolean(s.analisisLocks?.[m.key])
                      ).map((m) => m.shortLabel);
                      const lockedAnalisisCount = lockedAnalisisNames.length;
                      const showLegacyGasBadge =
                        !config.masterGasUrl?.trim() &&
                        s.connectionState === 'connected' &&
                        s.gasSupportsLocks === false;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{s.namaSekolah}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span className="font-mono">{s.id}</span>
                              {s.tipe && <span>&middot; {s.tipe}</span>}
                              {s.wilayah && <span>&middot; {s.wilayah}</span>}
                              {s.npsn && <span>&middot; NPSN {s.npsn}</span>}
                              {s.status === 'locked' && (
                                <span className="text-amber-700 font-semibold">&middot; Akun Terkunci</span>
                              )}
                              {s.identityLocked === false && (
                                <span className="text-emerald-700 font-semibold">&middot; Identitas Dibuka</span>
                              )}
                              {isRaporLocked ? (
                                <span className="text-amber-700 font-semibold">&middot; Upload Rapor Dikunci</span>
                              ) : (
                                <span className="text-emerald-700 font-semibold">&middot; Upload Rapor Dibuka</span>
                              )}
                              {lockedAnalisisCount > 0 && (
                                <span
                                  className="text-amber-700 font-semibold"
                                  title={`Dikunci: ${lockedAnalisisNames.join(', ')}`}
                                >
                                  &middot; {lockedAnalisisCount}/5 Analisis Dikunci
                                </span>
                              )}
                              {showLegacyGasBadge && (
                                <span
                                  className="text-rose-600 font-semibold inline-flex items-center gap-0.5"
                                  title="Code.gs sekolah ini belum versi v26.11.2026 & Master GAS belum diisi. Update Code.gs sekolah agar kunci Identitas/Analisis tersinkron lintas laptop."
                                >
                                  &middot; Code.gs Lama
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {s.connectionState === 'connected' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                <Wifi className="w-3.5 h-3.5" />
                                Terhubung
                              </span>
                            ) : s.connectionState === 'error' ? (
                              <div className="space-y-0.5 max-w-[200px]">
                                <span
                                  className="inline-flex items-center gap-1 text-rose-600 font-semibold"
                                  title={s.lastError}
                                >
                                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                                  <span>Gangguan API</span>
                                </span>
                                {s.lastError && (
                                  <p
                                    className="text-[10px] text-rose-600/90 leading-snug line-clamp-2"
                                    title={s.lastError}
                                  >
                                    {s.lastError}
                                  </p>
                                )}
                              </div>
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
                                {new Date(s.lastSyncedAt).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-slate-900 tabular-nums">
                            {s.grafik ? formatRupiah(s.grafik.total) : '-'}
                          </td>
                          <td className="py-3.5 px-4 text-right text-slate-600 tabular-nums">
                            {s.grafik ? `${s.grafik.persenRapor}%` : '-'}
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
                              {s.webUrl && (
                                <a
                                  href={s.webUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Buka Web Netlify: ${s.webUrl}`}
                                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={isRowSyncing}
                                onClick={() => handleSyncOne(s)}
                                title="Sinkronkan Data"
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${isRowSyncing ? 'animate-spin' : ''}`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                title="Edit URL GAS / Data Sekolah"
                                className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleLock(s)}
                                title={
                                  s.status === 'locked'
                                    ? 'Buka Kunci Akun Login Sekolah'
                                    : 'Kunci Akun Login Sekolah'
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
                                disabled={isTogglingId}
                                onClick={() => handleToggleIdentityLock(s)}
                                title={
                                  s.identityLocked === false
                                    ? 'Identitas Sekolah & Pagu BOSP Terbuka — Klik untuk mengunci kembali'
                                    : 'Identitas Sekolah Terkunci — Klik untuk mengizinkan Operator edit identitas & pagu BOSP'
                                }
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                                  s.identityLocked === false
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {isTogglingId ? (
                                  <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                                ) : s.identityLocked === false ? (
                                  <Unlock className="w-3 h-3 shrink-0" />
                                ) : (
                                  <Lock className="w-3 h-3 shrink-0" />
                                )}
                                <span>{isTogglingId ? 'Proses...' : 'Identitas'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isTogglingRapor}
                                onClick={() => handleToggleRaporLock(s)}
                                title={
                                  isRaporLocked
                                    ? 'Upload Rapor Pendidikan Dikunci — Klik untuk membuka akses upload ulang'
                                    : 'Upload Rapor Pendidikan Terbuka — Klik untuk mengunci upload Rapor'
                                }
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                                  isRaporLocked
                                    ? 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                }`}
                              >
                                {isTogglingRapor ? (
                                  <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                                ) : isRaporLocked ? (
                                  <Lock className="w-3 h-3 shrink-0" />
                                ) : (
                                  <Unlock className="w-3 h-3 shrink-0" />
                                )}
                                <span>{isTogglingRapor ? 'Proses...' : 'Rapor'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openAnalisisLockModal(s)}
                                title={
                                  lockedAnalisisCount > 0
                                    ? `${lockedAnalisisCount} dari 5 Form Analisis dikunci — Klik untuk atur saklar & keterangan`
                                    : 'Semua Form Analisis Terbuka — Klik untuk kunci/atur keterangan'
                                }
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                  lockedAnalisisCount > 0
                                    ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {lockedAnalisisCount > 0 ? (
                                  <Lock className="w-3 h-3 shrink-0" />
                                ) : (
                                  <SlidersHorizontal className="w-3 h-3 shrink-0" />
                                )}
                                <span>
                                  Analisis{lockedAnalisisCount > 0 ? ` (${lockedAnalisisCount}/5)` : ''}
                                </span>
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
                Pemetaan Endpoint Google Apps Script (/exec)
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Setiap sekolah membutuhkan URL Web App Apps Script berakhiran <code>/exec</code>{' '}
                agar datanya bisa disinkronkan secara langsung. Anda juga dapat menambahkan kolom{' '}
                <strong>URL_GAS_EXEC</strong> di tab <code>LINK ARB</code> Portal Bosmart.
              </p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {schools.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">{s.namaSekolah}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {s.gasApiUrl || '(Belum ada URL /exec — klik Edit untuk mengisi)'}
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

        {/* TAB 3: EKSPOR & REKAP */}
        {activeTab === 'export' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Ekspor Rekapitulasi ARB &amp; RKAS Sekolah
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              Unduh rekapitulasi anggaran dan proporsi kepatuhan seluruh sekolah dalam satu file
              Excel (<code>.xlsx</code>). Jalankan <strong>Sinkronkan Semua</strong> terlebih dahulu
              untuk memastikan angka terbaru sudah tertarik dari setiap sekolah.
            </p>
            <button
              type="button"
              onClick={() => {
                exportArbSchoolsSummaryXlsx(schools);
                notify('File Excel rekapitulasi ARB diunduh.', 'success');
              }}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Unduh Rekap ARB ({schools.length} Sekolah).xlsx</span>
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
                Koneksi Portal Bosmart &amp; Master Script
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Link Google Sheets Portal Bosmart
                </label>
                <input
                  type="url"
                  value={config.portalSpreadsheetUrl}
                  onChange={(e) =>
                    setConfig({ ...config, portalSpreadsheetUrl: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Tersinkronisasi dengan Database <strong>Portal Bosmart</strong> untuk daftar
                  sekolah dan akun Superuser.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  URL Master Apps Script (/exec) — Opsional untuk Kontrol Password 2-Arah
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={config.masterGasUrl}
                    onChange={(e) => setConfig({ ...config, masterGasUrl: e.target.value })}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Username Superuser
                  </label>
                  <input
                    type="text"
                    value={config.adminUsername}
                    onChange={(e) => setConfig({ ...config, adminUsername: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Pengelola
                  </label>
                  <input
                    type="text"
                    value={config.namaPengelola}
                    onChange={(e) => setConfig({ ...config, namaPengelola: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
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
                  {showMasterTemplate ? 'Tutup Kode Master GAS' : 'Lihat Kode Master GAS'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSchoolUnlockPatch((v) => !v)}
                  className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {showSchoolUnlockPatch ? 'Tutup Patch Sekolah' : 'Patch Buka Kunci Data Sekolah'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrivateDownloadPatch((v) => !v)}
                  className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {showPrivateDownloadPatch
                    ? 'Tutup Patch Download Privat'
                    : 'Patch Download Privat (Code.gs)'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowFullSchoolCode((v) => !v)}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {showFullSchoolCode ? 'Tutup Full Code.gs' : 'Full Code.gs Sekolah (v26.11.2026)'}
                </button>
              </div>

              {showMasterTemplate && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Kode Master Apps Script untuk Portal Bosmart (Dukungan Kunci Global + LINK ARB)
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

              {showSchoolUnlockPatch && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Patch <code>saveMasterSekolahData</code> di Code.gs Sekolah (Agar Superuser Bisa Ubah NPSN)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(SCHOOL_GAS_UNLOCK_PATCH);
                          notify('Snippet patch Code.gs sekolah disalin.', 'success');
                        } catch {
                          notify('Silakan salin manual dari kotak kode.', 'info');
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Patch</span>
                    </button>
                  </div>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-56">
                    {SCHOOL_GAS_UNLOCK_PATCH}
                  </pre>
                </div>
              )}

              {showPrivateDownloadPatch && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Patch Download Dokumen Privat di Code.gs Sekolah (Spreadsheet Tetap Dibatasi/Privat)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(SCHOOL_GAS_PRIVATE_DOWNLOAD_PATCH);
                          notify('Snippet patch Download Privat Code.gs disalin.', 'success');
                        } catch {
                          notify('Silakan salin manual dari kotak kode.', 'info');
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Patch</span>
                    </button>
                  </div>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-56">
                    {SCHOOL_GAS_PRIVATE_DOWNLOAD_PATCH}
                  </pre>
                </div>
              )}

              {showFullSchoolCode && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Kode Lengkap Code.gs Sekolah v26.11.2026 (Sudah mencakup seluruh perbaikan bug)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(SCHOOL_GAS_FULL_CODE);
                          notify('Kode lengkap Code.gs sekolah v26.11.2026 disalin.', 'success');
                        } catch {
                          notify('Silakan salin manual dari kotak kode.', 'info');
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Full Code.gs</span>
                    </button>
                  </div>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-72">
                    {SCHOOL_GAS_FULL_CODE}
                  </pre>
                </div>
              )}
            </form>

            {/* Ganti Password Superuser & Reset Browser */}
            <div className="space-y-6">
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

                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  <span>
                    Login operator sekolah langsung memverifikasi akun di Google Sheets masing-masing sekolah, sedangkan Superuser mengelola daftar sekolah, link GAS, dan status kunci dari Portal Bosmart.
                    {isArbUsingDefaultSuperAdminPassword() && (
                      <span className="block mt-1 font-medium">
                        Password default saat ini: bosmart2026
                      </span>
                    )}
                  </span>
                </div>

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

              <div className="bg-white border border-rose-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <RotateCcw className="w-5 h-5 text-rose-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    Reset Pengaturan Browser (Factory Reset)
                  </h2>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Menghapus seluruh daftar sekolah lokal, link Apps Script tersimpan, cache grafik
                  sekolah, dan pengaturan Superuser pada browser ini (dikembalikan ke pengaturan awal).
                  Data asli di Google Sheets tidak ikut terhapus.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmBrowserResetStep(1)}
                  className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Pengaturan Browser</span>
                </button>
              </div>
            </div>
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
                  {editingSchool ? `Edit Sekolah: ${editingSchool.id}` : 'Tambah Sekolah ARB'}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tipe</label>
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
                  URL Web App Google Apps Script (/exec)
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
                  URL Web Netlify Sekolah (Opsional)
                </label>
                <input
                  type="url"
                  value={formWebUrl}
                  onChange={(e) => setFormWebUrl(e.target.value)}
                  placeholder="https://pbd2027-....netlify.app/"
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

      <ArbConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Hapus Sekolah dari Daftar?"
        message={`Sekolah "${deleteTarget?.namaSekolah || ''}" akan dihapus dari daftar lokal aplikasi ini (tidak menghapus file Google Sheets sekolah).`}
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ArbConfirmDialog
        isOpen={confirmBrowserResetStep > 0}
        title={
          confirmBrowserResetStep === 1
            ? 'Reset Pengaturan Browser?'
            : 'Konfirmasi Akhir Reset Browser'
        }
        message={
          confirmBrowserResetStep === 1
            ? 'Seluruh pengaturan lokal Superuser, daftar sekolah, link GScript tersimpan, dan cache data pada browser ini akan dihapus dan dikembalikan ke awal. Data di Google Sheets tetap aman. Lanjutkan?'
            : 'Anda yakin 100%? Setelah direset, Anda akan keluar dari aplikasi dan perlu masuk ulang menggunakan akun Superuser awal (bosmart2026) atau menarik ulang daftar sekolah.'
        }
        confirmLabel={
          confirmBrowserResetStep === 1 ? 'Lanjut Konfirmasi' : 'Ya, Reset Pengaturan Browser'
        }
        onCancel={() => setConfirmBrowserResetStep(0)}
        onConfirm={() => {
          if (confirmBrowserResetStep === 1) {
            setConfirmBrowserResetStep(2);
            return;
          }
          setConfirmBrowserResetStep(0);
          resetArbBrowserStorage();
          onLogout();
        }}
      />

      {analisisModalTarget && (
        <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Kunci &amp; Buka 5 Form Analisis</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {analisisModalTarget === 'ALL'
                    ? `Berlaku massal untuk seluruh ${schools.length} sekolah terdaftar.`
                    : `Sekolah: ${analisisModalTarget.namaSekolah} (${analisisModalTarget.id})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAnalisisModalTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAnalisisLock} className="space-y-4">
              {(() => {
                const hasMaster = Boolean(config.masterGasUrl?.trim().startsWith('http'));
                const legacyCount =
                  analisisModalTarget === 'ALL'
                    ? schools.filter(
                        (s) => s.connectionState === 'connected' && s.gasSupportsLocks === false
                      ).length
                    : analisisModalTarget.connectionState === 'connected' &&
                      analisisModalTarget.gasSupportsLocks === false
                    ? 1
                    : 0;
                if (hasMaster) {
                  return (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                      <span>
                        Sinkronisasi Global Aktif via <strong>Master GAS (LINK ARB)</strong> &amp; GAS
                        sekolah. Perubahan langsung berlaku untuk operator di laptop mana pun.
                      </span>
                    </div>
                  );
                }
                if (legacyCount > 0) {
                  return (
                    <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] text-amber-950 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>Perhatian:</strong> Master GAS belum dipasang dan{' '}
                        {analisisModalTarget === 'ALL'
                          ? `${legacyCount} sekolah masih memakai Code.gs versi lama.`
                          : 'sekolah ini masih memakai Code.gs versi lama.'}{' '}
                        Agar kunci tersimpan ke Google Sheets lintas laptop, pasang{' '}
                        <strong>URL Master GAS</strong> di menu <em>Master &amp; Keamanan</em> atau
                        perbarui <code>Code.gs</code> sekolah ke <code>v26.11.2026</code>.
                      </span>
                    </div>
                  );
                }
                return null;
              })()}

              <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                <span className="text-[11px] font-semibold text-slate-700">
                  Status aktif:{' '}
                  <span className="text-amber-700">
                    {countLockedAnalisis(draftAnalisisLocks)} / 5 dikunci
                  </span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllDraftAnalisisLocks(true)}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-semibold cursor-pointer"
                  >
                    Kunci Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllDraftAnalisisLocks(false)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-[11px] font-semibold cursor-pointer"
                  >
                    Buka Semua
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {ANALISIS_LOCK_MODULES.map((mod, idx) => {
                  const locked = Boolean(draftAnalisisLocks[mod.key]);
                  return (
                    <div
                      key={mod.key}
                      onClick={() => toggleDraftAnalisisLock(mod.key)}
                      className={`p-3 rounded-xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        locked
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                          <span className="text-slate-400 font-mono">{idx + 1}.</span>
                          <span>{mod.label}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={locked}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          toggleDraftAnalisisLock(mod.key);
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          locked ? 'bg-amber-600' : 'bg-emerald-600'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            locked ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                      <span
                        className={`text-[11px] font-bold w-16 text-right shrink-0 ${
                          locked ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {locked ? 'Terkunci' : 'Terbuka'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    Kolom Keterangan Khusus (Muncul Saat Tombol Diklik Operator)
                  </label>
                  {draftAnalisisNote && (
                    <button
                      type="button"
                      onClick={() => setDraftAnalisisNote('')}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={draftAnalisisNote}
                  onChange={(e) => setDraftAnalisisNote(e.target.value)}
                  placeholder="Contoh: Menu Analisis Honor & Buku dikunci sementara karena tahap verifikasi pagu BOSP Dinas Pendidikan. Hubungi Koordinator Kecamatan untuk membuka akses."
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Jika dikosongkan, sistem akan menampilkan pesan default bahwa form sedang dikunci
                  Superuser.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAnalisisModalTarget(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAnalisisLock}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {savingAnalisisLock ? 'Menyimpan...' : 'Simpan & Sinkronkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ArbToast toast={toast} />
    </div>
  );
};
