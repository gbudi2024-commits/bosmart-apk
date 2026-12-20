import React, { useEffect, useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { LibraryAuthRole, LibrarySchool, LibraryUserSession } from '../types';
import { loginLibraryUser } from '../services/libraryGasApi';
import {
  activateLibrarySchoolContext,
  getLibrarySuperuserConfig,
  getManagedLibrarySchools,
  syncLibraryFromPortalSpreadsheet,
  verifikasiLibrarySuperuser,
} from '../services/libraryPortalApi';
import { LibraryLogo } from './LibraryLogo';
import {
  saveOfflineCredentialCache,
  verifyOfflineCredentialCache,
} from '../../utils/offlineBackup';
import {
  OfflineDesktopLauncher,
  OfflineIndicator,
} from '../../components/OfflineDesktopControls';

interface LibraryLoginScreenProps {
  onLoginSuccess: (
    role: LibraryAuthRole,
    session: LibraryUserSession,
    school?: LibrarySchool
  ) => void;
}

export const LibraryLoginScreen: React.FC<LibraryLoginScreenProps> = ({
  onLoginSuccess,
}) => {
  const [role, setRole] = useState<LibraryAuthRole>('school');
  const [schools, setSchools] = useState<LibrarySchool[]>(() =>
    getManagedLibrarySchools()
  );
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(
    () => getManagedLibrarySchools()[0]?.id || ''
  );
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [portalNote, setPortalNote] = useState('');

  // School User / Admin form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Superuser form
  const [adminUser, setAdminUser] = useState(
    () => getLibrarySuperuserConfig().adminUsername || ''
  );
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshFromPortal = async (silent = true) => {
    setSyncingPortal(true);
    try {
      const cfg = getLibrarySuperuserConfig();
      const res = await syncLibraryFromPortalSpreadsheet(
        cfg.portalSpreadsheetUrl,
        cfg.maxSchools,
        cfg.portalSheetTab
      );
      if (res.success && res.schools) {
        setSchools(res.schools);
        setSelectedSchoolId((prev) => {
          if (res.schools!.some((s) => s.id === prev)) return prev;
          const cisomang = res.schools!.find((s) =>
            s.gasApiUrl?.startsWith('http')
          );
          return cisomang?.id || res.schools![0]?.id || '';
        });
        if (!silent) setPortalNote(res.message);
      } else if (!silent) {
        setPortalNote(res.message);
      }
    } finally {
      setSyncingPortal(false);
    }
  };

  useEffect(() => {
    const onUpdated = () => {
      const latest = getManagedLibrarySchools();
      setSchools(latest);
      if (latest.length > 0 && !latest.some((s) => s.id === selectedSchoolId)) {
        setSelectedSchoolId(latest[0].id);
      }
    };
    window.addEventListener('library-schools-updated', onUpdated);
    refreshFromPortal(true);
    return () => window.removeEventListener('library-schools-updated', onUpdated);
  }, []);

  const selectedSchool =
    schools.find((s) => s.id === selectedSchoolId) || schools[0];

  const handleSchoolLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedSchool) {
      setErrorMsg('Pilih sekolah terlebih dahulu.');
      return;
    }
    if (selectedSchool.status === 'locked') {
      setErrorMsg('Akses sekolah ini sedang dikunci oleh Superuser.');
      return;
    }
    if (!username.trim() || !password) {
      setErrorMsg('Masukkan Username dan Password akun perpustakaan.');
      return;
    }
    if (!selectedSchool.gasApiUrl || !selectedSchool.gasApiUrl.startsWith('http')) {
      setErrorMsg(
        `Sekolah "${selectedSchool.namaSekolah}" belum memiliki URL Database (/exec). Gunakan Mode Demo atau hubungi Superuser.`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await loginLibraryUser(username.trim(), password, {
        gasApiUrl: selectedSchool.gasApiUrl,
        forceDemo: false,
      });

      if (!res.success || !res.user) {
        setErrorMsg(res.message || 'Username atau password salah.');
        return;
      }

      saveOfflineCredentialCache({
        app: 'library',
        schoolId: selectedSchool.id,
        username: username.trim(),
        password,
        nama: res.user.nama,
        role: res.user.role,
      });

      activateLibrarySchoolContext(selectedSchool, false);
      onLoginSuccess('school', res.user, selectedSchool);
    } catch (err) {
      const cached = verifyOfflineCredentialCache({
        app: 'library',
        schoolId: selectedSchool.id,
        username: username.trim(),
        password,
      });
      if (cached) {
        activateLibrarySchoolContext(selectedSchool, false);
        onLoginSuccess(
          'school',
          {
            success: true,
            username: cached.username,
            nama: `${cached.nama} (Offline)`,
            role: cached.role,
            isDemo: true,
          },
          selectedSchool
        );
        return;
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal terhubung ke database sekolah.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = (demoRole: 'admin' | 'anggota' = 'admin') => {
    setErrorMsg(null);
    if (selectedSchool?.status === 'locked') {
      setErrorMsg('Akses sekolah ini sedang dikunci permanen oleh Superuser.');
      return;
    }
    const demoSchool: LibrarySchool = selectedSchool || {
      id: 'DEMO-LIB',
      namaSekolah: 'Cendekia Library (Mode Simulasi)',
      wilayah: 'Jawa barat',
      tipe: 'SD',
      gasApiUrl: '',
      status: 'active',
      connectionState: 'local',
    };
    activateLibrarySchoolContext(demoSchool, true);
    onLoginSuccess(
      'school',
      {
        success: true,
        username: demoRole === 'admin' ? 'admin' : 'siswa01',
        nama: demoRole === 'admin' ? 'Administrator Demo' : 'Anggota Demo',
        role: demoRole,
        isDemo: true,
      },
      demoSchool
    );
  };

  const handleSuperuserLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!adminUser.trim() || !adminPass) {
      setErrorMsg('Masukkan Username dan Password Superuser.');
      return;
    }

    setLoading(true);
    try {
      const ok = await verifikasiLibrarySuperuser(adminUser.trim(), adminPass);
      if (!ok) {
        const cachedSa = verifyOfflineCredentialCache({
          app: 'library',
          schoolId: 'SUPERADMIN',
          username: adminUser.trim(),
          password: adminPass,
        });
        if (!navigator.onLine && cachedSa) {
          onLoginSuccess('superadmin', {
            success: true,
            username: cachedSa.username,
            nama: `${cachedSa.nama} (Offline)`,
            role: 'Superuser Cendekia Library',
          });
          return;
        }
        setErrorMsg(
          'Username atau Password Superuser tidak valid (cek Database Portal Bosmart).'
        );
        return;
      }
      saveOfflineCredentialCache({
        app: 'library',
        schoolId: 'SUPERADMIN',
        username: adminUser.trim(),
        password: adminPass,
        nama: adminUser.trim(),
        role: 'Superuser Cendekia Library',
      });
      onLoginSuccess('superadmin', {
        success: true,
        username: adminUser.trim(),
        nama: adminUser.trim(),
        role: 'Superuser Cendekia Library',
      });
    } catch (err) {
      const cachedSa = verifyOfflineCredentialCache({
        app: 'library',
        schoolId: 'SUPERADMIN',
        username: adminUser.trim(),
        password: adminPass,
      });
      if (cachedSa) {
        onLoginSuccess('superadmin', {
          success: true,
          username: cachedSa.username,
          nama: `${cachedSa.nama} (Offline)`,
          role: 'Superuser Cendekia Library',
        });
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke Superuser.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header */}
        <div className="bg-emerald-900 px-6 py-5 text-white flex items-center gap-3.5">
          <LibraryLogo className="w-11 h-11 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight leading-tight">
              Cendekia Library
            </h1>
            <p className="text-xs text-emerald-200 mt-0.5 truncate">
              Perpustakaan Digital Sekolah · Terhubung ke Database
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setRole('school');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                role === 'school'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>Pengguna Sekolah</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('superadmin');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                role === 'superadmin'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Superuser</span>
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 leading-relaxed">
              {errorMsg}
            </div>
          )}

          {portalNote && !errorMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800">
              {portalNote}
            </div>
          )}

          {role === 'school' ? (
            <form onSubmit={handleSchoolLogin} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Pilih Sekolah
                  </label>
                  <button
                    type="button"
                    disabled={syncingPortal}
                    onClick={() => refreshFromPortal(false)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${syncingPortal ? 'animate-spin' : ''}`}
                    />
                    <span>Sinkronkan Daftar</span>
                  </button>
                </div>
                <select
                  value={selectedSchoolId}
                  onChange={(e) => {
                    setSelectedSchoolId(e.target.value);
                    setErrorMsg(null);
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {schools.length === 0 ? (
                    <option value="">
                      -- Belum ada sekolah di tab {getLibrarySuperuserConfig().portalSheetTab || 'LINK CENDEKIA'} --
                    </option>
                  ) : (
                    schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.namaSekolah === s.id
                          ? s.namaSekolah
                          : `${s.namaSekolah} (${s.id})`}
                        {s.status === 'locked' ? ' [Terkunci]' : ''}
                      </option>
                    ))
                  )}
                </select>
                {selectedSchool && (
                  <p className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between gap-2">
                    <span>
                      Status:{' '}
                      {selectedSchool.gasApiUrl?.startsWith('http') ? (
                        <span className="text-emerald-700 font-semibold">
                          Sinkronisasi Data Aktif
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">
                          Belum ada URL /exec di tab{' '}
                          {getLibrarySuperuserConfig().portalSheetTab || 'LINK CENDEKIA'} (Mode Demo)
                        </span>
                      )}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username (admin / anggota)"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk Perpustakaan'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoLogin('admin')}
                  className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Masuk Mode Demo (Simulasi)</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSuperuserLogin} className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 leading-relaxed">
                Akun Superuser tersinkronisasi dengan Database{' '}
                <strong>Portal Bosmart</strong>.
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username / Email Superuser
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={adminUser}
                    onChange={(e) => setAdminUser(e.target.value)}
                    placeholder="Contoh: bsm7416@gmail.com"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password Superuser
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="Masukkan password Superuser"
                    className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showAdminPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Memeriksa Akses...' : 'Masuk Superuser Library'}
              </button>
            </form>
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-center space-y-2.5">
          <OfflineDesktopLauncher currentApp="library" />
          <p className="text-[11px] text-slate-500">
            &copy; 2026 Cendekia Library &middot; by Give Me Five
          </p>
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
};
