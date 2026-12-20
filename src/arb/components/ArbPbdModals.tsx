import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  GitBranch,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ArbGrafikProporsi,
  IrbRecordItem,
  LastIrbEntry,
  LastLkaEntry,
  LastPetaBenahiEntry,
  RaporIdentifikasiItem,
  RkjpItem,
  SnpRefItem,
} from '../types';
import { ArbGasCallOptions, callArbGasApi } from '../services/arbGasApi';
import {
  buildPenjelasanImplementasiKegiatan,
  PenjelasanMode,
} from '../utils/pbdDescriptionBuilder';
import {
  extractShortArkasActivityTitle,
  matchRefItemScored,
} from '../utils/arkasReferenceMatcher';
export { extractShortArkasActivityTitle, matchRefItemScored };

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

interface FullTextSelectOption {
  value: string;
  label: string;
}

interface FullTextSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FullTextSelectOption[];
  placeholder: string;
  required?: boolean;
}

const FullTextSelect: React.FC<FullTextSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  required = false,
}) => {
  const [open, setOpen] = useState(false);
  const [hoverTrigger, setHoverTrigger] = useState(false);
  const [hoveredOpt, setHoveredOpt] = useState<{ label: string; top: number; left: number; width: number; showAbove: boolean } | null>(null);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 320, maxHeight: 260, openUp: false });
  const [triggerTooltipPos, setTriggerTooltipPos] = useState<{
    top: number;
    left: number;
    width: number;
    showAbove: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availableHeight = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(150, Math.min(320, availableHeight));
    const width = Math.min(Math.max(rect.width, 320), window.innerWidth - 24);
    const left = Math.min(rect.left, window.innerWidth - width - 12);

    setMenuPos({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(12, left),
      width,
      maxHeight,
      openUp,
    });
  };

  const updateTriggerTooltip = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 360), window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const showAbove = rect.top > 180;
    setTriggerTooltipPos({
      top: showAbove ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      showAbove,
    });
  };

  const handleOptionMouseEnter = (label: string) => {
    if (label.length <= 55) {
      setHoveredOpt(null);
      return;
    }
    const menuEl = menuRef.current;
    if (!menuEl) return;
    const rect = menuEl.getBoundingClientRect();
    const showAbove = rect.top > 130;
    setHoveredOpt({
      label,
      top: showAbove ? rect.top - 6 : rect.bottom + 6,
      left: rect.left,
      width: rect.width,
      showAbove,
    });
  };

  useEffect(() => {
    if (!open) {
      setHoveredOpt(null);
      return;
    }
    updateMenuPosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updateMenuPosition();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="opacity-0 pointer-events-none absolute inset-0 w-full h-full -z-10"
        />
      )}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setHoverTrigger(false);
          setOpen((prev) => !prev);
        }}
        onMouseEnter={() => {
          if (!open && selectedOption?.label) {
            updateTriggerTooltip();
            setHoverTrigger(true);
          }
        }}
        onMouseLeave={() => setHoverTrigger(false)}
        className={`w-full px-3 py-2 border rounded-xl bg-white text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          open ? 'border-emerald-600 ring-1 ring-emerald-500/20' : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <span className={`truncate ${selectedOption ? 'text-slate-800' : 'text-slate-500'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
            open ? 'rotate-180 text-emerald-700' : ''
          }`}
        />
      </button>

      {!open && hoverTrigger && selectedOption && triggerTooltipPos && (
        <div
          style={{
            position: 'fixed',
            top: triggerTooltipPos.top,
            left: triggerTooltipPos.left,
            width: triggerTooltipPos.width,
            transform: triggerTooltipPos.showAbove ? 'translateY(-100%)' : undefined,
            zIndex: 80,
          }}
          className="pointer-events-none bg-slate-900 text-white text-xs leading-relaxed p-3 rounded-xl shadow-xl border border-slate-700 whitespace-pre-wrap wrap-break-word"
        >
          {selectedOption.label}
        </div>
      )}

      {open && (
        <>
          {hoveredOpt && (
            <div
              style={{
                position: 'fixed',
                top: hoveredOpt.top,
                left: hoveredOpt.left,
                width: hoveredOpt.width,
                transform: hoveredOpt.showAbove ? 'translateY(-100%)' : undefined,
                zIndex: 80,
              }}
              className="pointer-events-none bg-slate-900 text-white text-xs leading-relaxed p-3 rounded-xl shadow-xl border border-slate-700 whitespace-pre-wrap wrap-break-word max-h-40 overflow-y-auto"
            >
              {hoveredOpt.label}
            </div>
          )}
          <div
            ref={menuRef}
            onMouseLeave={() => setHoveredOpt(null)}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
              transform: menuPos.openUp ? 'translateY(-100%)' : undefined,
              zIndex: 75,
            }}
            className="bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto divide-y divide-slate-100"
          >
            <button
              type="button"
              onMouseEnter={() => setHoveredOpt(null)}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="w-full px-3 py-2 text-left text-xs text-slate-500 hover:bg-slate-50 cursor-pointer"
            >
              {placeholder}
            </button>
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  onMouseEnter={() => handleOptionMouseEnter(opt.label)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full px-3 py-2 text-left text-xs leading-relaxed whitespace-normal wrap-break-word flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-emerald-50 text-emerald-900 font-semibold'
                      : 'text-slate-700 hover:bg-emerald-50/70 hover:text-slate-950'
                  }`}
                >
                  <span className="flex-1 whitespace-normal wrap-break-word">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

const HoverFullTextPreview: React.FC<{
  text: string;
  children: React.ReactNode;
}> = ({ text, children }) => {
  const [hovered, setHovered] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; showAbove: boolean } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const handleEnter = () => {
    const clean = String(text || '').trim();
    if (!clean || clean === '-' || clean.length < 40) return;
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 360), window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const showAbove = rect.top > 180;
    setPos({
      top: showAbove ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      showAbove,
    });
    setHovered(true);
  };

  return (
    <div
      ref={boxRef}
      onMouseEnter={handleEnter}
      onMouseLeave={() => setHovered(false)}
      className="relative"
    >
      {children}
      {hovered && pos && (
        <div
          style={{
            position: 'fixed',
            top: pos.top,
            left: pos.left,
            width: pos.width,
            transform: pos.showAbove ? 'translateY(-100%)' : undefined,
            zIndex: 80,
          }}
          className="pointer-events-none bg-slate-900 text-white text-xs leading-relaxed p-3 rounded-xl shadow-xl border border-slate-700 whitespace-pre-wrap wrap-break-word max-h-60 overflow-y-auto"
        >
          {text}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 1. MODAL IDENTIFIKASI RAPOR PENDIDIKAN (IRB)
 * ============================================================================ */
interface IdentifikasiRaporModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onSaved?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const IdentifikasiRaporModal: React.FC<IdentifikasiRaporModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onSaved,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [masterList, setMasterList] = useState<RaporIdentifikasiItem[]>([]);
  const [lastEntry, setLastEntry] = useState<LastIrbEntry | null>(null);

  const [identifikasi, setIdentifikasi] = useState('');
  const [akarIdx, setAkarIdx] = useState('');
  const [kegiatanBenahi, setKegiatanBenahi] = useState('');
  const [selectedInspirasi, setSelectedInspirasi] = useState<string[]>([]);
  const [customBenahi, setCustomBenahi] = useState('');
  const [tindakLanjut, setTindakLanjut] = useState('');
  const [autoSyncRkjp, setAutoSyncRkjp] = useState(true);

  const lastEntryStorageKey = apiOptions?.forceDemo
    ? 'arb_irb_last_demo'
    : `arb_irb_last_${apiOptions?.gasApiUrl || 'default'}`;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setIdentifikasi('');
    setAkarIdx('');
    setKegiatanBenahi('');
    setSelectedInspirasi([]);
    setCustomBenahi('');
    setTindakLanjut('');

    callArbGasApi<
      | RaporIdentifikasiItem[]
      | { list?: RaporIdentifikasiItem[]; lastEntry?: LastIrbEntry | null }
    >('getIdentifikasiList', { withLastEntry: true }, apiOptions)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.list || [];
        setMasterList(list);

        if (!Array.isArray(res) && res && 'lastEntry' in res) {
          if (res.lastEntry) {
            setLastEntry(res.lastEntry);
            try {
              localStorage.setItem(lastEntryStorageKey, JSON.stringify(res.lastEntry));
            } catch {
              // ignore storage errors
            }
          } else {
            setLastEntry(null);
            try {
              localStorage.removeItem(lastEntryStorageKey);
            } catch {
              // ignore storage errors
            }
          }
        } else {
          try {
            const raw = localStorage.getItem(lastEntryStorageKey);
            setLastEntry(raw ? (JSON.parse(raw) as LastIrbEntry) : null);
          } catch {
            setLastEntry(null);
          }
        }
      })
      .catch((err) => {
        if (active) {
          onNotify(err instanceof Error ? err.message : 'Gagal memuat Rapor Pendidikan.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo, lastEntryStorageKey]);

  const uniqueIndicators = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    masterList.forEach((item) => {
      if (item.identifikasi && !seen.has(item.identifikasi)) {
        seen.add(item.identifikasi);
        list.push(item.identifikasi);
      }
    });
    return list;
  }, [masterList]);

  const matches = useMemo(
    () => masterList.filter((item) => item.identifikasi === identifikasi),
    [masterList, identifikasi]
  );

  const selectedRow = useMemo(() => {
    if (akarIdx === '') return null;
    return matches[Number(akarIdx)] || null;
  }, [matches, akarIdx]);

  const availableInspirasi = useMemo(
    () => selectedRow?.inspirasiList || [],
    [selectedRow]
  );

  const orderedSelectedInspirasi = useMemo(
    () => availableInspirasi.filter((item) => selectedInspirasi.includes(item)),
    [availableInspirasi, selectedInspirasi]
  );

  const labelKategori =
    masterList.find((m) => m.labelKategori && m.labelKategori !== '-')?.labelKategori ||
    'Kategori / Status';
  const skor =
    (selectedRow?.skor && selectedRow.skor !== '-' ? selectedRow.skor : '') ||
    matches.find((m) => m.skor && m.skor !== '-')?.skor ||
    '-';
  const kategoriAP =
    (selectedRow?.kategoriAP && selectedRow.kategoriAP !== '-' ? selectedRow.kategoriAP : '') ||
    matches.find((m) => m.kategoriAP && m.kategoriAP !== '-')?.kategoriAP ||
    '-';

  const handleIdentifikasiChange = (val: string) => {
    setIdentifikasi(val);
    const nextMatches = masterList.filter((m) => m.identifikasi === val);
    if (nextMatches.length === 1) {
      setAkarIdx('0');
      setKegiatanBenahi(nextMatches[0].kegiatanBenahi || '-');
      setSelectedInspirasi([...(nextMatches[0].inspirasiList || [])]);
      setCustomBenahi('');
    } else {
      setAkarIdx('');
      setKegiatanBenahi('');
      setSelectedInspirasi([]);
      setCustomBenahi('');
    }
  };

  const handleAkarChange = (idxStr: string) => {
    setAkarIdx(idxStr);
    const m = idxStr !== '' ? matches[Number(idxStr)] : null;
    setKegiatanBenahi(m ? m.kegiatanBenahi || '-' : '');
    setSelectedInspirasi(m ? [...(m.inspirasiList || [])] : []);
    setCustomBenahi('');
  };

  const toggleInspirasi = (item: string) => {
    setSelectedInspirasi((prev) => {
      const exists = prev.includes(item);
      const next = exists ? prev.filter((x) => x !== item) : [...prev, item];
      return availableInspirasi.filter((x) => next.includes(x));
    });
  };

  const handleReuseLastIrb = () => {
    if (!lastEntry) return;
    const norm = (v?: string) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const targetId = norm(lastEntry.identifikasi);
    const matchedId = uniqueIndicators.find((ind) => norm(ind) === targetId);
    if (!matchedId) {
      onNotify('Indikator terakhir tidak ditemukan di data Rapor Pendidikan aktif.', 'error');
      return;
    }

    handleIdentifikasiChange(matchedId);
    const nextMatches = masterList.filter((m) => m.identifikasi === matchedId);
    if (nextMatches.length > 1) {
      onNotify('Identifikasi terakhir dipilih. Silakan pilih Akar Masalah berikutnya.', 'info');
    } else {
      onNotify('Identifikasi & akar masalah terakhir diterapkan ke form.', 'info');
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRow) return;

    setSaving(true);
    const uncheckedInspirasi = availableInspirasi.filter(
      (t) => !selectedInspirasi.includes(t)
    );
    const formatSequential = (items: string[]) =>
      items.map((t, i) => `${i + 1}. ${t}`).join('\n');

    const isTindakTidak = tindakLanjut.trim().toLowerCase().startsWith('tidak');

    let benahiUtama = '';
    let tindakUtama = tindakLanjut;
    let benahiTidak = '';

    if (availableInspirasi.length > 0) {
      if (isTindakTidak || orderedSelectedInspirasi.length === 0) {
        // Semua item masuk dalam 1 baris dengan status Tidak
        benahiUtama = formatSequential(availableInspirasi);
        tindakUtama = 'Tidak';
      } else if (uncheckedInspirasi.length > 0) {
        // Item tercentang di baris atas (1..M), item tidak tercentang di baris bawahnya (1..K) dengan status Tidak
        benahiUtama = formatSequential(orderedSelectedInspirasi);
        benahiTidak = formatSequential(uncheckedInspirasi);
      } else {
        benahiUtama = formatSequential(orderedSelectedInspirasi);
      }
    } else {
      benahiUtama = customBenahi.trim() || selectedRow.kegiatanBenahi || '';
    }

    const defaultArkasText =
      selectedRow.arkasList && selectedRow.arkasList.length > 0
        ? selectedRow.arkasList[0]
        : '-';

    const buildAutoRkjpItem = (inspirasiName: string, butuhBiaya: 'Ya' | 'Tidak') => ({
      identifikasi,
      akarMasalah: selectedRow.akarMasalah,
      kegiatanBenahi,
      inspirasiText: inspirasiName,
      inspirasiSpesifik: selectedRow.inspirasiSpesifik || '',
      membutuhkanBiaya: butuhBiaya,
      arkasText: defaultArkasText,
      penjelasanImplementasi: buildPenjelasanImplementasiKegiatan({
        identifikasi,
        akarMasalah: selectedRow.akarMasalah,
        kegiatanBenahi,
        inspirasi: inspirasiName,
        inspirasiSpesifik: selectedRow.inspirasiSpesifik,
        padanan: defaultArkasText,
        membutuhkanBiaya: butuhBiaya,
        mode: 'paragraf',
      }),
    });

    const rkjpAutoItems: Array<ReturnType<typeof buildAutoRkjpItem>> = [];
    if (autoSyncRkjp && !isTindakTidak) {
      if (availableInspirasi.length > 0) {
        orderedSelectedInspirasi
          .filter((insp) => !insp.toLowerCase().includes('(tidak dianggarkan)'))
          .forEach((insp) => {
            rkjpAutoItems.push(buildAutoRkjpItem(insp, 'Ya'));
          });
      } else {
        const singleInsp = customBenahi.trim() || selectedRow.kegiatanBenahi || '';
        if (singleInsp && !singleInsp.toLowerCase().includes('(tidak dianggarkan)')) {
          rkjpAutoItems.push(buildAutoRkjpItem(singleInsp, 'Ya'));
        }
      }
    }

    try {
      const res = await callArbGasApi<
        | string
        | {
            status?: string;
            lastEntry?: LastIrbEntry;
            rkjpAddedCount?: number;
            rkjpSkippedCount?: number;
            rkjpOverflowCount?: number;
          }
      >(
        'saveIdentifikasiRapor',
        {
          identifikasi,
          skor,
          kategori: kategoriAP,
          refleksi: selectedRow.akarMasalah,
          kegiatanBenahi,
          inspirasiSpesifik: selectedRow.inspirasiSpesifik || '-',
          benahi: benahiUtama,
          tindakLanjut: tindakUtama,
          autoSyncRkjp,
          ...(autoSyncRkjp ? { rkjpAutoItems } : {}),
          ...(benahiTidak
            ? {
                benahiTidakDianggarkan: benahiTidak,
                tindakLanjutTidakDianggarkan: 'Tidak',
              }
            : {}),
        },
        apiOptions
      );

      const savedSnapshot: LastIrbEntry =
        typeof res === 'object' && res?.lastEntry
          ? res.lastEntry
          : {
              identifikasi,
              skor,
              kategori: kategoriAP,
              akarMasalah: selectedRow.akarMasalah,
              kegiatanBenahi,
              tindakLanjut: benahiTidak
                ? tindakUtama.toLowerCase().startsWith('ya')
                  ? 'Ya & Tidak'
                  : tindakUtama
                : tindakUtama,
            };
      setLastEntry(savedSnapshot);
      try {
        localStorage.setItem(lastEntryStorageKey, JSON.stringify(savedSnapshot));
      } catch {
        // ignore storage errors
      }

      const addedRkjp =
        typeof res === 'object' && res ? Number(res.rkjpAddedCount || 0) : 0;
      if (autoSyncRkjp && addedRkjp > 0) {
        onNotify(
          `Data IRB tersimpan & ${addedRkjp} kegiatan yang dianggarkan otomatis masuk ke sheet RKJP.`,
          'success'
        );
      } else if (autoSyncRkjp && rkjpAutoItems.length === 0) {
        onNotify(
          'Data IRB tersimpan (poin yang tidak dianggarkan ARKAS tidak dimasukkan ke sheet RKJP).',
          'success'
        );
      } else {
        onNotify(
          benahiTidak
            ? 'Berhasil disimpan menjadi 2 baris berurutan di sheet IDENTIFIKASI RAPOR PENDIDIKAN (baris bawah: Tidak).'
            : 'Data berhasil disimpan ke sheet IDENTIFIKASI RAPOR PENDIDIKAN.',
          'success'
        );
      }
      onSaved?.();
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan IRB.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Identifikasi, Refleksi &amp; Benahi (IRB)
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
            Menarik data dari Rapor Pendidikan...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {lastEntry ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Terakhir Diinput
                    </span>
                    {lastEntry.noUrut && (
                      <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-100/80 border border-emerald-200 px-1.5 py-0.5 rounded tabular-nums">
                        #{lastEntry.noUrut}
                      </span>
                    )}
                    {lastEntry.kategori && lastEntry.kategori !== '-' && (
                      <span
                        className={`text-[11px] font-semibold ${
                          lastEntry.kategori.toLowerCase() === 'kurang'
                            ? 'text-rose-600'
                            : lastEntry.kategori.toLowerCase() === 'sedang'
                            ? 'text-amber-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        · {lastEntry.kategori}
                        {lastEntry.skor && lastEntry.skor !== '-' ? ` (${lastEntry.skor})` : ''}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleReuseLastIrb}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Pakai Identifikasi Ini
                  </button>
                </div>

                <div className="space-y-0.5 text-[11px] leading-relaxed">
                  <p
                    className="text-slate-800 font-medium truncate"
                    title={`${lastEntry.identifikasi} — ${lastEntry.akarMasalah}`}
                  >
                    <span className="text-slate-500 font-normal">Identifikasi:</span>{' '}
                    {lastEntry.identifikasi}
                    {lastEntry.akarMasalah ? ` (${lastEntry.akarMasalah})` : ''}
                  </p>
                  <p
                    className="text-slate-600 truncate"
                    title={[lastEntry.kegiatanBenahi, lastEntry.tindakLanjut]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    <span className="text-slate-500">Benahi:</span>{' '}
                    {lastEntry.kegiatanBenahi || '-'}
                    {lastEntry.tindakLanjut && lastEntry.tindakLanjut !== '-'
                      ? ` · ${lastEntry.tindakLanjut}`
                      : ''}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Belum ada riwayat input IRB. Data terakhir yang Anda simpan akan tampil otomatis
                  di sini.
                </span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                1. Identifikasi (Indikator Prioritas)
              </label>
              <FullTextSelect
                required
                value={identifikasi}
                onChange={handleIdentifikasiChange}
                placeholder="-- Pilih Indikator Bermasalah --"
                options={uniqueIndicators.map((ind) => ({ value: ind, label: ind }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Skor / Capaian Rapor
                </label>
                <input
                  type="text"
                  readOnly
                  value={identifikasi ? skor : '-'}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono font-semibold text-slate-800 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{labelKategori}</label>
                <input
                  type="text"
                  readOnly
                  value={identifikasi ? kategoriAP : '-'}
                  className={`w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold ${
                    kategoriAP.toLowerCase() === 'kurang'
                      ? 'text-rose-600'
                      : kategoriAP.toLowerCase() === 'sedang'
                      ? 'text-amber-600'
                      : 'text-emerald-700'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                2. Refleksi (Akar Masalah &amp; Sub-Indikator)
              </label>
              <FullTextSelect
                required
                value={akarIdx}
                onChange={handleAkarChange}
                placeholder="-- Pilih Akar Masalah dari Rapor --"
                options={matches.map((m, idx) => ({
                  value: String(idx),
                  label: m.akarMasalah,
                }))}
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kegiatan Benahi</label>
              <HoverFullTextPreview text={kegiatanBenahi}>
                <textarea
                  rows={2}
                  required
                  value={kegiatanBenahi}
                  onChange={(e) => setKegiatanBenahi(e.target.value)}
                  placeholder="Otomatis terisi saat akar masalah dipilih..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </HoverFullTextPreview>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="font-semibold text-slate-700">
                  BENAHI (Inspirasi Kegiatan Pembenahan){' '}
                  {availableInspirasi.length > 0 && (
                    <span className="font-normal text-slate-500 tabular-nums">
                      ({orderedSelectedInspirasi.length} dipilih,{' '}
                      {availableInspirasi.length - orderedSelectedInspirasi.length} tidak dianggarkan)
                    </span>
                  )}
                </label>
                {availableInspirasi.length > 0 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSelectedInspirasi([...availableInspirasi])}
                      className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Pilih Semua
                    </button>
                    {orderedSelectedInspirasi.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedInspirasi([])}
                        className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-500 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Kosongkan
                      </button>
                    )}
                  </div>
                )}
              </div>

              {!selectedRow ? (
                <div className="px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50 text-slate-400">
                  Pilih Akar Masalah terlebih dahulu untuk menampilkan pilihan inspirasi (kolom Y–AF).
                </div>
              ) : availableInspirasi.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {availableInspirasi.map((item, idx) => {
                      const checked = selectedInspirasi.includes(item);
                      return (
                        <label
                          key={`${idx}-${item}`}
                          className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border select-none cursor-pointer transition-colors ${
                            checked
                              ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950 font-medium'
                              : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100/70'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleInspirasi(item)}
                            className="sr-only"
                          />
                          <span
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </span>
                          <span className="leading-relaxed">
                            <span className="font-mono text-[11px] text-slate-400 mr-1.5 tabular-nums">
                              {idx + 1}.
                            </span>
                            {item}
                            {!checked && (
                              <span className="ml-1.5 text-[11px] font-semibold text-amber-700">
                                (Tidak dianggarkan)
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Item yang tidak dicentang otomatis masuk ke{' '}
                    <span className="font-semibold text-slate-700">baris di bawahnya</span> tanpa
                    mengulang nomor urut &amp; uraian Identifikasi–Kegiatan Benahi, dengan penomoran
                    item baru (1, 2, dst.) dan status{' '}
                    <span className="font-semibold text-amber-700">Tidak</span>.
                  </p>
                </div>
              ) : (
                <textarea
                  rows={2}
                  value={customBenahi}
                  onChange={(e) => setCustomBenahi(e.target.value)}
                  placeholder="Kolom Y–AF kosong. Ketik inspirasi pembenahan (atau kosongkan untuk memakai teks Kegiatan Benahi)..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Tindak Lanjut (Masuk ke RKT / RKAS)
              </label>
              <select
                required
                value={tindakLanjut}
                onChange={(e) => setTindakLanjut(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
              >
                <option value="">-- Pilih Status Tindak Lanjut --</option>
                <option value="Ya (Dianggarkan pada RKAS)">Ya (Dianggarkan pada RKAS)</option>
                <option value="Tidak">Tidak</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSyncRkjp}
                onChange={(e) => setAutoSyncRkjp(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                  autoSyncRkjp
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-white border-slate-300'
                }`}
              >
                {autoSyncRkjp && <Check className="w-3 h-3 stroke-[2.5]" />}
              </span>
              <span className="leading-relaxed text-slate-700">
                <span className="font-semibold text-emerald-950 block">
                  Otomatis isi sheet RKJP saat disimpan
                </span>
                <span className="text-[11px] text-slate-600">
                  Poin BENAHI yang dianggarkan ARKAS (Ya) otomatis masuk ke RKJP beserta Penjelasan
                  Implementasi lengkap, SNP, dan Kode. Yang tidak dianggarkan hanya disimpan di IRB.
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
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
          </form>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. MODAL PETA BENAHI (DARI IRB KE RKJP)
 * ============================================================================ */
interface PetaBenahiModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function matchRefItemFromText(inspirasi: string, snpRefList: SnpRefItem[]): SnpRefItem | null {
  return matchRefItemScored(inspirasi, snpRefList, 0.42).item;
}

function matchSnpFromRef(inspirasi: string, snpRefList: SnpRefItem[]): string {
  return matchRefItemFromText(inspirasi, snpRefList)?.snp || '-';
}

export const PetaBenahiModal: React.FC<PetaBenahiModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingIrb, setSyncingIrb] = useState(false);
  const [irbList, setIrbList] = useState<IrbRecordItem[]>([]);
  const [snpRefList, setSnpRefList] = useState<SnpRefItem[]>([]);
  const [lastEntry, setLastEntry] = useState<LastPetaBenahiEntry | null>(null);

  const [identifikasi, setIdentifikasi] = useState('');
  const [akarIdx, setAkarIdx] = useState('');
  const [kegiatanBenahi, setKegiatanBenahi] = useState('');
  const [inspirasi, setInspirasi] = useState('');
  const [penjelasanImplementasi, setPenjelasanImplementasi] = useState('');
  const [penjelasanMode, setPenjelasanMode] = useState<PenjelasanMode>('paragraf');
  const [penjelasanManual, setPenjelasanManual] = useState(false);
  const [snp, setSnp] = useState('');
  const [padanan, setPadanan] = useState('');
  const [membutuhkanBiaya, setMembutuhkanBiaya] = useState('');

  const lastEntryStorageKey = apiOptions?.forceDemo
    ? 'arb_peta_benahi_last_demo'
    : `arb_peta_benahi_last_${apiOptions?.gasApiUrl || 'default'}`;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setIdentifikasi('');
    setAkarIdx('');
    setKegiatanBenahi('');
    setInspirasi('');
    setPenjelasanImplementasi('');
    setPenjelasanManual(false);
    setSnp('');
    setPadanan('');
    setMembutuhkanBiaya('');

    callArbGasApi<
      | {
          irbList?: IrbRecordItem[];
          snpRefList?: SnpRefItem[];
          lastEntry?: LastPetaBenahiEntry | null;
        }
      | IrbRecordItem[]
    >('getIRBForPetaBenahi', {}, apiOptions)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.irbList || [];
        const refs = Array.isArray(res) ? [] : res?.snpRefList || [];
        setIrbList(list);
        setSnpRefList(refs);

        if (!Array.isArray(res) && res && 'lastEntry' in res) {
          if (res.lastEntry) {
            setLastEntry(res.lastEntry);
            try {
              localStorage.setItem(lastEntryStorageKey, JSON.stringify(res.lastEntry));
            } catch {
              // ignore storage errors
            }
          } else {
            setLastEntry(null);
            try {
              localStorage.removeItem(lastEntryStorageKey);
            } catch {
              // ignore storage errors
            }
          }
        } else {
          try {
            const raw = localStorage.getItem(lastEntryStorageKey);
            setLastEntry(raw ? (JSON.parse(raw) as LastPetaBenahiEntry) : null);
          } catch {
            setLastEntry(null);
          }
        }

        if (list.length === 0) {
          onNotify(
            'Belum ada data pada sheet IDENTIFIKASI RAPOR PENDIDIKAN. Isi IRB terlebih dahulu.',
            'info'
          );
        }
      })
      .catch((err) => {
        if (active) {
          onNotify(err instanceof Error ? err.message : 'Gagal memuat data Peta Benahi.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo, lastEntryStorageKey]);

  const uniqueIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    irbList.forEach((item) => {
      if (item.identifikasi && !seen.has(item.identifikasi)) {
        seen.add(item.identifikasi);
        out.push(item.identifikasi);
      }
    });
    return out;
  }, [irbList]);

  const matches = useMemo(
    () => irbList.filter((item) => item.identifikasi === identifikasi),
    [irbList, identifikasi]
  );

  const selectedIrb = useMemo(() => {
    if (akarIdx === '') return null;
    return matches[Number(akarIdx)] || null;
  }, [matches, akarIdx]);

  const applyAkarSelection = (row: IrbRecordItem | null, refs: SnpRefItem[]) => {
    setPenjelasanManual(false);
    if (!row) {
      setKegiatanBenahi('');
      setInspirasi('');
      setPenjelasanImplementasi('');
      setSnp('');
      setPadanan('');
      setMembutuhkanBiaya('');
      return;
    }
    setKegiatanBenahi(row.kegiatanBenahi || '');
    const tlLower = (row.tindakLanjut || '').toLowerCase();
    const butuhBiaya = !tlLower.startsWith('tidak') && tlLower.includes('dianggarkan');
    setMembutuhkanBiaya(butuhBiaya ? 'Ya' : 'Tidak');

    const padananList = row.padananRWList || [];
    const nextPadanan =
      padananList.length === 1 ? padananList[0] : padananList.length === 0 ? '-' : '';
    setPadanan(nextPadanan);

    const inspList = row.inspirasiList || [];
    if (inspList.length === 1) {
      setInspirasi(inspList[0]);
      const resolvedSnp =
        matchSnpFromRef(inspList[0], refs) ||
        (nextPadanan && nextPadanan !== '-' ? matchSnpFromRef(nextPadanan, refs) : '');
      setSnp(resolvedSnp === '-' && nextPadanan && nextPadanan !== '-' ? matchSnpFromRef(nextPadanan, refs) : resolvedSnp);
      if (inspList[0].toLowerCase().includes('(tidak dianggarkan)')) {
        setMembutuhkanBiaya('Tidak');
      }
    } else {
      setInspirasi('');
      setPenjelasanImplementasi('');
      setSnp(nextPadanan && nextPadanan !== '-' ? matchSnpFromRef(nextPadanan, refs) : '');
    }
  };

  const hasValidPenjelasanSeed = Boolean(
    inspirasi || (padanan && padanan !== '-' && !/^-?\s*\(tidak ada rincian/i.test(padanan))
  );

  useEffect(() => {
    if (penjelasanManual) return;
    if (!hasValidPenjelasanSeed) {
      setPenjelasanImplementasi('');
      return;
    }
    const generated = buildPenjelasanImplementasiKegiatan({
      identifikasi,
      akarMasalah: selectedIrb?.refleksi,
      kegiatanBenahi,
      inspirasi,
      inspirasiSpesifik: selectedIrb?.inspirasiSpesifik,
      padanan,
      snp,
      membutuhkanBiaya,
      mode: penjelasanMode,
    });
    setPenjelasanImplementasi(generated);
  }, [
    penjelasanManual,
    hasValidPenjelasanSeed,
    inspirasi,
    identifikasi,
    selectedIrb,
    kegiatanBenahi,
    padanan,
    snp,
    membutuhkanBiaya,
    penjelasanMode,
  ]);

  const handleRegeneratePenjelasan = (nextMode?: PenjelasanMode) => {
    const modeToUse = nextMode || penjelasanMode;
    if (nextMode) setPenjelasanMode(nextMode);
    setPenjelasanManual(false);
    if (!hasValidPenjelasanSeed) return;
    const generated = buildPenjelasanImplementasiKegiatan({
      identifikasi,
      akarMasalah: selectedIrb?.refleksi,
      kegiatanBenahi,
      inspirasi,
      inspirasiSpesifik: selectedIrb?.inspirasiSpesifik,
      padanan,
      snp,
      membutuhkanBiaya,
      mode: modeToUse,
    });
    setPenjelasanImplementasi(generated);
  };

  const handleIdChange = (val: string) => {
    setIdentifikasi(val);
    const next = irbList.filter((item) => item.identifikasi === val);
    if (next.length === 1) {
      setAkarIdx('0');
      applyAkarSelection(next[0], snpRefList);
    } else {
      setAkarIdx('');
      applyAkarSelection(null, snpRefList);
    }
  };

  const handleReuseLastPetaBenahi = () => {
    if (!lastEntry) return;
    const norm = (v?: string) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const targetId = norm(lastEntry.identifikasi);
    const targetAkar = norm(lastEntry.akarMasalah);
    const matchedId = uniqueIds.find((id) => norm(id) === targetId);
    if (!matchedId) {
      onNotify('Identifikasi terakhir tidak ditemukan di daftar IRB aktif.', 'error');
      return;
    }

    setIdentifikasi(matchedId);
    const nextMatches = irbList.filter((item) => item.identifikasi === matchedId);
    const matchedAkarIdx = nextMatches.findIndex((m) => norm(m.refleksi) === targetAkar);
    const pickedIdx = matchedAkarIdx !== -1 ? matchedAkarIdx : nextMatches.length === 1 ? 0 : -1;

    if (pickedIdx !== -1) {
      setAkarIdx(String(pickedIdx));
      applyAkarSelection(nextMatches[pickedIdx], snpRefList);
      if (lastEntry.kegiatanBenahi) {
        setKegiatanBenahi(lastEntry.kegiatanBenahi);
      }
      onNotify('Identifikasi & akar masalah terakhir diterapkan ke form.', 'info');
    } else {
      setAkarIdx('');
      applyAkarSelection(null, snpRefList);
      onNotify('Identifikasi terakhir dipilih. Silakan pilih Akar Masalah.', 'info');
    }
  };

  if (!isOpen) return null;

  const strongInspirasiRef = matchRefItemScored(inspirasi, snpRefList, 0.55);
  const inlineCodeFromText = `${padanan} ${inspirasi}`.match(/\b\d{2}\.\d{2}\.\d{2}\b/)?.[0] || '';
  const resolvedKodeKegiatan =
    (strongInspirasiRef.item?.kode && strongInspirasiRef.score >= 0.55
      ? strongInspirasiRef.item.kode
      : '') ||
    inlineCodeFromText ||
    matchRefItemFromText(inspirasi, snpRefList)?.kode ||
    matchRefItemFromText(padanan, snpRefList)?.kode ||
    '';

  const isTidakDianggarkanSelected =
    Boolean(selectedIrb) && membutuhkanBiaya.trim().toLowerCase() !== 'ya';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIrb) return;
    if (isTidakDianggarkanSelected) {
      onNotify(
        'Kegiatan yang tidak dianggarkan ARKAS ("Tidak") tidak perlu dimasukkan ke sheet RKJP.',
        'info'
      );
      return;
    }
    setSaving(true);
    try {
      const finalPenjelasan = String(penjelasanImplementasi || inspirasi || '').trim();
      await callArbGasApi(
        'savePetaBenahiToRKJP',
        {
          identifikasi,
          akarMasalah: selectedIrb.refleksi,
          kegiatanBenahi,
          snp,
          inspirasiText: inspirasi,
          penjelasanImplementasi: finalPenjelasan,
          membutuhkanBiaya,
          arkasText: padanan,
          kodeKegiatan: resolvedKodeKegiatan,
        },
        apiOptions
      );

      const savedSnapshot: LastPetaBenahiEntry = {
        identifikasi,
        akarMasalah: selectedIrb.refleksi,
        kegiatanBenahi,
        snp,
        inspirasiText: inspirasi,
        penjelasanImplementasi: finalPenjelasan,
        membutuhkanBiaya,
        arkasText: padanan,
        kodeKegiatan: resolvedKodeKegiatan,
      };
      setLastEntry(savedSnapshot);
      try {
        localStorage.setItem(lastEntryStorageKey, JSON.stringify(savedSnapshot));
      } catch {
        // ignore storage errors
      }

      onNotify('Data Peta Benahi berhasil disimpan ke sheet RKJP.', 'success');
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan Peta Benahi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAllFromIrb = async () => {
    setSyncingIrb(true);
    try {
      const res = await callArbGasApi<{
        totalCandidates?: number;
        addedCount?: number;
        skippedCount?: number;
        skippedNonBudgetCount?: number;
        overflowCount?: number;
      }>('syncIRBToRKJP', {}, apiOptions);
      const added = Number(res?.addedCount || 0);
      const skipped = Number(res?.skippedCount || 0);
      const nonBudget = Number(res?.skippedNonBudgetCount || 0);
      const overflow = Number(res?.overflowCount || 0);
      if (added > 0) {
        onNotify(
          `Berhasil mengisi otomatis ${added} kegiatan yang dianggarkan ke sheet RKJP${skipped > 0 ? ` (${skipped} sudah ada dilewati)` : ''}${nonBudget > 0 ? ` (${nonBudget} non-anggaran dilewati)` : ''}${overflow > 0 ? ` (${overflow} melewati batas tabel)` : ''}.`,
          'success'
        );
        onClose();
      } else if (skipped > 0) {
        onNotify(
          `Semua kegiatan IRB yang dianggarkan (${skipped} kegiatan) sudah tersedia di sheet RKJP.`,
          'info'
        );
      } else if (nonBudget > 0) {
        onNotify(
          'Semua poin di IRB saat ini berstatus tidak dianggarkan ARKAS sehingga tidak perlu masuk ke sheet RKJP.',
          'info'
        );
      } else {
        onNotify('Tidak ada poin kegiatan yang dianggarkan ARKAS untuk disinkronkan ke RKJP.', 'info');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyinkronkan IRB ke RKJP.',
        'error'
      );
    } finally {
      setSyncingIrb(false);
    }
  };

  const padananOptions = selectedIrb?.padananRWList || [];

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Peta Benahi (IRB ke RKJP)</h3>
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
            Memuat data dari Identifikasi Rapor Pendidikan...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-emerald-950">
                  Isi Otomatis dari Identifikasi Rapor (IRB)
                </p>
                <p className="text-[11px] text-emerald-800/80 leading-relaxed">
                  Tarik poin BENAHI yang dianggarkan ARKAS (Ya) dari IRB ke sheet RKJP (yang tidak
                  dianggarkan tidak dimasukkan).
                </p>
              </div>
              <button
                type="button"
                disabled={syncingIrb || irbList.length === 0}
                onClick={handleSyncAllFromIrb}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {syncingIrb ? 'Menyinkronkan...' : 'Isi Semua ke RKJP'}
              </button>
            </div>

            {lastEntry ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Terakhir Diinput
                    </span>
                    {lastEntry.kodeKegiatan && (
                      <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-100/80 border border-emerald-200 px-1.5 py-0.5 rounded tabular-nums">
                        {lastEntry.kodeKegiatan}
                      </span>
                    )}
                    {lastEntry.membutuhkanBiaya && (
                      <span className="text-[11px] font-medium text-slate-600">
                        · Biaya: {lastEntry.membutuhkanBiaya}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleReuseLastPetaBenahi}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Pakai Identifikasi Ini
                  </button>
                </div>

                <div className="space-y-0.5 text-[11px] leading-relaxed">
                  <p
                    className="text-slate-800 font-medium truncate"
                    title={`${lastEntry.identifikasi} — ${lastEntry.akarMasalah}`}
                  >
                    <span className="text-slate-500 font-normal">Identifikasi:</span>{' '}
                    {lastEntry.identifikasi}
                    {lastEntry.akarMasalah ? ` (${lastEntry.akarMasalah})` : ''}
                  </p>
                  <p
                    className="text-slate-600 truncate"
                    title={[lastEntry.inspirasiText, lastEntry.arkasText]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    <span className="text-slate-500">Inspirasi:</span>{' '}
                    {lastEntry.inspirasiText || lastEntry.kegiatanBenahi || '-'}
                    {lastEntry.snp && lastEntry.snp !== '-' ? ` · ${lastEntry.snp}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Belum ada riwayat input Peta Benahi. Data terakhir yang Anda simpan ke RKJP
                  akan tampil otomatis di sini.
                </span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                1. Identifikasi Masalah
              </label>
              <FullTextSelect
                required
                value={identifikasi}
                onChange={handleIdChange}
                placeholder="-- Pilih Indikator Hasil Identifikasi --"
                options={uniqueIds.map((id) => ({ value: id, label: id }))}
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                2. Refleksi / Akar Masalah
              </label>
              <FullTextSelect
                required
                value={akarIdx}
                onChange={(idx) => {
                  setAkarIdx(idx);
                  applyAkarSelection(idx !== '' ? matches[Number(idx)] : null, snpRefList);
                }}
                placeholder="-- Pilih Akar Masalah --"
                options={matches.map((m, idx) => {
                  const hasDuplicateRefleksi =
                    matches.filter((other) => other.refleksi === m.refleksi).length > 1;
                  const statusLower = (m.tindakLanjut || '').toLowerCase();
                  const statusLabel =
                    !statusLower.startsWith('tidak') && statusLower.includes('dianggarkan')
                      ? 'Dianggarkan'
                      : 'Tidak';
                  return {
                    value: String(idx),
                    label: hasDuplicateRefleksi
                      ? `${m.refleksi} (${statusLabel})`
                      : m.refleksi,
                  };
                })}
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                3. Kegiatan Benahi
              </label>
              <HoverFullTextPreview text={kegiatanBenahi}>
                <textarea
                  rows={2}
                  required
                  value={kegiatanBenahi}
                  onChange={(e) => setKegiatanBenahi(e.target.value)}
                  placeholder="Otomatis terisi dari sheet Identifikasi Rapor..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </HoverFullTextPreview>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                4. Informasi / Padanan ARKAS
              </label>
              <FullTextSelect
                required
                value={padanan}
                onChange={(val) => {
                  setPadanan(val);
                  if (!inspirasi) {
                    setSnp(val && val !== '-' ? matchSnpFromRef(val, snpRefList) : '');
                  }
                }}
                placeholder="-- Pilih Informasi / Padanan --"
                options={
                  padananOptions.length > 0
                    ? padananOptions.map((item) => ({ value: item, label: item }))
                    : [{ value: '-', label: '- (Tidak ada rincian padanan)' }]
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-semibold text-slate-700">
                  Penjelasan Implementasi Kegiatan (Kolom F RKJP)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRegeneratePenjelasan('paragraf')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
                      penjelasanMode === 'paragraf'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Paragraf
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRegeneratePenjelasan('terstruktur')}
                    className={`px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
                      penjelasanMode === 'terstruktur'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Poin Langkah
                  </button>
                  <button
                    type="button"
                    disabled={!hasValidPenjelasanSeed}
                    onClick={() => handleRegeneratePenjelasan()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-800 rounded cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-3 h-3" />
                    Buat Ulang Otomatis
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                required
                value={penjelasanImplementasi}
                onChange={(e) => {
                  setPenjelasanManual(true);
                  setPenjelasanImplementasi(e.target.value);
                }}
                placeholder="Pilih Informasi / Padanan ARKAS atau Inspirasi Kegiatan Pembenahan untuk membuat rincian implementasi kegiatan secara otomatis..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600 leading-relaxed"
              />
              <p className="text-[11px] text-slate-500">
                Terisi otomatis secara lebih lengkap dari Padanan ARKAS, Inspirasi, dan Rapor
                Pendidikan — dapat Anda sunting langsung sebelum disimpan.
              </p>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                5. Pilih Inspirasi Kegiatan Pembenahan
              </label>
              <FullTextSelect
                required
                value={inspirasi}
                onChange={(val) => {
                  setInspirasi(val);
                  setPenjelasanManual(false);
                  const fromInsp = matchSnpFromRef(val, snpRefList);
                  const fromPadanan =
                    padanan && padanan !== '-' ? matchSnpFromRef(padanan, snpRefList) : '-';
                  setSnp(fromInsp && fromInsp !== '-' ? fromInsp : fromPadanan);
                  const isTidakDianggarkan = val.toLowerCase().includes('(tidak dianggarkan)');
                  if (isTidakDianggarkan) {
                    setMembutuhkanBiaya('Tidak');
                  } else if (selectedIrb) {
                    const tlLower = (selectedIrb.tindakLanjut || '').toLowerCase();
                    const butuhBiaya =
                      !tlLower.startsWith('tidak') && tlLower.includes('dianggarkan');
                    setMembutuhkanBiaya(butuhBiaya ? 'Ya' : 'Tidak');
                  }
                }}
                placeholder="-- Pilih Salah Satu Inspirasi Kegiatan --"
                options={(selectedIrb?.inspirasiList || []).map((insp) => ({
                  value: insp,
                  label: insp,
                }))}
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                SNP (Standar Nasional Pendidikan)
              </label>
              <input
                type="text"
                readOnly
                value={snp}
                placeholder="Otomatis terisi saat kegiatan pembenahan dipilih..."
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 text-emerald-700 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                6. Membutuhkan Biaya?
              </label>
              <input
                type="text"
                readOnly
                value={membutuhkanBiaya || '-'}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-100 font-semibold text-slate-700"
              />
            </div>

            {isTidakDianggarkanSelected && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 leading-relaxed">
                Kegiatan ini berstatus <span className="font-bold">Tidak</span> dianggarkan pada
                ARKAS sehingga tidak perlu dimasukkan ke sheet RKJP.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || isTidakDianggarkanSelected}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. MODAL PENYUSUNAN LKA (LEMBAR KERJA ARKAS)
 * ============================================================================ */
interface PenyusunanLkaModalProps {
  isOpen: boolean;
  apiOptions?: ArbGasCallOptions;
  onClose: () => void;
  onSaved: (grafik?: ArbGrafikProporsi) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function enrichYafArkasOptions(
  rawOpts: SnpRefItem[] | undefined,
  kodeReferensiList: SnpRefItem[]
): SnpRefItem[] {
  if (!rawOpts || rawOpts.length === 0) return [];
  return rawOpts.map((opt) => {
    if (opt.kode && opt.program) return opt;
    const matched =
      kodeReferensiList.find((r) => r.uraian.toLowerCase() === opt.uraian.toLowerCase()) ||
      matchRefItemScored(opt.uraian, kodeReferensiList, 0.45).item;
    return {
      kode: opt.kode || matched?.kode || '',
      snp: opt.snp || matched?.snp || '',
      program: opt.program || matched?.program || '',
      uraian: opt.uraian,
    };
  });
}

export const PenyusunanLkaModal: React.FC<PenyusunanLkaModalProps> = ({
  isOpen,
  apiOptions,
  onClose,
  onSaved,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rkjpList, setRkjpList] = useState<RkjpItem[]>([]);
  const [uraianList, setUraianList] = useState<string[]>([]);
  const [kodeReferensiList, setKodeReferensiList] = useState<SnpRefItem[]>([]);
  const [lastEntry, setLastEntry] = useState<LastLkaEntry | null>(null);

  const [selectedIdx, setSelectedIdx] = useState('');
  const [penjelasan, setPenjelasan] = useState('');
  const [kegiatanArkas, setKegiatanArkas] = useState('');
  const [kodeKegiatan, setKodeKegiatan] = useState('');
  const [programArkas, setProgramArkas] = useState('');
  const [showAllKodeRef, setShowAllKodeRef] = useState(false);
  const [searchUraian, setSearchUraian] = useState('');
  const [uraianArkas, setUraianArkas] = useState('');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [jumlahBarang, setJumlahBarang] = useState('');
  const [satuanBarang, setSatuanBarang] = useState('');
  const [hargaSatuan, setHargaSatuan] = useState('');

  const lastEntryStorageKey = apiOptions?.forceDemo
    ? 'arb_lka_last_demo'
    : `arb_lka_last_${apiOptions?.gasApiUrl || 'default'}`;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setSelectedIdx('');
    setPenjelasan('');
    setKegiatanArkas('');
    setKodeKegiatan('');
    setProgramArkas('');
    setShowAllKodeRef(false);
    setSearchUraian('');
    setUraianArkas('');
    setSelectedMonths([]);
    setJumlahBarang('');
    setSatuanBarang('');
    setHargaSatuan('');

    callArbGasApi<{
      rkjpList?: RkjpItem[];
      uraianList?: string[];
      kodeReferensiList?: SnpRefItem[];
      lastEntry?: LastLkaEntry | null;
    }>('getDataForRKASForm', {}, apiOptions)
      .then((res) => {
        if (!active) return;
        setRkjpList(res?.rkjpList || []);
        setUraianList(res?.uraianList || []);
        setKodeReferensiList(res?.kodeReferensiList || []);

        if (res && 'lastEntry' in res) {
          if (res.lastEntry) {
            setLastEntry(res.lastEntry);
            try {
              localStorage.setItem(lastEntryStorageKey, JSON.stringify(res.lastEntry));
            } catch {
              // ignore storage errors
            }
          } else {
            setLastEntry(null);
            try {
              localStorage.removeItem(lastEntryStorageKey);
            } catch {
              // ignore storage errors
            }
          }
        } else {
          try {
            const raw = localStorage.getItem(lastEntryStorageKey);
            setLastEntry(raw ? (JSON.parse(raw) as LastLkaEntry) : null);
          } catch {
            setLastEntry(null);
          }
        }
      })
      .catch((err) => {
        if (active) {
          onNotify(err instanceof Error ? err.message : 'Gagal memuat data RKAS.', 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, apiOptions?.gasApiUrl, apiOptions?.forceDemo, lastEntryStorageKey]);

  const selectedItem = selectedIdx !== '' ? rkjpList[Number(selectedIdx)] || null : null;

  const activeYafOptions = useMemo(
    () => enrichYafArkasOptions(selectedItem?.arkasOptions, kodeReferensiList),
    [selectedItem, kodeReferensiList]
  );

  const activeArkasPool = useMemo(() => {
    if (!showAllKodeRef && activeYafOptions.length > 0) {
      return activeYafOptions;
    }
    return kodeReferensiList;
  }, [showAllKodeRef, activeYafOptions, kodeReferensiList]);

  const applyRkjpSelection = (idxStr: string) => {
    setSelectedIdx(idxStr);
    setShowAllKodeRef(false);
    const item = idxStr !== '' ? rkjpList[Number(idxStr)] || null : null;
    if (!item) {
      setPenjelasan('');
      setKegiatanArkas('');
      setKodeKegiatan('');
      setProgramArkas('');
      return;
    }

    const swOptions = (item.penjelasanOptions || [])
      .map((opt) => String(opt || '').trim())
      .filter(Boolean);
    const normOpt = (s?: string) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const fallbackPenj = String(item.penjelasan || '').trim();
    if (swOptions.length > 0) {
      const matchedSw = fallbackPenj
        ? swOptions.find((opt) => normOpt(opt) === normOpt(fallbackPenj)) ||
          swOptions.find(
            (opt) =>
              normOpt(opt).includes(normOpt(fallbackPenj)) ||
              normOpt(fallbackPenj).includes(normOpt(opt))
          )
        : undefined;
      if (matchedSw) {
        setPenjelasan(matchedSw);
      } else if (fallbackPenj) {
        setPenjelasan(fallbackPenj);
      } else if (swOptions.length === 1) {
        setPenjelasan(swOptions[0]);
      } else {
        setPenjelasan('');
      }
    } else {
      setPenjelasan(fallbackPenj);
    }

    const yafOpts = enrichYafArkasOptions(item.arkasOptions, kodeReferensiList);
    if (yafOpts.length > 0) {
      const targetArkas = extractShortArkasActivityTitle(item.kegiatanArkas) || item.kegiatanArkas;
      const exactYaf = yafOpts.find((o) => normOpt(o.uraian) === normOpt(targetArkas));
      const scoredYaf = targetArkas ? matchRefItemScored(targetArkas, yafOpts, 0.55).item : null;
      const byCodeYaf = item.kodeKegiatan
        ? yafOpts.find((o) => o.kode && o.kode.trim() === String(item.kodeKegiatan).trim()) || null
        : null;
      const pickedYaf = exactYaf || scoredYaf || byCodeYaf || yafOpts[0];
      setKegiatanArkas(pickedYaf.uraian);
      setKodeKegiatan(pickedYaf.kode || String(item.kodeKegiatan || '').trim());
      setProgramArkas(pickedYaf.program || item.programArkas || '');
      return;
    }

    const shortFromRkjp =
      extractShortArkasActivityTitle(item.kegiatanArkas) ||
      extractShortArkasActivityTitle(item.kegiatanBenahi);

    if (kodeReferensiList.length > 0) {
      const strongByArkas = matchRefItemScored(item.kegiatanArkas, kodeReferensiList, 0.45);
      const byCode = item.kodeKegiatan
        ? kodeReferensiList.find((r) => r.kode.trim() === String(item.kodeKegiatan).trim()) || null
        : null;
      const byPenj = matchRefItemScored(item.penjelasan, kodeReferensiList, 0.45);
      const chosenRef =
        (strongByArkas.item && strongByArkas.score >= 0.55 ? strongByArkas.item : null) ||
        strongByArkas.item ||
        byPenj.item ||
        byCode;

      if (chosenRef) {
        setKegiatanArkas(chosenRef.uraian);
        setKodeKegiatan(chosenRef.kode);
        setProgramArkas(chosenRef.program || item.programArkas || '');
        return;
      }
    }

    setKegiatanArkas(shortFromRkjp || item.kegiatanArkas || '');
    setKodeKegiatan(String(item.kodeKegiatan || '').trim());
    setProgramArkas(String(item.programArkas || '').trim());
  };

  const handlePenjelasanSelect = (val: string) => {
    setPenjelasan(val);
    if (!val) return;
    if (!kegiatanArkas) {
      const yafOpts = enrichYafArkasOptions(selectedItem?.arkasOptions, kodeReferensiList);
      const pool = yafOpts.length > 0 ? yafOpts : kodeReferensiList;
      if (pool.length > 0) {
        const matched = matchRefItemScored(val, pool, 0.55).item;
        if (matched) {
          setKegiatanArkas(matched.uraian);
          setKodeKegiatan(matched.kode || '');
          setProgramArkas(matched.program || '');
        }
      }
    }
  };

  const handleKegiatanArkasSelect = (val: string) => {
    setKegiatanArkas(val);
    if (!val) {
      setKodeKegiatan('');
      setProgramArkas('');
      return;
    }
    const normOpt = (s?: string) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const yafOpts = enrichYafArkasOptions(selectedItem?.arkasOptions, kodeReferensiList);
    const exactYaf = yafOpts.find((r) => normOpt(r.uraian) === normOpt(val));
    const exactRef = kodeReferensiList.find((r) => normOpt(r.uraian) === normOpt(val));
    if (exactYaf && exactYaf.kode) {
      setKodeKegiatan(exactYaf.kode);
      setProgramArkas(exactYaf.program || exactRef?.program || '');
      return;
    }
    if (exactRef) {
      setKodeKegiatan(exactRef.kode);
      setProgramArkas(exactRef.program || '');
      return;
    }
    const fuzzy = matchRefItemScored(val, kodeReferensiList, 0.55).item;
    if (fuzzy) {
      setKodeKegiatan(fuzzy.kode);
      setProgramArkas(fuzzy.program || '');
    } else if (exactYaf) {
      setKodeKegiatan(exactYaf.kode || '');
      setProgramArkas(exactYaf.program || '');
    } else {
      setKodeKegiatan('');
      setProgramArkas('');
    }
  };

  const filteredUraian = useMemo(() => {
    const q = searchUraian.trim().toLowerCase();
    if (!q) return uraianList;
    return uraianList.filter((u) => u.toLowerCase().includes(q));
  }, [uraianList, searchUraian]);

  const orderedSelectedMonths = useMemo(
    () => MONTHS.filter((m) => selectedMonths.includes(m)),
    [selectedMonths]
  );

  const toggleMonth = (monthName: string) => {
    setSelectedMonths((prev) => {
      const exists = prev.includes(monthName);
      const next = exists ? prev.filter((m) => m !== monthName) : [...prev, monthName];
      return MONTHS.filter((m) => next.includes(m));
    });
  };

  const totalPerBulan =
    (parseFloat(jumlahBarang) || 0) * (parseFloat(hargaSatuan) || 0);
  const totalSemuaBulan = totalPerBulan * orderedSelectedMonths.length;

  const lastEntryMonthsSummary = useMemo(() => {
    if (!lastEntry) return '';
    const list =
      Array.isArray(lastEntry.bulanList) && lastEntry.bulanList.length > 0
        ? MONTHS.filter((m) => lastEntry.bulanList!.includes(m)).length > 0
          ? MONTHS.filter((m) => lastEntry.bulanList!.includes(m))
          : lastEntry.bulanList
        : lastEntry.bulan
          ? [lastEntry.bulan]
          : [];
    if (list.length === 0) return '';
    if (list.length === 1) return list[0];
    if (list.length === 12) return '12 Bulan (Jan–Des)';
    const indices = list.map((m) => MONTHS.indexOf(m)).filter((idx) => idx !== -1);
    const isContiguous =
      indices.length === list.length &&
      indices.every((val, i) => i === 0 || val === indices[i - 1] + 1);
    if (isContiguous) {
      return `${list[0]}–${list[list.length - 1]} (${list.length} bln)`;
    }
    if (list.length <= 2) return list.join(', ');
    return `${list.slice(0, 2).join(', ')} (+${list.length - 2} bln)`;
  }, [lastEntry]);

  const lastEntryTotalLabel = useMemo(() => {
    if (!lastEntry || lastEntry.totalHarga === undefined || lastEntry.totalHarga === null) return '';
    if (typeof lastEntry.totalHarga === 'number') {
      return `Rp ${lastEntry.totalHarga.toLocaleString('id-ID')}`;
    }
    const raw = String(lastEntry.totalHarga).trim();
    if (!raw) return '';
    const numeric = Number(raw.replace(/[^\d.-]/g, ''));
    if (!Number.isNaN(numeric) && /^\d+([.,]\d+)?$/.test(raw)) {
      return `Rp ${numeric.toLocaleString('id-ID')}`;
    }
    return raw.toLowerCase().startsWith('rp') ? raw : `Rp ${raw}`;
  }, [lastEntry]);

  const handleReuseLastActivity = () => {
    if (!lastEntry) return;
    const norm = (v?: string) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const targetBenahi = norm(lastEntry.kegiatanBenahi);
    const targetArkas = norm(extractShortArkasActivityTitle(lastEntry.kegiatanArkas) || lastEntry.kegiatanArkas);
    const targetKode = norm(lastEntry.kodeKegiatan);

    let matchIdx = rkjpList.findIndex(
      (item) =>
        norm(item.kegiatanBenahi) === targetBenahi &&
        ((targetArkas && norm(extractShortArkasActivityTitle(item.kegiatanArkas) || item.kegiatanArkas) === targetArkas) ||
          (targetKode && norm(item.kodeKegiatan) === targetKode))
    );
    if (matchIdx === -1) {
      matchIdx = rkjpList.findIndex((item) => norm(item.kegiatanBenahi) === targetBenahi);
    }

    if (matchIdx !== -1) {
      applyRkjpSelection(String(matchIdx));
      if (lastEntry.penjelasan) {
        setPenjelasan(String(lastEntry.penjelasan).trim());
      }
      if (lastEntry.kegiatanArkas) {
        const cleanLastArkas = extractShortArkasActivityTitle(lastEntry.kegiatanArkas) || lastEntry.kegiatanArkas;
        const targetItem = rkjpList[matchIdx];
        const yafPool = enrichYafArkasOptions(targetItem?.arkasOptions, kodeReferensiList);
        const exactYaf = yafPool.find((r) => norm(r.uraian) === norm(cleanLastArkas));
        const exactRef = kodeReferensiList.find((r) => norm(r.uraian) === norm(cleanLastArkas));
        const byCodeYaf = targetKode ? yafPool.find((r) => norm(r.kode) === targetKode) : undefined;
        const byCodeRef = targetKode ? kodeReferensiList.find((r) => norm(r.kode) === targetKode) : undefined;
        const matchedYaf = exactYaf || matchRefItemScored(cleanLastArkas, yafPool, 0.55).item || byCodeYaf;
        const matchedRef =
          matchedYaf ||
          exactRef ||
          matchRefItemScored(cleanLastArkas, kodeReferensiList, 0.55).item ||
          byCodeRef;

        if (!matchedYaf && matchedRef) {
          setShowAllKodeRef(true);
        }
        if (matchedRef) {
          setKegiatanArkas(matchedRef.uraian);
          setKodeKegiatan(matchedRef.kode || String(lastEntry.kodeKegiatan || '').trim());
          setProgramArkas(matchedRef.program || '');
        } else {
          setKegiatanArkas(cleanLastArkas);
          if (lastEntry.kodeKegiatan) {
            setKodeKegiatan(String(lastEntry.kodeKegiatan).trim());
          }
        }
      }
      onNotify(
        `Kegiatan terakhir${lastEntry.kodeKegiatan ? ` (${lastEntry.kodeKegiatan})` : ''} dipilih kembali.`,
        'info'
      );
    } else {
      onNotify('Kegiatan terakhir tidak ditemukan di daftar RKJP aktif.', 'error');
    }
  };

  if (!isOpen) return null;

  const penjelasanDropdownOptions = (() => {
    const swOpts = (selectedItem?.penjelasanOptions || [])
      .map((opt) => String(opt || '').trim())
      .filter(Boolean);
    const out: string[] = [...swOpts];
    const fallbackPenj = String(selectedItem?.penjelasan || '').trim();
    if (out.length === 0 && fallbackPenj) {
      out.push(fallbackPenj);
    }
    const curPenj = String(penjelasan || '').trim();
    if (curPenj && !out.some((o) => o.toLowerCase() === curPenj.toLowerCase())) {
      out.unshift(curPenj);
    }
    return out;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      onNotify('Pilih Kegiatan Benahi terlebih dahulu.', 'error');
      return;
    }

    const shortKegiatanArkas =
      extractShortArkasActivityTitle(kegiatanArkas || selectedItem.kegiatanArkas) ||
      extractShortArkasActivityTitle(selectedItem.kegiatanBenahi);
    if (activeArkasPool.length > 0 && !String(kegiatanArkas || '').trim()) {
      onNotify('Pilih Kegiatan ARKAS terlebih dahulu.', 'error');
      return;
    }

    const finalPenjelasan = String(penjelasan || selectedItem.penjelasan || '').trim();
    if (penjelasanDropdownOptions.length > 0 && !finalPenjelasan) {
      onNotify('Pilih Penjelasan Implementasi Kegiatan terlebih dahulu.', 'error');
      return;
    }

    const finalUraianArkas = String(uraianArkas || '').trim();
    if (!finalUraianArkas) {
      onNotify('Pilih Uraian Kegiatan ARKAS terlebih dahulu.', 'error');
      return;
    }

    if (orderedSelectedMonths.length === 0) {
      onNotify('Pilih minimal 1 bulan pada Bulan Dianggarkan.', 'error');
      return;
    }

    const numJumlah = Number(jumlahBarang);
    if (!jumlahBarang || Number.isNaN(numJumlah) || numJumlah <= 0) {
      onNotify('Masukkan Jumlah Barang/Jasa minimal 1.', 'error');
      return;
    }

    const cleanSatuan = String(satuanBarang || '').trim();
    if (!cleanSatuan) {
      onNotify('Masukkan Satuan Barang (contoh: rim, buah, paket).', 'error');
      return;
    }

    const numHarga = Number(hargaSatuan);
    if (hargaSatuan === '' || Number.isNaN(numHarga) || numHarga < 0) {
      onNotify('Masukkan Harga Satuan yang valid (minimal 0).', 'error');
      return;
    }

    const finalKodeKegiatan = String(kodeKegiatan || selectedItem.kodeKegiatan || '').trim();

    setSaving(true);
    try {
      const basePayload = {
        kegiatanBenahi: selectedItem.kegiatanBenahi,
        penjelasan: finalPenjelasan,
        kegiatanArkas: shortKegiatanArkas,
        uraianArkas: finalUraianArkas,
        kodeKegiatan: finalKodeKegiatan,
        jumlahBarang: numJumlah,
        satuanBarang: cleanSatuan,
        hargaSatuan: numHarga,
        totalHarga: totalPerBulan,
      };

      const res = await callArbGasApi<{
        status?: string;
        savedCount?: number;
        lastEntry?: LastLkaEntry;
        grafik?: ArbGrafikProporsi;
      }>(
        'saveLembarRKAS',
        {
          ...basePayload,
          bulan: orderedSelectedMonths[0],
          bulanList: orderedSelectedMonths,
        },
        apiOptions
      );

      let latestGrafik = res?.grafik;

      // Backward compatibility untuk GAS sekolah versi lama yang hanya menyimpan 1 bulan per request
      if (orderedSelectedMonths.length > 1 && !res?.savedCount) {
        for (let i = 1; i < orderedSelectedMonths.length; i++) {
          const nextRes = await callArbGasApi<{
            status?: string;
            grafik?: ArbGrafikProporsi;
          }>(
            'saveLembarRKAS',
            {
              ...basePayload,
              bulan: orderedSelectedMonths[i],
              bulanList: [orderedSelectedMonths[i]],
            },
            apiOptions
          );
          if (nextRes?.grafik) {
            latestGrafik = nextRes.grafik;
          }
        }
      }

      const savedSnapshot: LastLkaEntry = res?.lastEntry || {
        kodeKegiatan: finalKodeKegiatan,
        kegiatanBenahi: selectedItem.kegiatanBenahi,
        penjelasan: finalPenjelasan,
        kegiatanArkas: shortKegiatanArkas,
        uraianArkas,
        bulan: orderedSelectedMonths[orderedSelectedMonths.length - 1],
        bulanList: orderedSelectedMonths,
        jumlahBarang,
        satuanBarang,
        hargaSatuan,
        totalHarga: totalPerBulan,
      };
      setLastEntry(savedSnapshot);
      try {
        localStorage.setItem(lastEntryStorageKey, JSON.stringify(savedSnapshot));
      } catch {
        // ignore storage errors
      }

      onNotify(
        orderedSelectedMonths.length === 1
          ? `Data Lembar Kerja ARKAS bulan ${orderedSelectedMonths[0]} berhasil disimpan.`
          : `Berhasil menyimpan ${orderedSelectedMonths.length} bulan (${orderedSelectedMonths.join(', ')}).`,
        'success'
      );
      onSaved(latestGrafik);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan LKA.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">Input Lembar Kerja ARKAS (LKA)</h3>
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
            Memuat data RKJP &amp; referensi uraian ARKAS...
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-3 text-xs">
            {lastEntry ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      Terakhir Diinput
                    </span>
                    <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-100/80 border border-emerald-200 px-1.5 py-0.5 rounded tabular-nums">
                      {String(lastEntry.kodeKegiatan || '').trim() || '-'}
                    </span>
                    {lastEntryMonthsSummary && (
                      <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                        · {lastEntryMonthsSummary}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleReuseLastActivity}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Pakai Kegiatan Ini
                  </button>
                </div>

                <div className="space-y-0.5 text-[11px] leading-relaxed">
                  <p
                    className="text-slate-800 font-medium truncate"
                    title={lastEntry.kegiatanBenahi}
                  >
                    <span className="text-slate-500 font-normal">Kegiatan:</span>{' '}
                    {lastEntry.kegiatanBenahi}
                  </p>
                  <p
                    className="text-slate-600 truncate"
                    title={
                      [lastEntry.kegiatanArkas, lastEntry.uraianArkas].filter(Boolean).join(' — ')
                    }
                  >
                    <span className="text-slate-500">Uraian:</span>{' '}
                    {lastEntry.uraianArkas || lastEntry.kegiatanArkas || '-'}
                    {(lastEntry.jumlahBarang || lastEntryTotalLabel) && (
                      <span className="text-slate-500 font-mono tabular-nums">
                        {' '}
                        ({[
                          lastEntry.jumlahBarang
                            ? `${lastEntry.jumlahBarang} ${lastEntry.satuanBarang || ''}`.trim()
                            : '',
                          lastEntryTotalLabel,
                        ]
                          .filter(Boolean)
                          .join(' · ')})
                      </span>
                    )}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-3 py-2 text-[11px] text-slate-500 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  Belum ada riwayat input LKA. Kode dan kegiatan terakhir akan tampil otomatis di
                  sini setelah Anda menyimpan.
                </span>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Kegiatan Benahi</label>
              <FullTextSelect
                required
                value={selectedIdx}
                onChange={applyRkjpSelection}
                placeholder="-- Pilih Kegiatan Benahi --"
                options={rkjpList.map((item, idx) => ({
                  value: String(idx),
                  label: item.kegiatanBenahi,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <label className="block font-semibold text-slate-700 mb-1">
                  Program ARKAS (Kode)
                </label>
                <input
                  type="text"
                  readOnly
                  value={
                    String(
                      kodeKegiatan ||
                        (kegiatanArkas || activeYafOptions.length === 0
                          ? selectedItem?.kodeKegiatan || ''
                          : '')
                    ).trim() || '-'
                  }
                  className="w-full px-3 py-2 border border-emerald-200 rounded-xl bg-emerald-50/60 font-mono font-bold text-emerald-800 tabular-nums"
                />
                {programArkas && (
                  <p className="text-[11px] text-slate-500 mt-1 truncate" title={programArkas}>
                    {programArkas}
                  </p>
                )}
              </div>
              <div className="sm:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                  <label className="font-semibold text-slate-700">
                    {activeYafOptions.length > 0 && !showAllKodeRef
                      ? 'Kegiatan ARKAS (Dari RKJP)'
                      : 'Kegiatan ARKAS (Kode Referensi)'}
                  </label>
                  {activeYafOptions.length > 0 && kodeReferensiList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllKodeRef((prev) => !prev)}
                      className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 cursor-pointer"
                    >
                      {showAllKodeRef ? 'Dari RKJP' : 'Semua Kode Referensi'}
                    </button>
                  )}
                </div>
                {activeArkasPool.length > 0 ? (
                  <FullTextSelect
                    required
                    value={kegiatanArkas}
                    onChange={handleKegiatanArkasSelect}
                    placeholder={
                      activeYafOptions.length > 0 && !showAllKodeRef
                        ? '-- Pilih Kegiatan ARKAS (Dari RKJP) --'
                        : '-- Pilih Padanan Kegiatan ARKAS --'
                    }
                    options={(() => {
                      const isRkjpMode = activeYafOptions.length > 0 && !showAllKodeRef;
                      const baseOpts = activeArkasPool.map((ref) => ({
                        value: ref.uraian,
                        label: !isRkjpMode && ref.kode ? `[${ref.kode}] ${ref.uraian}` : ref.uraian,
                      }));
                      if (
                        kegiatanArkas &&
                        !baseOpts.some((o) => o.value === kegiatanArkas)
                      ) {
                        return [
                          {
                            value: kegiatanArkas,
                            label:
                              !isRkjpMode && kodeKegiatan
                                ? `[${kodeKegiatan}] ${kegiatanArkas}`
                                : kegiatanArkas,
                          },
                          ...baseOpts,
                        ];
                      }
                      return baseOpts;
                    })()}
                  />
                ) : (
                  <HoverFullTextPreview text={kegiatanArkas}>
                    <input
                      type="text"
                      readOnly
                      value={kegiatanArkas}
                      placeholder={
                        selectedItem
                          ? 'Otomatis terisi saat Kegiatan Benahi dipilih'
                          : 'Pilih Kegiatan Benahi terlebih dahulu...'
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 text-slate-700"
                    />
                  </HoverFullTextPreview>
                )}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Penjelasan Implementasi Kegiatan
              </label>
              <FullTextSelect
                required={!selectedItem || penjelasanDropdownOptions.length > 0}
                value={penjelasan}
                onChange={handlePenjelasanSelect}
                placeholder={
                  selectedItem
                    ? '-- Pilih Penjelasan Implementasi (Kolom S–W) --'
                    : 'Pilih Kegiatan Benahi terlebih dahulu...'
                }
                options={penjelasanDropdownOptions.map((opt) => ({
                  value: opt,
                  label: opt,
                }))}
              />
              {penjelasan && (
                <HoverFullTextPreview text={penjelasan}>
                  <p className="mt-1.5 text-[11px] text-slate-600 leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 line-clamp-3">
                    {penjelasan}
                  </p>
                </HoverFullTextPreview>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Uraian Kegiatan ARKAS
              </label>
              <div className="relative mb-1.5">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchUraian}
                  onChange={(e) => {
                    const q = e.target.value;
                    setSearchUraian(q);
                    const nextFiltered = uraianList.filter((u) =>
                      u.toLowerCase().includes(q.trim().toLowerCase())
                    );
                    if (q.trim() && nextFiltered.length === 1) {
                      setUraianArkas(nextFiltered[0]);
                    }
                  }}
                  placeholder="Ketik kata kunci uraian barang/jasa..."
                  className="w-full pl-8 pr-8 py-2 border border-slate-200 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
                />
                {searchUraian && (
                  <button
                    type="button"
                    onClick={() => setSearchUraian('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <FullTextSelect
                required
                value={uraianArkas}
                onChange={setUraianArkas}
                placeholder="-- Pilih Uraian Kegiatan ARKAS --"
                options={filteredUraian.map((u) => ({ value: u, label: u }))}
              />
              {searchUraian.trim() !== '' && (
                <p className="text-[11px] text-slate-500 mt-1 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  <span>
                    {filteredUraian.length > 0
                      ? `Ditemukan ${filteredUraian.length} uraian cocok.`
                      : 'Tidak ada uraian yang cocok.'}
                  </span>
                </p>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="font-semibold text-slate-700">
                  Bulan Dianggarkan{' '}
                  <span className="font-normal text-slate-500 tabular-nums">
                    ({orderedSelectedMonths.length > 0
                      ? `${orderedSelectedMonths.length} bulan dipilih`
                      : 'centang 1–12 bulan'})
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedMonths([...MONTHS])}
                    className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Semua (12)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMonths(MONTHS.slice(0, 6))}
                    className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Tahap 1 (Jan–Jun)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMonths(MONTHS.slice(6, 12))}
                    className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-800 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Tahap 2 (Jul–Des)
                  </button>
                  {orderedSelectedMonths.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedMonths([])}
                      className="px-2 py-1 text-[11px] font-medium border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-500 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {MONTHS.map((m) => {
                  const checked = selectedMonths.includes(m);
                  return (
                    <label
                      key={m}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border select-none cursor-pointer transition-colors ${
                        checked
                          ? 'border-emerald-600 bg-emerald-50/70 text-emerald-900 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleMonth(m)}
                        className="sr-only"
                      />
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </span>
                      <span className="truncate">{m}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jumlah Barang/Jasa
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={jumlahBarang}
                  onChange={(e) => setJumlahBarang(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Satuan Barang</label>
                <input
                  type="text"
                  required
                  value={satuanBarang}
                  onChange={(e) => setSatuanBarang(e.target.value)}
                  placeholder="Contoh: rim, buah"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Harga Satuan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={hargaSatuan}
                  onChange={(e) => setHargaSatuan(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {orderedSelectedMonths.length > 1 ? 'Total per Bulan (Rp)' : 'Total (Rp)'}
                </label>
                <input
                  type="text"
                  readOnly
                  value={`Rp ${totalPerBulan.toLocaleString('id-ID')}`}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-mono font-bold text-emerald-700 tabular-nums"
                />
                {orderedSelectedMonths.length > 1 && (
                  <p className="text-[11px] text-emerald-800 font-mono font-bold tabular-nums mt-1">
                    Total {orderedSelectedMonths.length} Bulan: Rp{' '}
                    {totalSemuaBulan.toLocaleString('id-ID')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {saving
                  ? 'Menyimpan...'
                  : orderedSelectedMonths.length > 1
                    ? `Simpan (${orderedSelectedMonths.length} Bulan)`
                    : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
