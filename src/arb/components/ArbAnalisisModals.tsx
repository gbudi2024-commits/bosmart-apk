import React, { useEffect, useState } from 'react';
import { BookOpen, GraduationCap, Trash2, Trophy, UserCheck, Wrench, X } from 'lucide-react';
import { AnalisisGugusData, AnalisisWorkshopData, AnalisisWorkshopItem } from '../types';
import { ArbGasCallOptions, callArbGasApi } from '../services/arbGasApi';
import { ArbConfirmDialog } from './ArbDialogs';

const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/* ============================================================================
 * 1. MODAL ANALISIS HONOR
 * ============================================================================ */
interface AnalisisHonorModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnalisisHonorModal: React.FC<AnalisisHonorModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [nama, setNama] = useState('');
  const [statusPegawai, setStatusPegawai] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [statusDapodik, setStatusDapodik] = useState('');
  const [nuptk, setNuptk] = useState('');
  const [honorBulan, setHonorBulan] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNama('');
    setStatusPegawai('');
    setJabatan('');
    setStatusDapodik('');
    setNuptk('');
    setHonorBulan('');
  }, [isOpen]);

  if (!isOpen) return null;

  const totalSetahun = (parseFloat(honorBulan) || 0) * 12;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callArbGasApi(
        'saveAnalisisHonor',
        {
          nama: nama.trim(),
          statusPegawai,
          jabatan: jabatan.trim(),
          statusDapodik,
          nuptk,
          honorBulan: parseFloat(honorBulan) || 0,
          totalSetahun,
        },
        apiOptions
      );
      onNotify('Data Analisis Honor berhasil disimpan.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan Analisis Honor.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await callArbGasApi('clearAnalisisHonor', {}, apiOptions);
      onNotify('Tabel Analisis Honor berhasil dibersihkan.', 'success');
      setConfirmClear(false);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membersihkan tabel.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">Analisis Honor</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Masukkan nama penerima honor..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Pegawai</label>
                <select
                  required
                  value={statusPegawai}
                  onChange={(e) => setStatusPegawai(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="">-- Pilih Status --</option>
                  <option value="PPPK PW">PPPK PW</option>
                  <option value="Honorer">Honorer</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jabatan</label>
                <input
                  type="text"
                  required
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  placeholder="Contoh: Operator / Guru"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Dapodik</label>
                <select
                  required
                  value={statusDapodik}
                  onChange={(e) => setStatusDapodik(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="">-- Pilih Status --</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Belum">Belum</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">NUPTK</label>
                <select
                  required
                  value={nuptk}
                  onChange={(e) => setNuptk(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="">-- Pilih NUPTK --</option>
                  <option value="Ada">Ada</option>
                  <option value="Tidak">Tidak</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Honor / Bulan (Rp)</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={honorBulan}
                onChange={(e) => setHonorBulan(e.target.value)}
                placeholder="Contoh: 950000"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Total Setahun (12 x Honor/Bulan)
              </label>
              <input
                type="text"
                readOnly
                value={`Rp ${totalSetahun.toLocaleString('id-ID')}`}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-mono font-bold text-emerald-700 tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ArbConfirmDialog
        isOpen={confirmClear}
        title="Konfirmasi Bersihkan Analisis Honor"
        message="Yakin ingin mengosongkan seluruh data pada tabel Analisis Honor? Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Kosongkan"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClear}
      />
    </>
  );
};

/* ============================================================================
 * 2. MODAL ANALISIS LOMBA TK. GUGUS
 * ============================================================================ */
interface AnalisisLombaGugusModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnalisisLombaGugusModal: React.FC<AnalisisLombaGugusModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [cache, setCache] = useState<AnalisisGugusData>({ lombaMap: {}, kodeList: [] });

  const [jenisLomba, setJenisLomba] = useState('');
  const [mataLomba, setMataLomba] = useState('');
  const [jumlahPeserta, setJumlahPeserta] = useState('');
  const [biayaPeserta, setBiayaPeserta] = useState('');
  const [waktuPelaksanaan, setWaktuPelaksanaan] = useState('');
  const [kodeIdx, setKodeIdx] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setJenisLomba('');
    setMataLomba('');
    setJumlahPeserta('');
    setBiayaPeserta('');
    setWaktuPelaksanaan('');
    setKodeIdx('');

    callArbGasApi<AnalisisGugusData>('getDataForAnalisisGugus', {}, apiOptions)
      .then((res) => {
        if (active) setCache(res || { lombaMap: {}, kodeList: [] });
      })
      .catch((err) => {
        if (active) {
          onNotify(err instanceof Error ? err.message : 'Gagal memuat referensi lomba.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo]);

  if (!isOpen) return null;

  const mataList = cache.lombaMap[jenisLomba] || [];
  const selectedKode = kodeIdx !== '' ? cache.kodeList[Number(kodeIdx)] : null;
  const jumlahTotal = (parseFloat(jumlahPeserta) || 0) * (parseFloat(biayaPeserta) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callArbGasApi(
        'saveAnalisisGugus',
        {
          jenisLomba,
          mataLomba,
          jumlahPeserta: parseFloat(jumlahPeserta) || 0,
          biayaPeserta: parseFloat(biayaPeserta) || 0,
          jumlahTotal,
          waktuPelaksanaan,
          kodeKegiatan: selectedKode?.kode || '',
          uraianKegiatan: selectedKode?.uraian || '',
        },
        apiOptions
      );
      onNotify('Data Analisis Lomba Tk. Gugus berhasil disimpan.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan Analisis Lomba.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await callArbGasApi('clearAnalisisLombaGugus', {}, apiOptions);
      onNotify('Tabel Analisis Lomba Tk. Gugus berhasil dibersihkan.', 'success');
      setConfirmClear(false);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membersihkan tabel.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">Analisis Lomba Tk. Gugus</h3>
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
              Memuat referensi lomba &amp; kode kegiatan...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pilihan Lomba</label>
                  <select
                    required
                    value={jenisLomba}
                    onChange={(e) => {
                      setJenisLomba(e.target.value);
                      setMataLomba('');
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Pilih Lomba --</option>
                    {Object.keys(cache.lombaMap).map((jenis) => (
                      <option key={jenis} value={jenis}>
                        {jenis}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Pilihan Mata Lomba
                  </label>
                  <select
                    required
                    value={mataLomba}
                    onChange={(e) => setMataLomba(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Pilih Mata Lomba --</option>
                    {mataList.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jumlah Peserta</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={jumlahPeserta}
                    onChange={(e) => setJumlahPeserta(e.target.value)}
                    placeholder="Contoh: 2"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Biaya / Peserta (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={biayaPeserta}
                    onChange={(e) => setBiayaPeserta(e.target.value)}
                    placeholder="Contoh: 150000"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jumlah Total (Rp)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`Rp ${jumlahTotal.toLocaleString('id-ID')}`}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-mono font-bold text-emerald-700 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Waktu Pelaksanaan
                  </label>
                  <select
                    required
                    value={waktuPelaksanaan}
                    onChange={(e) => setWaktuPelaksanaan(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Pilih Bulan --</option>
                    {MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Pilihan Kode Kegiatan
                </label>
                <select
                  required
                  value={kodeIdx}
                  onChange={(e) => setKodeIdx(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="">-- Pilih Kode Kegiatan --</option>
                  {cache.kodeList.map((item, idx) => (
                    <option key={idx} value={String(idx)}>
                      {item.kode} - {item.uraian}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Uraian Program / Kegiatan Sekolah
                </label>
                <textarea
                  rows={2}
                  readOnly
                  value={selectedKode?.uraian || ''}
                  placeholder="Otomatis terisi saat Kode Kegiatan dipilih..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 text-slate-700"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan</span>
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      <ArbConfirmDialog
        isOpen={confirmClear}
        title="Konfirmasi Bersihkan Lomba Gugus"
        message="Yakin ingin mengosongkan seluruh data pada tabel Analisis Lomba Tk. Gugus?"
        confirmLabel="Ya, Kosongkan"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClear}
      />
    </>
  );
};

/* ============================================================================
 * 3. MODAL ANALISIS WORKSHOP / KKG / BIMTEK TK. GUGUS
 * ============================================================================ */
interface AnalisisWorkshopModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnalisisWorkshopModal: React.FC<AnalisisWorkshopModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [items, setItems] = useState<AnalisisWorkshopItem[]>([]);
  const [targetAnggaran, setTargetAnggaran] = useState<number | null>(null);
  const [anggaranWorkshop, setAnggaranWorkshop] = useState<number | null>(null);
  const [dianggarkan, setDianggarkan] = useState<number | null>(null);

  const [selectedIdx, setSelectedIdx] = useState('');
  const [namaKegiatan, setNamaKegiatan] = useState('');
  const [pesertaKegiatan, setPesertaKegiatan] = useState('');
  const [jumlahKegiatan, setJumlahKegiatan] = useState('');
  const [bentukKegiatan, setBentukKegiatan] = useState('');
  const [jumlahPeserta, setJumlahPeserta] = useState('');
  const [biayaPeserta, setBiayaPeserta] = useState('');
  const [waktuPelaksanaan, setWaktuPelaksanaan] = useState('');
  const [kodeKegiatan, setKodeKegiatan] = useState('');

  const resetFields = (defaultKegiatan = '') => {
    setNamaKegiatan('');
    setPesertaKegiatan('');
    setJumlahKegiatan(defaultKegiatan);
    setBentukKegiatan('');
    setJumlahPeserta('');
    setBiayaPeserta('');
    setWaktuPelaksanaan('');
    setKodeKegiatan('');
  };

  const fillFromItem = (picked: AnalisisWorkshopItem | null) => {
    if (!picked) {
      resetFields();
      return;
    }
    setNamaKegiatan(picked.nama || '');
    setPesertaKegiatan(picked.peserta || '');
    setJumlahKegiatan(
      picked.jumlahKegiatan !== undefined &&
        picked.jumlahKegiatan !== null &&
        String(picked.jumlahKegiatan).trim() !== ''
        ? String(picked.jumlahKegiatan)
        : ''
    );
    setBentukKegiatan(picked.bentuk || '');
    setJumlahPeserta(
      picked.jumlahPeserta !== undefined &&
        picked.jumlahPeserta !== null &&
        String(picked.jumlahPeserta).trim() !== ''
        ? String(picked.jumlahPeserta)
        : ''
    );
    setBiayaPeserta(
      picked.biayaPeserta !== undefined &&
        picked.biayaPeserta !== null &&
        String(picked.biayaPeserta).trim() !== ''
        ? String(picked.biayaPeserta)
        : ''
    );
    setWaktuPelaksanaan(picked.waktuPelaksanaan || '');
    setKodeKegiatan(picked.kodeKegiatan || '');
  };

  const normalizeWorkshopKey = (raw: string) =>
    String(raw || '')
      .toLowerCase()
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\bsosilisasi\b/g, 'sosialisasi')
      .replace(/\s+/g, ' ')
      .trim();

  const mergeWorkshopItems = (list: AnalisisWorkshopItem[]): AnalisisWorkshopItem[] => {
    const dbRows = list.filter((x) => Boolean(x.rowNumber));
    const refRows = list.filter((x) => !x.rowNumber);
    if (dbRows.length === 0) return list;

    const refMap = new Map<string, AnalisisWorkshopItem>();
    for (const ref of refRows) {
      const k = normalizeWorkshopKey(ref.nama);
      if (k && !refMap.has(k)) refMap.set(k, ref);
    }

    const usedKeys = new Set<string>();
    const pickValue = <T,>(primary: T, fallback: T): T =>
      primary !== undefined && primary !== null && String(primary).trim() !== ''
        ? primary
        : fallback;

    const merged: AnalisisWorkshopItem[] = dbRows.map((row) => {
      const k = normalizeWorkshopKey(row.nama);
      if (k) usedKeys.add(k);
      const ref = k ? refMap.get(k) : undefined;
      if (!ref) return row;
      return {
        ...row,
        peserta: String(pickValue(row.peserta, ref.peserta) || ''),
        jumlahKegiatan: pickValue(row.jumlahKegiatan, ref.jumlahKegiatan),
        bentuk: String(pickValue(row.bentuk, ref.bentuk) || ''),
        kodeKegiatan: String(pickValue(row.kodeKegiatan, ref.kodeKegiatan) || ''),
        biayaPeserta: pickValue(row.biayaPeserta, ref.biayaPeserta),
        waktuPelaksanaan: String(pickValue(row.waktuPelaksanaan, ref.waktuPelaksanaan) || ''),
      };
    });

    for (const ref of refRows) {
      const k = normalizeWorkshopKey(ref.nama);
      if (!k || !usedKeys.has(k)) {
        if (k) usedKeys.add(k);
        merged.push(ref);
      }
    }

    return merged;
  };

  const parseNullableNum = (val: unknown): number | null => {
    if (val === undefined || val === null || String(val).trim() === '') return null;
    const num = Number(val);
    return Number.isNaN(num) ? null : num;
  };

  const loadWorkshopData = async (preserveRowNumber?: number) => {
    setLoading(true);
    try {
      const res = await callArbGasApi<AnalisisWorkshopData | AnalisisWorkshopItem[]>(
        'getDataForAnalisisWorkshop',
        {},
        apiOptions
      );
      const rawItems = Array.isArray(res)
        ? res
        : res && Array.isArray(res.items)
        ? res.items
        : [];
      if (!Array.isArray(res) && res) {
        setTargetAnggaran(parseNullableNum(res.targetAnggaran));
        setAnggaranWorkshop(parseNullableNum(res.anggaranWorkshop));
        setDianggarkan(parseNullableNum(res.dianggarkan));
      } else {
        setTargetAnggaran(null);
        setAnggaranWorkshop(null);
        setDianggarkan(null);
      }

      const merged = mergeWorkshopItems(rawItems);
      setItems(merged);

      if (preserveRowNumber !== undefined) {
        const idx = merged.findIndex((it) => it.rowNumber === preserveRowNumber);
        if (idx >= 0) {
          setSelectedIdx(String(idx));
          fillFromItem(merged[idx]);
          return;
        }
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat daftar kegiatan.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIdx('');
    resetFields();
    loadWorkshopData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo]);

  if (!isOpen) return null;

  const selectedObj =
    selectedIdx !== '' && selectedIdx !== '__NEW__' ? items[Number(selectedIdx)] || null : null;
  const pesertaNum = parseFloat(jumlahPeserta);
  const biayaNum = parseFloat(biayaPeserta);
  const kegiatanNum = jumlahKegiatan.trim() === '' ? 1 : parseFloat(jumlahKegiatan);
  const effectiveKegiatan = !Number.isNaN(kegiatanNum) && kegiatanNum > 0 ? kegiatanNum : 1;
  const jumlahTotal =
    !Number.isNaN(pesertaNum) && !Number.isNaN(biayaNum)
      ? pesertaNum * biayaNum * effectiveKegiatan
      : 0;
  const canSubmit = Boolean(namaKegiatan.trim());

  const hasValue = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';
  const missingCols = selectedObj
    ? [
        hasValue(selectedObj.jumlahPeserta) ? '' : 'Jumlah Peserta',
        hasValue(selectedObj.biayaPeserta) ? '' : 'Biaya Pendaftaran',
        hasValue(selectedObj.jumlahKegiatan) ? '' : 'Jumlah Kegiatan',
        hasValue(selectedObj.waktuPelaksanaan) ? '' : 'Waktu Pelaksanaan',
        hasValue(selectedObj.kodeKegiatan) ? '' : 'Kode Kegiatan',
        hasValue(selectedObj.bentuk) ? '' : 'Bentuk Kegiatan',
      ].filter(Boolean)
    : [];

  const collectUnique = (getter: (item: AnalisisWorkshopItem) => unknown): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of items) {
      const s = String(getter(item) || '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
    return out;
  };
  const bentukOptions = collectUnique((x) => x.bentuk);
  const waktuOptions = Array.from(
    new Set([
      ...collectUnique((x) => x.waktuPelaksanaan),
      ...MONTHS,
      '6 Bulan',
      '12 Bulan',
      'Februari, November',
      'Juni, Desember',
      'Februari, Mei, Agustus, November',
    ])
  );
  const kodeOptions = collectUnique((x) => x.kodeKegiatan);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = namaKegiatan.trim();
    if (!cleanNama) {
      onNotify('Pilih dari dropdown atau isi Nama Kegiatan terlebih dahulu.', 'error');
      return;
    }
    setSaving(true);
    try {
      await callArbGasApi(
        'saveAnalisisWorkshop',
        {
          rowNumber: selectedObj?.rowNumber,
          namaKegiatan: cleanNama,
          pesertaKegiatan: pesertaKegiatan.trim(),
          jumlahKegiatan:
            jumlahKegiatan.trim() === '' || Number.isNaN(kegiatanNum) ? '' : kegiatanNum,
          bentukKegiatan: bentukKegiatan.trim(),
          jumlahPeserta:
            jumlahPeserta.trim() === '' || Number.isNaN(pesertaNum) ? '' : pesertaNum,
          biayaPeserta:
            biayaPeserta.trim() === '' || Number.isNaN(biayaNum) ? '' : biayaNum,
          jumlahTotal,
          waktuPelaksanaan: waktuPelaksanaan.trim(),
          kodeKegiatan: kodeKegiatan.trim(),
        },
        apiOptions
      );
      onNotify(
        `Data "${cleanNama}" berhasil disimpan ke Sheets (Jumlah otomatis dihitung).`,
        'success'
      );
      await loadWorkshopData(selectedObj?.rowNumber);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan data kegiatan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await callArbGasApi('clearAnalisisWorkshopGugus', {}, apiOptions);
      onNotify(
        'Input Jumlah Peserta pada tabel Workshop/KKG/Bimtek berhasil dikosongkan.',
        'success'
      );
      setConfirmClear(false);
      setSelectedIdx('');
      resetFields();
      await loadWorkshopData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membersihkan tabel.', 'error');
    } finally {
      setClearing(false);
    }
  };

  const existingRowTotal =
    (selectedObj &&
      Number(
        selectedObj.jumlahTotal !== undefined && selectedObj.jumlahTotal !== ''
          ? selectedObj.jumlahTotal
          : (parseFloat(String(selectedObj.jumlahPeserta ?? '')) || 0) *
              (parseFloat(String(selectedObj.biayaPeserta ?? '')) || 0) *
              (parseFloat(String(selectedObj.jumlahKegiatan ?? '1')) || 1)
      )) ||
    0;
  const deltaAfterSave = jumlahTotal - existingRowTotal;
  const estimatedRemaining =
    targetAnggaran !== null && deltaAfterSave !== 0 ? targetAnggaran - deltaAfterSave : null;
  const isTargetNegative = targetAnggaran !== null && targetAnggaran < 0;

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Analisis Workshop/KKG/Bimtek Tk. Gugus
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
              Menarik data kegiatan dari Google Sheets...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {!apiOptions?.forceDemo &&
                items.length > 0 &&
                targetAnggaran === null && (
                  <div className="px-3 py-2.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-[11px] leading-relaxed">
                    <p className="font-bold">Perlu Update Code.gs pada Apps Script Sekolah Ini</p>
                    <p className="mt-0.5">
                      Apps Script sekolah masih perlu diperbarui agar{' '}
                      <span className="font-semibold">Biaya Pendaftaran</span>,{' '}
                      <span className="font-semibold">Waktu Pelaksanaan</span>, dan{' '}
                      <span className="font-semibold">Target Anggaran (Kolom Q)</span> ditarik
                      otomatis. Salin <code>Code.gs</code> terbaru lalu klik{' '}
                      <span className="font-semibold">
                        Deploy &rarr; Manage deployments &rarr; Edit &rarr; New version &rarr; Deploy
                      </span>
                      .
                    </p>
                  </div>
                )}

              <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <label className="font-semibold text-emerald-950">
                    Target Anggaran yang Harus Dihabiskan
                  </label>
                  <span className="text-[10px] font-semibold text-emerald-700">Terkoneksi</span>
                </div>
                <input
                  type="text"
                  readOnly
                  value={
                    targetAnggaran === null
                      ? 'Belum ditarik dari Database'
                      : `Rp ${targetAnggaran.toLocaleString('id-ID')}`
                  }
                  className={`w-full px-3 py-2 border rounded-xl font-mono font-bold tabular-nums ${
                    targetAnggaran === null
                      ? 'border-slate-200 bg-slate-100 text-slate-500'
                      : isTargetNegative
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-emerald-300 bg-white text-emerald-800'
                  }`}
                />
                {(anggaranWorkshop !== null ||
                  dianggarkan !== null ||
                  estimatedRemaining !== null) && (
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px] text-emerald-900/80">
                    <span>
                      {anggaranWorkshop !== null && (
                        <>
                          Target:{' '}
                          <strong>Rp {anggaranWorkshop.toLocaleString('id-ID')}</strong>
                        </>
                      )}
                      {anggaranWorkshop !== null && dianggarkan !== null && ' · '}
                      {dianggarkan !== null && (
                        <>
                          Dianggarkan:{' '}
                          <strong>Rp {dianggarkan.toLocaleString('id-ID')}</strong>
                        </>
                      )}
                    </span>
                    {estimatedRemaining !== null && (
                      <span
                        className={
                          estimatedRemaining < 0
                            ? 'font-bold text-rose-700'
                            : 'font-bold text-emerald-800'
                        }
                      >
                        Estimasi sisa setelah simpan: Rp{' '}
                        {estimatedRemaining.toLocaleString('id-ID')}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Pilih Kegiatan{' '}
                  <span className="font-normal text-slate-400">(Give Me Five)</span>
                </label>
                <select
                  value={selectedIdx}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedIdx(val);
                    if (val === '__NEW__') {
                      resetFields('1');
                      return;
                    }
                    if (val === '') {
                      resetFields();
                      return;
                    }
                    const picked = items[Number(val)] || null;
                    fillFromItem(picked);
                  }}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                >
                  <option value="">-- Pilih Kegiatan --</option>
                  {items.map((item, idx) => {
                    const pCount = parseFloat(String(item.jumlahPeserta ?? ''));
                    const bCost = parseFloat(String(item.biayaPeserta ?? ''));
                    const kCount = parseFloat(String(item.jumlahKegiatan ?? '1'));
                    const effK = !Number.isNaN(kCount) && kCount > 0 ? kCount : 1;
                    const hasParticipants = !Number.isNaN(pCount) && pCount > 0;
                    const explicitTotal =
                      item.jumlahTotal !== undefined &&
                      item.jumlahTotal !== null &&
                      String(item.jumlahTotal).trim() !== ''
                        ? parseFloat(String(item.jumlahTotal))
                        : Number.NaN;
                    const rowCost =
                      !Number.isNaN(explicitTotal) && explicitTotal > 0
                        ? explicitTotal
                        : hasParticipants && !Number.isNaN(bCost)
                        ? pCount * bCost * effK
                        : 0;
                    const prefix = item.no ? `${item.no}. ` : '';
                    const suffix = hasParticipants
                      ? ` [Terisi: ${pCount} peserta${effK > 1 ? ` × ${effK} keg` : ''}${
                          rowCost > 0 ? ` · Rp ${rowCost.toLocaleString('id-ID')}` : ''
                        }]`
                      : ` [Belum ada peserta${effK > 1 ? ` · ${effK} keg` : ''}]`;
                    return (
                      <option key={idx} value={String(idx)}>
                        {prefix}
                        {item.nama}
                        {suffix}
                      </option>
                    );
                  })}
                  <option value="__NEW__">+ Tambah Kegiatan Baru (Baris Kosong)</option>
                </select>
                {selectedObj && (
                  <div
                    className={`mt-2 px-3 py-2 rounded-xl border text-[11px] leading-relaxed ${
                      missingCols.length > 0
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    {selectedObj.rowNumber ? (
                      <span className="font-bold">Baris {selectedObj.rowNumber} di Sheets · </span>
                    ) : null}
                    {missingCols.length > 0 ? (
                      <span>
                        Otomatis ditarik dari Database. Kolom kosong ({missingCols.join(', ')})
                        bersifat <strong>opsional &amp; bisa diedit</strong> langsung di bawah.
                      </span>
                    ) : (
                      <span>Seluruh kolom otomatis terisi dari Sheets &amp; tetap bisa diedit bila perlu.</span>
                    )}
                    {selectedObj.peserta && (
                      <span className="block mt-0.5 text-[10px] opacity-85">
                        Sasaran Peserta: <strong>{selectedObj.peserta}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 gap-1">
                  <label className="font-semibold text-slate-700">
                    Nama Kegiatan{' '}
                    <span className="font-normal text-slate-400">
                      (Terisi otomatis &amp; bisa diedit)
                    </span>
                  </label>
                  {selectedObj && hasValue(selectedObj.nama) && (
                    <span className="text-[10px] font-semibold text-emerald-700">Terkoneksi</span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={namaKegiatan}
                  onChange={(e) => setNamaKegiatan(e.target.value)}
                  placeholder="Pilih dari dropdown di atas atau ketik nama kegiatan..."
                  className={`w-full px-3 py-2 border rounded-xl focus:outline-none focus:border-emerald-600 ${
                    selectedObj && hasValue(selectedObj.nama)
                      ? 'border-slate-200 bg-slate-50 font-semibold text-slate-800'
                      : 'border-slate-200 bg-white'
                  }`}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="font-semibold text-slate-700">
                      Jumlah Kegiatan{' '}
                      <span className="font-normal text-slate-400">(Kolom J)</span>
                    </label>
                    {selectedObj &&
                      (hasValue(selectedObj.jumlahKegiatan) ? (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          Terkoneksi
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700">Kosong</span>
                      ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={jumlahKegiatan}
                    onChange={(e) => setJumlahKegiatan(e.target.value)}
                    placeholder="Contoh: 2 (kali/tahun)"
                    className={`w-full px-3 py-2 border rounded-xl tabular-nums focus:outline-none focus:border-emerald-600 ${
                      selectedObj && hasValue(selectedObj.jumlahKegiatan)
                        ? 'border-slate-200 bg-slate-50 font-semibold text-slate-700'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="font-semibold text-slate-700">
                      Bentuk Kegiatan{' '}
                      <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    {selectedObj &&
                      (hasValue(selectedObj.bentuk) ? (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          Terkoneksi
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700">Kosong</span>
                      ))}
                  </div>
                  <input
                    type="text"
                    list="arb-workshop-bentuk-list"
                    value={bentukKegiatan}
                    onChange={(e) => setBentukKegiatan(e.target.value)}
                    placeholder="Opsional (misal: Bimtek / KKG)"
                    className={`w-full px-3 py-2 border rounded-xl focus:outline-none focus:border-emerald-600 ${
                      selectedObj && hasValue(selectedObj.bentuk)
                        ? 'border-slate-200 bg-slate-50 font-semibold text-slate-700'
                        : 'border-slate-200 bg-white text-slate-900'
                    }`}
                  />
                  <datalist id="arb-workshop-bentuk-list">
                    {Array.from(
                      new Set([...bentukOptions, 'Bimtek', 'Workshop', 'KKG', 'Seminar', 'Lokakarya'])
                    ).map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="font-semibold text-slate-700">
                      Jumlah Peserta{' '}
                      <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    {selectedObj &&
                      (hasValue(selectedObj.jumlahPeserta) ? (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          Terkoneksi
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-700">Kosong</span>
                      ))}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={jumlahPeserta}
                    onChange={(e) => setJumlahPeserta(e.target.value)}
                    placeholder="Opsional (contoh: 2)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="font-semibold text-slate-700">
                      Biaya Pendaftaran (Rp){' '}
                      <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    {selectedObj && hasValue(selectedObj.biayaPeserta) && (
                      <span className="text-[10px] font-semibold text-emerald-700">Terkoneksi</span>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={biayaPeserta}
                    onChange={(e) => setBiayaPeserta(e.target.value)}
                    placeholder="Opsional (contoh: 150000)"
                    className={`w-full px-3 py-2 border rounded-xl tabular-nums focus:outline-none focus:border-emerald-600 ${
                      selectedObj && hasValue(selectedObj.biayaPeserta)
                        ? 'border-slate-200 bg-slate-50 font-semibold text-slate-700'
                        : 'border-slate-200 bg-white'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jumlah (Rp){' '}
                    <span className="font-normal text-emerald-700">
                      (Peserta &times; Biaya &times; Kegiatan)
                    </span>
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`Rp ${jumlahTotal.toLocaleString('id-ID')}`}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-mono font-bold text-emerald-700 tabular-nums"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1 gap-1">
                    <label className="font-semibold text-slate-700">
                      Waktu Pelaksanaan{' '}
                      <span className="font-normal text-slate-400">(Opsional)</span>
                    </label>
                    {selectedObj && hasValue(selectedObj.waktuPelaksanaan) && (
                      <span className="text-[10px] font-semibold text-emerald-700">Terkoneksi</span>
                    )}
                  </div>
                  <input
                    type="text"
                    list="arb-workshop-waktu-list"
                    value={waktuPelaksanaan}
                    onChange={(e) => setWaktuPelaksanaan(e.target.value)}
                    placeholder="Opsional (misal: Juli)"
                    className={`w-full px-3 py-2 border rounded-xl focus:outline-none focus:border-emerald-600 ${
                      selectedObj && hasValue(selectedObj.waktuPelaksanaan)
                        ? 'border-slate-200 bg-slate-50 font-semibold text-slate-700'
                        : 'border-slate-200 bg-white'
                    }`}
                  />
                  <datalist id="arb-workshop-waktu-list">
                    {waktuOptions.map((opt) => (
                      <option key={opt} value={opt} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 gap-1">
                  <label className="font-semibold text-slate-700">
                    Kode Kegiatan{' '}
                    <span className="font-normal text-slate-400">
                      (Opsional, otomatis dari Terkoneksi &amp; bisa diubah)
                    </span>
                  </label>
                  {selectedObj && hasValue(selectedObj.kodeKegiatan) && (
                    <span className="text-[10px] font-semibold text-emerald-700">
                      Dari Database
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  list="arb-workshop-kode-list"
                  value={kodeKegiatan}
                  onChange={(e) => setKodeKegiatan(e.target.value)}
                  placeholder="Opsional (otomatis dari Database atau ketik manual...)"
                  className={`w-full px-3 py-2 border rounded-xl focus:outline-none focus:border-emerald-600 ${
                    selectedObj && hasValue(selectedObj.kodeKegiatan)
                      ? 'border-slate-200 bg-slate-50 font-semibold text-slate-700'
                      : 'border-slate-200 bg-white'
                  }`}
                />
                <datalist id="arb-workshop-kode-list">
                  {kodeOptions.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bersihkan Input</span>
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !canSubmit}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan ke Sheets'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      <ArbConfirmDialog
        isOpen={confirmClear}
        title="Konfirmasi Kosongkan Input Workshop"
        message="Yakin ingin mengosongkan kolom input sekolah (Jumlah Peserta) pada tabel Workshop/KKG/Bimtek? Daftar kegiatan, Jumlah Kegiatan, dan rumus Jumlah (=D*E*J) tetap dipertahankan."
        confirmLabel="Ya, Kosongkan"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClear}
      />
    </>
  );
};

/* ============================================================================
 * 4. MODAL ANALISIS BUKU
 * ============================================================================ */
interface AnalisisBukuModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnalisisBukuModal: React.FC<AnalisisBukuModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [kelas, setKelas] = useState('');
  const [jenisBuku, setJenisBuku] = useState('');
  const [judulBuku, setJudulBuku] = useState('');
  const [het, setHet] = useState('');
  const [jumlahSiswaGuru, setJumlahSiswaGuru] = useState('');
  const [jmlBukuAda, setJmlBukuAda] = useState('');
  const [satuan, setSatuan] = useState('Eks');
  const [penyedia, setPenyedia] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setKelas('');
    setJenisBuku('');
    setJudulBuku('');
    setHet('');
    setJumlahSiswaGuru('');
    setJmlBukuAda('');
    setSatuan('Eks');
    setPenyedia('');
  }, [isOpen]);

  if (!isOpen) return null;

  const hetNum = parseFloat(het) || 0;
  const siswaGuruNum = parseFloat(jumlahSiswaGuru) || 0;
  const bukuAdaNum = parseFloat(jmlBukuAda) || 0;
  const jumlahKebutuhan = Math.max(0, siswaGuruNum - bukuAdaNum);
  const jumlahTotal = hetNum * jumlahKebutuhan;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callArbGasApi(
        'saveAnalisisBuku',
        {
          kelas: kelas.trim(),
          jenisBuku: jenisBuku.trim(),
          judulBuku: judulBuku.trim(),
          het: hetNum,
          jumlahSiswaGuru: siswaGuruNum,
          jmlBukuAda: bukuAdaNum,
          jumlahKebutuhan,
          satuan: satuan.trim() || 'Eks',
          jumlahTotal,
          penyedia: penyedia.trim(),
        },
        apiOptions
      );
      onNotify('Data Analisis Kebutuhan Buku berhasil disimpan ke Google Sheets.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan Analisis Buku.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await callArbGasApi('clearAnalisisBuku', {}, apiOptions);
      onNotify('Tabel Analisis Buku berhasil dibersihkan.', 'success');
      setConfirmClear(false);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membersihkan tabel Analisis Buku.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">Analisis Kebutuhan Buku</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelas</label>
                <input
                  type="text"
                  required
                  list="arb-buku-kelas-options"
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  placeholder="Contoh: Kelas 1 / Guru"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
                <datalist id="arb-buku-kelas-options">
                  <option value="Kelas 1" />
                  <option value="Kelas 2" />
                  <option value="Kelas 3" />
                  <option value="Kelas 4" />
                  <option value="Kelas 5" />
                  <option value="Kelas 6" />
                  <option value="Semua Kelas" />
                  <option value="Guru" />
                  <option value="Perpustakaan" />
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jenis Buku</label>
                <input
                  type="text"
                  required
                  list="arb-buku-jenis-options"
                  value={jenisBuku}
                  onChange={(e) => setJenisBuku(e.target.value)}
                  placeholder="Contoh: Buku Teks Utama"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
                <datalist id="arb-buku-jenis-options">
                  <option value="Buku Teks Utama" />
                  <option value="Buku Teks Pendamping" />
                  <option value="Buku Non-Teks / Pengayaan" />
                  <option value="Buku Panduan Guru" />
                  <option value="Buku Referensi" />
                </datalist>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Judul Buku</label>
              <input
                type="text"
                required
                value={judulBuku}
                onChange={(e) => setJudulBuku(e.target.value)}
                placeholder="Masukkan judul buku lengkap..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">HET (Rp)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={het}
                  onChange={(e) => setHet(e.target.value)}
                  placeholder="Contoh: 25000"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Siswa/Guru
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={jumlahSiswaGuru}
                  onChange={(e) => setJumlahSiswaGuru(e.target.value)}
                  placeholder="Contoh: 28"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jml Buku yang Ada
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={jmlBukuAda}
                  onChange={(e) => setJmlBukuAda(e.target.value)}
                  placeholder="Contoh: 10"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kebutuhan Buku
                </label>
                <input
                  type="text"
                  readOnly
                  value={jumlahKebutuhan}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-bold text-slate-800 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Satuan</label>
                <input
                  type="text"
                  required
                  list="arb-buku-satuan-options"
                  value={satuan}
                  onChange={(e) => setSatuan(e.target.value)}
                  placeholder="Eks"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
                <datalist id="arb-buku-satuan-options">
                  <option value="Eks" />
                  <option value="Buah" />
                  <option value="Paket" />
                  <option value="Set" />
                </datalist>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jumlah (Rp)</label>
                <input
                  type="text"
                  readOnly
                  value={`Rp ${jumlahTotal.toLocaleString('id-ID')}`}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-mono font-bold text-emerald-700 tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Penyedia (CV/Toko)
              </label>
              <input
                type="text"
                value={penyedia}
                onChange={(e) => setPenyedia(e.target.value)}
                placeholder="Contoh: SIPLah / CV Mitra Pustaka (opsional)"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ArbConfirmDialog
        isOpen={confirmClear}
        title="Konfirmasi Bersihkan Analisis Buku"
        message="Yakin ingin mengosongkan seluruh data pada tabel Analisis Kebutuhan Buku? Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Kosongkan"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClear}
      />
    </>
  );
};

/* ============================================================================
 * 5. MODAL ANALISIS SARPRAS (BELANJA PERALATAN)
 * ============================================================================ */
interface AnalisisSarprasModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AnalisisSarprasModal: React.FC<AnalisisSarprasModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [jenisAlat, setJenisAlat] = useState('');
  const [jumlahBaik, setJumlahBaik] = useState('');
  const [jumlahRusakRingan, setJumlahRusakRingan] = useState('');
  const [jumlahRusakBerat, setJumlahRusakBerat] = useState('');
  const [kebutuhanIdeal, setKebutuhanIdeal] = useState('');
  const [spesifikasi, setSpesifikasi] = useState('');
  const [sumberAnggaran, setSumberAnggaran] = useState('Dana BOS');
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setJenisAlat('');
    setJumlahBaik('');
    setJumlahRusakRingan('');
    setJumlahRusakBerat('');
    setKebutuhanIdeal('');
    setSpesifikasi('');
    setSumberAnggaran('Dana BOS');
  }, [isOpen]);

  if (!isOpen) return null;

  const baikNum = parseFloat(jumlahBaik) || 0;
  const rusakRinganNum = parseFloat(jumlahRusakRingan) || 0;
  const rusakBeratNum = parseFloat(jumlahRusakBerat) || 0;
  const idealNum = parseFloat(kebutuhanIdeal) || 0;
  const kekurangan = Math.max(0, idealNum - baikNum);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callArbGasApi(
        'saveAnalisisSarpras',
        {
          jenisAlat: jenisAlat.trim(),
          jumlahBaik: baikNum,
          jumlahRusakRingan: rusakRinganNum,
          jumlahRusakBerat: rusakBeratNum,
          kebutuhanIdeal: idealNum,
          spesifikasi: spesifikasi.trim(),
          sumberAnggaran: sumberAnggaran.trim() || 'Dana BOS',
        },
        apiOptions
      );
      onNotify('Data Analisis Kebutuhan Sarpras berhasil disimpan ke Google Sheets.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan Analisis Sarpras.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    try {
      await callArbGasApi('clearAnalisisSarpras', {}, apiOptions);
      onNotify('Tabel Analisis Kebutuhan Sarpras berhasil dibersihkan.', 'success');
      setConfirmClear(false);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membersihkan tabel Analisis Sarpras.', 'error');
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-emerald-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Analisis Kebutuhan Sarana (Sarpras)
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

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Jenis Alat / Sarana
              </label>
              <input
                type="text"
                required
                value={jenisAlat}
                onChange={(e) => setJenisAlat(e.target.value)}
                placeholder="Contoh: Meja Kursi Siswa / Laptop / Proyektor"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Ada (Baik)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={jumlahBaik}
                  onChange={(e) => setJumlahBaik(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Ada (Rusak Ringan)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={jumlahRusakRingan}
                  onChange={(e) => setJumlahRusakRingan(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Ada (Rusak Berat)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={jumlahRusakBerat}
                  onChange={(e) => setJumlahRusakBerat(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kebutuhan Ideal</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={kebutuhanIdeal}
                  onChange={(e) => setKebutuhanIdeal(e.target.value)}
                  placeholder="Contoh: 28"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px]">
              <span className="text-slate-600 font-medium">
                Selisih Kebutuhan (Ideal − Kondisi Baik):
              </span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {kekurangan} unit
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Spesifikasi</label>
              <textarea
                rows={2}
                value={spesifikasi}
                onChange={(e) => setSpesifikasi(e.target.value)}
                placeholder="Contoh: Kayu jati / RAM 8GB SSD 256GB / dll..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sumber Anggaran</label>
              <input
                type="text"
                required
                list="arb-sarpras-sumber-options"
                value={sumberAnggaran}
                onChange={(e) => setSumberAnggaran(e.target.value)}
                placeholder="Dana BOS"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
              />
              <datalist id="arb-sarpras-sumber-options">
                <option value="Dana BOS" />
                <option value="BOSP Reguler" />
                <option value="BOSP Kinerja" />
                <option value="DAK / Lainnya" />
              </datalist>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ArbConfirmDialog
        isOpen={confirmClear}
        title="Konfirmasi Bersihkan Analisis Sarpras"
        message="Yakin ingin mengosongkan seluruh data pada tabel Analisis Kebutuhan Sarpras? Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Kosongkan"
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClear}
      />
    </>
  );
};
