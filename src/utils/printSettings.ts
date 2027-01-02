import { PrintPageSettings, PrintPaperSize } from '../types/bosmart';

export const SA_CONFIG_STORAGE_KEY = 'bosmart_superadmin_config';

export const PAPER_SIZE_OPTIONS: Array<{
  value: PrintPaperSize;
  label: string;
  shortLabel: string;
  portraitWidthMm: number;
  portraitHeightMm: number;
}> = [
  { value: 'A4', label: 'A4 (210 × 297 mm)', shortLabel: 'A4', portraitWidthMm: 210, portraitHeightMm: 297 },
  { value: 'F4', label: 'F4 / Folio (215 × 330 mm)', shortLabel: 'F4 / Folio', portraitWidthMm: 215, portraitHeightMm: 330 },
  { value: 'Letter', label: 'Letter (215,9 × 279,4 mm)', shortLabel: 'Letter', portraitWidthMm: 215.9, portraitHeightMm: 279.4 },
  { value: 'Legal', label: 'Legal (215,9 × 355,6 mm)', shortLabel: 'Legal', portraitWidthMm: 215.9, portraitHeightMm: 355.6 },
];

export const DEFAULT_PRINT_PAGE_SETTINGS: PrintPageSettings = {
  enabled: false,
  paperSize: 'A4',
  marginTopMm: 12,
  marginRightMm: 15,
  marginBottomMm: 12,
  marginLeftMm: 15,
};

export function clampMarginMm(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(50, Math.round(num * 10) / 10));
}

export function normalizePrintPaperSize(value: unknown): PrintPaperSize {
  const upper = String(value || '').trim().toUpperCase();
  if (upper === 'F4' || upper === 'FOLIO') return 'F4';
  if (upper === 'LETTER') return 'Letter';
  if (upper === 'LEGAL') return 'Legal';
  return 'A4';
}

export function normalizePrintPageSettings(raw?: Partial<PrintPageSettings> | null): PrintPageSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PRINT_PAGE_SETTINGS };
  }
  return {
    enabled: Boolean(raw.enabled),
    paperSize: normalizePrintPaperSize(raw.paperSize),
    marginTopMm: clampMarginMm(raw.marginTopMm, DEFAULT_PRINT_PAGE_SETTINGS.marginTopMm),
    marginRightMm: clampMarginMm(raw.marginRightMm, DEFAULT_PRINT_PAGE_SETTINGS.marginRightMm),
    marginBottomMm: clampMarginMm(raw.marginBottomMm, DEFAULT_PRINT_PAGE_SETTINGS.marginBottomMm),
    marginLeftMm: clampMarginMm(raw.marginLeftMm, DEFAULT_PRINT_PAGE_SETTINGS.marginLeftMm),
  };
}

export function getPaperDimensions(
  paperSize: PrintPaperSize,
  orientation: 'portrait' | 'landscape'
): { widthMm: number; heightMm: number; cssSize: string } {
  const spec =
    PAPER_SIZE_OPTIONS.find((opt) => opt.value === paperSize) || PAPER_SIZE_OPTIONS[0];
  const widthMm = orientation === 'landscape' ? spec.portraitHeightMm : spec.portraitWidthMm;
  const heightMm = orientation === 'landscape' ? spec.portraitWidthMm : spec.portraitHeightMm;
  return {
    widthMm,
    heightMm,
    cssSize: `${widthMm}mm ${heightMm}mm`,
  };
}

export function getGlobalPrintPageSettings(): PrintPageSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PRINT_PAGE_SETTINGS };
    const raw = localStorage.getItem(SA_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PRINT_PAGE_SETTINGS };
    const parsed = JSON.parse(raw) as { printSettings?: Partial<PrintPageSettings> };
    return normalizePrintPageSettings(parsed?.printSettings);
  } catch {
    return { ...DEFAULT_PRINT_PAGE_SETTINGS };
  }
}

/**
 * Menerapkan pengaturan ukuran kertas & margin global dari Super Admin
 * ke seluruh aturan @page di dalam dokumen HTML cetak BOSMART.
 * Orientasi asli dokumen (portrait / landscape) otomatis dipertahankan.
 */
export function applyGlobalPrintPageSettings(
  htmlContent: string,
  settingsOverride?: PrintPageSettings
): string {
  const settings = normalizePrintPageSettings(settingsOverride ?? getGlobalPrintPageSettings());
  if (!settings.enabled || !htmlContent) return htmlContent;

  const marginCss = `${settings.marginTopMm}mm ${settings.marginRightMm}mm ${settings.marginBottomMm}mm ${settings.marginLeftMm}mm`;

  const namedOrientations = new Map<string, 'portrait' | 'landscape'>();
  let defaultOrientation: 'portrait' | 'landscape' = 'portrait';

  const rewritten = htmlContent.replace(
    /@page(\s+[a-zA-Z0-9_-]+)?\s*\{([^}]*)\}/gi,
    (fullMatch, rawName: string | undefined, body: string) => {
      const pageName = (rawName || '').trim();
      if (pageName && pageName.toLowerCase().startsWith('wordsection')) {
        return fullMatch;
      }

      const orientation: 'portrait' | 'landscape' = /landscape/i.test(body)
        ? 'landscape'
        : 'portrait';
      const dims = getPaperDimensions(settings.paperSize, orientation);

      if (pageName) {
        namedOrientations.set(pageName, orientation);
      } else {
        defaultOrientation = orientation;
      }

      // Remove existing size/margin declarations inside this @page rule so global rules take precedence cleanly
      const cleanedBody = body
        .replace(/\bsize\s*:[^;]+;?/gi, '')
        .replace(/\bmargin(?:-(?:top|right|bottom|left))?\s*:[^;]+;?/gi, '')
        .trim();

      const extra = cleanedBody ? ` ${cleanedBody}` : '';
      return `@page${pageName ? ` ${pageName}` : ''} { size: ${dims.cssSize}; margin: ${marginCss};${extra} }`;
    }
  );

  // Append explicit override block inside </head> to guarantee Chrome/Edge respects custom F4/Letter/Legal & margins
  const defaultDims = getPaperDimensions(settings.paperSize, defaultOrientation);
  const rules: string[] = [
    `@page { size: ${defaultDims.cssSize}; margin: ${marginCss}; }`,
  ];
  namedOrientations.forEach((orientation, name) => {
    const dims = getPaperDimensions(settings.paperSize, orientation);
    rules.push(`@page ${name} { size: ${dims.cssSize}; margin: ${marginCss}; }`);
  });

  const overrideStyle = `<style id="bosmart-global-page-settings">@media print { ${rules.join(' ')} }</style>`;
  if (rewritten.includes('</head>')) {
    return rewritten.replace('</head>', `${overrideStyle}</head>`);
  }
  return `${overrideStyle}${rewritten}`;
}
