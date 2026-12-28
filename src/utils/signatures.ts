import { SignaturesConfig } from '../types/bosmart';

export const EMPTY_SIGNATURES: SignaturesConfig = {
  kepsek: '',
  bendahara: '',
  pbj: '',
};

const STORAGE_PREFIX = 'bosmart_ttd_';
const SAFE_IMG_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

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
    if (!raw) return { ...EMPTY_SIGNATURES };
    const parsed = JSON.parse(raw) as Partial<SignaturesConfig>;
    return {
      kepsek: isValidSignatureDataUrl(parsed.kepsek) ? parsed.kepsek : '',
      bendahara: isValidSignatureDataUrl(parsed.bendahara) ? parsed.bendahara : '',
      pbj: isValidSignatureDataUrl(parsed.pbj) ? parsed.pbj : '',
    };
  } catch {
    return { ...EMPTY_SIGNATURES };
  }
}

export function saveSignatures(signatures: SignaturesConfig, schoolId?: string): void {
  const clean: SignaturesConfig = {
    kepsek: isValidSignatureDataUrl(signatures.kepsek) ? signatures.kepsek : '',
    bendahara: isValidSignatureDataUrl(signatures.bendahara) ? signatures.bendahara : '',
    pbj: isValidSignatureDataUrl(signatures.pbj) ? signatures.pbj : '',
  };
  localStorage.setItem(getSignatureStorageKey(schoolId), JSON.stringify(clean));
}

export function countUploadedSignatures(signatures?: Partial<SignaturesConfig>): number {
  if (!signatures) return 0;
  return [signatures.kepsek, signatures.bendahara, signatures.pbj].filter((v) =>
    isValidSignatureDataUrl(v)
  ).length;
}

/**
 * Render slot tanda tangan di dokumen cetak.
 * Jika dataUrl tersedia, menampilkan gambar tanda tangan dengan proporsi rapi;
 * jika kosong, menampilkan ruang kosong agar layout sama persis seperti sebelumnya.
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
  }
): string {
  const heightPx = options?.heightPx ?? 48;
  const maxWidthPx = options?.maxWidthPx ?? 155;
  const spacerHeightPx = options?.spacerHeightPx ?? heightPx;
  const align = options?.align ?? 'center';
  const marginTopPx = options?.marginTopPx ?? 2;
  const marginBottomPx = options?.marginBottomPx ?? 2;

  if (!isValidSignatureDataUrl(dataUrl)) {
    return `<div style="height:${spacerHeightPx}px; margin:${marginTopPx}px 0 ${marginBottomPx}px 0;"></div>`;
  }

  const marginStyle =
    align === 'left'
      ? `${marginTopPx}px 0 ${marginBottomPx}px 0`
      : `${marginTopPx}px auto ${marginBottomPx}px auto`;

  return `<div style="height:${heightPx}px; display:flex; align-items:center; justify-content:${
    align === 'left' ? 'flex-start' : 'center'
  }; margin:${marginTopPx}px 0 ${marginBottomPx}px 0;"><img src="${dataUrl}" alt="Tanda Tangan" style="max-height:${heightPx}px; max-width:${maxWidthPx}px; width:auto; height:auto; object-fit:contain; display:block; margin:${marginStyle}; mix-blend-mode:multiply;" /></div>`;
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

              // Piksel putih / abu terang rendah saturasi (kertas foto/scan) jadi transparan
              if (luma >= 232 && sat <= 32) {
                data[i + 3] = 0;
              } else if (luma >= 200 && sat <= 32) {
                // Transisi halus di tepi goresan tinta agar tidak bergerigi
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
