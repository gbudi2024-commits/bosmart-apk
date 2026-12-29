import { SignaturesConfig, SignatureScales } from '../types/bosmart';

export const DEFAULT_SIGNATURE_SCALE = 100;
export const MIN_SIGNATURE_SCALE = 50;
export const MAX_SIGNATURE_SCALE = 250;

export const DEFAULT_SIGNATURE_SCALES: SignatureScales = {
  kepsek: DEFAULT_SIGNATURE_SCALE,
  bendahara: DEFAULT_SIGNATURE_SCALE,
  pbj: DEFAULT_SIGNATURE_SCALE,
  owner: DEFAULT_SIGNATURE_SCALE,
};

export const EMPTY_SIGNATURES: SignaturesConfig = {
  kepsek: '',
  bendahara: '',
  pbj: '',
  owner: '',
  scales: { ...DEFAULT_SIGNATURE_SCALES },
};

const STORAGE_PREFIX = 'bosmart_ttd_';
const SAFE_IMG_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function clampSignatureScale(value?: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SIGNATURE_SCALE;
  return Math.max(MIN_SIGNATURE_SCALE, Math.min(MAX_SIGNATURE_SCALE, Math.round(num)));
}

export function getSignatureScale(
  signatures: Partial<SignaturesConfig> | undefined,
  role: keyof SignatureScales
): number {
  return clampSignatureScale(signatures?.scales?.[role]);
}

export function getSignatureStorageKey(schoolId?: string): string {
  const key = String(schoolId || 'DEFAULT').trim().toUpperCase() || 'DEFAULT';
  return `${STORAGE_PREFIX}${key}`;
}

export function isValidSignatureDataUrl(value?: string): value is string {
  if (!value || typeof value !== 'string') return false;
  return SAFE_IMG_DATA_URL_RE.test(value.trim());
}

export function loadSignatures(schoolId?: string): SignaturesConfig {
  try {
    const raw = localStorage.getItem(getSignatureStorageKey(schoolId));
    if (!raw) {
      return {
        kepsek: '',
        bendahara: '',
        pbj: '',
        owner: '',
        scales: { ...DEFAULT_SIGNATURE_SCALES },
      };
    }
    const parsed = JSON.parse(raw) as Partial<SignaturesConfig>;
    return {
      kepsek: isValidSignatureDataUrl(parsed.kepsek) ? parsed.kepsek : '',
      bendahara: isValidSignatureDataUrl(parsed.bendahara) ? parsed.bendahara : '',
      pbj: isValidSignatureDataUrl(parsed.pbj) ? parsed.pbj : '',
      owner: isValidSignatureDataUrl(parsed.owner) ? parsed.owner : '',
      scales: {
        kepsek: clampSignatureScale(parsed.scales?.kepsek),
        bendahara: clampSignatureScale(parsed.scales?.bendahara),
        pbj: clampSignatureScale(parsed.scales?.pbj),
        owner: clampSignatureScale(parsed.scales?.owner),
      },
    };
  } catch {
    return {
      kepsek: '',
      bendahara: '',
      pbj: '',
      owner: '',
      scales: { ...DEFAULT_SIGNATURE_SCALES },
    };
  }
}

export function saveSignatures(signatures: SignaturesConfig, schoolId?: string): void {
  const clean: SignaturesConfig = {
    kepsek: isValidSignatureDataUrl(signatures.kepsek) ? signatures.kepsek : '',
    bendahara: isValidSignatureDataUrl(signatures.bendahara) ? signatures.bendahara : '',
    pbj: isValidSignatureDataUrl(signatures.pbj) ? signatures.pbj : '',
    owner: isValidSignatureDataUrl(signatures.owner) ? signatures.owner : '',
    scales: {
      kepsek: clampSignatureScale(signatures.scales?.kepsek),
      bendahara: clampSignatureScale(signatures.scales?.bendahara),
      pbj: clampSignatureScale(signatures.scales?.pbj),
      owner: clampSignatureScale(signatures.scales?.owner),
    },
  };
  localStorage.setItem(getSignatureStorageKey(schoolId), JSON.stringify(clean));
}

export function countUploadedSignatures(signatures?: Partial<SignaturesConfig>): number {
  if (!signatures) return 0;
  return [signatures.kepsek, signatures.bendahara, signatures.pbj, signatures.owner].filter((v) =>
    isValidSignatureDataUrl(v)
  ).length;
}

/**
 * Render slot tanda tangan di dokumen cetak dengan mode "in front of text":
 * - Ruang vertikal (spacer) tetap konsisten agar baris teks tidak bergeser.
 * - Gambar tanda tangan diposisikan mengambang (position: absolute; z-index: 20)
 *   di depan teks sehingga dapat diperbesar/diperkecil dengan bebas.
 */
export function renderSignatureSlotHtml(
  dataUrl: string | undefined,
  options?: {
    heightPx?: number;
    maxWidthPx?: number;
    spacerHeightPx?: number;
    align?: 'center' | 'left';
    marginTopPx?: number;
    marginBottomPx?: number;
    scale?: number;
  }
): string {
  const heightPx = options?.heightPx ?? 48;
  const maxWidthPx = options?.maxWidthPx ?? 155;
  const spacerHeightPx = options?.spacerHeightPx ?? heightPx;
  const align = options?.align ?? 'center';
  const marginTopPx = options?.marginTopPx ?? 2;
  const marginBottomPx = options?.marginBottomPx ?? 2;
  const scale = clampSignatureScale(options?.scale);

  if (!isValidSignatureDataUrl(dataUrl)) {
    return `<div style="position:relative; height:${spacerHeightPx}px; margin:${marginTopPx}px 0 ${marginBottomPx}px 0;"></div>`;
  }

  const renderedHeight = Math.max(20, Math.round((heightPx * scale) / 100));
  const renderedMaxWidth = Math.max(60, Math.round((maxWidthPx * scale) / 100));

  const posStyle =
    align === 'left'
      ? 'left:0; top:50%; transform:translateY(-50%);'
      : 'left:50%; top:50%; transform:translate(-50%, -50%);';

  return `<div style="position:relative; height:${spacerHeightPx}px; margin:${marginTopPx}px 0 ${marginBottomPx}px 0; overflow:visible; z-index:10;"><img src="${dataUrl}" alt="Tanda Tangan" style="position:absolute; ${posStyle} z-index:20; height:${renderedHeight}px; width:auto; max-width:${renderedMaxWidth}px; max-height:none; object-fit:contain; display:block; pointer-events:none; mix-blend-mode:multiply;" /></div>`;
}

/**
 * Memproses file gambar tanda tangan agar ukuran tetap ringan untuk localStorage
 * sambil menjaga ketajaman goresan. Opsional membersihkan latar putih ke transparan.
 */
export function processSignatureImage(
  file: File,
  options?: { removeWhiteBg?: boolean; maxWidth?: number; maxHeight?: number }
): Promise<string> {
  const removeWhiteBg = options?.removeWhiteBg ?? true;
  const maxWidth = options?.maxWidth ?? 480;
  const maxHeight = options?.maxHeight ?? 200;

  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      reject(new Error('Format file harus berupa PNG, JPG, atau WEBP.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error('Ukuran file maksimal 5 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak valid atau rusak.'));
      img.onload = () => {
        try {
          const naturalW = img.naturalWidth || img.width;
          const naturalH = img.naturalHeight || img.height;
          if (!naturalW || !naturalH) {
            reject(new Error('Dimensi gambar tidak valid.'));
            return;
          }

          const scale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
          const targetW = Math.max(1, Math.round(naturalW * scale));
          const targetH = Math.max(1, Math.round(naturalH * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas tidak tersedia di browser.'));
            return;
          }

          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          if (removeWhiteBg) {
            const imgData = ctx.getImageData(0, 0, targetW, targetH);
            const data = imgData.data;
            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const a = data[i + 3];
              if (a === 0) continue;

              const maxC = Math.max(r, g, b);
              const minC = Math.min(r, g, b);
              const sat = maxC - minC;
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;

              if (luma >= 232 && sat <= 32) {
                data[i + 3] = 0;
              } else if (luma >= 200 && sat <= 32) {
                const factor = Math.max(0, Math.min(1, (232 - luma) / 32));
                data[i + 3] = Math.round(a * factor);
              }
            }
            ctx.putImageData(imgData, 0, 0);
          }

          const outputUrl = canvas.toDataURL('image/png');
          if (!isValidSignatureDataUrl(outputUrl)) {
            reject(new Error('Gagal memproses hasil gambar tanda tangan.'));
            return;
          }
          resolve(outputUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal mengolah gambar tanda tangan.'));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
