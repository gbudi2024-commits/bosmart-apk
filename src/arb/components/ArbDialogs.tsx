import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, KeyRound, X } from 'lucide-react';

interface ArbConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ArbConfirmDialog: React.FC<ArbConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  danger = true,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              danger ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="space-y-1 flex-1">
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-4 py-2 text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap disabled:opacity-60 ${
              danger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-700 hover:bg-emerald-800'
            }`}
          >
            {busy ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ArbInfoDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  onClose: () => void;
}

export const ArbInfoDialog: React.FC<ArbInfoDialogProps> = ({
  isOpen,
  title,
  message,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{message}</p>
        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

interface ArbToastProps {
  toast: { id: number; message: string; type: 'success' | 'error' | 'info' } | null;
}

export const ArbToast: React.FC<ArbToastProps> = ({ toast }) => {
  if (!toast) return null;

  const tone =
    toast.type === 'error'
      ? 'bg-rose-950 border-rose-700 text-rose-50'
      : toast.type === 'success'
      ? 'bg-emerald-950 border-emerald-700 text-emerald-50'
      : 'bg-slate-900 border-slate-700 text-slate-50';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm pointer-events-none">
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-medium ${tone}`}
      >
        {toast.type === 'success' ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        ) : toast.type === 'error' ? (
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
        ) : (
          <Info className="w-4 h-4 text-sky-400 shrink-0" />
        )}
        <span>{toast.message}</span>
      </div>
    </div>
  );
};

interface ArbChangePasswordModalProps {
  isOpen: boolean;
  schoolName?: string;
  defaultUsername?: string;
  isDemo?: boolean;
  disabledReason?: string | null;
  onClose: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
  onSubmit: (
    username: string,
    passLama: string,
    passBaru: string
  ) => Promise<{ success: boolean; message: string }>;
}

export const ArbChangePasswordModal: React.FC<ArbChangePasswordModalProps> = ({
  isOpen,
  schoolName,
  defaultUsername = '',
  isDemo = false,
  disabledReason = null,
  onClose,
  onNotify,
  onSubmit,
}) => {
  const [username, setUsername] = useState(defaultUsername);
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [showLama, setShowLama] = useState(false);
  const [showBaru, setShowBaru] = useState(false);
  const [showKonfirmasi, setShowKonfirmasi] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setUsername(defaultUsername || '');
      setPassLama('');
      setPassBaru('');
      setKonfirmasi('');
      setShowLama(false);
      setShowBaru(false);
      setShowKonfirmasi(false);
    }
  }, [isOpen, defaultUsername]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabledReason) {
      onNotify(disabledReason, 'error');
      return;
    }
    const cleanUser = username.trim();
    if (!cleanUser) {
      onNotify('Username akun sekolah wajib diisi.', 'error');
      return;
    }
    if (!passLama) {
      onNotify('Masukkan password lama terlebih dahulu.', 'error');
      return;
    }
    if (passBaru.trim().length < 4) {
      onNotify('Password baru minimal 4 karakter.', 'error');
      return;
    }
    if (passBaru !== konfirmasi) {
      onNotify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await onSubmit(cleanUser, passLama, passBaru);
      if (res.success) {
        onNotify(res.message, 'success');
        setPassLama('');
        setPassBaru('');
        setKonfirmasi('');
        onClose();
      } else {
        onNotify(res.message, 'error');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui password.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Ganti Password Sekolah</h3>
              {schoolName && (
                <p className="text-[11px] text-slate-500 truncate">{schoolName}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          {isDemo && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
              Mode Demo aktif: perubahan hanya disimulasikan secara lokal.
            </div>
          )}

          {disabledReason && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800">
              {disabledReason}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Username Akun</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Contoh: admin"
              autoComplete="username"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Password Lama</label>
            <div className="relative">
              <input
                type={showLama ? 'text' : 'password'}
                required
                value={passLama}
                onChange={(e) => setPassLama(e.target.value)}
                placeholder="Masukkan password saat ini"
                autoComplete="current-password"
                className="w-full bg-white border border-slate-200 rounded-xl pl-3 pr-9 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowLama((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showLama ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Password Baru</label>
            <div className="relative">
              <input
                type={showBaru ? 'text' : 'password'}
                required
                minLength={4}
                value={passBaru}
                onChange={(e) => setPassBaru(e.target.value)}
                placeholder="Minimal 4 karakter"
                autoComplete="new-password"
                className="w-full bg-white border border-slate-200 rounded-xl pl-3 pr-9 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowBaru((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showBaru ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <input
                type={showKonfirmasi ? 'text' : 'password'}
                required
                minLength={4}
                value={konfirmasi}
                onChange={(e) => setKonfirmasi(e.target.value)}
                placeholder="Ulangi password baru"
                autoComplete="new-password"
                className="w-full bg-white border border-slate-200 rounded-xl pl-3 pr-9 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowKonfirmasi((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showKonfirmasi ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || Boolean(disabledReason)}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Menyimpan...' : 'Simpan Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
