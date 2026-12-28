import { IdentitasSekolah, SignaturesConfig } from '../types/bosmart';
import { fmt, formatTanggalIndo, formatTerbilang } from './formatters';
import { renderSignatureSlotHtml } from './signatures';

export interface HonorRecipientItem {
  id: string;
  selected: boolean;
  nama: string;
  nip: string;
  jabatan: string;
  volume: string;
  bruto: number;
  potongan: number;
  keterangan: string;
}

export interface HonorDocumentMeta {
  judul: string;
  bulan: string;
  tahun: string;
  sumberDana: string;
  noBukti: string;
  tempatTtd: string;
  tanggalTtd: string;
}

export function escHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getKopDividerHtml(compact = false): string {
  const mt = compact ? '4px' : '6px';
  const mb = compact ? '8px' : '12px';
  return `<div style="width:100%; box-sizing:content-box; border-top:2.2px solid #000; border-bottom:1px solid #000; height:2px; margin:${mt} 0 ${mb} 0; padding:0; font-size:0; line-height:0;">&nbsp;</div>`;
}

export function getKopSekolahHtml(
  customKopHtml: string,
  identitas: IdentitasSekolah,
  compact = false
): string {
  const maxHeight = compact ? 74 : 118;
  const trimmed = (customKopHtml || '').trim();
  if (trimmed !== '') {
    const srcMatch = trimmed.match(/src=["']([^"']*)["']/i);
    if (srcMatch?.[1]) {
      return `
        <div class="kop-wrap" style="width:100%; text-align:center; margin:0; padding:0;">
          <img src="${srcMatch[1]}" alt="Kop Surat Sekolah" style="width:100%; max-width:100%; max-height:${maxHeight}px; height:auto; object-fit:contain; display:block; margin:0 auto;" />
        </div>
        ${getKopDividerHtml(compact)}`;
    }
    return `
      <div class="kop-wrap" style="width:100%; max-height:${maxHeight}px; overflow:hidden; margin:0; text-align:center;">
        ${trimmed}
      </div>
      ${getKopDividerHtml(compact)}`;
  }

  return `
    <div class="kop-fallback" style="text-align:center; padding-bottom:${compact ? '2px' : '4px'}; margin:0;">
      <div style="font-size:${compact ? '11pt' : '14pt'}; font-weight:bold; text-transform:uppercase; letter-spacing:0.4px; color:#000;">
        ${escHtml(identitas.namaSekolah || 'SATUAN PENDIDIKAN')}
      </div>
      ${
        identitas.npsn
          ? `<div style="font-size:${compact ? '8.5pt' : '9.5pt'}; color:#334155; margin-top:2px;">NPSN: ${escHtml(identitas.npsn)}</div>`
          : ''
      }
    </div>
    ${getKopDividerHtml(compact)}`;
}

function formatTtdDate(tanggalTtd: string): string {
  if (!tanggalTtd) return '-';
  return formatTanggalIndo(tanggalTtd);
}

export function buildDaftarHonorBodyHtml(
  items: HonorRecipientItem[],
  meta: HonorDocumentMeta,
  identitas: IdentitasSekolah,
  customKopHtml: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const kop = getKopSekolahHtml(customKopHtml, identitas, false);
  const totalBruto = items.reduce((s, r) => s + (Number(r.bruto) || 0), 0);
  const totalPotongan = items.reduce((s, r) => s + (Number(r.potongan) || 0), 0);
  const totalBersih = totalBruto - totalPotongan;
  const tglFormatted = formatTtdDate(meta.tanggalTtd);
  const tempat = (meta.tempatTtd || '').trim() || '........................';

  const rowsHtml = items
    .map((item, idx) => {
      const bruto = Number(item.bruto) || 0;
      const potongan = Number(item.potongan) || 0;
      const bersih = bruto - potongan;
      const isEven = (idx + 1) % 2 === 0;

      const ttdCell = isEven
        ? `<td style="border:1px solid #000; padding:6px 8px; vertical-align:middle; text-align:left; height:42px; font-size:9pt;">
             <div style="padding-left:46%;">${idx + 1}. ..............</div>
           </td>`
        : `<td style="border:1px solid #000; padding:6px 8px; vertical-align:middle; text-align:left; height:42px; font-size:9pt;">
             <div>${idx + 1}. ..............</div>
           </td>`;

      return `
        <tr>
          <td style="border:1px solid #000; padding:6px 5px; text-align:center; vertical-align:middle;">${idx + 1}</td>
          <td style="border:1px solid #000; padding:6px 7px; vertical-align:middle;">
            <div style="font-weight:bold; color:#000;">${escHtml(item.nama || '-')}</div>
            ${
              item.nip && item.nip !== '-'
                ? `<div style="font-size:8pt; color:#334155; margin-top:1px;">NIP/NUPTK: ${escHtml(item.nip)}</div>`
                : ''
            }
          </td>
          <td style="border:1px solid #000; padding:6px 7px; vertical-align:middle;">${escHtml(item.jabatan || '-')}</td>
          <td style="border:1px solid #000; padding:6px 6px; text-align:center; vertical-align:middle;">${escHtml(item.volume || '1 Bln')}</td>
          <td style="border:1px solid #000; padding:6px 7px; text-align:right; vertical-align:middle; white-space:nowrap;">Rp ${fmt(bruto)}</td>
          <td style="border:1px solid #000; padding:6px 7px; text-align:right; vertical-align:middle; white-space:nowrap;">${potongan > 0 ? `Rp ${fmt(potongan)}` : '-'}</td>
          <td style="border:1px solid #000; padding:6px 7px; text-align:right; vertical-align:middle; font-weight:bold; white-space:nowrap;">Rp ${fmt(bersih)}</td>
          ${ttdCell}
        </tr>`;
    })
    .join('');

  return `
    ${kop}
    <div style="text-align:center; margin-top:4px; margin-bottom:10px;">
      <div style="font-size:12.5pt; font-weight:bold; text-transform:uppercase; letter-spacing:0.3px;">
        ${escHtml(meta.judul || 'DAFTAR PENERIMA HONORARIUM')}
      </div>
      <div style="font-size:10pt; font-weight:bold; margin-top:2px;">
        ${escHtml(identitas.namaSekolah || '')}
      </div>
    </div>

    <table style="width:100%; border-collapse:collapse; margin-bottom:8px; font-size:9.5pt;">
      <tr>
        <td style="width:15%; padding:2px 0;">Bulan / Periode</td>
        <td style="width:2%; padding:2px 0;">:</td>
        <td style="width:38%; padding:2px 0; font-weight:bold;">${escHtml(meta.bulan)} ${escHtml(meta.tahun)}</td>
        <td style="width:15%; padding:2px 0;">Sumber Dana</td>
        <td style="width:2%; padding:2px 0;">:</td>
        <td style="width:28%; padding:2px 0; font-weight:bold;">${escHtml(meta.sumberDana || 'Dana BOSP Reguler')}</td>
      </tr>
      <tr>
        <td style="padding:2px 0;">Satuan Pendidikan</td>
        <td style="padding:2px 0;">:</td>
        <td style="padding:2px 0;">${escHtml(identitas.namaSekolah || '-')}</td>
        <td style="padding:2px 0;">No. Bukti / SK</td>
        <td style="padding:2px 0;">:</td>
        <td style="padding:2px 0;">${escHtml(meta.noBukti || '-')}</td>
      </tr>
    </table>

    <table class="tabel-honor" style="width:100%; border-collapse:collapse; font-size:9.2pt;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="border:1px solid #000; padding:7px 5px; width:4%; text-align:center;">No</th>
          <th style="border:1px solid #000; padding:7px 7px; width:24%; text-align:left;">Nama Penerima / NIP</th>
          <th style="border:1px solid #000; padding:7px 7px; width:16%; text-align:left;">Jabatan / Tugas</th>
          <th style="border:1px solid #000; padding:7px 5px; width:8%; text-align:center;">Vol/Sat</th>
          <th style="border:1px solid #000; padding:7px 7px; width:11%; text-align:right;">Honor Bruto</th>
          <th style="border:1px solid #000; padding:7px 7px; width:10%; text-align:right;">Potongan / PPh</th>
          <th style="border:1px solid #000; padding:7px 7px; width:12%; text-align:right;">Jumlah Diterima</th>
          <th style="border:1px solid #000; padding:7px 7px; width:15%; text-align:center;">Tanda Tangan</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
        <tr style="background:#f8fafc; font-weight:bold;">
          <td colspan="4" style="border:1px solid #000; padding:7px 8px; text-align:center;">JUMLAH TOTAL</td>
          <td style="border:1px solid #000; padding:7px 7px; text-align:right; white-space:nowrap;">Rp ${fmt(totalBruto)}</td>
          <td style="border:1px solid #000; padding:7px 7px; text-align:right; white-space:nowrap;">${totalPotongan > 0 ? `Rp ${fmt(totalPotongan)}` : '-'}</td>
          <td style="border:1px solid #000; padding:7px 7px; text-align:right; white-space:nowrap;">Rp ${fmt(totalBersih)}</td>
          <td style="border:1px solid #000; padding:7px 7px; text-align:center;">&nbsp;</td>
        </tr>
      </tbody>
    </table>

    <div style="margin-top:7px; font-size:9.2pt; font-style:italic; background:#f8fafc; border:1px solid #cbd5e1; padding:6px 10px;">
      <strong>Terbilang:</strong> # ${escHtml(formatTerbilang(totalBersih))} #
    </div>

    <table class="ttd-table" style="width:100%; border-collapse:collapse; margin-top:22px; font-size:9.5pt;">
      <tr>
        <td style="width:50%; text-align:center; vertical-align:top; padding:0 16px;">
          Mengetahui / Menyetujui,<br/>
          Kepala ${escHtml(identitas.namaSekolah || 'Sekolah')}
          ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.kepsek })}
          <strong style="text-decoration:underline;">${escHtml(identitas.namaKepsek || '..............................')}</strong><br/>
          <span>${identitas.nipKepsek ? `NIP. ${escHtml(identitas.nipKepsek)}` : 'NIP. -'}</span>
        </td>
        <td style="width:50%; text-align:center; vertical-align:top; padding:0 16px;">
          ${escHtml(tempat)}, ${escHtml(tglFormatted)}<br/>
          Lunas Dibayar, Bendahara BOSP
          ${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 46, spacerHeightPx: 46, scale: signatures?.scales?.bendahara })}
          <strong style="text-decoration:underline;">${escHtml(identitas.namaBendahara || '..............................')}</strong><br/>
          <span>${identitas.nipBendahara ? `NIP. ${escHtml(identitas.nipBendahara)}` : 'NIP. -'}</span>
        </td>
      </tr>
    </table>`;
}

export function buildDaftarHonorPrintHtml(params: {
  items: HonorRecipientItem[];
  meta: HonorDocumentMeta;
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
}): string {
  const { items, meta, identitas, customKopHtml, signatures } = params;
  const body = buildDaftarHonorBodyHtml(items, meta, identitas, customKopHtml, signatures);
  const title = `Daftar Penerima Honor - ${meta.bulan} ${meta.tahun}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(title)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm 14mm 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Arial, 'Helvetica Neue', sans-serif;
      font-size: 9.5pt;
      color: #000;
      margin: 0;
      padding: 12px 16px;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .tabel-honor thead { display: table-header-group; }
    .tabel-honor tr, table.ttd-table, table.ttd-table tr, table.ttd-table td {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  ${body}
</body>
</html>`;
}

function buildSingleSlipCardHtml(
  item: HonorRecipientItem,
  meta: HonorDocumentMeta,
  identitas: IdentitasSekolah,
  customKopHtml: string,
  indexNumber: number,
  signatures?: Partial<SignaturesConfig>
): string {
  const kop = getKopSekolahHtml(customKopHtml, identitas, true);
  const bruto = Number(item.bruto) || 0;
  const potongan = Number(item.potongan) || 0;
  const bersih = bruto - potongan;
  const tglFormatted = formatTtdDate(meta.tanggalTtd);
  const tempat = (meta.tempatTtd || '').trim() || '........................';

  return `
    <div class="slip-card" style="border:1.5px solid #1e293b; border-radius:4px; padding:12px 16px; background:#fff; page-break-inside:avoid; break-inside:avoid;">
      ${kop}
      <div style="text-align:center; border-bottom:1px solid #cbd5e1; padding-bottom:5px; margin-bottom:8px;">
        <div style="font-size:11pt; font-weight:bold; text-transform:uppercase; letter-spacing:0.4px;">
          SLIP GAJI / BUKTI PENERIMAAN HONORARIUM
        </div>
        <div style="font-size:8.8pt; color:#334155; margin-top:1px;">
          Periode: <strong>${escHtml(meta.bulan)} ${escHtml(meta.tahun)}</strong>
          ${meta.noBukti ? ` &nbsp;|&nbsp; No. Bukti: <strong>${escHtml(meta.noBukti)}</strong>` : ''}
          &nbsp;|&nbsp; Sumber Dana: <strong>${escHtml(meta.sumberDana || 'Dana BOSP Reguler')}</strong>
        </div>
      </div>

      <table style="width:100%; border-collapse:collapse; font-size:9pt; margin-bottom:8px;">
        <tr>
          <td style="width:20%; padding:1.5px 0;">Nama Penerima</td>
          <td style="width:2%; padding:1.5px 0;">:</td>
          <td style="width:36%; padding:1.5px 0; font-weight:bold;">${escHtml(item.nama || '-')}</td>
          <td style="width:18%; padding:1.5px 0;">No. Urut</td>
          <td style="width:2%; padding:1.5px 0;">:</td>
          <td style="width:22%; padding:1.5px 0;">${String(indexNumber).padStart(2, '0')}</td>
        </tr>
        <tr>
          <td style="padding:1.5px 0;">NIP / NUPTK</td>
          <td style="padding:1.5px 0;">:</td>
          <td style="padding:1.5px 0;">${escHtml(item.nip || '-')}</td>
          <td style="padding:1.5px 0;">Satuan / Volume</td>
          <td style="padding:1.5px 0;">:</td>
          <td style="padding:1.5px 0;">${escHtml(item.volume || '1 Bln')}</td>
        </tr>
        <tr>
          <td style="padding:1.5px 0;">Jabatan / Tugas</td>
          <td style="padding:1.5px 0;">:</td>
          <td style="padding:1.5px 0;">${escHtml(item.jabatan || '-')}</td>
          <td style="padding:1.5px 0;">Keterangan</td>
          <td style="padding:1.5px 0;">:</td>
          <td style="padding:1.5px 0;">${escHtml(item.keterangan || '-')}</td>
        </tr>
      </table>

      <table style="width:100%; border-collapse:collapse; font-size:9pt; margin-bottom:6px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #334155; padding:4px 8px; text-align:left; width:68%;">Rincian Penerimaan &amp; Potongan</th>
            <th style="border:1px solid #334155; padding:4px 8px; text-align:right; width:32%;">Jumlah (Rp)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border:1px solid #334155; padding:4px 8px;">Honorarium / Upah (${escHtml(item.volume || '1 Bln')})</td>
            <td style="border:1px solid #334155; padding:4px 8px; text-align:right; white-space:nowrap;">Rp ${fmt(bruto)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #334155; padding:4px 8px;">Potongan / Pajak (PPh 21)</td>
            <td style="border:1px solid #334155; padding:4px 8px; text-align:right; white-space:nowrap;">${potongan > 0 ? `- Rp ${fmt(potongan)}` : 'Rp 0'}</td>
          </tr>
          <tr style="background:#f8fafc; font-weight:bold;">
            <td style="border:1px solid #334155; padding:5px 8px; text-transform:uppercase;">Total Diterima Bersih</td>
            <td style="border:1px solid #334155; padding:5px 8px; text-align:right; font-size:9.8pt; white-space:nowrap;">Rp ${fmt(bersih)}</td>
          </tr>
        </tbody>
      </table>

      <div style="font-size:8.5pt; font-style:italic; background:#f8fafc; border:1px solid #cbd5e1; padding:4px 8px; margin-bottom:10px;">
        <strong>Terbilang:</strong> # ${escHtml(formatTerbilang(bersih))} #
      </div>

      <table class="ttd-table" style="width:100%; border-collapse:collapse; font-size:8.6pt;">
        <tr>
          <td style="width:34%; text-align:center; vertical-align:top;">
            <br/>Yang Menerima,
            ${renderSignatureSlotHtml(undefined, { heightPx: 38, spacerHeightPx: 38 })}
            <strong style="text-decoration:underline;">${escHtml(item.nama || '..................')}</strong><br/>
            <span>${item.nip && item.nip !== '-' ? `NIP. ${escHtml(item.nip)}` : '&nbsp;'}</span>
          </td>
          <td style="width:33%; text-align:center; vertical-align:top;">
            <br/>Mengetahui, Kepala Sekolah
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 38, spacerHeightPx: 38, scale: signatures?.scales?.kepsek })}
            <strong style="text-decoration:underline;">${escHtml(identitas.namaKepsek || '..................')}</strong><br/>
            <span>${identitas.nipKepsek ? `NIP. ${escHtml(identitas.nipKepsek)}` : 'NIP. -'}</span>
          </td>
          <td style="width:33%; text-align:center; vertical-align:top;">
            ${escHtml(tempat)}, ${escHtml(tglFormatted)}<br/>
            Bendahara BOSP
            ${renderSignatureSlotHtml(signatures?.bendahara, { heightPx: 38, spacerHeightPx: 38, scale: signatures?.scales?.bendahara })}
            <strong style="text-decoration:underline;">${escHtml(identitas.namaBendahara || '..................')}</strong><br/>
            <span>${identitas.nipBendahara ? `NIP. ${escHtml(identitas.nipBendahara)}` : 'NIP. -'}</span>
          </td>
        </tr>
      </table>
    </div>`;
}

export function buildSlipGajiBodyHtml(
  items: HonorRecipientItem[],
  meta: HonorDocumentMeta,
  identitas: IdentitasSekolah,
  customKopHtml: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const pages: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const first = buildSingleSlipCardHtml(items[i], meta, identitas, customKopHtml, i + 1, signatures);
    const second = items[i + 1]
      ? `<div style="border-top:1px dashed #64748b; margin:14px 0 12px 0; text-align:center; font-size:7.5pt; color:#64748b; line-height:0;"><span style="background:#fff; padding:0 8px;">&#9986; potong di sini</span></div>` +
        buildSingleSlipCardHtml(items[i + 1], meta, identitas, customKopHtml, i + 2, signatures)
      : '';
    const pageBreak =
      i + 2 < items.length
        ? `<br class="page-break" style="page-break-before:always; clear:both;" />`
        : '';
    pages.push(`<div class="slip-page" style="padding:2px 0;">${first}${second}</div>${pageBreak}`);
  }
  return pages.join('\n');
}

export function buildSlipGajiPrintHtml(params: {
  items: HonorRecipientItem[];
  meta: HonorDocumentMeta;
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
}): string {
  const { items, meta, identitas, customKopHtml, signatures } = params;
  const body = buildSlipGajiBodyHtml(items, meta, identitas, customKopHtml, signatures);
  const title = `Slip Gaji Honor - ${meta.bulan} ${meta.tahun}`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 12mm 10mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Arial, 'Helvetica Neue', sans-serif;
      font-size: 9pt;
      color: #000;
      margin: 0;
      padding: 10px 14px;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .slip-card, table.ttd-table, table.ttd-table tr, table.ttd-table td {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .slip-page {
      page-break-after: auto;
    }
    @media print {
      body { padding: 0; }
      .page-break { page-break-before: always !important; }
    }
  </style>
</head>
<body>
  ${body}
</body>
</html>`;
}
