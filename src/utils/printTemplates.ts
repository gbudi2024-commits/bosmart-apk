import {
  BkuRecord,
  IdentitasSekolah,
  PtkRecord,
  RegisterBulananData,
  ShopProfile,
  SignaturesConfig,
  TaxSheetRow,
} from '../types/bosmart';
import {
  angkaKeTerbilang,
  BULAN_INDO,
  fmt,
  formatTanggalIndo,
  formatTerbilang,
  HARI_INDO,
} from './formatters';
import { TaxCategorySummary } from './calculations';
import { renderSignatureSlotHtml } from './signatures';

type PrintPreviewHandler = (html: string, title?: string) => void;

let activePrintPreviewHandler: PrintPreviewHandler | null = null;

export function registerPrintPreviewHandler(handler: PrintPreviewHandler | null): void {
  activePrintPreviewHandler = handler;
}

function extractHtmlTitle(htmlContent: string): string {
  const match = htmlContent.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.trim() || 'Pratinjau Cetak Dokumen BOSMART';
}

export function printHtmlViaIframe(htmlContent: string, frameId = 'bosmart-print-iframe'): void {
  if (activePrintPreviewHandler) {
    activePrintPreviewHandler(htmlContent, extractHtmlTitle(htmlContent));
    return;
  }

  const existing = document.getElementById(frameId);
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = frameId;
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;

  doc.open();
  doc.write(htmlContent);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Gagal memicu dialog cetak:', err);
    }
  }, 500);
}

export async function konversiSemuaGambarKeBase64(htmlString: string): Promise<string> {
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = htmlString;
  const images = tempDiv.querySelectorAll('img');

  const promises = Array.from(images).map(async (img) => {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:image')) return;

    const widthVal = parseInt(img.getAttribute('width') || img.style.width || '75', 10) || 75;
    img.setAttribute('width', String(widthVal));

    try {
      const response = await fetch(src, { mode: 'cors' });
      if (response.ok) {
        const blob = await response.blob();
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (base64) {
          img.setAttribute('src', base64);
          return;
        }
      }
    } catch {
      // Fallback to canvas
    }

    await new Promise<void>((resolve) => {
      const tempImg = new Image();
      tempImg.crossOrigin = 'Anonymous';
      tempImg.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = tempImg.naturalWidth || widthVal;
          canvas.height = tempImg.naturalHeight || widthVal;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(tempImg, 0, 0);
            img.setAttribute('src', canvas.toDataURL('image/png'));
          }
        } catch {
          // ignore CORS canvas error
        }
        resolve();
      };
      tempImg.onerror = () => resolve();
      tempImg.src = src;
    });
  });

  await Promise.all(promises);
  return tempDiv.innerHTML;
}

export async function downloadDokumenWord(
  htmlContent: string,
  namaFile: string,
  options?: { landscape?: boolean }
): Promise<void> {
  const htmlSiapWord = await konversiSemuaGambarKeBase64(htmlContent);
  const isLandscape = Boolean(options?.landscape);
  const pageSize = isLandscape ? '29.7cm 21.0cm' : '21.0cm 29.7cm';
  const pageMargin = isLandscape
    ? '1.0cm 1.2cm 1.0cm 1.2cm'
    : '1.2cm 1.8cm 1.4cm 1.8cm';
  const orientationCss = isLandscape ? 'mso-page-orientation: landscape;' : '';

  const wordHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' 
          xmlns:w='urn:schemas-microsoft-com:office:word' 
          xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="utf-8">
      <style>
        @page WordSection1 {
          size: ${pageSize};
          ${orientationCss}
          margin: ${pageMargin};
        }
        div.WordSection1 { page: WordSection1; }
        br.page-break { page-break-before: always; clear: both; }
        body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; line-height: 1.38; margin: 0; }
        table { border-collapse: collapse; }
        .tabel-hadir { width: 100%; border-collapse: collapse; margin-top: 12px; }
        .tabel-hadir tr { page-break-inside: avoid; break-inside: avoid; }
        .tabel-hadir th, .tabel-hadir td { border: 1px solid #000; font-size: 10.5pt; }
        .tabel-hadir th { background-color: #f0f0f0; padding: 6px; text-align: center; }
        .ttd-keep, .closing-keep, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid; break-inside: avoid; }
        table.ttd-table { width: 100%; border-collapse: collapse; }
        table.ttd-table td { vertical-align: top; }
        p { text-align: justify; margin: 6px 0; }
      </style>
    </head>
    <body>
      <div class="WordSection1">
        ${htmlSiapWord}
      </div>
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const cleanFileName = namaFile.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'Dokumen_Rapat';
  link.href = url;
  link.download = `${cleanFileName}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getKopSuratBlock(customKopHtml: string): string {
  if (customKopHtml && customKopHtml.trim() !== '') {
    const srcMatch = customKopHtml.match(/src=["']([^"']*)["']/);
    if (srcMatch?.[1]) {
      return `<div style="width: 100%; height: 135px; max-height: 135px; overflow: hidden; margin: 0; padding: 0; display: block;">
        <img src="${srcMatch[1]}" style="width: 100%; height: 135px; object-fit: fill; display: block; margin: 0 auto;" alt="KOP Surat Resmi" />
      </div>`;
    }
    return `<div style="width: 100%; max-height: 135px; overflow: hidden; margin: 0; padding: 0;">${customKopHtml}</div>`;
  }
  return `<div style="width:100%; height:110px; border:1px dashed #cbd5e1; display:flex; align-items:center; justify-content:center; color:#64748b; font-size:13px;">[ KOP Surat Belum Diunggah — Gunakan menu Upload Header di Sidebar ]</div>`;
}

export interface NegosiasiItemOverride {
  penawaranAwal?: number;
  tawarSekolah?: number;
}

export function buildLpjPrintHtml(params: {
  selectedRecords: BkuRecord[];
  toko: ShopProfile;
  identitas: IdentitasSekolah;
  tanggalPesananInput?: string;
  customKopHtml: string;
  includeNegosiasi?: boolean;
  includeNotaWarung?: boolean;
  tanggalPermohonanNegosiasiInput?: string;
  tanggalNegosiasiInput?: string;
  tanggalFinalNegosiasiInput?: string;
  waktuNegosiasi?: string;
  tempatNegosiasi?: string;
  markupPenawaranPersen?: number;
  diskonTawarPersen?: number;
  negosiasiOverrides?: Record<number, NegosiasiItemOverride>;
  signatures?: Partial<SignaturesConfig>;
}): string {
  const {
    selectedRecords,
    toko,
    identitas,
    tanggalPesananInput,
    customKopHtml,
    includeNegosiasi = false,
    includeNotaWarung = false,
    tanggalPermohonanNegosiasiInput,
    tanggalNegosiasiInput,
    tanggalFinalNegosiasiInput,
    waktuNegosiasi,
    tempatNegosiasi,
    markupPenawaranPersen = 5,
    diskonTawarPersen = 3,
    negosiasiOverrides = {},
    signatures,
  } = params;

  const ttdKepsek = (h = 46, align: 'center' | 'left' = 'center') =>
    renderSignatureSlotHtml(signatures?.kepsek, { heightPx: h, spacerHeightPx: h, align, scale: signatures?.scales?.kepsek });
  const ttdBendahara = (h = 46, align: 'center' | 'left' = 'center') =>
    renderSignatureSlotHtml(signatures?.bendahara, { heightPx: h, spacerHeightPx: h, align, scale: signatures?.scales?.bendahara });
  const ttdPbj = (h = 46, align: 'center' | 'left' = 'center') =>
    renderSignatureSlotHtml(signatures?.pbj, { heightPx: h, spacerHeightPx: h, align, scale: signatures?.scales?.pbj });
  const ttdOwner = (h = 46, align: 'center' | 'left' = 'center') =>
    renderSignatureSlotHtml(signatures?.owner, { heightPx: h, spacerHeightPx: h, align, scale: signatures?.scales?.owner });

  const escHtml = (value: string) =>
    String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const formatIsoToIndo = (iso?: string) => {
    if (!iso) return '';
    const [tahun, bulan, tanggal] = iso.split('-');
    if (tahun && bulan && tanggal) {
      return `${parseInt(tanggal, 10)} ${BULAN_INDO[parseInt(bulan, 10) - 1]} ${tahun}`;
    }
    return '';
  };

  const tanggalKustomFormatIndo = formatIsoToIndo(tanggalPesananInput);

  const currentShopName = toko.nama_toko || '';
  const currentShopAddress = toko.alamat_toko || '';
  const currentPhone = toko.telepon_toko || '';
  const currentOwner = toko.pemilik_toko || '................';
  const currentAccountNumber = String(toko.no_rekening || '')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const targetUrl = toko.logo_render_url || toko.logo_toko || '';
  const logoHtml = targetUrl.trim()
    ? `<img src="${targetUrl.trim()}" style="max-height: 110px; max-width: 180px; object-fit: contain; display: block;" alt="Logo Toko">`
    : '';

  let totalAkumulasi = 0;
  let listRowsKwitansiHtml = '';
  let listRowsNotaHtml = '';
  let listRowsBastHtml = '';
  let listRowsShpHtml = '';
  const nomorNotaSet = new Set<string>();
  let tanggalTerakhir = '';
  let judulDokumenFinal = 'INVOICE';

  selectedRecords.forEach((r, idx) => {
    const nomorUrut = idx + 1;
    if (idx === 0 && r.tipe_dokumen) judulDokumenFinal = r.tipe_dokumen;

    const nilaiNominal = r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan;
    totalAkumulasi += nilaiNominal;
    if (r.no_bukti && r.no_bukti.trim()) nomorNotaSet.add(r.no_bukti.trim());
    if (r.tanggal) tanggalTerakhir = r.tanggal;

    const uraianBarang = r.uraian || '-';
    const jumlahQty = r.kuantitas || r.jumlah || r.qty || 1;
    const satuanBarang = r.satuan || 'buah';
    const hargaSatuan = r.harga_satuan || (jumlahQty > 0 ? nilaiNominal / jumlahQty : nilaiNominal);

    listRowsBastHtml += `
      <tr style="text-align: center;">
        <td style="padding: 5px; border: 1px solid black;">${nomorUrut}</td>
        <td style="padding: 5px; border: 1px solid black; text-align: left;">${uraianBarang}</td>
        <td style="padding: 5px; border: 1px solid black; text-align: right;">Rp ${fmt(hargaSatuan)}</td>
        <td style="padding: 5px; border: 1px solid black;">${jumlahQty}</td>
        <td style="padding: 5px; border: 1px solid black;">${jumlahQty}</td>
        <td style="padding: 5px; border: 1px solid black;">-</td>
        <td style="padding: 5px; border: 1px solid black; text-align: right;">Rp ${fmt(nilaiNominal)}</td>
      </tr>`;

    listRowsKwitansiHtml += `
      <tr style="text-align: left;">
        <td style="padding: 6px 0;">${uraianBarang}</td>
        <td style="padding: 6px 0; text-align: center;">${jumlahQty} ${satuanBarang}</td>
        <td style="padding: 6px 0; text-align: right;">Rp ${fmt(hargaSatuan)}</td>
        <td style="padding: 6px 0; text-align: right;">Rp ${fmt(nilaiNominal)}</td>
      </tr>`;

    listRowsNotaHtml += `
      <tr style="text-align: center;">
        <td style="padding: 6px; border: 1px solid black;">${nomorUrut}</td>
        <td style="padding: 6px; border: 1px solid black; text-align: left;">${uraianBarang}</td>
        <td style="padding: 6px; border: 1px solid black;">${jumlahQty}</td>
        <td style="padding: 6px; border: 1px solid black;">${satuanBarang}</td>
        <td style="padding: 6px; border: 1px solid black; text-align: right;">Rp ${fmt(hargaSatuan)}</td>
        <td style="padding: 6px; border: 1px solid black; text-align: right;">Rp ${fmt(nilaiNominal)}</td>
      </tr>`;

    listRowsShpHtml += `
      <tr>
        <td style="border: 1px solid #000000; padding: 5px; text-align: center;">${nomorUrut}</td>
        <td style="border: 1px solid #000000; padding: 5px; text-align: left;">${uraianBarang}</td>
        <td style="border: 1px solid #000000; padding: 5px; text-align: center;">${jumlahQty} ${satuanBarang}</td>
        <td style="border: 1px solid #000000; padding: 5px; text-align: center;">Sesuai</td>
        <td style="border: 1px solid #000000; padding: 5px; text-align: center; font-weight: bold; color: green;">Baik</td>
      </tr>`;
  });

  const nomorNotaFinal = nomorNotaSet.size > 0 ? Array.from(nomorNotaSet).join(', ') : 'BNU24';
  const terbilangStr = `${angkaKeTerbilang(totalAkumulasi)} Rupiah`;
  const tglFormatted = formatTanggalIndo(tanggalTerakhir || new Date());
  const tglDokumen = tanggalKustomFormatIndo || tglFormatted;
  const metodePembayaran = nomorNotaFinal.toUpperCase().startsWith('BPU') ? 'Tunai' : 'Non Tunai';
  const noRekeningDisplay =
    metodePembayaran === 'Non Tunai' && currentAccountNumber ? currentAccountNumber : '-';
  const kopBlock = getKopSuratBlock(customKopHtml);
  const tglNegosiasi = formatIsoToIndo(tanggalNegosiasiInput) || tglDokumen;
  const tglPermohonanNego = formatIsoToIndo(tanggalPermohonanNegosiasiInput) || tglNegosiasi;
  const tglFinalNego = formatIsoToIndo(tanggalFinalNegosiasiInput) || tglNegosiasi;
  const waktuNegoText = escHtml((waktuNegosiasi || '').trim() || '09.00 WIB');
  const tempatNegoText = escHtml((tempatNegosiasi || '').trim() || identitas.namaSekolah);
  const namaTokoSafe = escHtml(currentShopName || 'Toko Mitra');
  const alamatTokoSafe = escHtml(currentShopAddress || '-');
  const namaPemilikSafe = escHtml(currentOwner);
  const namaSekolahSafe = escHtml(identitas.namaSekolah);

  const safeMarkupPct = Math.max(0, Number(markupPenawaranPersen) || 0);
  const safeDiskonPct = Math.max(0, Math.min(90, Number(diskonTawarPersen) || 0));

  const roundCleanPrice = (value: number): number => {
    if (!Number.isFinite(value) || value <= 0) return 0;
    if (value >= 10000) return Math.round(value / 500) * 500;
    if (value >= 500) return Math.round(value / 100) * 100;
    return Math.round(value);
  };

  let totalPenawaranAwal = 0;
  let totalTawarSekolah = 0;
  let listRowsPermohonanHtml = '';
  let listRowsBaknHtml = '';
  let listRowsFinalNegoHtml = '';

  if (includeNegosiasi) {
    selectedRecords.forEach((r, idx) => {
      const nomorUrut = idx + 1;
      const nilaiNominal = r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan;
      const uraianBarang = escHtml(r.uraian || '-');
      const jumlahQty = r.kuantitas || r.jumlah || r.qty || 1;
      const satuanBarang = escHtml(r.satuan || 'buah');
      const hargaFinal = r.harga_satuan || (jumlahQty > 0 ? nilaiNominal / jumlahQty : nilaiNominal);
      const override = negosiasiOverrides[idx];

      const hargaAwalRaw =
        override?.penawaranAwal && override.penawaranAwal > 0
          ? override.penawaranAwal
          : safeMarkupPct > 0
            ? Math.max(hargaFinal, roundCleanPrice(hargaFinal * (1 + safeMarkupPct / 100)))
            : hargaFinal;
      const hargaTawarRaw =
        override?.tawarSekolah && override.tawarSekolah > 0
          ? override.tawarSekolah
          : safeDiskonPct > 0
            ? Math.max(1, Math.min(hargaFinal, roundCleanPrice(hargaFinal * (1 - safeDiskonPct / 100))))
            : hargaFinal;

      const subtotalAwal = Math.round(hargaAwalRaw * jumlahQty);
      const subtotalTawar = Math.round(hargaTawarRaw * jumlahQty);
      totalPenawaranAwal += subtotalAwal;
      totalTawarSekolah += subtotalTawar;

      listRowsPermohonanHtml += `
      <tr style="text-align: center;">
        <td style="padding: 4px; border: 1px solid black;">${nomorUrut}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: left;">${uraianBarang}</td>
        <td style="padding: 4px; border: 1px solid black;">${jumlahQty}</td>
        <td style="padding: 4px; border: 1px solid black;">${satuanBarang}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(hargaAwalRaw)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(subtotalAwal)}</td>
      </tr>`;

      listRowsBaknHtml += `
      <tr style="text-align: center;">
        <td style="padding: 4px; border: 1px solid black;">${nomorUrut}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: left;">${uraianBarang}</td>
        <td style="padding: 4px; border: 1px solid black; white-space: nowrap;">${jumlahQty} ${satuanBarang}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(hargaAwalRaw)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(hargaTawarRaw)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right; font-weight: bold;">Rp ${fmt(hargaFinal)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right; font-weight: bold;">Rp ${fmt(nilaiNominal)}</td>
      </tr>`;

      listRowsFinalNegoHtml += `
      <tr style="text-align: center;">
        <td style="padding: 4px; border: 1px solid black;">${nomorUrut}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: left;">${uraianBarang}</td>
        <td style="padding: 4px; border: 1px solid black;">${jumlahQty} ${satuanBarang}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right; color: #475569;">Rp ${fmt(hargaAwalRaw)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right; font-weight: bold;">Rp ${fmt(hargaFinal)}</td>
        <td style="padding: 4px; border: 1px solid black; text-align: right; font-weight: bold;">Rp ${fmt(nilaiNominal)}</td>
      </tr>`;
    });
  }

  const terbilangPenawaranAwal = `${angkaKeTerbilang(totalPenawaranAwal)} Rupiah`;
  const selisihPenghematan = Math.max(0, totalPenawaranAwal - totalAkumulasi);
  const persenPenghematan =
    totalPenawaranAwal > 0
      ? ((selisihPenghematan / totalPenawaranAwal) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  const negosiasiSection = includeNegosiasi
    ? `
    <!-- TAHAP 1: SURAT PERMOHONAN / UNDANGAN NEGOSIASI HARGA -->
    <div class="page-break">
      <div class="card">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000; margin: 6px 0 12px;"></div>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px;">
          <tr>
            <td style="width: 62%; vertical-align: top;">
              <table style="border-collapse: collapse; font-size: 11px; line-height: 1.45;">
                <tr>
                  <td style="width: 72px;">Nomor</td>
                  <td style="width: 10px;">:</td>
                  <td>400.3/ ${nomorNotaFinal}-NEGO/2026</td>
                </tr>
                <tr>
                  <td>Lampiran</td>
                  <td>:</td>
                  <td>1 (satu) lembar</td>
                </tr>
                <tr>
                  <td>Perihal</td>
                  <td>:</td>
                  <td style="font-weight: bold;">Permohonan Klarifikasi &amp; Negosiasi Harga</td>
                </tr>
              </table>
            </td>
            <td style="width: 38%; vertical-align: top; text-align: right;">
              Bandung Barat, ${tglPermohonanNego}
            </td>
          </tr>
        </table>
        <div style="font-size: 11px; line-height: 1.4; margin-bottom: 10px;">
          <p style="margin: 0;">Kepada Yth.</p>
          <p style="margin: 0; font-weight: bold;">Pimpinan / Pemilik ${namaTokoSafe}</p>
          <p style="margin: 0;">(${namaPemilikSafe})</p>
          <p style="margin: 0;">${alamatTokoSafe}</p>
          <p style="margin: 4px 0 0 0;">Di Tempat</p>
        </div>
        <p style="font-size: 11px; line-height: 1.45; margin: 0 0 6px 0;">Dengan hormat,</p>
        <p style="font-size: 11px; line-height: 1.45; margin: 0 0 8px 0; text-align: justify;">
          Dalam rangka pelaksanaan pengadaan barang/jasa yang bersumber dari Dana BOSP Tahun Anggaran 2026 pada <strong>${namaSekolahSafe}</strong>, setelah menerima dan menelaah penawaran harga awal dari pihak Saudara, bersama ini kami bermaksud mengundang Saudara untuk melaksanakan <strong>klarifikasi teknis dan negosiasi harga</strong> atas rencana pengadaan barang/jasa sebagai berikut:
        </p>
        <table class="table-w" style="border: 1px solid black; font-size: 10px; margin-top: 8px;">
          <thead>
            <tr style="font-weight: bold; text-align: center; background: #f8fafc;">
              <th style="padding: 4px; border: 1px solid black; width: 5%;">No.</th>
              <th style="padding: 4px; border: 1px solid black; width: 45%;">Uraian Barang/Jasa</th>
              <th style="padding: 4px; border: 1px solid black; width: 9%;">QTY</th>
              <th style="padding: 4px; border: 1px solid black; width: 11%;">Satuan</th>
              <th style="padding: 4px; border: 1px solid black; width: 15%;">Penawaran Awal</th>
              <th style="padding: 4px; border: 1px solid black; width: 15%;">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsPermohonanHtml}
            <tr style="font-weight: bold;">
              <td colspan="5" style="padding: 4px; border: 1px solid black; text-align: center;">TOTAL PENAWARAN AWAL PENYEDIA</td>
              <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(totalPenawaranAwal)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 10px; font-style: italic; padding: 4px 5px; border: 1px solid black; border-top: none; margin-bottom: 10px; font-family: serif;">
          Terbilang: ${terbilangPenawaranAwal}
        </div>
        <p style="font-size: 11px; line-height: 1.45; margin: 0 0 5px 0; text-align: justify;">
          Klarifikasi dan negosiasi harga tersebut akan dilaksanakan pada:
        </p>
        <table style="width: 100%; font-size: 11px; border-collapse: collapse; margin-left: 18px; margin-bottom: 10px; line-height: 1.4;">
          <tr><td style="width: 120px;">Hari / Tanggal</td><td style="width: 10px;">:</td><td>${tglNegosiasi}</td></tr>
          <tr><td>Waktu</td><td>:</td><td>${waktuNegoText}</td></tr>
          <tr><td>Tempat</td><td>:</td><td>${tempatNegoText}</td></tr>
          <tr><td>Agenda</td><td>:</td><td>Klarifikasi spesifikasi, ketersediaan stok, dan negosiasi harga</td></tr>
        </table>
        <p style="font-size: 11px; line-height: 1.45; margin: 0 0 16px 0; text-align: justify;">
          Demikian surat permohonan ini kami sampaikan. Atas kehadiran dan kerja sama yang baik, kami ucapkan terima kasih.
        </p>
        <div class="ttd-keep" style="margin-top: 16px;">
          <table class="ttd-table" style="font-size: 11px; text-align: center;">
            <tr>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Mengetahui,</p>
                <p style="margin: 0; text-align: center;">Kepala ${namaSekolahSafe}</p>
                ${ttdKepsek(48)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaKepsek)}</p>
                ${identitas.nipKepsek ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipKepsek)}</p>` : ''}
              </td>
              <td style="width: 10%;"></td>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Hormat kami,</p>
                <p style="margin: 0; text-align: center;">Pelaksana PBJ</p>
                ${ttdPbj(48)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaPbj)}</p>
                ${identitas.nipPbj ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipPbj)}</p>` : ''}
              </td>
            </tr>
          </table>
        </div>
      </div>
    </div>

    <!-- TAHAP 2: BERITA ACARA KLARIFIKASI DAN NEGOSIASI HARGA (TAWAR-MENAWAR) -->
    <div class="page-break">
      <div class="card">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000; margin: 6px 0 10px;"></div>
        <div style="text-align: center; margin: 6px 0 12px; line-height: 1.3;">
          <h2 style="font-size: 13px; font-weight: bold; text-decoration: underline; margin: 0;">BERITA ACARA KLARIFIKASI DAN NEGOSIASI HARGA</h2>
          <p style="font-size: 11px; margin: 2px 0 0;">Nomor : 400.3/ ${nomorNotaFinal}-BAKN/2026</p>
        </div>
        <p style="font-size: 10.5px; line-height: 1.45; margin: 0 0 8px 0; text-align: justify;">
          Pada hari ini, tanggal <strong>${tglNegosiasi}</strong> pukul <strong>${waktuNegoText}</strong> bertempat di <strong>${tempatNegoText}</strong>, berdasarkan Surat Permohonan Klarifikasi dan Negosiasi Harga Nomor 400.3/ ${nomorNotaFinal}-NEGO/2026, telah dilaksanakan klarifikasi teknis dan negosiasi harga pengadaan barang/jasa antara:
        </p>
        <table style="width: 100%; font-size: 10.5px; border-collapse: collapse; margin-left: 14px; margin-bottom: 8px; line-height: 1.35;">
          <tr><td style="width: 20px;">1.</td><td style="width: 120px;">Nama / Jabatan</td><td style="width: 10px;">:</td><td><strong>${escHtml(identitas.namaPbj)}</strong> — Pelaksana PBJ ${namaSekolahSafe} <em>(PIHAK KESATU)</em></td></tr>
          <tr><td>2.</td><td>Nama / Penyedia</td><td>:</td><td><strong>${namaPemilikSafe}</strong> — ${namaTokoSafe} <em>(PIHAK KEDUA)</em></td></tr>
        </table>
        <p style="font-size: 10.5px; font-weight: bold; margin: 6px 0 3px 0;">A. Tahapan Proses Klarifikasi &amp; Tawar-Menawar</p>
        <ol style="font-size: 10px; line-height: 1.45; margin: 0 0 8px 0; padding-left: 20px; text-align: justify;">
          <li><strong>Klarifikasi Awal:</strong> Pemeriksaan spesifikasi, mutu, ketersediaan stok barang/jasa, serta kesanggupan waktu penyelesaian dan pengiriman selama 1 (satu) hari kerja.</li>
          <li><strong>Proses Tawar-Menawar:</strong> PIHAK KEDUA mengajukan penawaran awal sebesar <strong>Rp ${fmt(totalPenawaranAwal)}</strong>. PIHAK KESATU mengajukan harga tawar sebesar <strong>Rp ${fmt(totalTawarSekolah)}</strong> dengan mempertimbangkan kewajaran harga pasar dan pagu RKAS BOSP. Kedua pihak melakukan musyawarah tawar-menawar harga secara transparan dan wajar.</li>
          <li><strong>Kesepakatan Final:</strong> Setelah proses negosiasi, kedua pihak sepakat menetapkan harga final sebesar <strong>Rp ${fmt(totalAkumulasi)}</strong> (${terbilangStr}) sebagai dasar penerbitan Surat Pesanan (SP).</li>
        </ol>
        <p style="font-size: 10.5px; font-weight: bold; margin: 6px 0 2px 0;">B. Rincian Perbandingan Harga Hasil Negosiasi</p>
        <table class="table-w" style="border: 1px solid black; font-size: 9.5px; margin-top: 4px;">
          <thead>
            <tr style="font-weight: bold; text-align: center; background: #f8fafc;">
              <th style="padding: 4px; border: 1px solid black; width: 4%;">No</th>
              <th style="padding: 4px; border: 1px solid black; width: 32%;">Uraian Barang/Jasa</th>
              <th style="padding: 4px; border: 1px solid black; width: 10%;">QTY</th>
              <th style="padding: 4px; border: 1px solid black; width: 13%;">Penawaran Awal</th>
              <th style="padding: 4px; border: 1px solid black; width: 13%;">Tawar Sekolah</th>
              <th style="padding: 4px; border: 1px solid black; width: 13%;">Harga Final</th>
              <th style="padding: 4px; border: 1px solid black; width: 15%;">Total Final</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsBaknHtml}
            <tr style="font-weight: bold; background: #f8fafc;">
              <td colspan="3" style="padding: 4px; border: 1px solid black; text-align: center;">TOTAL</td>
              <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(totalPenawaranAwal)}</td>
              <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(totalTawarSekolah)}</td>
              <td style="padding: 4px; border: 1px solid black; text-align: center;">Disepakati</td>
              <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <table style="width: 100%; border-collapse: collapse; font-size: 9.5px; margin-top: 6px; border: 1px solid black;">
          <tr>
            <td style="padding: 4px 6px; border-right: 1px solid black;"><strong>Terbilang Final:</strong> <em>${terbilangStr}</em></td>
            <td style="padding: 4px 6px; width: 225px; text-align: right; white-space: nowrap;"><strong>Penghematan:</strong> Rp ${fmt(selisihPenghematan)} (${persenPenghematan}%)</td>
          </tr>
        </table>
        <p style="font-size: 10px; line-height: 1.4; margin: 8px 0 12px 0; text-align: justify;">
          Demikian Berita Acara Klarifikasi dan Negosiasi Harga ini dibuat dengan sebenarnya dalam keadaan sadar dan tanpa paksaan dari pihak mana pun untuk dipergunakan sebagaimana mestinya.
        </p>
        <div class="ttd-keep" style="margin-top: 10px;">
          <table class="ttd-table" style="font-size: 10.5px; text-align: center;">
            <tr>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">PIHAK KEDUA</p>
                <p style="margin: 0; text-align: center;">Penyedia (${namaTokoSafe})</p>
                ${ttdOwner(42)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${namaPemilikSafe}</p>
              </td>
              <td style="width: 10%;"></td>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">PIHAK KESATU</p>
                <p style="margin: 0; text-align: center;">Pelaksana PBJ</p>
                ${ttdPbj(42)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaPbj)}</p>
                ${identitas.nipPbj ? `<p style="font-size: 9.5px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipPbj)}</p>` : ''}
              </td>
            </tr>
          </table>
          <div style="text-align: center; margin-top: 12px; font-size: 10.5px;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${namaSekolahSafe}</p>
            ${ttdKepsek(42)}
            <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaKepsek)}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 9.5px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipKepsek)}</p>` : ''}
          </div>
        </div>
      </div>
    </div>

    <!-- TAHAP 3: SURAT KESEPAKATAN HARGA FINAL (PENYEDIA) -->
    <div class="page-break">
      <div class="card">
        ${logoHtml ? `<div style="margin-bottom: 8px; border-bottom: 1.5px solid #000; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: center;">${logoHtml}<div style="text-align: right; font-size: 11px; line-height: 1.35;"><strong>${namaTokoSafe}</strong><br>${alamatTokoSafe}${currentPhone ? `<br>Telp: ${escHtml(currentPhone)}` : ''}</div></div>` : `<div style="border-bottom: 1.5px solid #000; padding-bottom: 6px; margin-bottom: 10px;"><strong style="font-size: 14px;">${namaTokoSafe}</strong><br><span style="font-size: 10.5px;">${alamatTokoSafe}${currentPhone ? ` · Telp: ${escHtml(currentPhone)}` : ''}</span></div>`}
        <div style="text-align: center; margin: 10px 0 12px; line-height: 1.3;">
          <h2 style="font-size: 13px; font-weight: bold; text-decoration: underline; margin: 0;">SURAT KESEPAKATAN HARGA FINAL</h2>
          <p style="font-size: 11px; margin: 2px 0 0;">Nomor : 400.3/ ${nomorNotaFinal}-SKHF/2026</p>
        </div>
        <p style="font-size: 11px; margin: 0 0 8px 0; text-align: right;">Bandung Barat, ${tglFinalNego}</p>
        <p style="font-size: 11px; line-height: 1.45; margin: 0 0 8px 0; text-align: justify;">
          Menindaklanjuti Berita Acara Klarifikasi dan Negosiasi Harga Nomor <strong>400.3/ ${nomorNotaFinal}-BAKN/2026</strong> tanggal <strong>${tglNegosiasi}</strong>, kami selaku Penyedia (<strong>${namaTokoSafe}</strong>) menyatakan <strong>menyetujui dan sanggup</strong> melaksanakan pengadaan barang/jasa untuk <strong>${namaSekolahSafe}</strong> dengan harga final hasil negosiasi sebagaimana tercantum di bawah ini:
        </p>
        <table class="table-w" style="border: 1px solid black; font-size: 10px; margin-top: 8px;">
          <thead>
            <tr style="font-weight: bold; text-align: center; background: #f8fafc;">
              <th style="padding: 4px; border: 1px solid black; width: 5%;">No.</th>
              <th style="padding: 4px; border: 1px solid black; width: 39%;">Uraian Barang/Jasa</th>
              <th style="padding: 4px; border: 1px solid black; width: 12%;">QTY</th>
              <th style="padding: 4px; border: 1px solid black; width: 14%;">Penawaran Awal</th>
              <th style="padding: 4px; border: 1px solid black; width: 14%;">Harga Final</th>
              <th style="padding: 4px; border: 1px solid black; width: 16%;">Total Final</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsFinalNegoHtml}
            <tr style="font-weight: bold; background: #f8fafc;">
              <td colspan="5" style="padding: 5px; border: 1px solid black; text-align: center;">TOTAL HARGA FINAL DISEPAKATI</td>
              <td style="padding: 5px; border: 1px solid black; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 10px; font-style: italic; padding: 4px 5px; border: 1px solid black; border-top: none; margin-bottom: 12px; font-family: serif;">
          Terbilang: ${terbilangStr}
        </div>
        <ul style="font-size: 10.5px; line-height: 1.5; margin: 0 0 16px 0; padding-left: 18px; text-align: justify;">
          <li>Harga final tersebut sudah bersifat mengikat dan sesuai kesepakatan hasil negosiasi bersama.</li>
          <li>Barang/jasa yang diserahkan dijamin dalam kondisi baru, baik, dan sesuai spesifikasi yang disepakati.</li>
          <li>Kami siap menerima dan melaksanakan <strong>Surat Pesanan (SP)</strong> dari pihak sekolah sesuai jadwal yang ditetapkan.</li>
        </ul>
        <div class="ttd-keep" style="margin-top: 18px;">
          <table class="ttd-table" style="font-size: 11px; text-align: center;">
            <tr>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Menyetujui,</p>
                <p style="margin: 0; text-align: center;">Pelaksana PBJ</p>
                ${ttdPbj(50)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaPbj)}</p>
                ${identitas.nipPbj ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipPbj)}</p>` : ''}
              </td>
              <td style="width: 10%;"></td>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Hormat kami,</p>
                <p style="margin: 0; text-align: center;">Penyedia (${namaTokoSafe})</p>
                ${ttdOwner(50)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${namaPemilikSafe}</p>
              </td>
            </tr>
          </table>
          <div style="text-align: center; margin-top: 16px; font-size: 11px;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${namaSekolahSafe}</p>
            ${ttdKepsek(48)}
            <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${escHtml(identitas.namaKepsek)}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${escHtml(identitas.nipKepsek)}</p>` : ''}
          </div>
        </div>
      </div>
    </div>`
    : '';

  const spkSection =
    totalAkumulasi >= 1000000
      ? `
    <div class="page-break">
      <div style="padding: 0 10px;">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000000; margin: 8px 0 10px 0;"></div>
        <div style="text-align: center; margin: 10px 0 15px 0; line-height: 1.3;">
          <h2 style="font-size: 13px; font-weight: bold; text-decoration: underline; margin: 0;">SURAT PERINTAH KERJA (SPK)</h2>
          <p style="font-size: 11px; margin: 2px 0 0 0;">Nomor : 400.3/ ${nomorNotaFinal}-SPK/2026</p>
        </div>
        <p style="font-size: 11px; line-height: 1.5; margin-bottom: 8px; text-align: justify;">
          Berdasarkan Rencana Kegiatan dan Anggaran Sekolah (RKAS) BOSP Tahun Anggaran 2026, maka pada hari ini <strong>${tglDokumen}</strong>, yang bertanda tangan di bawah ini:
        </p>
        <table style="width: 100%; font-size: 11px; border-collapse: collapse; margin-left: 15px; margin-bottom: 10px; line-height: 1.4;">
          <tr><td style="width: 20px;">1.</td><td style="width: 140px;">Nama Kepala Sekolah</td><td style="width: 10px;">:</td><td style="font-weight: bold;">${identitas.namaKepsek}</td></tr>
          <tr><td></td><td>NIP Kepala Sekolah</td><td>:</td><td>${identitas.nipKepsek || '-'}</td></tr>
          <tr><td></td><td>Nama Satuan Pendidikan</td><td>:</td><td>${identitas.namaSekolah}</td></tr>
          <tr><td></td><td colspan="3" style="padding: 2px 0 6px; font-style: italic;">Selanjutnya disebut sebagai <strong>PIHAK KESATU (Pemberi Kerja)</strong></td></tr>
          <tr><td>2.</td><td>Nama Pemilik / Toko</td><td>:</td><td style="font-weight: bold;">${currentOwner} (${currentShopName})</td></tr>
          <tr><td></td><td>Alamat Toko</td><td>:</td><td>${currentShopAddress}</td></tr>
          <tr><td></td><td colspan="3" style="padding-top: 2px; font-style: italic;">Selanjutnya disebut sebagai <strong>PIHAK KEDUA (Penyedia)</strong></td></tr>
        </table>
        <div style="font-size: 11px; line-height: 1.4; margin-bottom: 12px;">
          <div><strong>PASAL 1 : RUANG LINGKUP PEKERJAAN</strong></div>
          <div style="padding-left: 15px; text-align: justify;">PIHAK KESATU memerintahkan kepada PIHAK KEDUA untuk melaksanakan pengadaan barang/jasa sesuai rincian di bawah ini.</div>
          <div style="margin-top: 6px;"><strong>PASAL 2 : JANGKA WAKTU PELAKSANAAN</strong></div>
          <div style="padding-left: 15px; text-align: justify;">Pekerjaan diselesaikan dalam jangka waktu 1 (satu) hari terhitung sejak tanggal diterbitkannya SPK ini.</div>
        </div>
        <table class="table-w" style="border: 1px solid black; font-size: 10.5px;">
          <thead>
            <tr style="font-weight: bold; text-align: center;">
              <th style="padding: 4px; border: 1px solid black; width: 5%;">No.</th>
              <th style="padding: 4px; border: 1px solid black; width: 45%;">Uraian Barang/Jasa</th>
              <th style="padding: 4px; border: 1px solid black; width: 10%;">QTY</th>
              <th style="padding: 4px; border: 1px solid black; width: 10%;">Satuan</th>
              <th style="padding: 4px; border: 1px solid black; width: 15%;">Harga Satuan</th>
              <th style="padding: 4px; border: 1px solid black; width: 15%;">Total Harga</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsNotaHtml}
            <tr style="font-weight: bold;">
              <td colspan="5" style="padding: 4px; border: 1px solid black; text-align: center;">TOTAL BIAYA PENGADAAN</td>
              <td style="padding: 4px; border: 1px solid black; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 10px; font-style: italic; padding: 4px; border: 1px solid black; border-top: none; margin-bottom: 15px; font-family: serif;">
          Terbilang: ${terbilangStr}
        </div>
        <table class="ttd-table" style="text-align: center; font-size: 11px; margin-top: 18px;">
          <tr>
            <td style="width: 45%; padding: 0;">
              <p style="margin: 0; text-align: center;">Menerima / Menyanggupi,</p>
              <p style="font-weight: bold; margin: 0; text-align: center;">PIHAK KEDUA</p>
              ${ttdOwner(46)}
              <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${currentOwner}</p>
            </td>
            <td style="width: 10%;"></td>
            <td style="width: 45%; padding: 0;">
              <p style="margin: 0 0 2px 0; text-align: center;">Bandung Barat, ${tglDokumen}</p>
              <p style="font-weight: bold; margin: 0; text-align: center;">PIHAK KESATU</p>
              ${ttdKepsek(46)}
              <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${identitas.namaKepsek}</p>
              ${identitas.nipKepsek ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
            </td>
          </tr>
        </table>
      </div>
    </div>`
      : '';

  let notaWarungSection = '';
  if (includeNotaWarung) {
    const NW_MAX_LINES = 12;
    const NW_CHARS_PER_LINE = 24;
    const estimateLineUnits = (text: string): number => {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (!clean) return 1;
      return Math.min(NW_MAX_LINES, Math.max(1, Math.ceil(clean.length / NW_CHARS_PER_LINE)));
    };

    interface NwItem {
      uraian: string;
      qtyLabel: string;
      hargaSatuan: number;
      nilaiNominal: number;
      lineUnits: number;
    }

    interface NwSlip {
      items: NwItem[];
      usedLines: number;
      carryOver: number;
      subtotal: number;
      cumulativeTotal: number;
    }

    const nwItems: NwItem[] = selectedRecords.map((r) => {
      const nilaiNominal = r.pengeluaran > 0 ? r.pengeluaran : r.penerimaan;
      const jumlahQty = r.kuantitas || r.jumlah || r.qty || 1;
      const satuanBarang = escHtml(r.satuan || '');
      const hargaSatuan = r.harga_satuan || (jumlahQty > 0 ? nilaiNominal / jumlahQty : nilaiNominal);
      const qtyLabel = satuanBarang ? `${jumlahQty} ${satuanBarang}` : `${jumlahQty}`;
      const uraianRaw = r.uraian || '-';
      return {
        uraian: uraianRaw,
        qtyLabel,
        hargaSatuan,
        nilaiNominal,
        lineUnits: estimateLineUnits(uraianRaw),
      };
    });

    const nwSlips: NwSlip[] = [];
    let runningTotal = 0;
    let currentItems: NwItem[] = [];
    let currentLines = 0;
    let currentCarryOver = 0;
    let currentSubtotal = 0;

    const flushSlip = () => {
      nwSlips.push({
        items: currentItems,
        usedLines: currentLines,
        carryOver: currentCarryOver,
        subtotal: currentSubtotal,
        cumulativeTotal: currentCarryOver + currentSubtotal,
      });
    };

    nwItems.forEach((item) => {
      const capacity = nwSlips.length === 0 ? NW_MAX_LINES : NW_MAX_LINES - 1;
      const needed = Math.min(capacity, item.lineUnits);
      if (currentItems.length > 0 && currentLines + needed > capacity) {
        flushSlip();
        currentCarryOver = runningTotal;
        currentItems = [];
        currentLines = 0;
        currentSubtotal = 0;
      }
      currentItems.push(item);
      currentLines += needed;
      currentSubtotal += item.nilaiNominal;
      runningTotal += item.nilaiNominal;
    });

    if (currentItems.length > 0 || nwSlips.length === 0) {
      flushSlip();
    }

    const totalSlips = nwSlips.length;
    const nwLogoUrl = targetUrl.trim();
    const nwLogoHtml = nwLogoUrl
      ? `<img src="${escHtml(nwLogoUrl)}" class="nw-logo-img" alt="Logo Toko" />`
      : '';

    const renderNotaSlip = (slip: NwSlip, slipIdx: number): string => {
      const isLast = slipIdx === totalSlips - 1;
      const hasCarryOver = slipIdx > 0;
      const notaNoDisplay =
        totalSlips > 1
          ? `${escHtml(nomorNotaFinal)} (${slipIdx + 1}/${totalSlips})`
          : escHtml(nomorNotaFinal);

      const rowsHtml: string[] = [];
      let renderedLineUnits = 0;

      if (hasCarryOver) {
        renderedLineUnits += 1;
        rowsHtml.push(`
          <tr class="nw-row-carry">
            <td class="nw-c-qty">&nbsp;</td>
            <td class="nw-c-name"><em>Pindahan dari Nota ${slipIdx}</em></td>
            <td class="nw-c-num">&nbsp;</td>
            <td class="nw-c-num"><strong>${fmt(slip.carryOver)}</strong></td>
          </tr>`);
      }

      slip.items.forEach((item) => {
        renderedLineUnits += item.lineUnits;
        rowsHtml.push(`
          <tr>
            <td class="nw-c-qty">${item.qtyLabel}</td>
            <td class="nw-c-name">${escHtml(item.uraian)}</td>
            <td class="nw-c-num">${fmt(item.hargaSatuan)}</td>
            <td class="nw-c-num">${fmt(item.nilaiNominal)}</td>
          </tr>`);
      });

      const blankCount = Math.max(0, NW_MAX_LINES - renderedLineUnits);
      for (let b = 0; b < blankCount; b += 1) {
        rowsHtml.push(`
          <tr>
            <td class="nw-c-qty">&nbsp;</td>
            <td class="nw-c-name">&nbsp;</td>
            <td class="nw-c-num">&nbsp;</td>
            <td class="nw-c-num">&nbsp;</td>
          </tr>`);
      }

      const totalLabel = isLast ? 'Jumlah Rp.' : 'Subtotal Rp.';
      const totalValueClass = isLast ? 'nw-total-val nw-total-final' : 'nw-total-val nw-total-sub';
      const continuationNote = !isLast
        ? `<div class="nw-cont-note">Bersambung ke Nota ${slipIdx + 2}/${totalSlips} &rarr;</div>`
        : '';

      return `
      <div class="nw-slip">
        <div class="nw-top-header">
          <div class="nw-logo-slot">${nwLogoHtml}</div>
          <table class="nw-head">
            <tr>
              <td class="nw-head-label"></td>
              <td class="nw-head-line">${escHtml(tglDokumen)}</td>
            </tr>
            <tr>
              <td class="nw-head-label">Tuan</td>
              <td class="nw-head-line">Bendahara BOS ${namaSekolahSafe}</td>
            </tr>
            <tr>
              <td class="nw-head-label">Toko</td>
              <td class="nw-head-line">${namaTokoSafe}</td>
            </tr>
            <tr>
              <td class="nw-head-label"></td>
              <td class="nw-head-line nw-head-addr">${alamatTokoSafe}</td>
            </tr>
          </table>
        </div>

        <div class="nw-title-row">
          <span class="nw-title-label">NOTA NO.</span>
          <span class="nw-title-no">${notaNoDisplay}</span>
        </div>

        <table class="nw-items">
          <thead>
            <tr>
              <th style="width: 18%;">BANYAKNYA</th>
              <th style="width: 42%;">NAMA BARANG</th>
              <th style="width: 20%;">HARGA</th>
              <th style="width: 20%;">JUMLAH</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml.join('')}
          </tbody>
        </table>

        <div class="nw-bottom">
          <table class="nw-total">
            <tr>
              <td style="width: 54%;"></td>
              <td class="nw-total-label" style="width: 26%;">${totalLabel}</td>
              <td class="${totalValueClass}" style="width: 20%;">${fmt(slip.cumulativeTotal)}</td>
            </tr>
          </table>
          ${continuationNote}

          <div class="nw-ttd-grid">
            <div class="nw-ttd-col">
              <div class="nw-ttd-label">Tanda Terima,</div>
              <div class="nw-ttd-sig">${ttdPbj(36)}</div>
              <div class="nw-ttd-name">${escHtml(identitas.namaPbj || '')}</div>
            </div>
            <div class="nw-ttd-col">
              <div class="nw-ttd-label">Hormat Kami,</div>
              <div class="nw-ttd-sig">${ttdOwner(36)}</div>
              <div class="nw-ttd-name">${namaPemilikSafe}</div>
            </div>
          </div>
        </div>
      </div>`;
    };

    const sheetsHtml: string[] = [];
    for (let s = 0; s < nwSlips.length; s += 2) {
      const first = renderNotaSlip(nwSlips[s], s);
      const second = s + 1 < nwSlips.length ? renderNotaSlip(nwSlips[s + 1], s + 1) : '';
      sheetsHtml.push(`
      <div class="nota-warung-page">
        <div class="nw-sheet-flex">
          ${first}
          ${second}
        </div>
      </div>`);
    }

    notaWarungSection = sheetsHtml.join('');
  }

  return `<!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Cetak Bukti & ${judulDokumenFinal} - ${currentShopName}</title>
    <style>
      * { box-sizing: border-box; }
      body { font-family: Arial, sans-serif; color: #000; background: white; padding: 0; margin: 0; }
      .card { padding: 12px 10px; background: white; }
      .flex-header { display: flex; justify-content: space-between; align-items: start; border-bottom: 1px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
      .grid-info { display: grid; grid-template-columns: 130px 10px 1fr; font-size: 12px; line-height: 1.5; }
      .grid-nota { display: grid; grid-template-columns: 90px 10px 1fr; font-size: 12px; }
      .grid-nota-r { display: grid; grid-template-columns: 80px 10px 1fr; font-size: 12px; }
      .table-w { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 12px; }
      .signature-box { display: flex; justify-content: space-between; font-size: 12px; margin-top: 28px; text-align: center; page-break-inside: avoid !important; break-inside: avoid !important; }
      .ttd-keep, .closing-keep, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
      table.ttd-table { width: 100%; border-collapse: collapse; }
      table.ttd-table td { vertical-align: top; }
      .table-w tr { page-break-inside: avoid; break-inside: avoid; }
      .nw-sheet-flex { display: flex; justify-content: center; align-items: flex-start; gap: 12mm; width: 100%; }
      .nw-slip { width: 108mm; min-height: 165mm; display: flex; flex-direction: column; border: 1px solid #000; padding: 6mm 5.5mm 6mm; background: #fff; font-family: Arial, sans-serif; color: #000; page-break-inside: avoid; break-inside: avoid; }
      .nw-top-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 3mm; margin-bottom: 5mm; }
      .nw-logo-slot { width: 34mm; min-height: 18mm; display: flex; align-items: center; justify-content: flex-start; flex-shrink: 0; }
      .nw-logo-img { max-width: 34mm; max-height: 18mm; width: auto; height: auto; object-fit: contain; display: block; }
      .nw-head { width: 60mm; border-collapse: collapse; font-size: 8.5px; line-height: 1.25; }
      .nw-head td { padding: 2px 0 1.5px; vertical-align: bottom; }
      .nw-head-label { width: 28px; padding-right: 4px !important; white-space: nowrap; }
      .nw-head-line { border-bottom: 1px dashed #000; min-height: 13px; padding-left: 2px !important; }
      .nw-head-addr { font-size: 8px; }
      .nw-title-row { display: flex; align-items: baseline; gap: 5px; margin-bottom: 4px; }
      .nw-title-label { font-size: 14px; font-weight: bold; letter-spacing: 0.25px; white-space: nowrap; }
      .nw-title-no { display: inline-block; min-width: 96px; border-bottom: 1.5px dashed #000; font-size: 10px; font-weight: bold; padding: 0 3px 1px; }
      .nw-items { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5px; border-top: 2px solid #000; border-bottom: 2px solid #000; }
      .nw-items th { font-size: 7.5px; font-weight: bold; text-align: center; padding: 4px 3px; border-bottom: 1.5px solid #000; border-right: 1px solid #000; letter-spacing: 0.15px; }
      .nw-items th:last-child { border-right: none; }
      .nw-items td { height: 6.2mm; padding: 1.5px 4px; border-bottom: 1px solid #000; border-right: 1px solid #000; vertical-align: middle; line-height: 1.22; word-wrap: break-word; overflow-wrap: break-word; }
      .nw-items td:last-child { border-right: none; }
      .nw-items tbody tr:last-child td { border-bottom: none; }
      .nw-row-carry td { background: #f8f8f8; font-size: 8px; }
      .nw-c-qty { text-align: center; }
      .nw-c-name { text-align: left; }
      .nw-c-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .nw-bottom { margin-top: auto; padding-top: 2px; }
      .nw-total { width: 100%; border-collapse: collapse; font-size: 9px; margin-top: 2px; }
      .nw-total td { padding: 3px 4px; }
      .nw-total-label { text-align: right; font-weight: bold; white-space: nowrap; }
      .nw-total-val { text-align: right; font-weight: bold; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .nw-total-final { border-bottom: 3px double #000; }
      .nw-total-sub { border-bottom: 1px solid #000; }
      .nw-cont-note { text-align: right; font-size: 7.5px; font-style: italic; margin-top: 2px; padding-right: 2px; color: #222; }
      .nw-ttd-grid { display: flex; justify-content: space-between; align-items: flex-start; gap: 6mm; margin-top: 6mm; font-size: 9px; text-align: center; page-break-inside: avoid; break-inside: avoid; }
      .nw-ttd-col { flex: 1; display: flex; flex-direction: column; align-items: center; }
      .nw-ttd-label { line-height: 1.3; margin: 0; white-space: nowrap; }
      .nw-ttd-sig { width: 100%; min-height: 40px; }
      .nw-ttd-name { font-weight: bold; font-size: 8.5px; line-height: 1.25; }
      @media print {
        body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        @page { size: A4 portrait; margin: 1.2cm 1.5cm; }
        @page nota-warung { size: A4 landscape; margin: 10mm 10mm; }
        .page-break { page-break-before: always; break-before: page; }
        .nota-warung-page { page: nota-warung; page-break-before: always; break-before: page; }
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="flex-header">
        <div style="width: 65%;">
          <div class="grid-info"><span>No. Nota</span><span>:</span><span style="font-weight:bold;">${nomorNotaFinal}</span></div>
          <div class="grid-info"><span>Tgl. Pemesanan</span><span>:</span><span>${tglDokumen}</span></div>
          <div class="grid-info"><span>No. Pesanan</span><span>:</span><span>400.3/ ${nomorNotaFinal}-SP/2026</span></div>
          <div class="grid-info"><span>Telah terima dari</span><span>:</span><span>Bendahara BOS ${identitas.namaSekolah}</span></div>
          <div class="grid-info"><span>Uang Sejumlah</span><span>:</span><span style="font-style: italic; background: #f3f4f6; padding: 2px 4px;">${terbilangStr}</span></div>
        </div>
        <div style="width: 35%; text-align: right;">
          <h1 style="font-size: 20px; font-weight: bold; color: #2563eb; margin: 0;">Bukti Pembayaran</h1>
          <p style="font-size: 12px; color: #60a5fa; font-style: italic; margin: 0;">Payment Receipt</p>
        </div>
      </div>

      <div style="font-size: 12px; margin-bottom: 4px; padding-top: 2px;">
        <div class="grid-info"><span>Tanggal Pembayaran</span><span>:</span><span style="font-weight:bold;">${tglFormatted}</span></div>
        <div class="grid-info"><span>Metode Pembayaran</span><span>:</span><span>${metodePembayaran}</span></div>
        <div class="grid-info"><span>No. Rekening Toko</span><span>:</span><span>${noRekeningDisplay}</span></div>
        <div class="grid-info"><span>Total Pembayaran</span><span>:</span><span style="font-weight:bold;">Rp ${fmt(totalAkumulasi)}</span></div>
      </div>

      <table class="table-w">
        <thead style="border-bottom: 1px solid black;">
          <tr style="text-align: left; font-weight: bold;">
            <th style="padding-bottom: 8px; width: 50%;">Uraian</th>
            <th style="padding-bottom: 8px; text-align: center;">Jumlah</th>
            <th style="padding-bottom: 8px; text-align: right;">Harga</th>
            <th style="padding-bottom: 8px; text-align: right;">Total</th>
          </tr>
        </thead>
        <tbody>${listRowsKwitansiHtml}</tbody>
        <tfoot style="border-top: 1px solid black;">
          <tr style="font-weight: bold;">
            <td colspan="2"></td>
            <td style="padding-top: 10px; text-align: right;">Total Bayar</td>
            <td style="padding-top: 10px; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
          </tr>
        </tfoot>
      </table>

      <table class="ttd-table" style="font-size: 12px; margin-top: 28px; text-align: center;">
        <tr>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">
            <p style="margin: 0;">Mengetahui,</p>
            <p style="margin: 0;">Kepala ${identitas.namaSekolah}</p>
          </td>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">
            <p style="margin: 0;">Bendahara</p>
          </td>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">
            <p style="margin: 0;">Penerima / Pemilik</p>
          </td>
        </tr>
        <tr>
          <td style="vertical-align: middle; padding: 0 4px;">${ttdKepsek(52)}</td>
          <td style="vertical-align: middle; padding: 0 4px;">${ttdBendahara(52)}</td>
          <td style="vertical-align: middle; padding: 0 4px;">${ttdOwner(52)}</td>
        </tr>
        <tr>
          <td style="vertical-align: top; padding: 0 4px;">
            <p style="font-weight: bold; margin: 0;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10px; margin: 0;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </td>
          <td style="vertical-align: top; padding: 0 4px;">
            <p style="font-weight: bold; margin: 0;">${identitas.namaBendahara}</p>
            ${identitas.nipBendahara ? `<p style="font-size: 10px; margin: 0;">NIP. ${identitas.nipBendahara}</p>` : ''}
          </td>
          <td style="vertical-align: top; padding: 0 4px;">
            <p style="font-weight: bold; margin: 0;">${currentOwner}</p>
            <p style="font-size: 10px; margin: 0;">${currentPhone}</p>
          </td>
        </tr>
      </table>
    </div>

    <div class="page-break">
      <div class="card">
        ${logoHtml ? `<div style="margin-bottom: 12px; border-bottom: 1px solid #d1d5db; padding-bottom: 8px;">${logoHtml}</div>` : ''}
        <div style="text-align: center; margin: 12px 0;">
          <h1 style="font-size: 16px; font-weight: bold; letter-spacing: 2px;">${judulDokumenFinal}</h1>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 12px;">
          <div style="width: 50%;">
            <div class="grid-nota"><span>Nama Toko</span><span>:</span><span style="font-weight:bold;">${currentShopName}</span></div>
            <div class="grid-nota"><span>Alamat</span><span>:</span><span>${currentShopAddress}</span></div>
          </div>
          <div style="width: 50%; display: flex; justify-content: flex-end;">
            <div style="width: 80%;">
              <div class="grid-nota-r"><span>Nota No.</span><span>:</span><span style="font-weight:bold;">${nomorNotaFinal}</span></div>
              <div class="grid-nota-r"><span>Tanggal</span><span>:</span><span>${tglDokumen}</span></div>
            </div>
          </div>
        </div>
        <table class="table-w" style="border: 1px solid black;">
          <thead>
            <tr style="font-weight: bold; text-align: center;">
              <th style="padding: 6px; border: 1px solid black; width: 5%;">No</th>
              <th style="padding: 6px; border: 1px solid black; width: 45%;">Uraian / Deskripsi Barang</th>
              <th style="padding: 6px; border: 1px solid black; width: 10%;">QTY</th>
              <th style="padding: 6px; border: 1px solid black; width: 10%;">Satuan</th>
              <th style="padding: 6px; border: 1px solid black; width: 15%;">Harga Satuan</th>
              <th style="padding: 6px; border: 1px solid black; width: 15%;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsNotaHtml}
            <tr style="font-weight: bold;">
              <td colspan="5" style="padding: 8px; border: 1px solid black; text-align: center;">TOTAL PEMBAYARAN</td>
              <td style="padding: 8px; border: 1px solid black; text-align: right; font-size: 13px;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 12px; font-style: italic; background: #f9fafb; padding: 8px; border: 1px solid #d1d5db; margin: 15px 0 25px; font-family: serif;">
          # ${terbilangStr} #
        </div>
        <div class="signature-box">
          <div style="width: 35%;">
            <p style="margin: 0;">Yang menerima,</p>
            ${ttdPbj(52)}
            <p style="font-weight: bold; margin:0;">${identitas.namaPbj}</p>
            ${identitas.nipPbj ? `<p style="font-size: 10px; margin:0;">NIP. ${identitas.nipPbj}</p>` : ''}
          </div>
          <div style="width: 30%;"></div>
          <div style="width: 35%;">
            <p style="margin: 0;">Bandung Barat, ${tglDokumen}</p>
            ${ttdOwner(52)}
            <p style="font-weight: bold; margin:0;">${currentOwner}</p>
          </div>
        </div>
      </div>
    </div>
    ${negosiasiSection}
    <div class="page-break">
      <div class="card">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000; margin: 6px 0 12px;"></div>
        <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
          <tr>
            <td style="width: 50%; vertical-align: top;">
              <strong>Surat Pesanan (SP) Pengadaan Barang/Jasa</strong>
            </td>
            <td style="width: 50%; vertical-align: top;">
              <div style="display: grid; grid-template-columns: 115px 10px 1fr; line-height: 1.4;">
                <span>Nama Toko / Pribadi</span><span>:</span><span style="font-weight: bold;">${currentShopName}</span>
                <span>Nomor SP</span><span>:</span><span>400.3/ ${nomorNotaFinal}-SP/2026</span>
                <span>Tanggal SP</span><span>:</span><span>${tglDokumen}</span>
              </div>
            </td>
          </tr>
        </table>
        <div style="display: grid; grid-template-columns: 200px 10px 1fr; font-size: 11px; line-height: 1.4; margin-top: 8px;">
          <span>WAKTU PENGERJAAN PESANAN</span><span>:</span><span>1 hari</span>
          <span>WAKTU PENYELESAIAN PESANAN</span><span>:</span><span>1 hari</span>
        </div>
        <div style="font-weight: bold; font-size: 12px; margin-top: 12px; text-transform: uppercase; text-align: center;">Rincian Pesanan</div>
        <table class="table-w" style="border: 1px solid black; font-size: 11px;">
          <thead>
            <tr style="font-weight: bold; text-align: center;">
              <th style="padding: 5px; border: 1px solid black; width: 5%;">No.</th>
              <th style="padding: 5px; border: 1px solid black; width: 45%;">Uraian</th>
              <th style="padding: 5px; border: 1px solid black; width: 12%;">QTY</th>
              <th style="padding: 5px; border: 1px solid black; width: 10%;">Satuan</th>
              <th style="padding: 5px; border: 1px solid black; width: 13%;">Harga Satuan</th>
              <th style="padding: 5px; border: 1px solid black; width: 15%;">Total Harga</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsNotaHtml}
            <tr style="font-weight: bold;">
              <td colspan="5" style="padding: 5px; border: 1px solid black; text-align: center;">TOTAL PEMBAYARAN</td>
              <td style="padding: 5px; border: 1px solid black; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 10px; font-style: italic; padding: 5px; border: 1px solid black; border-top: none; margin-bottom: 20px; font-family: serif;">
          Terbilang: ${terbilangStr}
        </div>
        <div class="ttd-keep" style="margin-top: 22px;">
          <table class="ttd-table" style="font-size: 11px; text-align: center;">
            <tr>
              <td style="width: 40%; padding: 0; vertical-align: bottom;">
                <p style="margin: 0; text-align: center;">Penyedia</p>
              </td>
              <td style="width: 20%;"></td>
              <td style="width: 40%; padding: 0; vertical-align: bottom;">
                <p style="margin: 0 0 2px 0; text-align: center;">Bandung Barat, ${tglDokumen}</p>
                <p style="margin: 0; text-align: center;">Pelaksana PBJ</p>
              </td>
            </tr>
            <tr>
              <td style="padding: 0; vertical-align: middle;">${ttdOwner(50)}</td>
              <td></td>
              <td style="padding: 0; vertical-align: middle;">${ttdPbj(50)}</td>
            </tr>
            <tr>
              <td style="padding: 0; vertical-align: top;">
                <p style="font-weight: bold; margin: 0; text-align: center;">${currentOwner}</p>
              </td>
              <td></td>
              <td style="padding: 0; vertical-align: top;">
                <p style="font-weight: bold; margin: 0; text-align: center;">${identitas.namaPbj}</p>
                ${identitas.nipPbj ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${identitas.nipPbj}</p>` : ''}
              </td>
            </tr>
          </table>
          <div style="text-align: center; margin-top: 20px; font-size: 11px;">
            <p style="margin: 0; text-align: center;">Mengetahui</p>
            <p style="margin: 0; text-align: center;">Kepala ${identitas.namaSekolah}</p>
            ${ttdKepsek(50)}
            <p style="font-weight: bold; margin:0; text-align: center;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10px; margin:0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </div>
        </div>
      </div>
    </div>

    <div class="page-break">
      <div class="card">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000; margin: 6px 0 12px;"></div>
        <div style="text-align: center; margin: 10px 0 15px;">
          <h2 style="font-size: 13px; font-weight: bold; text-decoration: underline; margin: 0;">BERITA ACARA SERAH TERIMA BARANG/JASA</h2>
          <p style="font-size: 11px; margin: 2px 0 0;">No. 400.3/ ${nomorNotaFinal}-BAST/2026</p>
        </div>
        <p style="font-size: 11px; line-height: 1.5;">Pada hari ini <strong>${tglDokumen}</strong>, kami masing-masing bertanda tangan di bawah ini:</p>
        <table style="width: 100%; font-size: 11px; margin-left: 15px; margin-bottom: 12px; line-height: 1.4;">
          <tr><td style="width: 22px;">1.</td><td style="width: 80px;">Nama</td><td style="width: 10px;">:</td><td style="font-weight: bold;">${currentOwner}</td></tr>
          <tr><td></td><td>Jabatan</td><td>:</td><td>Owner / Penyedia</td></tr>
          <tr><td></td><td>Alamat</td><td>:</td><td>${currentShopAddress}</td></tr>
          <tr><td></td><td colspan="3" style="padding: 2px 0 6px; font-style: italic;">Selanjutnya disebut <strong>PIHAK PERTAMA (I)</strong></td></tr>
          <tr><td>2.</td><td>Nama</td><td>:</td><td style="font-weight: bold;">${identitas.namaPbj}</td></tr>
          ${identitas.nipPbj ? `<tr><td></td><td>NIP</td><td>:</td><td>${identitas.nipPbj}</td></tr>` : ''}
          <tr><td></td><td>Jabatan</td><td>:</td><td>Pelaksana PBJ</td></tr>
          <tr><td></td><td colspan="3" style="padding-top: 2px; font-style: italic;">Selanjutnya disebut <strong>PIHAK KEDUA (II)</strong></td></tr>
        </table>
        <p style="font-size: 11px; line-height: 1.4;">PIHAK PERTAMA telah menyerahkan barang/peralatan kepada PIHAK KEDUA dengan rincian sebagai berikut:</p>
        <table class="table-w" style="border: 1px solid black; font-size: 10.5px;">
          <thead>
            <tr style="font-weight: bold; text-align: center;">
              <th rowspan="2" style="padding: 5px; border: 1px solid black; width: 5%;">No.</th>
              <th rowspan="2" style="padding: 5px; border: 1px solid black; width: 40%;">Uraian</th>
              <th rowspan="2" style="padding: 5px; border: 1px solid black; width: 13%;">Harga</th>
              <th colspan="3" style="padding: 3px; border: 1px solid black;">Kuantitas</th>
              <th rowspan="2" style="padding: 5px; border: 1px solid black; width: 15%;">Total Harga</th>
            </tr>
            <tr style="font-weight: bold; text-align: center;">
              <th style="padding: 3px; border: 1px solid black; font-size: 9.5px;">Pesan</th>
              <th style="padding: 3px; border: 1px solid black; font-size: 9.5px;">Terima</th>
              <th style="padding: 3px; border: 1px solid black; font-size: 9.5px;">Catatan</th>
            </tr>
          </thead>
          <tbody>
            ${listRowsBastHtml}
            <tr style="font-weight: bold;">
              <td colspan="6" style="padding: 5px; border: 1px solid black; text-align: center;">TOTAL PEMBAYARAN</td>
              <td style="padding: 5px; border: 1px solid black; text-align: right;">Rp ${fmt(totalAkumulasi)}</td>
            </tr>
          </tbody>
        </table>
        <div style="font-size: 10px; font-style: italic; padding: 5px; border: 1px solid black; border-top: none; margin-bottom: 14px; font-family: serif;">
          Terbilang: ${terbilangStr}
        </div>
        <div class="closing-keep">
          <p style="font-size: 11px; line-height: 1.5; margin-bottom: 18px; text-align: justify;">
            Berita Acara Serah Terima ini berfungsi sebagai bukti serah terima hasil pekerjaan kepada PIHAK KEDUA, untuk selanjutnya dicatat pada buku penerimaan barang sekolah.
          </p>
          <table class="ttd-table" style="text-align: center; font-size: 11px;">
            <tr>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Yang Menerima</p>
                <p style="font-weight: bold; margin: 0; text-align: center;">PIHAK KEDUA</p>
                ${ttdPbj(50)}
                <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${identitas.namaPbj}</p>
                ${identitas.nipPbj ? `<p style="font-size: 10px; margin: 0; text-align: center;">NIP. ${identitas.nipPbj}</p>` : ''}
              </td>
              <td style="width: 10%;"></td>
              <td style="width: 45%; padding: 0;">
                <p style="margin: 0; text-align: center;">Yang Menyerahkan</p>
                <p style="font-weight: bold; margin: 0; text-align: center;">PIHAK PERTAMA</p>
                ${ttdOwner(50)}
                <p style="font-weight: bold; margin: 0; text-align: center;">${currentOwner}</p>
              </td>
            </tr>
          </table>
        </div>
      </div>
    </div>

    <div class="page-break">
      <div class="card">
        ${kopBlock}
        <div style="width: 100%; height: 1.5px; background-color: #000; margin: 6px 0 12px;"></div>
        <div style="text-align: center; margin: 10px 0 15px;">
          <h2 style="font-size: 13px; font-weight: bold; text-decoration: underline; margin: 0;">SURAT HASIL PEMERIKSAAN</h2>
          <p style="font-size: 11px; margin: 2px 0 0;">No. 400.3/ ${nomorNotaFinal}-SHP/2026</p>
        </div>
        <p style="font-size: 11px; margin-bottom: 5px;">Pada hari ini, sesuai dengan:</p>
        <table style="width: 100%; font-size: 11px; margin-left: 15px; margin-bottom: 12px; line-height: 1.4;">
          <tr><td style="width: 160px;">Nomor Surat Pesanan</td><td style="width: 10px;">:</td><td>400.3/ ${nomorNotaFinal}-SP/2026</td></tr>
          <tr><td>Tanggal</td><td>:</td><td>${tglDokumen}</td></tr>
          <tr><td>Nama Pekerjaan</td><td>:</td><td>Pengadaan Barang/Jasa di Sekolah</td></tr>
        </table>
        <p style="font-size: 11px; margin-bottom: 5px;">Yang bertanda tangan di bawah ini:</p>
        <table style="width: 100%; font-size: 11px; margin-left: 15px; margin-bottom: 12px; line-height: 1.4;">
          <tr><td style="width: 160px;">Nama</td><td style="width: 10px;">:</td><td style="font-weight: bold;">${identitas.namaPbj}</td></tr>
          <tr><td>Jabatan</td><td>:</td><td>Pelaksana PBJ</td></tr>
          <tr><td>Nama Satuan Pendidikan</td><td>:</td><td>${identitas.namaSekolah}</td></tr>
        </table>
        <div class="closing-keep">
          <p style="font-size: 11px; line-height: 1.5; text-align: justify; margin-bottom: 16px;">
            Telah melakukan pemeriksaan terhadap hasil pekerjaan sesuai dengan pesanan yang dimaksud pada Rincian Pekerjaan.
          </p>
          <table class="ttd-table" style="font-size: 11px; text-align: center; margin-bottom: 20px;">
            <tr>
              <td style="width: 50%; font-weight: bold;">PIHAK PERTAMA${ttdOwner(48)}</td>
              <td style="width: 50%; font-weight: bold;">PIHAK KEDUA${ttdPbj(48)}</td>
            </tr>
            <tr>
              <td style="font-weight: bold; text-decoration: underline;">${currentOwner}</td>
              <td style="font-weight: bold; text-decoration: underline;">${identitas.namaPbj}</td>
            </tr>
          </table>
        </div>
        <p style="font-size: 11px; font-weight: bold; margin-bottom: 5px;">Rincian Pekerjaan:</p>
        <table style="width: 100%; font-size: 11px; border-collapse: collapse; border: 1px solid #000;">
          <thead>
            <tr>
              <th style="border: 1px solid #000; padding: 5px; width: 40px;">No.</th>
              <th style="border: 1px solid #000; padding: 5px;">Nama Barang/Jasa</th>
              <th style="border: 1px solid #000; padding: 5px; width: 85px;">Jumlah</th>
              <th style="border: 1px solid #000; padding: 5px; width: 100px;">Spesifikasi</th>
              <th style="border: 1px solid #000; padding: 5px; width: 90px;">Kondisi</th>
            </tr>
          </thead>
          <tbody>${listRowsShpHtml}</tbody>
        </table>
      </div>
    </div>
    ${spkSection}
    ${notaWarungSection}
  </body>
  </html>`;
}

export function buildKwitansiPrintHtml(params: {
  totalNominal: number;
  keteranganBayar: string;
  toko: ShopProfile;
  identitas: IdentitasSekolah;
  titimangsaInput?: string;
  signatures?: Partial<SignaturesConfig>;
}): string {
  const { totalNominal, keteranganBayar, toko, identitas, titimangsaInput, signatures } = params;
  const teksTerbilang = formatTerbilang(totalNominal);

  let tglTitimangsaTeks = '';
  if (titimangsaInput) {
    const d = new Date(titimangsaInput);
    if (!isNaN(d.getTime())) {
      tglTitimangsaTeks = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  }
  if (!tglTitimangsaTeks) {
    tglTitimangsaTeks = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }

  const finalLogoSrc = toko.logo_render_url || toko.logo_toko || '';

  return `<!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Kwitansi Resmi BOSP - ${identitas.namaSekolah}</title>
    <style>
      @page { size: A4 portrait; margin: 15mm 10mm; }
      * { box-sizing: border-box; }
      body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; font-size: 11px; padding: 10px; color: #000; background: #fff; }
      .kwitansi-box { border: 2px solid #000; padding: 16px 20px; width: 100%; max-width: 750px; margin: 0 auto; background: #fff; page-break-inside: avoid !important; break-inside: avoid !important; }
      .row-data { display: flex; margin-bottom: 8px; align-items: flex-start; }
      .label { width: 150px; font-weight: bold; }
      .titik-dua { width: 20px; text-align: center; }
      .value { flex: 1; border-bottom: 1px dotted #000; padding-bottom: 1px; }
      .nominal-box { background: #f3f4f6; border: 1px solid #000; padding: 6px 12px; font-weight: bold; font-size: 10px; margin: 12px 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .ttd-container { display: flex; justify-content: space-between; margin-top: 20px; text-align: center; font-size: 11px; page-break-inside: avoid !important; break-inside: avoid !important; }
      .ttd-col { width: 32%; page-break-inside: avoid !important; break-inside: avoid !important; }
    </style>
  </head>
  <body>
    <div class="kwitansi-box">
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px; border-bottom: 2px solid #000;">
        <tr>
          <td style="width: 180px; text-align: left; vertical-align: middle; padding-bottom: 8px;">
            ${finalLogoSrc ? `<img src="${finalLogoSrc}" style="max-height: 48px; max-width: 170px; object-fit: contain; display: block;" alt="Logo Toko">` : ''}
          </td>
          <td style="text-align: center; vertical-align: middle; padding-bottom: 8px;">
            <h2 style="margin: 0; font-size: 16px; font-weight: bold; letter-spacing: 1.5px;">KWITANSI</h2>
          </td>
          <td style="width: 180px;"></td>
        </tr>
      </table>

      <div class="row-data"><div class="label">Sudah Terima Dari</div><div class="titik-dua">:</div><div class="value">Bendahara ${identitas.namaSekolah}</div></div>
      <div class="row-data"><div class="label">Uang Sejumlah</div><div class="titik-dua">:</div><div class="value" style="font-style: italic; font-weight: bold;">Rp ${fmt(totalNominal)}</div></div>
      <div class="row-data"><div class="label">Untuk Pembayaran</div><div class="titik-dua">:</div><div class="value" style="font-weight: bold; color: #1e3a8a;">${keteranganBayar}</div></div>

      <div class="nominal-box">Terbilang: ${teksTerbilang}</div>

      <table style="width: 100%; border-collapse: collapse; margin-top: 20px; text-align: center; font-size: 11px; page-break-inside: avoid !important; break-inside: avoid !important;">
        <tr>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">Mengetahui,<br>Kepala Sekolah</td>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">Setuju Dibayar,<br>Bendahara BOSP</td>
          <td style="width: 33.33%; vertical-align: bottom; padding: 0 4px;">Bandung Barat, ${tglTitimangsaTeks}<br>Penerima / Toko: <strong>${toko.nama_toko}</strong></td>
        </tr>
        <tr>
          <td style="vertical-align: middle; padding: 0 4px;">${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}</td>
          <td style="vertical-align: middle; padding: 0 4px;">${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.bendahara })}</td>
          <td style="vertical-align: middle; padding: 0 4px;">${renderSignatureSlotHtml(signatures?.owner, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.owner })}</td>
        </tr>
        <tr>
          <td style="vertical-align: top; padding: 0 4px;">
            <strong>${identitas.namaKepsek}</strong><br>
            ${identitas.nipKepsek ? `<span style="font-size: 10px;">NIP. ${identitas.nipKepsek}</span>` : ''}
          </td>
          <td style="vertical-align: top; padding: 0 4px;">
            <strong>${identitas.namaBendahara}</strong><br>
            ${identitas.nipBendahara ? `<span style="font-size: 10px;">NIP. ${identitas.nipBendahara}</span>` : ''}
          </td>
          <td style="vertical-align: top; padding: 0 4px;">
            <strong>${toko.pemilik_toko || '_____________________'}</strong><br>
            <span style="font-size: 10px;">Tanda Tangan & Cap Toko</span>
          </td>
        </tr>
      </table>
    </div>
  </body>
  </html>`;
}

export function buildSppdPrintHtml(params: {
  pegawai: string;
  nipPegawai: string;
  jabatanPegawai: string;
  agenda: string;
  tempat: string;
  tglBerangkat: string;
  tglKembali: string;
  noSurat: string;
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
}): string {
  const {
    pegawai,
    nipPegawai,
    jabatanPegawai,
    agenda,
    tempat,
    tglBerangkat,
    tglKembali,
    noSurat,
    identitas,
    customKopHtml,
    signatures,
  } = params;

  let lamaHari = '1 (satu)';
  if (tglBerangkat && tglKembali) {
    const start = new Date(tglBerangkat);
    const end = new Date(tglKembali);
    const diffDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays > 0) lamaHari = String(diffDays);
  }

  const formatTgl = (tgl: string) => (tgl ? tgl.split('-').reverse().join('-') : '...............');
  const kopSurat = getKopSuratBlock(customKopHtml);

  return `<!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Cetak SPPD - ${pegawai}</title>
    <style>
      @page { size: A4 portrait; margin: 12mm 15mm 12mm 18mm; }
      body { font-family: Arial, sans-serif; font-size: 10.5pt; color: #000; line-height: 1.25; margin: 0; }
      .page-sppd { page-break-after: always; }
      .page-sppd:last-child { page-break-after: avoid; }
      .tengah { text-align: center; }
      .bold { font-weight: bold; }
      .underline { text-decoration: underline; }
      .kop-surat-wrapper { border-bottom: 3px solid #000; margin-bottom: 8px; padding-bottom: 4px; }
      table.tabel-sppd { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10pt; }
      table.tabel-sppd tr { page-break-inside: avoid !important; break-inside: avoid !important; }
      table.tabel-sppd th, table.tabel-sppd td { border: 1px solid #000; padding: 4px 6px; vertical-align: top; }
      .ttd-keep, .closing-keep, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
      table.ttd-table { width: 100%; border-collapse: collapse; }
      table.ttd-table td { vertical-align: top; }
      .ttd-area { float: right; width: 250px; text-align: left; margin-top: 14px; font-size: 10.5pt; page-break-inside: avoid !important; break-inside: avoid !important; }
      .ttd-kiri { float: left; width: 250px; text-align: left; margin-top: 14px; font-size: 10.5pt; page-break-inside: avoid !important; break-inside: avoid !important; }
      .ttd-clear { clear: both; }
    </style>
  </head>
  <body>
    <div class="page-sppd">
      <div class="kop-surat-wrapper">${kopSurat}</div>
      <div class="tengah" style="margin: 12px 0;">
        <div class="bold underline" style="font-size: 12pt;">SURAT TUGAS</div>
        <div style="font-size: 10pt;">Nomor : ${noSurat}</div>
      </div>
      <p>Yang bertanda tangan di bawah ini selaku Kepala ${identitas.namaSekolah} memberikan tugas kepada:</p>
      <table style="width: 90%; margin-left: 5%; margin-bottom: 10px;">
        <tr><td style="width: 28%;">Nama</td><td style="width: 3%;">:</td><td class="bold">${pegawai}</td></tr>
        <tr><td>NIP</td><td>:</td><td>${nipPegawai}</td></tr>
        <tr><td>Jabatan</td><td>:</td><td>${jabatanPegawai}</td></tr>
        <tr><td>Unit Kerja</td><td>:</td><td>${identitas.namaSekolah}</td></tr>
      </table>
      <p>Untuk mengikuti kegiatan <strong>${agenda}</strong> yang diselenggarakan di <strong>${tempat}</strong> selama ${lamaHari} hari.</p>
      <table style="width: 90%; margin-left: 5%; margin-bottom: 10px;">
        <tr><td style="width: 28%;">Berangkat Tanggal</td><td style="width: 3%;">:</td><td>${formatTgl(tglBerangkat)}</td></tr>
        <tr><td>Pulang Tanggal</td><td>:</td><td>${formatTgl(tglKembali)}</td></tr>
      </table>
      <div class="closing-keep">
        <p>Demikian surat tugas ini diberikan untuk dikerjakan dengan penuh tanggung jawab dan menyampaikan laporan tertulis setelah kegiatan selesai.</p>
        <table class="ttd-table" style="margin-top: 14px; font-size: 10.5pt;">
          <tr>
            <td style="width: 55%;"></td>
            <td style="width: 45%; text-align: left;">
              <div>
                Dikeluarkan di : Bandung Barat<br>
                Pada Tanggal &nbsp;&nbsp;: ${formatTgl(tglBerangkat)}<br>
                Kepala ${identitas.namaSekolah}
              </div>
              ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 48, spacerHeightPx: 48, align: 'left', scale: signatures?.scales?.kepsek })}
              <div class="bold underline">${identitas.namaKepsek}</div>
              <div>NIP. ${identitas.nipKepsek || '-'}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>

    <div class="page-sppd">
      <div class="kop-surat-wrapper">${kopSurat}</div>
      <table style="width: 100%; font-size: 9.5pt; margin-bottom: 6px;">
        <tr><td style="width: 60%;"></td><td style="width: 15%;">Lembar Ke<br>Nomor</td><td>: 1<br>: ${noSurat}</td></tr>
      </table>
      <div class="tengah bold" style="font-size: 11pt; margin-bottom: 6px;">SURAT PERINTAH PERJALANAN DINAS<br>( SPPD )</div>
      <table class="tabel-sppd">
        <tr><td style="width:4%; text-align:center;">1</td><td style="width:38%;">Pejabat yang memberi perintah</td><td>Kepala ${identitas.namaSekolah}</td></tr>
        <tr><td style="text-align:center;">2</td><td>Nama Pegawai yang diperintah</td><td>${pegawai}<br>NIP. ${nipPegawai}</td></tr>
        <tr><td style="text-align:center;">3</td><td>Jabatan</td><td>${jabatanPegawai}</td></tr>
        <tr><td style="text-align:center;">4</td><td>Maksud Perjalanan Dinas</td><td>${agenda}</td></tr>
        <tr><td style="text-align:center;">5</td><td>Alat angkut yang dipergunakan</td><td>Kendaraan Umum / Pribadi</td></tr>
        <tr><td style="text-align:center;">6</td><td>a. Tempat Berangkat<br>b. Tempat Tujuan</td><td>${identitas.namaSekolah}<br>${tempat}</td></tr>
        <tr><td style="text-align:center;">7</td><td>a. Lamanya Perjalanan<br>b. Berangkat tanggal<br>c. Kembali tanggal</td><td>${lamaHari} hari<br>${formatTgl(tglBerangkat)}<br>${formatTgl(tglKembali)}</td></tr>
        <tr><td style="text-align:center;">8</td><td>Pengikut</td><td>-</td></tr>
        <tr><td style="text-align:center;">9</td><td>Pembebanan Anggaran<br>a. Instansi<br>b. Mata Anggaran</td><td><br>${identitas.namaSekolah}<br>BOSP</td></tr>
        <tr><td style="text-align:center;">10</td><td>Keterangan lain-lain</td><td>-</td></tr>
      </table>
      <table class="ttd-table" style="margin-top: 14px; font-size: 10.5pt;">
        <tr>
          <td style="width: 48%; text-align: left; vertical-align: bottom;">
            Pegawai yang diberi perintah
          </td>
          <td style="width: 4%;"></td>
          <td style="width: 48%; text-align: left; vertical-align: bottom;">
            Dikeluarkan di : Bandung Barat<br>
            Pada Tanggal &nbsp;&nbsp;: ${formatTgl(tglBerangkat)}<br>
            Kepala ${identitas.namaSekolah}
          </td>
        </tr>
        <tr>
          <td style="text-align: left; vertical-align: middle;">${renderSignatureSlotHtml(undefined, { heightPx: 46, spacerHeightPx: 46, align: 'left' })}</td>
          <td></td>
          <td style="text-align: left; vertical-align: middle;">${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, align: 'left', scale: signatures?.scales?.kepsek })}</td>
        </tr>
        <tr>
          <td style="text-align: left; vertical-align: top;">
            <div class="bold underline">${pegawai}</div>
            <div>NIP. ${nipPegawai}</div>
          </td>
          <td></td>
          <td style="text-align: left; vertical-align: top;">
            <div class="bold underline">${identitas.namaKepsek}</div>
            <div>NIP. ${identitas.nipKepsek || '-'}</div>
          </td>
        </tr>
      </table>
    </div>

    <div class="page-sppd">
      <table style="width:100%; border-collapse:collapse; border:2px solid #000; font-size:10.5pt;">
        <tr style="page-break-inside: avoid; break-inside: avoid;">
          <td style="border:1px solid #000; width:50%; padding:6px;"></td>
          <td style="border:1px solid #000; width:50%; padding:6px; vertical-align:top;">
            <table style="width:100%; border:none;">
              <tr><td style="width:36%;">SPPD No.</td><td style="width:4%;">:</td><td>${noSurat}</td></tr>
              <tr><td>Berangkat dari</td><td>:</td><td>${identitas.namaSekolah}</td></tr>
              <tr><td>Pada tanggal</td><td>:</td><td>${formatTgl(tglBerangkat)}</td></tr>
              <tr><td>Ke</td><td>:</td><td>${tempat}</td></tr>
            </table>
            <div class="tengah" style="margin-top:16px;">Kepala ${identitas.namaSekolah}</div>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}
            <div class="tengah bold underline">${identitas.namaKepsek}</div>
            <div class="tengah">NIP. ${identitas.nipKepsek || '-'}</div>
          </td>
        </tr>
        <tr style="page-break-inside: avoid; break-inside: avoid;">
          <td style="border:1px solid #000; padding:6px; vertical-align:top;">
            <div>I. Tiba di : ${tempat}</div>
            <div>Pada tanggal : ${formatTgl(tglBerangkat)}</div>
            <div style="margin-top:60px; text-align:center;">...........................................<br>NIP. ......................................</div>
          </td>
          <td style="border:1px solid #000; padding:6px; vertical-align:top;">
            <div>II. Berangkat dari : ${tempat}</div>
            <div>Pada tanggal : ${formatTgl(tglKembali)}</div>
            <div style="margin-top:60px; text-align:center;">...........................................<br>NIP. ......................................</div>
          </td>
        </tr>
        <tr style="page-break-inside: avoid; break-inside: avoid;">
          <td style="border:1px solid #000; padding:6px; vertical-align:top;">
            <div>III. Tiba kembali di : ${identitas.namaSekolah}</div>
            <div>Pada tanggal : ${formatTgl(tglKembali)}</div>
          </td>
          <td style="border:1px solid #000; padding:6px; vertical-align:top;">
            <p style="margin:0 0 12px 0; text-align:justify;">Telah diperiksa, dengan keterangan bahwa perjalanan tersebut benar dilakukan atas perintahnya dan semata-mata untuk kepentingan jabatan.</p>
            <div class="tengah">Kepala ${identitas.namaSekolah}</div>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}
            <div class="tengah bold underline">${identitas.namaKepsek}</div>
            <div class="tengah">NIP. ${identitas.nipKepsek || '-'}</div>
          </td>
        </tr>
      </table>
    </div>
  </body>
  </html>`;
}

export function buildRapatBodyHtml(params: {
  agenda: string;
  rincianAgenda: string;
  hasilRapat: string;
  noSurat: string;
  tglUndangan: string;
  tanggal: string;
  waktu: string;
  tempat: string;
  identitas: IdentitasSekolah;
  ptkList: PtkRecord[];
  customKopHtml: string;
  fotoBase64Array: string[];
  signatures?: Partial<SignaturesConfig>;
}): string {
  const {
    agenda,
    rincianAgenda,
    hasilRapat,
    noSurat,
    tglUndangan,
    tanggal,
    waktu,
    tempat,
    identitas,
    ptkList,
    customKopHtml,
    fotoBase64Array,
    signatures,
  } = params;

  const formatIndo = (val: string) => {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const formatHariTgl = (val: string) => {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime())
      ? val
      : d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  const strTglUndangan = tglUndangan ? formatIndo(tglUndangan) : formatIndo(new Date().toISOString());
  const strHariTglRapat = tanggal ? formatHariTgl(tanggal) : formatHariTgl(new Date().toISOString());
  const strTglRapat = tanggal ? formatIndo(tanggal) : formatIndo(new Date().toISOString());

  const kopHtml =
    customKopHtml && customKopHtml.trim().length > 10
      ? `<div class="rapat-kop" style="text-align:center; width:100%; margin-bottom:12px; border-bottom: 2px solid #000; padding-bottom: 6px; max-height: 130px; overflow: hidden;">${customKopHtml}</div>`
      : `<div style="text-align:center; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 14px;">
          <h3 style="margin:0; font-size:12pt; font-weight:normal;">PEMERINTAH KABUPATEN BANDUNG BARAT</h3>
          <h2 style="margin:0; font-size:14pt; font-weight:bold;">DINAS PENDIDIKAN</h2>
          <h2 style="margin:0; font-size:13pt; font-weight:bold;">${identitas.namaSekolah.toUpperCase()}</h2>
        </div>`;

  const escapeRapatText = (raw: string) =>
    String(raw || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeAgenda = escapeRapatText(agenda);
  const safeNoSurat = escapeRapatText(noSurat);
  const safeWaktu = escapeRapatText(waktu);
  const safeTempat = escapeRapatText(tempat);

  const agendaLines = rincianAgenda
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '').trim())
    .filter(Boolean);

  const agendaHtmlList =
    agendaLines.length > 0
      ? `<ol style="margin: 5px 0 15px 20px; padding: 0;">${agendaLines
          .map((i) => `<li>${escapeRapatText(i)}</li>`)
          .join('')}</ol>`
      : `<ol style="margin: 5px 0 15px 20px; padding: 0;">
        <li>Pembahasan hasil belajar dan kegiatan satuan pendidikan.</li>
        <li>${safeAgenda}.</li>
        <li>Penetapan hasil keputusan rapat secara bersama.</li>
      </ol>`;

  const hasilRapatText = hasilRapat.trim()
    ? escapeRapatText(hasilRapat.trim()).replace(/\r?\n/g, '<br>')
    : 'Setelah dilakukan pembahasan, musyawarah, dan mufakat bersama seluruh peserta rapat, diputuskan dan ditetapkan bahwa seluruh rangkaian kegiatan disepakati sesuai ketentuan yang berlaku di satuan pendidikan.';

  const totalBaris = Math.max(12, ptkList.length);
  let barisPtkHtml = '';
  for (let i = 0; i < totalBaris; i++) {
    const ptk = ptkList[i];
    barisPtkHtml += `
      <tr style="page-break-inside: avoid; break-inside: avoid;">
        <td style="text-align:center; padding:4px 6px;">${i + 1}</td>
        <td style="padding:4px 6px;">${ptk?.nama || ''}</td>
        <td style="padding:4px 6px;">${ptk?.jabatan || ''}</td>
        <td style="text-align:center; padding:4px 6px;">${ptk ? 'Ya / Tidak' : ''}</td>
        <td style="padding:4px 6px; text-align:left; font-size: 9pt;">${i + 1}.</td>
      </tr>`;
  }

  const gridFotoHtml =
    fotoBase64Array.length > 0
      ? `<div style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: center;">${fotoBase64Array
          .map(
            (src, idx) => `<div class="foto-card" style="width: 45%; border: 1px solid #aaa; padding: 5px; text-align: center; border-radius: 4px; page-break-inside: avoid; break-inside: avoid;">
              <img src="${src}" style="width: 100%; height: 200px; object-fit: cover;" alt="Dokumentasi ${idx + 1}">
              <p style="margin: 4px 0 0; font-size: 10pt; text-align: center;">Dokumentasi Kegiatan ${idx + 1}</p>
            </div>`
          )
          .join('')}</div>`
      : '<p style="text-align:center; font-style:italic; color:#666;">(Belum ada foto dokumentasi yang diunggah)</p>';

  return `
    ${kopHtml}
    <div style="text-align:center; font-weight:bold; font-size:12pt; text-decoration:underline; margin-bottom:15px;">SURAT UNDANGAN</div>
    <table style="width:100%; margin-bottom:12px; border-collapse: collapse;">
      <tr>
        <td style="width: 75px; vertical-align: top;">Nomor<br>Lampiran<br>Perihal</td>
        <td style="width: 15px; vertical-align: top;">:<br>:<br>:</td>
        <td style="vertical-align: top;">${safeNoSurat}<br>-<br><strong>Undangan ${safeAgenda}</strong></td>
        <td style="vertical-align: top; text-align: right;">Bandung Barat, ${strTglUndangan}</td>
      </tr>
    </table>
    <div style="margin: 20px 0;">Kepada Yang Terhormat<br><strong>Bapak/Ibu Guru & Staf</strong><br>di Tempat</div>
    <p>Dengan hormat,</p>
    <p>Sehubungan dengan adanya kegiatan serta beberapa hal yang perlu dibahas, maka kami mengundang Bapak/Ibu Guru beserta staf untuk mengikuti kegiatan yang akan dilaksanakan pada:</p>
    <table style="margin: 15px 0 15px 30px; width: 90%;">
      <tr><td style="width:140px;">Hari / Tanggal</td><td style="width:15px;">:</td><td><strong>${strHariTglRapat}</strong></td></tr>
      <tr><td>Jam</td><td>:</td><td>${safeWaktu}</td></tr>
      <tr><td>Tempat</td><td>:</td><td>${safeTempat}</td></tr>
      <tr><td>Acara / Kegiatan</td><td>:</td><td><strong>${safeAgenda}</strong></td></tr>
    </table>
    <div class="closing-keep" style="margin-top: 12px;">
      <p>Demikianlah undangan ini kami sampaikan. Mohon kesediaan Bapak/Ibu untuk hadir tepat waktu.</p>
      <table class="ttd-table" style="margin-top: 18px;">
        <tr>
          <td style="width: 58%;"></td>
          <td style="width: 42%; text-align: center;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${identitas.namaSekolah}</p>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}
            <p style="font-weight: bold; margin:0; text-decoration: underline; text-align: center;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10.5pt; margin:0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </td>
        </tr>
      </table>
    </div>

    <div class="page-break"></div>

    ${kopHtml}
    <div style="text-align:center; font-weight:bold; font-size:12pt; text-decoration:underline; margin-bottom:4px;">BERITA ACARA RAPAT</div>
    <div style="text-align:center; font-size:10.5pt; margin-bottom:12px;">Nomor: ${safeNoSurat}</div>
    <p>Pada hari ini <strong>${strHariTglRapat}</strong>, bertempat di <strong>${safeTempat}</strong>, telah dilaksanakan Rapat Sekolah.</p>
    <p>Rapat tersebut dipimpin oleh <strong>${identitas.namaKepsek}</strong> selaku Kepala Sekolah, dan dihadiri oleh para guru serta tenaga kependidikan sebagaimana tercantum dalam daftar hadir terlampir.</p>
    <p style="margin-bottom: 4px;"><strong>Agenda Rapat:</strong></p>
    ${agendaHtmlList}
    <p style="margin-bottom: 4px;"><strong>Hasil Rapat:</strong></p>
    <p>${hasilRapatText}</p>
    <div class="closing-keep" style="margin-top: 12px;">
      <p>Demikian Berita Acara Rapat ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana seharusnya.</p>
      <table class="ttd-table" style="margin-top: 20px;">
        <tr>
          <td style="width: 44%; text-align: center;">
            <p style="margin: 0; text-align: center;">&nbsp;</p>
            <p style="margin: 0; text-align: center;">Notulis / Sekretaris,</p>
            ${renderSignatureSlotHtml(undefined, { heightPx: 46, spacerHeightPx: 46 })}
            <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">( ........................................ )</p>
          </td>
          <td style="width: 12%;"></td>
          <td style="width: 44%; text-align: center;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${identitas.namaSekolah}</p>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}
            <p style="font-weight: bold; margin: 0; text-decoration: underline; text-align: center;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10.5pt; margin: 0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </td>
        </tr>
      </table>
    </div>

    <div class="page-break"></div>

    ${kopHtml}
    <div style="text-align:center; font-weight:bold; font-size:12pt; margin-bottom:12px;">DAFTAR HADIR</div>
    <table style="width:100%; margin-bottom:10px;">
      <tr><td style="width:130px;">Acara / Kegiatan</td><td style="width:15px;">:</td><td><strong>${safeAgenda}</strong></td></tr>
      <tr><td>Tempat</td><td>:</td><td>${safeTempat}</td></tr>
      <tr><td>Tanggal</td><td>:</td><td>${strTglRapat}</td></tr>
    </table>
    <table class="tabel-hadir">
      <thead>
        <tr>
          <th style="width: 5%;">No.</th>
          <th style="width: 40%;">Nama</th>
          <th style="width: 20%;">Jabatan</th>
          <th style="width: 15%;">Penerimaan<br>Konsumsi</th>
          <th style="width: 20%;">Tanda Tangan</th>
        </tr>
      </thead>
      <tbody>${barisPtkHtml}</tbody>
    </table>
    <div class="ttd-keep" style="margin-top: 20px;">
      <table class="ttd-table">
        <tr>
          <td style="width: 58%;"></td>
          <td style="width: 42%; text-align: center;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${identitas.namaSekolah}</p>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 44, spacerHeightPx: 44, scale: signatures?.scales?.kepsek })}
            <p style="font-weight: bold; margin:0; text-decoration: underline; text-align: center;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10.5pt; margin:0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </td>
        </tr>
      </table>
    </div>

    <div class="page-break"></div>

    ${kopHtml}
    <div style="text-align:center; font-weight:bold; font-size:12pt; text-decoration:underline; margin-bottom:4px;">DOKUMENTASI KEGIATAN RAPAT</div>
    <div style="text-align:center; font-size:10.5pt; margin-bottom:18px; color:#444;">Kegiatan: ${safeAgenda} (${strTglRapat})</div>
    ${gridFotoHtml}
    <div class="ttd-keep" style="margin-top: 28px;">
      <table class="ttd-table">
        <tr>
          <td style="width: 58%;"></td>
          <td style="width: 42%; text-align: center;">
            <p style="margin: 0; text-align: center;">Mengetahui,</p>
            <p style="margin: 0; text-align: center;">Kepala ${identitas.namaSekolah}</p>
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 44, spacerHeightPx: 44, scale: signatures?.scales?.kepsek })}
            <p style="font-weight: bold; margin:0; text-decoration: underline; text-align: center;">${identitas.namaKepsek}</p>
            ${identitas.nipKepsek ? `<p style="font-size: 10.5pt; margin:0; text-align: center;">NIP. ${identitas.nipKepsek}</p>` : ''}
          </td>
        </tr>
      </table>
    </div>`;
}

export function wrapRapatHtmlForPrint(bodyDokumen: string, agenda: string): string {
  const safeTitle = String(agenda || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Dokumen Rapat - ${safeTitle}</title>
    <style>
      @page { size: A4 portrait; margin: 1.2cm 1.6cm 1.4cm 1.6cm; }
      body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: #000; line-height: 1.38; margin: 0; }
      .page-break { page-break-before: always; break-before: page; }
      .rapat-kop img { max-height: 120px !important; width: auto !important; max-width: 100% !important; object-fit: contain; }
      .tabel-hadir { width: 100%; border-collapse: collapse; margin-top: 10px; }
      .tabel-hadir tr { page-break-inside: avoid !important; break-inside: avoid !important; }
      .tabel-hadir th, .tabel-hadir td { border: 1px solid #000; font-size: 10.5pt; }
      .tabel-hadir th { background-color: #f0f0f0; padding: 6px; text-align: center; }
      .ttd-keep, .closing-keep, .foto-card, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
      table.ttd-table { width: 100%; border-collapse: collapse; }
      table.ttd-table td { vertical-align: top; }
      p { text-align: justify; margin: 6px 0; }
    </style>
  </head>
  <body>${bodyDokumen}</body>
  </html>`;
}

function ensureRp(val: string | undefined): string {
  const clean = String(val || '0').trim();
  if (!clean || clean === '-') return clean || '-';
  return clean.toLowerCase().startsWith('rp') ? clean : `Rp ${clean}`;
}

export function buildRegisterKasPrintHtml(
  res: RegisterBulananData,
  namaBulanTeks: string,
  bulanAngka: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const tahun = new Date().getFullYear();
  const lastDay = new Date(tahun, parseInt(bulanAngka, 10) || 1, 0).getDate();
  const selisihNum = parseInt(String(res.selisih).replace(/[^0-9]/g, ''), 10) || 0;
  const teksPenjelasan =
    selisihNum === 0
      ? 'Tidak ada perbedaan/Saldo Kas Umum Sudah Sesuai'
      : 'disebabkan tidak ada pecahan uang pada saat transaksi.';

  return `<!DOCTYPE html>
  <html><head><title>Register Penutupan Kas - ${namaBulanTeks}</title>
  <style>
    @page { size: A4 portrait; margin: 1.2cm 1.6cm; }
    body { font-family: "Times New Roman", Times, serif; font-size: 10pt; color: #000; margin: 0; line-height: 1.25; }
    .header { text-align: center; font-weight: bold; font-size: 12pt; margin-bottom: 12px; text-transform: uppercase; }
    table.form-table { width: 100%; border-collapse: collapse; margin-top: 5px; }
    table.form-table tr { page-break-inside: avoid !important; break-inside: avoid !important; }
    table.form-table th, table.form-table td { border: 1px solid #000; padding: 3px 6px; vertical-align: middle; }
    table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
    table.ttd-table { width: 100%; border-collapse: collapse; }
    .text-center { text-align: center; } .text-right { text-align: right; } .bold { font-weight: bold; } .mt-10 { margin-top: 10px; }
  </style></head><body>
    <div class="header">REGISTER PENUTUPAN KAS<br>BULAN : ${namaBulanTeks.toUpperCase()}</div>
    <table style="width:100%; margin-bottom:10px;">
      <tr><td style="width:25%;">Nama Sekolah</td><td style="width:2%;">:</td><td class="bold">${res.identitas.namaSekolah || '-'}</td></tr>
      <tr><td>Pemegang Kas</td><td>:</td><td>${res.identitas.namaBendahara || '-'}</td></tr>
    </table>
    <table class="form-table">
      <tr><td width="55%">Nama Penutup Kas (Pemegang Kas)</td><td width="2%" class="text-center">:</td><td width="43%">${res.identitas.namaBendahara || '-'}</td></tr>
      <tr><td>Tanggal Penutupan Kas yang Lalu</td><td class="text-center">:</td><td>${res.tanggalLalu}</td></tr>
      <tr><td>Jumlah Total Penerimaan (D)</td><td class="text-center">:</td><td class="text-right">Rp ${res.jumlahpenerimaan}</td></tr>
      <tr><td>Jumlah Total Pengeluaran (K)</td><td class="text-center">:</td><td class="text-right">Rp ${res.jumlahpengeluaran}</td></tr>
      <tr class="bold"><td>Saldo Buku (A = D - K)</td><td class="text-center">:</td><td class="text-right">Rp ${res.saldobuku}</td></tr>
      <tr class="bold"><td>Saldo Kas (B)</td><td class="text-center">:</td><td class="text-right">Rp ${res.kasTunai}</td></tr>
    </table>
    <div class="mt-10 bold">Saldo B terdiri dari:</div>
    <table class="form-table">
      <tr class="bold text-center" style="background:#f9f9f9;"><td>Pecahan Uang / Rincian</td><td>Jumlah Lembar / Keping</td><td>Sub Jumlah (Rp)</td></tr>
      <tr><td>1. Uang Kertas 100.000</td><td class="text-center">${res.rincianUang.k100k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k100k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 50.000</td><td class="text-center">${res.rincianUang.k50k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k50k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 20.000</td><td class="text-center">${res.rincianUang.k20k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k20k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 10.000</td><td class="text-center">${res.rincianUang.k10k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k10k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 5.000</td><td class="text-center">${res.rincianUang.k5k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k5k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 2.000</td><td class="text-center">${res.rincianUang.k2k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k2k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Uang Kertas 1.000</td><td class="text-center">${res.rincianUang.k1k.lembar} Lembar</td><td class="text-right">Rp ${res.rincianUang.k1k.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr class="bold"><td>Sub Jumlah (1) Uang Kertas</td><td class="text-center">-</td><td class="text-right">${ensureRp(res.rincianUang.subKertas)}</td></tr>
      <tr><td>2. Keping Uang Logam 500</td><td class="text-center">${res.rincianUang.l500.lembar} Keping</td><td class="text-right">Rp ${res.rincianUang.l500.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Keping Uang Logam 200</td><td class="text-center">${res.rincianUang.l200.lembar} Keping</td><td class="text-right">Rp ${res.rincianUang.l200.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr><td>&nbsp;&nbsp;&nbsp;&nbsp;Keping Uang Logam 100</td><td class="text-center">${res.rincianUang.l100.lembar} Keping</td><td class="text-right">Rp ${res.rincianUang.l100.subtotal.toLocaleString('id-ID')}</td></tr>
      <tr class="bold"><td>Sub Jumlah (2) Uang Logam</td><td class="text-center">-</td><td class="text-right">${ensureRp(res.rincianUang.subLogam)}</td></tr>
      <tr><td>3. Saldo Bank / Surat Berharga dll</td><td class="text-center">-</td><td class="text-right">${ensureRp(res.bank)}</td></tr>
      <tr class="bold" style="background:#f2f2f2;"><td>Jumlah (1 + 2 + 3)</td><td class="text-center">-</td><td class="text-right">${ensureRp(res.jumlahKas)}</td></tr>
    </table>
    <table class="form-table mt-10">
      <tr><td width="30%">Perbedaan (A - B)</td><td width="2%" class="text-center">:</td><td width="68%">Rp ${res.selisih}</td></tr>
      <tr><td>Penjelasan perbedaan</td><td class="text-center">:</td><td>${teksPenjelasan}</td></tr>
    </table>
    <table class="ttd-table" style="margin-top: 24px;">
      <tr>
        <td style="text-align: center; width: 50%; vertical-align: bottom;">Yang diperiksa<br>Bendahara / Pemegang Kas</td>
        <td style="text-align: center; width: 50%; vertical-align: bottom;">Bandung Barat, ${lastDay} ${namaBulanTeks} ${tahun}<br>Yang memeriksa<br>Kepala Sekolah</td>
      </tr>
      <tr>
        <td style="text-align: center; vertical-align: middle;">${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.bendahara })}</td>
        <td style="text-align: center; vertical-align: middle;">${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}</td>
      </tr>
      <tr>
        <td style="text-align: center; vertical-align: top;"><strong>${res.identitas.namaBendahara || ''}</strong><br>NIP. ${res.identitas.nipBendahara || '-'}</td>
        <td style="text-align: center; vertical-align: top;"><strong>${res.identitas.namaKepsek || ''}</strong><br>NIP. ${res.identitas.nipKepsek || '-'}</td>
      </tr>
    </table>
  </body></html>`;
}

export function buildPemeriksaanKasPrintHtml(
  res: RegisterBulananData,
  namaBulanTeks: string,
  bulanAngka: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const tahun = new Date().getFullYear();
  const tglObj = new Date(tahun, parseInt(bulanAngka, 10) || 1, 0);
  const tglAkhir = tglObj.getDate();
  const namaHari = HARI_INDO[tglObj.getDay()];
  const tglTerbilang = angkaKeTerbilang(tglAkhir).toLowerCase();
  const tahunTerbilang = angkaKeTerbilang(tahun);

  return `<!DOCTYPE html>
  <html><head><title>Berita Acara Pemeriksaan Kas - ${namaBulanTeks}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 20mm; }
    body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #000; margin: 0; line-height: 1.4; }
    .header { text-align: center; font-weight: bold; font-size: 12pt; margin-bottom: 25px; text-transform: uppercase; }
    table.detail-table { width: 100%; border-collapse: collapse; margin: 5px 0; }
    table.detail-table td { padding: 2px 4px; vertical-align: top; }
    table.detail-table tr, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
    table.ttd-table { width: 100%; border-collapse: collapse; }
    .text-right { text-align: right; } .bold { font-weight: bold; }
  </style></head><body>
    <div class="header">BERITA ACARA PEMERIKSAAN KAS<br>BULAN : ${namaBulanTeks.toUpperCase()}</div>
    <p style="text-align: justify; margin-bottom: 12px;">Pada hari ini ${namaHari} tanggal ${tglTerbilang} bulan ${namaBulanTeks} tahun ${tahunTerbilang}. Yang bertanda tangan di bawah ini, saya Kepala Sekolah yang ditunjuk berdasarkan Surat Keputusan Nomor : ${res.identitas.skKepsek || '-'}</p>
    <table style="width:100%; margin-left: 60px; margin-bottom: 10px;">
      <tr><td style="width:120px;">Nama</td><td style="width:15px;">:</td><td class="bold">${res.identitas.namaKepsek || '-'}</td></tr>
      <tr><td>Jabatan</td><td>:</td><td>Kepala Sekolah</td></tr>
    </table>
    <p style="margin-bottom: 10px;">Melakukan pemeriksaan kas kepada :</p>
    <table style="width:100%; margin-left: 60px; margin-bottom: 10px;">
      <tr><td style="width:120px;">Nama</td><td style="width:15px;">:</td><td class="bold">${res.identitas.namaBendahara || '-'}</td></tr>
      <tr><td>Jabatan</td><td>:</td><td>Bendahara BOS</td></tr>
    </table>
    <p style="text-align: justify; margin-bottom: 15px;">yang berdasarkan Surat Keputusan Nomor : ${res.identitas.skBendahara || '-'} ditunjuk sebagai Bendahara Bantuan Operasional Sekolah Tingkat Sekolah Dasar Tahun Anggaran ${tahun}.</p>
    <p style="text-align: justify; margin-bottom: 8px;">Berdasarkan pemeriksaan kas serta bukti-bukti dalam pengurusan itu, kami menemukan kenyataan sebagai berikut:<br>Jumlah uang yang dihitung dihadapan Bendahara/Pemegang Kas adalah:</p>
    <table class="detail-table">
      <tr><td width="5%">a)</td><td width="55%">Uang kertas dan uang logam</td><td width="5%">Rp</td><td width="35%" class="text-right">${String(res.kasTunai || '0').replace(/^Rp\s*/i, '')}</td></tr>
      <tr><td>b)</td><td>Saldo Bank</td><td>Rp</td><td class="text-right">${String(res.bank || '0').replace(/^Rp\s*/i, '')}</td></tr>
      <tr><td>c)</td><td>Surat Berharga dll</td><td>Rp</td><td class="text-right">${res.suratBerharga && res.suratBerharga !== '0' ? String(res.suratBerharga).replace(/^Rp\s*/i, '') : '-'}</td></tr>
      <tr class="bold" style="border-top: 1px solid #000;"><td colspan="2" class="text-right" style="padding-right:10px;">Jumlah</td><td>Rp</td><td class="text-right">${String(res.jumlahKas || '0').replace(/^Rp\s*/i, '')}</td></tr>
      <tr><td colspan="4" style="height:15px;"></td></tr>
      <tr><td colspan="2">Saldo uang menurut Buku Kas Umum</td><td>Rp</td><td class="text-right">${String(res.saldobuku || '0').replace(/^Rp\s*/i, '')}</td></tr>
      <tr><td colspan="2">Perbedaan antara saldo kas dan saldo buku</td><td>Rp</td><td class="text-right">${res.selisih && res.selisih !== '0' ? String(res.selisih).replace(/^Rp\s*/i, '') : '-'}</td></tr>
    </table>
    <table class="ttd-table" style="margin-top: 32px;">
      <tr>
        <td style="text-align: left; width: 50%; vertical-align: bottom; padding-left: 30px;">Yang diperiksa<br>Bendahara/Pemegang Kas</td>
        <td style="text-align: left; width: 50%; vertical-align: bottom; padding-left: 30px;">Bandung Barat, ${tglAkhir} ${namaBulanTeks} ${tahun}<br>Yang memeriksa<br>Kepala Sekolah</td>
      </tr>
      <tr>
        <td style="text-align: left; vertical-align: middle; padding-left: 30px;">${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 48, spacerHeightPx: 48, align: 'left', scale: signatures?.scales?.bendahara })}</td>
        <td style="text-align: left; vertical-align: middle; padding-left: 30px;">${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 48, spacerHeightPx: 48, align: 'left', scale: signatures?.scales?.kepsek })}</td>
      </tr>
      <tr>
        <td style="text-align: left; vertical-align: top; padding-left: 30px;"><strong>${res.identitas.namaBendahara || ''}</strong><br>NIP. ${res.identitas.nipBendahara || '-'}</td>
        <td style="text-align: left; vertical-align: top; padding-left: 30px;"><strong>${res.identitas.namaKepsek || ''}</strong><br>NIP. ${res.identitas.nipKepsek || '-'}</td>
      </tr>
    </table>
  </body></html>`;
}

function escapeTaxPrintHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildTaxRecapPrintHtml(
  identitas: IdentitasSekolah,
  categories: TaxCategorySummary[],
  totalDipungut: number,
  totalDisetor: number,
  totalBelumSetor: number,
  sheetRows?: TaxSheetRow[],
  sourceLabel?: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const hasDetail = Array.isArray(sheetRows) && sheetRows.length > 0;
  const rowsHtml = categories
    .map(
      (c, i) => `
      <tr>
        <td style="border:1px solid #000; padding:5px 6px; text-align:center;">${i + 1}</td>
        <td style="border:1px solid #000; padding:5px 6px;">${escapeTaxPrintHtml(c.jenis)}</td>
        <td style="border:1px solid #000; padding:5px 6px; text-align:center;">${c.jumlahTransaksi}</td>
        <td style="border:1px solid #000; padding:5px 6px; text-align:right;">Rp ${fmt(c.dipungut)}</td>
        <td style="border:1px solid #000; padding:5px 6px; text-align:right;">Rp ${fmt(c.disetor)}</td>
        <td style="border:1px solid #000; padding:5px 6px; text-align:right;">Rp ${fmt(c.sisaBelumSetor)}</td>
      </tr>`
    )
    .join('');

  const detailTableHtml = hasDetail
    ? `
    <h3 style="margin:20px 0 8px; font-size:10.5pt; text-transform:uppercase;">Rincian Rekap Pajak (${sheetRows.length} Baris)</h3>
    <table style="font-size:8.5pt;">
      <thead>
        <tr>
          <th style="width:4%;">No</th>
          <th style="width:8%;">No. Reg</th>
          <th style="width:27%;">Uraian</th>
          <th style="width:10%;">Nilai Belanja</th>
          <th style="width:10%;">Jenis Setoran</th>
          <th style="width:10%;">Jumlah Setoran</th>
          <th style="width:10%;">Tgl Transaksi</th>
          <th style="width:6%;">MAP</th>
          <th style="width:8%;">Kode Billing</th>
          <th style="width:7%;">Tgl Bayar</th>
        </tr>
      </thead>
      <tbody>
        ${sheetRows
          .map(
            (r, idx) => `
          <tr>
            <td style="border:1px solid #000; padding:4px; text-align:center;">${escapeTaxPrintHtml(r.no || String(idx + 1))}</td>
            <td style="border:1px solid #000; padding:4px; text-align:center;">${escapeTaxPrintHtml(r.noRegistrasi || '-')}</td>
            <td style="border:1px solid #000; padding:4px; white-space:pre-line;">${escapeTaxPrintHtml(r.uraian || '-')}</td>
            <td style="border:1px solid #000; padding:4px; text-align:right; white-space:nowrap;">${r.nilaiBelanja > 0 ? `Rp ${fmt(r.nilaiBelanja)}` : '-'}</td>
            <td style="border:1px solid #000; padding:4px;">${escapeTaxPrintHtml(r.jenisSetoran || '-')}</td>
            <td style="border:1px solid #000; padding:4px; text-align:right; white-space:nowrap;">Rp ${fmt(r.jumlahSetoran)}</td>
            <td style="border:1px solid #000; padding:4px; white-space:nowrap;">${escapeTaxPrintHtml(r.tanggalTransaksi || '-')}</td>
            <td style="border:1px solid #000; padding:4px; text-align:center;">${escapeTaxPrintHtml(r.mataAnggaran || '-')}</td>
            <td style="border:1px solid #000; padding:4px;">${escapeTaxPrintHtml(r.kodeBilling || '-')}</td>
            <td style="border:1px solid #000; padding:4px; white-space:nowrap;">${escapeTaxPrintHtml(r.tanggalBayar || '-')}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`
    : '';

  return `<!DOCTYPE html>
  <html lang="id"><head><meta charset="UTF-8"><title>Rekapitulasi Pajak BOSP</title>
  <style>
    @page { size: ${hasDetail ? 'A4 landscape' : 'A4 portrait'}; margin: ${hasDetail ? '12mm' : '18mm'}; }
    body { font-family: Arial, sans-serif; font-size: ${hasDetail ? '9.5pt' : '11pt'}; color: #000; }
    h2 { text-align: center; margin-bottom: 4px; font-size: ${hasDetail ? '13pt' : '14pt'}; }
    p.sub { text-align: center; margin-top: 0; margin-bottom: 16px; font-size: ${hasDetail ? '9.5pt' : '11pt'}; }
    table { width: 100%; border-collapse: collapse; font-size: ${hasDetail ? '9pt' : '10.5pt'}; }
    tr, table.ttd-table, table.ttd-table tr, table.ttd-table td { page-break-inside: avoid !important; break-inside: avoid !important; }
    th { border: 1px solid #000; padding: 6px 5px; background: #f3f4f6; }
  </style></head><body>
    <h2>REKAPITULASI PAJAK DANA BOSP</h2>
    <p class="sub">${escapeTaxPrintHtml(identitas.namaSekolah)} · Tahun Anggaran ${new Date().getFullYear()}${
      sourceLabel ? `<br><span style="font-size:8.5pt; color:#444;">${escapeTaxPrintHtml(sourceLabel)}</span>` : ''
    }</p>
    <table>
      <thead>
        <tr>
          <th style="width:6%;">No</th>
          <th>Jenis Pajak</th>
          <th style="width:12%;">Transaksi</th>
          <th style="width:18%;">Dipungut</th>
          <th style="width:18%;">Disetor</th>
          <th style="width:18%;">Saldo Pajak</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr style="font-weight:bold; background:#f9fafb;">
          <td colspan="3" style="border:1px solid #000; padding:6px; text-align:center;">TOTAL</td>
          <td style="border:1px solid #000; padding:6px; text-align:right;">Rp ${fmt(totalDipungut)}</td>
          <td style="border:1px solid #000; padding:6px; text-align:right;">Rp ${fmt(totalDisetor)}</td>
          <td style="border:1px solid #000; padding:6px; text-align:right;">Rp ${fmt(totalBelumSetor)}</td>
        </tr>
      </tbody>
    </table>
    ${detailTableHtml}
    <table class="ttd-table" style="width:100%; margin-top:28px;">
      <tr>
        <td style="width:50%; text-align:center; vertical-align:bottom;">Mengetahui,<br>Kepala Sekolah</td>
        <td style="width:50%; text-align:center; vertical-align:bottom;">Bendahara BOSP</td>
      </tr>
      <tr>
        <td style="text-align:center; vertical-align:middle;">${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}</td>
        <td style="text-align:center; vertical-align:middle;">${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.bendahara })}</td>
      </tr>
      <tr>
        <td style="text-align:center; vertical-align:top;"><strong>${escapeTaxPrintHtml(identitas.namaKepsek)}</strong><br>${identitas.nipKepsek ? `NIP. ${escapeTaxPrintHtml(identitas.nipKepsek)}` : ''}</td>
        <td style="text-align:center; vertical-align:top;"><strong>${escapeTaxPrintHtml(identitas.namaBendahara)}</strong><br>${identitas.nipBendahara ? `NIP. ${escapeTaxPrintHtml(identitas.nipBendahara)}` : ''}</td>
      </tr>
    </table>
  </body></html>`;
}
