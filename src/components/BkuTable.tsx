import React, { useMemo, useState } from 'react';
import { Edit3, FolderSearch, Plus, Search, Trash2 } from 'lucide-react';
import { BkuRecord } from '../types/bosmart';
import { BULAN_INDO, fmt, formatTanggalIndo, getMonthKey } from '../utils/formatters';

interface BkuTableProps {
  records: BkuRecord[];
  loading: boolean;
  onAdd: () => void;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
}

export const BkuTable: React.FC<BkuTableProps> = ({
  records,
  loading,
  onAdd,
  onEdit,
  onDelete,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');

  const indexedFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .map((record, originalIndex) => ({ record, originalIndex }))
      .filter(({ record }) => {
        if (monthFilter !== 'all') {
          const mk = getMonthKey(record.tanggal);
          if (mk !== monthFilter) return false;
        }
        if (!q) return true;
        return (
          (record.uraian || '').toLowerCase().includes(q) ||
          (record.no_bukti || '').toLowerCase().includes(q) ||
          (record.kode_kegiatan || '').toLowerCase().includes(q) ||
          (record.kode_rekening || '').toLowerCase().includes(q)
        );
      });
  }, [records, searchQuery, monthFilter]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col w-full min-w-0">
      <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 sm:max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari uraian, no. bukti, atau kode..."
              className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="all">Semua Bulan ({records.length})</option>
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

        <button
          type="button"
          onClick={onAdd}
          className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Transaksi</span>
        </button>
      </div>

      {loading ? (
        <div className="p-6 space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : indexedFiltered.length === 0 ? (
        <div className="p-14 text-center">
          <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-slate-200">
            <FolderSearch className="w-5 h-5" />
          </div>
          <h4 className="text-slate-800 text-sm font-bold">
            {records.length === 0 ? 'Belum ada data transaksi kas' : 'Tidak ada transaksi yang cocok'}
          </h4>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {records.length === 0
              ? 'Silakan impor file Excel BKU dari sidebar kiri atau tambahkan transaksi pertama secara manual.'
              : 'Coba ubah kata kunci pencarian atau filter bulan.'}
          </p>
          {records.length === 0 && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-4 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Catat Transaksi Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="w-full overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 whitespace-nowrap">Tanggal</th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 whitespace-nowrap">Kode Kegiatan</th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 whitespace-nowrap">Kode Rekening</th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 whitespace-nowrap">No. Bukti</th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 min-w-[170px] max-w-[300px]">Uraian</th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 text-right whitespace-nowrap">
                  Penerimaan
                </th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 text-right whitespace-nowrap">
                  Pengeluaran
                </th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 text-right whitespace-nowrap">
                  Saldo
                </th>
                <th className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 bg-slate-50 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-xs divide-y divide-slate-100 text-slate-700">
              {indexedFiltered.map(({ record, originalIndex }) => (
                <tr
                  key={`${originalIndex}-${record.no_bukti}-${record.tanggal}`}
                  className="hover:bg-slate-50/80 transition"
                >
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 whitespace-nowrap font-medium text-slate-900 font-mono tabular-nums">
                    {formatTanggalIndo(record.tanggal)}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 font-mono font-semibold text-slate-600 whitespace-nowrap">
                    {record.kode_kegiatan || '-'}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 font-mono text-slate-500 whitespace-nowrap">
                    {record.kode_rekening || '-'}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {record.no_bukti || '-'}
                  </td>
                  <td
                    className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 min-w-[170px] max-w-[300px] whitespace-normal break-words leading-snug text-slate-600"
                    title={record.uraian}
                  >
                    {record.uraian || '-'}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    Rp {fmt(record.penerimaan)}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 text-right font-mono tabular-nums text-rose-700 whitespace-nowrap">
                    Rp {fmt(record.pengeluaran)}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                    Rp {fmt(record.saldo)}
                  </td>
                  <td className="px-2.5 xl:px-3.5 py-2.5 xl:py-3 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onEdit(originalIndex)}
                      aria-label="Edit transaksi"
                      className="p-1.5 bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-slate-500 hover:text-indigo-600 rounded-lg mr-1.5 transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(originalIndex)}
                      aria-label="Hapus transaksi"
                      className="p-1.5 bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-500 hover:text-rose-600 rounded-lg transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
