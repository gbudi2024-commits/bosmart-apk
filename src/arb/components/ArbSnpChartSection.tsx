import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, GitBranch, RefreshCw } from 'lucide-react';
import { ArbSnpBucketItem, ArbSnpChartData } from '../types';

interface ArbSnpChartSectionProps {
  data: ArbSnpChartData | null;
  loading?: boolean;
  unsupportedByGas?: boolean;
  onOpenPetaBenahi?: () => void;
  onRefresh?: () => void;
}

type SnpViewMode = 'kegiatan' | 'anggaran';

const formatRp = (val: number): string =>
  'Rp ' + Math.round(val || 0).toLocaleString('id-ID');

export const ArbSnpChartSection: React.FC<ArbSnpChartSectionProps> = ({
  data,
  loading = false,
  unsupportedByGas = false,
  onOpenPetaBenahi,
  onRefresh,
}) => {
  const [chartVisible, setChartVisible] = useState(true);
  const [mode, setMode] = useState<SnpViewMode>('kegiatan');
  const [selectedKey, setSelectedKey] = useState<string>('');

  const standards = useMemo(() => data?.standards || [], [data]);

  const effectiveSelectedKey = useMemo(() => {
    if (selectedKey && standards.some((s) => s.key === selectedKey)) {
      return selectedKey;
    }
    const firstNonEmpty = standards.find((s) =>
      mode === 'anggaran' ? s.totalBudget > 0 || s.totalCount > 0 : s.totalCount > 0
    );
    return firstNonEmpty?.key || standards[0]?.key || '';
  }, [selectedKey, standards, mode]);

  useEffect(() => {
    if (effectiveSelectedKey && !selectedKey) {
      setSelectedKey(effectiveSelectedKey);
    }
  }, [effectiveSelectedKey, selectedKey]);

  const selectedBucket: ArbSnpBucketItem | undefined = useMemo(
    () => standards.find((s) => s.key === effectiveSelectedKey) || standards[0],
    [standards, effectiveSelectedKey]
  );

  const maxCount = useMemo(
    () => Math.max(1, ...standards.map((s) => s.totalCount)),
    [standards]
  );

  const maxBudget = useMemo(
    () => Math.max(1, ...standards.map((s) => s.totalBudget)),
    [standards]
  );

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Header */}
      <div
        className={`px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          chartVisible ? 'border-b border-slate-200' : ''
        }`}
      >
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900">
            Sebaran 8 Standar Nasional Pendidikan (RKJP)
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1 tabular-nums">
            {data ? (
              <>
                <span className="font-semibold text-emerald-700">
                  {data.filledStandards} dari {data.totalStandards} SNP terisi
                </span>
                <span aria-hidden="true">&middot;</span>
                <span>{data.totalActivities} kegiatan RKJP</span>
                <span aria-hidden="true">&middot;</span>
                <span>
                  {data.costActivities} berbiaya / {data.nonCostActivities} non-biaya
                </span>
                {mode === 'anggaran' && (
                  <>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono font-semibold text-slate-700">
                      Total ARKAS: {formatRp(data.totalBudget)}
                    </span>
                  </>
                )}
              </>
            ) : (
              <span>
                Distribusi rencana kegiatan PBD berdasarkan 8 Standar Nasional Pendidikan
              </span>
            )}
          </div>
        </div>

        {/* Actions: Mode Switch & Show/Hide Toggle */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
          {chartVisible && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('kegiatan')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'kegiatan'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Kegiatan (RKJP)
              </button>
              <button
                type="button"
                onClick={() => setMode('anggaran')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'anggaran'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Anggaran (ARKAS)
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setChartVisible((v) => !v)}
            aria-expanded={chartVisible}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap border ${
              chartVisible
                ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                : 'bg-emerald-700 hover:bg-emerald-800 border-emerald-700 text-white'
            }`}
          >
            {chartVisible ? (
              <>
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
                <span>Sembunyikan</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>Munculkan Grafik</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Body */}
      {chartVisible &&
        (unsupportedByGas && !data ? (
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600 bg-slate-50/70">
          <div className="space-y-1">
            <p className="font-semibold text-slate-800">
              Grafik SNP RKJP membutuhkan pembaruan Apps Script sekolah (<code>Code.gs</code>)
            </p>
            <p className="text-slate-500">
              Perbarui <code>Code.gs</code> pada Google Sheets sekolah ke versi terbaru lalu klik{' '}
              <strong>Deploy &rarr; Manage deployments &rarr; Edit &rarr; New version</strong>.
            </p>
          </div>
          {onRefresh && (
            <button
              type="button"
              disabled={loading}
              onClick={onRefresh}
              className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: 8-SNP Interactive Horizontal Bar Chart */}
          <div className="lg:col-span-7 space-y-1.5">
            {standards.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                {loading ? 'Memuat data SNP dari sheet RKJP...' : 'Data SNP belum tersedia.'}
              </div>
            ) : (
              standards.map((item, idx) => {
                const isSelected = item.key === selectedBucket?.key;
                const isEmpty =
                  mode === 'anggaran'
                    ? item.totalBudget === 0 && item.totalCount === 0
                    : item.totalCount === 0;

                const costWidthPct =
                  mode === 'kegiatan' && item.costCount > 0
                    ? Math.max(4, (item.costCount / maxCount) * 100)
                    : 0;
                const nonCostWidthPct =
                  mode === 'kegiatan' && item.nonCostCount > 0
                    ? Math.max(4, (item.nonCostCount / maxCount) * 100)
                    : 0;
                const budgetWidthPct =
                  mode === 'anggaran' && item.totalBudget > 0
                    ? Math.max(4, (item.totalBudget / maxBudget) * 100)
                    : 0;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedKey(item.key)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      isSelected
                        ? 'bg-emerald-50/90 ring-1 ring-emerald-300'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span
                        className={`text-xs truncate ${
                          isEmpty
                            ? 'text-slate-400 font-medium'
                            : isSelected
                            ? 'text-emerald-950 font-bold'
                            : 'text-slate-800 font-semibold'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-slate-400 mr-1.5">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {item.label}
                      </span>

                      <span className="text-xs font-mono tabular-nums shrink-0">
                        {mode === 'kegiatan' ? (
                          item.totalCount > 0 ? (
                            <>
                              <span className="font-bold text-slate-900">
                                {item.totalCount} keg
                              </span>
                              <span className="text-slate-400 ml-1.5">
                                ({item.percentCount}%)
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] font-sans text-slate-400">
                              Belum terisi
                            </span>
                          )
                        ) : item.totalBudget > 0 ? (
                          <>
                            <span className="font-bold text-slate-900">
                              {formatRp(item.totalBudget)}
                            </span>
                            <span className="text-slate-400 ml-1.5">
                              ({item.percentBudget}%)
                            </span>
                          </>
                        ) : item.totalCount > 0 ? (
                          <span className="text-[11px] font-sans text-slate-500">
                            {item.totalCount} keg (Rp 0 di ARKAS)
                          </span>
                        ) : (
                          <span className="text-[11px] font-sans text-slate-400">
                            Belum terisi
                          </span>
                        )}
                      </span>
                    </div>

                    {/* Horizontal Bar Track */}
                    <div className="mt-2 h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                      {mode === 'kegiatan' ? (
                        <>
                          {costWidthPct > 0 && (
                            <div
                              style={{ width: `${Math.min(100, costWidthPct)}%` }}
                              className="h-full bg-emerald-600 transition-all duration-300"
                              title={`Berbiaya (Ya): ${item.costCount} kegiatan`}
                            />
                          )}
                          {nonCostWidthPct > 0 && (
                            <div
                              style={{
                                width: `${Math.min(
                                  Math.max(0, 100 - costWidthPct),
                                  nonCostWidthPct
                                )}%`,
                              }}
                              className="h-full bg-sky-500 transition-all duration-300"
                              title={`Non-Biaya (Tidak): ${item.nonCostCount} kegiatan`}
                            />
                          )}
                        </>
                      ) : (
                        budgetWidthPct > 0 && (
                          <div
                            style={{ width: `${Math.min(100, budgetWidthPct)}%` }}
                            className="h-full bg-emerald-600 transition-all duration-300"
                            title={`Total ARKAS: ${formatRp(item.totalBudget)}`}
                          />
                        )
                      )}
                    </div>
                  </button>
                );
              })
            )}

            {/* Chart Legend & Hint */}
            <div className="pt-3 mt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
              {mode === 'kegiatan' ? (
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                    <span>Berbiaya (Ya)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" />
                    <span>Non-Biaya (Tidak)</span>
                  </span>
                </div>
              ) : (
                <span>Akumulasi nominal Lembar Kerja ARKAS yang terpetakan per SNP</span>
              )}
              <span className="text-slate-400">Klik baris standar untuk melihat rincian</span>
            </div>
          </div>

          {/* Right: Selected SNP Drill-Down Panel */}
          <div className="lg:col-span-5 bg-slate-50/70 border border-slate-200 rounded-xl overflow-hidden">
            {selectedBucket ? (
              <>
                <div className="px-4 py-3.5 border-b border-slate-200 bg-white/80">
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Rincian Standar Terpilih
                  </p>
                  <h4 className="text-xs font-bold text-slate-900 mt-0.5">
                    {selectedBucket.label}
                  </h4>
                  <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 mt-1 tabular-nums">
                    <span>{selectedBucket.totalCount} kegiatan</span>
                    <span aria-hidden="true">&middot;</span>
                    <span>{selectedBucket.costCount} berbiaya</span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {formatRp(selectedBucket.totalBudget)}
                    </span>
                  </div>
                </div>

                {selectedBucket.activities.length === 0 ? (
                  <div className="px-4 py-8 text-center space-y-3">
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Belum ada kegiatan RKJP pada{' '}
                      <strong className="text-slate-700">{selectedBucket.label}</strong>.
                    </p>
                    {onOpenPetaBenahi && (
                      <button
                        type="button"
                        onClick={onOpenPetaBenahi}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        <span>Tambah di Peta Benahi</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <ul className="max-h-[380px] overflow-y-auto divide-y divide-slate-200/80">
                    {selectedBucket.activities.map((act, index) => (
                      <li
                        key={`${act.rowNumber}-${index}`}
                        className="px-4 py-3 space-y-1 hover:bg-white/60 transition-colors"
                      >
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {index + 1}. {act.kegiatanBenahi}
                        </p>
                        <p className="text-[11px] text-slate-600 leading-snug">
                          Indikator: {act.identifikasi}
                        </p>
                        {act.penjelasan && act.penjelasan !== '-' && (
                          <p className="text-[11px] text-slate-500 leading-snug">
                            Inspirasi: {act.penjelasan}
                          </p>
                        )}
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className="text-slate-500">
                            Baris {act.rowNumber} &middot;{' '}
                            <span
                              className={
                                act.membutuhkanBiaya
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-sky-700 font-semibold'
                              }
                            >
                              {act.membutuhkanBiaya ? 'Membutuhkan Biaya' : 'Non-Biaya'}
                            </span>
                          </span>
                          <span className="font-mono font-semibold text-slate-800">
                            {act.totalBudget > 0
                              ? `${formatRp(act.totalBudget)} (${act.rkasItemCount} item)`
                              : act.membutuhkanBiaya
                              ? 'Belum di LKA'
                              : 'Rp 0'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                Pilih standar di sebelah kiri untuk melihat daftar kegiatan RKJP.
              </div>
            )}
          </div>
        </div>
      ))}
    </section>
  );
};
