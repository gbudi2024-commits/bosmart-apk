import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BookOpen,
  Calendar,
  CloudUpload,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  School,
  SlidersHorizontal,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  ArbDownloadedFile,
  ArbDownloadLinks,
  MasterSekolahData,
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
  parseRaporDeltaAndPrior,
} from '../utils/rktDocumentBuilder';
import { buildRkjmHtmlDocument } from '../utils/rkjmDocumentBuilder';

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
                Catatan: agar perubahan kolom NPSN/Identitas ikut menimpa sel <code>A2:I2</code>{' '}
                di spreadsheet sekolah lama, pastikan fungsi <code>saveMasterSekolahData</code>{' '}
                pada <code>Code.gs</code> sekolah mendukung <code>forceUnlock</code>.
              </div>
            )}

            {isIdentityOpened && !superuserUnlocked && hasSchoolData && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] leading-relaxed">
                <strong>Kunci Identitas Dibuka Superuser:</strong> Superadmin mengizinkan Anda
                memperbarui data identitas sekolah dan pagu BOSP untuk sementara. Pastikan{' '}
                <code>Code.gs</code> sekolah sudah versi <code>v26.11.2026</code> agar perubahan
                tersimpan ke Google Sheets.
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
      onNotify('Data pegawai berhasil diimpor ke Google Sheets.', 'success');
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
  const [previewDocType, setPreviewDocType] = useState<'rkt' | 'rkjm' | null>(null);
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
        const val = parsed[key];
        if (typeof val === 'string' && val.trim() !== '') {
          if (key === 'alamatJalan') {
            const trimmed = val.trim();
            const isRedundantKec =
              /^(kecamatan|kec\.?)\s+/i.test(trimmed) &&
              (!kecClean || trimmed.toLowerCase().includes(kecClean));
            if (isRedundantKec) return;
          }
          merged[key] = val;
        }
      });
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
        { ...(apiOptions || {}), timeoutMs: 25000 }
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
          apiOptions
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
        { ...(apiOptions || {}), timeoutMs: 40000 }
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
          { ...(apiOptions || {}), timeoutMs: 55000 }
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
          { ...(apiOptions || {}), timeoutMs: 45000 }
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
            Otomatis mengisi tanggal pembuatan analisis dan verifikasi Pengawas Bina di Google Sheets.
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
                                'Hubungkan Google Sheets aktif untuk mengunduh Excel.',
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
                                'Hubungkan Google Sheets aktif untuk mengunduh PDF.',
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
                  Dokumen Naskah Lengkap (Otomatis dari Sheets)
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
          onDownloadWord={previewDocType === 'rkjm' ? handleDownloadRkjmWord : handleDownloadRktWord}
          onDownloadPdf={
            previewDocType === 'rkjm'
              ? () => handleDownloadRkjmPdf(false)
              : () => handleDownloadRktPdf(false)
          }
          onPrintBrowser={
            previewDocType === 'rkjm'
              ? () => handleDownloadRkjmPdf(true)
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
  docType: 'rkt' | 'rkjm';
  onChangeDocType: (next: 'rkt' | 'rkjm') => void;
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
  const [activeTab, setActiveTab] = useState<'identitas' | 'visimisi' | 'statistik'>('identitas');

  if (!isOpen) return null;

  const previewHtml =
    docType === 'rkjm'
      ? buildRkjmHtmlDocument(rktData, profile, {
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
                docType === 'rkjm' ? 'text-rose-700' : 'text-emerald-700'
              }`}
            />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 truncate">
                {docType === 'rkjm'
                  ? `Atur & Pratinjau Dokumen RKJM 4 Tahun (${profile.periodeRkjm || '2026-2029'})`
                  : `Atur & Pratinjau Dokumen RKT PBD (${profile.tahunPelajaran || '2026/2027'})`}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {docType === 'rkjm'
                  ? 'Naskah Bab I–VII, Rapor Pendidikan, IFAS/EFAS, SWOT, 8 SNP & 9 Komponen terisi otomatis.'
                  : 'Data Identifikasi IRB, Matriks RKJP & jadwal ARKAS terisi otomatis dari Google Sheets.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => onChangeDocType('rkt')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'rkt'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Dokumen RKT
              </button>
              <button
                type="button"
                onClick={() => onChangeDocType('rkjm')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  docType === 'rkjm'
                    ? 'bg-rose-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Dokumen RKJM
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
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 flex items-center gap-1.5 bg-white">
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
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Misi Sekolah 1
                    </label>
                    <textarea
                      rows={2}
                      value={profile.misi1}
                      onChange={(e) => updateField('misi1', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Misi Sekolah 2
                    </label>
                    <textarea
                      rows={2}
                      value={profile.misi2}
                      onChange={(e) => updateField('misi2', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Misi Sekolah 3
                    </label>
                    <textarea
                      rows={2}
                      value={profile.misi3}
                      onChange={(e) => updateField('misi3', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Misi Sekolah 4 (RKJM / Opsional)
                    </label>
                    <textarea
                      rows={2}
                      value={profile.misi4 || ''}
                      onChange={(e) => updateField('misi4', e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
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
                    2. Pendidik &amp; Tendik ({rktData.gtkTotal} tercatat di Data Pegawai)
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

          {/* Kolom Kanan: Pratinjau Dokumen 8 Halaman */}
          <div className="lg:col-span-7 bg-slate-200/70 p-3 flex flex-col overflow-hidden">
            <iframe
              title="Pratinjau Dokumen RKT PBD"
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
              {downloadingKey === 'rkt-doc' || downloadingKey === 'rkjm-doc' ? (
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
              {downloadingKey === 'rkt-pdf' || downloadingKey === 'rkjm-pdf' ? (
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
