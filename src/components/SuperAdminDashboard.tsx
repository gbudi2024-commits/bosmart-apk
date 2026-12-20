import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  CloudDownload,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  KeyRound,
  Lock,
  LockOpen,
  LogOut,
  PlugZap,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ManagedSchool, SchoolRegistryStatus, SuperAdminConfig } from '../types/bosmart';
import { fmt } from '../utils/formatters';

const formatRupiah = (n: number) => (n < 0 ? `-Rp ${fmt(Math.abs(n))}` : `Rp ${fmt(n)}`);
import {
  exportSchoolsSummaryXlsx,
  exportSchoolsTemplateXlsx,
  gantiPasswordSuperAdmin,
  getManagedSchools,
  getSuperAdminConfig,
  MASTER_GAS_CODE_TEMPLATE,
  mergePortalSchools,
  parseSchoolsExcel,
  prepareBosmartSchoolCredentials,
  pullSchoolsFromMasterSheet,
  pullSchoolsFromPortalCsv,
  pushPortalConfigToMaster,
  pushSchoolsToMasterSheet,
  resetBosmartBrowserStorage,
  saveManagedSchools,
  setRemoteBosmartSchoolAiAutofill,
  setRemoteBosmartSchoolStatus,
  saveSuperAdminConfig,
  syncAllSchools,
  syncFromPortalSpreadsheet,
  syncSingleSchool,
  testMasterGasConnection,
} from '../services/superAdminApi';
import { BosmartLogo } from './BosmartLogo';
import { SchoolFormModal } from './SchoolFormModal';
import { ConfirmModal } from './Modals';

type SuperAdminTab = 'schools' | 'connections' | 'bulk' | 'settings';
type ConnectionFilter = 'all' | 'connected' | 'attention' | 'locked' | 'ai_enabled';

interface SuperAdminDashboardProps {
  onEnterSchoolDashboard: (school: ManagedSchool) => void;
  onLogout: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  onEnterSchoolDashboard,
  onLogout,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('schools');
  const [schools, setSchools] = useState<ManagedSchool[]>(() => getManagedSchools());
  const [saConfig, setSaConfig] = useState<SuperAdminConfig>(() => getSuperAdminConfig());

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ConnectionFilter>('all');

  const [syncingAll, setSyncingAll] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);
  const [testingSchoolId, setTestingSchoolId] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<ManagedSchool | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedSchool | null>(null);
  const [confirmBrowserResetStep, setConfirmBrowserResetStep] = useState<0 | 1 | 2>(0);

  const [portalPullBusy, setPortalPullBusy] = useState(false);
  const [portalPullMessage, setPortalPullMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [masterTestBusy, setMasterTestBusy] = useState(false);
  const [masterTestMessage, setMasterTestMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [masterSyncBusy, setMasterSyncBusy] = useState(false);
  const [showMasterCode, setShowMasterCode] = useState(false);
  const [copiedMasterCode, setCopiedMasterCode] = useState(false);
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [passKonfirmasi, setPassKonfirmasi] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const syncAbortRef = useRef<AbortController | null>(null);

  const hydrateUnsyncedSchools = async (
    targetList: ManagedSchool[],
    controller: AbortController
  ) => {
    const needsSync = targetList.some(
      (s) =>
        Boolean(s.gasApiUrl?.trim().startsWith('http')) &&
        !s.gasApiUrl.trim().endsWith('/dev') &&
        (!s.lastSyncedAt || !s.summary || s.connectionState === 'untested')
    );
    if (!needsSync || controller.signal.aborted) return;

    setSyncingAll(true);
    setSyncProgress({ done: 0, total: targetList.length });
    try {
      const synced = await syncAllSchools(
        targetList,
        (done, total, partial) => {
          if (!controller.signal.aborted) {
            setSyncProgress({ done, total });
            setSchools(partial);
          }
        },
        { concurrency: 5, signal: controller.signal, onlyUnsynced: true }
      );
      if (!controller.signal.aborted) {
        setSchools(synced);
      }
    } finally {
      if (syncAbortRef.current === controller) {
        syncAbortRef.current = null;
      }
      setSyncingAll(false);
      setSyncProgress(null);
    }
  };

  useEffect(() => {
    const onCfg = () => setSaConfig(getSuperAdminConfig());
    window.addEventListener('bosmart-config-updated', onCfg);

    let cancelled = false;
    const controller = new AbortController();
    syncAbortRef.current = controller;
    setPortalPullBusy(true);
    syncFromPortalSpreadsheet(undefined, saConfig.maxSchools || 50)
      .then(async (res) => {
        if (cancelled) return;
        if (res.success && res.schools) {
          setSchools(res.schools);
          setPortalPullBusy(false);
          await hydrateUnsyncedSchools(res.schools, controller);
        } else {
          setPortalPullMessage({ ok: false, text: res.message });
        }
      })
      .finally(() => {
        if (!cancelled) setPortalPullBusy(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener('bosmart-config-updated', onCfg);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const maxSchools = saConfig.maxSchools || 50;

  const persistSchools = (next: ManagedSchool[]) => {
    setSchools(next);
    saveManagedSchools(next);
  };

  const suggestedId = useMemo(() => {
    const used = new Set(schools.map((s) => s.id.toUpperCase()));
    for (let i = 1; i <= 99; i++) {
      const candidate = `SEKOLAH-${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    return `SEKOLAH-${schools.length + 1}`;
  }, [schools]);

  const metrics = useMemo(() => {
    let connected = 0;
    let attention = 0;
    let locked = 0;
    let aiEnabled = 0;
    let totalPenerimaan = 0;
    let totalPengeluaran = 0;

    schools.forEach((s) => {
      if (s.status === 'locked') locked += 1;
      if (s.aiAutofillEnabled) aiEnabled += 1;
      if (s.connectionState === 'connected') connected += 1;
      else attention += 1;

      if (s.summary) {
        totalPenerimaan += Number(s.summary.penerimaan) || 0;
        totalPengeluaran += Number(s.summary.pengeluaran) || 0;
      }
    });

    return {
      total: schools.length,
      connected,
      attention,
      locked,
      aiEnabled,
      totalPenerimaan,
      totalPengeluaran,
      totalSaldo: totalPenerimaan - totalPengeluaran,
    };
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schools.filter((s) => {
      if (filterMode === 'connected' && s.connectionState !== 'connected') return false;
      if (filterMode === 'attention' && s.connectionState === 'connected') return false;
      if (filterMode === 'locked' && s.status !== 'locked') return false;
      if (filterMode === 'ai_enabled' && !s.aiAutofillEnabled) return false;

      if (!q) return true;
      return (
        s.namaSekolah.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.npsn || '').toLowerCase().includes(q) ||
        (s.tipe || '').toLowerCase().includes(q) ||
        (s.wilayah || '').toLowerCase().includes(q) ||
        (s.kecamatan || '').toLowerCase().includes(q) ||
        (s.kabupaten || '').toLowerCase().includes(q)
      );
    });
  }, [schools, searchQuery, filterMode]);

  const handleSaveSchool = async (saved: ManagedSchool) => {
    const existsIdx = editingSchool
      ? schools.findIndex((s) => s.id === editingSchool.id)
      : schools.findIndex((s) => s.id.toUpperCase() === saved.id.toUpperCase());

    if (!editingSchool && schools.length >= maxSchools) {
      onNotify(`Batas maksimal ${maxSchools} sekolah telah tercapai.`, 'error');
      return;
    }

    const plainPass = saved.password;
    const baseMerged =
      existsIdx >= 0 ? { ...schools[existsIdx], ...saved } : { ...saved };
    delete baseMerged.password;
    const prepared = await prepareBosmartSchoolCredentials(
      baseMerged,
      plainPass,
      existsIdx < 0
    );

    const next = [...schools];
    const isUpdate = existsIdx >= 0;
    if (isUpdate) {
      next[existsIdx] = prepared;
    } else {
      next.push(prepared);
    }

    persistSchools(next);
    setFormModalOpen(false);
    setEditingSchool(null);

    if (saConfig.masterGasUrl && saConfig.masterGasUrl.trim().startsWith('http')) {
      const pushed = await pushSchoolsToMasterSheet(next, saConfig.masterGasUrl);
      if (pushed.success) {
        onNotify(
          isUpdate
            ? `Data ${prepared.namaSekolah} diperbarui & tersinkron online ke semua perangkat.`
            : `${prepared.namaSekolah} ditambahkan & tersinkron online ke semua perangkat.`,
          'success'
        );
      } else {
        onNotify(
          `Tersimpan lokal, gagal sinkron Portal: ${pushed.message}`,
          'error'
        );
      }
    } else {
      onNotify(
        isUpdate
          ? `Data ${prepared.namaSekolah} diperbarui di browser ini. Hubungkan Master GAS (/exec) di Master & Keamanan agar sinkron ke semua laptop.`
          : `${prepared.namaSekolah} ditambahkan di browser ini. Hubungkan Master GAS (/exec) di Master & Keamanan agar sinkron ke semua laptop.`,
        'info'
      );
    }
  };

  const handleToggleLock = async (school: ManagedSchool) => {
    const nextStatus: SchoolRegistryStatus = school.status === 'locked' ? 'active' : 'locked';
    const next = schools.map((s) => (s.id === school.id ? { ...s, status: nextStatus } : s));
    persistSchools(next);

    if (!saConfig.masterGasUrl || !saConfig.masterGasUrl.trim().startsWith('http')) {
      onNotify(
        nextStatus === 'locked'
          ? `Akses ${school.namaSekolah} dikunci Superuser (lokal). Pasang URL Master GAS (/exec) agar tulisan "locked" otomatis ditulis ke Google Sheets.`
          : `Kunci ${school.namaSekolah} dibuka Superuser (lokal). Pasang URL Master GAS (/exec) agar otomatis terhapus dari Google Sheets.`,
        'info'
      );
      return;
    }

    const remote = await setRemoteBosmartSchoolStatus(school.id, nextStatus, school.namaSekolah);
    if (remote.syncedRemote) {
      onNotify(
        remote.message ||
          (nextStatus === 'locked'
            ? `Akses ${school.namaSekolah} dikunci — tulisan "locked" otomatis masuk ke Google Sheets (Schools).`
            : `Kunci ${school.namaSekolah} dibuka — tulisan "locked" otomatis dihapus dari Google Sheets (Schools).`),
        'success'
      );
    } else {
      onNotify(
        `Status lokal berubah, namun gagal memperbarui Google Sheets: ${
          remote.message || 'Periksa URL Master GAS Portal Bosmart.'
        }`,
        'error'
      );
    }
  };

  const handleToggleAiAutofill = async (school: ManagedSchool) => {
    const nextEnabled = !school.aiAutofillEnabled;
    const next = schools.map((s) =>
      s.id === school.id ? { ...s, aiAutofillEnabled: nextEnabled } : s
    );
    persistSchools(next);

    if (!saConfig.masterGasUrl || !saConfig.masterGasUrl.trim().startsWith('http')) {
      onNotify(
        nextEnabled
          ? `Isi Otomatis AI ${school.namaSekolah} diaktifkan (lokal). Pasang URL Master GAS (/exec) & deploy kode terbaru agar otomatis tertulis ke kolom "Isi Otomatis AI" di Google Sheets.`
          : `Isi Otomatis AI ${school.namaSekolah} dinonaktifkan (lokal). Pasang URL Master GAS (/exec) agar otomatis terhapus dari Google Sheets.`,
        'info'
      );
      return;
    }

    const remote = await setRemoteBosmartSchoolAiAutofill(
      school.id,
      nextEnabled,
      school.namaSekolah
    );
    if (remote.syncedRemote) {
      onNotify(
        remote.message ||
          (nextEnabled
            ? `Isi Otomatis AI untuk ${school.namaSekolah} diaktifkan di Google Sheets (Schools).`
            : `Isi Otomatis AI untuk ${school.namaSekolah} dinonaktifkan di Google Sheets (Schools).`),
        'success'
      );
    } else {
      onNotify(
        `Aturan lokal berubah, namun gagal memperbarui Google Sheets: ${
          remote.message || 'Pastikan kode Master GAS terbaru sudah di-deploy ulang.'
        }`,
        'error'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const removedName = deleteTarget.namaSekolah;
    const next = schools.filter((s) => s.id !== deleteTarget.id);
    persistSchools(next);
    setDeleteTarget(null);
    if (saConfig.masterGasUrl && saConfig.masterGasUrl.trim().startsWith('http')) {
      const pushed = await pushSchoolsToMasterSheet(next, saConfig.masterGasUrl);
      onNotify(
        pushed.success
          ? `${removedName} dihapus dari kontroler & Google Sheets Portal.`
          : `${removedName} dihapus lokal, gagal sinkron Portal: ${pushed.message}`,
        pushed.success ? 'info' : 'error'
      );
    } else {
      onNotify(`${removedName} dihapus dari daftar browser ini.`, 'info');
    }
  };

  const handleSyncSingle = async (school: ManagedSchool) => {
    setTestingSchoolId(school.id);
    try {
      const updated = await syncSingleSchool(school);
      const next = schools.map((s) => (s.id === school.id ? updated : s));
      persistSchools(next);
      if (updated.connectionState === 'connected') {
        onNotify(
          `${updated.namaSekolah}: terhubung (${updated.bkuCount ?? 0} baris BKU).`,
          'success'
        );
      } else if (updated.connectionState === 'local') {
        onNotify(`${updated.namaSekolah}: URL Sheets API belum diisi (mode lokal).`, 'info');
      } else {
        onNotify(`${updated.namaSekolah}: ${updated.lastError || 'Gagal terhubung.'}`, 'error');
      }
    } finally {
      setTestingSchoolId(null);
    }
  };

  const handleCancelSyncAll = () => {
    syncAbortRef.current?.abort();
  };

  const handleSyncAll = async () => {
    if (schools.length === 0) return;
    syncAbortRef.current?.abort();
    const controller = new AbortController();
    syncAbortRef.current = controller;

    setSyncingAll(true);
    setSyncProgress({ done: 0, total: schools.length });
    try {
      const updated = await syncAllSchools(
        schools,
        (done, total, partial) => {
          setSyncProgress({ done, total });
          setSchools(partial);
        },
        { concurrency: 5, signal: controller.signal }
      );
      setSchools(updated);
      if (controller.signal.aborted) {
        onNotify('Sinkronisasi dihentikan. Hasil sekolah yang sudah selesai tetap tersimpan.', 'info');
      } else {
        const okCount = updated.filter((s) => s.connectionState === 'connected').length;
        onNotify(
          `Sinkronisasi selesai: ${okCount} dari ${updated.length} sekolah terhubung ke Google Sheets.`,
          okCount > 0 ? 'success' : 'info'
        );
      }
    } finally {
      if (syncAbortRef.current === controller) {
        syncAbortRef.current = null;
      }
      setSyncingAll(false);
      setSyncProgress(null);
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const imported = await parseSchoolsExcel(file);
      if (imported.length === 0) {
        onNotify('File Excel tidak memiliki baris data sekolah yang valid.', 'error');
        return;
      }

      const map = new Map<string, ManagedSchool>();
      schools.forEach((s) => map.set(s.id.toUpperCase(), s));
      imported.forEach((imp) => {
        const key = imp.id.toUpperCase();
        const existing = map.get(key);
        if (existing) {
          map.set(key, {
            ...existing,
            ...imp,
            summary: existing.summary,
            bkuCount: existing.bkuCount,
            lastSyncedAt: existing.lastSyncedAt,
          });
        } else if (map.size < maxSchools) {
          map.set(key, imp);
        }
      });

      const rawMerged = Array.from(map.values()).slice(0, maxSchools);
      const merged = await Promise.all(
        rawMerged.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
      );
      persistSchools(merged);
      onNotify(
        `Berhasil mengimpor daftar sekolah (total aktif sekarang: ${merged.length}/${maxSchools}).`,
        'success'
      );
      setActiveTab('schools');
    } catch {
      onNotify('Gagal membaca file Excel daftar sekolah.', 'error');
    }
  };

  const handleExportJson = () => {
    const safeSchools = schools.map(({ password: _p, ...rest }) => rest);
    const payload = {
      exportedAt: new Date().toISOString(),
      config: saConfig,
      schools: safeSchools,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bosmart-superadmin-${schools.length}sekolah-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Cadangan JSON 50 sekolah berhasil diunduh.', 'success');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        schools?: ManagedSchool[];
        config?: Partial<SuperAdminConfig>;
      };
      if (!Array.isArray(parsed.schools)) {
        onNotify('Format file JSON backup tidak valid.', 'error');
        return;
      }
      const sliced = parsed.schools.slice(0, maxSchools);
      const nextSchools = await Promise.all(
        sliced.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
      );
      persistSchools(nextSchools);
      if (parsed.config) {
        const mergedCfg = { ...saConfig, ...parsed.config };
        setSaConfig(mergedCfg);
        saveSuperAdminConfig(mergedCfg);
      }
      onNotify(`Berhasil memulihkan ${nextSchools.length} sekolah dari file JSON.`, 'success');
    } catch {
      onNotify('Gagal membaca file JSON backup.', 'error');
    }
  };

  const handleSaveMasterSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    saveSuperAdminConfig(saConfig);
    const synced = await pushPortalConfigToMaster(saConfig);
    onNotify(
      synced
        ? 'Pengaturan kontroler Super Admin disimpan dan tersinkron online.'
        : 'Pengaturan kontroler Super Admin disimpan di browser ini.',
      'success'
    );
  };

  const handlePullPortalCsv = async (alsoSyncDetails = true) => {
    const link = (saConfig.portalSpreadsheetUrl || '').trim();
    if (!link) {
      setPortalPullMessage({
        ok: false,
        text: 'Tempelkan link Google Spreadsheet Portal Bosmart terlebih dahulu.',
      });
      setActiveTab('settings');
      return;
    }

    setPortalPullBusy(true);
    setPortalPullMessage(null);
    saveSuperAdminConfig(saConfig);

    const res = await pullSchoolsFromPortalCsv(link, 'Schools');

    if (!res.success || !res.schools) {
      setPortalPullBusy(false);
      setPortalPullMessage({ ok: false, text: res.message });
      onNotify(res.message, 'error');
      return;
    }

    const rawMerged = mergePortalSchools(schools, res.schools, maxSchools, {
      authoritativePortal: true,
    });
    const merged = await Promise.all(
      rawMerged.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
    );
    persistSchools(merged);
    setPortalPullMessage({ ok: true, text: res.message });
    onNotify(res.message, 'success');
    setPortalPullBusy(false);

    if (alsoSyncDetails && merged.length > 0) {
      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;
      setSyncingAll(true);
      setSyncProgress({ done: 0, total: merged.length });
      try {
        const synced = await syncAllSchools(
          merged,
          (done, total, partial) => {
            setSyncProgress({ done, total });
            setSchools(partial);
          },
          { concurrency: 5, signal: controller.signal }
        );
        setSchools(synced);
        if (controller.signal.aborted) {
          onNotify('Sinkronisasi dihentikan. Data yang sudah selesai tetap tersimpan.', 'info');
        } else {
          const okCount = synced.filter((s) => s.connectionState === 'connected').length;
          onNotify(
            `Sinkronisasi selesai: ${okCount} dari ${synced.length} sekolah terhubung ke Google Sheets.`,
            okCount > 0 ? 'success' : 'info'
          );
        }
      } finally {
        if (syncAbortRef.current === controller) {
          syncAbortRef.current = null;
        }
        setSyncingAll(false);
        setSyncProgress(null);
      }
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passBaru !== passKonfirmasi) {
      onNotify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }
    setSavingPass(true);
    const res = await gantiPasswordSuperAdmin(passLama, passBaru, saConfig.adminUsername);
    setSavingPass(false);
    onNotify(res.message, res.success ? 'success' : 'error');
    if (res.success) {
      setPassLama('');
      setPassBaru('');
      setPassKonfirmasi('');
    }
  };

  const handleTestAndSaveMasterGas = async () => {
    saveSuperAdminConfig(saConfig);
    setMasterTestBusy(true);
    setMasterTestMessage(null);
    const res = await testMasterGasConnection(saConfig.masterGasUrl);
    setMasterTestBusy(false);
    setMasterTestMessage({ ok: res.success, text: res.message });
    onNotify(res.message, res.success ? 'success' : 'error');
  };

  const handleCopyMasterCode = async () => {
    try {
      await navigator.clipboard.writeText(MASTER_GAS_CODE_TEMPLATE);
      setCopiedMasterCode(true);
      onNotify('Kode Master Code.gs disalin ke clipboard.', 'success');
      window.setTimeout(() => setCopiedMasterCode(false), 2500);
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan blok manual lalu tekan Ctrl+C.', 'error');
    }
  };

  const handlePushToMasterGas = async () => {
    saveSuperAdminConfig(saConfig);
    setMasterSyncBusy(true);
    const res = await pushSchoolsToMasterSheet(schools, saConfig.masterGasUrl);
    setMasterSyncBusy(false);
    onNotify(res.message, res.success ? 'success' : 'error');
  };

  const handlePullFromMasterGas = async () => {
    saveSuperAdminConfig(saConfig);
    setMasterSyncBusy(true);
    const res = await pullSchoolsFromMasterSheet(saConfig.masterGasUrl);
    setMasterSyncBusy(false);
    onNotify(res.message, res.success ? 'success' : 'error');
    if (res.success && res.schools) {
      const merged = mergePortalSchools(schools, res.schools, maxSchools, {
        authoritativePortal: true,
      });
      persistSchools(merged);
      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;
      await hydrateUnsyncedSchools(merged, controller);
    }
  };

  const renderConnectionBadge = (school: ManagedSchool) => {
    if (school.connectionState === 'connected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Terhubung</span>
        </span>
      );
    }
    if (school.connectionState === 'error') {
      return (
        <span
          className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700"
          title={school.lastError}
        >
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>Gangguan API</span>
        </span>
      );
    }
    if (school.gasApiUrl && school.gasApiUrl.trim().startsWith('http')) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <PlugZap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span>Belum Diuji</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>Mode Lokal</span>
      </span>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Sidebar Super Admin */}
      <aside className="w-full lg:w-72 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-6 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-slate-50 border border-slate-100 rounded-xl shrink-0">
              <BosmartLogo className="h-10 w-10" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 truncate">
                BOSMART Kontroler
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Super Admin &middot; {schools.length}/{maxSchools} Sekolah
              </p>
            </div>
          </div>

          <hr className="border-slate-100" />

          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-slate-400 px-1">Aksi Kontroler</p>
            <button
              type="button"
              onClick={() => {
                setEditingSchool(null);
                setFormModalOpen(true);
              }}
              disabled={schools.length >= maxSchools}
              className="w-full px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-indigo-100 shrink-0" />
              <span>Tambah Sekolah ({schools.length}/{maxSchools})</span>
            </button>

            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncingAll || schools.length === 0}
              className="w-full px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 text-emerald-600 shrink-0 ${syncingAll ? 'animate-spin' : ''}`} />
              <span>
                {syncingAll && syncProgress
                  ? `Menyinkronkan (${syncProgress.done}/${syncProgress.total})...`
                  : 'Sinkronkan Semua Sekolah'}
              </span>
            </button>

            {syncingAll && syncProgress && (
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="tabular-nums font-medium">
                    {Math.round((syncProgress.done / Math.max(syncProgress.total, 1)) * 100)}% selesai
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelSyncAll}
                    className="text-rose-600 hover:text-rose-700 font-semibold cursor-pointer"
                  >
                    Hentikan
                  </button>
                </div>
                <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-200"
                    style={{
                      width: `${Math.round((syncProgress.done / Math.max(syncProgress.total, 1)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handlePullPortalCsv(true)}
              disabled={portalPullBusy || syncingAll}
              className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <CloudDownload className={`w-4 h-4 text-indigo-600 shrink-0 ${portalPullBusy ? 'animate-pulse' : ''}`} />
              <span>{portalPullBusy ? 'Menarik Portal Bosmart...' : 'Tarik dari Portal Bosmart'}</span>
            </button>
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-slate-400 px-1">Menu Super Admin</p>
            <nav className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('schools')}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-3 transition text-left cursor-pointer ${
                  activeTab === 'schools'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Building2 className={`w-4 h-4 shrink-0 ${activeTab === 'schools' ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>Daftar 50 Sekolah</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('connections')}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-3 transition text-left cursor-pointer ${
                  activeTab === 'connections'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <PlugZap className={`w-4 h-4 shrink-0 ${activeTab === 'connections' ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>Koneksi Sheets API</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('bulk')}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-3 transition text-left cursor-pointer ${
                  activeTab === 'bulk'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <FileSpreadsheet className={`w-4 h-4 shrink-0 ${activeTab === 'bulk' ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>Impor &amp; Ekspor Massal</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`w-full px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-3 transition text-left cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                <Settings className={`w-4 h-4 shrink-0 ${activeTab === 'settings' ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span>Master &amp; Keamanan</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="w-full px-3.5 py-2 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-medium flex items-center gap-3 transition text-left cursor-pointer mt-2"
              >
                <LogOut className="w-4 h-4 text-rose-500 shrink-0" />
                <span>Keluar Super Admin</span>
              </button>
            </nav>
          </div>
        </div>

        <div className="pt-6 border-t border-slate-100 hidden lg:block text-[11px] text-slate-400 space-y-0.5">
          <p className="font-semibold text-slate-600 truncate">{saConfig.namaPengelola}</p>
          <p className="truncate">{saConfig.wilayahKerja}</p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        {/* 4-Column KPI Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start justify-between">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">Sekolah Terdaftar</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {metrics.total} <span className="text-sm font-medium text-slate-400">/ {maxSchools}</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {metrics.aiEnabled} AI aktif &middot;{' '}
                {metrics.locked > 0 ? `${metrics.locked} terkunci` : 'Semua akses aktif'}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start justify-between">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500">Status Sheets API</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {metrics.connected}{' '}
                <span className="text-sm font-medium text-emerald-600">Terhubung</span>
              </p>
              <p className="text-[11px] text-slate-500">
                {metrics.attention} belum diuji / lokal
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start justify-between">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-slate-500">Agregat Penerimaan</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums truncate">
                {formatRupiah(metrics.totalPenerimaan)}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                Total Pengeluaran: {formatRupiah(metrics.totalPengeluaran)}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex items-start justify-between">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-slate-500">Agregat Saldo Akhir</p>
              <p className="text-xl font-bold text-indigo-600 tabular-nums truncate">
                {formatRupiah(metrics.totalSaldo)}
              </p>
              <p className="text-[11px] text-slate-500">
                Akumulasi sekolah tersinkron
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
        </section>

        {/* TAB 1: DAFTAR 50 SEKOLAH */}
        {activeTab === 'schools' && (
          <section className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama sekolah, NPSN, kode, atau kecamatan..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3.5 py-2 text-xs text-slate-800 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
                {(
                  [
                    { id: 'all', label: `Semua (${schools.length})` },
                    { id: 'ai_enabled', label: `AI Aktif (${metrics.aiEnabled})` },
                    { id: 'connected', label: `Terhubung (${metrics.connected})` },
                    { id: 'attention', label: `Perlu Cek (${metrics.attention})` },
                    { id: 'locked', label: `Terkunci (${metrics.locked})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilterMode(item.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer ${
                      filterMode === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">Sekolah</th>
                      <th className="py-3 px-4">Koneksi Sheets API</th>
                      <th className="py-3 px-4 text-center">Isi Otomatis AI</th>
                      <th className="py-3 px-4 text-right">Penerimaan</th>
                      <th className="py-3 px-4 text-right">Pengeluaran</th>
                      <th className="py-3 px-4 text-right">Saldo Akhir</th>
                      <th className="py-3 px-4 text-right">BKU</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredSchools.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-500 space-y-2">
                          <p className="font-medium text-slate-700">
                            Belum ada sekolah yang sesuai dengan filter.
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Tambahkan sekolah baru atau impor daftar 50 sekolah lewat file Excel.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredSchools.map((school) => (
                        <tr key={school.id} className="hover:bg-slate-50/70 transition">
                          <td className="py-3 px-4 max-w-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                {school.namaSekolah}
                              </span>
                              {school.status === 'locked' && (
                                <Lock
                                  className="w-3.5 h-3.5 text-rose-500 shrink-0"
                                  aria-label="Terkunci"
                                />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 truncate">
                              <span className="font-mono">{school.id}</span>
                              {school.tipe && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span>{school.tipe}</span>
                                </>
                              )}
                              {school.npsn && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span className="tabular-nums">NPSN {school.npsn}</span>
                                </>
                              )}
                              {(school.kecamatan || school.kabupaten || school.wilayah) && (
                                <>
                                  <span aria-hidden="true">&middot;</span>
                                  <span>
                                    {[school.kecamatan, school.kabupaten || school.wilayah]
                                      .filter(Boolean)
                                      .join(', ')}
                                  </span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="space-y-0.5">
                              {renderConnectionBadge(school)}
                              {school.lastSyncedAt && (
                                <p className="text-[11px] text-slate-400 tabular-nums">
                                  Sinkron:{' '}
                                  {new Date(school.lastSyncedAt).toLocaleTimeString('id-ID', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleAiAutofill(school)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                school.aiAutofillEnabled
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:text-slate-700'
                              }`}
                              title={
                                school.aiAutofillEnabled
                                  ? 'Klik untuk menonaktifkan fitur Isi Otomatis AI sekolah ini'
                                  : 'Klik untuk mengaktifkan fitur Isi Otomatis AI sekolah ini (berbayar)'
                              }
                            >
                              {school.aiAutofillEnabled ? (
                                <Sparkles className="w-3 h-3 text-indigo-600 shrink-0" />
                              ) : (
                                <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                              )}
                              <span>{school.aiAutofillEnabled ? 'Aktif' : 'Nonaktif'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-emerald-700 tabular-nums whitespace-nowrap">
                            {school.summary ? formatRupiah(school.summary.penerimaan) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-rose-700 tabular-nums whitespace-nowrap">
                            {school.summary ? formatRupiah(school.summary.pengeluaran) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {school.summary ? formatRupiah(school.summary.saldo) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            {school.bkuCount !== undefined ? `${school.bkuCount} baris` : '-'}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onEnterSchoolDashboard(school)}
                                className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                                title="Masuk ke dasbor BOSMART sekolah ini"
                              >
                                <span>Buka Dasbor</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSyncSingle(school)}
                                disabled={testingSchoolId === school.id}
                                className="p-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg transition cursor-pointer disabled:opacity-50"
                                title="Sinkronkan & tes koneksi sekolah ini"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${
                                    testingSchoolId === school.id ? 'animate-spin text-indigo-600' : ''
                                  }`}
                                />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSchool(school);
                                  setFormModalOpen(true);
                                }}
                                className="p-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg transition cursor-pointer"
                                title="Atur identitas & Koneksi Sheets API"
                              >
                                <PlugZap className="w-3.5 h-3.5 text-indigo-600" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleLock(school)}
                                className="p-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg transition cursor-pointer"
                                title={school.status === 'locked' ? 'Buka kunci sekolah' : 'Kunci akses sekolah'}
                              >
                                {school.status === 'locked' ? (
                                  <LockOpen className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(school)}
                                className="p-1.5 bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-rose-600 rounded-lg transition cursor-pointer"
                                title="Hapus sekolah"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: KONEKSI SHEETS API TERPUSAT */}
        {activeTab === 'connections' && (
          <section className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Pusat Koneksi Sheets API (50 Sekolah)
                </h2>
                <p className="text-xs text-slate-500">
                  Semua URL Web App Apps Script (<code className="font-mono">/exec</code>) milik masing-masing sekolah ditarik dari tab <code className="font-mono">Schools</code> Portal Bosmart atau diatur langsung di sini (tersembunyi dari operator sekolah).
                </p>
              </div>
              <button
                type="button"
                onClick={() => handlePullPortalCsv(true)}
                disabled={portalPullBusy || syncingAll}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
              >
                <CloudDownload className="w-4 h-4" />
                <span>{portalPullBusy ? 'Menarik...' : 'Tarik dari Portal Bosmart'}</span>
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-4">ID &amp; Sekolah</th>
                      <th className="py-3 px-4">Endpoint GAS (/exec)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {schools.map((school) => (
                      <tr key={school.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{school.namaSekolah}</p>
                          <p className="text-[11px] text-slate-500 font-mono">{school.id}</p>
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          <p className="font-mono text-[11px] text-slate-600 truncate">
                            {school.gasApiUrl || 'Belum diatur'}
                          </p>
                          {school.lastError && (
                            <p className="text-[11px] text-rose-600 mt-0.5 truncate" title={school.lastError}>
                              {school.lastError}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">{renderConnectionBadge(school)}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {school.spreadsheetUrl && (
                              <a
                                href={school.spreadsheetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Sheet</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSyncSingle(school)}
                              disabled={testingSchoolId === school.id}
                              className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${testingSchoolId === school.id ? 'animate-spin' : ''}`}
                              />
                              <span>Tes API</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSchool(school);
                                setFormModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Atur Endpoint
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: IMPOR & EKSPOR MASSAL */}
        {activeTab === 'bulk' && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Impor Massal 50 Sekolah via Excel
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Siapkan daftar 50 sekolah beserta masing-masing URL Apps Script (<code className="font-mono">/exec</code>) dalam 1 file Excel, lalu impor sekaligus tanpa input satu per satu.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={exportSchoolsTemplateXlsx}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>Unduh Template Excel</span>
                </button>

                <button
                  type="button"
                  onClick={() => excelInputRef.current?.click()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Impor Daftar Sekolah (.xlsx)</span>
                </button>
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleImportExcel}
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Ekspor Rekap Keuangan &amp; Cadangan JSON
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Unduh laporan rekap penerimaan, pengeluaran, dan saldo akhir dari seluruh sekolah ke Excel, atau simpan file JSON konfigurasi agar mudah dipindahkan ke laptop lain.
                </p>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => exportSchoolsSummaryXlsx(schools)}
                  disabled={schools.length === 0}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Ekspor Rekap (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportJson}
                  className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-indigo-600" />
                  <span>Cadangan JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileUp className="w-4 h-4 text-indigo-600" />
                  <span>Pulihkan JSON</span>
                </button>
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={handleImportJson}
                />
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: PENGATURAN PORTAL & KEAMANAN */}
        {activeTab === 'settings' && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Portal Bosmart Sync */}
            <form
              onSubmit={handleSaveMasterSettings}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-slate-900">
                  Sumber Google Sheets &ldquo;Portal Bosmart&rdquo;
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Terhubung langsung ke tab <code className="font-mono bg-slate-100 px-1 rounded">Schools</code> (<code className="font-mono">ID Sekolah | Wilayah | Tipe | URL</code>) di Spreadsheet Portal Bosmart tanpa mengganggu tab <code className="font-mono">LINK ARB</code>, <code className="font-mono">Feedback</code>, <code className="font-mono">Subscribers</code>, dan <code className="font-mono">ChatLogs</code>.
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-bold text-slate-800">
                    Link Google Sheets &ldquo;Portal Bosmart&rdquo;
                  </label>
                  {saConfig.portalSpreadsheetUrl && (
                    <a
                      href={saConfig.portalSpreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
                    >
                      <span>Buka Sheet</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={saConfig.portalSpreadsheetUrl || ''}
                    onChange={(e) =>
                      setSaConfig({ ...saConfig, portalSpreadsheetUrl: e.target.value })
                    }
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={portalPullBusy || syncingAll}
                    onClick={() => handlePullPortalCsv(true)}
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>{portalPullBusy ? 'Menarik...' : 'Tarik & Sinkronkan'}</span>
                  </button>
                </div>
                {portalPullMessage && (
                  <p
                    className={`text-[11px] font-medium ${
                      portalPullMessage.ok ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {portalPullMessage.text}
                  </p>
                )}
                <p className="text-[11px] text-slate-500">
                  Pastikan di Google Sheets tombol <strong>Bagikan</strong> diset <strong>Siapa saja yang memiliki link &rarr; Pelihat</strong> agar web dapat menarik tab <code className="font-mono">Schools</code> otomatis.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nama Pengelola</label>
                    <input
                      type="text"
                      value={saConfig.namaPengelola}
                      onChange={(e) => setSaConfig({ ...saConfig, namaPengelola: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Wilayah / Naungan</label>
                    <input
                      type="text"
                      value={saConfig.wilayahKerja}
                      onChange={(e) => setSaConfig({ ...saConfig, wilayahKerja: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Username Super Admin</label>
                    <input
                      type="text"
                      value={saConfig.adminUsername}
                      onChange={(e) => setSaConfig({ ...saConfig, adminUsername: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kapasitas Maks. Sekolah</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={saConfig.maxSchools}
                      onChange={(e) =>
                        setSaConfig({ ...saConfig, maxSchools: Number(e.target.value) || 50 })
                      }
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs tabular-nums focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Simpan Pengaturan
                </button>
              </div>
            </form>

            {/* Change Super Admin Password + Master GAS Setup */}
            <div className="space-y-6">
              {/* Master Apps Script (/exec) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <PlugZap className="w-4 h-4 text-indigo-600" />
                      <h2 className="text-sm font-bold text-slate-900">
                        Master Apps Script (/exec) &mdash; Kontrol 2 Arah
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Pasang skrip Master di spreadsheet <strong>Portal Bosmart</strong> agar verifikasi login berjalan di server Google &amp; password tab <code className="font-mono">Super Admin</code> dapat diubah langsung dari aplikasi.
                    </p>
                  </div>
                  {saConfig.masterGasUrl?.trim().startsWith('http') && (
                    <span className="shrink-0 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                      URL Terpasang
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <label className="block font-semibold text-slate-700">
                    URL Web App Master Apps Script (<code className="font-mono">/exec</code>)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={saConfig.masterGasUrl || ''}
                      onChange={(e) =>
                        setSaConfig({ ...saConfig, masterGasUrl: e.target.value })
                      }
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={masterTestBusy}
                      onClick={handleTestAndSaveMasterGas}
                      className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${masterTestBusy ? 'animate-spin' : ''}`} />
                      <span>{masterTestBusy ? 'Menguji...' : 'Tes & Simpan'}</span>
                    </button>
                  </div>
                  {masterTestMessage && (
                    <p
                      className={`text-[11px] font-medium ${
                        masterTestMessage.ok ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {masterTestMessage.text}
                    </p>
                  )}
                </div>

                {saConfig.masterGasUrl?.trim().startsWith('http') && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={masterSyncBusy}
                      onClick={handlePullFromMasterGas}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Tarik Sekolah via Master GAS
                    </button>
                    <button
                      type="button"
                      disabled={masterSyncBusy}
                      onClick={handlePushToMasterGas}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Simpan Daftar Sekolah ke Sheet
                    </button>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMasterCode((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{showMasterCode ? 'Sembunyikan Kode Master Code.gs' : 'Lihat Kode Master Code.gs'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyMasterCode}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedMasterCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMasterCode ? 'Tersalin!' : 'Salin Kode Code.gs'}</span>
                    </button>
                  </div>

                  <ol className="text-[11px] text-slate-600 list-decimal pl-4 space-y-1">
                    <li>Buka spreadsheet <strong>Portal Bosmart</strong> &rarr; menu <strong>Ekstensi &rarr; Apps Script</strong>.</li>
                    <li>Hapus kode bawaan di <code className="font-mono">Code.gs</code>, lalu tempel kode Master di bawah ini.</li>
                    <li>Klik <strong>Deploy &rarr; New deployment</strong> &rarr; Type: <strong>Web app</strong> &rarr; Execute as: <strong>Me</strong> &rarr; Who has access: <strong>Anyone</strong>.</li>
                    <li>Salin URL <code className="font-mono">/exec</code> yang muncul, lalu tempel pada kolom URL di atas dan klik <strong>Tes &amp; Simpan</strong>.</li>
                  </ol>

                  {showMasterCode && (
                    <pre className="bg-slate-950 text-slate-100 rounded-xl p-3.5 text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
                      {MASTER_GAS_CODE_TEMPLATE}
                    </pre>
                  )}
                </div>
              </div>

              {/* Change Super Admin Password */}
              <form
                onSubmit={handleChangePassword}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-indigo-600" />
                    <h2 className="text-sm font-bold text-slate-900">Keamanan Password Super Admin</h2>
                  </div>
                  {saConfig.masterGasUrl?.trim().startsWith('http') ? (
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                      Mode 2-Arah Aktif
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                      Read-Only Portal CSV
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Login operator sekolah langsung memverifikasi akun di Google Sheets masing-masing
                  sekolah, sedangkan Superuser mengelola daftar sekolah, link GAS, dan status kunci
                  dari Portal Bosmart.
                  {saConfig.masterGasUrl?.trim().startsWith('http')
                    ? ' Mode 2-arah Master Apps Script aktif.'
                    : ''}
                </p>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Password Lama</label>
                    <input
                      type="password"
                      required
                      value={passLama}
                      onChange={(e) => setPassLama(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Password Baru</label>
                    <input
                      type="password"
                      required
                      value={passBaru}
                      onChange={(e) => setPassBaru(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Konfirmasi Password Baru</label>
                    <input
                      type="password"
                      required
                      value={passKonfirmasi}
                      onChange={(e) => setPassKonfirmasi(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingPass}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  {savingPass ? 'Menyimpan...' : 'Perbarui Password Super Admin'}
                </button>
              </form>

              {/* Reset Pengaturan Browser (Factory Reset) */}
              <div className="bg-white border border-rose-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-rose-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Reset Pengaturan Browser (Factory Reset)
                  </h2>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Menghapus seluruh daftar sekolah lokal, link GScript tersimpan, KOP surat, cache
                  BKU/RAPBS, dan password Superuser di browser ini. Data asli di Google Sheets
                  tidak terhapus.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmBrowserResetStep(1)}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Pengaturan Browser</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      <SchoolFormModal
        isOpen={formModalOpen}
        initialSchool={editingSchool}
        suggestedId={suggestedId}
        onClose={() => {
          setFormModalOpen(false);
          setEditingSchool(null);
        }}
        onSave={handleSaveSchool}
      />

      <ConfirmModal
        isOpen={deleteTarget !== null}
        title="Hapus Sekolah dari Kontroler?"
        description={
          deleteTarget
            ? `${deleteTarget.namaSekolah} (${deleteTarget.id}) akan dihapus dari daftar kontroler. Data di Google Sheets sekolah tetap aman.`
            : ''
        }
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmModal
        isOpen={confirmBrowserResetStep > 0}
        title={
          confirmBrowserResetStep === 1
            ? 'Reset Pengaturan Browser?'
            : 'Konfirmasi Akhir Reset Browser'
        }
        description={
          confirmBrowserResetStep === 1
            ? 'Semua pengaturan lokal Superuser, daftar sekolah, link GScript tersimpan, KOP, dan cache BKU pada browser ini akan dihapus dan dikembalikan ke awal. Data Google Sheets tetap aman. Lanjutkan?'
            : 'Anda yakin 100%? Setelah direset, Anda akan keluar dari aplikasi dan perlu masuk ulang dengan kredensial awal (bosmart2026) atau menarik ulang daftar sekolah.'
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
          resetBosmartBrowserStorage();
          onLogout();
        }}
      />
    </div>
  );
};
