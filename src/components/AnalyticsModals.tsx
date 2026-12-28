import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  BkuRecord,
  DataEnrichmentRow,
  IdentitasSekolah,
  RapbsRow,
  RekonSheetData,
  SignaturesConfig,
  TaxSheetRow,
} from '../types/bosmart';
import {
  calculateComponentUsage,
  calculateReconciliation,
  calculateTaxSummary,
  isTaxSheetRowPaid,
  summarizeTaxSheetRows,
} from '../utils/calculations';
import {
  fetchDataEnrichmentFromSheets,
  fetchRekapPajakFromSheets,
  fetchRekonsiliasiFromSheets,
} from '../services/gasApi';
import { fmt, formatTanggalIndo } from '../utils/formatters';
import { buildTaxRecapPrintHtml, printHtmlViaIframe } from '../utils/printTemplates';

interface AnalyticsModalBaseProps {
  isOpen: boolean;
  onClose: () => void;
  records: BkuRecord[];
  sheetUrl: string;
}

interface ReconciliationModalProps extends AnalyticsModalBaseProps {
  spreadsheetUrl?: string;
}

export const ReconciliationModal: React.FC<ReconciliationModalProps> = ({
  isOpen,
  onClose,
  records,
  sheetUrl,
  spreadsheetUrl,
}) => {
  const [sheetData, setSheetData] = useState<RekonSheetData | null>(null);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const loadFromSheets = useCallback(async () => {
    setLoadingSheet(true);
    setSheetError(null);
    try {
      const res = await fetchRekonsiliasiFromSheets(sheetUrl || undefined, spreadsheetUrl);
      if (res.success && res.data) {
        setSheetData(res.data);
        setSheetError(null);
      } else {
        setSheetData(null);
        setSheetError(res.error || 'Gagal memuat data rekonsiliasi dari Database.');
      }
    } catch (err) {
      setSheetData(null);
      setSheetError(
        err instanceof Error ? err.message : 'Gagal memuat data rekonsiliasi dari Database.'
      );
    } finally {
      setLoadingSheet(false);
    }
  }, [sheetUrl, spreadsheetUrl]);

  useEffect(() => {
    if (isOpen) {
      void loadFromSheets();
    }
  }, [isOpen, loadFromSheets]);

  const localRekon = useMemo(() => calculateReconciliation(records), [records]);

  if (!isOpen) return null;

  const isUsingSheets = sheetData !== null;
  const isSheetBalanced =
    sheetData?.bulananSelisih !== null && sheetData?.bulananSelisih !== undefined
      ? Math.abs(sheetData.bulananSelisih) < 1
      : true;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-5xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 text-sm">Rekonsiliasi BKU Bulanan & Tahap</h3>
              {loadingSheet ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Menghubungkan ke Database...
                </span>
              ) : isUsingSheets ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Terkoneksi
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Cadangan BKU Lokal
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isUsingSheets
                ? 'Data langsung diambil dari Database.'
                : `Dihitung otomatis dari ${records.length} transaksi BKU aktif`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadFromSheets()}
              disabled={loadingSheet}
              title="Muat ulang data rekonsiliasi dari Database"
              className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSheet ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {!loadingSheet && sheetError && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <p className="font-semibold">Menampilkan perhitungan sementara dari BKU lokal</p>
              <p className="mt-0.5 text-amber-800">{sheetError}</p>
            </div>
          )}

          {isUsingSheets ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Total Anggaran</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    Rp {fmt(sheetData.totalAnggaran)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Realisasi Tahap 1</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    Rp {fmt(sheetData.totalTahap1)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Realisasi Tahap 2</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-indigo-700 mt-1">
                    Rp {fmt(sheetData.totalTahap2)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Total Realisasi</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    Rp {fmt(sheetData.totalRealisasi)}
                  </p>
                </div>
              </div>

              {sheetData.komponenRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">
                      Komponen Penggunaan Dana BOS
                    </p>
                    {sheetData.periodeLabel && (
                      <span className="text-[11px] text-slate-500">{sheetData.periodeLabel}</span>
                    )}
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3.5 py-2.5 min-w-[260px]">Komponen Penggunaan Dana BOS</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Anggaran</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Tahap 1</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Tahap 2</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Total Realisasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sheetData.komponenRows.map((row, idx) => (
                          <tr key={`${row.komponen}-${idx}`} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2 font-medium text-slate-800">{row.komponen}</td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                              Rp {fmt(row.anggaran)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                              Rp {fmt(row.tahap1)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                              Rp {fmt(row.tahap2)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900">
                              Rp {fmt(row.totalRealisasi)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                        <tr>
                          <td className="px-3.5 py-2.5">Jumlah</td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            Rp {fmt(sheetData.totalAnggaran)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-emerald-700">
                            Rp {fmt(sheetData.totalTahap1)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-indigo-700">
                            Rp {fmt(sheetData.totalTahap2)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            Rp {fmt(sheetData.totalRealisasi)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {sheetData.bulananRows.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Rekapitulasi Bulanan ({sheetData.bulananRows.length} bulan)
                  </p>
                  <div className="border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="px-3.5 py-2.5">Bulan</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Penerimaan</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Pengeluaran</th>
                          <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Saldo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sheetData.bulananRows.map((row, idx) => (
                          <tr key={`${row.bulan}-${idx}`} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 font-medium text-slate-800">{row.bulan}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-emerald-700">
                              Rp {fmt(row.penerimaan)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-rose-700">
                              Rp {fmt(row.pengeluaran)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900">
                              Rp {fmt(row.saldo)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                        <tr>
                          <td className="px-3.5 py-2.5">Jumlah Total</td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-slate-500">
                            -
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-rose-700">
                            Rp {fmt(sheetData.bulananTotalPengeluaran)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap text-indigo-700">
                            Rp {fmt(sheetData.bulananSaldoAkhir)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Total Penerimaan</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    Rp {fmt(localRekon.totalPenerimaan)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Belanja Tahap 1 (Jan–Jun)</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    Rp {fmt(localRekon.tahap1Pengeluaran)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Belanja Tahap 2 (Jul–Des)</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
                    Rp {fmt(localRekon.tahap2Pengeluaran)}
                  </p>
                </div>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <p className="text-[11px] font-semibold text-slate-500">Saldo Akhir BKU</p>
                  <p className="text-sm font-bold font-mono tabular-nums text-indigo-700 mt-1">
                    Rp {fmt(localRekon.saldoAkhir)}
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
                    {localRekon.rows.map((row) => (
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
            </>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
          <span className="text-xs text-slate-500">
            Status Rekonsiliasi:{' '}
            {isUsingSheets ? (
              <strong className={isSheetBalanced ? 'text-emerald-700' : 'text-rose-600'}>
                {isSheetBalanced
                  ? 'Seimbang (Tersinkron dengan Database)'
                  : `Perlu Pemeriksaan (Selisih Rp ${fmt(sheetData.bulananSelisih || 0)})`}
              </strong>
            ) : (
              <strong className={localRekon.isBalanced ? 'text-emerald-700' : 'text-rose-600'}>
                {localRekon.isBalanced ? 'Seimbang (Saldo Kumulatif Cocok)' : 'Perlu Pemeriksaan'}
              </strong>
            )}
          </span>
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

interface TaxRecapModalProps extends AnalyticsModalBaseProps {
  identitas: IdentitasSekolah;
  spreadsheetUrl?: string;
  signatures?: Partial<SignaturesConfig>;
}

export const TaxRecapModal: React.FC<TaxRecapModalProps> = ({
  isOpen,
  onClose,
  records,
  sheetUrl,
  spreadsheetUrl,
  identitas,
  signatures,
}) => {
  const [sheetRows, setSheetRows] = useState<TaxSheetRow[] | null>(null);
  const [resolvedSheetUrl, setResolvedSheetUrl] = useState<string>(sheetUrl);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  useEffect(() => {
    if (sheetUrl) setResolvedSheetUrl(sheetUrl);
  }, [sheetUrl]);

  const loadFromSheets = useCallback(async (urlOverride?: string) => {
    setLoadingSheet(true);
    setSheetError(null);
    try {
      const res = await fetchRekapPajakFromSheets(
        urlOverride ?? (sheetUrl || undefined),
        spreadsheetUrl
      );
      if (res.sheetUrl) setResolvedSheetUrl(res.sheetUrl);
      if (res.success) {
        setSheetRows(res.rows);
        setSheetError(null);
      } else {
        setSheetRows(null);
        setSheetError(res.error || 'Gagal memuat data pajak dari Database.');
      }
    } catch (err) {
      setSheetRows(null);
      setSheetError(
        err instanceof Error ? err.message : 'Gagal memuat data pajak dari Database.'
      );
    } finally {
      setLoadingSheet(false);
    }
  }, [sheetUrl, spreadsheetUrl]);

  useEffect(() => {
    if (isOpen) {
      void loadFromSheets(sheetUrl || undefined);
    }
  }, [isOpen, sheetUrl, loadFromSheets]);

  const bkuFallbackTax = useMemo(() => calculateTaxSummary(records), [records]);
  const sheetTax = useMemo(
    () => (sheetRows !== null ? summarizeTaxSheetRows(sheetRows) : null),
    [sheetRows]
  );

  const isUsingSheets = sheetRows !== null && sheetTax !== null;
  const activeTax = sheetTax || bkuFallbackTax;

  if (!isOpen) return null;

  const activeLinkUrl = resolvedSheetUrl || sheetUrl;

  const handlePrintTax = () => {
    const html = buildTaxRecapPrintHtml(
      identitas,
      activeTax.categories,
      activeTax.totalDipungut,
      activeTax.totalDisetor,
      activeTax.totalBelumSetor,
      isUsingSheets ? sheetRows : undefined,
      isUsingSheets ? 'Data dari Database' : 'Deteksi otomatis dari BKU',
      signatures
    );
    printHtmlViaIframe(html, 'print-tax-recap');
  };

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-6xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 text-sm">Rekapitulasi Pajak BOSP</h3>
              {loadingSheet ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Menghubungkan ke Database...
                </span>
              ) : isUsingSheets ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Terkoneksi
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Cadangan BKU Lokal
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isUsingSheets
                ? 'Data langsung diambil dari Database.'
                : 'Rekapitulasi pungutan & setoran PPN, PPh 21, PPh 22, PPh 23, dan Pajak Daerah'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadFromSheets(activeLinkUrl || undefined)}
              disabled={loadingSheet}
              title="Muat ulang data pajak dari Database"
              className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSheet ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {!loadingSheet && sheetError && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <p className="font-semibold">Menampilkan deteksi sementara dari BKU lokal</p>
              <p className="mt-0.5 text-amber-800">{sheetError}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Pajak Dipungut</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                Rp {fmt(activeTax.totalDipungut)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Pajak Disetor</p>
              <p className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
                Rp {fmt(activeTax.totalDisetor)}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Saldo Belum Disetor</p>
              <p className="text-base font-bold font-mono tabular-nums text-amber-700 mt-1">
                Rp {fmt(activeTax.totalBelumSetor)}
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
                {activeTax.categories.map((cat) => (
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

          {isUsingSheets ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Rincian Pajak dari Database ({sheetRows.length})
              </p>
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-80">
                {sheetRows.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center p-5">
                    Belum ada baris pajak di Database.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
                      <tr>
                        <th className="px-2.5 py-2 text-center">No</th>
                        <th className="px-2.5 py-2 whitespace-nowrap">No. Reg</th>
                        <th className="px-2.5 py-2 min-w-[220px]">Uraian</th>
                        <th className="px-2.5 py-2 text-right whitespace-nowrap">Nilai Belanja</th>
                        <th className="px-2.5 py-2 whitespace-nowrap">Jenis Setoran</th>
                        <th className="px-2.5 py-2 text-right whitespace-nowrap">Jumlah Setoran</th>
                        <th className="px-2.5 py-2 whitespace-nowrap">Tgl Transaksi</th>
                        <th className="px-2.5 py-2 text-center whitespace-nowrap">MAP</th>
                        <th className="px-2.5 py-2 whitespace-nowrap">Kode Billing</th>
                        <th className="px-2.5 py-2 whitespace-nowrap">Tgl Bayar</th>
                        <th className="px-2.5 py-2 text-center whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sheetRows.map((row, idx) => {
                        const paid = isTaxSheetRowPaid(row);
                        return (
                          <tr key={`${row.no}-${row.noRegistrasi}-${idx}`} className="hover:bg-slate-50 align-top">
                            <td className="px-2.5 py-2 text-center font-mono text-slate-500">
                              {row.no || idx + 1}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap font-mono text-slate-700">
                              {row.noRegistrasi || '-'}
                            </td>
                            <td className="px-2.5 py-2 whitespace-pre-line text-slate-800">
                              {row.uraian || '-'}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-600">
                              {row.nilaiBelanja > 0 ? `Rp ${fmt(row.nilaiBelanja)}` : '-'}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap text-slate-700">
                              {row.jenisSetoran || '-'}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900">
                              Rp {fmt(row.jumlahSetoran)}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                              {row.tanggalTransaksi || '-'}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono whitespace-nowrap text-slate-600">
                              {row.mataAnggaran || '-'}
                            </td>
                            <td className="px-2.5 py-2 font-mono whitespace-nowrap text-slate-700">
                              {row.kodeBilling || '-'}
                            </td>
                            <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                              {row.tanggalBayar || '-'}
                            </td>
                            <td className="px-2.5 py-2 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  paid
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {paid ? 'Disetor' : 'Belum Setor'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : (
            bkuFallbackTax.matchedRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Rincian Transaksi Pajak Terdeteksi ({bkuFallbackTax.matchedRows.length})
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
                      {bkuFallbackTax.matchedRows.map((m, idx) => (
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
            )
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-end gap-2">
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
              Buka Database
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

interface DataEnrichmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  spreadsheetUrl?: string;
}

export const DataEnrichmentModal: React.FC<DataEnrichmentModalProps> = ({
  isOpen,
  onClose,
  spreadsheetUrl,
}) => {
  const [rows, setRows] = useState<DataEnrichmentRow[]>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEnrichment = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDataEnrichmentFromSheets(spreadsheetUrl);
      if (res.success) {
        setRows(res.decimalRows);
        setTotalRows(res.totalRows);
        setConnected(true);
        setError(null);
      } else {
        setRows([]);
        setTotalRows(0);
        setConnected(false);
        setError(res.error || 'Gagal memuat data pemeriksaan dari Database.');
      }
    } catch (err) {
      setRows([]);
      setTotalRows(0);
      setConnected(false);
      setError(
        err instanceof Error ? err.message : 'Gagal memuat data pemeriksaan dari Database.'
      );
    } finally {
      setLoading(false);
    }
  }, [spreadsheetUrl]);

  useEffect(() => {
    if (isOpen) {
      void loadEnrichment();
    }
  }, [isOpen, loadEnrichment]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 w-full max-w-7xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-slate-900 text-sm">Data Enrichment</h3>
              {loading ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Menghubungkan ke Database...
                </span>
              ) : connected ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Terkoneksi
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                  Belum Terhubung
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {connected
                ? 'Data langsung diambil dari Database.'
                : 'Menampilkan data dengan angka desimal yang memerlukan perbaikan pada BKU dan RAPBS.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadEnrichment()}
              disabled={loading}
              title="Muat ulang data pemeriksaan dari Database"
              className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {!loading && error && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <p className="font-semibold">Data belum dapat dimuat</p>
              <p className="mt-0.5 text-amber-800">{error}</p>
            </div>
          )}

          <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5 leading-relaxed">
              <p className="font-bold text-amber-900">Keterangan &amp; Cara Perbaikan</p>
              <p>
                <strong>Alasan:</strong> Terdapat perbedaan harga pada barang dengan nama atau jenis
                yang sama, sehingga perlu dilakukan penyesuaian identitas barang agar tidak
                menimbulkan ketidaksesuaian data.
              </p>
              <p>
                <strong>Cara Memperbaiki:</strong> Lakukan pembedaan nama barang sesuai dengan
                spesifikasi atau karakteristik masing-masing barang. Sebagai contoh, barang yang
                sebelumnya sama-sama tercatat sebagai <em>Kertas Linen</em> dapat dibedakan menjadi{' '}
                <em>Kertas Linen</em> dan <em>Kertas Linen A4</em>. Selanjutnya, lakukan penyesuaian
                data pada dokumen <strong>RAPBS</strong> dan <strong>BKU</strong> agar nama barang
                serta pencatatan harganya konsisten dan sesuai.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Total Baris Diperiksa</p>
              <p className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                {totalRows}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Perlu Perbaikan (Desimal)</p>
              <p
                className={`text-base font-bold font-mono tabular-nums mt-1 ${
                  rows.length > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {rows.length}
              </p>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-[11px] font-semibold text-slate-500">Status Data</p>
              <p
                className={`text-sm font-bold mt-1.5 ${
                  !connected
                    ? 'text-slate-500'
                    : rows.length > 0
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {!connected
                  ? 'Menunggu Koneksi'
                  : rows.length > 0
                    ? 'Perlu Perbaikan BKU & RAPBS'
                    : 'Bersih (Tidak Ada Desimal)'}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
              <span>Memeriksa angka desimal dari Database...</span>
            </div>
          ) : connected && rows.length === 0 ? (
            <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-center text-xs text-emerald-900 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <p className="font-semibold">Tidak ditemukan angka desimal</p>
              <p className="text-emerald-800">
                Seluruh data barang pada Database sudah berupa bilangan bulat dan tidak memerlukan perbaikan nama barang.
              </p>
            </div>
          ) : rows.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Daftar Data Bilangan Desimal ({rows.length} baris)
              </p>
              <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-96">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase sticky top-0">
                    <tr>
                      <th className="px-2.5 py-2 text-center">No</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Tanggal</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Kode Kegiatan</th>
                      <th className="px-2.5 py-2 min-w-[220px]">Uraian</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">No. Bukti</th>
                      <th className="px-2.5 py-2 text-right whitespace-nowrap">Qty</th>
                      <th className="px-2.5 py-2 whitespace-nowrap">Satuan</th>
                      <th className="px-2.5 py-2 text-right whitespace-nowrap">Harga</th>
                      <th className="px-2.5 py-2 text-right whitespace-nowrap">Jumlah</th>
                      <th className="px-2.5 py-2 min-w-[210px]">Keterangan Perbaikan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, idx) => (
                      <tr key={`${row.noBukti}-${row.uraian}-${idx}`} className="hover:bg-slate-50 align-top">
                        <td className="px-2.5 py-2 text-center font-mono text-slate-500">{idx + 1}</td>
                        <td className="px-2.5 py-2 whitespace-nowrap text-slate-700">
                          {row.tanggal || '-'}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap font-mono text-slate-600">
                          {row.kodeKegiatan || '-'}
                        </td>
                        <td className="px-2.5 py-2 text-slate-900 font-medium">
                          {row.uraian || '-'}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap font-mono text-slate-700">
                          {row.noBukti || '-'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.decimalFields.includes('qty') ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold border border-amber-300">
                              {row.qtyRaw}
                            </span>
                          ) : (
                            <span className="text-slate-700">{row.qtyRaw || '-'}</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                          {row.satuan || '-'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.decimalFields.includes('harga') ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold border border-amber-300">
                              {row.hargaRaw}
                            </span>
                          ) : (
                            <span className="text-slate-700">{row.hargaRaw || '-'}</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.decimalFields.includes('jumlah') ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold border border-amber-300">
                              {row.jumlahRaw}
                            </span>
                          ) : (
                            <span className="text-slate-900 font-semibold">{row.jumlahRaw || '-'}</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2 text-[11px] text-amber-900 leading-relaxed">
                          Terdapat perbedaan harga di barang yang sama. Bedakan nama barangnya
                          (misal: <em>Kertas Linen</em> &amp; <em>Kertas Linen A4</em>), lalu
                          perbaiki di RAPBS &amp; BKU.
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-between items-center gap-2">
          <span className="text-xs text-slate-500 flex-1 min-w-[240px] leading-relaxed">
            <strong>Fokus Perbaikan:</strong> Lakukan penyesuaian nama barang yang sama berdasarkan
            spesifikasi atau karakteristik masing-masing pada dokumen <strong>RAPBS</strong> dan{' '}
            <strong>BKU</strong>. Pastikan penamaan barang telah sesuai dan konsisten pada kedua
            dokumen, kemudian unggah kembali dokumen yang telah diperbaiki.
          </span>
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
