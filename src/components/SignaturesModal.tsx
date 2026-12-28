import React, { useEffect, useState } from 'react';
import { PenTool, Trash2, Upload, X } from 'lucide-react';
import { IdentitasSekolah, SignaturesConfig } from '../types/bosmart';
import { EMPTY_SIGNATURES, processSignatureImage } from '../utils/signatures';

interface SignaturesModalProps {
  isOpen: boolean;
  identitas: IdentitasSekolah;
  signatures: SignaturesConfig;
  onClose: () => void;
  onSave: (next: SignaturesConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type RoleKey = keyof SignaturesConfig;

interface RoleMeta {
  key: RoleKey;
  label: string;
  desc: string;
  getName: (id: IdentitasSekolah) => string;
  getNip: (id: IdentitasSekolah) => string;
}

const ROLE_LIST: RoleMeta[] = [
  {
    key: 'kepsek',
    label: 'Kepala Sekolah',
    desc: 'Digunakan pada LPJ, Kwitansi, SPPD, Dokumen Rapat, Register/Pemeriksaan Kas, Rekap Pajak, dan Honor.',
    getName: (id) => id.namaKepsek || 'Kepala Sekolah',
    getNip: (id) => id.nipKepsek || '',
  },
  {
    key: 'bendahara',
    label: 'Bendahara BOSP',
    desc: 'Digunakan pada Bukti Pembayaran, Kwitansi, Register/Pemeriksaan Kas, Rekap Pajak, dan Honor.',
    getName: (id) => id.namaBendahara || 'Bendahara BOSP',
    getNip: (id) => id.nipBendahara || '',
  },
  {
    key: 'pbj',
    label: 'Pelaksana PBJ',
    desc: 'Digunakan pada Nota/Faktur, Negosiasi 3 Tahap, Surat Pesanan (SP), BAST, dan SHP.',
    getName: (id) => id.namaPbj || 'Pelaksana PBJ',
    getNip: (id) => id.nipPbj || '',
  },
];

export const SignaturesModal: React.FC<SignaturesModalProps> = ({
  isOpen,
  identitas,
  signatures,
  onClose,
  onSave,
  onNotify,
}) => {
  const [draft, setDraft] = useState<SignaturesConfig>({ ...EMPTY_SIGNATURES });
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [processingKey, setProcessingKey] = useState<RoleKey | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft({ ...signatures });
    }
  }, [isOpen, signatures]);

  if (!isOpen) return null;

  const handleUpload = async (role: RoleKey, file: File) => {
    setProcessingKey(role);
    try {
      const processed = await processSignatureImage(file, { removeWhiteBg });
      setDraft((prev) => ({ ...prev, [role]: processed }));
      const label = ROLE_LIST.find((r) => r.key === role)?.label || role;
      onNotify(`Tanda tangan ${label} siap. Klik Simpan untuk menerapkan.`, 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
        'error'
      );
    } finally {
      setProcessingKey(null);
    }
  };

  const handleRemove = (role: RoleKey) => {
    setDraft((prev) => ({ ...prev, [role]: '' }));
  };

  const handleSave = () => {
    try {
      onSave(draft);
      onClose();
    } catch {
      onNotify('Gagal menyimpan tanda tangan (kapasitas penyimpanan browser penuh).', 'error');
    }
  };

  const uploadedCount = [draft.kepsek, draft.bendahara, draft.pbj].filter(Boolean).length;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
              <PenTool className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">
                Unggah Tanda Tangan Dokumen
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {uploadedCount} dari 3 tanda tangan terpasang &middot; Tersimpan per sekolah di perangkat ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={removeWhiteBg}
              onChange={(e) => setRemoveWhiteBg(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <p className="font-semibold text-slate-800">Bersihkan latar putih otomatis</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Membuat foto atau hasil pindai tanda tangan di kertas putih menjadi transparan saat ditempel ke dokumen cetak (PNG, JPG, atau WEBP, maks. 5 MB).
              </p>
            </div>
          </label>

          <div className="space-y-3">
            {ROLE_LIST.map((role) => {
              const currentImg = draft[role.key];
              const isBusy = processingKey === role.key;
              const nip = role.getNip(identitas);
              return (
                <div
                  key={role.key}
                  className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{role.label}</span>
                      {currentImg ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Terpasang
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                          Kosong
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-slate-700 truncate">
                      {role.getName(identitas)}
                      {nip ? ` · NIP. ${nip}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{role.desc}</p>
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {isBusy
                            ? 'Memproses...'
                            : currentImg
                              ? 'Ganti Gambar'
                              : 'Unggah Tanda Tangan'}
                        </span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/png,image/jpeg,image/jpg,image/webp"
                          disabled={isBusy}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUpload(role.key, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {currentImg && (
                        <button
                          type="button"
                          onClick={() => handleRemove(role.key)}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="w-full sm:w-44 h-24 shrink-0 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                    {currentImg ? (
                      <img
                        src={currentImg}
                        alt={`Tanda tangan ${role.label}`}
                        className="max-h-full max-w-full object-contain mix-blend-multiply"
                      />
                    ) : (
                      <span className="text-[11px] text-slate-400 text-center">
                        Belum ada tanda tangan
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Simpan Tanda Tangan
          </button>
        </div>
      </div>
    </div>
  );
};
