import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardList,
  CloudUpload,
  FileDown,
  FileSpreadsheet,
  GitBranch,
  GraduationCap,
  Home,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  RotateCcw,
  School,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  AnalisisLockKey,
  AnalisisLocks,
  ArbGrafikProporsi,
  ArbSchool,
  ArbSnpChartData,
  ArbUserSession,
  MasterSekolahData,
} from '../types';
import { callArbGasApi, EMPTY_GRAFIK } from '../services/arbGasApi';
import {
  getArbSuperAdminConfig,
  getManagedArbSchools,
  getSchoolAnalisisLockState,
  isArbRaporUploadLocked,
  normalizeAnalisisLocks,
  saveManagedArbSchools,
  setRemoteArbRaporLockStatus,
  syncArbFromPortalSpreadsheet,
} from '../services/arbPortalApi';
import { ArbLogo } from './ArbLogo';
import { ArbPieChart } from './ArbPieChart';
import { ArbSnpChartSection } from './ArbSnpChartSection';
import {
  ArbChangePasswordModal,
  ArbConfirmDialog,
  ArbInfoDialog,
  ArbToast,
} from './ArbDialogs';
import { saveOfflineCredentialCache } from '../../utils/offlineBackup';
import {
  DownloadDokumenModal,
  InputDataSekolahModal,
  UploadPegawaiModal,
  UploadRaporModal,
} from './ArbDataModals';
import {
  IdentifikasiRaporModal,
  PenyusunanLkaModal,
  PetaBenahiModal,
} from './ArbPbdModals';
import {
  AnalisisBukuModal,
  AnalisisHonorModal,
  AnalisisLombaGugusModal,
  AnalisisSarprasModal,
  AnalisisWorkshopModal,
} from './ArbAnalisisModals';

interface ArbSchoolDashboardProps {
  session: ArbUserSession;
  school?: ArbSchool;
  onBackToSuperAdmin?: () => void;
  onLogout: () => void;
}

const formatRp = (val: number): string =>
  'Rp ' + Math.round(val || 0).toLocaleString('id-ID');

export const ArbSchoolDashboard: React.FC<ArbSchoolDashboardProps> = ({
  session,
  school,
  onBackToSuperAdmin,
  onLogout,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [analisisOpen, setAnalisisOpen] = useState(false);
  const [resetMenuOpen, setResetMenuOpen] = useState(false);

  const schoolStorageKey = `arb_school_dashboard_data_${school?.id || 'default'}`;
  const readCachedDashboard = () => {
    try {
      const cached = localStorage.getItem(schoolStorageKey);
      if (cached) {
        return JSON.parse(cached) as {
          namaSekolah?: string;
          grafik?: ArbGrafikProporsi;
          snpStats?: ArbSnpChartData | null;
          analisisLocks?: AnalisisLocks;
          analisisLockNote?: string;
          raporUploadLocked?: boolean;
        };
      }
    } catch {
      // ignore
    }
    return null;
  };

  const [namaSekolah, setNamaSekolah] = useState(() => {
    const parsed = readCachedDashboard();
    if (parsed?.namaSekolah) return parsed.namaSekolah;
    return school?.namaSekolah || school?.id || 'Aplikasi ARB & RKAS 2027';
  });
  const [grafik, setGrafik] = useState<ArbGrafikProporsi>(() => {
    const parsed = readCachedDashboard();
    if (parsed?.grafik) return parsed.grafik;
    return school?.grafik || EMPTY_GRAFIK;
  });
  const [snpStats, setSnpStats] = useState<ArbSnpChartData | null>(() => {
    const parsed = readCachedDashboard();
    return parsed?.snpStats || null;
  });
  const [snpUnsupported, setSnpUnsupported] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [kabupaten, setKabupaten] = useState('');
  const apiOptions = useMemo(
    () => ({
      gasApiUrl: school?.gasApiUrl,
      forceDemo: Boolean(session.isDemo),
    }),
    [school?.gasApiUrl, session.isDemo]
  );

  const namaSekolahRef = useRef(namaSekolah);
  const grafikRef = useRef(grafik);
  const snpStatsRef = useRef(snpStats);
  const syncSeqRef = useRef(0);
  const syncAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    namaSekolahRef.current = namaSekolah;
  }, [namaSekolah]);

  useEffect(() => {
    grafikRef.current = grafik;
  }, [grafik]);

  useEffect(() => {
    snpStatsRef.current = snpStats;
  }, [snpStats]);

  // Modal states
  const [modalDataSekolah, setModalDataSekolah] = useState(false);
  const [modalPegawai, setModalPegawai] = useState(false);
  const [modalRapor, setModalRapor] = useState(false);
  const [modalIrb, setModalIrb] = useState(false);
  const [modalPetaBenahi, setModalPetaBenahi] = useState(false);
  const [modalLka, setModalLka] = useState(false);
  const [modalDownload, setModalDownload] = useState(false);
  const [modalHonor, setModalHonor] = useState(false);
  const [modalGugus, setModalGugus] = useState(false);
  const [modalWorkshop, setModalWorkshop] = useState(false);
  const [modalBuku, setModalBuku] = useState(false);
  const [modalSarpras, setModalSarpras] = useState(false);
  const [modalChangePassword, setModalChangePassword] = useState(false);

  const [resetTarget, setResetTarget] = useState<'irb' | 'rkjp' | 'arkas' | null>(null);
  const [resetting, setResetting] = useState(false);

  const [analisisLocks, setAnalisisLocks] = useState<AnalisisLocks>(() => {
    const parsed = readCachedDashboard();
    const portalState = getSchoolAnalisisLockState(school?.id);
    return normalizeAnalisisLocks(school?.analisisLocks || portalState.locks || parsed?.analisisLocks);
  });
  const [analisisLockNote, setAnalisisLockNote] = useState<string>(() => {
    const parsed = readCachedDashboard();
    const portalState = getSchoolAnalisisLockState(school?.id);
    return (school?.analisisLockNote ?? portalState.note ?? parsed?.analisisLockNote ?? '').trim();
  });

  const [raporUploadLocked, setRaporUploadLocked] = useState<boolean>(() => {
    const parsed = readCachedDashboard();
    if (school?.raporUploadLocked !== undefined) return Boolean(school.raporUploadLocked);
    if (school?.id && isArbRaporUploadLocked(school.id)) return true;
    return Boolean(parsed?.raporUploadLocked);
  });

  const analisisLocksRef = useRef(analisisLocks);
  const analisisLockNoteRef = useRef(analisisLockNote);
  const raporUploadLockedRef = useRef(raporUploadLocked);
  const locksHydratedRef = useRef(Boolean(session.isDemo));
  const raporLockHydratedRef = useRef(Boolean(session.isDemo));
  const lastLockCheckAtRef = useRef(0);
  const lastRaporCheckAtRef = useRef(0);
  const lockFetchPromiseRef = useRef<Promise<void> | null>(null);
  const [checkingLockKey, setCheckingLockKey] = useState<AnalisisLockKey | null>(null);
  const [checkingRaporLock, setCheckingRaporLock] = useState(false);

  useEffect(() => {
    analisisLocksRef.current = analisisLocks;
  }, [analisisLocks]);

  useEffect(() => {
    analisisLockNoteRef.current = analisisLockNote;
  }, [analisisLockNote]);

  useEffect(() => {
    raporUploadLockedRef.current = raporUploadLocked;
  }, [raporUploadLocked]);

  const [bypassConfirm, setBypassConfirm] = useState<{
    key: AnalisisLockKey;
    label: string;
    openForm: () => void;
  } | null>(null);
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadDashboardData = useCallback(
    async (showSuccessToast = false) => {
      syncAbortRef.current?.abort();
      const controller = new AbortController();
      syncAbortRef.current = controller;
      const reqSeq = ++syncSeqRef.current;

      setSyncing(true);
      try {
        const apiOpts = {
          gasApiUrl: school?.gasApiUrl,
          forceDemo: Boolean(session.isDemo),
          signal: controller.signal,
        };

        const applyLockState = (locks: AnalisisLocks, note: string) => {
          analisisLocksRef.current = locks;
          analisisLockNoteRef.current = note;
          setAnalisisLocks(locks);
          setAnalisisLockNote(note);
          try {
            const raw = localStorage.getItem(schoolStorageKey);
            const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
            localStorage.setItem(
              schoolStorageKey,
              JSON.stringify({
                ...parsed,
                schoolId: school?.id || '',
                namaSekolah: (parsed.namaSekolah as string) || namaSekolahRef.current,
                grafik: (parsed.grafik as ArbGrafikProporsi) || grafikRef.current,
                analisisLocks: locks,
                analisisLockNote: note,
                updatedAt: new Date().toISOString(),
              })
            );
          } catch {
            // ignore
          }
        };

        let cachedLockRes: { analisisLocks?: AnalisisLocks; analisisLockNote?: string } | null = null;
        let portalSyncOk = false;

        const resolveMergedLocks = (
          serverData?: { analisisLocks?: AnalisisLocks; analisisLockNote?: string } | null
        ) => {
          if (reqSeq !== syncSeqRef.current || controller.signal.aborted) return;
          const portalState = getSchoolAnalisisLockState(school?.id);
          const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
          if (!hasMasterGas) {
            if (serverData?.analisisLocks) {
              applyLockState(
                normalizeAnalisisLocks(serverData.analisisLocks),
                String(serverData.analisisLockNote || '').trim()
              );
            } else {
              applyLockState(portalState.locks, portalState.note);
            }
          } else if (portalSyncOk) {
            applyLockState(portalState.locks, portalState.note);
          } else if (serverData?.analisisLocks) {
            applyLockState(
              normalizeAnalisisLocks(serverData.analisisLocks),
              String(serverData.analisisLockNote || '').trim()
            );
          } else {
            applyLockState(portalState.locks, portalState.note);
          }
        };

        const portalSyncPromise =
          !session.isSuperAdminBypass && !session.isDemo && school?.id
            ? syncArbFromPortalSpreadsheet()
                .then((res) => {
                  portalSyncOk = Boolean(res?.success);
                  resolveMergedLocks(cachedLockRes);
                })
                .catch(() => null)
            : Promise.resolve(null);

        const lockConfigPromise = callArbGasApi<{
          analisisLocks?: AnalisisLocks;
          analisisLockNote?: string;
        } | null>('getAnalisisLockConfig', {}, apiOpts)
          .then((res) => {
            if (res?.analisisLocks) {
              cachedLockRes = res;
              resolveMergedLocks(res);
            }
            return res;
          })
          .catch((err) => {
            if (err instanceof DOMException && err.name === 'AbortError') throw err;
            return null;
          });

        const raporLockConfigPromise = callArbGasApi<{
          raporUploaded?: boolean;
          raporUploadUnlocked?: boolean;
        } | null>('getRaporLockConfig', {}, apiOpts).catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          return null;
        });

        lockFetchPromiseRef.current = Promise.all([lockConfigPromise, portalSyncPromise]).then(
          () => {
            if (reqSeq === syncSeqRef.current && !controller.signal.aborted) {
              locksHydratedRef.current = true;
              lastLockCheckAtRef.current = Date.now();
            }
          }
        );

        let nextSnpUnsupported = false;
        const [namaRes, grafikRes, masterRes, snpRes, lockRes, raporLockRes] = await Promise.all([
          callArbGasApi<string>('getNamaSekolahMaster', {}, apiOpts).catch((err) => {
            if (err instanceof DOMException && err.name === 'AbortError') throw err;
            return '';
          }),
          callArbGasApi<ArbGrafikProporsi>('getGrafikProporsi', {}, apiOpts),
          callArbGasApi<MasterSekolahData | null>('getMasterSekolahData', {}, apiOpts).catch(
            (err) => {
              if (err instanceof DOMException && err.name === 'AbortError') throw err;
              return null;
            }
          ),
          callArbGasApi<ArbSnpChartData | null>('getSnpChartData', {}, apiOpts).catch((err) => {
            if (err instanceof DOMException && err.name === 'AbortError') throw err;
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('Action tidak dikenali')) {
              nextSnpUnsupported = true;
            }
            return null;
          }),
          lockConfigPromise,
          raporLockConfigPromise,
          portalSyncPromise,
        ]);

        if (reqSeq !== syncSeqRef.current || controller.signal.aborted) return;

        const nextNama =
          namaRes && typeof namaRes === 'string' && namaRes.trim()
            ? namaRes.trim()
            : namaSekolahRef.current;
        const nextGrafik =
          grafikRes && typeof grafikRes === 'object' ? grafikRes : grafikRef.current;
        const nextSnpStats =
          snpRes && typeof snpRes === 'object' && Array.isArray(snpRes.standards)
            ? snpRes
            : snpStatsRef.current;

        if (namaRes && typeof namaRes === 'string' && namaRes.trim()) {
          setNamaSekolah(nextNama);
        }
        if (grafikRes && typeof grafikRes === 'object') {
          setGrafik(nextGrafik);
        }
        if (snpRes && typeof snpRes === 'object' && Array.isArray(snpRes.standards)) {
          setSnpStats(snpRes);
          setSnpUnsupported(false);
        } else if (nextSnpUnsupported) {
          setSnpUnsupported(true);
        }
        if (masterRes?.kabupaten && String(masterRes.kabupaten).trim()) {
          setKabupaten(String(masterRes.kabupaten).trim());
        }
        resolveMergedLocks(lockRes || masterRes);
        locksHydratedRef.current = true;

        const hasMasterGasForRapor = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
        const portalSchoolRapor = school?.id
          ? getManagedArbSchools().find(
              (s) =>
                s.id.trim().toUpperCase() === school.id.trim().toUpperCase() ||
                s.namaSekolah.trim().toUpperCase() === school.id.trim().toUpperCase()
            )
          : undefined;
        const serverRaporState = raporLockRes || masterRes;
        let nextRaporLocked = raporUploadLockedRef.current;
        if (
          hasMasterGasForRapor &&
          portalSyncOk &&
          portalSchoolRapor?.raporUploadLocked !== undefined
        ) {
          nextRaporLocked = portalSchoolRapor.raporUploadLocked === true;
        } else if (typeof serverRaporState?.raporUploadUnlocked === 'boolean') {
          nextRaporLocked = !serverRaporState.raporUploadUnlocked;
        } else if (portalSchoolRapor?.raporUploadLocked !== undefined) {
          nextRaporLocked = portalSchoolRapor.raporUploadLocked === true;
        }
        raporUploadLockedRef.current = nextRaporLocked;
        setRaporUploadLocked(nextRaporLocked);
        raporLockHydratedRef.current = true;
        lastRaporCheckAtRef.current = Date.now();

        try {
          localStorage.setItem(
            schoolStorageKey,
            JSON.stringify({
              schoolId: school?.id || '',
              namaSekolah: nextNama,
              grafik: nextGrafik,
              snpStats: nextSnpStats,
              analisisLocks: analisisLocksRef.current,
              analisisLockNote: analisisLockNoteRef.current,
              raporUploadLocked: raporUploadLockedRef.current,
              updatedAt: new Date().toISOString(),
            })
          );
        } catch {
          // ignore
        }
        if (showSuccessToast) {
          notify('Data grafik dan master sekolah berhasil disinkronkan.', 'success');
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        if (reqSeq === syncSeqRef.current) {
          notify(
            err instanceof Error ? err.message : 'Gagal menyinkronkan data dari server GAS.',
            'error'
          );
        }
      } finally {
        if (reqSeq === syncSeqRef.current) {
          setSyncing(false);
        }
      }
    },
    [
      notify,
      schoolStorageKey,
      school?.id,
      school?.gasApiUrl,
      session.isDemo,
      session.isSuperAdminBypass,
    ]
  );

  useEffect(() => {
    loadDashboardData(false);
    return () => {
      syncAbortRef.current?.abort();
    };
  }, [loadDashboardData]);

  useEffect(() => {
    if (!school?.id) return;
    const handleSchoolsUpdated = () => {
      const next = getSchoolAnalisisLockState(school.id);
      analisisLocksRef.current = next.locks;
      setAnalisisLocks(next.locks);
      analisisLockNoteRef.current = next.note;
      setAnalisisLockNote(next.note);
      const foundSchool = getManagedArbSchools().find(
        (s) =>
          s.id.trim().toUpperCase() === school.id.trim().toUpperCase() ||
          s.namaSekolah.trim().toUpperCase() === school.id.trim().toUpperCase()
      );
      if (foundSchool && foundSchool.raporUploadLocked !== undefined) {
        const nextRaporLocked = foundSchool.raporUploadLocked === true;
        raporUploadLockedRef.current = nextRaporLocked;
        setRaporUploadLocked(nextRaporLocked);
      }
      try {
        const raw = localStorage.getItem(schoolStorageKey);
        const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        localStorage.setItem(
          schoolStorageKey,
          JSON.stringify({
            ...parsed,
            schoolId: school.id,
            analisisLocks: next.locks,
            analisisLockNote: next.note,
            raporUploadLocked: raporUploadLockedRef.current,
            updatedAt: new Date().toISOString(),
          })
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener('arb-schools-updated', handleSchoolsUpdated);
    return () => window.removeEventListener('arb-schools-updated', handleSchoolsUpdated);
  }, [school?.id, schoolStorageKey]);

  const refreshRaporLockLive = useCallback(async () => {
    if (session.isDemo || !school) return;
    const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
    const [serverRes, portalRes] = await Promise.all([
      school.gasApiUrl?.trim().startsWith('http')
        ? callArbGasApi<{
            raporUploaded?: boolean;
            raporUploadUnlocked?: boolean;
          } | null>(
            'getRaporLockConfig',
            {},
            { gasApiUrl: school.gasApiUrl, forceDemo: false, timeoutMs: 4500 }
          ).catch(() => null)
        : Promise.resolve(null),
      !session.isSuperAdminBypass && hasMasterGas && school.id
        ? syncArbFromPortalSpreadsheet().catch(() => null)
        : Promise.resolve(null),
    ]);

    let nextLocked = raporUploadLockedRef.current;
    const portalSchool = school.id
      ? getManagedArbSchools().find(
          (s) =>
            s.id.trim().toUpperCase() === school.id.trim().toUpperCase() ||
            s.namaSekolah.trim().toUpperCase() === school.id.trim().toUpperCase()
        )
      : undefined;

    if (hasMasterGas && portalRes?.success && portalSchool?.raporUploadLocked !== undefined) {
      nextLocked = portalSchool.raporUploadLocked === true;
    } else if (typeof serverRes?.raporUploadUnlocked === 'boolean') {
      nextLocked = !serverRes.raporUploadUnlocked;
    } else if (portalRes?.success && portalSchool?.raporUploadLocked !== undefined) {
      nextLocked = portalSchool.raporUploadLocked === true;
    }

    raporUploadLockedRef.current = nextLocked;
    setRaporUploadLocked(nextLocked);
    lastRaporCheckAtRef.current = Date.now();
    raporLockHydratedRef.current = true;
    try {
      const raw = localStorage.getItem(schoolStorageKey);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      localStorage.setItem(
        schoolStorageKey,
        JSON.stringify({
          ...parsed,
          schoolId: school.id,
          raporUploadLocked: nextLocked,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }
  }, [school, schoolStorageKey, session.isDemo, session.isSuperAdminBypass]);

  const refreshAnalisisLocksLive = useCallback(async () => {
    if (session.isDemo || !school) return;
    const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
    const [serverRes, portalRes] = await Promise.all([
      school.gasApiUrl?.trim().startsWith('http')
        ? callArbGasApi<{
            analisisLocks?: AnalisisLocks;
            analisisLockNote?: string;
          } | null>(
            'getAnalisisLockConfig',
            {},
            { gasApiUrl: school.gasApiUrl, forceDemo: false, timeoutMs: 4500 }
          ).catch(() => null)
        : Promise.resolve(null),
      !session.isSuperAdminBypass && hasMasterGas && school.id
        ? syncArbFromPortalSpreadsheet().catch(() => null)
        : Promise.resolve(null),
    ]);

    let nextLocks = analisisLocksRef.current;
    let nextNote = analisisLockNoteRef.current;
    if (hasMasterGas && portalRes?.success) {
      const pState = getSchoolAnalisisLockState(school.id);
      nextLocks = pState.locks;
      nextNote = pState.note;
    } else if (serverRes?.analisisLocks) {
      nextLocks = normalizeAnalisisLocks(serverRes.analisisLocks);
      nextNote = String(serverRes.analisisLockNote || '').trim();
    } else if (portalRes?.success) {
      const pState = getSchoolAnalisisLockState(school.id);
      nextLocks = pState.locks;
      nextNote = pState.note;
    }

    analisisLocksRef.current = nextLocks;
    analisisLockNoteRef.current = nextNote;
    setAnalisisLocks(nextLocks);
    setAnalisisLockNote(nextNote);
    lastLockCheckAtRef.current = Date.now();
    locksHydratedRef.current = true;
    try {
      const raw = localStorage.getItem(schoolStorageKey);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      localStorage.setItem(
        schoolStorageKey,
        JSON.stringify({
          ...parsed,
          schoolId: school.id,
          analisisLocks: nextLocks,
          analisisLockNote: nextNote,
          updatedAt: new Date().toISOString(),
        })
      );
    } catch {
      // ignore
    }
  }, [school, schoolStorageKey, session.isDemo, session.isSuperAdminBypass]);

  const handleResetPbd = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      await callArbGasApi('clearTabelRKJPFromWeb', { target: resetTarget }, apiOptions);
      const successMessage =
        resetTarget === 'irb'
          ? 'Tabel Analisis PBD (IRB), RKJP, dan Lembar Kerja ARKAS berhasil direset.'
          : resetTarget === 'rkjp'
          ? 'Tabel RKJP dan Lembar Kerja ARKAS berhasil direset.'
          : 'Tabel Lembar Kerja ARKAS (LKA) berhasil direset.';
      notify(successMessage, 'success');
      setResetTarget(null);
      loadDashboardData(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mereset data PBD.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleChangeSchoolPassword = async (
    targetUsername: string,
    passLama: string,
    passBaru: string
  ): Promise<{ success: boolean; message: string }> => {
    const res = await callArbGasApi<
      { success?: boolean; username?: string; message?: string } | string
    >(
      'changeUserPassword',
      {
        username: targetUsername,
        passLama,
        passBaru,
      },
      apiOptions
    );

    if (typeof res === 'string') {
      return {
        success: false,
        message:
          'Apps Script sekolah belum mendukung fitur Ganti Password. Silakan perbarui Code.gs sekolah ke versi terbaru lalu Deploy ulang.',
      };
    }

    if (!res?.success) {
      return {
        success: false,
        message: res?.message || 'Gagal mengganti password akun sekolah.',
      };
    }

    if (!session.isDemo && school?.id) {
      saveOfflineCredentialCache({
        app: 'arb',
        schoolId: school.id,
        username: res.username || targetUsername,
        password: passBaru,
        nama: session.nama,
        role: session.role,
      });
    }

    return {
      success: true,
      message: res.message || 'Password akun sekolah berhasil diperbarui.',
    };
  };

  const closeSidebarOnMobile = () => setSidebarOpen(false);

  const tableRows = [
    {
      label: 'Belanja Pemeliharaan',
      value: grafik.pemeliharaan,
      percent: grafik.persenPemeliharaan,
      dotClass: 'bg-blue-500',
    },
    {
      label: 'Belanja Buku',
      value: grafik.buku,
      percent: grafik.persenBuku,
      dotClass: 'bg-emerald-500',
    },
    {
      label: 'Belanja Honor',
      value: grafik.honor,
      percent: grafik.persenHonor,
      dotClass: 'bg-amber-500',
    },
    {
      label: 'Anggaran Rapor Pendidikan',
      value: grafik.raporPendidikan,
      percent: grafik.persenRapor,
      dotClass: 'bg-violet-500',
    },
    {
      label: 'Belanja Lainnya',
      value: grafik.lainnya,
      percent: grafik.persenLainnya,
      dotClass: 'bg-slate-400',
    },
  ];

  const isNoGasConfigured =
    !session.isDemo && (!school?.gasApiUrl || !school.gasApiUrl.startsWith('http'));

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[264px] bg-emerald-950 text-white flex flex-col transition-transform duration-200 shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-4 border-b border-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <ArbLogo className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white leading-tight truncate">
                ARB &amp; RKAS
              </p>
              <p className="text-[11px] text-emerald-300 truncate">
                Tahun Anggaran 2027
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-emerald-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1 text-xs">
          {onBackToSuperAdmin && (
            <button
              type="button"
              onClick={onBackToSuperAdmin}
              className="w-full px-3 py-2.5 mb-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 font-semibold flex items-center gap-2.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Kembali ke Superuser</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              closeSidebarOnMobile();
              loadDashboardData(true);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-emerald-800/80 text-white font-semibold flex items-center gap-2.5 cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Dashboard Utama</span>
          </button>

          <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
            Master &amp; Rapor
          </p>

          {[
            {
              label: 'Input Data Sekolah',
              icon: School,
              action: () => setModalDataSekolah(true),
            },
            {
              label: 'Unggah Data Pegawai',
              icon: Users,
              action: () => setModalPegawai(true),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  closeSidebarOnMobile();
                  item.action();
                }}
                className="w-full px-3 py-2.5 rounded-xl text-emerald-100 hover:bg-emerald-900/70 hover:text-white font-medium flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={checkingRaporLock}
            onClick={async () => {
              closeSidebarOnMobile();
              const needsCheck =
                !session.isDemo &&
                (!raporLockHydratedRef.current || Date.now() - lastRaporCheckAtRef.current > 2500);
              if (needsCheck) {
                setCheckingRaporLock(true);
                try {
                  await Promise.race([
                    refreshRaporLockLive(),
                    new Promise((resolve) => setTimeout(resolve, 2500)),
                  ]);
                } finally {
                  setCheckingRaporLock(false);
                }
              }

              if (raporUploadLockedRef.current && !session.isSuperAdminBypass) {
                setInfoDialog({
                  title: 'Upload Rapor Dikunci',
                  message:
                    'Tombol Upload Rapor Pendidikan sudah mengunci otomatis setelah data Rapor berhasil diunggah (atau dikunci oleh Superuser). Hubungi Superuser apabila Anda perlu membuka akses upload ulang.',
                });
                return;
              }
              setModalRapor(true);
            }}
            className={`w-full px-3 py-2.5 rounded-xl font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
              raporUploadLocked
                ? 'text-amber-200/90 bg-amber-950/30 hover:bg-amber-900/40'
                : 'text-emerald-100 hover:bg-emerald-900/70 hover:text-white'
            }`}
          >
            <CloudUpload
              className={`w-4 h-4 shrink-0 ${
                raporUploadLocked ? 'text-amber-300' : 'text-emerald-300'
              }`}
            />
            <span className="flex-1 text-left">
              {checkingRaporLock ? 'Memeriksa...' : 'Upload Rapor'}
            </span>
            {raporUploadLocked && <Lock className="w-3.5 h-3.5 shrink-0 text-amber-300" />}
          </button>

          <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
            Perencanaan PBD
          </p>

          {[
            {
              label: 'Identifikasi Rapor (IRB)',
              icon: ClipboardList,
              action: () => setModalIrb(true),
            },
            {
              label: 'Peta Benahi',
              icon: GitBranch,
              action: () => setModalPetaBenahi(true),
            },
            {
              label: 'Penyusunan LKA',
              icon: FileSpreadsheet,
              action: () => setModalLka(true),
            },
            {
              label: 'Download Dokumen',
              icon: FileDown,
              action: () => setModalDownload(true),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  closeSidebarOnMobile();
                  item.action();
                }}
                className="w-full px-3 py-2.5 rounded-xl text-emerald-100 hover:bg-emerald-900/70 hover:text-white font-medium flex items-center gap-2.5 transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>{item.label}</span>
              </button>
            );
          })}

          {/* Dropdown Analisis */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                setAnalisisOpen((v) => {
                  const opening = !v;
                  if (opening && Date.now() - lastLockCheckAtRef.current > 2500) {
                    void refreshAnalisisLocksLive();
                  }
                  return opening;
                });
              }}
              className="w-full px-3 py-2.5 rounded-xl text-emerald-100 hover:bg-emerald-900/70 hover:text-white font-medium flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <BarChart3 className="w-4 h-4 shrink-0 text-emerald-300" />
                <span>Analisis</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${analisisOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {analisisOpen && (
              <div className="mt-1 ml-4 pl-3 border-l border-emerald-800 space-y-1">
                {(
                  [
                    {
                      key: 'honor' as AnalisisLockKey,
                      label: 'Analisis Honor',
                      icon: UserCheck,
                      openForm: () => setModalHonor(true),
                    },
                    {
                      key: 'gugus' as AnalisisLockKey,
                      label: 'Analisis Lomba Tk. Gugus',
                      icon: Trophy,
                      openForm: () => setModalGugus(true),
                    },
                    {
                      key: 'workshop' as AnalisisLockKey,
                      label: 'Workshop / KKG / Bimtek',
                      icon: GraduationCap,
                      openForm: () => setModalWorkshop(true),
                    },
                    {
                      key: 'buku' as AnalisisLockKey,
                      label: 'Analisis Buku',
                      icon: BookOpen,
                      openForm: () => setModalBuku(true),
                    },
                    {
                      key: 'sarpras' as AnalisisLockKey,
                      label: 'Analisis Sarpras',
                      icon: Wrench,
                      openForm: () => setModalSarpras(true),
                    },
                  ]
                ).map((item) => {
                  const Icon = item.icon;
                  const isLocked = Boolean(analisisLocks[item.key]);
                  const isChecking = checkingLockKey === item.key;
                  const defaultLockMsg = `Form "${item.label}" sedang dikunci oleh Superuser. Hubungi koordinator atau admin untuk membuka akses kembali.`;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={isChecking}
                      onClick={async () => {
                        closeSidebarOnMobile();
                        const needsFreshCheck =
                          !session.isDemo &&
                          (!locksHydratedRef.current ||
                            Date.now() - lastLockCheckAtRef.current > 2500);
                        if (needsFreshCheck) {
                          setCheckingLockKey(item.key);
                          try {
                            const waitPromise = !locksHydratedRef.current && lockFetchPromiseRef.current
                              ? lockFetchPromiseRef.current
                              : refreshAnalisisLocksLive();
                            await Promise.race([
                              waitPromise,
                              new Promise((resolve) => setTimeout(resolve, 2500)),
                            ]);
                          } finally {
                            setCheckingLockKey(null);
                          }
                        }

                        const lockedNow = Boolean(analisisLocksRef.current[item.key]);
                        if (lockedNow) {
                          const msg = analisisLockNoteRef.current || defaultLockMsg;
                          if (session.isSuperAdminBypass) {
                            setBypassConfirm({
                              key: item.key,
                              label: item.label,
                              openForm: item.openForm,
                            });
                          } else {
                            setInfoDialog({
                              title: `${item.label} Dikunci`,
                              message: msg,
                            });
                          }
                        } else {
                          item.openForm();
                        }
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 cursor-pointer transition-colors ${
                        isLocked
                          ? 'text-amber-200/90 bg-amber-950/30 hover:bg-amber-900/40'
                          : 'text-emerald-200 hover:text-white hover:bg-emerald-900/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="flex-1 truncate">
                        {isChecking ? 'Memeriksa...' : item.label}
                      </span>
                      {isLocked && <Lock className="w-3 h-3 shrink-0 text-amber-300" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
            Lainnya
          </p>

          <button
            type="button"
            onClick={() => {
              closeSidebarOnMobile();
              setInfoDialog({
                title: 'Rekap RKAS',
                message:
                  'Gunakan menu "Penyusunan LKA" untuk menginput item kegiatan ke Lembar RKAS, dan menu "Download Dokumen" untuk mengunduh cetak resmi RKAS PDF maupun Excel.',
              });
            }}
            className="w-full px-3 py-2.5 rounded-xl text-emerald-100 hover:bg-emerald-900/70 hover:text-white font-medium flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>RKAS</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeSidebarOnMobile();
              setInfoDialog({
                title: 'Rencana Belanja Kegiatan (RBK)',
                message:
                  'Dokumen RBK tersusun otomatis setelah Penyusunan LKA dan Peta Benahi disimpan ke spreadsheet sekolah Anda.',
              });
            }}
            className="w-full px-3 py-2.5 rounded-xl text-emerald-100 hover:bg-emerald-900/70 hover:text-white font-medium flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-300" />
            <span>RBK</span>
          </button>

          {/* Dropdown Reset Data PBD */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setResetMenuOpen((v) => !v)}
              className="w-full px-3 py-2.5 rounded-xl text-amber-200 hover:bg-rose-900/50 hover:text-white font-medium flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Reset Data PBD</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${resetMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {resetMenuOpen && (
              <div className="mt-1 ml-4 pl-3 border-l border-rose-800/70 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    closeSidebarOnMobile();
                    setResetTarget('irb');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-amber-100 hover:text-white hover:bg-rose-900/60 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">Reset Analisis PBD</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeSidebarOnMobile();
                    setResetTarget('rkjp');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-amber-100 hover:text-white hover:bg-rose-900/60 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">Reset RKJP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeSidebarOnMobile();
                    setResetTarget('arkas');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-amber-100 hover:text-white hover:bg-rose-900/60 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">Reset Lembar RKAS</span>
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Footer */}
        <div className="p-3 border-t border-emerald-900 space-y-2">
          <button
            type="button"
            onClick={() => {
              closeSidebarOnMobile();
              setModalChangePassword(true);
            }}
            className="w-full px-3 py-2 rounded-xl bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-800/80 text-emerald-100 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0 text-emerald-300" />
            <span>Ganti Password</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Keluar (Logout)</span>
          </button>
          <p className="text-[10px] text-emerald-300/70 text-center">
            &copy; 2026 ARB &amp; RKAS PBD &middot; by Give Me Five
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Mobile/Context Header */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">{namaSekolah}</h2>
              <p className="text-[11px] text-slate-500 truncate">
                {session.nama} ({session.role})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncing}
              onClick={() => loadDashboardData(true)}
              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Menyinkronkan...' : 'Sinkronkan Data'}</span>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8 space-y-6 flex-1">
          {/* Demo Mode Notice */}
          {session.isDemo && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-amber-900">
                    Mode Demo (Simulasi) Aktif
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Perubahan yang Anda input pada mode ini bersifat simulasi lokal dan tidak
                    mengubah data spreadsheet sekolah manapun.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                Keluar Mode Demo
              </button>
            </div>
          )}

          {isNoGasConfigured && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-900 leading-relaxed">
              Sekolah <strong>{namaSekolah}</strong> belum memiliki URL Web App Apps Script (
              <code>/exec</code>) di pengaturan Superuser. Mintalah Superuser mengisi URL{' '}
              <code>/exec</code> untuk sekolah ini agar data dapat disinkronkan secara langsung.
            </div>
          )}

          {/* Hero Banner */}
          <section className="bg-emerald-900 text-white rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-1 bg-emerald-800 border border-emerald-700 text-emerald-200 rounded-lg text-[11px] font-semibold">
                Perencanaan Berbasis Data (PBD) 2027
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {namaSekolah}
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100 max-w-2xl leading-relaxed">
                Pantau proporsi alokasi BOSP secara real-time untuk menjaga kepatuhan Rapor
                Pendidikan, batas honorarium, buku, dan pemeliharaan sebelum sinkronisasi ARKAS.
              </p>
            </div>

            <div className="bg-emerald-950/60 border border-emerald-800 rounded-2xl px-5 py-4 shrink-0 min-w-[210px]">
              <p className="text-[11px] text-emerald-300 font-medium">Total Teranggarkan</p>
              <p className="text-2xl font-bold text-white mt-1 tabular-nums">
                {formatRp(grafik.total)}
              </p>
              <p className="text-[11px] text-emerald-200 mt-1 tabular-nums">
                Rapor Pendidikan: {grafik.persenRapor}%
              </p>
            </div>
          </section>

          {/* Quick Actions */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              {
                label: 'Identifikasi (IRB)',
                desc: 'Pilih akar masalah',
                icon: ClipboardList,
                onClick: () => setModalIrb(true),
              },
              {
                label: 'Peta Benahi',
                desc: 'Petakan ke RKJP',
                icon: GitBranch,
                onClick: () => setModalPetaBenahi(true),
              },
              {
                label: 'Penyusunan LKA',
                desc: 'Input rincian RKAS',
                icon: FileSpreadsheet,
                onClick: () => setModalLka(true),
              },
              {
                label: 'Download Dokumen',
                desc: 'Cetak PDF & Excel',
                icon: FileDown,
                onClick: () => setModalDownload(true),
              },
            ].map((q) => {
              const Icon = q.icon;
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={q.onClick}
                  className="bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-2.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-bold text-slate-900">{q.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{q.desc}</p>
                </button>
              );
            })}
          </section>

          {/* Chart & Financial Table */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Proporsi &amp; Kepatuhan Belanja BOSP
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Distribusi anggaran berdasarkan lembar RKAS 2027
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                Total: {formatRp(grafik.total)}
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-5">
                <ArbPieChart grafik={grafik} />
              </div>

              <div className="lg:col-span-7 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-4">Kategori Belanja</th>
                      <th className="py-2.5 px-3 text-right">Persentase</th>
                      <th className="py-2.5 pl-3 text-right">Nominal Anggaran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {tableRows.map((row) => (
                      <tr key={row.label}>
                        <td className="py-3 pr-4">
                          <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                            <span className={`w-2.5 h-2.5 rounded-full ${row.dotClass}`} />
                            {row.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700 tabular-nums">
                          {row.percent}%
                        </td>
                        <td className="py-3 pl-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatRp(row.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs font-bold text-slate-900">
                      <td className="py-3 pr-4 pl-2 rounded-l-lg">Total Teranggarkan</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {grafik.total > 0 ? '100%' : '0%'}
                      </td>
                      <td className="py-3 pl-3 pr-2 text-right font-mono tabular-nums rounded-r-lg">
                        {formatRp(grafik.total)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
                <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
                  Catatan: pada lembar <code>GRAFIK PROPORSI KEPATUHAN</code>, nilai{' '}
                  <strong>Belanja Pemeliharaan</strong> dihitung otomatis dari sisa pagu BOSP yang
                  belum dialokasikan ke kategori lain (Pagu BOSP &minus; total belanja lainnya).
                </p>
              </div>
            </div>
          </section>

          {/* 8-SNP Distribution Chart (RKJP & ARKAS) */}
          <ArbSnpChartSection
            data={snpStats}
            loading={syncing}
            unsupportedByGas={snpUnsupported}
            onOpenPetaBenahi={() => setModalPetaBenahi(true)}
            onRefresh={() => loadDashboardData(true)}
          />
        </main>
      </div>

      {/* All ARB Operational Modals */}
      <InputDataSekolahModal
        isOpen={modalDataSekolah}
        isSuperuser={Boolean(session.isSuperAdminBypass)}
        schoolId={school?.id}
        apiOptions={apiOptions}
        onClose={() => setModalDataSekolah(false)}
        onSaved={(newName, nextKab) => {
          if (newName) setNamaSekolah(newName);
          if (nextKab) setKabupaten(nextKab);
          loadDashboardData(false);
        }}
        onNotify={notify}
      />

      <UploadPegawaiModal
        isOpen={modalPegawai}
        apiOptions={apiOptions}
        onClose={() => setModalPegawai(false)}
        onNotify={notify}
      />

      <UploadRaporModal
        isOpen={modalRapor}
        isSuperuser={Boolean(session.isSuperAdminBypass)}
        isLocked={raporUploadLocked}
        apiOptions={apiOptions}
        onClose={() => setModalRapor(false)}
        onUploaded={() => {
          raporUploadLockedRef.current = true;
          setRaporUploadLocked(true);
          lastRaporCheckAtRef.current = Date.now();
          raporLockHydratedRef.current = true;
          try {
            const raw = localStorage.getItem(schoolStorageKey);
            const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
            localStorage.setItem(
              schoolStorageKey,
              JSON.stringify({
                ...parsed,
                schoolId: school?.id || '',
                raporUploadLocked: true,
                updatedAt: new Date().toISOString(),
              })
            );
          } catch {
            // ignore
          }
          if (school?.id) {
            const clean = school.id.trim().toUpperCase();
            const updatedSchools = getManagedArbSchools().map((s) =>
              s.id.trim().toUpperCase() === clean || s.namaSekolah.trim().toUpperCase() === clean
                ? { ...s, raporUploaded: true, raporUploadLocked: true }
                : s
            );
            saveManagedArbSchools(updatedSchools);
            if (!session.isDemo) {
              void setRemoteArbRaporLockStatus(school.id, true);
            }
          }
        }}
        onNotify={notify}
      />

      <IdentifikasiRaporModal
        isOpen={modalIrb}
        apiOptions={apiOptions}
        onClose={() => setModalIrb(false)}
        onSaved={() => loadDashboardData(false)}
        onNotify={notify}
      />

      <PetaBenahiModal
        isOpen={modalPetaBenahi}
        apiOptions={apiOptions}
        onClose={() => {
          setModalPetaBenahi(false);
          loadDashboardData(false);
        }}
        onNotify={notify}
      />

      <PenyusunanLkaModal
        isOpen={modalLka}
        apiOptions={apiOptions}
        onClose={() => setModalLka(false)}
        onSaved={(newGrafik) => {
          if (newGrafik) {
            setGrafik(newGrafik);
          }
          loadDashboardData(false);
        }}
        onNotify={notify}
      />

      <DownloadDokumenModal
        isOpen={modalDownload}
        schoolId={school?.id}
        defaultKota={kabupaten || school?.wilayah}
        apiOptions={apiOptions}
        onClose={() => setModalDownload(false)}
        onNotify={notify}
      />

      <AnalisisHonorModal
        isOpen={modalHonor}
        apiOptions={apiOptions}
        onClose={() => setModalHonor(false)}
        onNotify={notify}
      />

      <AnalisisLombaGugusModal
        isOpen={modalGugus}
        apiOptions={apiOptions}
        onClose={() => setModalGugus(false)}
        onNotify={notify}
      />

      <AnalisisWorkshopModal
        isOpen={modalWorkshop}
        apiOptions={apiOptions}
        onClose={() => setModalWorkshop(false)}
        onNotify={notify}
      />

      <AnalisisBukuModal
        isOpen={modalBuku}
        apiOptions={apiOptions}
        onClose={() => setModalBuku(false)}
        onNotify={notify}
      />

      <AnalisisSarprasModal
        isOpen={modalSarpras}
        apiOptions={apiOptions}
        onClose={() => setModalSarpras(false)}
        onNotify={notify}
      />

      <ArbConfirmDialog
        isOpen={Boolean(resetTarget)}
        title={
          resetTarget === 'irb'
            ? 'Reset Analisis PBD (IRB, RKJP & RKAS)?'
            : resetTarget === 'rkjp'
            ? 'Reset RKJP & Lembar RKAS?'
            : 'Reset Lembar Kerja ARKAS?'
        }
        message={
          resetTarget === 'irb'
            ? 'Tindakan ini akan mengosongkan tabel Identifikasi Rapor Pendidikan (IRB) sekaligus otomatis menghapus isi tabel RKJP dan Lembar Kerja ARKAS (LKA) di Google Sheets sekolah. Lanjutkan?'
            : resetTarget === 'rkjp'
            ? 'Tindakan ini akan mengosongkan tabel Rencana Kerja Jangka Pendek (RKJP) sekaligus otomatis menghapus isi Lembar Kerja ARKAS (LKA) di Google Sheets sekolah. Data Analisis PBD (IRB) tetap aman. Lanjutkan?'
            : 'Tindakan ini hanya akan mengosongkan tabel Lembar Kerja ARKAS (LKA) di Google Sheets sekolah. Data Analisis PBD (IRB) dan RKJP tetap aman. Lanjutkan?'
        }
        confirmLabel={
          resetTarget === 'irb'
            ? 'Ya, Reset Analisis PBD'
            : resetTarget === 'rkjp'
            ? 'Ya, Reset RKJP & RKAS'
            : 'Ya, Reset Lembar RKAS'
        }
        busy={resetting}
        onCancel={() => setResetTarget(null)}
        onConfirm={handleResetPbd}
      />

      <ArbConfirmDialog
        isOpen={Boolean(bypassConfirm)}
        title={`${bypassConfirm?.label || 'Form Analisis'} Sedang Dikunci`}
        message={`${
          analisisLockNote ||
          `Menu "${bypassConfirm?.label || 'Analisis'}" sedang dikunci untuk operator sekolah.`
        }\n\nSebagai Superuser, Anda tetap dapat membuka form ini untuk inspeksi atau koreksi. Lanjutkan membuka?`}
        confirmLabel="Buka sebagai Superuser"
        onCancel={() => setBypassConfirm(null)}
        onConfirm={() => {
          const fn = bypassConfirm?.openForm;
          setBypassConfirm(null);
          fn?.();
        }}
      />

      <ArbInfoDialog
        isOpen={Boolean(infoDialog)}
        title={infoDialog?.title || ''}
        message={infoDialog?.message || ''}
        onClose={() => setInfoDialog(null)}
      />

      <ArbChangePasswordModal
        isOpen={modalChangePassword}
        schoolName={namaSekolah}
        defaultUsername={session.username || school?.username || ''}
        isDemo={Boolean(session.isDemo)}
        disabledReason={
          isNoGasConfigured
            ? `Sekolah "${namaSekolah}" belum memiliki URL Web App Apps Script (/exec) aktif.`
            : null
        }
        onClose={() => setModalChangePassword(false)}
        onNotify={notify}
        onSubmit={handleChangeSchoolPassword}
      />

      <ArbToast toast={toast} />
    </div>
  );
};
