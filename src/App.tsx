import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  FileText,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AuthRole,
  BkuRecord,
  GasConfig,
  IdentitasSekolah,
  ManagedSchool,
  MenuMakan,
  PtkRecord,
  RapbsRow,
  RegisterBulananData,
  ShopProfile,
  SignaturesConfig,
  SummaryBku,
  ToastMessage,
} from './types/bosmart';
import {
  ambilIdentitasDariSheets,
  fetchSheetExternalUrl,
  gantiPasswordSekolah,
  getDaftarPtkFromSheets,
  getDataFromSpreadsheetWithStatus,
  getDataRegisterBulanan,
  getDatabaseToko,
  getGasConfig,
  getMenuMakan,
  getRapbsLocal,
  getSummaryCustomBKU,
  kosongkanBKU,
  saveAllDataToSpreadsheet,
  saveGasConfig,
  simpanIdentitasKeSheets,
  simpanMenuMakan,
  simpanPengaturanToko,
  simpanPtkKeSheets,
  simpanRapbsKeSheets,
  verifikasiLoginSekolah,
} from './services/gasApi';
import {
  activateSchoolContext,
  getManagedSchools,
  isBosmartSchoolAiAutofillEnabled,
  isBosmartSchoolLocked,
  pullPortalSettingsFromCsv,
  syncFromPortalSpreadsheet,
  verifikasiLoginSuperAdmin,
} from './services/superAdminApi';
import { calculateSummaryFromBku } from './utils/calculations';
import { parseExcelNumber } from './utils/formatters';
import { registerPrintPreviewHandler } from './utils/printTemplates';
import { DEFAULT_SIGNATURE_SCALE, loadSignatures, saveSignatures } from './utils/signatures';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar } from './components/Sidebar';
import { SummaryCards } from './components/SummaryCards';
import { BkuTable } from './components/BkuTable';
import { GasConnectionModal } from './components/GasConnectionModal';
import { PrintPreviewModal } from './components/PrintPreviewModal';
import { DashboardLoader } from './components/DashboardLoader';
import { AiDocumentModal } from './components/AiDocumentModal';
import { HonorSlipModal } from './components/HonorSlipModal';
import { SignaturesModal } from './components/SignaturesModal';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import {
  ComponentUsageModal,
  DataEnrichmentModal,
  ReconciliationModal,
  TaxRecapModal,
} from './components/AnalyticsModals';
import {
  ChangePasswordModal,
  ConfirmModal,
  IdentitasSekolahModal,
  MenuMakanModal,
  PrintLpjSelectionModal,
  RapatModal,
  RegisterMonthModal,
  ShopProfileModal,
  SppdModal,
  TransactionModal,
} from './components/Modals';

const DEFAULT_IDENTITAS: IdentitasSekolah = {
  namaSekolah: 'SD Negeri 2 Rajamandalawetan',
  namaKepsek: 'Yuniarti, S.Pd.',
  nipKepsek: '',
  skKepsek: '',
  namaBendahara: 'Bendahara BOSP',
  nipBendahara: '',
  skBendahara: '',
  namaPbj: 'Pelaksana PBJ',
  nipPbj: '',
};

function clearBosmartSessionStorage() {
  localStorage.removeItem('bosmart_auth');
  localStorage.removeItem('bosmart_role');
  localStorage.removeItem('bosmart_sa_impersonate');
  sessionStorage.removeItem('bosmart_auth');
  sessionStorage.removeItem('bosmart_role');
  sessionStorage.removeItem('bosmart_sa_impersonate');
  sessionStorage.removeItem('bosmart_last_activity');
  sessionStorage.removeItem('bosmart_logged_in_data');
}

function isSuperuserRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (cleanPath === '/superuser') return true;
  if (window.location.hash.toLowerCase() === '#superuser') return true;
  const params = new URLSearchParams(window.location.search);
  return params.get('portal')?.toLowerCase() === 'superuser';
}

export default function App() {
  const [isSuperuserPortal, setIsSuperuserPortal] = useState<boolean>(() => isSuperuserRoute());
  useEffect(() => {
    const syncRoute = () => setIsSuperuserPortal(isSuperuserRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);
  const [gasConfig, setGasConfig] = useState<GasConfig>(() => getGasConfig());
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    const authed =
      localStorage.getItem('bosmart_auth') === 'true' ||
      sessionStorage.getItem('bosmart_auth') === 'true';
    if (!authed) return false;

    const role =
      (localStorage.getItem('bosmart_role') || sessionStorage.getItem('bosmart_role')) ===
      'superadmin'
        ? 'superadmin'
        : 'school';
    const impersonating =
      localStorage.getItem('bosmart_sa_impersonate') === 'true' ||
      sessionStorage.getItem('bosmart_sa_impersonate') === 'true';
    const cfg = getGasConfig();
    if (role === 'school' && !impersonating && isBosmartSchoolLocked(cfg.schoolId)) {
      clearBosmartSessionStorage();
      return false;
    }
    return true;
  });
  const [authRole, setAuthRole] = useState<AuthRole>(() =>
    (localStorage.getItem('bosmart_role') || sessionStorage.getItem('bosmart_role')) ===
    'superadmin'
      ? 'superadmin'
      : 'school'
  );
  const [isSuperAdminViewingSchool, setIsSuperAdminViewingSchool] = useState(
    () =>
      localStorage.getItem('bosmart_sa_impersonate') === 'true' ||
      sessionStorage.getItem('bosmart_sa_impersonate') === 'true'
  );
  const [showGasModal, setShowGasModal] = useState(false);

  const [records, setRecords] = useState<BkuRecord[]>([]);
  const [summary, setSummary] = useState<SummaryBku>({ penerimaan: 0, pengeluaran: 0, saldo: 0 });
  const [tokoList, setTokoList] = useState<ShopProfile[]>([]);
  const [identitas, setIdentitas] = useState<IdentitasSekolah>(DEFAULT_IDENTITAS);
  const [ptkList, setPtkList] = useState<PtkRecord[]>([]);
  const [menuMakan, setMenuMakan] = useState<MenuMakan | null>(null);
  const [rapbsRows, setRapbsRows] = useState<RapbsRow[]>([]);
  const [customKopHtml, setCustomKopHtml] = useState(
    () => localStorage.getItem('kwitansi_custom_kop') || ''
  );
  const [signatures, setSignatures] = useState<SignaturesConfig>(() =>
    loadSignatures(getGasConfig().schoolId)
  );

  useEffect(() => {
    setSignatures(loadSignatures(gasConfig.schoolId));
  }, [gasConfig.schoolId]);

  const [tableLoading, setTableLoading] = useState(false);
  const [showDashboardLoader, setShowDashboardLoader] = useState(() => {
    const authed =
      localStorage.getItem('bosmart_auth') === 'true' ||
      sessionStorage.getItem('bosmart_auth') === 'true';
    const role = localStorage.getItem('bosmart_role') || sessionStorage.getItem('bosmart_role');
    const impersonating =
      localStorage.getItem('bosmart_sa_impersonate') === 'true' ||
      sessionStorage.getItem('bosmart_sa_impersonate') === 'true';
    return authed && (role !== 'superadmin' || impersonating);
  });
  const isInitialBootRef = useRef(true);
  const [gasSyncError, setGasSyncError] = useState<string | null>(null);
  const [globalOverlay, setGlobalOverlay] = useState<{ title: string; desc: string } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const printDropdownRef = useRef<HTMLDivElement | null>(null);

  const [showLpjModal, setShowLpjModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showMenuMakanModal, setShowMenuMakanModal] = useState(false);
  const [showIdentitasModal, setShowIdentitasModal] = useState(false);
  const [showSignaturesModal, setShowSignaturesModal] = useState(false);
  const [showSppdModal, setShowSppdModal] = useState(false);
  const [showRapatModal, setShowRapatModal] = useState(false);
  const [showHonorModal, setShowHonorModal] = useState(false);
  const [showAiDocModal, setShowAiDocModal] = useState(false);
  const [showChangePassModal, setShowChangePassModal] = useState(false);
  const [registerMode, setRegisterMode] = useState<'register' | 'pemeriksaan' | null>(null);
  const [activeSchoolAiEnabled, setActiveSchoolAiEnabled] = useState<boolean>(() =>
    isBosmartSchoolAiAutofillEnabled(getGasConfig().schoolId)
  );

  // Analytics modals
  const [showRekonModal, setShowRekonModal] = useState(false);
  const [showTaxModal, setShowTaxModal] = useState(false);
  const [showUsageModal, setShowUsageModal] = useState(false);
  const [showEnrichmentModal, setShowEnrichmentModal] = useState(false);
  const [rekonUrl, setRekonUrl] = useState('');
  const [taxUrl, setTaxUrl] = useState('');
  const [usageUrl, setUsageUrl] = useState('');
  const [printPreview, setPrintPreview] = useState<{ html: string; title?: string } | null>(null);

  useEffect(() => {
    registerPrintPreviewHandler((html, title) => {
      setPrintPreview({ html, title });
    });
    return () => registerPrintPreviewHandler(null);
  }, []);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const loadWorkspaceData = useCallback(
    async (showSyncToast = false) => {
      const isInitialBoot = isInitialBootRef.current;
      const bootStartedAt = Date.now();
      setTableLoading(true);
      setGasSyncError(null);
      try {
        // Phase 1: Critical dashboard data (load summary from Database BR12:BR14 in parallel)
        const [bkuRes, idData, rapbsData, serverSummary] = await Promise.all([
          getDataFromSpreadsheetWithStatus(),
          ambilIdentitasDariSheets(gasConfig.schoolId),
          getRapbsLocal(),
          getSummaryCustomBKU([]).catch(() => null),
        ]);
        setRecords(bkuRes.records);
        setIdentitas(idData);
        setRapbsRows(rapbsData);
        const hasServerSummary =
          serverSummary !== null &&
          (serverSummary.penerimaan !== 0 ||
            serverSummary.pengeluaran !== 0 ||
            serverSummary.saldo !== 0 ||
            bkuRes.records.length === 0);
        setSummary(hasServerSummary ? serverSummary : calculateSummaryFromBku(bkuRes.records));

        if (bkuRes.gasError) {
          setGasSyncError(bkuRes.gasError);
          notify(bkuRes.gasError, 'error');
        } else if (showSyncToast) {
          notify(
            bkuRes.source === 'gas'
              ? `Berhasil memuat ${bkuRes.records.length} transaksi dari Database.`
              : `Memuat ${bkuRes.records.length} transaksi dari penyimpanan lokal.`,
            bkuRes.source === 'gas' ? 'success' : 'info'
          );
        }

        // Phase 2: Non-blocking background hydration for modals
        void Promise.all([
          getDatabaseToko().then(setTokoList).catch(() => {}),
          getDaftarPtkFromSheets().then(setPtkList).catch(() => {}),
          getMenuMakan().then(setMenuMakan).catch(() => {}),
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat data workspace.';
        setGasSyncError(msg);
        notify(msg, 'error');
      } finally {
        setTableLoading(false);
        if (isInitialBoot) {
          const elapsed = Date.now() - bootStartedAt;
          const remaining = Math.max(0, 250 - elapsed);
          window.setTimeout(() => {
            isInitialBootRef.current = false;
            setShowDashboardLoader(false);
          }, remaining);
        }
      }
    },
    [gasConfig.schoolId, notify]
  );

  const inSchoolWorkspace =
    isAuthenticated && (authRole === 'school' || isSuperAdminViewingSchool);

  useEffect(() => {
    if (!inSchoolWorkspace) return;
    void pullPortalSettingsFromCsv(undefined, { forcePrintSettings: true }).catch(() => {});
  }, [inSchoolWorkspace]);

  useEffect(() => {
    if (!showShopModal) return;
    void getDatabaseToko().then(setTokoList).catch(() => {});
  }, [showShopModal]);

  useEffect(() => {
    const enforceLockAndAi = () => {
      setActiveSchoolAiEnabled(isBosmartSchoolAiAutofillEnabled(gasConfig.schoolId));
      if (
        isAuthenticated &&
        authRole === 'school' &&
        !isSuperAdminViewingSchool &&
        isBosmartSchoolLocked(gasConfig.schoolId)
      ) {
        clearBosmartSessionStorage();
        setIsAuthenticated(false);
        setShowDashboardLoader(false);
        notify('Akses sekolah ini sedang dikunci permanen oleh Superuser.', 'error');
      }
    };
    enforceLockAndAi();
    window.addEventListener('bosmart-schools-updated', enforceLockAndAi);
    window.addEventListener('storage', enforceLockAndAi);
    return () => {
      window.removeEventListener('bosmart-schools-updated', enforceLockAndAi);
      window.removeEventListener('storage', enforceLockAndAi);
    };
  }, [isAuthenticated, authRole, isSuperAdminViewingSchool, gasConfig.schoolId, notify]);

  useEffect(() => {
    if (inSchoolWorkspace) {
      loadWorkspaceData(false);
      // Tarik status terbaru (kunci & izin Isi Otomatis AI) dari Portal Bosmart di latar belakang
      void syncFromPortalSpreadsheet().catch(() => {});
    }
  }, [inSchoolWorkspace, loadWorkspaceData]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (printDropdownRef.current && !printDropdownRef.current.contains(e.target as Node)) {
        setShowPrintMenu(false);
      }
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  const handleLogin = async (
    username: string,
    password: string,
    role: AuthRole,
    selectedSchool?: ManagedSchool
  ): Promise<{ ok: boolean; error?: string }> => {
    if (role === 'superadmin') {
      const validSa = await verifikasiLoginSuperAdmin(username, password);
      if (validSa) {
        localStorage.setItem('bosmart_auth', 'true');
        localStorage.setItem('bosmart_role', 'superadmin');
        localStorage.removeItem('bosmart_sa_impersonate');
        setAuthRole('superadmin');
        setIsSuperAdminViewingSchool(false);
        setShowDashboardLoader(false);
        setIsAuthenticated(true);
        notify('Berhasil masuk ke Kontroler Superuser.', 'success');
      }
      return { ok: validSa };
    }

    const targetSchool =
      selectedSchool || getManagedSchools().find((s) => s.id === gasConfig.schoolId) || getManagedSchools()[0];

    if (!targetSchool) {
      return { ok: false, error: 'Sekolah tidak ditemukan di database.' };
    }
    if (targetSchool.status === 'locked') {
      return {
        ok: false,
        error: 'Akses sekolah ini sedang dinonaktifkan sementara. Hubungi administrator.',
      };
    }

    activateSchoolContext(targetSchool);
    setGasConfig(getGasConfig());

    const ok = await verifikasiLoginSekolah(username.trim(), password.trim());
    if (!ok) {
      return {
        ok: false,
        error: 'Username atau password tidak sesuai dengan data di Database sekolah.',
      };
    }

    localStorage.setItem('bosmart_auth', 'true');
    localStorage.setItem('bosmart_role', 'school');
    localStorage.removeItem('bosmart_sa_impersonate');
    setAuthRole('school');
    setIsSuperAdminViewingSchool(false);
    isInitialBootRef.current = true;
    setShowDashboardLoader(true);
    setIsAuthenticated(true);
    notify('Login berhasil! Menyiapkan data BOSP...', 'success');
    return { ok: true };
  };

  const handleLogout = () => {
    clearBosmartSessionStorage();
    isInitialBootRef.current = true;
    setShowDashboardLoader(false);
    setIsSuperAdminViewingSchool(false);
    setAuthRole('school');
    setIsAuthenticated(false);
    notify('Anda telah keluar dari aplikasi.', 'info');
  };

  const handleEnterSchoolDashboard = (school: ManagedSchool) => {
    activateSchoolContext(school);
    setGasConfig(getGasConfig());
    localStorage.setItem('bosmart_sa_impersonate', 'true');
    isInitialBootRef.current = true;
    setShowDashboardLoader(true);
    setIsSuperAdminViewingSchool(true);
    notify(`Membuka dasbor ${school.namaSekolah}...`, 'info');
  };

  const handleReturnToSuperAdmin = () => {
    localStorage.removeItem('bosmart_sa_impersonate');
    setIsSuperAdminViewingSchool(false);
    setShowDashboardLoader(false);
    setGasSyncError(null);
    notify('Kembali ke Kontroler Superuser.', 'info');
  };

  const handleSaveGasConfig = (newCfg: GasConfig) => {
    saveGasConfig(newCfg);
    setGasConfig(newCfg);
    notify('Pengaturan koneksi Database disimpan.', 'success');
    if (isAuthenticated) {
      setTimeout(() => {
        loadWorkspaceData(true);
      }, 50);
    }
  };

  const syncRecords = async (nextRecords: BkuRecord[], overlayTitle = 'Menyimpan Data') => {
    setGlobalOverlay({
      title: overlayTitle,
      desc: 'Memperbarui saldo dan menyinkronkan data...',
    });
    try {
      const normalized = await saveAllDataToSpreadsheet(nextRecords);
      setRecords(normalized);
      const freshSummary = await getSummaryCustomBKU(normalized);
      setSummary(freshSummary);
      notify('Data BKU berhasil diperbarui!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan data.', 'error');
    } finally {
      setGlobalOverlay(null);
    }
  };

  const handleSaveTransaction = async (record: BkuRecord) => {
    const updated = [...records];
    if (editingIndex !== null) {
      updated[editingIndex] = record;
    } else {
      updated.push(record);
    }
    setTxModalOpen(false);
    setEditingIndex(null);
    await syncRecords(updated, 'Menyimpan Transaksi');
  };

  const handleConfirmDelete = async () => {
    if (deleteIndex === null) return;
    const updated = records.filter((_, i) => i !== deleteIndex);
    setDeleteIndex(null);
    await syncRecords(updated, 'Menghapus Transaksi');
  };

  const handleConfirmClearAll = async () => {
    setConfirmClearAll(false);
    setGlobalOverlay({
      title: 'Mengosongkan Data BKU',
      desc: 'Menghapus seluruh baris transaksi BKU...',
    });
    try {
      await kosongkanBKU();
      setRecords([]);
      setSummary({ penerimaan: 0, pengeluaran: 0, saldo: 0 });
      setGasSyncError(null);
      notify('Seluruh data BKU dan cache lokal BKU berhasil dikosongkan.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengosongkan BKU.', 'error');
    } finally {
      setGlobalOverlay(null);
    }
  };

  const handleImportBku = (file: File) => {
    setGlobalOverlay({
      title: 'Mengimpor BKU Excel',
      desc: 'Membaca baris transaksi dan menghitung saldo berjalan...',
    });
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

        if (!json.length) {
          setGlobalOverlay(null);
          notify('File Excel BKU kosong.', 'error');
          return;
        }

        const imported: BkuRecord[] = [];
        json.forEach((row) => {
          const pick = (keys: string[]) => {
            for (const k of keys) {
              if (row[k] !== undefined && row[k] !== '') return row[k];
            }
            return '';
          };

          const noBukti = String(pick(['NO. BUKTI', 'no_bukti', 'No. Bukti', 'NO BUKTI'])).trim();
          const tanggal = String(pick(['TANGGAL', 'tanggal', 'Tanggal'])).trim();
          const kodeKegiatan = String(
            pick(['KODE KEGIATAN', 'kode_kegiatan', 'Kode Kegiatan'])
          ).trim();
          const kodeRekening = String(
            pick(['KODE REKENING', 'kode_rekening', 'Kode Rekening'])
          ).trim();
          const uraian = String(pick(['URAIAN', 'uraian', 'Uraian'])).trim();
          const penerimaan = parseExcelNumber(pick(['PENERIMAAN', 'penerimaan', 'Penerimaan']));
          const pengeluaran = parseExcelNumber(
            pick(['PENGELUARAN', 'pengeluaran', 'Pengeluaran'])
          );

          if (!tanggal && !noBukti && !uraian && penerimaan === 0 && pengeluaran === 0) return;

          imported.push({
            tanggal,
            kode_kegiatan: kodeKegiatan,
            kode_rekening: kodeRekening,
            no_bukti: noBukti,
            uraian,
            penerimaan,
            pengeluaran,
            saldo: 0,
          });
        });

        await syncRecords(imported, 'Menyimpan Hasil Impor BKU');
      } catch {
        setGlobalOverlay(null);
        notify('Gagal membaca struktur file Excel BKU.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImportRapbs = (file: File) => {
    setGlobalOverlay({
      title: 'Mengimpor RAPBS',
      desc: 'Memetakan komponen anggaran (BU-CF)...',
    });
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const sheetData = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: 0 });

        if (sheetData.length <= 1) {
          setGlobalOverlay(null);
          notify('File Excel RAPBS kosong atau hanya berisi header.', 'error');
          return;
        }

        const mapped: RapbsRow[] = [];
        for (let i = 1; i < sheetData.length; i++) {
          const row = sheetData[i];
          if (!row || row.length === 0) continue;
          mapped.push({
            bu: (row[0] as number | string) ?? 0,
            bv: (row[1] as number | string) ?? 0,
            bw: (row[2] as number | string) ?? 0,
            bx: (row[3] as number | string) ?? 0,
            by: (row[4] as number | string) ?? 0,
            bz: (row[5] as number | string) ?? 0,
            ca: (row[6] as number | string) ?? 0,
            cb: (row[7] as number | string) ?? 0,
            cc: (row[8] as number | string) ?? 0,
            cd: (row[9] as number | string) ?? 0,
            ce: (row[10] as number | string) ?? 0,
            cf: (row[11] as number | string) ?? 0,
          });
        }

        const res = await simpanRapbsKeSheets(mapped);
        setRapbsRows(mapped);
        setGlobalOverlay(null);
        notify(res.message, res.success ? 'success' : 'error');
      } catch {
        setGlobalOverlay(null);
        notify('Gagal memproses file Excel RAPBS.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImportPtk = (file: File) => {
    setGlobalOverlay({
      title: 'Mengimpor Daftar PTK',
      desc: 'Membaca data guru dan tenaga kependidikan...',
    });
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const sheetData = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

        if (sheetData.length <= 1) {
          setGlobalOverlay(null);
          notify('File Excel PTK kosong atau hanya berisi header.', 'error');
          return;
        }

        const mapped: PtkRecord[] = [];
        for (let i = 1; i < sheetData.length; i++) {
          const row = sheetData[i];
          if (!row || row.every((c) => c === '' || c === null)) continue;
          mapped.push({
            nama: row[0] ? String(row[0]).trim() : '',
            nip: row[1] ? String(row[1]).trim() : '-',
            jabatan: row[2] ? String(row[2]).trim() : '',
          });
        }

        const res = await simpanPtkKeSheets(mapped);
        setPtkList(mapped);
        setGlobalOverlay(null);
        notify(res.message, res.success ? 'success' : 'error');
      } catch {
        setGlobalOverlay(null);
        notify('Gagal memproses file Excel PTK.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleUploadKop = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = String(ev.target?.result || '');
      const htmlKop = `<img src="${base64}" style="width: 100%; height: auto; display: block; margin: 0 auto;" alt="KOP Surat Dinas">`;
      localStorage.setItem('kwitansi_custom_kop', htmlKop);
      setCustomKopHtml(htmlKop);
      notify('KOP Sekolah berhasil dimuat untuk dokumen cetak!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const openRekonsiliasi = async () => {
    setShowRekonModal(true);
    const url = await fetchSheetExternalUrl('rekonsiliasi');
    setRekonUrl(url);
  };

  const openTaxRecap = async () => {
    setShowTaxModal(true);
    const url = await fetchSheetExternalUrl('rekapPajak');
    setTaxUrl(url);
  };

  const openComponentUsage = async () => {
    setShowUsageModal(true);
    const url = await fetchSheetExternalUrl('komponenPenggunaan');
    setUsageUrl(url);
  };

  const handleFetchRegister = useCallback(
    (bulan: string, customBank?: number): Promise<RegisterBulananData> => {
      return getDataRegisterBulanan(gasConfig.schoolId, bulan, records, identitas, customBank);
    },
    [gasConfig.schoolId, records, identitas]
  );

  const isGasConnected = Boolean(
    gasConfig.gasApiUrl && gasConfig.gasApiUrl.trim().startsWith('http')
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {!isAuthenticated || (isSuperuserPortal && authRole !== 'superadmin') ? (
        <LoginScreen
          portalMode={isSuperuserPortal ? 'superadmin' : 'school'}
          onLogin={handleLogin}
        />
      ) : authRole === 'superadmin' && !isSuperAdminViewingSchool ? (
        <SuperAdminDashboard
          onEnterSchoolDashboard={handleEnterSchoolDashboard}
          onLogout={handleLogout}
          onNotify={notify}
        />
      ) : (
        <div className="flex flex-col lg:flex-row min-h-screen w-full overflow-x-clip">
          <Sidebar
            schoolName={identitas.namaSekolah}
            onImportBku={handleImportBku}
            onImportRapbs={handleImportRapbs}
            onImportPtk={handleImportPtk}
            onUploadKop={handleUploadKop}
            onOpenRekonsiliasi={openRekonsiliasi}
            onOpenTaxRecap={openTaxRecap}
            onOpenComponentUsage={openComponentUsage}
            onOpenDataEnrichment={() => setShowEnrichmentModal(true)}
            onOpenShopProfile={() => setShowShopModal(true)}
            onOpenMenuMakan={() => setShowMenuMakanModal(true)}
            onOpenIdentitas={() => setShowIdentitasModal(true)}
            onOpenSignatures={() => setShowSignaturesModal(true)}
            onOpenChangePassword={() => setShowChangePassModal(true)}
            onLogout={handleLogout}
          />

          <main className="flex-1 min-w-0 p-4 sm:p-5 lg:p-6 xl:p-8 max-w-7xl w-full mx-auto space-y-5 sm:space-y-6">
            {isSuperAdminViewingSchool && (
              <div className="bg-indigo-50 border border-indigo-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-indigo-950 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <p className="truncate">
                    <span className="font-bold">Mode Superuser</span> &middot; Memantau{' '}
                    <span className="font-semibold">{identitas.namaSekolah}</span> (
                    <span className="font-mono">{gasConfig.schoolId}</span>)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReturnToSuperAdmin}
                  className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Superuser</span>
                </button>
              </div>
            )}

            <SummaryCards summary={summary} loading={tableLoading} />

            {gasSyncError && isGasConnected && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900 space-y-1">
                    <p className="font-bold">Data Database gagal ditarik ke web</p>
                    <p className="text-amber-800 leading-relaxed">{gasSyncError}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadWorkspaceData(true)}
                    className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                  {isSuperAdminViewingSchool && (
                    <button
                      type="button"
                      onClick={() => setShowGasModal(true)}
                      className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cek Koneksi
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Toolbar Header */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-bold text-slate-900 text-sm">Daftar Transaksi BKU</h2>
                <p className="text-xs text-slate-500 truncate">
                  {identitas.namaSekolah} · Tahun Anggaran {new Date().getFullYear()}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap min-w-0">
                {isGasConnected && (
                  <button
                    type="button"
                    disabled={tableLoading}
                    onClick={() => loadWorkspaceData(true)}
                    className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${tableLoading ? 'animate-spin' : ''}`} />
                    <span>Sinkronkan Data</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRegisterMode('register')}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Register</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRegisterMode('pemeriksaan')}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Pemeriksaan Kas</span>
                </button>

                <div className="relative inline-block text-left" ref={printDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setShowPrintMenu((v) => !v)}
                    className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Cetak Dokumen</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  {showPrintMenu && (
                    <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPrintMenu(false);
                          setShowLpjModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Laporan Pertanggungjawaban</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPrintMenu(false);
                          setShowSppdModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Cetak SPPD</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPrintMenu(false);
                          setShowRapatModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Cetak Dokumen Rapat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPrintMenu(false);
                          setShowHonorModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <Banknote className="w-3.5 h-3.5 text-teal-600" />
                        <span>Daftar Honor / Slip Gaji</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowPrintMenu(false);
                          setShowAiDocModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 font-medium cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Dokumen Pendukung</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={records.length === 0}
                  onClick={() => setConfirmClearAll(true)}
                  className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-50 disabled:pointer-events-none text-slate-600 text-xs font-semibold rounded-xl inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Kosongkan</span>
                </button>
              </div>
            </div>

            <BkuTable
              records={records}
              loading={tableLoading}
              onAdd={() => {
                setEditingIndex(null);
                setTxModalOpen(true);
              }}
              onEdit={(idx) => {
                setEditingIndex(idx);
                setTxModalOpen(true);
              }}
              onDelete={(idx) => setDeleteIndex(idx)}
            />
          </main>
        </div>
      )}

      {/* MODALS */}
      <GasConnectionModal
        isOpen={showGasModal}
        config={gasConfig}
        onClose={() => setShowGasModal(false)}
        onSave={handleSaveGasConfig}
      />

      <TransactionModal
        isOpen={txModalOpen}
        initialRecord={editingIndex !== null ? records[editingIndex] : null}
        onClose={() => {
          setTxModalOpen(false);
          setEditingIndex(null);
        }}
        onSave={handleSaveTransaction}
      />

      <ConfirmModal
        isOpen={deleteIndex !== null}
        title="Hapus Transaksi?"
        description="Data transaksi yang dihapus akan langsung memperbarui saldo BKU."
        confirmLabel="Hapus"
        onCancel={() => setDeleteIndex(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmModal
        isOpen={confirmClearAll}
        title="Kosongkan Semua Data?"
        description="Seluruh baris transaksi BKU akan dihapus dari daftar aktif dan Database terhubung."
        confirmLabel="Kosongkan"
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={handleConfirmClearAll}
      />

      <PrintLpjSelectionModal
        isOpen={showLpjModal}
        records={records}
        tokoList={tokoList}
        identitas={identitas}
        customKopHtml={customKopHtml}
        signatures={signatures}
        onClose={() => setShowLpjModal(false)}
        onNotify={notify}
      />

      <ShopProfileModal
        isOpen={showShopModal}
        tokoList={tokoList}
        initialShop={
          tokoList[0] || {
            nama_toko: '',
            logo_toko: '',
            alamat_toko: '',
            pemilik_toko: '',
            telepon_toko: '',
            no_rekening: '',
          }
        }
        ownerSignature={signatures.owner || ''}
        ownerSignatureScale={signatures.scales?.owner ?? DEFAULT_SIGNATURE_SCALE}
        onClose={() => setShowShopModal(false)}
        onSave={async (shop) => {
          const updated = await simpanPengaturanToko(shop);
          setTokoList(updated);
          notify('Profil toko berhasil disimpan!', 'success');
        }}
        onSaveOwnerSignature={(ownerDataUrl, ownerScale) => {
          const nextSig: SignaturesConfig = {
            ...signatures,
            owner: ownerDataUrl,
            scales: {
              kepsek: signatures.scales?.kepsek ?? DEFAULT_SIGNATURE_SCALE,
              bendahara: signatures.scales?.bendahara ?? DEFAULT_SIGNATURE_SCALE,
              pbj: signatures.scales?.pbj ?? DEFAULT_SIGNATURE_SCALE,
              owner: ownerScale,
            },
          };
          saveSignatures(nextSig, gasConfig.schoolId);
          setSignatures(nextSig);
        }}
        onNotify={notify}
      />

      <MenuMakanModal
        isOpen={showMenuMakanModal}
        initialMenu={menuMakan}
        spreadsheetUrl={
          getManagedSchools().find((s) => s.id === gasConfig.schoolId)?.spreadsheetUrl || ''
        }
        onClose={() => setShowMenuMakanModal(false)}
        onSave={async (menu) => {
          await simpanMenuMakan(menu);
          setMenuMakan(menu);
          notify('Menu makan berhasil disimpan!', 'success');
        }}
      />

      <IdentitasSekolahModal
        isOpen={showIdentitasModal}
        identitas={identitas}
        isSuperuser={isSuperAdminViewingSchool}
        onClose={() => setShowIdentitasModal(false)}
        onSave={async (nextId) => {
          await simpanIdentitasKeSheets(nextId);
          setIdentitas(nextId);
          notify('Identitas sekolah berhasil diperbarui!', 'success');
        }}
      />

      <SignaturesModal
        isOpen={showSignaturesModal}
        identitas={identitas}
        signatures={signatures}
        onClose={() => setShowSignaturesModal(false)}
        onSave={(nextSig) => {
          const merged: SignaturesConfig = {
            ...nextSig,
            owner: signatures.owner || '',
            scales: {
              kepsek: nextSig.scales?.kepsek ?? DEFAULT_SIGNATURE_SCALE,
              bendahara: nextSig.scales?.bendahara ?? DEFAULT_SIGNATURE_SCALE,
              pbj: nextSig.scales?.pbj ?? DEFAULT_SIGNATURE_SCALE,
              owner: signatures.scales?.owner ?? DEFAULT_SIGNATURE_SCALE,
            },
          };
          saveSignatures(merged, gasConfig.schoolId);
          setSignatures(merged);
          notify('Tanda tangan sekolah berhasil disimpan untuk dokumen cetak!', 'success');
        }}
        onNotify={notify}
      />

      <SppdModal
        isOpen={showSppdModal}
        ptkList={ptkList}
        identitas={identitas}
        customKopHtml={customKopHtml}
        signatures={signatures}
        onClose={() => setShowSppdModal(false)}
        onNotify={notify}
      />

      <RapatModal
        isOpen={showRapatModal}
        ptkList={ptkList}
        identitas={identitas}
        customKopHtml={customKopHtml}
        signatures={signatures}
        schoolId={gasConfig.schoolId}
        aiAutofillAllowed={activeSchoolAiEnabled}
        onRefreshPtk={async () => {
          const fresh = await getDaftarPtkFromSheets();
          setPtkList(fresh);
          return fresh;
        }}
        onClose={() => setShowRapatModal(false)}
        onNotify={notify}
      />

      <HonorSlipModal
        isOpen={showHonorModal}
        schoolId={gasConfig.schoolId}
        ptkList={ptkList}
        records={records}
        identitas={identitas}
        customKopHtml={customKopHtml}
        signatures={signatures}
        onClose={() => setShowHonorModal(false)}
        onNotify={notify}
      />

      <AiDocumentModal
        isOpen={showAiDocModal}
        schoolId={gasConfig.schoolId}
        ptkList={ptkList}
        identitas={identitas}
        customKopHtml={customKopHtml}
        signatures={signatures}
        aiAutofillAllowed={activeSchoolAiEnabled}
        onClose={() => setShowAiDocModal(false)}
        onNotify={notify}
      />

      <RegisterMonthModal
        mode={registerMode}
        signatures={signatures}
        onClose={() => setRegisterMode(null)}
        onFetchRegister={handleFetchRegister}
        onNotify={notify}
      />

      <ChangePasswordModal
        isOpen={showChangePassModal}
        onClose={() => setShowChangePassModal(false)}
        onSubmit={(lama, baru) => {
          const activeSchool = getManagedSchools().find((s) => s.id === gasConfig.schoolId);
          return gantiPasswordSekolah(gasConfig.schoolId, lama, baru, [
            activeSchool?.npsn || '',
            activeSchool?.username || '',
          ]);
        }}
        onNotify={notify}
      />

      <ReconciliationModal
        isOpen={showRekonModal}
        onClose={() => setShowRekonModal(false)}
        records={records}
        sheetUrl={rekonUrl}
        spreadsheetUrl={
          getManagedSchools().find((s) => s.id === gasConfig.schoolId)?.spreadsheetUrl || ''
        }
      />

      <TaxRecapModal
        isOpen={showTaxModal}
        onClose={() => setShowTaxModal(false)}
        records={records}
        sheetUrl={taxUrl}
        spreadsheetUrl={
          getManagedSchools().find((s) => s.id === gasConfig.schoolId)?.spreadsheetUrl || ''
        }
        identitas={identitas}
        signatures={signatures}
      />

      <ComponentUsageModal
        isOpen={showUsageModal}
        onClose={() => setShowUsageModal(false)}
        records={records}
        rapbsRows={rapbsRows}
        sheetUrl={usageUrl}
      />

      <DataEnrichmentModal
        isOpen={showEnrichmentModal}
        onClose={() => setShowEnrichmentModal(false)}
        spreadsheetUrl={
          getManagedSchools().find((s) => s.id === gasConfig.schoolId)?.spreadsheetUrl || ''
        }
      />

      <PrintPreviewModal
        html={printPreview?.html || null}
        title={printPreview?.title}
        onClose={() => setPrintPreview(null)}
      />

      <DashboardLoader
        isVisible={inSchoolWorkspace && showDashboardLoader}
        schoolName={identitas.namaSekolah}
      />

      {/* GLOBAL OVERLAY */}
      {globalOverlay && (
        <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 max-w-sm w-full text-center space-y-2">
            <div className="w-9 h-9 border-4 border-slate-200 border-t-indigo-600 rounded-full animate-spin mx-auto" />
            <h3 className="text-sm font-bold text-slate-900">{globalOverlay.title}</h3>
            <p className="text-xs text-slate-500">{globalOverlay.desc}</p>
          </div>
        </div>
      )}

      {/* TOASTS */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg border ${
              t.type === 'error'
                ? 'bg-rose-600 border-rose-500 text-white'
                : t.type === 'info'
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-emerald-600 border-emerald-500 text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
