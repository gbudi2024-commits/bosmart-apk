import React, { useMemo } from 'react';
import { ExternalLink, Printer, X } from 'lucide-react';
import { BkuRecord, IdentitasSekolah, RapbsRow } from '../types/bosmart';
import {
  calculateComponentUsage,
  calculateReconciliation,
  calculateTaxSummary,
} from '../utils/calculations';
import { fmt, formatTanggalIndo } from '../utils/formatters';
import { buildTaxRecapPrintHtml, printHtmlViaIframe } from '../utils/printTemplates';

interface AnalyticsModalBaseProps {
  isOpen: boolean;
  onClose: () => void;
  records: BkuRecord[];
  sheetUrl: string;
}

export const ReconciliationModal: React.FC<AnalyticsModalBaseProps> = ({
  isOpen,
  onClose,
  records,
  sheetUrl,
}) => {
  const rekon = useMemo(() => calculateReconciliation(records), [records]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Rekonsiliasi BKU Bulanan & Tahap</h3>
            <p className="text-xs text-slate-500">
              Dihitung otomatis dari {records.length} transaksi BKU aktif
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Penerimaan</p>
              <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 mt-1">
                Rp {fmt(rekon.totalPenerimaan)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Belanja Tahap 1 (Jan–Jun)</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rp {fmt(rekon.tahap1Pengeluaran)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Belanja Tahap 2 (Jul–Des)</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rp {fmt(rekon.tahap2Pengeluaran)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Saldo Akhir BKU</p>
              <p className="text-sm font-bold font-mono tabular-nums text-indigo-700 mt-1">
                Rp {fmt(rekon.saldoAkhir)}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Bulan</th>
                  <th className="px-3.5 py-2.5 text-center">Transaksi</th>
                  <th className="px-3.5 py-2.5 text-right">Penerimaan</th>
                  <th className="px-3.5 py-2.5 text-right">Pengeluaran</th>
                  <th className="px-3.5 py-2.5 text-right">Saldo Kumulatif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rekon.rows.map((row) => (
                  <tr key={row.monthCode} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-medium text-slate-800">{row.monthName}</td>
                    <td className="px-3.5 py-2.5 text-center font-mono tabular-nums text-slate-500">
                      {row.jumlahTransaksi}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      Rp {fmt(row.penerimaan)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-rose-700">
                      Rp {fmt(row.pengeluaran)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      Rp {fmt(row.saldoKumulatif)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
          <span className="text-xs text-slate-500">
            Status Rekonsiliasi:{' '}
            <strong className={rekon.isBalanced ? 'text-emerald-700' : 'text-rose-600'}>
              {rekon.isBalanced ? 'Seimbang (Saldo Kumulatif Cocok)' : 'Perlu Pemeriksaan'}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            {sheetUrl && (
              <a
                href={sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                Buka Google Sheets
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TaxRecapModalProps extends AnalyticsModalBaseProps {
  identitas: IdentitasSekolah;
}

export const TaxRecapModal: React.FC<TaxRecapModalProps> = ({
  isOpen,
  onClose,
  records,
  sheetUrl,
  identitas,
}) => {
  const tax = useMemo(() => calculateTaxSummary(records), [records]);

  if (!isOpen) return null;

  const handlePrintTax = () => {
    const html = buildTaxRecapPrintHtml(
      identitas,
      tax.categories,
      tax.totalDipungut,
      tax.totalDisetor,
      tax.totalBelumSetor
    );
    printHtmlViaIframe(html, 'print-tax-recap');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Rekapitulasi Pajak BOSP</h3>
            <p className="text-xs text-slate-500">
              Deteksi otomatis pungutan & setoran PPN, PPh 21, PPh 22, PPh 23, dan Pajak Daerah
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Pajak Dipungut</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rp {fmt(tax.totalDipungut)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Pajak Disetor</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
                Rp {fmt(tax.totalDisetor)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Saldo Belum Disetor</p>
              <p className="text-base font-bold font-mono tabular-nums text-amber-700 mt-1">
                Rp {fmt(tax.totalBelumSetor)}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Jenis Pajak</th>
                  <th className="px-3.5 py-2.5 text-center">Jumlah Baris</th>
                  <th className="px-3.5 py-2.5 text-right">Dipungut</th>
                  <th className="px-3.5 py-2.5 text-right">Disetor</th>
                  <th className="px-3.5 py-2.5 text-right">Sisa Saldo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tax.categories.map((cat) => (
                  <tr key={cat.jenis} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-medium text-slate-800">{cat.jenis}</td>
                    <td className="px-3.5 py-2.5 text-center font-mono tabular-nums text-slate-500">
                      {cat.jumlahTransaksi}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      Rp {fmt(cat.dipungut)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-emerald-700">
                      Rp {fmt(cat.disetor)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      Rp {fmt(cat.sisaBelumSetor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {tax.matchedRows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Rincian Transaksi Pajak Terdeteksi ({tax.matchedRows.length})
              </p>
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-52">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Tanggal</th>
                      <th className="px-3 py-2">No. Bukti</th>
                      <th className="px-3 py-2">Uraian</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tax.matchedRows.map((m, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2 whitespace-nowrap font-mono">
                          {formatTanggalIndo(m.tanggal)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap font-mono">{m.no_bukti || '-'}</td>
                        <td className="px-3 py-2">{m.uraian}</td>
                        <td className="px-3 py-2 whitespace-nowrap font-semibold">
                          <span className={m.status === 'Setor' ? 'text-emerald-700' : 'text-amber-700'}>
                            {m.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          Rp {fmt(m.nominal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-end gap-2">
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-purple-600" />
              Buka Google Sheets
            </a>
          )}
          <button
            type="button"
            onClick={handlePrintTax}
            className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-indigo-600" />
            Cetak Rekap Pajak
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

interface ComponentUsageModalProps extends AnalyticsModalBaseProps {
  rapbsRows: RapbsRow[];
}

export const ComponentUsageModal: React.FC<ComponentUsageModalProps> = ({
  isOpen,
  onClose,
  records,
  rapbsRows,
  sheetUrl,
}) => {
  const usage = useMemo(() => calculateComponentUsage(records, rapbsRows), [records, rapbsRows]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Komponen Penggunaan Dana BOSP</h3>
            <p className="text-xs text-slate-500">
              Pengelompokan realisasi belanja berdasarkan Kode Kegiatan BKU
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Realisasi Belanja</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rp {fmt(usage.totalRealisasi)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Anggaran RAPBS</p>
              <p className="text-base font-bold font-mono tabular-nums text-indigo-700 mt-1">
                {usage.totalAnggaranRapbs > 0 ? `Rp ${fmt(usage.totalAnggaranRapbs)}` : 'Belum diimpor'}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Sisa Pagu RAPBS</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {usage.totalAnggaranRapbs > 0 ? `Rp ${fmt(usage.sisaAnggaran)}` : '-'}
              </p>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-3.5 py-2.5">Kode Kegiatan</th>
                  <th className="px-3.5 py-2.5">Komponen / Uraian</th>
                  <th className="px-3.5 py-2.5 text-center">Transaksi</th>
                  <th className="px-3.5 py-2.5 text-right">Realisasi</th>
                  <th className="px-3.5 py-2.5 text-right">Porsi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usage.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      Belum ada transaksi pengeluaran pada BKU.
                    </td>
                  </tr>
                ) : (
                  usage.items.map((item) => (
                    <tr key={item.kode} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">
                        {item.kode}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700">{item.namaKomponen}</td>
                      <td className="px-3.5 py-2.5 text-center font-mono tabular-nums text-slate-500">
                        {item.jumlahTransaksi}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        Rp {fmt(item.realisasi)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-600">
                        {item.persentase.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-end gap-2">
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-cyan-600" />
              Buka Google Sheets
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
