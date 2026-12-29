import React, { useEffect, useState } from 'react';
import { Minus, PenTool, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { IdentitasSekolah, SignaturesConfig, SignatureScales } from '../types/bosmart';
import {
  clampSignatureScale,
  DEFAULT_SIGNATURE_SCALE,
  DEFAULT_SIGNATURE_SCALES,
  EMPTY_SIGNATURES,
  MAX_SIGNATURE_SCALE,
  MIN_SIGNATURE_SCALE,
  processSignatureImage,
} from '../utils/signatures';

interface SignaturesModalProps {
  isOpen: boolean;
  identitas: IdentitasSekolah;
  signatures: SignaturesConfig;
  onClose: () => void;
  onSave: (next: SignaturesConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type SchoolRoleKey = 'kepsek' | 'bendahara' | 'pbj';

interface RoleMeta {
  key: SchoolRoleKey;
  label: string;
  previewHeader: string;
  previewTitle: string;
  desc: string;
  getName: (id: IdentitasSekolah) => string;
  getSub: (id: IdentitasSekolah) => string;
}

const ROLE_LIST: RoleMeta[] = [
  {
    key: 'kepsek',
    label: 'Kepala Sekolah',
    previewHeader: 'Mengetahui,',
    previewTitle: 'Kepala Sekolah',
    desc: 'Digunakan pada LPJ, Kwitansi, SPPD, Dokumen Rapat, Register/Pemeriksaan Kas, Rekap Pajak, dan Honor.',
    getName: (id) => id.namaKepsek || 'Kepala Sekolah',
    getSub: (id) => (id.nipKepsek ? `NIP. ${id.nipKepsek}` : ''),
  },
  {
    key: 'bendahara',
    label: 'Bendahara BOSP',
    previewHeader: 'Mengetahui,',
    previewTitle: 'Bendahara BOSP',
    desc: 'Digunakan pada Bukti Pembayaran, Kwitansi, Register/Pemeriksaan Kas, Rekap Pajak, dan Honor.',
    getName: (id) => id.namaBendahara || 'Bendahara BOSP',
    getSub: (id) => (id.nipBendahara ? `NIP. ${id.nipBendahara}` : ''),
  },
  {
    key: 'pbj',
    label: 'Pelaksana PBJ',
    previewHeader: 'Hormat kami,',
    previewTitle: 'Pelaksana PBJ',
    desc: 'Digunakan pada Nota/Faktur, Negosiasi 3 Tahap, Surat Pesanan (SP), BAST, dan SHP.',
    getName: (id) => id.namaPbj || 'Pelaksana PBJ',
    getSub: (id) => (id.nipPbj ? `NIP. ${id.nipPbj}` : ''),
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
  const [processingKey, setProcessingKey] = useState<SchoolRoleKey | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        kepsek: signatures.kepsek || '',
        bendahara: signatures.bendahara || '',
        pbj: signatures.pbj || '',
        owner: signatures.owner || '',
        scales: {
          kepsek: clampSignatureScale(signatures.scales?.kepsek),
          bendahara: clampSignatureScale(signatures.scales?.bendahara),
          pbj: clampSignatureScale(signatures.scales?.pbj),
          owner: clampSignatureScale(signatures.scales?.owner),
        },
      });
    }
  }, [isOpen, signatures]);

  if (!isOpen) return null;

  const getScale = (role: SchoolRoleKey) =>
    clampSignatureScale(draft.scales?.[role] ?? DEFAULT_SIGNATURE_SCALES[role]);

  const setScale = (role: SchoolRoleKey, value: number) => {
    const nextVal = clampSignatureScale(value);
    setDraft((prev) => ({
      ...prev,
      scales: {
        kepsek: prev.scales?.kepsek ?? DEFAULT_SIGNATURE_SCALE,
        bendahara: prev.scales?.bendahara ?? DEFAULT_SIGNATURE_SCALE,
        pbj: prev.scales?.pbj ?? DEFAULT_SIGNATURE_SCALE,
        owner: prev.scales?.owner ?? DEFAULT_SIGNATURE_SCALE,
        [role]: nextVal,
      },
    }));
  };

  const handleUpload = async (role: SchoolRoleKey, file: File) => {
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

  const handleRemove = (role: SchoolRoleKey) => {
    setDraft((prev) => ({ ...prev, [role]: '' }));
  };

  const handleSave = () => {
    try {
      // Pertahankan tanda tangan pemilik toko yang dikelola melalui menu Profil Toko
      const next: SignaturesConfig = {
        ...draft,
        owner: signatures.owner || '',
        scales: {
          kepsek: clampSignatureScale(draft.scales?.kepsek),
          bendahara: clampSignatureScale(draft.scales?.bendahara),
          pbj: clampSignatureScale(draft.scales?.pbj),
          owner: clampSignatureScale(signatures.scales?.owner),
        } as SignatureScales,
      };
      onSave(next);
      onClose();
    } catch {
      onNotify('Gagal menyimpan tanda tangan (kapasitas penyimpanan browser penuh).', 'error');
    }
  };

  const uploadedCount = [draft.kepsek, draft.bendahara, draft.pbj].filter(Boolean).length;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-3xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
              <PenTool className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">
                Unggah Tanda Tangan Sekolah
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {uploadedCount} dari 3 terpasang &middot; Posisi mengambang di depan teks (in front of text)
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
                Tanda tangan otomatis tampil di depan teks tanpa menggeser tata letak dokumen. Atur ukuran tiap tanda tangan dengan penggeser (50%–250%). Tanda tangan pemilik toko diatur di menu <span className="font-semibold text-slate-700">Profil Toko</span>.
              </p>
            </div>
          </label>

          <div className="space-y-3">
            {ROLE_LIST.map((role) => {
              const currentImg = draft[role.key] || '';
              const isBusy = processingKey === role.key;
              const subText = role.getSub(identitas);
              const scale = getScale(role.key);
              const previewImgHeight = Math.max(18, Math.round((42 * scale) / 100));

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
                      {subText ? ` · ${subText}` : ''}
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

                    {currentImg && (
                      <div className="pt-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Ukuran Tanda Tangan
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-indigo-700 tabular-nums">
                              {scale}%
                            </span>
                            {scale !== DEFAULT_SIGNATURE_SCALE && (
                              <button
                                type="button"
                                onClick={() => setScale(role.key, DEFAULT_SIGNATURE_SCALE)}
                                className="p-0.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                                title="Kembalikan ke 100%"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setScale(role.key, scale - 10)}
                            disabled={scale <= MIN_SIGNATURE_SCALE}
                            className="w-6 h-6 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
                            title="Perkecil tanda tangan"
                          >
                            <Minus className="w-3 h-3 text-slate-700" />
                          </button>
                          <input
                            type="range"
                            min={MIN_SIGNATURE_SCALE}
                            max={MAX_SIGNATURE_SCALE}
                            step={5}
                            value={scale}
                            onChange={(e) => setScale(role.key, Number(e.target.value))}
                            className="flex-1 accent-indigo-600 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => setScale(role.key, scale + 10)}
                            disabled={scale >= MAX_SIGNATURE_SCALE}
                            className="w-6 h-6 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center cursor-pointer shrink-0"
                            title="Perbesar tanda tangan"
                          >
                            <Plus className="w-3 h-3 text-slate-700" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Simulasi tampilan cetak in front of text */}
                  <div className="w-full sm:w-52 h-32 shrink-0 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center px-3 py-2 overflow-hidden text-center relative">
                    <p className="text-[10px] text-slate-500 leading-tight relative z-0">
                      {role.previewHeader}
                      <br />
                      {role.previewTitle}
                    </p>
                    <div className="relative w-full h-11 overflow-visible z-10 flex items-center justify-center">
                      {currentImg ? (
                        <img
                          src={currentImg}
                          alt={`Tanda tangan ${role.label}`}
                          style={{
                            height: `${previewImgHeight}px`,
                            maxWidth: `${Math.round((130 * scale) / 100)}px`,
                          }}
                          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-auto max-h-none object-contain pointer-events-none mix-blend-multiply z-20"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">Belum ada tanda tangan</span>
                      )}
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 underline leading-tight truncate max-w-full relative z-0">
                      {role.getName(identitas)}
                    </p>
                    {subText && (
                      <p className="text-[9px] text-slate-500 leading-tight truncate max-w-full relative z-0">
                        {subText}
                      </p>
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
