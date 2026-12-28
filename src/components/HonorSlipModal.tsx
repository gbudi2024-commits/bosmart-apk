import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  FileDown,
  FileText,
  Plus,
  Printer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { BkuRecord, IdentitasSekolah, PtkRecord, SignaturesConfig } from '../types/bosmart';
import { BULAN_INDO, fmt, parseDateFlexible, toIsoDateInput } from '../utils/formatters';
import {
  buildDaftarHonorBodyHtml,
  buildDaftarHonorPrintHtml,
  buildSlipGajiBodyHtml,
  buildSlipGajiPrintHtml,
  HonorDocumentMeta,
  HonorRecipientItem,
} from '../utils/honorPrintTemplates';
import { downloadDokumenWord, printHtmlViaIframe } from '../utils/printTemplates';

interface HonorSlipModalProps {
  isOpen: boolean;
  schoolId: string;
  ptkList: PtkRecord[];
  records: BkuRecord[];
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

interface StoredHonorDraft {
  meta?: Partial<HonorDocumentMeta>;
  items?: HonorRecipientItem[];
}

function makeItemId(): string {
  return `hnr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyItem(): HonorRecipientItem {
  return {
    id: makeItemId(),
    selected: true,
    nama: '',
    nip: '',
    jabatan: '',
    volume: '1 Bln',
    bruto: 0,
    potongan: 0,
    keterangan: '',
  };
}

function getDefaultMeta(): HonorDocumentMeta {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    judul: 'Daftar Penerima Honorarium PTK',
    bulan: BULAN_INDO[now.getMonth()] || 'Januari',
    tahun: String(y),
    sumberDana: 'Dana BOSP Reguler',
    noBukti: '',
    tempatTtd: 'Bandung Barat',
    tanggalTtd: `${y}-${m}-${d}`,
  };
}

function itemsFromPtkList(ptkList: PtkRecord[]): HonorRecipientItem[] {
  if (!ptkList.length) return [createEmptyItem()];
  return ptkList.map((p) => ({
    id: makeItemId(),
    selected: true,
    nama: p.nama || '',
    nip: p.nip || '',
    jabatan: p.jabatan || '',
    volume: '1 Bln',
    bruto: 0,
    potongan: 0,
    keterangan: '',
  }));
}

export const HonorSlipModal: React.FC<HonorSlipModalProps> = ({
  isOpen,
  schoolId,
  ptkList,
  records,
  identitas,
  customKopHtml,
  signatures,
  onClose,
  onNotify,
}) => {
  const storageKey = `bosmart_honor_draft_${(schoolId || 'SEKOLAH-01').trim()}`;

  const [meta, setMeta] = useState<HonorDocumentMeta>(getDefaultMeta);
  const [items, setItems] = useState<HonorRecipientItem[]>([]);
  const [bulkNominal, setBulkNominal] = useState('');
  const [selectedBkuIdx, setSelectedBkuIdx] = useState('');
  const [busyWord, setBusyWord] = useState<'daftar' | 'slip' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredHonorDraft;
        setMeta({ ...getDefaultMeta(), ...(parsed.meta || {}) });
        if (Array.isArray(parsed.items) && parsed.items.length > 0) {
          setItems(parsed.items);
          return;
        }
      }
    } catch {
      // ignore invalid storage draft
    }
    setMeta(getDefaultMeta());
    setItems(itemsFromPtkList(ptkList));
    setSelectedBkuIdx('');
  }, [isOpen, storageKey, ptkList]);

  useEffect(() => {
    if (!isOpen || items.length === 0) return;
    try {
      const payload: StoredHonorDraft = { meta, items };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [isOpen, meta, items, storageKey]);

  const honorBkuCandidates = useMemo(() => {
    const keywordRe = /honor|gaji|upah|insentif|jasa|tunjangan|tenaga|penjaga|operator|pelatih|narasumber/i;
    return records
      .map((rec, idx) => ({ rec, idx }))
      .filter(({ rec }) => rec.pengeluaran > 0 && keywordRe.test(rec.uraian || ''));
  }, [records]);

  const referenceBku = useMemo(() => {
    if (selectedBkuIdx === '') return null;
    const idx = Number(selectedBkuIdx);
    return Number.isFinite(idx) ? records[idx] || null : null;
  }, [selectedBkuIdx, records]);

  const selectedItems = useMemo(
    () => items.filter((item) => item.selected && item.nama.trim() !== ''),
    [items]
  );

  const totals = useMemo(() => {
    const bruto = selectedItems.reduce((s, i) => s + (Number(i.bruto) || 0), 0);
    const potongan = selectedItems.reduce((s, i) => s + (Number(i.potongan) || 0), 0);
    return { bruto, potongan, bersih: bruto - potongan };
  }, [selectedItems]);

  if (!isOpen) return null;

  const hasKopImage = /src=["'][^"']+["']/i.test(customKopHtml || '');

  const handleSelectBku = (val: string) => {
    setSelectedBkuIdx(val);
    if (val === '') return;
    const rec = records[Number(val)];
    if (!rec) return;
    const d = parseDateFlexible(rec.tanggal);
    setMeta((prev) => ({
      ...prev,
      noBukti: rec.no_bukti || prev.noBukti,
      judul: rec.uraian ? `Daftar Penerima ${rec.uraian}` : prev.judul,
      bulan: d ? BULAN_INDO[d.getMonth()] || prev.bulan : prev.bulan,
      tahun: d ? String(d.getFullYear()) : prev.tahun,
      tanggalTtd: toIsoDateInput(rec.tanggal) || prev.tanggalTtd,
    }));
  };

  const updateItem = (id: string, patch: Partial<HonorRecipientItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      return next.length > 0 ? next : [createEmptyItem()];
    });
  };

  const handleToggleAll = (checked: boolean) => {
    setItems((prev) => prev.map((it) => ({ ...it, selected: checked })));
  };

  const handleLoadFromPtk = () => {
    if (!ptkList.length) {
      onNotify('Daftar PTK belum tersedia. Silakan impor Daftar PTK dari sidebar terlebih dahulu.', 'error');
      return;
    }
    setItems(itemsFromPtkList(ptkList));
    onNotify(`${ptkList.length} data PTK dimuat ke daftar penerima honor.`, 'success');
  };

  const handleApplyBulkNominal = () => {
    const val = Math.max(0, Number(bulkNominal) || 0);
    if (val <= 0) {
      onNotify('Masukkan nominal honor bruto terlebih dahulu.', 'error');
      return;
    }
    setItems((prev) => prev.map((it) => (it.selected ? { ...it, bruto: val } : it)));
    onNotify(`Nominal Rp ${fmt(val)} diterapkan ke baris yang dipilih.`, 'success');
  };

  const handleApplyTaxPercent = (pct: number) => {
    setItems((prev) =>
      prev.map((it) =>
        it.selected
          ? { ...it, potongan: pct === 0 ? 0 : Math.round(((Number(it.bruto) || 0) * pct) / 100) }
          : it
      )
    );
    onNotify(
      pct === 0
        ? 'Potongan PPh di-reset menjadi Rp 0 untuk baris terpilih.'
        : `Potongan ${pct}% diterapkan ke baris terpilih.`,
      'info'
    );
  };

  const validateBeforeOutput = (): boolean => {
    if (selectedItems.length === 0) {
      onNotify('Centang minimal satu penerima honor dengan nama yang terisi.', 'error');
      return false;
    }
    return true;
  };

  const handlePrintDaftar = () => {
    if (!validateBeforeOutput()) return;
    const html = buildDaftarHonorPrintHtml({
      items: selectedItems,
      meta,
      identitas,
      customKopHtml,
      signatures,
    });
    printHtmlViaIframe(html, 'print-daftar-honor-iframe');
    onNotify('Menyiapkan Daftar Penerima Honor untuk dicetak...', 'success');
  };

  const handleDownloadDaftarWord = async () => {
    if (!validateBeforeOutput()) return;
    setBusyWord('daftar');
    try {
      const body = buildDaftarHonorBodyHtml(
        selectedItems,
        meta,
        identitas,
        customKopHtml,
        signatures
      );
      await downloadDokumenWord(
        body,
        `Daftar_Penerima_Honor_${meta.bulan}_${meta.tahun}`,
        { landscape: true }
      );
      onNotify('File Word Daftar Penerima Honor berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengunduh file Word Daftar Penerima Honor.', 'error');
    } finally {
      setBusyWord(null);
    }
  };

  const handlePrintSlip = () => {
    if (!validateBeforeOutput()) return;
    const html = buildSlipGajiPrintHtml({
      items: selectedItems,
      meta,
      identitas,
      customKopHtml,
      signatures,
    });
    printHtmlViaIframe(html, 'print-slip-gaji-iframe');
    onNotify('Menyiapkan Slip Gaji Honorarium untuk dicetak (2 slip per halaman)...', 'success');
  };

  const handleDownloadSlipWord = async () => {
    if (!validateBeforeOutput()) return;
    setBusyWord('slip');
    try {
      const body = buildSlipGajiBodyHtml(
        selectedItems,
        meta,
        identitas,
        customKopHtml,
        signatures
      );
      await downloadDokumenWord(
        body,
        `Slip_Gaji_Honor_${meta.bulan}_${meta.tahun}`,
        { landscape: false }
      );
      onNotify('File Word Slip Gaji Honorarium berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengunduh file Word Slip Gaji Honorarium.', 'error');
    } finally {
      setBusyWord(null);
    }
  };

  const allChecked = items.length > 0 && items.every((it) => it.selected);
  const diffBku = referenceBku ? referenceBku.pengeluaran - totals.bruto : null;

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 w-full max-w-6xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh] shadow-xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
              <Banknote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">
                Daftar Penerima Honor &amp; Slip Gaji
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {hasKopImage
                  ? 'Kop surat sekolah aktif dari Upload Header — siap cetak PDF atau unduh Word (.doc).'
                  : 'Menggunakan kop teks identitas sekolah. Unggah gambar lewat menu Upload Header untuk kop resmi.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela daftar honor"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* Metadata Form */}
          <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-600 mb-1">
                Judul Daftar Honor
              </label>
              <input
                type="text"
                value={meta.judul}
                onChange={(e) => setMeta((p) => ({ ...p, judul: e.target.value }))}
                placeholder="Daftar Penerima Honorarium PTK"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Bulan</label>
              <select
                value={meta.bulan}
                onChange={(e) => setMeta((p) => ({ ...p, bulan: e.target.value }))}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-teal-500"
              >
                {BULAN_INDO.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Tahun</label>
              <input
                type="text"
                value={meta.tahun}
                onChange={(e) => setMeta((p) => ({ ...p, tahun: e.target.value }))}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Sumber Dana</label>
              <input
                type="text"
                value={meta.sumberDana}
                onChange={(e) => setMeta((p) => ({ ...p, sumberDana: e.target.value }))}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                No. Bukti / SK (Opsional)
              </label>
              <input
                type="text"
                value={meta.noBukti}
                onChange={(e) => setMeta((p) => ({ ...p, noBukti: e.target.value }))}
                placeholder="mis. BNU012"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">Kota / Tempat TTD</label>
              <input
                type="text"
                value={meta.tempatTtd}
                onChange={(e) => setMeta((p) => ({ ...p, tempatTtd: e.target.value }))}
                placeholder="Bandung Barat"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Tanggal Pembayaran / TTD
              </label>
              <input
                type="date"
                value={meta.tanggalTtd}
                onChange={(e) => setMeta((p) => ({ ...p, tanggalTtd: e.target.value }))}
                className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-teal-500"
              />
            </div>

            {honorBkuCandidates.length > 0 && (
              <div className="sm:col-span-2 lg:col-span-4 pt-1 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="font-semibold text-teal-700 whitespace-nowrap">
                  Ambil Referensi dari BKU:
                </label>
                <select
                  value={selectedBkuIdx}
                  onChange={(e) => handleSelectBku(e.target.value)}
                  className="flex-1 bg-white border border-teal-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-teal-500"
                >
                  <option value="">-- Pilih transaksi honor/jasa BKU (opsional) --</option>
                  {honorBkuCandidates.map(({ rec, idx }) => (
                    <option key={`${rec.no_bukti}-${idx}`} value={idx}>
                      {rec.no_bukti ? `[${rec.no_bukti}] ` : ''}
                      {rec.uraian} — Rp {fmt(rec.pengeluaran)}
                    </option>
                  ))}
                </select>
                {referenceBku && diffBku !== null && (
                  <span
                    className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap ${
                      diffBku === 0
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {diffBku === 0
                      ? 'Sesuai BKU'
                      : `Selisih BKU: ${diffBku > 0 ? '+' : ''}Rp ${fmt(diffBku)}`}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadFromPtk}
                className="px-3 py-1.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Muat dari Daftar PTK ({ptkList.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, createEmptyItem()])}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Penerima</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  value={bulkNominal}
                  onChange={(e) => setBulkNominal(e.target.value)}
                  placeholder="Nominal bruto..."
                  className="w-28 bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={handleApplyBulkNominal}
                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                >
                  Samakan
                </button>
              </div>
              <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
                <span className="text-slate-500">PPh:</span>
                {[0, 5, 15].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleApplyTaxPercent(pct)}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-md font-semibold cursor-pointer"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recipient Table */}
          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <datalist id="bosmart-ptk-datalist">
              {ptkList.map((p, idx) => (
                <option key={`${p.nama}-${idx}`} value={p.nama} />
              ))}
            </datalist>
            <table className="w-full min-w-[880px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="p-2.5 w-9 text-center">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => handleToggleAll(e.target.checked)}
                      className="w-3.5 h-3.5 accent-teal-600 cursor-pointer"
                    />
                  </th>
                  <th className="p-2.5 w-48">Nama Penerima</th>
                  <th className="p-2.5 w-36">NIP / NUPTK</th>
                  <th className="p-2.5 w-36">Jabatan / Tugas</th>
                  <th className="p-2.5 w-20 text-center">Vol/Sat</th>
                  <th className="p-2.5 w-28 text-right">Bruto (Rp)</th>
                  <th className="p-2.5 w-24 text-right">Potongan</th>
                  <th className="p-2.5 w-28 text-right">Bersih (Rp)</th>
                  <th className="p-2.5 w-32">Keterangan</th>
                  <th className="p-2.5 w-9 text-center" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const bersih = (Number(item.bruto) || 0) - (Number(item.potongan) || 0);
                  return (
                    <tr
                      key={item.id}
                      className={item.selected ? 'bg-white hover:bg-slate-50/60' : 'bg-slate-50/70 opacity-60'}
                    >
                      <td className="p-2 text-center">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) => updateItem(item.id, { selected: e.target.checked })}
                          className="w-3.5 h-3.5 accent-teal-600 cursor-pointer"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          list="bosmart-ptk-datalist"
                          value={item.nama}
                          onChange={(e) => updateItem(item.id, { nama: e.target.value })}
                          placeholder="Nama lengkap..."
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={item.nip}
                          onChange={(e) => updateItem(item.id, { nip: e.target.value })}
                          placeholder="-"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={item.jabatan}
                          onChange={(e) => updateItem(item.id, { jabatan: e.target.value })}
                          placeholder="Guru / Tendik"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={item.volume}
                          onChange={(e) => updateItem(item.id, { volume: e.target.value })}
                          placeholder="1 Bln"
                          className="w-full border border-slate-200 rounded-lg px-1.5 py-1 text-center focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          min="0"
                          value={item.bruto || ''}
                          onChange={(e) =>
                            updateItem(item.id, { bruto: Math.max(0, Number(e.target.value) || 0) })
                          }
                          placeholder="0"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 text-right font-mono focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="number"
                          min="0"
                          value={item.potongan || ''}
                          onChange={(e) =>
                            updateItem(item.id, {
                              potongan: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          placeholder="0"
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 text-right font-mono focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-2 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                        {fmt(bersih)}
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={item.keterangan}
                          onChange={(e) => updateItem(item.id, { keterangan: e.target.value })}
                          placeholder="Opsional..."
                          className="w-full border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label="Hapus baris penerima"
                          className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="text-slate-600">
              Dipilih: <strong className="text-slate-900">{selectedItems.length} orang</strong>
            </span>
            <span className="text-slate-600">
              Bruto: <strong className="font-mono text-slate-900">Rp {fmt(totals.bruto)}</strong>
            </span>
            <span className="text-slate-600">
              Potongan:{' '}
              <strong className="font-mono text-slate-900">Rp {fmt(totals.potongan)}</strong>
            </span>
            <span className="text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
              Bersih: <strong className="font-mono">Rp {fmt(totals.bersih)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadDaftarWord}
              disabled={busyWord !== null}
              className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileDown className="w-3.5 h-3.5 text-blue-600" />
              <span>{busyWord === 'daftar' ? 'Menyiapkan...' : 'Daftar Honor (.doc)'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintDaftar}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Daftar Honor</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSlipWord}
              disabled={busyWord !== null}
              className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5 text-teal-600" />
              <span>{busyWord === 'slip' ? 'Menyiapkan...' : 'Slip Gaji (.doc)'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSlip}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Slip Gaji</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
