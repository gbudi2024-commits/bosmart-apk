import React, { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, PlugZap, X } from 'lucide-react';
import { GasConfig } from '../types/bosmart';
import { GAS_CODE_TEMPLATE, testGasConnection } from '../services/gasApi';

interface GasConnectionModalProps {
  isOpen: boolean;
  config: GasConfig;
  onClose: () => void;
  onSave: (newConfig: GasConfig) => void;
}

export const GasConnectionModal: React.FC<GasConnectionModalProps> = ({
  isOpen,
  config,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<GasConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const handleTest = async () => {
    if (!form.gasApiUrl.trim()) {
      setTestResult({ ok: false, message: 'Masukkan URL Web App Google Apps Script terlebih dahulu.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await testGasConnection(form.gasApiUrl, form.schoolId);
    setTestResult(res);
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
    onSave(form);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <PlugZap className="w-4 h-4 text-indigo-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              Koneksi Google Apps Script & Link Sheets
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-800">Cara menghubungkan Netlify ke Google Sheets Anda:</p>
            <p>
              1. Tambahkan handler <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">doPost(e)</code> pada file <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">Code.gs</code> di Apps Script.
            </p>
            <p>
              2. Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>), lalu tempel URL <code className="font-mono bg-white px-1 py-0.5 rounded border border-slate-200">/exec</code> di bawah.
            </p>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              URL Web App Google Apps Script (/exec)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={form.gasApiUrl}
                onChange={(e) => setForm({ ...form, gasApiUrl: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ID Sekolah Aktif</label>
              <input
                type="text"
                value={form.schoolId}
                onChange={(e) => setForm({ ...form, schoolId: e.target.value })}
                placeholder="SEKOLAH-01"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={form.useLocalFallback}
                  onChange={(e) => setForm({ ...form, useLocalFallback: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600 rounded"
                />
                <span>Aktifkan cadangan browser lokal jika offline</span>
              </label>
            </div>
          </div>

          <hr className="border-slate-100" />

          <div className="space-y-3">
            <p className="font-semibold text-slate-800">
              Link Google Sheets Eksternal (Opsional — fallback sel O2, P2, Q2)
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Link Sheet Rekonsiliasi (Sel O2)
                </label>
                <input
                  type="url"
                  value={form.externalUrls.rekonsiliasi}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      externalUrls: { ...form.externalUrls, rekonsiliasi: e.target.value },
                    })
                  }
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Link Sheet Rekap Pajak (Sel P2)
                </label>
                <input
                  type="url"
                  value={form.externalUrls.rekapPajak}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      externalUrls: { ...form.externalUrls, rekapPajak: e.target.value },
                    })
                  }
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Link Sheet Komponen Penggunaan (Sel Q2)
                </label>
                <input
                  type="url"
                  value={form.externalUrls.komponenPenggunaan}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      externalUrls: { ...form.externalUrls, komponenPenggunaan: e.target.value },
                    })
                  }
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCode(!showCode)}
              className="w-full px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-600" />
                <span>Lihat Kode Router doPost(e) untuk Code.gs</span>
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
                <pre className="text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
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
              Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
