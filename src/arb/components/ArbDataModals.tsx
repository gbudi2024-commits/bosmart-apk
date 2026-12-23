import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  CloudUpload,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  School,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  ArbDownloadedFile,
  ArbDownloadLinks,
  EdsLaporanMonevItem,
  EdsMonevItem,
  EdsSnpMappingItem,
  EdsTpmpsMember,
  MasterSekolahData,
  PenetapanSnpInternalItem,
  PenetapanSnpMatrixItem,
  RaporIdentifikasiItem,
  RktCustomProfile,
  RktDocumentData,
  RktRaporSummaryItem,
} from '../types';
import { ArbGasCallOptions, callArbGasApi } from '../services/arbGasApi';
import {
  getArbSuperAdminConfig,
  isArbIdentityUnlocked,
  syncArbFromPortalSpreadsheet,
} from '../services/arbPortalApi';
import {
  buildDefaultRktProfile,
  buildRktHtmlDocument,
  cleanKecamatanLabel,
  getMisiListFromProfile,
  getProfileGtkTotal,
  parseRaporDeltaAndPrior,
} from '../utils/rktDocumentBuilder';
import { buildRkjmHtmlDocument } from '../utils/rkjmDocumentBuilder';
import {
  buildEdsHtmlDocument,
  getDefaultEdsMonevItems,
  getDefaultEdsMonevReportItems,
  getDefaultEdsSnpItems,
  getDefaultEdsTpmps,
} from '../utils/edsDocumentBuilder';
import {
  buildPenetapanSnpHtmlDocument,
  getDefaultPenetapanInternalItems,
  getDefaultPenetapanSnpMatrix,
} from '../utils/penetapanSnpDocumentBuilder';

interface InputDataSekolahModalProps {
  isOpen: boolean;
  isSuperuser?: boolean;
  schoolId?: string;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onSaved: (namaSekolah: string, kabupaten?: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const InputDataSekolahModal: React.FC<InputDataSekolahModalProps> = ({
  isOpen,
  isSuperuser = false,
  schoolId,
  apiOptions,
  onClose,
  onSaved,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasSchoolData, setHasSchoolData] = useState(false);
  const [hasBospData, setHasBospData] = useState(false);
  const [superuserUnlocked, setSuperuserUnlocked] = useState(false);
  const [identityOpenedByAdmin, setIdentityOpenedByAdmin] = useState(false);
  const [form, setForm] = useState<MasterSekolahData>({
    npsn: '',
    sekolah: '',
    kepala: '',
    nipKepala: '',
    bendahara: '',
    nipBendahara: '',
    komite: '',
    pengawas: '',
    nipPengawas: '',
    kecamatan: '',
    kabupaten: '',
    penerimaanBosp: '',
  });

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setSuperuserUnlocked(false);
    setIdentityOpenedByAdmin(Boolean(schoolId && isArbIdentityUnlocked(schoolId)));

    const portalPromise =
      !isSuperuser && schoolId
        ? syncArbFromPortalSpreadsheet().catch(() => null)
        : Promise.resolve(null);

    Promise.all([
      callArbGasApi<MasterSekolahData | null>('getMasterSekolahData', {}, apiOptions),
      portalPromise,
    ])
      .then(([data, portalRes]) => {
        if (!active) return;
        const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
        const portalOk = Boolean(portalRes?.success);
        const portalFlag = schoolId ? isArbIdentityUnlocked(schoolId) : false;
        const serverHasFlag = typeof data?.identityUnlocked === 'boolean';

        let resolvedOpened = portalFlag;
        if (!hasMasterGas && serverHasFlag) {
          resolvedOpened = Boolean(data?.identityUnlocked);
        } else if (hasMasterGas && portalOk) {
          resolvedOpened = portalFlag;
        } else if (serverHasFlag) {
          resolvedOpened = Boolean(data?.identityUnlocked);
        }
        setIdentityOpenedByAdmin(resolvedOpened);

        const schoolFilled = Boolean(data && data.npsn);
        const bospFilled = Boolean(
          data && data.penerimaanBosp !== '' && data.penerimaanBosp !== null
        );
        setHasSchoolData(schoolFilled);
        setHasBospData(bospFilled);
        if (data) {
          setForm({
            npsn: data.npsn || '',
            sekolah: data.sekolah || '',
            kepala: data.kepala || '',
            nipKepala: data.nipKepala || '',
            bendahara: data.bendahara || '',
            nipBendahara: data.nipBendahara || '',
            komite: data.komite || '',
            pengawas: data.pengawas || '',
            nipPengawas: data.nipPengawas || '',
            kecamatan: data.kecamatan || '',
            kabupaten: data.kabupaten || '',
            penerimaanBosp: bospFilled ? data.penerimaanBosp : '',
          });
        } else {
          setForm({
            npsn: '',
            sekolah: '',
            kepala: '',
            nipKepala: '',
            bendahara: '',
            nipBendahara: '',
            komite: '',
            pengawas: '',
            nipPengawas: '',
            kecamatan: '',
            kabupaten: '',
            penerimaanBosp: '',
          });
        }
      })
      .catch((err) => {
        if (active) {
          onNotify(err instanceof Error ? err.message : 'Gagal memuat data master.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, isSuperuser, schoolId, apiOptions?.gasApiUrl, apiOptions?.forceDemo]);

  if (!isOpen) return null;

  const isIdentityOpened = identityOpenedByAdmin;
  const canForceUnlock = superuserUnlocked || isIdentityOpened;
  const lockIdentity = hasSchoolData && !canForceUnlock;
  const lockBosp = hasBospData && !canForceUnlock;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callArbGasApi(
        'saveMasterSekolahData',
        {
          ...form,
          ...(canForceUnlock ? { forceUnlock: true } : {}),
        },
        apiOptions
      );
      onNotify(
        superuserUnlocked
          ? 'Perubahan data sekolah (Mode Superuser) berhasil dikirim ke server.'
          : isIdentityOpened
          ? 'Pembaruan identitas sekolah berhasil dikirim ke server.'
          : 'Data sekolah dan anggaran BOSP berhasil disimpan.',
        'success'
      );
      onSaved(form.sekolah.trim(), (form.kabupaten || '').trim());
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan data sekolah.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            {lockIdentity && lockBosp ? (
              <Lock className="w-4 h-4 text-amber-600" />
            ) : superuserUnlocked ? (
              <Unlock className="w-4 h-4 text-emerald-700" />
            ) : (
              <School className="w-4 h-4 text-emerald-700" />
            )}
            <h3 className="text-sm font-bold text-slate-900">
              {superuserUnlocked
                ? 'Input Data Sekolah (Kunci Dibuka Superuser)'
                : lockIdentity && lockBosp
                ? 'Data Sekolah (Terkunci)'
                : lockIdentity
                ? 'Input Penerimaan Dana BOSP 2027'
                : 'Input Data Sekolah'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs font-medium text-emerald-700">
            Memuat data master sekolah...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {(hasSchoolData || hasBospData) && isSuperuser && !superuserUnlocked && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-amber-900 text-[11px] leading-relaxed">
                  Form ini terkunci untuk operator biasa. Sebagai <strong>Superuser</strong>, Anda
                  dapat membuka kunci untuk mengoreksi data.
                </span>
                <button
                  type="button"
                  onClick={() => setSuperuserUnlocked(true)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Buka Kunci Edit</span>
                </button>
              </div>
            )}

            {superuserUnlocked && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] leading-relaxed">
                <strong>Kunci Dibuka (Mode Superuser):</strong> Seluruh kolom kini dapat diubah.
                Catatan: pastikan layanan Database sekolah sudah versi terbaru agar perubahan
                identitas dapat disimpan.
              </div>
            )}

            {isIdentityOpened && !superuserUnlocked && hasSchoolData && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] leading-relaxed">
                <strong>Kunci Identitas Dibuka Superuser:</strong> Superadmin mengizinkan Anda
                memperbarui data identitas sekolah dan pagu BOSP untuk sementara agar tersimpan ke
                Database.
              </div>
            )}

            <p className="text-slate-500">
              {superuserUnlocked
                ? 'Silakan perbarui data sekolah dan pagu BOSP 2027 di bawah ini.'
                : isIdentityOpened && hasSchoolData
                ? 'Identitas sekolah sedang dibuka oleh Superuser. Silakan perbarui data identitas dan pagu BOSP di bawah ini.'
                : lockIdentity && lockBosp
                ? 'Data sudah terisi lengkap dan terkunci otomatis (hubungi Superuser bila perlu ubah).'
                : lockIdentity
                ? 'Identitas sekolah sudah terkunci. Masukkan nominal Penerimaan Dana BOSP Tahun 2027.'
                : 'Masukkan identitas sekolah dan pagu Penerimaan Dana BOSP Tahun 2027.'}
            </p>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                required
                disabled={lockIdentity}
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Sekolah</label>
              <input
                type="text"
                required
                disabled={lockIdentity}
                value={form.sekolah}
                onChange={(e) => setForm({ ...form, sekolah: e.target.value })}
                placeholder="Contoh: SDN 2 Cisomang"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kepala Sekolah</label>
                <input
                  type="text"
                  required
                  disabled={lockIdentity}
                  value={form.kepala}
                  onChange={(e) => setForm({ ...form, kepala: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.nipKepala}
                  onChange={(e) => setForm({ ...form, nipKepala: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bendahara</label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.bendahara}
                  onChange={(e) => setForm({ ...form, bendahara: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP Bendahara</label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.nipBendahara}
                  onChange={(e) => setForm({ ...form, nipBendahara: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Komite Sekolah</label>
              <input
                type="text"
                disabled={lockIdentity}
                value={form.komite}
                onChange={(e) => setForm({ ...form, komite: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pengawas Bina</label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.pengawas}
                  onChange={(e) => setForm({ ...form, pengawas: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NIP Pengawas Bina</label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.nipPengawas}
                  onChange={(e) => setForm({ ...form, nipPengawas: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kecamatan{' '}
                  <span className="font-normal text-slate-400">(opsional, untuk Analisis Buku)</span>
                </label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.kecamatan || ''}
                  onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                  placeholder="Contoh: Cikalongwetan"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kabupaten / Kota{' '}
                  <span className="font-normal text-slate-400">(opsional, untuk Analisis Buku)</span>
                </label>
                <input
                  type="text"
                  disabled={lockIdentity}
                  value={form.kabupaten || ''}
                  onChange={(e) => setForm({ ...form, kabupaten: e.target.value })}
                  placeholder="Contoh: Bandung Barat"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="block font-bold text-emerald-700 mb-1">
                Penerimaan Dana BOSP Tahun 2027 (Rp)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                disabled={lockBosp}
                value={form.penerimaanBosp}
                onChange={(e) => setForm({ ...form, penerimaanBosp: e.target.value })}
                placeholder="Contoh: 140160000"
                className="w-full px-3 py-2 border border-emerald-300 bg-emerald-50/40 rounded-xl font-mono font-semibold tabular-nums disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-500 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
              >
                Tutup
              </button>
              {!(lockIdentity && lockBosp) && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? 'Menyimpan...'
                    : superuserUnlocked
                    ? 'Simpan Perubahan (Superuser)'
                    : 'Simpan'}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

interface UploadPegawaiModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const UploadPegawaiModal: React.FC<UploadPegawaiModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleUpload = async () => {
    if (!file) {
      onNotify('Silakan pilih file Data Pegawai terlebih dahulu.', 'error');
      return;
    }
    setBusy(true);
    try {
      let csvContent = '';
      if (file.name.toLowerCase().endsWith('.xlsx') || file.name.toLowerCase().endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        csvContent = XLSX.utils.sheet_to_csv(ws);
      } else {
        csvContent = await file.text();
      }
      await callArbGasApi('importDataPegawaiFromCSV', { csvContent }, apiOptions);
      onNotify('Data pegawai berhasil diimpor ke Database.', 'success');
      setFile(null);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah data pegawai.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Unggah File Data Pegawai</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Pilih file Excel (.xlsx, .xls) atau CSV berisi kolom{' '}
          <span className="font-mono text-slate-700">
            Nama | NUPTK | JK | Tempat Lahir | Tanggal Lahir | NIP
          </span>
          .
        </p>
        <input
          type="file"
          accept=".xlsx,.xls,.csv,.txt"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
        />
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleUpload}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Mengunggah...' : 'Proses & Unggah'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface UploadRaporModalProps {
  isOpen: boolean;
  isSuperuser?: boolean;
  isLocked?: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onUploaded?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const UploadRaporModal: React.FC<UploadRaporModalProps> = ({
  isOpen,
  isSuperuser = false,
  isLocked = false,
  apiOptions,
  onClose,
  onUploaded,
  onNotify,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [superuserUnlocked, setSuperuserUnlocked] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSuperuserUnlocked(false);
      setFile(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const effectivelyLocked = Boolean(isLocked && !superuserUnlocked);

  const handleUpload = async () => {
    if (effectivelyLocked) {
      onNotify(
        'Upload Rapor Pendidikan sedang dikunci. Hubungi Superuser untuk membuka akses upload.',
        'error'
      );
      return;
    }
    if (!file) {
      onNotify('Silakan pilih file Excel Rapor Pendidikan terlebih dahulu.', 'error');
      return;
    }
    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const targetSheetName =
        wb.SheetNames.find((n) => n.trim().toLowerCase().includes('2.2 rekom. prioritas')) ||
        wb.SheetNames[0];
      const ws = wb.Sheets[targetSheetName];
      const csvContent = XLSX.utils.sheet_to_csv(ws);
      await callArbGasApi(
        'importRaporPendidikan',
        {
          csvContent,
          forceUnlock: Boolean(isSuperuser && superuserUnlocked),
        },
        apiOptions
      );
      onNotify(
        'Data Rekomendasi Prioritas Rapor Pendidikan berhasil disimpan. Tombol Upload Rapor kini dikunci otomatis.',
        'success'
      );
      setFile(null);
      onUploaded?.();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses file Rapor.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <CloudUpload className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Unggah File Rapor Pendidikan</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isLocked && !superuserUnlocked && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <div className="flex items-start gap-2 text-xs text-amber-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <p className="font-bold">Upload Rapor Pendidikan Dikunci</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Rapor Pendidikan sudah pernah diunggah atau dikunci oleh Superuser.{' '}
                  {isSuperuser
                    ? 'Sebagai Superuser, Anda dapat membuka sementara atau membuka kunci permanen dari daftar sekolah Superuser.'
                    : 'Hubungi Superuser apabila perlu mengunggah ulang Rapor Pendidikan.'}
                </p>
              </div>
            </div>
            {isSuperuser && (
              <button
                type="button"
                onClick={() => setSuperuserUnlocked(true)}
                className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Buka Sementara sebagai Superuser</span>
              </button>
            )}
          </div>
        )}

        {isLocked && superuserUnlocked && (
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-[11px] font-semibold text-emerald-800">
            <Unlock className="w-3.5 h-3.5 shrink-0" />
            <span>Akses upload ulang dibuka sementara oleh Superuser.</span>
          </div>
        )}

        <p className="text-xs text-slate-500">
          Pilih file Excel Rapor Pendidikan (.xlsx / .xls). Sistem otomatis membaca tab{' '}
          <span className="font-mono text-slate-700">2.2 Rekom. Prioritas</span>. Setelah berhasil
          diunggah, tombol Upload Rapor akan otomatis mengunci.
        </p>
        <input
          type="file"
          accept=".xlsx,.xls"
          disabled={effectivelyLocked || busy}
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={busy || effectivelyLocked}
            onClick={handleUpload}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {busy ? 'Memproses...' : effectivelyLocked ? 'Terkunci' : 'Proses & Simpan Rapor'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface RapbsParsedPreview {
  sheetName: string;
  rows: Array<Array<string | number>>;
  tahunAnggaran: string;
  npsn: string;
  penerimaanCount: number;
  belanjaCount: number;
  totalPenerimaan: number;
  totalBelanja: number;
  tahap1Belanja: number;
  tahap2Belanja: number;
  sampleRows: Array<{ rowNum: number; cells: string[] }>;
}

const parseRapbsNumCell = (v: unknown): number => {
  if (typeof v === 'number' && !isNaN(v)) return v;
  const s = String(v ?? '').trim();
  if (!s || s === '-') return 0;
  const isNeg = /^\(.*\)$/.test(s) || /^-\s*/.test(s);
  let cleaned = s.replace(/[^0-9,.-]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes('.') && cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes('.')) {
    const dp = cleaned.split('.');
    if (dp.length > 2 || dp[dp.length - 1].length === 3) {
      cleaned = cleaned.replace(/\./g, '');
    }
  } else if (cleaned.includes(',')) {
    const cp = cleaned.split(',');
    if (cp[cp.length - 1].length <= 2) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }
  const n = parseFloat(cleaned.replace(/-/g, ''));
  if (isNaN(n)) return 0;
  return isNeg ? -n : n;
};

const extractRapbsWorksheetRows = (
  ws: XLSX.WorkSheet,
  sheetName: string
): RapbsParsedPreview => {
  const ref = ws['!ref'];
  if (!ref) {
    return {
      sheetName,
      rows: [],
      tahunAnggaran: '',
      npsn: '',
      penerimaanCount: 0,
      belanjaCount: 0,
      totalPenerimaan: 0,
      totalBelanja: 0,
      tahap1Belanja: 0,
      tahap2Belanja: 0,
      sampleRows: [],
    };
  }
  const range = XLSX.utils.decode_range(ref);
  const maxRow = Math.min(range.e.r, 5999);
  const rawRows: Array<Array<string | number>> = [];

  for (let r = 0; r <= maxRow; r++) {
    const outRow: Array<string | number> = [];
    for (let c = 0; c < 10; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (!cell || cell.v === undefined || cell.v === null) {
        outRow.push('');
        continue;
      }
      // Kolom B (1) & C (2): selalu ambil teks terformat agar nol di depan ("02.02.01", "4.3.1.01.") tidak hilang
      if (c === 1 || c === 2) {
        outRow.push(String(cell.w !== undefined ? cell.w : cell.v).trim());
        continue;
      }
      // Kolom numerik (E=Volume, G=Tarif, H=Jumlah, I=Tahap 1, J=Tahap 2)
      if (cell.t === 'n' && typeof cell.v === 'number' && !isNaN(cell.v)) {
        outRow.push(cell.v);
        continue;
      }
      const txt = String(cell.w !== undefined ? cell.w : cell.v).trim();
      outRow.push(txt);
    }
    rawRows.push(outRow);
  }

  let lastNonEmpty = -1;
  for (let i = rawRows.length - 1; i >= 0; i--) {
    if (rawRows[i].some((v) => v !== '' && v !== null && v !== undefined)) {
      lastNonEmpty = i;
      break;
    }
  }
  const rows = lastNonEmpty >= 0 ? rawRows.slice(0, lastNonEmpty + 1) : [];

  let tahunAnggaran = '';
  let npsn = '';
  let sectionMode: '' | 'PENERIMAAN' | 'BELANJA' = '';
  let penerimaanCount = 0;
  let belanjaCount = 0;
  let totalPenerimaan = 0;
  let totalBelanja = 0;
  let tahap1Belanja = 0;
  let tahap2Belanja = 0;
  const sampleRows: Array<{ rowNum: number; cells: string[] }> = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const sA = String(row[0] ?? '').trim();
    const sB = String(row[1] ?? '').trim();
    const joined = row.slice(0, 5).map((v) => String(v ?? '')).join(' ').trim();

    if (i < 12) {
      if (!tahunAnggaran) {
        const mTa = joined.match(/tahun\s*anggaran\s*:?\s*(20\d{2})/i);
        if (mTa) tahunAnggaran = mTa[1];
      }
      if (!npsn) {
        const mNpsn = joined.match(/npsn\s*:?\s*(\d{6,10})/i);
        if (mNpsn) npsn = mNpsn[1];
      }
    }

    const headUpper = `${sA} ${sB}`.toUpperCase();
    if (headUpper.includes('A. PENERIMAAN')) {
      sectionMode = 'PENERIMAAN';
    } else if (headUpper.includes('TOTAL PENERIMAAN')) {
      sectionMode = '';
    } else if (headUpper.includes('B. BELANJA')) {
      sectionMode = 'BELANJA';
    } else if (sectionMode === 'PENERIMAAN' && /^4\./.test(sB)) {
      penerimaanCount++;
      const rt1 = parseRapbsNumCell(row[8]);
      const rt2 = parseRapbsNumCell(row[9]);
      totalPenerimaan += parseRapbsNumCell(row[7]) || rt1 + rt2;
    } else if (sectionMode === 'BELANJA' && /^5\./.test(sB)) {
      belanjaCount++;
      const bt1 = parseRapbsNumCell(row[8]);
      const bt2 = parseRapbsNumCell(row[9]);
      tahap1Belanja += bt1;
      tahap2Belanja += bt2;
      totalBelanja += parseRapbsNumCell(row[7]) || bt1 + bt2;
    }

    if (
      sampleRows.length < 12 &&
      row.some((v) => String(v ?? '').trim() !== '') &&
      (i < 5 || /^4\./.test(sB) || /^5\./.test(sB) || headUpper.includes('PENERIMAAN') || headUpper.includes('BELANJA'))
    ) {
      sampleRows.push({
        rowNum: i + 1,
        cells: row.map((v) =>
          typeof v === 'number' ? v.toLocaleString('id-ID') : String(v ?? '')
        ),
      });
    }
  }

  return {
    sheetName,
    rows,
    tahunAnggaran,
    npsn,
    penerimaanCount,
    belanjaCount,
    totalPenerimaan,
    totalBelanja,
    tahap1Belanja,
    tahap2Belanja,
    sampleRows,
  };
};

interface UploadRkasArkasModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onUploaded?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const UploadRkasArkasModal: React.FC<UploadRkasArkasModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onUploaded,
  onNotify,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [parsed, setParsed] = useState<RapbsParsedPreview | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFile(null);
      setWorkbook(null);
      setSheetNames([]);
      setSelectedSheet('');
      setParsed(null);
      setReadingFile(false);
      setUploading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const formatRpSimple = (n: number) => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    if (!f) {
      setWorkbook(null);
      setSheetNames([]);
      setSelectedSheet('');
      setParsed(null);
      return;
    }
    setReadingFile(true);
    try {
      const buffer = await f.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', raw: true });
      const names = wb.SheetNames || [];
      if (names.length === 0) {
        throw new Error('File tidak memiliki sheet yang dapat dibaca.');
      }
      const preferred =
        names.find((n) => /rapbs|arkas|kertas\s*kerja|rkas/i.test(n.trim())) || names[0];
      setWorkbook(wb);
      setSheetNames(names);
      setSelectedSheet(preferred);
      const preview = extractRapbsWorksheetRows(wb.Sheets[preferred], preferred);
      setParsed(preview);
    } catch (err) {
      setWorkbook(null);
      setSheetNames([]);
      setSelectedSheet('');
      setParsed(null);
      onNotify(
        err instanceof Error ? err.message : 'Gagal membaca file RAPBS Tahap dari ARKAS.',
        'error'
      );
    } finally {
      setReadingFile(false);
    }
  };

  const handleSheetChange = (nextSheet: string) => {
    setSelectedSheet(nextSheet);
    if (!workbook || !workbook.Sheets[nextSheet]) return;
    setParsed(extractRapbsWorksheetRows(workbook.Sheets[nextSheet], nextSheet));
  };

  const handleUpload = async () => {
    if (!parsed || parsed.rows.length === 0) {
      onNotify('Silakan pilih file Excel/CSV RAPBS Tahap dari ARKAS terlebih dahulu.', 'error');
      return;
    }
    setUploading(true);
    try {
      const res = await callArbGasApi<{
        sheetName?: string;
        rowCount?: number;
        belanjaCount?: number;
      }>(
        'importRapbsArkas',
        {
          fileName: file?.name || '',
          sheetName: parsed.sheetName,
          rows: parsed.rows,
          tahunAnggaran: parsed.tahunAnggaran,
          npsn: parsed.npsn,
          penerimaanCount: parsed.penerimaanCount,
          belanjaCount: parsed.belanjaCount,
          totalPenerimaan: parsed.totalPenerimaan,
          totalBelanja: parsed.totalBelanja,
          tahap1Belanja: parsed.tahap1Belanja,
          tahap2Belanja: parsed.tahap2Belanja,
        },
        { ...(apiOptions || {}), timeoutMs: 45000 }
      );
      const count = res?.rowCount ?? parsed.rows.length;
      const targetSheet = res?.sheetName || 'ARKAS';
      onNotify(
        `Berhasil mengunggah ${count} baris RAPBS Tahap ke sheet ${targetSheet} (kolom A–J).`,
        'success'
      );
      onUploaded?.();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah data RAPBS Tahap.';
      if (/tidak dikenali.*importRapbsArkas/i.test(msg)) {
        onNotify(
          'Kode GS sekolah belum memiliki fitur importRapbsArkas. Perbarui Code-Sekolah.gs lalu Deploy New Version.',
          'error'
        );
      } else {
        onNotify(msg, 'error');
      }
    } finally {
      setUploading(false);
    }
  };

  const selisih = parsed ? parsed.totalPenerimaan - parsed.totalBelanja : 0;
  const colHeaders = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

  return (
    <div className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                Upload RKAS — RAPBS Tahap dari ARKAS
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                Impor file RAPBS Tahap (.xlsx / .xls / .csv) langsung ke sheet ARKAS kolom A sampai J.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="leading-relaxed text-[11.5px]">
              <strong>Aman untuk rumus spreadsheet:</strong> Sistem hanya mengganti isi{' '}
              <span className="font-mono font-bold">kolom A–J</span> pada sheet{' '}
              <span className="font-mono font-bold">ARKAS</span>. Kolom pembatas{' '}
              <span className="font-mono font-bold">K</span> dan rumus Ringkasan Keuangan (
              <span className="font-mono font-bold">N–S</span>) tidak diubah.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className={sheetNames.length > 1 ? 'md:col-span-8' : 'md:col-span-12'}>
              <label className="block font-semibold text-slate-700 mb-1.5">
                Pilih File RAPBS Tahap (Export ARKAS)
              </label>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={uploading || readingFile}
                onChange={handleFileChange}
                className="w-full text-xs text-slate-600 border border-slate-200 rounded-xl p-1.5 file:mr-3 file:py-1.5 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-800 hover:file:bg-emerald-100 cursor-pointer disabled:opacity-50"
              />
            </div>
            {sheetNames.length > 1 && (
              <div className="md:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Pilih Tab Sheet
                </label>
                <select
                  value={selectedSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  disabled={uploading || readingFile}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs focus:outline-none focus:border-emerald-600"
                >
                  {sheetNames.map((nm) => (
                    <option key={nm} value={nm}>
                      {nm}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {readingFile && (
            <div className="py-8 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
              <span>Membaca struktur kolom A–J dari file...</span>
            </div>
          )}

          {!readingFile && parsed && parsed.rows.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                    Baris (A–J)
                  </p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">
                    {parsed.rows.length.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {parsed.tahunAnggaran ? `TA ${parsed.tahunAnggaran}` : 'Tab: ' + parsed.sheetName}
                    {parsed.npsn ? ` · ${parsed.npsn}` : ''}
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                    Penerimaan
                  </p>
                  <p className="text-sm font-bold text-emerald-800 mt-0.5">
                    {formatRpSimple(parsed.totalPenerimaan)}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {parsed.penerimaanCount} kode sumber dana
                  </p>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
                    Total Belanja
                  </p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {formatRpSimple(parsed.totalBelanja)}
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {parsed.belanjaCount} rincian item (T1+T2)
                  </p>
                </div>
                <div
                  className={`p-3 border rounded-xl ${
                    parsed.totalPenerimaan > 0 && selisih === 0
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-600">
                    Selisih (A − B)
                  </p>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {formatRpSimple(selisih)}
                  </p>
                  <p className="text-[10.5px] text-slate-600">
                    T1: {formatRpSimple(parsed.tahap1Belanja)} · T2: {formatRpSimple(parsed.tahap2Belanja)}
                  </p>
                </div>
              </div>

              {parsed.belanjaCount === 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-[11px] text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    Baris rekening belanja (kode <span className="font-mono">5.x</span>) belum
                    terdeteksi otomatis. Pastikan tab yang dipilih benar-benar format RAPBS Tahap
                    ARKAS sebelum mengunggah.
                  </span>
                </div>
              )}

              <div>
                <p className="text-[11px] font-bold text-slate-600 mb-1.5">
                  Pratinjau Sampel Data (Kolom A–J)
                </p>
                <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-[10.5px] border-collapse">
                    <thead className="bg-slate-100 sticky top-0">
                      <tr>
                        <th className="px-2 py-1.5 border-b border-r border-slate-200 text-slate-500 font-semibold text-center">
                          Brs
                        </th>
                        {colHeaders.map((ch) => (
                          <th
                            key={ch}
                            className="px-2 py-1.5 border-b border-r last:border-r-0 border-slate-200 text-slate-700 font-bold text-center whitespace-nowrap"
                          >
                            {ch}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {parsed.sampleRows.map((sr) => (
                        <tr key={sr.rowNum} className="odd:bg-white even:bg-slate-50/70">
                          <td className="px-2 py-1 border-b border-r border-slate-200 text-slate-400 text-center font-mono">
                            {sr.rowNum}
                          </td>
                          {sr.cells.map((val, cIdx) => (
                            <td
                              key={cIdx}
                              className={`px-2 py-1 border-b border-r last:border-r-0 border-slate-200 max-w-[180px] truncate ${
                                cIdx >= 6 ? 'text-right font-mono' : 'text-left'
                              }`}
                              title={val}
                            >
                              {val || <span className="text-slate-300">-</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {!readingFile && !parsed && (
            <div className="py-10 border-2 border-dashed border-slate-200 rounded-2xl text-center text-slate-400 space-y-1.5">
              <FileSpreadsheet className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-semibold text-slate-500">
                Belum ada file RAPBS Tahap yang dipilih
              </p>
              <p className="text-[11px]">
                Unggah file export <strong>RAPBS Tahap</strong> (.xlsx / .xls / .csv) dari aplikasi ARKAS.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <span className="text-[11px] text-slate-500">
            Target: Sheet <strong className="text-slate-700">ARKAS</strong> (Kolom A–J)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="px-4 py-2 bg-slate-200/80 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={uploading || readingFile || !parsed || parsed.rows.length === 0}
              onClick={handleUpload}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {uploading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengunggah ke ARKAS...</span>
                </>
              ) : (
                <>
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Proses &amp; Unggah ke ARKAS</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const cleanKotaName = (raw?: string): string =>
  String(raw || '')
    .trim()
    .replace(/^(kabupaten|kab\.?|kota)\s+/i, '')
    .trim();

interface DownloadDokumenModalProps {
  isOpen: boolean;
  schoolId?: string;
  defaultKota?: string;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const DownloadDokumenModal: React.FC<DownloadDokumenModalProps> = ({
  isOpen,
  schoolId,
  defaultKota,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const kotaStorageKey = `arb_kota_titimangsa_${schoolId || 'default'}`;
  const [kotaAnalisis, setKotaAnalisis] = useState(() => {
    try {
      const saved = localStorage.getItem(kotaStorageKey);
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return cleanKotaName(defaultKota) || 'Bandung Barat';
  });
  const [tglAnalisis, setTglAnalisis] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [tglVerifikasi, setTglVerifikasi] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const rktProfileStorageKey = `arb_rkt_profile_${schoolId || 'default'}`;
  const [loading, setLoading] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [links, setLinks] = useState<ArbDownloadLinks>({});
  const [rktData, setRktData] = useState<RktDocumentData | null>(null);
  const [rktLoading, setRktLoading] = useState(false);
  const [previewDocType, setPreviewDocType] = useState<'rkt' | 'rkjm' | 'eds' | 'penetapan_snp' | null>(null);
  const [rktProfile, setRktProfile] = useState<RktCustomProfile>(() =>
    buildDefaultRktProfile(null)
  );

  useEffect(() => {
    const cleaned = cleanKotaName(defaultKota);
    if (!cleaned) return;
    try {
      const saved = localStorage.getItem(kotaStorageKey);
      if (!saved) {
        setKotaAnalisis(cleaned);
      }
    } catch {
      setKotaAnalisis(cleaned);
    }
  }, [defaultKota, kotaStorageKey]);

  const mergeProfileWithDefaults = (
    data: RktDocumentData | null,
    storedRaw: string | null
  ): RktCustomProfile => {
    const defaults = buildDefaultRktProfile(data);
    if (!storedRaw) return defaults;
    try {
      const parsed = JSON.parse(storedRaw) as Partial<RktCustomProfile>;
      const merged: RktCustomProfile = { ...defaults };
      const kecClean = cleanKecamatanLabel(data?.master?.kecamatan).toLowerCase();
      (Object.keys(defaults) as Array<keyof RktCustomProfile>).forEach((key) => {
        if (key === 'misiList') return;
        const val = parsed[key];
        if (typeof val === 'string' && val.trim() !== '') {
          if (key === 'alamatJalan') {
            const trimmed = val.trim();
            const isRedundantKec =
              /^(kecamatan|kec\.?)\s+/i.test(trimmed) &&
              (!kecClean || trimmed.toLowerCase().includes(kecClean));
            if (isRedundantKec) return;
          }
          Object.assign(merged, { [key]: val });
        }
      });
      if (Array.isArray(parsed.misiList) && parsed.misiList.length > 0) {
        merged.misiList = parsed.misiList.map((m) => String(m ?? ''));
      } else {
        merged.misiList = [
          merged.misi1 || '',
          merged.misi2 || '',
          merged.misi3 || '',
          merged.misi4 || '',
        ];
      }
      if (typeof parsed.edsNomorSkTpmps === 'string') {
        merged.edsNomorSkTpmps = parsed.edsNomorSkTpmps;
      }
      if (typeof parsed.edsTanggalRapat === 'string') {
        merged.edsTanggalRapat = parsed.edsTanggalRapat;
      }
      if (typeof parsed.edsKetuaTpmpsNip === 'string') {
        merged.edsKetuaTpmpsNip = parsed.edsKetuaTpmpsNip;
      }
      if (Array.isArray(parsed.edsTpmps) && parsed.edsTpmps.length > 0) {
        merged.edsTpmps = parsed.edsTpmps;
      }
      if (Array.isArray(parsed.edsSnpItems) && parsed.edsSnpItems.length > 0) {
        merged.edsSnpItems = parsed.edsSnpItems;
      }
      if (Array.isArray(parsed.edsInternalItems) && parsed.edsInternalItems.length > 0) {
        merged.edsInternalItems = parsed.edsInternalItems;
      }
      if (Array.isArray(parsed.edsMonevItems) && parsed.edsMonevItems.length > 0) {
        merged.edsMonevItems = parsed.edsMonevItems;
      }
      if (parsed.edsMonevPeriode === 'tengah' || parsed.edsMonevPeriode === 'akhir') {
        merged.edsMonevPeriode = parsed.edsMonevPeriode;
      }
      if (typeof parsed.edsMonevTanggal === 'string') {
        merged.edsMonevTanggal = parsed.edsMonevTanggal;
      }
      if (Array.isArray(parsed.edsMonevReportItems) && parsed.edsMonevReportItems.length > 0) {
        merged.edsMonevReportItems = parsed.edsMonevReportItems;
      }
      if (typeof parsed.edsMonevDipertahankan === 'string') {
        merged.edsMonevDipertahankan = parsed.edsMonevDipertahankan;
      }
      if (typeof parsed.edsMonevDiperbaiki === 'string') {
        merged.edsMonevDiperbaiki = parsed.edsMonevDiperbaiki;
      }
      if (typeof parsed.edsMonevPembanding === 'string') {
        merged.edsMonevPembanding = parsed.edsMonevPembanding;
      }
      if (typeof parsed.penetapanNomorDokumen === 'string') {
        merged.penetapanNomorDokumen = parsed.penetapanNomorDokumen;
      }
      if (typeof parsed.penetapanTanggalRapat === 'string') {
        merged.penetapanTanggalRapat = parsed.penetapanTanggalRapat;
      }
      if (typeof parsed.penetapanTanggalTetap === 'string') {
        merged.penetapanTanggalTetap = parsed.penetapanTanggalTetap;
      }
      if (Array.isArray(parsed.penetapanSnpMatrix) && parsed.penetapanSnpMatrix.length > 0) {
        merged.penetapanSnpMatrix = parsed.penetapanSnpMatrix;
      }
      if (Array.isArray(parsed.penetapanInternalItems) && parsed.penetapanInternalItems.length > 0) {
        merged.penetapanInternalItems = parsed.penetapanInternalItems;
      }
      return merged;
    } catch {
      return defaults;
    }
  };

  const persistRktProfile = (next: RktCustomProfile) => {
    setRktProfile(next);
    try {
      localStorage.setItem(rktProfileStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const fetchRktData = async (): Promise<RktDocumentData | null> => {
    setRktLoading(true);
    try {
      const res = await callArbGasApi<RktDocumentData>(
        'getRktDocumentData',
        {},
        { ...(apiOptions || {}), timeoutMs: 45000 }
      );
      let enriched = res;
      if (res && (!res.raporSummary || res.raporSummary.length === 0)) {
        try {
          const raporList = await callArbGasApi<RaporIdentifikasiItem[]>(
            'getIdentifikasiList',
            {},
            { ...(apiOptions || {}), timeoutMs: 15000 }
          );
          if (Array.isArray(raporList) && raporList.length > 0) {
            const seen = new Set<string>();
            const summary: RktRaporSummaryItem[] = [];
            for (const r of raporList) {
              const idText = String(r.identifikasi || '').trim();
              if (!idText) continue;
              const m = idText.match(/^([A-Z]\.\d+(?:\.\d+)?)\b\s*(.*)$/i);
              const kode = (m?.[1] || '').toUpperCase() || String(summary.length + 1);
              if (seen.has(kode)) continue;
              seen.add(kode);
              const parsedDelta = parseRaporDeltaAndPrior(r.capaian, r.skor);
              summary.push({
                kode,
                identifikasi: (m?.[2] || idText).trim(),
                capaian: r.capaian || '-',
                skor: r.skor || '-',
                skorLalu: parsedDelta.skorLalu,
                delta: parsedDelta.delta,
                label: r.kategoriAP || '-',
                akarMasalah: r.akarMasalah || '-',
                kegiatanBenahi: r.kegiatanBenahi || '-',
                inspirasiSpesifik: r.inspirasiSpesifik || '',
              });
            }
            enriched = { ...res, raporSummary: summary };
          }
        } catch {
          // ignore fallback error
        }
      }
      setRktData(enriched);
      let savedRaw: string | null = null;
      try {
        savedRaw = localStorage.getItem(rktProfileStorageKey);
      } catch {
        // ignore
      }
      setRktProfile(mergeProfileWithDefaults(enriched, savedRaw));
      return enriched;
    } catch {
      // Fallback jika GAS belum diupdate dengan endpoint getRktDocumentData
      let savedRaw: string | null = null;
      try {
        savedRaw = localStorage.getItem(rktProfileStorageKey);
      } catch {
        // ignore
      }
      setRktProfile((prev) => mergeProfileWithDefaults(null, savedRaw) || prev);
      return null;
    } finally {
      setRktLoading(false);
    }
  };

  const fetchLinks = async (verifStr: string, analisisStr: string, kotaStr = kotaAnalisis) => {
    setLoading(true);
    try {
      const [res] = await Promise.all([
        callArbGasApi<ArbDownloadLinks>(
          'getDownloadLinks',
          {
            tglVerifikasiStr: verifStr,
            tglAnalisisStr: analisisStr,
            kotaAnalisisStr: cleanKotaName(kotaStr),
          },
          { ...(apiOptions || {}), timeoutMs: 45000 }
        ),
        fetchRktData(),
      ]);
      setLinks(res || {});
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyiapkan dokumen.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchLinks(tglVerifikasi, tglAnalisis, kotaAnalisis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo]);

  const handlePrivateDownload = async (
    docKey: 'irb' | 'rkjp' | 'arkas' | 'honor' | 'kegiatanGugus' | 'buku' | 'sarpras',
    format: 'xlsx' | 'pdf'
  ) => {
    const activeId = `${docKey}-${format}`;
    setDownloadingKey(activeId);
    try {
      const res = await callArbGasApi<ArbDownloadedFile>(
        'downloadDocumentFile',
        {
          docKey,
          format,
          tglVerifikasiStr: tglVerifikasi,
          tglAnalisisStr: tglAnalisis,
          kotaAnalisisStr: cleanKotaName(kotaAnalisis),
        },
        { ...(apiOptions || {}), timeoutMs: 120000 }
      );
      if (!res || !res.base64) {
        throw new Error('Server tidak mengembalikan isi file.');
      }

      const binaryStr = atob(res.base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i += 1) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], {
        type:
          res.mimeType ||
          (format === 'xlsx'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : 'application/pdf'),
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = res.fileName || `${docKey}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Berhasil mengunduh ${anchor.download}.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengunduh dokumen privat.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const ensureRktData = async (): Promise<RktDocumentData> => {
    if (rktData) return rktData;
    const fetched = await fetchRktData();
    if (fetched) return fetched;
    return {
      supportsRktPdf: false,
      master: null,
      irbItems: [],
      rkjpItems: [],
      arkasAgg: [],
      gtkTotal: 0,
      sarprasItems: [],
      siswaEstimate: null,
      kotaTitimangsa: cleanKotaName(kotaAnalisis),
    };
  };

  const printHtmlViaHiddenIframe = (htmlContent: string) => {
    const iframe = document.createElement('iframe');
    iframe.className = 'fixed right-0 bottom-0 w-0 h-0 border-0 opacity-0 pointer-events-none';
    document.body.appendChild(iframe);
    const cleanup = () => {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 2000);
    };
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        onNotify('Dialog cetak diblokir oleh browser. Gunakan tombol Unduh Word (.doc).', 'error');
      } finally {
        cleanup();
      }
    };
    iframe.srcdoc = htmlContent;
  };

  const makeRktFileBaseName = (data: RktDocumentData) => {
    const schoolSlug = String(data.master?.sekolah || 'Sekolah')
      .trim()
      .replace(/[^\w\-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const tahunSlug = String(rktProfile.tahunPelajaran || '2026_2027')
      .replace(/[^\d]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return `RKT_PBD_${tahunSlug || '2026_2027'}_${schoolSlug || 'Sekolah'}`;
  };

  const handleDownloadRktWord = async () => {
    setDownloadingKey('rkt-doc');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildRktHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forWord: true,
      });
      const fileName = `${makeRktFileBaseName(activeData)}.doc`;
      const blob = new Blob(['\ufeff', htmlContent], {
        type: 'application/msword;charset=utf-8',
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Berhasil mengunduh ${fileName}.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat dokumen Word RKT.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const makeRkjmFileBaseName = (data: RktDocumentData) => {
    const schoolSlug = String(data.master?.sekolah || 'Sekolah')
      .trim()
      .replace(/[^\w\-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const periodeSlug = String(rktProfile.periodeRkjm || '2026_2029')
      .replace(/[^\d]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return `RKJM_${periodeSlug || '2026_2029'}_${schoolSlug || 'Sekolah'}`;
  };

  const handleDownloadRkjmWord = async () => {
    setDownloadingKey('rkjm-doc');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildRkjmHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forWord: true,
      });
      const fileName = `${makeRkjmFileBaseName(activeData)}.doc`;
      const blob = new Blob(['\ufeff', htmlContent], {
        type: 'application/msword;charset=utf-8',
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Berhasil mengunduh ${fileName}.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat dokumen Word RKJM.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadRkjmPdf = async (forceBrowserPrint = false) => {
    setDownloadingKey('rkjm-pdf');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildRkjmHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forPdf: true,
      });
      const baseName = makeRkjmFileBaseName(activeData);

      if (!forceBrowserPrint && activeData.supportsRktPdf) {
        const res = await callArbGasApi<ArbDownloadedFile>(
          'downloadRktPdf',
          {
            fileName: baseName,
            htmlContent,
          },
          { ...(apiOptions || {}), timeoutMs: 120000 }
        );
        if (res && res.base64) {
          const binaryStr = atob(res.base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i += 1) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], {
            type: res.mimeType || 'application/pdf',
          });
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = res.fileName || `${baseName}.pdf`;
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
          onNotify(`Berhasil mengunduh ${anchor.download}.`, 'success');
          return;
        }
      }

      printHtmlViaHiddenIframe(htmlContent);
      onNotify('Membuka dialog cetak browser (pilih "Simpan sebagai PDF").', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengekspor dokumen RKJM PDF.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const makeEdsFileBaseName = (data: RktDocumentData) => {
    const schoolSlug = String(data.master?.sekolah || 'Sekolah')
      .trim()
      .replace(/[^\w\-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const taArkas = String(data.arkasSheetData?.summary?.tahunAnggaran || '').trim();
    const mTa = String(rktProfile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
    const tahun = /^20\d{2}$/.test(taArkas) ? taArkas : mTa?.[1] || '2027';
    return `EDS_Lengkap_8SNP_${tahun}_${schoolSlug || 'Sekolah'}`;
  };

  const makePenetapanSnpFileBaseName = (data: RktDocumentData) => {
    const schoolSlug = String(data.master?.sekolah || 'Sekolah')
      .trim()
      .replace(/[^\w\-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const taArkas = String(data.arkasSheetData?.summary?.tahunAnggaran || '').trim();
    const mTa = String(rktProfile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
    const tahun = /^20\d{2}$/.test(taArkas) ? taArkas : mTa?.[1] || '2027';
    return `Penetapan_Standar_Mutu_8SNP_${tahun}_${schoolSlug || 'Sekolah'}`;
  };

  const handleDownloadPenetapanSnpWord = async () => {
    setDownloadingKey('penetapan-doc');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildPenetapanSnpHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forWord: true,
      });
      const fileName = `${makePenetapanSnpFileBaseName(activeData)}.doc`;
      const blob = new Blob(['\ufeff', htmlContent], {
        type: 'application/msword;charset=utf-8',
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Berhasil mengunduh ${fileName}.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat dokumen Word Penetapan SNP.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadPenetapanSnpPdf = async (forceBrowserPrint = false) => {
    setDownloadingKey('penetapan-pdf');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildPenetapanSnpHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forPdf: true,
      });
      const baseName = makePenetapanSnpFileBaseName(activeData);

      if (!forceBrowserPrint && activeData.supportsRktPdf) {
        const res = await callArbGasApi<ArbDownloadedFile>(
          'downloadRktPdf',
          {
            fileName: baseName,
            htmlContent,
          },
          { ...(apiOptions || {}), timeoutMs: 120000 }
        );
        if (res && res.base64) {
          const binaryStr = atob(res.base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i += 1) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], {
            type: res.mimeType || 'application/pdf',
          });
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = res.fileName || `${baseName}.pdf`;
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
          onNotify(`Berhasil mengunduh ${anchor.download}.`, 'success');
          return;
        }
      }

      printHtmlViaHiddenIframe(htmlContent);
      onNotify('Membuka dialog cetak browser (pilih "Simpan sebagai PDF").', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengekspor dokumen Penetapan SNP PDF.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadEdsWord = async () => {
    setDownloadingKey('eds-doc');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildEdsHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forWord: true,
      });
      const fileName = `${makeEdsFileBaseName(activeData)}.doc`;
      const blob = new Blob(['\ufeff', htmlContent], {
        type: 'application/msword;charset=utf-8',
      });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      onNotify(`Berhasil mengunduh ${fileName}.`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal membuat dokumen Word EDS.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadEdsPdf = async (forceBrowserPrint = false) => {
    setDownloadingKey('eds-pdf');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildEdsHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forPdf: true,
      });
      const baseName = makeEdsFileBaseName(activeData);

      if (!forceBrowserPrint && activeData.supportsRktPdf) {
        const res = await callArbGasApi<ArbDownloadedFile>(
          'downloadRktPdf',
          {
            fileName: baseName,
            htmlContent,
          },
          { ...(apiOptions || {}), timeoutMs: 120000 }
        );
        if (res && res.base64) {
          const binaryStr = atob(res.base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i += 1) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], {
            type: res.mimeType || 'application/pdf',
          });
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = res.fileName || `${baseName}.pdf`;
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
          onNotify(`Berhasil mengunduh ${anchor.download}.`, 'success');
          return;
        }
      }

      printHtmlViaHiddenIframe(htmlContent);
      onNotify('Membuka dialog cetak browser (pilih "Simpan sebagai PDF").', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengekspor dokumen EDS PDF.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadRktPdf = async (forceBrowserPrint = false) => {
    setDownloadingKey('rkt-pdf');
    try {
      const activeData = await ensureRktData();
      const htmlContent = buildRktHtmlDocument(activeData, rktProfile, {
        kotaAnalisis: cleanKotaName(kotaAnalisis),
        tglAnalisis,
        forPdf: true,
      });
      const baseName = makeRktFileBaseName(activeData);

      if (!forceBrowserPrint && activeData.supportsRktPdf) {
        const res = await callArbGasApi<ArbDownloadedFile>(
          'downloadRktPdf',
          {
            fileName: baseName,
            htmlContent,
          },
          { ...(apiOptions || {}), timeoutMs: 120000 }
        );
        if (res && res.base64) {
          const binaryStr = atob(res.base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i += 1) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], {
            type: res.mimeType || 'application/pdf',
          });
          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = res.fileName || `${baseName}.pdf`;
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
          onNotify(`Berhasil mengunduh ${anchor.download}.`, 'success');
          return;
        }
      }

      printHtmlViaHiddenIframe(htmlContent);
      onNotify('Membuka dialog cetak browser (pilih "Simpan sebagai PDF").', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengekspor dokumen RKT PDF.',
        'error'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  if (!isOpen) return null;

  const docs = [
    {
      key: 'irb' as const,
      title: 'Identifikasi Rapor (IRB)',
      sub: 'Identifikasi, Refleksi & Benahi',
    },
    {
      key: 'rkjp' as const,
      title: 'Lembar RKJP',
      sub: 'Rencana Kerja Jangka Pendek',
    },
    {
      key: 'arkas' as const,
      title: 'Lembar Kerja ARKAS',
      sub: 'Rincian Rancangan Belanja ARKAS',
    },
    {
      key: 'honor' as const,
      title: 'Analisis Honor',
      sub: 'Kebutuhan Jasa Honorarium',
    },
    {
      key: 'kegiatanGugus' as const,
      title: 'Cetak Analisis Kegiatan Gugus',
      sub: 'Lomba & Workshop/KKG/Bimtek Gugus',
    },
    {
      key: 'buku' as const,
      title: 'Cetak Analisis Buku',
      sub: 'Analisis Kebutuhan Buku Teks & Pengayaan',
    },
    {
      key: 'sarpras' as const,
      title: 'Cetak Analisis Sarpras',
      sub: 'Analisis Kebutuhan Sarana / Peralatan',
    },
  ];

  const isPrivateMode = Boolean(links.supportsPrivateDownload);

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-3.5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <FileDown className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Download Dokumen PBD 2027</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                <span>Kota / Kab. Titimangsa</span>
              </label>
              <input
                type="text"
                value={kotaAnalisis}
                onChange={(e) => {
                  const val = e.target.value;
                  setKotaAnalisis(val);
                  try {
                    localStorage.setItem(kotaStorageKey, val);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="Bandung Barat"
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                <span>Tanggal Analisis</span>
              </label>
              <input
                type="date"
                value={tglAnalisis}
                onChange={(e) => {
                  setTglAnalisis(e.target.value);
                  fetchLinks(tglVerifikasi, e.target.value, kotaAnalisis);
                }}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200">
            <label className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Tanggal Titimangsa Verifikasi</span>
            </label>
            <div className="flex gap-2">
              <input
                type="date"
                value={tglVerifikasi}
                onChange={(e) => {
                  setTglVerifikasi(e.target.value);
                  fetchLinks(e.target.value, tglAnalisis, kotaAnalisis);
                }}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => fetchLinks(tglVerifikasi, tglAnalisis, kotaAnalisis)}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg shrink-0 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                Terapkan
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Otomatis mengisi tanggal pembuatan analisis dan verifikasi Pengawas Bina di Database.
          </p>
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs font-medium text-emerald-700">
            Menyiapkan dokumen PDF &amp; Excel...
          </div>
        ) : (
          <div className="space-y-2">
            {docs.map((item) => {
              const pair = links[item.key];
              const pdfHref = pair?.pdf || '#';
              const xlsxHref = pair?.xlsx || '#';
              const isDemoAnchor = pdfHref.startsWith('#demo-');
              const usePrivateAction = isPrivateMode && !isDemoAnchor;
              const xlsxBusy = downloadingKey === `${item.key}-xlsx`;
              const pdfBusy = downloadingKey === `${item.key}-pdf`;
              const anyBusy = downloadingKey !== null;

              return (
                <div
                  key={item.key}
                  className="p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{item.sub}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {usePrivateAction ? (
                      <>
                        <button
                          type="button"
                          disabled={!pair || anyBusy}
                          onClick={() => handlePrivateDownload(item.key, 'xlsx')}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {xlsxBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileSpreadsheet className="w-3 h-3" />
                          )}
                          <span>{xlsxBusy ? 'Unduh...' : 'Excel'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!pair || anyBusy}
                          onClick={() => handlePrivateDownload(item.key, 'pdf')}
                          className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {pdfBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <FileText className="w-3 h-3" />
                          )}
                          <span>{pdfBusy ? 'Unduh...' : 'PDF'}</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <a
                          href={isDemoAnchor ? undefined : xlsxHref}
                          target={isDemoAnchor ? undefined : '_blank'}
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!pair || isDemoAnchor) {
                              e.preventDefault();
                              onNotify(
                                'Hubungkan Database aktif untuk mengunduh Excel.',
                                'info'
                              );
                            }
                          }}
                          className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          <span>Excel</span>
                        </a>
                        <a
                          href={isDemoAnchor ? undefined : pdfHref}
                          target={isDemoAnchor ? undefined : '_blank'}
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            if (!pair || isDemoAnchor) {
                              e.preventDefault();
                              onNotify(
                                'Hubungkan Database aktif untuk mengunduh PDF.',
                                'info'
                              );
                            }
                          }}
                          className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <FileText className="w-3 h-3" />
                          <span>PDF</span>
                        </a>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
            <div className="pt-2 mt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Dokumen Naskah Lengkap (Otomatis dari Database)
                </span>
                {rktData && (
                  <span className="text-[10px] font-semibold text-slate-500">
                    {rktData.irbItems.length} IRB • {rktData.rkjpItems.length} RKJP
                  </span>
                )}
              </div>

              <div className="p-3 rounded-xl border-2 border-emerald-200 bg-emerald-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Dokumen RKT PBD (Cover s.d. Pengesahan)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    8 halaman otomatis dari Identifikasi Rapor, RKJP, ARKAS, Pegawai &amp; Sarpras.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={async () => {
                      await ensureRktData();
                      setPreviewDocType('rkt');
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3 h-3 text-emerald-700" />
                    <span>Atur &amp; Pratinjau</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={handleDownloadRktWord}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'rkt-doc' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'rkt-doc' ? 'Unduh...' : 'Word (.doc)'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={() => handleDownloadRktPdf(false)}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'rkt-pdf' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'rkt-pdf' ? 'Unduh...' : 'PDF'}</span>
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl border-2 border-rose-200 bg-rose-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Dokumen RKJM 4 Tahun (Cover s.d. Bab VII)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    Naskah lengkap 4 tahun: Bab I–VII, Rapor Pendidikan, IFAS/EFAS, SWOT, 8 SNP &amp; Matriks 9 Komponen.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={async () => {
                      await ensureRktData();
                      setPreviewDocType('rkjm');
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3 h-3 text-rose-700" />
                    <span>Atur &amp; Pratinjau</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={handleDownloadRkjmWord}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'rkjm-doc' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'rkjm-doc' ? 'Unduh...' : 'Word (.doc)'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={() => handleDownloadRkjmPdf(false)}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'rkjm-pdf' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'rkjm-pdf' ? 'Unduh...' : 'PDF'}</span>
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl border-2 border-indigo-200 bg-indigo-50/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-800 shrink-0" />
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Dokumen Penetapan Standar Mutu (8 SNP)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    Tahap 1 SPMI: Matriks 8 SNP, baseline &amp; target Rapor Pendidikan, standar internal kekhasan sekolah &amp; pengesahan.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={async () => {
                      await ensureRktData();
                      setPreviewDocType('penetapan_snp');
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3 h-3 text-indigo-800" />
                    <span>Atur &amp; Pratinjau</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={handleDownloadPenetapanSnpWord}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'penetapan-doc' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'penetapan-doc' ? 'Unduh...' : 'Word (.doc)'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={() => handleDownloadPenetapanSnpPdf(false)}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'penetapan-pdf' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'penetapan-pdf' ? 'Unduh...' : 'PDF'}</span>
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl border-2 border-blue-200 bg-blue-50/55 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                    <p className="text-xs font-bold text-slate-900 truncate">
                      Dokumen EDS Lengkap (8 SNP) &amp; Laporan Monev
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    Pemetaan lengkap 8 Standar Nasional Pendidikan, Rekap Rapor, Matriks IRB lintas SNP, Jadwal &amp; Format Laporan Hasil Monev.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={async () => {
                      await ensureRktData();
                      setPreviewDocType('eds');
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3 h-3 text-blue-800" />
                    <span>Atur &amp; Pratinjau</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={handleDownloadEdsWord}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'eds-doc' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'eds-doc' ? 'Unduh...' : 'Word (.doc)'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingKey !== null || rktLoading}
                    onClick={() => handleDownloadEdsPdf(false)}
                    className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {downloadingKey === 'eds-pdf' ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <FileText className="w-3 h-3" />
                    )}
                    <span>{downloadingKey === 'eds-pdf' ? 'Unduh...' : 'PDF'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            Tutup
          </button>
        </div>
      </div>

      {previewDocType && (
        <RktPreviewEditorModal
          isOpen={previewDocType !== null}
          docType={previewDocType}
          onChangeDocType={setPreviewDocType}
          rktData={
            rktData || {
              supportsRktPdf: false,
              master: null,
              irbItems: [],
              rkjpItems: [],
              arkasAgg: [],
              gtkTotal: 0,
              sarprasItems: [],
              siswaEstimate: null,
              kotaTitimangsa: cleanKotaName(kotaAnalisis),
            }
          }
          profile={rktProfile}
          kotaAnalisis={cleanKotaName(kotaAnalisis)}
          tglAnalisis={tglAnalisis}
          downloadingKey={downloadingKey}
          onChangeProfile={persistRktProfile}
          onResetProfile={() => persistRktProfile(buildDefaultRktProfile(rktData))}
          onDownloadWord={
            previewDocType === 'rkjm'
              ? handleDownloadRkjmWord
              : previewDocType === 'eds'
              ? handleDownloadEdsWord
              : previewDocType === 'penetapan_snp'
              ? handleDownloadPenetapanSnpWord
              : handleDownloadRktWord
          }
          onDownloadPdf={
            previewDocType === 'rkjm'
              ? () => handleDownloadRkjmPdf(false)
              : previewDocType === 'eds'
              ? () => handleDownloadEdsPdf(false)
              : previewDocType === 'penetapan_snp'
              ? () => handleDownloadPenetapanSnpPdf(false)
              : () => handleDownloadRktPdf(false)
          }
          onPrintBrowser={
            previewDocType === 'rkjm'
              ? () => handleDownloadRkjmPdf(true)
              : previewDocType === 'eds'
              ? () => handleDownloadEdsPdf(true)
              : previewDocType === 'penetapan_snp'
              ? () => handleDownloadPenetapanSnpPdf(true)
              : () => handleDownloadRktPdf(true)
          }
          onNotify={onNotify}
          onClose={() => setPreviewDocType(null)}
        />
      )}
    </div>
  );
};

interface RktPreviewEditorModalProps {
  isOpen: boolean;
  docType: 'rkt' | 'rkjm' | 'eds' | 'penetapan_snp';
  onChangeDocType: (next: 'rkt' | 'rkjm' | 'eds' | 'penetapan_snp') => void;
  rktData: RktDocumentData;
  profile: RktCustomProfile;
  kotaAnalisis: string;
  tglAnalisis: string;
  downloadingKey: string | null;
  onChangeProfile: (next: RktCustomProfile) => void;
  onResetProfile: () => void;
  onDownloadWord: () => void;
  onDownloadPdf: () => void;
  onPrintBrowser: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

const RktPreviewEditorModal: React.FC<RktPreviewEditorModalProps> = ({
  isOpen,
  docType,
  onChangeDocType,
  rktData,
  profile,
  kotaAnalisis,
  tglAnalisis,
  downloadingKey,
  onChangeProfile,
  onResetProfile,
  onDownloadWord,
  onDownloadPdf,
  onPrintBrowser,
  onNotify,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'identitas' | 'visimisi' | 'statistik' | 'eds' | 'penetapan'>(
    docType === 'eds' ? 'eds' : docType === 'penetapan_snp' ? 'penetapan' : 'identitas'
  );

  useEffect(() => {
    if (docType === 'eds') {
      setActiveTab('eds');
    } else if (docType === 'penetapan_snp') {
      setActiveTab('penetapan');
    } else if (activeTab === 'eds' || activeTab === 'penetapan') {
      setActiveTab('identitas');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docType]);

  if (!isOpen) return null;

  const previewHtml =
    docType === 'rkjm'
      ? buildRkjmHtmlDocument(rktData, profile, {
          kotaAnalisis,
          tglAnalisis,
        })
      : docType === 'eds'
      ? buildEdsHtmlDocument(rktData, profile, {
          kotaAnalisis,
          tglAnalisis,
        })
      : docType === 'penetapan_snp'
      ? buildPenetapanSnpHtmlDocument(rktData, profile, {
          kotaAnalisis,
          tglAnalisis,
        })
      : buildRktHtmlDocument(rktData, profile, {
          kotaAnalisis,
          tglAnalisis,
        });

  const updateField = <K extends keyof RktCustomProfile>(
    key: K,
    value: RktCustomProfile[K]
  ) => {
    onChangeProfile({ ...profile, [key]: value });
  };

  const misiRows = getMisiListFromProfile(profile);
  const updateMisiList = (nextList: string[]) => {
    const safeList = nextList.length > 0 ? nextList : [''];
    onChangeProfile({
      ...profile,
      misiList: safeList,
      misi1: safeList[0] || '',
      misi2: safeList[1] || '',
      misi3: safeList[2] || '',
      misi4: safeList[3] || '',
    });
  };
  const totalGtkInput = getProfileGtkTotal(profile, 0);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Pilih file gambar (.png / .jpg / .webp) untuk logo sekolah.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 220;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/png');
        updateField('logoDataUrl', compressed);
        onNotify('Logo sekolah berhasil dipasang pada Cover dokumen.', 'success');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const busy = downloadingKey !== null;

  return (
    <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[60]">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-6xl w-full shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal
              className={`w-4 h-4 shrink-0 ${
                docType === 'rkjm'
                  ? 'text-rose-700'
                  : docType === 'eds'
                  ? 'text-blue-800'
                  : docType === 'penetapan_snp'
                  ? 'text-indigo-800'
                  : 'text-emerald-700'
              }`}
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {docType === 'rkjm'
                  ? `Atur & Pratinjau Dokumen RKJM 4 Tahun (${profile.periodeRkjm || '2026-2029'})`
                  : docType === 'eds'
                  ? 'Atur & Pratinjau Dokumen EDS Lengkap (8 SNP) & Laporan Monev'
                  : docType === 'penetapan_snp'
                  ? 'Atur & Pratinjau Dokumen Penetapan Standar Mutu (8 SNP)'
                  : `Atur & Pratinjau Dokumen RKT PBD (${profile.tahunPelajaran || '2026/2027'})`}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {docType === 'rkjm'
                  ? 'Naskah Bab I–VII, Rapor Pendidikan, IFAS/EFAS, SWOT, 8 SNP & 9 Komponen terisi otomatis.'
                  : docType === 'eds'
                  ? 'Pemetaan 8 SNP, Rekap Rapor, Matriks IRB lintas SNP, Jadwal Monev & Lampiran Laporan Hasil Monev.'
                  : docType === 'penetapan_snp'
                  ? 'Tahap 1 SPMI: Matriks 8 SNP, baseline & target Rapor, standar internal kekhasan sekolah & pengesahan.'
                  : 'Data Identifikasi IRB, Matriks RKJP & jadwal ARKAS terisi otomatis dari Database.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold flex-wrap">
              <button
                type="button"
                onClick={() => onChangeDocType('rkt')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'rkt'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                RKT
              </button>
              <button
                type="button"
                onClick={() => onChangeDocType('rkjm')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'rkjm'
                    ? 'bg-rose-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                RKJM
              </button>
              <button
                type="button"
                onClick={() => onChangeDocType('penetapan_snp')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'penetapan_snp'
                    ? 'bg-indigo-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Penetapan SNP
              </button>
              <button
                type="button"
                onClick={() => onChangeDocType('eds')}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'eds'
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                EDS
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
          {/* Kolom Kiri: Form Pengaturan Pelengkap Profil & Cover */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col overflow-hidden">
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 flex items-center gap-1.5 bg-white flex-wrap">
              <button
                type="button"
                onClick={() => setActiveTab('identitas')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  activeTab === 'identitas'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Cover &amp; Identitas
              </button>
              {docType !== 'eds' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('visimisi')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    activeTab === 'visimisi'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Visi &amp; Misi
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('statistik')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  activeTab === 'statistik'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Siswa, GTK &amp; Sarpras
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('eds')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  activeTab === 'eds'
                    ? 'bg-blue-800 text-white'
                    : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                }`}
              >
                Data EDS
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('penetapan')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  activeTab === 'penetapan'
                    ? 'bg-indigo-800 text-white'
                    : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                Penetapan SNP
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs flex-1">
              {activeTab === 'identitas' && (
                <>
                  {docType === 'rkjm' && (
                    <div className="p-2.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2">
                      <p className="text-[11px] font-bold text-rose-900 uppercase tracking-wide">
                        Pengaturan Khusus RKJM (4 Tahun)
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Periode RKJM
                          </label>
                          <input
                            type="text"
                            value={profile.periodeRkjm || '2026-2029'}
                            onChange={(e) => updateField('periodeRkjm', e.target.value)}
                            placeholder="2026-2029"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-rose-600"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tahun Berdiri
                          </label>
                          <input
                            type="text"
                            value={profile.tahunBerdiri || ''}
                            onChange={(e) => updateField('tahunBerdiri', e.target.value)}
                            placeholder="1984"
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-rose-600"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Desa / Kelurahan
                        </label>
                        <input
                          type="text"
                          value={profile.desaKelurahan || ''}
                          onChange={(e) => updateField('desaKelurahan', e.target.value)}
                          placeholder="Desa Ciptagumati"
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-rose-600"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Tahun Pelajaran
                      </label>
                      <input
                        type="text"
                        value={profile.tahunPelajaran}
                        onChange={(e) => updateField('tahunPelajaran', e.target.value)}
                        placeholder="2026/2027"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Akreditasi / Tahun
                      </label>
                      <input
                        type="text"
                        value={profile.akreditasi}
                        onChange={(e) => updateField('akreditasi', e.target.value)}
                        placeholder="A Tahun 2024"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Jenjang Sekolah
                      </label>
                      <select
                        value={profile.jenjang}
                        onChange={(e) => updateField('jenjang', e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                      >
                        <option value="SD">SD</option>
                        <option value="SMP">SMP</option>
                        <option value="SMA">SMA</option>
                        <option value="SMK">SMK</option>
                        <option value="PAUD / TK">PAUD / TK</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Status Sekolah
                      </label>
                      <select
                        value={profile.statusSekolah}
                        onChange={(e) => updateField('statusSekolah', e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-emerald-600"
                      >
                        <option value="Negeri">Negeri</option>
                        <option value="Swasta">Swasta</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Alamat Jalan / Desa
                    </label>
                    <input
                      type="text"
                      value={profile.alamatJalan}
                      onChange={(e) => updateField('alamatJalan', e.target.value)}
                      placeholder="Jl. Raya Pendidikan No. 12, Desa ..."
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Kode Pos
                      </label>
                      <input
                        type="text"
                        value={profile.kodePos}
                        onChange={(e) => updateField('kodePos', e.target.value)}
                        placeholder="40552"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Provinsi
                      </label>
                      <input
                        type="text"
                        value={profile.provinsi}
                        onChange={(e) => updateField('provinsi', e.target.value)}
                        placeholder="Jawa Barat"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Email Sekolah
                      </label>
                      <input
                        type="text"
                        value={profile.email}
                        onChange={(e) => updateField('email', e.target.value)}
                        placeholder="sdn@contoh.sch.id"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Website
                      </label>
                      <input
                        type="text"
                        value={profile.website}
                        onChange={(e) => updateField('website', e.target.value)}
                        placeholder="https://sekolah.sch.id"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kurikulum yang Digunakan
                    </label>
                    <input
                      type="text"
                      value={profile.kurikulum}
                      onChange={(e) => updateField('kurikulum', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Pejabat Mengetahui (Lembar Pengesahan)
                    </label>
                    <input
                      type="text"
                      value={profile.pejabatMengetahuiLabel}
                      onChange={(e) => updateField('pejabatMengetahuiLabel', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Logo Sekolah / Pemda (Cover)</span>
                      </span>
                      {profile.logoDataUrl && (
                        <button
                          type="button"
                          onClick={() => updateField('logoDataUrl', '')}
                          className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                        >
                          Hapus Logo
                        </button>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="w-full text-[11px] text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-emerald-100 file:text-emerald-800 hover:file:bg-emerald-200 cursor-pointer"
                    />
                  </div>
                </>
              )}

              {activeTab === 'visimisi' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Visi Sekolah
                    </label>
                    <textarea
                      rows={3}
                      value={profile.visi}
                      onChange={(e) => updateField('visi', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-semibold text-slate-700">
                      Daftar Misi Sekolah ({misiRows.filter((m) => m.trim() !== '').length} terisi)
                    </span>
                    <button
                      type="button"
                      onClick={() => updateMisiList([...misiRows, ''])}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Misi</span>
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {misiRows.map((misiText, idx) => (
                      <div key={idx}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block font-semibold text-slate-700">
                            Misi Sekolah {idx + 1}
                          </label>
                          {misiRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateMisiList(misiRows.filter((_, i) => i !== idx))
                              }
                              title={`Hapus Misi ${idx + 1}`}
                              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          value={misiText}
                          onChange={(e) => {
                            const next = [...misiRows];
                            next[idx] = e.target.value;
                            updateMisiList(next);
                          }}
                          placeholder={`Tuliskan poin misi sekolah ke-${idx + 1}...`}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeTab === 'statistik' && (
                <>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    1. Data Peserta Didik
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Total</label>
                      <input
                        type="text"
                        value={profile.jumlahSiswa}
                        onChange={(e) => updateField('jumlahSiswa', e.target.value)}
                        placeholder="168"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Laki-laki</label>
                      <input
                        type="text"
                        value={profile.siswaLaki}
                        onChange={(e) => updateField('siswaLaki', e.target.value)}
                        placeholder="85"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Perempuan</label>
                      <input
                        type="text"
                        value={profile.siswaPerempuan}
                        onChange={(e) => updateField('siswaPerempuan', e.target.value)}
                        placeholder="83"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Rombel</label>
                      <input
                        type="text"
                        value={profile.jumlahRombel}
                        onChange={(e) => updateField('jumlahRombel', e.target.value)}
                        placeholder="6"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pt-1">
                    2. Pendidik &amp; Tendik (Total input: {totalGtkInput} GTK &middot; {rktData.gtkTotal} tercatat di Data Pegawai)
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Kepala</label>
                      <input
                        type="text"
                        value={profile.jumlahKepala}
                        onChange={(e) => updateField('jumlahKepala', e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Guru</label>
                      <input
                        type="text"
                        value={profile.jumlahGuru}
                        onChange={(e) => updateField('jumlahGuru', e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tendik</label>
                      <input
                        type="text"
                        value={profile.jumlahTendik}
                        onChange={(e) => updateField('jumlahTendik', e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 pt-1">
                    3. Sarana Prasarana ({rktData.sarprasItems.length} item di Analisis Sarpras)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ruang Kelas</label>
                      <input
                        type="text"
                        value={profile.ruangKelas}
                        onChange={(e) => updateField('ruangKelas', e.target.value)}
                        placeholder="6"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Perpustakaan</label>
                      <input
                        type="text"
                        value={profile.ruangPerpus}
                        onChange={(e) => updateField('ruangPerpus', e.target.value)}
                        placeholder="1"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ruang UKS</label>
                      <input
                        type="text"
                        value={profile.ruangUks}
                        onChange={(e) => updateField('ruangUks', e.target.value)}
                        placeholder="1"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Toilet (Unit)</label>
                      <input
                        type="text"
                        value={profile.toiletUnit}
                        onChange={(e) => updateField('toiletUnit', e.target.value)}
                        placeholder="4"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">TIK / Laptop</label>
                      <input
                        type="text"
                        value={profile.perangkatTik}
                        onChange={(e) => updateField('perangkatTik', e.target.value)}
                        placeholder="15"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'eds' && (() => {
                const taArkas = String(rktData.arkasSheetData?.summary?.tahunAnggaran || '').trim();
                const mTa = String(profile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
                const tahunEds = /^20\d{2}$/.test(taArkas) ? taArkas : mTa?.[1] || '2027';
                const tpmpsList: EdsTpmpsMember[] =
                  Array.isArray(profile.edsTpmps) && profile.edsTpmps.length > 0
                    ? profile.edsTpmps
                    : getDefaultEdsTpmps(rktData);
                const snpList: EdsSnpMappingItem[] =
                  Array.isArray(profile.edsSnpItems) && profile.edsSnpItems.length > 0
                    ? profile.edsSnpItems
                    : getDefaultEdsSnpItems(rktData, profile, tahunEds);
                const monevList: EdsMonevItem[] =
                  Array.isArray(profile.edsMonevItems) && profile.edsMonevItems.length > 0
                    ? profile.edsMonevItems
                    : getDefaultEdsMonevItems(tahunEds);
                const monevReportList: EdsLaporanMonevItem[] =
                  Array.isArray(profile.edsMonevReportItems) && profile.edsMonevReportItems.length > 0
                    ? profile.edsMonevReportItems
                    : getDefaultEdsMonevReportItems(rktData, tahunEds);

                const setTpmps = (next: EdsTpmpsMember[]) =>
                  onChangeProfile({ ...profile, edsTpmps: next });
                const setSnp = (next: EdsSnpMappingItem[]) =>
                  onChangeProfile({ ...profile, edsSnpItems: next });
                const setMonev = (next: EdsMonevItem[]) =>
                  onChangeProfile({ ...profile, edsMonevItems: next });
                const setMonevReport = (next: EdsLaporanMonevItem[]) =>
                  onChangeProfile({ ...profile, edsMonevReportItems: next });

                return (
                  <div className="space-y-4">
                    <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                      <p className="text-[11px] font-bold text-blue-900 uppercase tracking-wide">
                        Identitas SK &amp; Rapat Refleksi EDS
                      </p>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nomor SK TPMPS
                        </label>
                        <input
                          type="text"
                          value={profile.edsNomorSkTpmps || ''}
                          onChange={(e) => updateField('edsNomorSkTpmps', e.target.value)}
                          placeholder={`421.2 / 014 / SK-TPMPS / I / ${tahunEds}`}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tanggal Rapat Refleksi
                          </label>
                          <input
                            type="date"
                            value={profile.edsTanggalRapat || tglAnalisis}
                            onChange={(e) => updateField('edsTanggalRapat', e.target.value)}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            NIP Ketua TPMPS
                          </label>
                          <input
                            type="text"
                            value={profile.edsKetuaTpmpsNip || ''}
                            onChange={(e) => updateField('edsKetuaTpmpsNip', e.target.value)}
                            placeholder="Opsional"
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 1. Susunan TPMPS */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          1. Tim TPMPS ({tpmpsList.length})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setTpmps([
                              ...tpmpsList,
                              { nama: '', jabatan: '', peran: 'Anggota', tugas: '', fokusSnp: '' },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Anggota</span>
                        </button>
                      </div>
                      {tpmpsList.map((m, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-slate-200 rounded-xl bg-slate-50/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-bold text-slate-500">
                              Anggota #{idx + 1}
                            </span>
                            {tpmpsList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setTpmps(tpmpsList.filter((_, i) => i !== idx))}
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={m.nama}
                              onChange={(e) => {
                                const next = [...tpmpsList];
                                next[idx] = { ...m, nama: e.target.value };
                                setTpmps(next);
                              }}
                              placeholder="Nama lengkap"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={m.jabatan}
                              onChange={(e) => {
                                const next = [...tpmpsList];
                                next[idx] = { ...m, jabatan: e.target.value };
                                setTpmps(next);
                              }}
                              placeholder="Jabatan sekolah"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={m.peran}
                              onChange={(e) => {
                                const next = [...tpmpsList];
                                next[idx] = { ...m, peran: e.target.value };
                                setTpmps(next);
                              }}
                              placeholder="Peran TPMPS"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={m.fokusSnp ?? m.tugas}
                              onChange={(e) => {
                                const next = [...tpmpsList];
                                next[idx] = { ...m, fokusSnp: e.target.value, tugas: e.target.value };
                                setTpmps(next);
                              }}
                              placeholder="Fokus pemetaan SNP"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 2. Pemetaan 8 SNP */}
                    <div className="space-y-2 pt-1 border-t border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          2. Pemetaan Mutu 8 SNP ({snpList.length})
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeProfile({ ...profile, edsSnpItems: undefined });
                            onNotify('Pemetaan 8 SNP dihitung ulang otomatis dari Rapor & ARKAS.', 'info');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Otomatis</span>
                        </button>
                      </div>
                      {snpList.map((s, idx) => (
                        <div
                          key={s.nomor || idx}
                          className="p-2.5 border border-slate-200 rounded-xl bg-slate-50/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-slate-800 truncate">
                              {s.standar}
                            </span>
                            <input
                              type="text"
                              value={s.status}
                              onChange={(e) => {
                                const next = [...snpList];
                                next[idx] = { ...s, status: e.target.value };
                                setSnp(next);
                              }}
                              placeholder="Status"
                              className="w-28 shrink-0 px-1.5 py-0.5 border border-slate-200 rounded bg-white text-[10.5px] font-semibold"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={s.kondisiDanSkor}
                            onChange={(e) => {
                              const next = [...snpList];
                              next[idx] = { ...s, kondisiDanSkor: e.target.value };
                              setSnp(next);
                            }}
                            placeholder="Kondisi nyata & skor terbaru"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={s.buktiInternal}
                            onChange={(e) => {
                              const next = [...snpList];
                              next[idx] = { ...s, buktiInternal: e.target.value };
                              setSnp(next);
                            }}
                            placeholder="Bukti fisik internal sekolah"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <textarea
                            rows={2}
                            value={s.kesenjangan}
                            onChange={(e) => {
                              const next = [...snpList];
                              next[idx] = { ...s, kesenjangan: e.target.value };
                              setSnp(next);
                            }}
                            placeholder="Kesenjangan / masalah utama"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                        </div>
                      ))}
                    </div>

                    {/* 3. Jadwal Monev Lintas SNP */}
                    <div className="space-y-2 pt-1 border-t border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          3. Jadwal Monev Lintas SNP ({monevList.length})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setMonev([
                              ...monevList,
                              { periode: '', cakupanSnp: '', fokus: '', instrumen: '', pelaksana: '' },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Jadwal</span>
                        </button>
                      </div>
                      {monevList.map((mv, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-slate-200 rounded-xl bg-slate-50/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-bold text-slate-500">
                              Jadwal #{idx + 1}
                            </span>
                            {monevList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setMonev(monevList.filter((_, i) => i !== idx))}
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={mv.periode}
                              onChange={(e) => {
                                const next = [...monevList];
                                next[idx] = { ...mv, periode: e.target.value };
                                setMonev(next);
                              }}
                              placeholder={`Periode (mis. Maret ${tahunEds})`}
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={mv.cakupanSnp || ''}
                              onChange={(e) => {
                                const next = [...monevList];
                                next[idx] = { ...mv, cakupanSnp: e.target.value };
                                setMonev(next);
                              }}
                              placeholder="Cakupan SNP (mis. Isi, Proses)"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                          <input
                            type="text"
                            value={mv.fokus}
                            onChange={(e) => {
                              const next = [...monevList];
                              next[idx] = { ...mv, fokus: e.target.value };
                              setMonev(next);
                            }}
                            placeholder="Fokus pemeriksaan"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={mv.instrumen}
                              onChange={(e) => {
                                const next = [...monevList];
                                next[idx] = { ...mv, instrumen: e.target.value };
                                setMonev(next);
                              }}
                              placeholder="Bukti / instrumen"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={mv.pelaksana}
                              onChange={(e) => {
                                const next = [...monevList];
                                next[idx] = { ...mv, pelaksana: e.target.value };
                                setMonev(next);
                              }}
                              placeholder="Pelaksana"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 4. Lampiran Laporan Hasil Monev */}
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-blue-900">
                          4. Lampiran Laporan Hasil Monev
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setMonevReport([
                              ...monevReportList,
                              {
                                prioritasSnp: '',
                                kegiatanBenahi: '',
                                realisasi: '',
                                status: 'Sebagian',
                                temuan: '',
                                rtl: '',
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Baris</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Periode Monev
                          </label>
                          <select
                            value={profile.edsMonevPeriode || 'akhir'}
                            onChange={(e) =>
                              onChangeProfile({
                                ...profile,
                                edsMonevPeriode:
                                  e.target.value === 'tengah' ? 'tengah' : 'akhir',
                              })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-[11px]"
                          >
                            <option value="tengah">Tengah Tahun (Juli {tahunEds})</option>
                            <option value="akhir">Akhir Tahun (November {tahunEds})</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tanggal Monev
                          </label>
                          <input
                            type="date"
                            value={profile.edsMonevTanggal || `${tahunEds}-11-25`}
                            onChange={(e) =>
                              onChangeProfile({ ...profile, edsMonevTanggal: e.target.value })
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                        </div>
                      </div>

                      {monevReportList.map((mr, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-blue-100 rounded-xl bg-blue-50/30 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-slate-600">
                              Evaluasi #{idx + 1}
                            </span>
                            <div className="flex items-center gap-2">
                              <select
                                value={mr.status}
                                onChange={(e) => {
                                  const next = [...monevReportList];
                                  next[idx] = {
                                    ...mr,
                                    status: e.target.value as 'Terlaksana' | 'Sebagian' | 'Belum',
                                  };
                                  setMonevReport(next);
                                }}
                                className="px-1.5 py-0.5 border border-slate-200 rounded bg-white text-[10.5px] font-semibold"
                              >
                                <option value="Terlaksana">Terlaksana</option>
                                <option value="Sebagian">Sebagian</option>
                                <option value="Belum">Belum</option>
                              </select>
                              {monevReportList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMonevReport(monevReportList.filter((_, i) => i !== idx))
                                  }
                                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          <input
                            type="text"
                            value={mr.prioritasSnp}
                            onChange={(e) => {
                              const next = [...monevReportList];
                              next[idx] = { ...mr, prioritasSnp: e.target.value };
                              setMonevReport(next);
                            }}
                            placeholder="Prioritas & SNP (mis. P1 — A.2 Numerasi)"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <textarea
                            rows={2}
                            value={mr.kegiatanBenahi}
                            onChange={(e) => {
                              const next = [...monevReportList];
                              next[idx] = { ...mr, kegiatanBenahi: e.target.value };
                              setMonevReport(next);
                            }}
                            placeholder="Kegiatan benahi (dari EDS / RKT)"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={mr.realisasi}
                            onChange={(e) => {
                              const next = [...monevReportList];
                              next[idx] = { ...mr, realisasi: e.target.value };
                              setMonevReport(next);
                            }}
                            placeholder="Realisasi fisik & dana"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <textarea
                            rows={2}
                            value={mr.temuan}
                            onChange={(e) => {
                              const next = [...monevReportList];
                              next[idx] = { ...mr, temuan: e.target.value };
                              setMonevReport(next);
                            }}
                            placeholder="Temuan dampak & kendala lapangan"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <input
                            type="text"
                            value={mr.rtl}
                            onChange={(e) => {
                              const next = [...monevReportList];
                              next[idx] = { ...mr, rtl: e.target.value };
                              setMonevReport(next);
                            }}
                            placeholder="Rencana Tindak Lanjut (RTL) siklus berikutnya"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                        </div>
                      ))}

                      <div className="space-y-1.5 pt-1">
                        <p className="text-[10.5px] font-bold text-slate-600">
                          Rekomendasi Keputusan Standar (Bagian B):
                        </p>
                        <textarea
                          rows={2}
                          value={profile.edsMonevDipertahankan || ''}
                          onChange={(e) =>
                            onChangeProfile({ ...profile, edsMonevDipertahankan: e.target.value })
                          }
                          placeholder="Standar/Program dipertahankan..."
                          className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                        />
                        <textarea
                          rows={2}
                          value={profile.edsMonevDiperbaiki || ''}
                          onChange={(e) =>
                            onChangeProfile({ ...profile, edsMonevDiperbaiki: e.target.value })
                          }
                          placeholder="Standar/Program diperbaiki..."
                          className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                        />
                        <textarea
                          rows={2}
                          value={profile.edsMonevPembanding || ''}
                          onChange={(e) =>
                            onChangeProfile({ ...profile, edsMonevPembanding: e.target.value })
                          }
                          placeholder="Bahan pembanding Rapor Pendidikan baru..."
                          className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {activeTab === 'penetapan' && (() => {
                const taArkas = String(rktData.arkasSheetData?.summary?.tahunAnggaran || '').trim();
                const mTa = String(profile.tahunPelajaran || '').match(/(20\d{2})\s*$/);
                const tahunSpmi = /^20\d{2}$/.test(taArkas) ? taArkas : mTa?.[1] || '2027';
                const matrixList: PenetapanSnpMatrixItem[] =
                  Array.isArray(profile.penetapanSnpMatrix) && profile.penetapanSnpMatrix.length > 0
                    ? profile.penetapanSnpMatrix
                    : getDefaultPenetapanSnpMatrix(rktData, profile, tahunSpmi);
                const intList: PenetapanSnpInternalItem[] =
                  Array.isArray(profile.penetapanInternalItems) &&
                  profile.penetapanInternalItems.length > 0
                    ? profile.penetapanInternalItems
                    : getDefaultPenetapanInternalItems(profile);

                const setMatrix = (next: PenetapanSnpMatrixItem[]) =>
                  onChangeProfile({ ...profile, penetapanSnpMatrix: next });
                const setInternals = (next: PenetapanSnpInternalItem[]) =>
                  onChangeProfile({ ...profile, penetapanInternalItems: next });

                return (
                  <div className="space-y-4">
                    <div className="p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                      <p className="text-[11px] font-bold text-indigo-900 uppercase tracking-wide">
                        Identitas Dokumen Penetapan SNP
                      </p>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nomor Dokumen
                        </label>
                        <input
                          type="text"
                          value={profile.penetapanNomorDokumen || ''}
                          onChange={(e) => updateField('penetapanNomorDokumen', e.target.value)}
                          placeholder={`SPMI / STD-MUTU / 01 / ${tahunSpmi}`}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-600"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tanggal Rapat
                          </label>
                          <input
                            type="date"
                            value={profile.penetapanTanggalRapat || `${tahunSpmi}-01-08`}
                            onChange={(e) => updateField('penetapanTanggalRapat', e.target.value)}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-600"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Tanggal Pengesahan
                          </label>
                          <input
                            type="date"
                            value={profile.penetapanTanggalTetap || `${tahunSpmi}-01-09`}
                            onChange={(e) => updateField('penetapanTanggalTetap', e.target.value)}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-indigo-600"
                          />
                        </div>
                      </div>
                    </div>

                    {/* 1. Matriks 8 SNP & Target Rapor */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          1. Matriks 8 SNP &amp; Target ({matrixList.length})
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeProfile({ ...profile, penetapanSnpMatrix: undefined });
                            onNotify(
                              'Matriks 8 SNP & target dihitung ulang otomatis dari Rapor Pendidikan.',
                              'info'
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Otomatis</span>
                        </button>
                      </div>
                      {matrixList.map((it, idx) => (
                        <div
                          key={it.nomor || idx}
                          className="p-2.5 border border-slate-200 rounded-xl bg-slate-50/60 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-slate-800 truncate">
                              {it.standar}
                            </span>
                            <input
                              type="text"
                              value={it.arah}
                              onChange={(e) => {
                                const next = [...matrixList];
                                next[idx] = { ...it, arah: e.target.value };
                                setMatrix(next);
                              }}
                              placeholder="Arah"
                              className="w-24 shrink-0 px-1.5 py-0.5 border border-slate-200 rounded bg-white text-[10.5px] font-semibold"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={it.pernyataan}
                            onChange={(e) => {
                              const next = [...matrixList];
                              next[idx] = { ...it, pernyataan: e.target.value };
                              setMatrix(next);
                            }}
                            placeholder="Pernyataan standar mutu sekolah"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <textarea
                            rows={2}
                            value={it.baselineTarget}
                            onChange={(e) => {
                              const next = [...matrixList];
                              next[idx] = { ...it, baselineTarget: e.target.value };
                              setMatrix(next);
                            }}
                            placeholder="Baseline → Target"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={it.alatUkur}
                              onChange={(e) => {
                                const next = [...matrixList];
                                next[idx] = { ...it, alatUkur: e.target.value };
                                setMatrix(next);
                              }}
                              placeholder="Alat ukur & bukti"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={it.pj}
                              onChange={(e) => {
                                const next = [...matrixList];
                                next[idx] = { ...it, pj: e.target.value };
                                setMatrix(next);
                              }}
                              placeholder="Penanggung jawab"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 2. Standar Internal & Kekhasan Sekolah */}
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
                          2. Standar Internal / Kekhasan ({intList.length})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            setInternals([
                              ...intList,
                              {
                                kode: `INT-${String(intList.length + 1).padStart(2, '0')}`,
                                bidang: '',
                                standarOperasional: '',
                                target: '',
                                buktiPantauan: '',
                                pj: '',
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10.5px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Standar</span>
                        </button>
                      </div>
                      {intList.map((row, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-indigo-100 rounded-xl bg-indigo-50/30 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-slate-600">
                              {row.kode || `INT-${idx + 1}`}
                            </span>
                            {intList.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setInternals(intList.filter((_, i) => i !== idx))
                                }
                                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="text"
                              value={row.kode}
                              onChange={(e) => {
                                const next = [...intList];
                                next[idx] = { ...row, kode: e.target.value };
                                setInternals(next);
                              }}
                              placeholder="INT-01"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={row.bidang}
                              onChange={(e) => {
                                const next = [...intList];
                                next[idx] = { ...row, bidang: e.target.value };
                                setInternals(next);
                              }}
                              placeholder="Bidang kekhasan"
                              className="col-span-2 px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={row.standarOperasional}
                            onChange={(e) => {
                              const next = [...intList];
                              next[idx] = { ...row, standarOperasional: e.target.value };
                              setInternals(next);
                            }}
                            placeholder="Standar & indikator operasional"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={row.target}
                              onChange={(e) => {
                                const next = [...intList];
                                next[idx] = { ...row, target: e.target.value };
                                setInternals(next);
                              }}
                              placeholder={`Target ${tahunSpmi}`}
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={row.pj}
                              onChange={(e) => {
                                const next = [...intList];
                                next[idx] = { ...row, pj: e.target.value };
                                setInternals(next);
                              }}
                              placeholder="PJ"
                              className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                            />
                          </div>
                          <input
                            type="text"
                            value={row.buktiPantauan}
                            onChange={(e) => {
                              const next = [...intList];
                              next[idx] = { ...row, buktiPantauan: e.target.value };
                              setInternals(next);
                            }}
                            placeholder="Bukti pantauan"
                            className="w-full px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProfile();
                    onNotify('Isian profil RKT dikembalikan ke bawaan otomatis.', 'info');
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Bawaan</span>
                </button>
                <span className="text-[11px] text-emerald-700 font-medium">
                  Perubahan tersimpan otomatis
                </span>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Pratinjau Dokumen */}
          <div className="lg:col-span-7 bg-slate-200/70 p-3 flex flex-col overflow-hidden">
            <iframe
              title={
                docType === 'rkjm'
                  ? 'Pratinjau Dokumen RKJM'
                  : docType === 'eds'
                  ? 'Pratinjau Dokumen EDS'
                  : docType === 'penetapan_snp'
                  ? 'Pratinjau Dokumen Penetapan Standar Mutu'
                  : 'Pratinjau Dokumen RKT PBD'
              }
              srcDoc={previewHtml}
              className="w-full h-[50vh] lg:h-[68vh] bg-white border border-slate-300 rounded-xl shadow-sm flex-1"
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Tutup
          </button>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={busy}
              onClick={onPrintBrowser}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / PDF Browser</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDownloadWord}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {downloadingKey === 'rkt-doc' ||
              downloadingKey === 'rkjm-doc' ||
              downloadingKey === 'eds-doc' ||
              downloadingKey === 'penetapan-doc' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Unduh Word (.doc)</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onDownloadPdf}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {downloadingKey === 'rkt-pdf' ||
              downloadingKey === 'rkjm-pdf' ||
              downloadingKey === 'eds-pdf' ||
              downloadingKey === 'penetapan-pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Unduh PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
