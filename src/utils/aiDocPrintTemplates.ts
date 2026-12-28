import { IdentitasSekolah, SignaturesConfig } from '../types/bosmart';
import { formatTanggalIndo } from './formatters';
import { escHtml, getKopSekolahHtml } from './honorPrintTemplates';
import { renderSignatureSlotHtml } from './signatures';

export type AiDocType =
  | 'program_ekskul'
  | 'proposal_kegiatan'
  | 'laporan_kegiatan'
  | 'sk_panitia'
  | 'surat_pemberitahuan';

export interface AiDocSection {
  heading: string;
  paragraphs: string[];
  bullets: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface AiGeneratedDocument {
  id: string;
  jenis: AiDocType;
  judul: string;
  subjudul: string;
  nomorDokumen: string;
  tahunPelajaran: string;
  tempatTtd: string;
  tanggalTtd: string;
  penanggungJawabNama: string;
  penanggungJawabNip: string;
  penanggungJawabJabatan: string;
  sections: AiDocSection[];
  penutup: string;
  updatedAt: string;
}

export const AI_DOC_TYPE_OPTIONS: Array<{
  value: AiDocType;
  label: string;
  placeholder: string;
  defaultPjJabatan: string;
}> = [
  {
    value: 'program_ekskul',
    label: 'Program Ekstrakurikuler',
    placeholder: 'mis. Program Ekstrakurikuler Pramuka Penggalang',
    defaultPjJabatan: 'Pembina Ekstrakurikuler',
  },
  {
    value: 'proposal_kegiatan',
    label: 'Proposal / KAK Kegiatan',
    placeholder: 'mis. Proposal Lomba FLS2N dan O2SN Tingkat Kecamatan',
    defaultPjJabatan: 'Ketua Panitia',
  },
  {
    value: 'laporan_kegiatan',
    label: 'Laporan Pelaksanaan Kegiatan',
    placeholder: 'mis. Laporan Pelaksanaan Workshop Literasi & Numerasi',
    defaultPjJabatan: 'Ketua Pelaksana',
  },
  {
    value: 'sk_panitia',
    label: 'SK Penugasan / Panitia',
    placeholder: 'mis. SK Pembina Ekstrakurikuler Semester Genap',
    defaultPjJabatan: 'Sekretaris',
  },
  {
    value: 'surat_pemberitahuan',
    label: 'Surat Undangan / Pemberitahuan',
    placeholder: 'mis. Pemberitahuan Jadwal Kegiatan Ekstrakurikuler ke Orang Tua',
    defaultPjJabatan: 'Wali Kelas / Koordinator',
  },
];

export function buildAiDokumenBodyHtml(
  doc: AiGeneratedDocument,
  identitas: IdentitasSekolah,
  customKopHtml: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const kop = getKopSekolahHtml(customKopHtml, identitas, false);
  const tglFormatted = doc.tanggalTtd ? formatTanggalIndo(doc.tanggalTtd) : '-';
  const tempat = (doc.tempatTtd || '').trim() || '........................';
  const isSk = doc.jenis === 'sk_panitia';
  const isSurat = doc.jenis === 'surat_pemberitahuan';

  const sectionsHtml = doc.sections
    .map((sec) => {
      const headingHtml = sec.heading
        ? `<h3 style="font-size:11pt; font-weight:bold; margin:13px 0 5px 0; color:#000; ${
            isSk ? 'text-transform:uppercase;' : ''
          }">${escHtml(sec.heading)}</h3>`
        : '';

      const parasHtml = (sec.paragraphs || [])
        .filter((p) => p && p.trim() !== '')
        .map(
          (p) =>
            `<p style="margin:4px 0 6px 0; text-align:justify; line-height:1.48; text-indent:${
              isSurat || isSk ? '0' : '24px'
            };">${escHtml(p.trim())}</p>`
        )
        .join('');

      const bulletsHtml =
        sec.bullets && sec.bullets.filter((b) => b && b.trim() !== '').length > 0
          ? `<ul style="margin:4px 0 8px 0; padding-left:22px; line-height:1.46;">
              ${sec.bullets
                .filter((b) => b && b.trim() !== '')
                .map((b) => `<li style="margin:2px 0; text-align:justify;">${escHtml(b.trim())}</li>`)
                .join('')}
            </ul>`
          : '';

      let tableHtml = '';
      if (
        sec.table &&
        Array.isArray(sec.table.headers) &&
        sec.table.headers.length > 0 &&
        Array.isArray(sec.table.rows) &&
        sec.table.rows.length > 0
      ) {
        const thead = sec.table.headers
          .map(
            (h) =>
              `<th style="border:1px solid #000; padding:6px 7px; background:#f1f5f9; text-align:left; font-size:9.5pt;">${escHtml(
                h
              )}</th>`
          )
          .join('');
        const tbody = sec.table.rows
          .map(
            (row) =>
              `<tr>${sec.table!.headers
                .map(
                  (_, cIdx) =>
                    `<td style="border:1px solid #000; padding:5px 7px; vertical-align:top; font-size:9.3pt;">${escHtml(
                      row[cIdx] ?? ''
                    )}</td>`
                )
                .join('')}</tr>`
          )
          .join('');
        tableHtml = `<table class="doc-table" style="width:100%; border-collapse:collapse; margin:8px 0 10px 0;">
          <thead><tr>${thead}</tr></thead>
          <tbody>${tbody}</tbody>
        </table>`;
      }

      return `<div class="doc-section" style="margin-bottom:4px;">${headingHtml}${parasHtml}${bulletsHtml}${tableHtml}</div>`;
    })
    .join('\n');

  const penutupHtml =
    doc.penutup && doc.penutup.trim() !== ''
      ? `<p style="margin:10px 0 14px 0; text-align:justify; line-height:1.48; text-indent:${
          isSurat || isSk ? '0' : '24px'
        };">${escHtml(doc.penutup.trim())}</p>`
      : '';

  const showDualSignature = !isSk && !isSurat && doc.penanggungJawabNama.trim() !== '';

  const ttdHtml = showDualSignature
    ? `<table class="ttd-table" style="width:100%; border-collapse:collapse; margin-top:26px; font-size:10.5pt;">
        <tr>
          <td style="width:50%; text-align:center; vertical-align:top; padding:0 12px;">
            Mengetahui,<br/>
            Kepala ${escHtml(identitas.namaSekolah || 'Sekolah')}
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 48, spacerHeightPx: 48, scale: signatures?.scales?.kepsek })}
            <strong style="text-decoration:underline;">${escHtml(
              identitas.namaKepsek || '..............................'
            )}</strong><br/>
            <span>${identitas.nipKepsek ? `NIP. ${escHtml(identitas.nipKepsek)}` : 'NIP. -'}</span>
          </td>
          <td style="width:50%; text-align:center; vertical-align:top; padding:0 12px;">
            ${escHtml(tempat)}, ${escHtml(tglFormatted)}<br/>
            ${escHtml(doc.penanggungJawabJabatan || 'Penanggung Jawab')}
            ${renderSignatureSlotHtml(undefined, { heightPx: 48, spacerHeightPx: 48 })}
            <strong style="text-decoration:underline;">${escHtml(doc.penanggungJawabNama)}</strong><br/>
            <span>${
              doc.penanggungJawabNip && doc.penanggungJawabNip !== '-'
                ? `NIP. ${escHtml(doc.penanggungJawabNip)}`
                : '&nbsp;'
            }</span>
          </td>
        </tr>
      </table>`
    : `<table class="ttd-table" style="width:100%; border-collapse:collapse; margin-top:26px; font-size:10.5pt;">
        <tr>
          <td style="width:52%;"></td>
          <td style="width:48%; text-align:left; vertical-align:top; padding-left:16px;">
            ${isSk ? 'Ditetapkan di' : escHtml(tempat)}${isSk ? `: ${escHtml(tempat)}` : ','} ${
              isSk ? `<br/>Pada tanggal: ${escHtml(tglFormatted)}` : escHtml(tglFormatted)
            }<br/>
            Kepala ${escHtml(identitas.namaSekolah || 'Sekolah')}
            ${renderSignatureSlotHtml(signatures?.kepsek, { heightPx: 48, spacerHeightPx: 48, align: 'left', scale: signatures?.scales?.kepsek })}
            <strong style="text-decoration:underline;">${escHtml(
              identitas.namaKepsek || '..............................'
            )}</strong><br/>
            <span>${identitas.nipKepsek ? `NIP. ${escHtml(identitas.nipKepsek)}` : 'NIP. -'}</span>
          </td>
        </tr>
      </table>`;

  return `
    ${kop}
    <div style="text-align:${isSurat ? 'left' : 'center'}; margin:6px 0 14px 0;">
      ${
        isSurat
          ? `<table style="width:100%; border-collapse:collapse; font-size:10.2pt; margin-bottom:10px;">
               <tr>
                 <td style="width:16%; padding:1.5px 0;">Nomor</td>
                 <td style="width:2%; padding:1.5px 0;">:</td>
                 <td style="width:48%; padding:1.5px 0;">${escHtml(doc.nomorDokumen || '.... / .... / ....')}</td>
                 <td style="width:34%; padding:1.5px 0; text-align:right;">${escHtml(tempat)}, ${escHtml(tglFormatted)}</td>
               </tr>
               <tr>
                 <td style="padding:1.5px 0;">Perihal</td>
                 <td style="padding:1.5px 0;">:</td>
                 <td colspan="2" style="padding:1.5px 0; font-weight:bold;">${escHtml(doc.judul)}</td>
               </tr>
             </table>`
          : `<div style="font-size:13pt; font-weight:bold; text-transform:uppercase; letter-spacing:0.3px;">
               ${escHtml(doc.judul)}
             </div>
             ${
               doc.subjudul
                 ? `<div style="font-size:10.5pt; font-weight:bold; margin-top:3px;">${escHtml(doc.subjudul)}</div>`
                 : ''
             }
             ${
               doc.nomorDokumen
                 ? `<div style="font-size:10pt; margin-top:2px;">Nomor: ${escHtml(doc.nomorDokumen)}</div>`
                 : ''
             }`
      }
    </div>
    ${sectionsHtml}
    ${penutupHtml}
    ${ttdHtml}`;
}

export function buildAiDokumenPrintHtml(
  doc: AiGeneratedDocument,
  identitas: IdentitasSekolah,
  customKopHtml: string,
  signatures?: Partial<SignaturesConfig>
): string {
  const body = buildAiDokumenBodyHtml(doc, identitas, customKopHtml, signatures);
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(doc.judul || 'Dokumen Pendukung')}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 18mm 14mm 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 11pt;
      line-height: 1.45;
      color: #000;
      margin: 0;
      padding: 16px 20px;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .doc-table thead { display: table-header-group; }
    .doc-table tr, table.ttd-table, table.ttd-table tr, table.ttd-table td {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    h3 {
      page-break-after: avoid;
      break-after: avoid;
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
