import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckSquare,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Minus,
  PenTool,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  BkuRecord,
  IdentitasSekolah,
  MenuMakan,
  PtkRecord,
  RegisterBulananData,
  ShopProfile,
  SignaturesConfig,
} from '../types/bosmart';
import {
  BULAN_INDO,
  fmt,
  formatTanggalIndo,
  getMonthKey,
  toIsoDateInput,
} from '../utils/formatters';
import {
  buildKwitansiPrintHtml,
  buildLpjPrintHtml,
  buildPemeriksaanKasPrintHtml,
  buildRapatBodyHtml,
  buildRegisterKasPrintHtml,
  buildSppdPrintHtml,
  downloadDokumenWord,
  NegosiasiItemOverride,
  printHtmlViaIframe,
  wrapRapatHtmlForPrint,
} from '../utils/printTemplates';
import { fetchMenuMakanOptions } from '../services/gasApi';
import {
  clampSignatureScale,
  DEFAULT_SIGNATURE_SCALE,
  MAX_SIGNATURE_SCALE,
  MIN_SIGNATURE_SCALE,
  processSignatureImage,
} from '../utils/signatures';

/* ==========================================================================
   1. MODAL TAMBAH / EDIT TRANSAKSI BKU
   ========================================================================== */
interface TransactionModalProps {
  isOpen: boolean;
  initialRecord: BkuRecord | null;
  onClose: () => void;
  onSave: (record: BkuRecord) => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  initialRecord,
  onClose,
  onSave,
}) => {
  const [tanggal, setTanggal] = useState('');
  const [noBukti, setNoBukti] = useState('');
  const [kodeKegiatan, setKodeKegiatan] = useState('');
  const [kodeRekening, setKodeRekening] = useState('');
  const [namaBarang, setNamaBarang] = useState('');
  const [qty, setQty] = useState(1);
  const [satuan, setSatuan] = useState('buah');
  const [uraian, setUraian] = useState('');
  const [penerimaan, setPenerimaan] = useState(0);
  const [pengeluaran, setPengeluaran] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    if (initialRecord) {
      setTanggal(toIsoDateInput(initialRecord.tanggal));
      setNoBukti(initialRecord.no_bukti || '');
      setKodeKegiatan(initialRecord.kode_kegiatan || '');
      setKodeRekening(initialRecord.kode_rekening || '');
      const teks = initialRecord.uraian || '';
      const match = teks.match(/(.*?)\s*\((\d+)\s*(\w+)\)$/);
      if (match) {
        setNamaBarang(match[1].trim());
        setQty(Number(match[2]) || 1);
        setSatuan(match[3] || 'buah');
      } else {
        setNamaBarang(teks);
        setQty(initialRecord.qty || 1);
        setSatuan(initialRecord.satuan || 'buah');
      }
      setUraian(teks);
      setPenerimaan(initialRecord.penerimaan || 0);
      setPengeluaran(initialRecord.pengeluaran || 0);
    } else {
      setTanggal(new Date().toISOString().split('T')[0]);
      setNoBukti('');
      setKodeKegiatan('');
      setKodeRekening('');
      setNamaBarang('');
      setQty(1);
      setSatuan('buah');
      setUraian('');
      setPenerimaan(0);
      setPengeluaran(0);
    }
  }, [isOpen, initialRecord]);

  if (!isOpen) return null;

  const updateBuilder = (newNama: string, newQty: number, newSatuan: string) => {
    setNamaBarang(newNama);
    setQty(newQty);
    setSatuan(newSatuan);
    if (newNama.trim()) {
      setUraian(`${newNama.trim()} (${newQty} ${newSatuan})`);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      tanggal,
      no_bukti: noBukti.trim(),
      kode_kegiatan: kodeKegiatan.trim(),
      kode_rekening: kodeRekening.trim(),
      uraian: uraian.trim(),
      penerimaan: Number(penerimaan) || 0,
      pengeluaran: Number(pengeluaran) || 0,
      saldo: 0,
      qty,
      satuan,
    });
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm">
            {initialRecord ? 'Edit Transaksi BKU' : 'Tambah Transaksi BKU'}
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tanggal</label>
              <input
                type="date"
                required
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">No. Bukti</label>
              <input
                type="text"
                value={noBukti}
                onChange={(e) => setNoBukti(e.target.value)}
                placeholder="e.g. BPU-01 / BNU-01"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Kode Kegiatan</label>
              <input
                type="text"
                value={kodeKegiatan}
                onChange={(e) => setKodeKegiatan(e.target.value)}
                placeholder="e.g. 05.05.01"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Kode Rekening</label>
              <input
                type="text"
                value={kodeRekening}
                onChange={(e) => setKodeRekening(e.target.value)}
                placeholder="e.g. 5.1.02.01"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border border-slate-200 p-3 rounded-xl bg-slate-50">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Nama Barang</label>
              <input
                type="text"
                value={namaBarang}
                onChange={(e) => updateBuilder(e.target.value, qty, satuan)}
                placeholder="Kertas HVS"
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">QTY</label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => updateBuilder(namaBarang, Number(e.target.value) || 1, satuan)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Satuan</label>
              <select
                value={satuan}
                onChange={(e) => updateBuilder(namaBarang, qty, e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-indigo-500"
              >
                <option value="buah">buah</option>
                <option value="pcs">pcs</option>
                <option value="rim">rim</option>
                <option value="box">box</option>
                <option value="lembar">lembar</option>
                <option value="pack">pack</option>
                <option value="set">set</option>
                <option value="paket">paket</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Uraian / Deskripsi Akhir</label>
            <textarea
              rows={2}
              required
              value={uraian}
              onChange={(e) => setUraian(e.target.value)}
              placeholder="Masukkan uraian transaksi..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Penerimaan (Rp)</label>
              <input
                type="number"
                min={0}
                value={penerimaan}
                onChange={(e) => setPenerimaan(Number(e.target.value) || 0)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Pengeluaran (Rp)</label>
              <input
                type="number"
                min={0}
                value={pengeluaran}
                onChange={(e) => setPengeluaran(Number(e.target.value) || 0)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==========================================================================
   2. MODAL KONFIRMASI HAPUS
   ========================================================================== */
interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-sm rounded-2xl p-6 text-center">
        <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="font-bold text-slate-900 text-base">{title}</h3>
        <p className="text-xs text-slate-500 mt-1">{description}</p>
        <div className="flex gap-2 mt-5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   3. MODAL PILIH TRANSAKSI & CETAK LPJ / KWITANSI
   ========================================================================== */
interface PrintLpjSelectionModalProps {
  isOpen: boolean;
  records: BkuRecord[];
  tokoList: ShopProfile[];
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const PrintLpjSelectionModal: React.FC<PrintLpjSelectionModalProps> = ({
  isOpen,
  records,
  tokoList,
  identitas,
  customKopHtml,
  signatures,
  onClose,
  onNotify,
}) => {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [selectedTokoIdx, setSelectedTokoIdx] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState('');
  const [tanggalPesanan, setTanggalPesanan] = useState('');
  const [titimangsaKwitansi, setTitimangsaKwitansi] = useState('');
  const [showKwitansiForm, setShowKwitansiForm] = useState(false);
  const [kwitansiKet, setKwitansiKet] = useState('Belanja Barang/Jasa BOSP');
  const [kwitansiNominalOverride, setKwitansiNominalOverride] = useState('');
  const [includeNegosiasi, setIncludeNegosiasi] = useState(false);
  const [includeNotaWarung, setIncludeNotaWarung] = useState(false);
  const [tanggalPermohonanNego, setTanggalPermohonanNego] = useState('');
  const [tanggalNegosiasi, setTanggalNegosiasi] = useState('');
  const [tanggalFinalNego, setTanggalFinalNego] = useState('');
  const [waktuNegosiasi, setWaktuNegosiasi] = useState('09.00 WIB');
  const [tempatNegosiasi, setTempatNegosiasi] = useState('');
  const [markupPenawaranPersen, setMarkupPenawaranPersen] = useState<number>(5);
  const [diskonTawarPersen, setDiskonTawarPersen] = useState<number>(3);
  const [showNegoPerItem, setShowNegoPerItem] = useState(false);
  const [negoOverrides, setNegoOverrides] = useState<Record<number, NegosiasiItemOverride>>({});

  useEffect(() => {
    if (isOpen) {
      setSelectedIndices([]);
      setSelectedMonth('');
      setShowKwitansiForm(false);
      setKwitansiNominalOverride('');
      setIncludeNegosiasi(false);
      setIncludeNotaWarung(false);
      setTanggalPermohonanNego('');
      setTanggalNegosiasi('');
      setTanggalFinalNego('');
      setWaktuNegosiasi('09.00 WIB');
      setTempatNegosiasi(identitas.namaSekolah || '');
      setMarkupPenawaranPersen(5);
      setDiskonTawarPersen(3);
      setShowNegoPerItem(false);
      setNegoOverrides({});
    }
  }, [isOpen, identitas.namaSekolah]);

  if (!isOpen) return null;

  const activeToko = tokoList[selectedTokoIdx] ||
    tokoList[0] || {
      nama_toko: 'Toko Mitra',
      alamat_toko: '',
      telepon_toko: '',
      pemilik_toko: 'Penyedia',
      logo_toko: '',
      no_rekening: '',
    };

  const handleToggleIndex = (idx: number) => {
    const targetRecord = records[idx];
    const targetNoBukti = (targetRecord?.no_bukti || '').trim().toLowerCase();
    const isCurrentlySelected = selectedIndices.includes(idx);

    if (targetNoBukti) {
      const matchingIndices = records
        .map((r, i) => ((r.no_bukti || '').trim().toLowerCase() === targetNoBukti ? i : -1))
        .filter((i) => i >= 0);

      if (isCurrentlySelected) {
        setSelectedIndices((prev) => prev.filter((i) => !matchingIndices.includes(i)));
      } else {
        setSelectedIndices((prev) => Array.from(new Set([...prev, ...matchingIndices])));
      }
    } else {
      setSelectedIndices((prev) =>
        isCurrentlySelected ? prev.filter((i) => i !== idx) : [...prev, idx]
      );
    }
  };

  const indexedRecords = records.map((record, originalIdx) => ({
    record,
    originalIdx,
    monthKey: getMonthKey(record.tanggal),
  }));

  let unknownMonthCount = 0;
  const monthCounts = indexedRecords.reduce<Record<string, number>>((acc, item) => {
    if (item.monthKey) {
      acc[item.monthKey] = (acc[item.monthKey] || 0) + 1;
    } else {
      unknownMonthCount += 1;
    }
    return acc;
  }, {});

  const availableMonthKeys = Object.keys(monthCounts).sort();

  const visibleRecords = selectedMonth
    ? selectedMonth === '__unknown__'
      ? indexedRecords.filter((item) => !item.monthKey)
      : indexedRecords.filter((item) => item.monthKey === selectedMonth)
    : indexedRecords;

  const selectedRecords = selectedIndices.map((i) => records[i]).filter(Boolean);
  const computedTotal = selectedRecords.reduce(
    (sum, r) => sum + (r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan),
    0
  );

  const handlePrintLpj = () => {
    if (selectedRecords.length === 0) {
      onNotify('Pilih minimal satu data transaksi untuk dicetak.', 'error');
      return;
    }
    const html = buildLpjPrintHtml({
      selectedRecords,
      toko: activeToko,
      identitas,
      tanggalPesananInput: tanggalPesanan,
      customKopHtml,
      includeNegosiasi,
      includeNotaWarung,
      tanggalPermohonanNegosiasiInput: tanggalPermohonanNego,
      tanggalNegosiasiInput: tanggalNegosiasi,
      tanggalFinalNegosiasiInput: tanggalFinalNego,
      waktuNegosiasi,
      tempatNegosiasi,
      markupPenawaranPersen,
      diskonTawarPersen,
      negosiasiOverrides: negoOverrides,
      signatures,
    });
    printHtmlViaIframe(html, 'print-lpj-iframe');
    onNotify('Menyiapkan dokumen LPJ untuk dicetak...', 'success');
    onClose();
  };

  const handlePrintKwitansi = () => {
    const nominal = kwitansiNominalOverride ? Number(kwitansiNominalOverride) : computedTotal;
    if (!nominal || nominal <= 0) {
      onNotify('Masukkan nominal atau pilih transaksi BKU terlebih dahulu.', 'error');
      return;
    }
    const html = buildKwitansiPrintHtml({
      totalNominal: nominal,
      keteranganBayar: kwitansiKet.trim() || 'Belanja Barang/Jasa BOSP',
      toko: activeToko,
      identitas,
      titimangsaInput: titimangsaKwitansi,
      signatures,
    });
    printHtmlViaIframe(html, 'print-kwitansi-iframe');
    onNotify('Menyiapkan Kwitansi resmi BOSP...', 'success');
    setShowKwitansiForm(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-900 text-sm">Pilih Bukti Transaksi Untuk Dicetak</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row gap-3 justify-between items-start lg:items-end">
          <div className="flex flex-wrap items-center gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Profil Toko Terkait
              </label>
              <select
                value={selectedTokoIdx}
                onChange={(e) => setSelectedTokoIdx(Number(e.target.value))}
                className="w-40 sm:w-44 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                {tokoList.map((t, i) => (
                  <option key={`${t.nama_toko}-${i}`} value={i}>
                    {t.nama_toko || `Toko ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-indigo-600 mb-1">
                Pilih Bulan
              </label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-36 sm:w-40 bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
              >
                <option value="">Semua Bulan ({records.length})</option>
                {availableMonthKeys.map((key) => {
                  const monthIdx = parseInt(key, 10) - 1;
                  const label = BULAN_INDO[monthIdx] || `Bulan ${key}`;
                  return (
                    <option key={key} value={key}>
                      {label} ({monthCounts[key]})
                    </option>
                  );
                })}
                {unknownMonthCount > 0 && (
                  <option value="__unknown__">
                    Tanpa Tanggal ({unknownMonthCount})
                  </option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Tanggal Pesanan (Opsional)
              </label>
              <input
                type="date"
                value={tanggalPesanan}
                onChange={(e) => setTanggalPesanan(e.target.value)}
                className="w-36 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-indigo-600 mb-1">
                Titimangsa Kwitansi
              </label>
              <input
                type="date"
                value={titimangsaKwitansi}
                onChange={(e) => setTitimangsaKwitansi(e.target.value)}
                className="w-36 bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowKwitansiForm(!showKwitansiForm)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5" />
              Kwitansi
            </button>
            <button
              type="button"
              onClick={() => setSelectedIndices([])}
              className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            >
              Bersihkan
            </button>
          </div>
        </div>

        {showKwitansiForm && (
          <div className="p-4 bg-emerald-50/60 border-b border-emerald-200 space-y-3 text-xs">
            <p className="font-bold text-emerald-900">Detail Cetak Kwitansi Langsung</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Untuk Pembayaran</label>
                <input
                  type="text"
                  value={kwitansiKet}
                  onChange={(e) => setKwitansiKet(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nominal (Rp) — Otomatis: Rp {fmt(computedTotal)}
                </label>
                <input
                  type="number"
                  value={kwitansiNominalOverride}
                  onChange={(e) => setKwitansiNominalOverride(e.target.value)}
                  placeholder={String(computedTotal || 0)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowKwitansiForm(false)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-semibold cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handlePrintKwitansi}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Kwitansi
              </button>
            </div>
          </div>
        )}

        <div className="px-4 py-2.5 bg-indigo-50/40 border-b border-slate-200 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeNegosiasi}
                onChange={(e) => setIncludeNegosiasi(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Sertakan Paket Negosiasi Barang/Jasa (3 Tahap: Awal → Tawar-Menawar → Final)</span>
              <span className="text-[11px] font-medium text-slate-400">(Opsional)</span>
            </label>
            {includeNegosiasi && selectedRecords.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNegoPerItem((prev) => !prev)}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                {showNegoPerItem ? 'Sembunyikan harga manual' : 'Atur harga awal/tawar per item'}
              </button>
            )}
          </div>

          {includeNegosiasi && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tgl. Permohonan (Awal)
                  </label>
                  <input
                    type="date"
                    value={tanggalPermohonanNego}
                    onChange={(e) => setTanggalPermohonanNego(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tgl. Tawar-Menawar (BAKN)
                  </label>
                  <input
                    type="date"
                    value={tanggalNegosiasi}
                    onChange={(e) => setTanggalNegosiasi(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tgl. Kesepakatan Final
                  </label>
                  <input
                    type="date"
                    value={tanggalFinalNego}
                    onChange={(e) => setTanggalFinalNego(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Waktu Negosiasi
                  </label>
                  <input
                    type="text"
                    value={waktuNegosiasi}
                    onChange={(e) => setWaktuNegosiasi(e.target.value)}
                    placeholder="09.00 WIB"
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tempat Negosiasi
                  </label>
                  <input
                    type="text"
                    value={tempatNegosiasi}
                    onChange={(e) => setTempatNegosiasi(e.target.value)}
                    placeholder={identitas.namaSekolah || 'Ruang Kepala Sekolah'}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Penawaran Awal Penyedia (+%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={markupPenawaranPersen}
                    onChange={(e) => setMarkupPenawaranPersen(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tawar Awal Sekolah (-%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    step={0.5}
                    value={diskonTawarPersen}
                    onChange={(e) => setDiskonTawarPersen(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Harga final tetap sama persis dengan nilai BKU/Nota/SP. Ketiga dokumen (Permohonan Negosiasi, Berita Acara Klarifikasi &amp; Tawar-Menawar, serta Surat Kesepakatan Harga Final) dicetak berurutan sebelum Surat Pesanan (SP).
              </p>

              {showNegoPerItem && selectedRecords.length > 0 && (
                <div className="border border-slate-200 rounded-xl bg-white overflow-x-auto max-h-40">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                      <tr>
                        <th className="px-2.5 py-1.5">Barang / Uraian</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Harga Final</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Penawaran Awal (Rp)</th>
                        <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Tawar Sekolah (Rp)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedRecords.map((r, idx) => {
                        const qty = r.kuantitas || r.jumlah || r.qty || 1;
                        const nominal = r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan;
                        const hargaFinal = r.harga_satuan || (qty > 0 ? nominal / qty : nominal);
                        const ov = negoOverrides[idx] || {};
                        return (
                          <tr key={`${r.no_bukti}-${idx}`}>
                            <td className="px-2.5 py-1.5 text-slate-700 max-w-[200px] truncate">
                              {r.uraian || '-'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-900 whitespace-nowrap">
                              Rp {fmt(hargaFinal)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right">
                              <input
                                type="number"
                                min={0}
                                value={ov.penawaranAwal ?? ''}
                                placeholder="Otomatis"
                                onChange={(e) =>
                                  setNegoOverrides((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      ...prev[idx],
                                      penawaranAwal: e.target.value ? Number(e.target.value) : undefined,
                                    },
                                  }))
                                }
                                className="w-28 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-right font-mono focus:outline-none focus:border-indigo-500"
                              />
                            </td>
                            <td className="px-2.5 py-1.5 text-right">
                              <input
                                type="number"
                                min={0}
                                value={ov.tawarSekolah ?? ''}
                                placeholder="Otomatis"
                                onChange={(e) =>
                                  setNegoOverrides((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      ...prev[idx],
                                      tawarSekolah: e.target.value ? Number(e.target.value) : undefined,
                                    },
                                  }))
                                }
                                className="w-28 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-right font-mono focus:outline-none focus:border-indigo-500"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-indigo-100">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeNotaWarung}
                onChange={(e) => setIncludeNotaWarung(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <span>Sertakan Nota Warung / Nota Kontan (ukuran asli, lanjut otomatis ke nota berikutnya jika penuh)</span>
              <span className="text-[11px] font-medium text-slate-400">(Opsional)</span>
            </label>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-1.5 flex-1 bg-white">
          {records.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">Belum ada data transaksi BKU.</p>
          ) : visibleRecords.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">
              Tidak ada transaksi pada bulan yang dipilih.
            </p>
          ) : (
            visibleRecords.map(({ record: r, originalIdx }) => (
              <label
                key={originalIdx}
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-slate-700 text-xs font-medium"
              >
                <input
                  type="checkbox"
                  checked={selectedIndices.includes(originalIdx)}
                  onChange={() => handleToggleIndex(originalIdx)}
                  className="w-4 h-4 accent-indigo-600 rounded"
                />
                <span className="text-slate-600 font-mono font-semibold whitespace-nowrap">
                  {formatTanggalIndo(r.tanggal)}
                </span>
                <span className="text-slate-300">·</span>
                <span className="font-mono font-bold text-indigo-700 min-w-[75px] whitespace-nowrap">
                  {r.no_bukti || 'TANPA NO'}
                </span>
                <span className="text-slate-600 flex-1 break-words">{r.uraian || '-'}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  Rp {fmt(r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan)}
                </span>
              </label>
            ))
          )}
        </div>

        <div className="p-4 border-t border-slate-200 flex justify-between items-center bg-slate-50">
          <div className="text-xs text-slate-600">
            Dipilih: <strong>{selectedRecords.length}</strong> item · Total:{' '}
            <strong className="font-mono text-slate-900">Rp {fmt(computedTotal)}</strong>
            {includeNegosiasi && (
              <span className="ml-2 text-emerald-700 font-semibold">(+ Paket Negosiasi 3 Dok.)</span>
            )}
            {computedTotal >= 1000000 && (
              <span className="ml-2 text-indigo-700 font-semibold">(+ Otomatis SPK)</span>
            )}
          </div>
          <button
            type="button"
            onClick={handlePrintLpj}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Dokumen LPJ
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   4. MODAL PROFIL TOKO
   ========================================================================== */
interface ShopProfileModalProps {
  isOpen: boolean;
  initialShop: ShopProfile;
  tokoList?: ShopProfile[];
  ownerSignature?: string;
  ownerSignatureScale?: number;
  onClose: () => void;
  onSave: (shop: ShopProfile) => Promise<void>;
  onSaveOwnerSignature?: (dataUrl: string, scale: number) => void;
  onNotify?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ShopProfileModal: React.FC<ShopProfileModalProps> = ({
  isOpen,
  initialShop,
  tokoList = [],
  ownerSignature = '',
  ownerSignatureScale = DEFAULT_SIGNATURE_SCALE,
  onClose,
  onSave,
  onSaveOwnerSignature,
  onNotify,
}) => {
  const [form, setForm] = useState<ShopProfile>(initialShop);
  const [selectedTokoKey, setSelectedTokoKey] = useState<string>('__new__');
  const [saving, setSaving] = useState(false);
  const [sigDraft, setSigDraft] = useState<string>('');
  const [sigScale, setSigScale] = useState<number>(DEFAULT_SIGNATURE_SCALE);
  const [removeWhiteBg, setRemoveWhiteBg] = useState<boolean>(true);
  const [processingSig, setProcessingSig] = useState<boolean>(false);
  const wasOpenRef = React.useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (justOpened) {
      setForm(initialShop);
      const matchIdx = tokoList.findIndex(
        (t) =>
          t.nama_toko.trim().toLowerCase() === (initialShop.nama_toko || '').trim().toLowerCase() &&
          t.nama_toko.trim() !== ''
      );
      setSelectedTokoKey(matchIdx >= 0 ? String(matchIdx) : '__new__');
      setSigDraft(ownerSignature || '');
      setSigScale(clampSignatureScale(ownerSignatureScale));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialShop, ownerSignature, ownerSignatureScale]);

  useEffect(() => {
    if (!isOpen || selectedTokoKey === '__new__') return;
    const picked = tokoList[Number(selectedTokoKey)];
    if (!picked) {
      const matchIdx = tokoList.findIndex(
        (t) =>
          t.nama_toko.trim().toLowerCase() === (form.nama_toko || '').trim().toLowerCase() &&
          t.nama_toko.trim() !== ''
      );
      if (matchIdx >= 0) {
        setSelectedTokoKey(String(matchIdx));
      } else {
        setSelectedTokoKey('__new__');
      }
    }
  }, [isOpen, tokoList, selectedTokoKey, form.nama_toko]);

  if (!isOpen) return null;

  const handleUploadOwnerSig = async (file: File) => {
    setProcessingSig(true);
    try {
      const processed = await processSignatureImage(file, { removeWhiteBg });
      setSigDraft(processed);
      onNotify?.('Tanda tangan pemilik toko siap. Klik Simpan Profil untuk menerapkan.', 'info');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Gagal memproses gambar tanda tangan.',
        'error'
      );
    } finally {
      setProcessingSig(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama_toko.trim()) return;
    setSaving(true);
    try {
      await onSave(form);
      if (onSaveOwnerSignature) {
        try {
          onSaveOwnerSignature(sigDraft, clampSignatureScale(sigScale));
        } catch {
          onNotify?.(
            'Profil toko tersimpan, tetapi gagal menyimpan tanda tangan (kapasitas penyimpanan browser penuh).',
            'error'
          );
          return;
        }
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const previewImgHeight = Math.max(18, Math.round((42 * clampSignatureScale(sigScale)) / 100));

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center shrink-0">
          <h3 className="font-bold text-slate-900 text-sm">Pengaturan Profil Toko</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-5 space-y-3 text-xs overflow-y-auto flex-1">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Pilih Data Toko (Database Sheet Toko)
              </label>
              <select
                value={selectedTokoKey}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTokoKey(val);
                  if (val === '__new__') {
                    setForm({
                      nama_toko: '',
                      logo_toko: '',
                      alamat_toko: '',
                      pemilik_toko: '',
                      telepon_toko: '',
                      no_rekening: '',
                    });
                  } else {
                    const picked = tokoList[Number(val)];
                    if (picked) {
                      setForm({
                        nama_toko: picked.nama_toko || '',
                        logo_toko: picked.logo_toko || '',
                        logo_render_url: picked.logo_render_url,
                        alamat_toko: picked.alamat_toko || '',
                        pemilik_toko: picked.pemilik_toko || '',
                        telepon_toko: picked.telepon_toko || '',
                        no_rekening: picked.no_rekening || '',
                      });
                    }
                  }
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value="__new__">+ Tambah / Input Toko Baru</option>
                {tokoList.map((t, idx) => (
                  <option key={`${t.nama_toko}-${idx}`} value={String(idx)}>
                    {t.nama_toko}
                    {t.pemilik_toko ? ` — ${t.pemilik_toko}` : ''}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1">
                {tokoList.length > 0
                  ? `Tersedia ${tokoList.length} data toko dari sheet Toko.`
                  : 'Belum ada data toko tersimpan di sheet Toko.'}
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Nama Toko</label>
              <input
                type="text"
                required
                value={form.nama_toko}
                onChange={(e) => setForm({ ...form, nama_toko: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Logo Toko (URL Gambar)</label>
              <input
                type="text"
                value={form.logo_toko}
                onChange={(e) => setForm({ ...form, logo_toko: e.target.value })}
                placeholder="https://domain.com/logo.png"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Alamat Toko</label>
              <textarea
                rows={2}
                value={form.alamat_toko}
                onChange={(e) => setForm({ ...form, alamat_toko: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Nama Pemilik</label>
                <input
                  type="text"
                  value={form.pemilik_toko}
                  onChange={(e) => setForm({ ...form, pemilik_toko: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">No. HP / Telepon</label>
                <input
                  type="text"
                  value={form.telepon_toko}
                  onChange={(e) => setForm({ ...form, telepon_toko: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">No. Rekening Toko</label>
              <input
                type="text"
                value={form.no_rekening || ''}
                onChange={(e) => setForm({ ...form, no_rekening: e.target.value })}
                placeholder="Contoh: 0123456789 (Bank BJB)"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {onSaveOwnerSignature && (
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PenTool className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span className="font-bold text-slate-800 truncate">
                      Tanda Tangan Pemilik / Owner Toko
                    </span>
                  </div>
                  {sigDraft ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      Terpasang
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                      Kosong
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Tampil mengambang di depan teks pada Bukti Pembayaran, Kwitansi, Nota/Faktur, Negosiasi (BAKN &amp; SKHF), SP, BAST, SHP, dan SPK.
                </p>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-[11px] font-medium text-slate-700">
                    Bersihkan latar putih otomatis
                  </span>
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-slate-200 bg-white">
                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {processingSig
                            ? 'Memproses...'
                            : sigDraft
                              ? 'Ganti Gambar'
                              : 'Unggah Tanda Tangan'}
                        </span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/png,image/jpeg,image/jpg,image/webp"
                          disabled={processingSig}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadOwnerSig(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {sigDraft && (
                        <button
                          type="button"
                          onClick={() => setSigDraft('')}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    {sigDraft && (
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Ukuran Tanda Tangan
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-indigo-700 tabular-nums">
                              {sigScale}%
                            </span>
                            {sigScale !== DEFAULT_SIGNATURE_SCALE && (
                              <button
                                type="button"
                                onClick={() => setSigScale(DEFAULT_SIGNATURE_SCALE)}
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
                            onClick={() => setSigScale((s) => clampSignatureScale(s - 10))}
                            disabled={sigScale <= MIN_SIGNATURE_SCALE}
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
                            value={sigScale}
                            onChange={(e) => setSigScale(clampSignatureScale(Number(e.target.value)))}
                            className="flex-1 accent-indigo-600 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => setSigScale((s) => clampSignatureScale(s + 10))}
                            disabled={sigScale >= MAX_SIGNATURE_SCALE}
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
                  <div className="w-full sm:w-44 h-28 shrink-0 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center px-2.5 py-2 overflow-hidden text-center relative">
                    <p className="text-[10px] text-slate-500 leading-tight relative z-0">
                      Penyedia,
                      <br />
                      Pemilik Toko
                    </p>
                    <div className="relative w-full h-10 overflow-visible z-10 flex items-center justify-center">
                      {sigDraft ? (
                        <img
                          src={sigDraft}
                          alt="Tanda tangan pemilik toko"
                          style={{
                            height: `${previewImgHeight}px`,
                            maxWidth: `${Math.round((120 * sigScale) / 100)}px`,
                          }}
                          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-auto max-h-none object-contain pointer-events-none mix-blend-multiply z-20"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-400">Belum ada</span>
                      )}
                    </div>
                    <p className="text-[10px] font-bold text-slate-800 underline leading-tight truncate max-w-full relative z-0">
                      {form.pemilik_toko || 'Owner / Pemilik Toko'}
                    </p>
                    {form.nama_toko && (
                      <p className="text-[9px] text-slate-500 leading-tight truncate max-w-full relative z-0">
                        {form.nama_toko}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving || processingSig}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==========================================================================
   5. MODAL MENU MAKAN
   ========================================================================== */
interface MenuMakanModalProps {
  isOpen: boolean;
  initialMenu: MenuMakan | null;
  spreadsheetUrl?: string;
  onClose: () => void;
  onSave: (menu: MenuMakan) => Promise<void>;
}

export const MenuMakanModal: React.FC<MenuMakanModalProps> = ({
  isOpen,
  initialMenu,
  spreadsheetUrl,
  onClose,
  onSave,
}) => {
  const [namaMenu, setNamaMenu] = useState('');
  const [harga, setHarga] = useState<number>(0);
  const [keterangan, setKeterangan] = useState('');
  const [menuOptions, setMenuOptions] = useState<string[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadMenuOptions = useCallback(async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      const res = await fetchMenuMakanOptions(spreadsheetUrl);
      setMenuOptions(res.options);
      if (res.options.length === 0 && res.error) {
        setOptionsError(res.error);
      }
    } catch {
      setOptionsError('Daftar menu belum dapat dimuat dari Database.');
    } finally {
      setLoadingOptions(false);
    }
  }, [spreadsheetUrl]);

  useEffect(() => {
    if (isOpen) {
      setNamaMenu(initialMenu?.namaMenu || '');
      setHarga(initialMenu?.harga || 0);
      setKeterangan(initialMenu?.keterangan || '');
      if (Array.isArray(initialMenu?.daftarMenu) && initialMenu.daftarMenu.length > 0) {
        setMenuOptions(initialMenu.daftarMenu);
      }
      void loadMenuOptions();
    }
  }, [isOpen, initialMenu, loadMenuOptions]);

  if (!isOpen) return null;

  const trimmedCurrentMenu = namaMenu.trim();
  const displayOptions =
    trimmedCurrentMenu && !menuOptions.includes(trimmedCurrentMenu)
      ? [trimmedCurrentMenu, ...menuOptions]
      : menuOptions;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        namaMenu: namaMenu.trim(),
        harga: Number(harga) || 0,
        keterangan: keterangan.trim(),
        diupdate_pada: new Date().toLocaleString('id-ID'),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-md rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-indigo-600" />
            Pengaturan Menu Makan
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-semibold text-slate-600">Nama Menu / Paket Makan</label>
              <button
                type="button"
                onClick={() => void loadMenuOptions()}
                disabled={loadingOptions}
                title="Muat ulang daftar menu dari Database"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {loadingOptions ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>{loadingOptions ? 'Memuat...' : 'Muat Ulang'}</span>
              </button>
            </div>
            <select
              required
              value={namaMenu}
              onChange={(e) => setNamaMenu(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="">
                {loadingOptions ? 'Memuat daftar menu...' : '-- Pilih Menu Makan --'}
              </option>
              {displayOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {optionsError && !loadingOptions && (
              <p className="text-[11px] text-amber-700 mt-1">{optionsError}</p>
            )}
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Harga Satuan Porsi (Rp)</label>
            <input
              type="number"
              required
              value={harga}
              onChange={(e) => setHarga(Number(e.target.value) || 0)}
              placeholder="18000"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Keterangan Tambahan</label>
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Sudah termasuk kotak mika dan sendok"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>
          {initialMenu?.diupdate_pada && (
            <p className="text-[11px] text-slate-400 italic">
              Terakhir disimpan: {initialMenu.diupdate_pada}
            </p>
          )}
          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==========================================================================
   6. MODAL IDENTITAS SEKOLAH
   ========================================================================== */
interface IdentitasSekolahModalProps {
  isOpen: boolean;
  identitas: IdentitasSekolah;
  isSuperuser?: boolean;
  onClose: () => void;
  onSave: (identitas: IdentitasSekolah) => Promise<void>;
}

export const IdentitasSekolahModal: React.FC<IdentitasSekolahModalProps> = ({
  isOpen,
  identitas,
  isSuperuser = false,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<IdentitasSekolah>(identitas);
  const [unlocked, setUnlocked] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(identitas);
      setUnlocked(!identitas.terkunci);
    }
  }, [isOpen, identitas]);

  if (!isOpen) return null;

  const isLocked = Boolean(form.terkunci && (!unlocked || !isSuperuser));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    setSaving(true);
    try {
      await onSave({ ...form, terkunci: true });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-md rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm">Identitas Instansi / Sekolah</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
          {isLocked && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  {isSuperuser
                    ? 'Data identitas sekolah terkunci.'
                    : 'Data identitas sekolah terkunci permanen. Hanya dapat dibuka oleh Superuser.'}
                </span>
              </div>
              {isSuperuser && (
                <button
                  type="button"
                  onClick={() => setUnlocked(true)}
                  className="px-2.5 py-1 bg-white border border-amber-300 rounded-lg text-[11px] font-semibold text-amber-900 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Unlock className="w-3 h-3" />
                  Buka Kunci
                </button>
              )}
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Nama Sekolah / Instansi</label>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.namaSekolah}
              onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-600">Kepala Sekolah</label>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.namaKepsek}
              onChange={(e) => setForm({ ...form, namaKepsek: e.target.value })}
              placeholder="Nama Kepala Sekolah"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              disabled={isLocked}
              value={form.nipKepsek}
              onChange={(e) => setForm({ ...form, nipKepsek: e.target.value })}
              placeholder="NIP Kepala Sekolah"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              disabled={isLocked}
              value={form.skKepsek}
              onChange={(e) => setForm({ ...form, skKepsek: e.target.value })}
              placeholder="Nomor SK Kepala Sekolah"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-600">Bendahara BOSP</label>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.namaBendahara}
              onChange={(e) => setForm({ ...form, namaBendahara: e.target.value })}
              placeholder="Nama Bendahara"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              disabled={isLocked}
              value={form.nipBendahara}
              onChange={(e) => setForm({ ...form, nipBendahara: e.target.value })}
              placeholder="NIP Bendahara"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              disabled={isLocked}
              value={form.skBendahara}
              onChange={(e) => setForm({ ...form, skBendahara: e.target.value })}
              placeholder="Nomor SK Bendahara"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-slate-600">Pelaksana PBJ</label>
            <input
              type="text"
              required
              disabled={isLocked}
              value={form.namaPbj}
              onChange={(e) => setForm({ ...form, namaPbj: e.target.value })}
              placeholder="Nama Pelaksana PBJ"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              disabled={isLocked}
              value={form.nipPbj}
              onChange={(e) => setForm({ ...form, nipPbj: e.target.value })}
              placeholder="NIP Pelaksana PBJ"
              className="w-full bg-white disabled:bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
            >
              Tutup
            </button>
            {!isLocked && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==========================================================================
   7. MODAL CETAK SPPD
   ========================================================================== */
interface SppdModalProps {
  isOpen: boolean;
  ptkList: PtkRecord[];
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const SppdModal: React.FC<SppdModalProps> = ({
  isOpen,
  ptkList,
  identitas,
  customKopHtml,
  signatures,
  onClose,
  onNotify,
}) => {
  const [pegawai, setPegawai] = useState('');
  const [agenda, setAgenda] = useState('');
  const [tempat, setTempat] = useState('');
  const [tglBerangkat, setTglBerangkat] = useState('');
  const [tglKembali, setTglKembali] = useState('');
  const [noSurat, setNoSurat] = useState('');

  if (!isOpen) return null;

  const handlePrint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pegawai || !agenda) {
      onNotify('Mohon pilih Pegawai dan isi Agenda Kegiatan.', 'error');
      return;
    }

    const found = ptkList.find(
      (p) => p.nama.trim().toLowerCase() === pegawai.trim().toLowerCase()
    );

    const html = buildSppdPrintHtml({
      pegawai,
      nipPegawai: found?.nip || '-',
      jabatanPegawai: found?.jabatan || 'Guru / Staf',
      agenda,
      tempat: tempat || '-',
      tglBerangkat,
      tglKembali,
      noSurat: noSurat || '.../.../...',
      identitas,
      customKopHtml,
      signatures,
    });
    printHtmlViaIframe(html, 'print-sppd-iframe');
    onNotify('Menyiapkan dokumen SPPD 3 halaman...', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm">Cetak Dokumen SPPD</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePrint} className="p-5 space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Pegawai yang Ditugaskan</label>
            <select
              value={pegawai}
              onChange={(e) => setPegawai(e.target.value)}
              required
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            >
              <option value="">-- Pilih Pegawai --</option>
              {ptkList.map((p, idx) => (
                <option key={`${p.nama}-${idx}`} value={p.nama}>
                  {p.nama} {p.jabatan ? `(${p.jabatan})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Agenda Kegiatan</label>
            <input
              type="text"
              required
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
              placeholder="Contoh: Rapat Koordinasi Pengelolaan BOSP"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">Tempat Tujuan</label>
            <input
              type="text"
              value={tempat}
              onChange={(e) => setTempat(e.target.value)}
              placeholder="Contoh: Dinas Pendidikan Kab. Bandung Barat"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tanggal Berangkat</label>
              <input
                type="date"
                value={tglBerangkat}
                onChange={(e) => setTglBerangkat(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tanggal Kembali</label>
              <input
                type="date"
                value={tglKembali}
                onChange={(e) => setTglKembali(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">No. Surat Dinas</label>
            <input
              type="text"
              value={noSurat}
              onChange={(e) => setNoSurat(e.target.value)}
              placeholder="400.3.1/..../SDN/2026"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak SPPD
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ==========================================================================
   8. MODAL DOKUMEN RAPAT (4 HALAMAN + AUTO DOWNLOAD WORD .DOC)
   ========================================================================== */
interface RapatModalProps {
  isOpen: boolean;
  ptkList: PtkRecord[];
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
  schoolId?: string;
  aiAutofillAllowed?: boolean;
  onRefreshPtk?: () => Promise<PtkRecord[]>;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const DRAFT_RAPAT_KEY = 'draf_form_dokumen_rapat';

function getPtkSelectionKey(p: PtkRecord): string {
  return `${String(p.nama || '').trim().toLowerCase()}|${String(p.nip ?? '').trim()}`;
}

export const RapatModal: React.FC<RapatModalProps> = ({
  isOpen,
  ptkList,
  identitas,
  customKopHtml,
  signatures,
  schoolId,
  aiAutofillAllowed = false,
  onRefreshPtk,
  onClose,
  onNotify,
}) => {
  const [agenda, setAgenda] = useState('');
  const [rincianAgenda, setRincianAgenda] = useState('');
  const [hasilRapat, setHasilRapat] = useState('');
  const [noSurat, setNoSurat] = useState('');
  const [tglUndangan, setTglUndangan] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [waktu, setWaktu] = useState('13.00 s/d Selesai');
  const [tempat, setTempat] = useState('');
  const [fotos, setFotos] = useState<string[]>([]);
  const [processing, setProcessing] = useState(false);
  const [aiLoadingMode, setAiLoadingMode] = useState<'both' | 'agenda' | 'hasil' | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showPtkPicker, setShowPtkPicker] = useState(false);
  const [selectedPtkKeys, setSelectedPtkKeys] = useState<string[]>([]);
  const [hasSavedPtkSelection, setHasSavedPtkSelection] = useState(false);
  const [ptkSearch, setPtkSearch] = useState('');
  const [loadingPtk, setLoadingPtk] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setShowPtkPicker(false);
    setPtkSearch('');
    try {
      const saved = localStorage.getItem(DRAFT_RAPAT_KEY);
      if (saved) {
        const d = JSON.parse(saved);
        setAgenda(d.rapatAgenda || '');
        setRincianAgenda(d.rapatRincianAgenda || '');
        setHasilRapat(d.rapatHasil || '');
        setNoSurat(d.rapatNomor || '');
        setTglUndangan(d.rapatTglUndangan || '');
        setTanggal(d.rapatTanggal || new Date().toISOString().split('T')[0]);
        setWaktu(d.rapatWaktu || '13.00 s/d Selesai');
        setTempat(d.rapatTempat || '');
        if (Array.isArray(d.rapatSelectedPtk)) {
          setSelectedPtkKeys(d.rapatSelectedPtk.map((k: unknown) => String(k)));
          setHasSavedPtkSelection(true);
        } else {
          setSelectedPtkKeys(ptkList.map(getPtkSelectionKey));
          setHasSavedPtkSelection(false);
        }
      } else {
        setTanggal(new Date().toISOString().split('T')[0]);
        setSelectedPtkKeys(ptkList.map(getPtkSelectionKey));
        setHasSavedPtkSelection(false);
      }
    } catch {
      setTanggal(new Date().toISOString().split('T')[0]);
      setSelectedPtkKeys(ptkList.map(getPtkSelectionKey));
      setHasSavedPtkSelection(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || hasSavedPtkSelection) return;
    if (ptkList.length > 0 && selectedPtkKeys.length === 0) {
      setSelectedPtkKeys(ptkList.map(getPtkSelectionKey));
    }
  }, [isOpen, ptkList, hasSavedPtkSelection, selectedPtkKeys.length]);

  useEffect(() => {
    if (!isOpen) return;
    localStorage.setItem(
      DRAFT_RAPAT_KEY,
      JSON.stringify({
        rapatAgenda: agenda,
        rapatRincianAgenda: rincianAgenda,
        rapatHasil: hasilRapat,
        rapatNomor: noSurat,
        rapatTglUndangan: tglUndangan,
        rapatTanggal: tanggal,
        rapatWaktu: waktu,
        rapatTempat: tempat,
        ...(hasSavedPtkSelection ? { rapatSelectedPtk: selectedPtkKeys } : {}),
      })
    );
  }, [
    isOpen,
    agenda,
    rincianAgenda,
    hasilRapat,
    noSurat,
    tglUndangan,
    tanggal,
    waktu,
    tempat,
    hasSavedPtkSelection,
    selectedPtkKeys,
  ]);

  if (!isOpen) return null;

  const selectedKeySet = new Set(selectedPtkKeys);
  const selectedPtkList = ptkList.filter((p) => selectedKeySet.has(getPtkSelectionKey(p)));
  const filteredPtkList = ptkList.filter((p) => {
    const q = ptkSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.nama || '').toLowerCase().includes(q) ||
      String(p.nip ?? '').toLowerCase().includes(q) ||
      String(p.jabatan || '').toLowerCase().includes(q)
    );
  });

  const handleTogglePtk = (p: PtkRecord) => {
    const key = getPtkSelectionKey(p);
    setHasSavedPtkSelection(true);
    setSelectedPtkKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSelectAllPtk = () => {
    setHasSavedPtkSelection(true);
    setSelectedPtkKeys(ptkList.map(getPtkSelectionKey));
  };

  const handleClearPtkSelection = () => {
    setHasSavedPtkSelection(true);
    setSelectedPtkKeys([]);
  };

  const handleRefreshPtkFromDb = async () => {
    if (!onRefreshPtk) return;
    setLoadingPtk(true);
    try {
      const freshList = await onRefreshPtk();
      if (!hasSavedPtkSelection) {
        setSelectedPtkKeys(freshList.map(getPtkSelectionKey));
      } else {
        const validKeys = new Set(freshList.map(getPtkSelectionKey));
        setSelectedPtkKeys((prev) => prev.filter((k) => validKeys.has(k)));
      }
      onNotify(`Data PTK diperbarui (${freshList.length} data ditemukan).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat ulang data PTK.', 'error');
    } finally {
      setLoadingPtk(false);
    }
  };

  const handleTogglePicker = () => {
    const nextOpen = !showPtkPicker;
    setShowPtkPicker(nextOpen);
    if (nextOpen && ptkList.length === 0 && onRefreshPtk && !loadingPtk) {
      void handleRefreshPtkFromDb();
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const base64List = await Promise.all(
      Array.from(files).map(
        (file) =>
          new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(String(ev.target?.result || ''));
            reader.readAsDataURL(file);
          })
      )
    );
    setFotos(base64List.filter(Boolean));
  };

  const handleCetak = async () => {
    setProcessing(true);
    try {
      const effectiveAgenda = agenda || 'Penetapan Kenaikan Kelas Peserta Didik';
      const body = buildRapatBodyHtml({
        agenda: effectiveAgenda,
        rincianAgenda,
        hasilRapat,
        noSurat: noSurat || '400.3.1/....',
        tglUndangan,
        tanggal,
        waktu: waktu || '13.00 s/d Selesai',
        tempat: tempat || identitas.namaSekolah,
        identitas,
        ptkList: selectedPtkList,
        customKopHtml,
        fotoBase64Array: fotos,
        signatures,
      });

      const bodyUntukWord = body.replace(
        /<div class="page-break"><\/div>/g,
        '<br class="page-break" style="page-break-before:always;">'
      );
      await downloadDokumenWord(
        bodyUntukWord,
        `Dokumen_Rapat_${effectiveAgenda}_${tanggal || 'Terbaru'}`
      );
      printHtmlViaIframe(wrapRapatHtmlForPrint(body, effectiveAgenda), 'print-rapat-iframe');
      onNotify('Dokumen Rapat (.doc) diunduh & disiapkan untuk dicetak.', 'success');
      onClose();
    } finally {
      setProcessing(false);
    }
  };

  const handleAutoFillAi = async (mode: 'both' | 'agenda' | 'hasil') => {
    if (!aiAutofillAllowed) {
      const msg =
        'Fitur Isi Otomatis AI belum aktif untuk sekolah Anda. Hubungi Super Admin untuk mengaktifkan layanan ini.';
      setAiError(msg);
      onNotify(msg, 'info');
      return;
    }

    const cleanTopic = agenda.trim();
    if (cleanTopic.length < 3) {
      const msg = 'Isi terlebih dahulu Acara / Topik Rapat minimal 3 karakter.';
      setAiError(msg);
      onNotify(msg, 'info');
      return;
    }

    setAiError(null);
    setAiLoadingMode(mode);
    try {
      const requestBody = JSON.stringify({
        schoolId: (schoolId || '').trim(),
        agenda: cleanTopic,
        mode,
        namaSekolah: identitas.namaSekolah,
        tempat: tempat || identitas.namaSekolah,
        tanggal,
        waktu: waktu || '13.00 s/d Selesai',
        jumlahPeserta: selectedPtkList.length || ptkList.length,
        existingAgenda: mode === 'hasil' ? rincianAgenda : '',
      });

      const endpoints = ['/api/rapat/autofill', '/.netlify/functions/rapat-autofill'];
      let response: Response | null = null;
      let payload: { rincianAgenda?: string; hasilRapat?: string; error?: string } = {};
      let parsedJson = false;

      for (const endpoint of endpoints) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
        });
        const contentType = res.headers.get('content-type') || '';
        const rawText = await res.text();
        let nextPayload: { rincianAgenda?: string; hasilRapat?: string; error?: string } = {};
        let isJson = false;
        if (rawText && (contentType.includes('application/json') || rawText.trim().startsWith('{'))) {
          try {
            nextPayload = JSON.parse(rawText) as typeof nextPayload;
            isJson = true;
          } catch {
            isJson = false;
          }
        }
        response = res;
        payload = nextPayload;
        parsedJson = isJson;
        if (isJson || (res.status !== 404 && res.status !== 405)) {
          break;
        }
      }

      if (!response || !response.ok) {
        if (!response || response.status === 404 || !parsedJson) {
          throw new Error(
            'Fitur isi otomatis AI memerlukan server aplikasi aktif (misalnya versi web ber-server atau Netlify dengan Functions). Anda tetap dapat mengisi poin agenda dan hasil rapat secara manual.'
          );
        }
        throw new Error(
          payload.error || 'Gagal membuat draf rapat otomatis dari AI. Silakan coba kembali.'
        );
      }

      if (!parsedJson) {
        throw new Error(
          'Fitur isi otomatis AI memerlukan server aplikasi aktif (file HTML statis / Netlify Drop tidak menjalankan server AI). Anda tetap dapat mengisi secara manual.'
        );
      }

      const nextAgenda =
        typeof payload.rincianAgenda === 'string' ? payload.rincianAgenda.trim() : '';
      const nextHasil =
        typeof payload.hasilRapat === 'string' ? payload.hasilRapat.trim() : '';

      if ((mode === 'both' || mode === 'agenda') && nextAgenda) {
        setRincianAgenda(nextAgenda);
      }
      if ((mode === 'both' || mode === 'hasil') && nextHasil) {
        setHasilRapat(nextHasil);
      }

      const hasUsefulOutput =
        (mode === 'agenda' && Boolean(nextAgenda)) ||
        (mode === 'hasil' && Boolean(nextHasil)) ||
        (mode === 'both' && (Boolean(nextAgenda) || Boolean(nextHasil)));

      if (!hasUsefulOutput) {
        throw new Error('Layanan AI belum mengembalikan teks hasil. Silakan coba klik ulang.');
      }

      const doneMsg =
        mode === 'agenda'
          ? 'Rincian agenda berhasil dibuat otomatis. Silakan tinjau atau sesuaikan.'
          : mode === 'hasil'
            ? 'Hasil keputusan rapat berhasil dibuat otomatis. Silakan tinjau atau sesuaikan.'
            : 'Rincian agenda dan hasil rapat berhasil diisi otomatis. Silakan tinjau sebelum mencetak.';
      onNotify(doneMsg, 'success');
    } catch (err) {
      const message =
        err instanceof TypeError
          ? 'Fitur isi otomatis AI memerlukan koneksi server aplikasi. Anda tetap dapat mengisi secara manual.'
          : err instanceof Error
            ? err.message
            : 'Gagal terhubung ke layanan AI.';
      setAiError(message);
      onNotify(message, 'error');
    } finally {
      setAiLoadingMode(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-lg rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            Dokumen Rapat (4 Halaman + Word)
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-semibold text-slate-600">Acara / Topik Rapat</label>
              <button
                type="button"
                disabled={aiLoadingMode !== null}
                onClick={() => handleAutoFillAi('both')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                  aiAutofillAllowed
                    ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-500 border-slate-200'
                }`}
                title={
                  aiAutofillAllowed
                    ? 'Buat rincian agenda dan hasil rapat otomatis sesuai topik'
                    : 'Fitur terkunci — hubungi Super Admin untuk mengaktifkan Isi Otomatis AI'
                }
              >
                {aiLoadingMode === 'both' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : aiAutofillAllowed ? (
                  <Sparkles className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                <span>
                  {aiLoadingMode === 'both'
                    ? 'Menyusun...'
                    : aiAutofillAllowed
                      ? 'Isi Otomatis'
                      : 'Isi Otomatis (Terkunci)'}
                </span>
              </button>
            </div>
            <input
              type="text"
              value={agenda}
              onChange={(e) => {
                setAgenda(e.target.value);
                if (aiError) setAiError(null);
              }}
              placeholder="Contoh: Penetapan Kenaikan Kelas Peserta Didik"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
            {aiError && (
              <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{aiError}</span>
              </div>
            )}
            {!aiAutofillAllowed && !aiError && (
              <p className="mt-1 text-[11px] text-slate-500">
                Isi Otomatis khusus sekolah aktif. Anda tetap dapat mengisi agenda dan hasil rapat secara manual.
              </p>
            )}
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Rincian Agenda (per baris)</label>
            <textarea
              rows={4}
              value={rincianAgenda}
              onChange={(e) => setRincianAgenda(e.target.value)}
              placeholder="Tuliskan poin-poin agenda rapat atau klik Isi Otomatis..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Hasil / Keputusan Rapat</label>
            <textarea
              rows={4}
              value={hasilRapat}
              onChange={(e) => setHasilRapat(e.target.value)}
              placeholder="Tuliskan kesimpulan rapat atau klik Isi Otomatis..."
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Nomor Surat Undangan</label>
              <input
                type="text"
                value={noSurat}
                onChange={(e) => setNoSurat(e.target.value)}
                placeholder="400.3.1/....SDN/2026"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Titi Mangsa Undangan</label>
              <input
                type="date"
                value={tglUndangan}
                onChange={(e) => setTglUndangan(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tanggal Rapat</label>
              <input
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">Jam / Waktu</label>
              <input
                type="text"
                value={waktu}
                onChange={(e) => setWaktu(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Tempat</label>
            <input
              type="text"
              value={tempat}
              onChange={(e) => setTempat(e.target.value)}
              placeholder={identitas.namaSekolah}
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>Daftar Hadir PTK</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {selectedPtkList.length} dari {ptkList.length} PTK dipilih
                </p>
              </div>
              <button
                type="button"
                onClick={handleTogglePicker}
                className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                <span>{showPtkPicker ? 'Tutup Daftar PTK' : 'Pilih PTK'}</span>
              </button>
            </div>

            {selectedPtkList.length === 0 && ptkList.length > 0 && !showPtkPicker && (
              <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                Belum ada PTK dicentang. Daftar hadir cetak akan menampilkan baris kosong untuk tanda tangan manual.
              </p>
            )}

            {showPtkPicker && (
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ptkSearch}
                      onChange={(e) => setPtkSearch(e.target.value)}
                      placeholder="Cari nama, NIP, atau jabatan..."
                      className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={handleSelectAllPtk}
                      disabled={ptkList.length === 0}
                      className="px-2 py-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-md text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={handleClearPtkSelection}
                      disabled={selectedPtkList.length === 0}
                      className="px-2 py-1 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-slate-600 rounded-md text-[10px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Kosongkan
                    </button>
                    {onRefreshPtk && (
                      <button
                        type="button"
                        onClick={handleRefreshPtkFromDb}
                        disabled={loadingPtk}
                        className="px-2 py-1 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 border border-slate-200 text-slate-600 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Ambil ulang data PTK terbaru dari Database"
                      >
                        <RefreshCw className={`w-3 h-3 ${loadingPtk ? 'animate-spin' : ''}`} />
                        <span>{loadingPtk ? 'Memuat...' : 'Muat Ulang'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {loadingPtk && ptkList.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-slate-500 bg-white border border-slate-200 rounded-lg">
                    Memuat daftar PTK dari Database...
                  </div>
                ) : ptkList.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-500 bg-white border border-slate-200 rounded-lg">
                    Belum ada data PTK di Database. Silakan impor Daftar PTK terlebih dahulu atau klik Muat Ulang.
                  </div>
                ) : filteredPtkList.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-500 bg-white border border-slate-200 rounded-lg">
                    Tidak ada PTK yang cocok dengan pencarian &ldquo;{ptkSearch}&rdquo;.
                  </div>
                ) : (
                  <div className="max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {filteredPtkList.map((p, idx) => {
                      const key = getPtkSelectionKey(p);
                      const checked = selectedKeySet.has(key);
                      const nipText = String(p.nip ?? '').trim();
                      return (
                        <label
                          key={`${key}-${idx}`}
                          className={`flex items-start gap-2.5 px-3 py-2 cursor-pointer transition hover:bg-slate-50 ${
                            checked ? 'bg-indigo-50/40' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleTogglePtk(p)}
                            className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-slate-800 truncate">
                                {p.nama || '-'}
                              </span>
                              {p.jabatan && (
                                <span className="text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-100 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                                  {p.jabatan}
                                </span>
                              )}
                            </div>
                            {nipText && nipText !== '-' && (
                              <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                                NIP. {nipText}
                              </p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <label className="block font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-indigo-600" />
              <span>Upload Foto Dokumentasi ({fotos.length} dipilih)</span>
            </label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 cursor-pointer"
            />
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
            disabled={processing}
            onClick={handleCetak}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {processing ? 'Menyiapkan...' : 'Cetak & Unduh Word'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   9. MODAL REGISTER PENUTUPAN KAS & PEMERIKSAAN KAS
   ========================================================================== */
interface RegisterMonthModalProps {
  mode: 'register' | 'pemeriksaan' | null;
  signatures?: Partial<SignaturesConfig>;
  onClose: () => void;
  onFetchRegister: (bulan: string, customBank?: number) => Promise<RegisterBulananData>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const RegisterMonthModal: React.FC<RegisterMonthModalProps> = ({
  mode,
  signatures,
  onClose,
  onFetchRegister,
  onNotify,
}) => {
  const [bulan, setBulan] = useState('01');
  const [saldoBankInput, setSaldoBankInput] = useState('');
  const [preview, setPreview] = useState<RegisterBulananData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!mode) return;
    let active = true;
    const loadPreview = async () => {
      setLoading(true);
      try {
        const bankNum = saldoBankInput !== '' ? Number(saldoBankInput) : undefined;
        const res = await onFetchRegister(bulan, bankNum);
        if (active) setPreview(res);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPreview();
    return () => {
      active = false;
    };
  }, [mode, bulan, saldoBankInput, onFetchRegister]);

  if (!mode) return null;

  const namaBulan = BULAN_INDO[parseInt(bulan, 10) - 1] || 'Januari';

  const handleCetak = async () => {
    setLoading(true);
    try {
      const bankNum = saldoBankInput !== '' ? Number(saldoBankInput) : undefined;
      const res = await onFetchRegister(bulan, bankNum);
      const html =
        mode === 'register'
          ? buildRegisterKasPrintHtml(res, namaBulan, bulan, signatures)
          : buildPemeriksaanKasPrintHtml(res, namaBulan, bulan, signatures);
      printHtmlViaIframe(html, `print-${mode}-iframe`);
      onNotify(
        `Menyiapkan dokumen ${mode === 'register' ? 'Register Penutupan Kas' : 'Pemeriksaan Kas'}...`,
        'success'
      );
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memuat data kas.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md w-full space-y-4">
        <div className="flex justify-between items-start">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {mode === 'register'
                ? 'Cetak Register Penutupan Kas'
                : 'Cetak Berita Acara Pemeriksaan Kas'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih bulan laporan dan sesuaikan saldo bank jika diperlukan.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Bulan</label>
            <select
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-indigo-500"
            >
              {BULAN_INDO.map((name, idx) => {
                const code = String(idx + 1).padStart(2, '0');
                return (
                  <option key={code} value={code}>
                    {name}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Saldo Bank (Opsional)</label>
            <input
              type="number"
              min={0}
              value={saldoBankInput}
              onChange={(e) => setSaldoBankInput(e.target.value)}
              placeholder="Otomatis / 0"
              className="w-full border border-slate-200 rounded-xl px-3 py-2 font-mono focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {preview && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Total Penerimaan (D)</span>
              <span className="font-mono font-semibold text-slate-900">Rp {preview.jumlahpenerimaan}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Pengeluaran (K)</span>
              <span className="font-mono font-semibold text-slate-900">Rp {preview.jumlahpengeluaran}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5">
              <span className="text-slate-700 font-semibold">Saldo Buku (A)</span>
              <span className="font-mono font-bold text-indigo-700">Rp {preview.saldobuku}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Kas Tunai + Bank</span>
              <span className="font-mono font-semibold text-slate-900">{preview.jumlahKas}</span>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleCetak}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {loading ? 'Memuat...' : 'Cetak Dokumen'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==========================================================================
   10. MODAL GANTI PASSWORD
   ========================================================================== */
interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (passLama: string, passBaru: string) => Promise<{ success: boolean; message: string }>;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onNotify,
}) => {
  const [passLama, setPassLama] = useState('');
  const [passBaru, setPassBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [showLama, setShowLama] = useState(false);
  const [showBaru, setShowBaru] = useState(false);
  const [showKonfirmasi, setShowKonfirmasi] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPassLama('');
      setPassBaru('');
      setKonfirmasi('');
      setShowLama(false);
      setShowBaru(false);
      setShowKonfirmasi(false);
      setSaving(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLama = passLama.trim();
    const cleanBaru = passBaru.trim();
    const cleanKonfirmasi = konfirmasi.trim();

    if (!cleanLama) {
      onNotify('Password lama tidak boleh kosong.', 'error');
      return;
    }
    if (cleanBaru.length < 4) {
      onNotify('Password baru minimal 4 karakter.', 'error');
      return;
    }
    if (cleanBaru !== cleanKonfirmasi) {
      onNotify('Konfirmasi password baru tidak cocok.', 'error');
      return;
    }
    if (cleanLama === cleanBaru) {
      onNotify('Password baru harus berbeda dari password lama.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await onSubmit(cleanLama, cleanBaru);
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
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengganti password.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-900 text-sm">Ganti Password Akun</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleFormSubmit} className="p-5 space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Password Lama</label>
            <div className="relative">
              <input
                type={showLama ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={passLama}
                onChange={(e) => setPassLama(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 pr-9 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowLama((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                tabIndex={-1}
                aria-label={showLama ? 'Sembunyikan password lama' : 'Lihat password lama'}
              >
                {showLama ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Password Baru</label>
            <div className="relative">
              <input
                type={showBaru ? 'text' : 'password'}
                required
                minLength={4}
                autoComplete="new-password"
                value={passBaru}
                onChange={(e) => setPassBaru(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 pr-9 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowBaru((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                tabIndex={-1}
                aria-label={showBaru ? 'Sembunyikan password baru' : 'Lihat password baru'}
              >
                {showBaru ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Konfirmasi Password Baru</label>
            <div className="relative">
              <input
                type={showKonfirmasi ? 'text' : 'password'}
                required
                minLength={4}
                autoComplete="new-password"
                value={konfirmasi}
                onChange={(e) => setKonfirmasi(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 pr-9 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowKonfirmasi((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                tabIndex={-1}
                aria-label={showKonfirmasi ? 'Sembunyikan konfirmasi password' : 'Lihat konfirmasi password'}
              >
                {showKonfirmasi ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl font-semibold cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
