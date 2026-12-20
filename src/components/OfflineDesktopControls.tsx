import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileDown,
  FolderArchive,
  HardDriveDownload,
  Laptop,
  Loader2,
  Lock,
  MonitorDown,
  ShieldCheck,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { exportAllOfflineDataJson, importOfflineDataJson } from '../utils/offlineBackup';
import { verifikasiLoginSuperAdmin } from '../services/superAdminApi';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg border border-amber-500">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Data lokal perangkat digunakan</span>
    </div>
  );
};

interface PWAInstallButtonProps {
  compact?: boolean;
  locked?: boolean;
  onOpenDesktopModal?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  locked = false,
  onOpenDesktopModal,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-xs transition cursor-pointer whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <MonitorDown className="w-3.5 h-3.5 shrink-0" />
        <span>Install Aplikasi Desktop</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition cursor-pointer whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <MonitorDown className="w-3.5 h-3.5 shrink-0" />
          <span>Install di iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-3 border border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Pasang ke Layar Utama (iPhone / iPad)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                1. Ketuk tombol <strong>Bagikan (Share)</strong> pada Safari.
                <br />
                2. Gulir ke bawah dan pilih <strong>Tambah ke Layar Utama</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-slate-100 hover:bg-slate-200 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (onOpenDesktopModal) {
    return (
      <button
        type="button"
        onClick={onOpenDesktopModal}
        title={locked ? 'Terkunci — khusus Superuser' : 'Buka opsi Desktop & Offline'}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold transition cursor-pointer whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
        }`}
      >
        {locked ? (
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
        ) : (
          <Laptop className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
        )}
        <span>Versi Desktop &amp; Offline</span>
      </button>
    );
  }

  return null;
};

interface OfflineDesktopLauncherProps {
  currentApp: 'bosmart' | 'arb' | 'library' | 'suite';
  onSwitchApp?: (app: 'bosmart' | 'arb' | 'library') => void;
  requireSuperAdmin?: boolean;
}

export const OfflineDesktopLauncher: React.FC<OfflineDesktopLauncherProps> = ({
  currentApp,
  onSwitchApp,
  requireSuperAdmin = false,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authUser, setAuthUser] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const isFileProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'file:';

  const handleRequestOpen = () => {
    if (requireSuperAdmin) {
      setAuthError('');
      setAuthPass('');
      setAuthModalOpen(true);
      return;
    }
    setModalOpen(true);
  };

  const handleVerifySuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const ok = await verifikasiLoginSuperAdmin(authUser.trim(), authPass.trim());
      if (ok) {
        setAuthModalOpen(false);
        setAuthPass('');
        setModalOpen(true);
      } else {
        setAuthError('Username atau password Superuser tidak sesuai.');
      }
    } catch {
      setAuthError('Gagal memverifikasi akses Superuser.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleExport = () => {
    const res = exportAllOfflineDataJson();
    setStatusMsg({
      ok: true,
      text: `Cadangan berhasil diunduh (${res.count} data lokal disimpan ke ${res.filename}).`,
    });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importOfflineDataJson(file);
      setStatusMsg({
        ok: true,
        text: `${res.restoredKeys} data berhasil dipulihkan! Memuat ulang tampilan...`,
      });
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal membaca file backup JSON.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openHref = (path: string) => {
    if (isFileProtocol) return;
    window.location.href = path;
  };

  const handleDownloadFile = async (
    e: React.MouseEvent<HTMLAnchorElement>,
    url: string,
    filename: string
  ) => {
    if (isFileProtocol) return;
    e.preventDefault();
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Gagal mengunduh file.');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      setStatusMsg({
        ok: true,
        text: `File "${filename}" berhasil diunduh ke folder Downloads perangkat Anda.`,
      });
    } catch {
      window.location.assign(url);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <PWAInstallButton
          compact
          locked={requireSuperAdmin}
          onOpenDesktopModal={handleRequestOpen}
        />
        {(isInstallable || isInstalled) && (
          <button
            type="button"
            onClick={handleRequestOpen}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold px-3 py-1.5 text-[11px] transition cursor-pointer whitespace-nowrap"
          >
            {requireSuperAdmin ? (
              <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
            ) : (
              <HardDriveDownload className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
            )}
            <span>Offline &amp; Backup</span>
          </button>
        )}
      </div>

      {authModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setAuthModalOpen(false);
              setAuthPass('');
              setAuthError('');
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>Akses Terkunci (Superuser)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-1">
                  Masukkan akun Superuser untuk membuka menu unduhan Versi Desktop &amp; Offline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthModalOpen(false);
                  setAuthPass('');
                  setAuthError('');
                }}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleVerifySuperAdmin} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Username Superuser
                </label>
                <input
                  type="text"
                  required
                  value={authUser}
                  onChange={(e) => setAuthUser(e.target.value)}
                  placeholder="superadmin"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Password Superuser
                </label>
                <input
                  type="password"
                  required
                  value={authPass}
                  onChange={(e) => setAuthPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
              {authError && (
                <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 font-medium text-center">
                  {authError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    setAuthPass('');
                    setAuthError('');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={authLoading}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {authLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{authLoading ? 'Memeriksa...' : 'Buka Kunci'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Laptop className="w-5 h-5 text-indigo-600" />
                  <span>Mode Desktop &amp; Offline Penuh</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Gunakan BOSMART, ARB &amp; RKAS 2027, dan Cendekia Library tanpa koneksi
                  internet di komputer sekolah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {statusMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border flex items-start gap-2 ${
                  statusMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusMsg.text}</span>
              </div>
            )}

            {/* Switch App / Desktop Suite */}
            {!isFileProtocol && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Pindah Aplikasi / Portal Suite Desktop
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSwitchApp ? onSwitchApp('bosmart') : openHref('/')
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left cursor-pointer ${
                      currentApp === 'bosmart'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    BOSMART (BOSP)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSwitchApp ? onSwitchApp('arb') : openHref('/arb.html')
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left cursor-pointer ${
                      currentApp === 'arb'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    ARB &amp; RKAS 2027
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSwitchApp ? onSwitchApp('library') : openHref('/library.html')
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left cursor-pointer ${
                      currentApp === 'library'
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Cendekia Library
                  </button>
                  <button
                    type="button"
                    onClick={() => openHref('/suite.html')}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border text-left cursor-pointer ${
                      currentApp === 'suite'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Suite Desktop 3-in-1
                  </button>
                </div>
              </div>
            )}

            {/* Install PWA Desktop */}
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
              <p className="text-xs font-bold text-indigo-950">
                1. Install ke Desktop Windows / Mac (PWA)
              </p>
              {isInstalled ? (
                <p className="text-xs text-emerald-700 font-semibold">
                  Aplikasi sudah berjalan dalam mode Desktop Standalone!
                </p>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MonitorDown className="w-4 h-4" />
                  <span>Pasang Shortcut Desktop Sekarang</span>
                </button>
              ) : (
                <p className="text-[11px] text-indigo-900 leading-relaxed">
                  Di Chrome atau Microsoft Edge, klik ikon <strong>Install</strong> di sisi kanan
                  address bar (atau menu <strong>⋮ → Simpan &amp; bagikan → Install halaman sebagai aplikasi</strong>) untuk membuat shortcut desktop yang berjalan penuh tanpa internet.
                </p>
              )}
            </div>

            {/* Download Offline HTML + Electron Kit */}
            {!isFileProtocol && (
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <p className="text-xs font-bold text-emerald-950">
                  2. Unduh Versi Portabel Offline (Klik 2x Tanpa Internet) &amp; Builder .EXE
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href="/gmf-desktop-offline.html?download=1"
                    download="GiveMeFive-Suite-Offline.html"
                    onClick={(e) =>
                      handleDownloadFile(
                        e,
                        '/gmf-desktop-offline.html?download=1',
                        'GiveMeFive-Suite-Offline.html'
                      )
                    }
                    className="px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>Suite Offline (.html)</span>
                  </a>
                  <a
                    href="/gmf-desktop-electron.zip?download=1"
                    download="GiveMeFive-Desktop-Electron.zip"
                    onClick={(e) =>
                      handleDownloadFile(
                        e,
                        '/gmf-desktop-electron.zip?download=1',
                        'GiveMeFive-Desktop-Electron.zip'
                      )
                    }
                    className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <FolderArchive className="w-4 h-4 shrink-0" />
                    <span>Kit Desktop .EXE (.zip)</span>
                  </a>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                  <a
                    href="/bosmart-backup.html?download=1"
                    download="BOSMART-Offline.html"
                    onClick={(e) =>
                      handleDownloadFile(
                        e,
                        '/bosmart-backup.html?download=1',
                        'BOSMART-Offline.html'
                      )
                    }
                    className="px-2 py-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-900 inline-flex items-center justify-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>BOSMART</span>
                  </a>
                  <a
                    href="/arb-backup.html?download=1"
                    download="ARB-2027-Offline.html"
                    onClick={(e) =>
                      handleDownloadFile(
                        e,
                        '/arb-backup.html?download=1',
                        'ARB-2027-Offline.html'
                      )
                    }
                    className="px-2 py-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-900 inline-flex items-center justify-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>ARB 2027</span>
                  </a>
                  <a
                    href="/library-backup.html?download=1"
                    download="Cendekia-Library-Offline.html"
                    onClick={(e) =>
                      handleDownloadFile(
                        e,
                        '/library-backup.html?download=1',
                        'Cendekia-Library-Offline.html'
                      )
                    }
                    className="px-2 py-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-900 inline-flex items-center justify-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    <span>Library</span>
                  </a>
                </div>
              </div>
            )}

            {/* Local JSON Backup & Restore */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-bold text-slate-900">
                3. Cadangkan &amp; Pulihkan Database Lokal (.json)
              </p>
              <p className="text-[11px] text-slate-500">
                Simpan seluruh data lokal (BOSMART, ARB, Library) menjadi 1 file cadangan di
                laptop/flashdisk agar aman saat pindah perangkat atau membersihkan browser.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Ekspor Cadangan (.json)</span>
                </button>
                <label className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Pulihkan File (.json)</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImport}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
