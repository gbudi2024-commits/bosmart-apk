import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { ArbAuthRole, ArbSchool, ArbUserSession } from '../types';
import { callArbGasApi } from '../services/arbGasApi';
import {
  activateArbSchoolContext,
  getArbSuperAdminConfig,
  getManagedArbSchools,
  isArbUsingDefaultSuperAdminPassword,
  syncArbFromPortalSpreadsheet,
  verifikasiArbSuperAdmin,
} from '../services/arbPortalApi';
import {
  saveOfflineCredentialCache,
  verifyOfflineCredentialCache,
} from '../../utils/offlineBackup';
import { ArbLogo } from './ArbLogo';

interface ArbLoginScreenProps {
  initialNotice?: string | null;
  onLoginSuccess: (role: ArbAuthRole, session: ArbUserSession, school?: ArbSchool) => void;
}

export const ArbLoginScreen: React.FC<ArbLoginScreenProps> = ({
  initialNotice = null,
  onLoginSuccess,
}) => {
  const [role, setRole] = useState<ArbAuthRole>('school');
  const [schools, setSchools] = useState<ArbSchool[]>(() => getManagedArbSchools());
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(
    () => getManagedArbSchools()[0]?.id || ''
  );

  // Operator sekolah form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Super Admin form
  const [adminUser, setAdminUser] = useState(() => getArbSuperAdminConfig().adminUsername || '');
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  const [loading, setLoading] = useState(false);
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [portalSyncError, setPortalSyncError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialNotice);

  useEffect(() => {
    const onUpdated = () => {
      const latest = getManagedArbSchools();
      setSchools(latest);
      if (latest.length > 0 && !latest.some((s) => s.id === selectedSchoolId)) {
        setSelectedSchoolId(latest[0].id);
      }
    };
    const onConfigUpdated = () => {
      const cfg = getArbSuperAdminConfig();
      setAdminUser((prev) =>
        !prev || prev === 'superadmin' ? cfg.adminUsername || 'superadmin' : prev
      );
    };
    window.addEventListener('arb-schools-updated', onUpdated);
    window.addEventListener('arb-config-updated', onConfigUpdated);
    window.addEventListener('storage', onUpdated);
    return () => {
      window.removeEventListener('arb-schools-updated', onUpdated);
      window.removeEventListener('arb-config-updated', onConfigUpdated);
      window.removeEventListener('storage', onUpdated);
    };
  }, [selectedSchoolId]);

  const refreshFromPortal = async (isCancelled?: () => boolean) => {
    setSyncingPortal(true);
    setPortalSyncError(null);
    try {
      const res = await syncArbFromPortalSpreadsheet();
      if (isCancelled?.()) return;
      if (res.success && res.schools) {
        setSchools(res.schools);
        if (
          res.schools.length > 0 &&
          !res.schools.some((s) => s.id === selectedSchoolId)
        ) {
          setSelectedSchoolId(res.schools[0].id);
        }
      } else {
        setPortalSyncError(res.message);
      }
    } finally {
      if (!isCancelled?.()) setSyncingPortal(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void refreshFromPortal(() => cancelled);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedSchool = schools.find((s) => s.id === selectedSchoolId) || schools[0];
  const isDefaultSuperPass = isArbUsingDefaultSuperAdminPassword();

  const handleSchoolLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedSchool) {
      setErrorMsg('Pilih sekolah terlebih dahulu.');
      return;
    }
    if (!username.trim() || !password) {
      setErrorMsg('Masukkan Username dan Password Operator Sekolah.');
      return;
    }

    setLoading(true);
    try {
      let latestSchool =
        getManagedArbSchools().find((s) => s.id === selectedSchool.id) || selectedSchool;

      if (!latestSchool.gasApiUrl || !latestSchool.gasApiUrl.startsWith('http')) {
        const synced = await syncArbFromPortalSpreadsheet();
        if (synced.success && synced.schools) {
          latestSchool =
            synced.schools.find((s) => s.id === selectedSchool.id) || latestSchool;
        }
      }

      if (latestSchool.status === 'locked') {
        setErrorMsg('Akses sekolah ini sedang dikunci oleh Superuser.');
        return;
      }

      if (!latestSchool.gasApiUrl || !latestSchool.gasApiUrl.startsWith('http')) {
        setErrorMsg(
          `Sekolah "${latestSchool.namaSekolah}" belum memiliki URL GAS (/exec) di Superuser. Gunakan Mode Demo atau atur link Apps Script di menu Superuser.`
        );
        return;
      }

      activateArbSchoolContext(latestSchool, false);
      const res = await callArbGasApi<ArbUserSession & { message?: string }>(
        'verifyLogin',
        { username: username.trim(), password },
        { gasApiUrl: latestSchool.gasApiUrl, forceDemo: false }
      );

      if (!res || !res.success) {
        setErrorMsg(
          res?.message || 'Username atau password tidak sesuai dengan data di Google Sheets sekolah.'
        );
        return;
      }

      const sessionUsername = res.username || username.trim();
      const sessionNama = res.nama || latestSchool.namaSekolah || sessionUsername;
      const sessionRole = res.role || 'Operator';
      saveOfflineCredentialCache({
        app: 'arb',
        schoolId: latestSchool.id,
        username: sessionUsername,
        password,
        nama: sessionNama,
        role: sessionRole,
      });

      onLoginSuccess(
        'school',
        {
          ...res,
          success: true,
          username: sessionUsername,
          nama: sessionNama,
          role: sessionRole,
          isDemo: false,
        },
        latestSchool
      );
    } catch (err) {
      const cached = verifyOfflineCredentialCache({
        app: 'arb',
        schoolId: selectedSchool.id,
        username: username.trim(),
        password,
      });
      if (cached) {
        activateArbSchoolContext(selectedSchool, false);
        onLoginSuccess(
          'school',
          {
            success: true,
            username: cached.username || username.trim(),
            nama: cached.nama || selectedSchool.namaSekolah,
            role: `${cached.role} (Offline)`,
            isDemo: false,
          },
          selectedSchool
        );
        return;
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menghubungi server Google Sheets sekolah.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = () => {
    setErrorMsg(null);
    const demoSchool: ArbSchool = selectedSchool || {
      id: 'DEMO-ARB',
      namaSekolah: 'SDN Demo PBD 2027 (Mode Simulasi)',
      wilayah: 'Jawa barat',
      tipe: 'SD',
      gasApiUrl: '',
      status: 'active',
      connectionState: 'local',
    };
    activateArbSchoolContext(demoSchool, true);
    onLoginSuccess(
      'school',
      {
        success: true,
        nama: 'Operator Simulasi',
        role: 'Mode Demo',
        isDemo: true,
      },
      demoSchool
    );
  };

  const handleSuperAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!adminUser.trim() || !adminPass) {
      setErrorMsg('Masukkan Username dan Password Superuser.');
      return;
    }

    setLoading(true);
    try {
      const ok = await verifikasiArbSuperAdmin(adminUser.trim(), adminPass);
      if (!ok) {
        setErrorMsg('Username atau Password Superuser tidak valid.');
        return;
      }
      onLoginSuccess('superadmin', {
        success: true,
        nama: adminUser.trim(),
        role: 'Superuser ARB',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke Superuser.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Header Branding */}
        <div className="bg-emerald-900 px-6 py-5 text-white flex items-center gap-3.5">
          <ArbLogo className="w-11 h-11 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight leading-tight">
              ARB &amp; RKAS 2027
            </h1>
            <p className="text-xs text-emerald-200 mt-0.5 truncate">
              Analisis Rapor Benahi · Perencanaan Berbasis Data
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
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Operator Sekolah</span>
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
                    onClick={() => void refreshFromPortal()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer disabled:opacity-60"
                    title="Tarik ulang daftar sekolah dari Superuser / Google Sheets"
                  >
                    <RefreshCw className={`w-3 h-3 ${syncingPortal ? 'animate-spin' : ''}`} />
                    <span>
                      {syncingPortal
                        ? 'Menyinkronkan online...'
                        : `Data dari Superuser (${schools.length})`}
                    </span>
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
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id} {s.wilayah ? `(${s.wilayah})` : ''}{' '}
                      {s.status === 'locked' ? '[Terkunci]' : ''}
                    </option>
                  ))}
                </select>
                {selectedSchool && (
                  <p className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between gap-2">
                    <span>
                      Link GScript:{' '}
                      {selectedSchool.gasApiUrl?.startsWith('http') ? (
                        <span className="text-emerald-700 font-semibold">Aktif (Superuser)</span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Belum diatur Superuser</span>
                      )}
                    </span>
                    {selectedSchool.webUrl && (
                      <span className="text-slate-400 truncate max-w-[170px]">
                        {selectedSchool.webUrl.replace(/^https?:\/\//, '')}
                      </span>
                    )}
                  </p>
                )}
                {portalSyncError && !syncingPortal && schools.length <= 1 && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                    {portalSyncError}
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
                    placeholder="Masukkan username sekolah"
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
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Memverifikasi...' : 'Masuk Dasbor ARB'}
                </button>
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Masuk Mode Demo (Simulasi)</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSuperAdminLogin} className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 leading-relaxed">
                {isDefaultSuperPass
                  ? 'Login awal Superuser: superadmin / bosmart2026 (dapat diubah di menu Master & Keamanan).'
                  : 'Akun, password, dan daftar sekolah dikelola langsung melalui panel Superuser.'}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username Superuser
                </label>
                <div className="relative">
                  <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={adminUser}
                    onChange={(e) => setAdminUser(e.target.value)}
                    placeholder="superadmin"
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
                {loading ? 'Memeriksa Akses...' : 'Masuk Superuser ARB'}
              </button>
            </form>
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-center">
          <p className="text-[11px] text-slate-500">
            &copy; 2026 ARB &amp; RKAS PBD &middot; by Give Me Five
          </p>
        </div>
      </div>
    </div>
  );
};
