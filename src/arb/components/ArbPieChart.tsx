import React, { useMemo, useState } from 'react';
import { ArbGrafikProporsi } from '../types';

interface ArbPieChartProps {
  grafik: ArbGrafikProporsi;
}

interface SliceItem {
  key: string;
  label: string;
  percent: number;
  amount: number;
  color: string;
}

const formatRp = (n: number) => `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(n || 0))}`;

export const ArbPieChart: React.FC<ArbPieChartProps> = ({ grafik }) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const slices: SliceItem[] = useMemo(
    () => [
      {
        key: 'pemeliharaan',
        label: 'Belanja Pemeliharaan',
        percent: Number(grafik.persenPemeliharaan) || 0,
        amount: Number(grafik.pemeliharaan) || 0,
        color: '#2563EB',
      },
      {
        key: 'buku',
        label: 'Belanja Buku',
        percent: Number(grafik.persenBuku) || 0,
        amount: Number(grafik.buku) || 0,
        color: '#D97706',
      },
      {
        key: 'honor',
        label: 'Belanja Honor',
        percent: Number(grafik.persenHonor) || 0,
        amount: Number(grafik.honor) || 0,
        color: '#DB2777',
      },
      {
        key: 'rapor',
        label: 'Anggaran Rapor Pendidikan',
        percent: Number(grafik.persenRapor) || 0,
        amount: Number(grafik.raporPendidikan) || 0,
        color: '#059669',
      },
      {
        key: 'lainnya',
        label: 'Belanja Lainnya',
        percent: Number(grafik.persenLainnya) || 0,
        amount: Number(grafik.lainnya) || 0,
        color: '#4F46E5',
      },
    ],
    [grafik]
  );

  const totalPct = slices.reduce((sum, s) => sum + s.percent, 0);
  const hasData = totalPct > 0;

  const arcSegments = useMemo(() => {
    if (!hasData) return [];
    const radius = 80;
    const cx = 110;
    const cy = 110;
    let cumulativeAngle = -Math.PI / 2;

    return slices
      .filter((s) => s.percent > 0)
      .map((s) => {
        const fraction = s.percent / totalPct;
        const angle = fraction * Math.PI * 2;
        const startAngle = cumulativeAngle;
        const endAngle = cumulativeAngle + angle;
        cumulativeAngle = endAngle;

        if (fraction >= 0.999) {
          return { ...s, isFullCircle: true, d: '' };
        }

        const x1 = cx + radius * Math.cos(startAngle);
        const y1 = cy + radius * Math.sin(startAngle);
        const x2 = cx + radius * Math.cos(endAngle);
        const y2 = cy + radius * Math.sin(endAngle);
        const largeArc = angle > Math.PI ? 1 : 0;

        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        return { ...s, isFullCircle: false, d };
      });
  }, [slices, totalPct, hasData]);

  const hoveredSlice = slices.find((s) => s.key === hoveredKey) || null;

  return (
    <div className="flex flex-col items-center justify-center space-y-4 w-full">
      <div className="relative w-56 h-56 flex items-center justify-center">
        <svg viewBox="0 0 220 220" className="w-full h-full">
          {!hasData ? (
            <circle cx="110" cy="110" r="80" fill="#E2E8F0" stroke="#FFFFFF" strokeWidth="2" />
          ) : (
            arcSegments.map((seg) =>
              seg.isFullCircle ? (
                <circle
                  key={seg.key}
                  cx="110"
                  cy="110"
                  r="80"
                  fill={seg.color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className="cursor-pointer transition-opacity duration-150"
                  style={{ opacity: hoveredKey && hoveredKey !== seg.key ? 0.65 : 1 }}
                />
              ) : (
                <path
                  key={seg.key}
                  d={seg.d}
                  fill={seg.color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className="cursor-pointer transition-transform duration-150 origin-[110px_110px]"
                  style={{
                    transform: hoveredKey === seg.key ? 'scale(1.03)' : 'scale(1)',
                    opacity: hoveredKey && hoveredKey !== seg.key ? 0.7 : 1,
                  }}
                />
              )
            )
          )}
          {/* Inner Donut Hole */}
          <circle cx="110" cy="110" r="44" fill="#FFFFFF" />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
          {hoveredSlice ? (
            <>
              <span className="text-[10px] font-semibold text-slate-500 leading-tight max-w-[78px] truncate">
                {hoveredSlice.label.replace('Belanja ', '').replace('Anggaran ', '')}
              </span>
              <span className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {hoveredSlice.percent.toLocaleString('id-ID')}%
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] font-semibold text-slate-400">Total Pagu</span>
              <span className="text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                {hasData ? formatRp(grafik.total) : 'Rp 0'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Interactive Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 w-full max-w-xs text-[11px]">
        {!hasData ? (
          <div className="col-span-2 text-center text-slate-400">
            Belum ada data anggaran tercatat
          </div>
        ) : (
          slices.map((item) => (
            <div
              key={item.key}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(null)}
              className="flex items-center justify-between gap-2 py-0.5 px-1.5 rounded hover:bg-slate-100/70 transition cursor-default"
            >
              <span className="flex items-center gap-1.5 min-w-0 text-slate-600">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.label.replace('Belanja ', '').replace('Anggaran ', '')}</span>
              </span>
              <span className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                {item.percent.toLocaleString('id-ID')}%
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
