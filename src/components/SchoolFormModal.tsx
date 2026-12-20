import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, PlugZap, School, Sparkles, X } from 'lucide-react';
import { ManagedSchool } from '../types/bosmart';
import { GAS_CODE_TEMPLATE, testGasConnection } from '../services/gasApi';

interface SchoolFormModalProps {
  isOpen: boolean;
  initialSchool: ManagedSchool | null;
  suggestedId: string;
  onClose: () => void;
  onSave: (school: ManagedSchool) => void;
}

export const SchoolFormModal: React.FC<SchoolFormModalProps> = ({
  isOpen,
  initialSchool,
  suggestedId,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<ManagedSchool>({
    id: suggestedId,
    npsn: '',
    namaSekolah: '',
    tipe: 'SD',
    wilayah: '',
    kecamatan: '',
    kabupaten: '',
    kepalaSekolah: '',
    bendahara: '',
    username: 'admin',
    password: '',
    gasApiUrl: '',
    spreadsheetUrl: '',
    externalUrls: {
      rekonsiliasi: '',
      rekapPajak: '',
      komponenPenggunaan: '',
    },
    useLocalFallback: true,
    status: 'active',
    aiAutofillEnabled: false,
    connectionState: 'untested',
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTestResult(null);
    setShowCode(false);
    if (initialSchool) {
      setForm({
        ...initialSchool,
        password: '',
        aiAutofillEnabled: Boolean(initialSchool.aiAutofillEnabled),
        externalUrls: {
          rekonsiliasi: initialSchool.externalUrls?.rekonsiliasi || '',
          rekapPajak: initialSchool.externalUrls?.rekapPajak || '',
          komponenPenggunaan: initialSchool.externalUrls?.komponenPenggunaan || '',
        },
      });
    } else {
      setForm({
        id: suggestedId,
        npsn: '',
        namaSekolah: '',
        tipe: 'SD',
        wilayah: '',
        kecamatan: '',
        kabupaten: '',
        kepalaSekolah: '',
        bendahara: '',
        username: 'admin',
        password: '',
        gasApiUrl: '',
        spreadsheetUrl: '',
        externalUrls: {
          rekonsiliasi: '',
          rekapPajak: '',
          komponenPenggunaan: '',
        },
        useLocalFallback: true,
        status: 'active',
        aiAutofillEnabled: false,
        connectionState: 'untested',
      });
    }
  }, [isOpen, initialSchool, suggestedId]);

  if (!isOpen) return null;

  const handleTest = async () => {
    if (!form.gasApiUrl.trim()) {
      setTestResult({ ok: false, message: 'Masukkan URL Web App Google Apps Script terlebih dahulu.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await testGasConnection(form.gasApiUrl, form.id || 'SEKOLAH-01');
    setTestResult(res);
    setForm((prev) => ({
      ...prev,
      namaSekolah: prev.namaSekolah || res.schoolName || prev.namaSekolah,
      connectionState: res.ok ? 'connected' : 'error',
      lastError: res.ok ? undefined : res.message,
      bkuCount: res.bkuCount ?? prev.bkuCount,
      lastSyncedAt: new Date().toISOString(),
    }));
    setTesting(false);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_CODE_TEMPLATE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadSnippet = () => {
    const blob = new Blob([GAS_CODE_TEMPLATE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bosmart-api-router.gs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = form.gasApiUrl.trim();
    const nextState = !cleanUrl.startsWith('http')
      ? 'local'
      : form.connectionState === 'connected'
      ? 'connected'
      : form.connectionState === 'error'
      ? 'error'
      : 'untested';

    onSave({
      ...form,
      id: form.id.trim() || suggestedId,
      namaSekolah: form.namaSekolah.trim() || form.id.trim() || suggestedId,
      username: form.username?.trim() || 'admin',
      password: form.password?.trim() || undefined,
      gasApiUrl: cleanUrl,
      spreadsheetUrl: form.spreadsheetUrl?.trim() || '',
      connectionState: nextState,
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <School className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              {initialSchool ? `Pengaturan Sekolah · ${initialSchool.namaSekolah}` : 'Tambah Sekolah Baru'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Identitas Sekolah */}
          <div className="space-y-3">
            <p className="font-bold text-slate-800">1. Identitas & Status Sekolah</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">ID Sekolah *</label>
                <input
                  type="text"
                  required
                  value={form.id}
                  onChange={(e) => setForm({ ...form, id: e.target.value.toUpperCase() })}
                  placeholder="SEKOLAH-01"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">NPSN</label>
                <input
                  type="text"
                  value={form.npsn || ''}
                  onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                  placeholder="20206201"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Status Akses</label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as 'active' | 'locked' })
                  }
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-indigo-500"
                >
                  <option value="active">Aktif (Dapat Login)</option>
                  <option value="locked">Terkunci (Nonaktif)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Nama Sekolah *</label>
              <input
                type="text"
                required
                value={form.namaSekolah}
                onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
                placeholder="SD Negeri ..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Tipe / Jenjang</label>
                <input
                  type="text"
                  value={form.tipe || ''}
                  onChange={(e) => setForm({ ...form, tipe: e.target.value })}
                  placeholder="SD / SMP / SMA"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Wilayah / Provinsi</label>
                <input
                  type="text"
                  value={form.wilayah || ''}
                  onChange={(e) => setForm({ ...form, wilayah: e.target.value })}
                  placeholder="Jawa Barat"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Kecamatan</label>
                <input
                  type="text"
                  value={form.kecamatan || ''}
                  onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                  placeholder="Cipatat"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Kabupaten / Kota</label>
                <input
                  type="text"
                  value={form.kabupaten || ''}
                  onChange={(e) => setForm({ ...form, kabupaten: e.target.value })}
                  placeholder="Bandung Barat"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Kepala Sekolah</label>
                <input
                  type="text"
                  value={form.kepalaSekolah || ''}
                  onChange={(e) => setForm({ ...form, kepalaSekolah: e.target.value })}
                  placeholder="Nama Kepala Sekolah"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Bendahara BOSP</label>
                <input
                  type="text"
                  value={form.bendahara || ''}
                  onChange={(e) => setForm({ ...form, bendahara: e.target.value })}
                  placeholder="Nama Bendahara"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.aiAutofillEnabled)}
                onChange={(e) => setForm({ ...form, aiAutofillEnabled: e.target.checked })}
                className="w-4 h-4 mt-0.5 accent-indigo-600 rounded shrink-0"
              />
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 font-semibold text-indigo-950">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>Aktifkan Fitur Isi Otomatis (Rapat AI)</span>
                </span>
                <span className="block text-[11px] text-slate-600">
                  Centang hanya untuk sekolah yang telah mengaktifkan / membayar layanan Isi Otomatis.
                </span>
              </span>
            </label>
          </div>

          <hr className="border-slate-100" />

          {/* Koneksi Sheets API */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-indigo-600" />
              <p className="font-bold text-slate-800">2. Koneksi Google Sheets API (1 Sheet = 1 Sekolah)</p>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                URL Web App Google Apps Script (/exec)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={form.gasApiUrl}
                  onChange={(e) =>
                    setForm({ ...form, gasApiUrl: e.target.value, connectionState: 'untested' })
                  }
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl border border-slate-200 transition whitespace-nowrap cursor-pointer"
                >
                  {testing ? 'Menguji...' : 'Tes Koneksi'}
                </button>
              </div>
              {testResult && (
                <p
                  className={`mt-1.5 text-xs font-medium ${
                    testResult.ok ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {testResult.message}
                </p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Link Google Spreadsheet Sekolah (Opsional · untuk buka cepat)
              </label>
              <input
                type="url"
                value={form.spreadsheetUrl || ''}
                onChange={(e) => setForm({ ...form, spreadsheetUrl: e.target.value })}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium pt-1">
              <input
                type="checkbox"
                checked={form.useLocalFallback}
                onChange={(e) => setForm({ ...form, useLocalFallback: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Aktifkan cadangan penyimpanan browser lokal jika jaringan offline</span>
            </label>
          </div>

          <hr className="border-slate-100" />

          {/* External Links */}
          <div className="space-y-2.5">
            <p className="font-bold text-slate-800">3. Link Laporan Eksternal (Opsional · Sel O2, P2, Q2)</p>
            <div className="grid grid-cols-1 gap-2">
              <input
                type="url"
                value={form.externalUrls.rekonsiliasi}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalUrls: { ...form.externalUrls, rekonsiliasi: e.target.value },
                  })
                }
                placeholder="Link Sheet Rekonsiliasi (Sel O2)"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
              <input
                type="url"
                value={form.externalUrls.rekapPajak}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalUrls: { ...form.externalUrls, rekapPajak: e.target.value },
                  })
                }
                placeholder="Link Sheet Rekap Pajak (Sel P2)"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
              <input
                type="url"
                value={form.externalUrls.komponenPenggunaan}
                onChange={(e) =>
                  setForm({
                    ...form,
                    externalUrls: { ...form.externalUrls, komponenPenggunaan: e.target.value },
                  })
                }
                placeholder="Link Sheet Komponen Penggunaan (Sel Q2)"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Code.gs helper */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCode((v) => !v)}
              className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-600" />
                <span>Lihat Kode Router doPost(e) untuk Code.gs Sekolah</span>
              </span>
              <span>{showCode ? 'Sembunyikan' : 'Tampilkan'}</span>
            </button>
            {showCode && (
              <div className="p-3 bg-slate-900 text-slate-100 space-y-2">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSnippet}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh .gs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
                  </button>
                </div>
                <pre className="text-[11px] font-mono overflow-x-auto max-h-52 leading-relaxed">
                  {GAS_CODE_TEMPLATE}
                </pre>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              {initialSchool ? 'Simpan Perubahan' : 'Tambahkan Sekolah'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
