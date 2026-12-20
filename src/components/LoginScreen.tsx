import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Lock, RefreshCw, ShieldCheck, User } from 'lucide-react';
import { BosmartLogo } from './BosmartLogo';
import { AuthRole, ManagedSchool } from '../types/bosmart';
import {
  activateSchoolContext,
  getManagedSchools,
  isUsingDefaultSuperAdminPassword,
  syncFromPortalSpreadsheet,
} from '../services/superAdminApi';
import { getGasConfig } from '../services/gasApi';
import { OfflineDesktopLauncher, OfflineIndicator } from './OfflineDesktopControls';

interface LoginScreenProps {
  onLogin: (
    username: string,
    password: string,
    role: AuthRole,
    selectedSchool?: ManagedSchool
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [role, setRole] = useState<AuthRole>('school');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [schools, setSchools] = useState<ManagedSchool[]>(() => getManagedSchools());
  const [syncingPortal, setSyncingPortal] = useState(false);
  const [portalSyncError, setPortalSyncError] = useState<string | null>(null);
  const currentGas = getGasConfig();

  useEffect(() => {
    const refresh = () => setSchools(getManagedSchools());
    window.addEventListener('bosmart-schools-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('bosmart-schools-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const refreshFromPortal = async (isCancelled?: () => boolean) => {
    setSyncingPortal(true);
    setPortalSyncError(null);
    try {
      const res = await syncFromPortalSpreadsheet();
      if (isCancelled?.()) return;
      if (res.success && res.schools) {
        setSchools(res.schools);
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
  }, []);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>(
    () =>
      schools.find((s) => s.id === currentGas.schoolId)?.id ||
      schools[0]?.id ||
      'SEKOLAH-01'
  );

  useEffect(() => {
    if (schools.length > 0 && !schools.some((s) => s.id === selectedSchoolId)) {
      setSelectedSchoolId(schools[0].id);
    }
  }, [schools, selectedSchoolId]);

  const activeSchool = useMemo(
    () => schools.find((s) => s.id === selectedSchoolId) || schools[0],
    [schools, selectedSchoolId]
  );

  const isConnected = Boolean(
    activeSchool?.gasApiUrl && activeSchool.gasApiUrl.trim().startsWith('http')
  );
  const showSuperAdminHint = isUsingDefaultSuperAdminPassword();

  const handleRoleSwitch = (nextRole: AuthRole) => {
    setRole(nextRole);
    setError('');
    setUsername('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (role === 'school' && activeSchool?.status === 'locked') {
      setError('Akses sekolah ini sedang dikunci oleh Superuser.');
      return;
    }

    setLoading(true);
    try {
      if (role === 'school' && activeSchool) {
        activateSchoolContext(activeSchool);
      }

      const res = await onLogin(
        username.trim(),
        password.trim(),
        role,
        role === 'school' ? activeSchool : undefined
      );

      if (!res.ok) {
        if (res.error) {
          setError(res.error);
        } else if (role === 'superadmin') {
          setError('Username atau password Superuser tidak sesuai.');
        } else {
          setError('Username atau password tidak sesuai dengan data Superuser.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi login.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto flex items-center justify-center">
            <BosmartLogo className="w-14 h-14" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Selamat Datang di BOSMART
          </h1>
          <p className="text-xs text-slate-500">
            Aplikasi Pembantu Laporan BOSP &middot;{' '}
            {role === 'superadmin'
              ? 'Panel Kontroler Superuser'
              : isConnected
              ? 'Terhubung ke Database'
              : 'Mode Browser Lokal'}
          </p>
        </div>

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => handleRoleSwitch('school')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              role === 'school'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Operator Sekolah</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('superadmin')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              role === 'superadmin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Superuser</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {role === 'school' && (schools.length > 1 || syncingPortal || portalSyncError) && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  Pilih Sekolah
                </label>
                <button
                  type="button"
                  disabled={syncingPortal}
                  onClick={() => void refreshFromPortal()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer disabled:opacity-60"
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
                  setError('');
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none transition"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.namaSekolah} ({s.id}){s.status === 'locked' ? ' - Terkunci' : ''}
                  </option>
                ))}
              </select>
              {portalSyncError && !syncingPortal && schools.length <= 1 && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                  {portalSyncError}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Username
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <User className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={role === 'superadmin' ? 'superadmin' : 'Username sekolah'}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Password
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:outline-none transition"
              />
            </div>
          </div>

          {error && (
            <div className="text-rose-700 text-xs font-medium text-center bg-rose-50 p-2.5 rounded-xl border border-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold transition cursor-pointer"
          >
            {loading
              ? 'Memverifikasi...'
              : role === 'superadmin'
              ? 'Masuk Kontroler Superuser'
              : 'Masuk Aplikasi Sekolah'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 space-y-3 text-center text-[11px] text-slate-500">
          <OfflineDesktopLauncher currentApp="bosmart" requireSuperAdmin />
          <div>
            {role === 'superadmin' ? (
              <span>
                {showSuperAdminHint
                  ? 'Login awal: superadmin / bosmart2026 (dapat diubah di Master & Keamanan)'
                  : `Kontroler Superuser · ${schools.length} sekolah terdaftar`}
              </span>
            ) : (
              <span>
                {activeSchool
                  ? `${activeSchool.namaSekolah} · Link GScript dari Superuser · Akun dari Sheets Sekolah`
                  : 'Link GScript dikelola Superuser · Akun Operator dari Google Sheets Sekolah'}
              </span>
            )}
          </div>
        </div>
      </div>
      <OfflineIndicator />
    </div>
  );
};
