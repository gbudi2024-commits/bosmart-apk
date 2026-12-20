import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { SummaryBku } from '../types/bosmart';
import { fmt } from '../utils/formatters';

interface SummaryCardsProps {
  summary: SummaryBku;
  loading?: boolean;
}

function useAnimatedValue(target: number, duration = 600): number {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    const startVal = display;
    const endVal = Number(target) || 0;
    if (startVal === endVal) return;

    let frameId = 0;
    let startTime: number | null = null;

    const step = (ts: number) => {
      if (startTime === null) startTime = ts;
      const progress = Math.min((ts - startTime) / duration, 1);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return display;
}

export const SummaryCards: React.FC<SummaryCardsProps> = ({ summary, loading }) => {
  const animPenerimaan = useAnimatedValue(summary.penerimaan);
  const animPengeluaran = useAnimatedValue(summary.pengeluaran);
  const animSaldo = useAnimatedValue(summary.saldo);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Total Penerimaan</span>
          <span className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
            <ArrowDownLeft className="w-4 h-4" />
          </span>
        </div>
        {loading ? (
          <div className="h-7 w-40 bg-slate-100 rounded-lg animate-pulse mt-4" />
        ) : (
          <p className="text-xl font-bold text-slate-900 mt-4 font-mono tabular-nums tracking-tight">
            Rp {fmt(animPenerimaan)}
          </p>
        )}
      </div>

      <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Total Pengeluaran</span>
          <span className="p-2 bg-rose-50 text-rose-600 rounded-lg">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </div>
        {loading ? (
          <div className="h-7 w-40 bg-slate-100 rounded-lg animate-pulse mt-4" />
        ) : (
          <p className="text-xl font-bold text-slate-900 mt-4 font-mono tabular-nums tracking-tight">
            Rp {fmt(animPengeluaran)}
          </p>
        )}
      </div>

      <div className="bg-white border border-slate-200 p-5 rounded-2xl flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500">Saldo Akhir</span>
          <span className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
            <Wallet className="w-4 h-4" />
          </span>
        </div>
        {loading ? (
          <div className="h-7 w-40 bg-slate-100 rounded-lg animate-pulse mt-4" />
        ) : (
          <p className="text-xl font-bold text-indigo-700 mt-4 font-mono tabular-nums tracking-tight">
            Rp {fmt(animSaldo)}
          </p>
        )}
      </div>
    </div>
  );
};
