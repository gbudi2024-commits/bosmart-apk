import { GoogleGenAI } from '@google/genai';

const MODEL_NAME = 'gemini-helium';
const DEFAULT_PORTAL_SHEET_ID = '1NMtuYXSYpu_hj1h2UhlS0eZLF6MwmXNxmViBKta0RXw';
const AI_AUTOFILL_HEADERS = [
  'isi otomatis ai',
  'isi_otomatis_ai',
  'ai autofill',
  'ai_autofill',
  'autofill_ai',
  'autofill',
  'fitur ai',
];
const AI_TRUTHY_VALUES = [
  'true',
  '1',
  'yes',
  'ya',
  'on',
  'aktif',
  'active',
  'enabled',
  'buka',
  'unlocked',
  'paid',
  'bayar',
];

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

function extractPortalSheetId(env) {
  const raw = String(env?.PORTAL_SHEET_ID || env?.PORTAL_SHEET_URL || '').trim();
  if (!raw) return DEFAULT_PORTAL_SHEET_ID;
  const match = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(raw) ? raw : DEFAULT_PORTAL_SHEET_ID;
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function verifySchoolAiAccess(schoolId, env) {
  const cleanId = String(schoolId || '').trim().toLowerCase();
  if (!cleanId) {
    return {
      allowed: false,
      status: 403,
      message:
        'ID sekolah tidak ditemukan. Fitur Isi Otomatis AI hanya tersedia untuk sekolah yang telah diaktifkan oleh Super Admin.',
    };
  }

  const sheetId = extractPortalSheetId(env);
  const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
    'Schools'
  )}&_t=${Date.now()}`;

  let csvText = '';
  try {
    const res = await fetch(csvUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) {
      return {
        allowed: false,
        status: 503,
        message: 'Tidak dapat memverifikasi izin sekolah ke Database.',
      };
    }
    csvText = await res.text();
    if (!csvText || csvText.trim().startsWith('<')) {
      return {
        allowed: false,
        status: 503,
        message: 'Database belum dapat diakses untuk memverifikasi izin layanan.',
      };
    }
  } catch {
    return {
      allowed: false,
      status: 503,
      message: 'Gagal menghubungi Database untuk memverifikasi izin Isi Otomatis AI.',
    };
  }

  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return {
      allowed: false,
      status: 403,
      message: 'Data sekolah di Database kosong. Hubungi administrator.',
    };
  }

  const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const findCol = (names, fb) => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx >= 0) return idx;
    }
    return fb;
  };

  const idxId = findCol(['id sekolah', 'id_sekolah', 'kode', 'id'], 0);
  const idxStatus = findCol(['status', 'status_akses'], -1);
  const idxAi = findCol(AI_AUTOFILL_HEADERS, -1);

  if (idxAi < 0) {
    return {
      allowed: false,
      status: 403,
      message:
        'Aturan akses "Isi Otomatis AI" belum tersedia di Database. Aktifkan sekolah melalui panel Superuser terlebih dahulu.',
    };
  }

  let matchedRow = null;
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowId = String(row[idxId] || '').trim().toLowerCase();
    const padded = `sekolah-${r < 10 ? `0${r}` : String(r)}`;
    if ((rowId && rowId === cleanId) || (!rowId && padded === cleanId)) {
      matchedRow = row;
      break;
    }
  }

  if (!matchedRow) {
    return {
      allowed: false,
      status: 403,
      message: 'Sekolah ini belum terdaftar pada aturan akses Isi Otomatis AI di Database.',
    };
  }

  const rawStatus =
    idxStatus >= 0 ? String(matchedRow[idxStatus] || '').trim().toLowerCase() : '';
  if (rawStatus === 'locked' || rawStatus === 'terkunci') {
    return {
      allowed: false,
      status: 403,
      message: 'Akses sekolah ini sedang dikunci oleh Super Admin.',
    };
  }

  const rawAi = String(matchedRow[idxAi] || '').trim().toLowerCase();
  if (!AI_TRUTHY_VALUES.includes(rawAi)) {
    return {
      allowed: false,
      status: 403,
      message:
        'Fitur Isi Otomatis AI belum diaktifkan untuk sekolah Anda. Hubungi Super Admin untuk mengaktifkan layanan ini.',
    };
  }

  return { allowed: true };
}

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: JSON_HEADERS,
  });
}

function cleanTextInput(value, maxLen) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function stripLeadingListMarker(line) {
  return line
    .replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTanggalSingkat(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function mapGeminiError(error) {
  const status = Number(error?.statusCode || error?.status || 500);
  const rawMessage = String(error?.message || '');

  if (status === 503 || /GEMINI_API_KEY belum dikonfigurasi/i.test(rawMessage)) {
    return {
      status: 503,
      message: 'Layanan AI belum aktif pada server. Hubungi administrator.',
    };
  }
  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return {
      status: 403,
      message: 'Akses layanan AI ditolak. Hubungi administrator.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Batas penggunaan layanan AI sedang tercapai. Silakan coba beberapa saat lagi.',
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 502,
      message: 'Model AI yang diminta tidak tersedia saat ini. Silakan coba lagi nanti.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: 'Gagal membuat rincian rapat otomatis dari AI. Silakan coba kembali.',
  };
}

async function handleRapatAutofill(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Metode tidak diizinkan. Gunakan POST.' });
  }

  try {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse(400, { error: 'Format permintaan tidak valid.' });
    }

    const topic = cleanTextInput(body?.agenda, 240);
    if (!topic || topic.length < 3) {
      return jsonResponse(400, {
        error: 'Mohon isi Acara / Topik Rapat minimal 3 karakter terlebih dahulu.',
      });
    }

    const schoolId = cleanTextInput(body?.schoolId, 80);
    const access = await verifySchoolAiAccess(schoolId, env);
    if (!access.allowed) {
      return jsonResponse(access.status, { error: access.message });
    }

    const apiKey = env?.GEMINI_API_KEY || globalThis.process?.env?.GEMINI_API_KEY;
    if (!apiKey || !String(apiKey).trim()) {
      return jsonResponse(503, {
        error: 'Layanan AI belum aktif pada server. Hubungi administrator.',
      });
    }

    const rawMode = cleanTextInput(body?.mode, 16);
    const mode = rawMode === 'agenda' || rawMode === 'hasil' ? rawMode : 'both';

    const namaSekolah = cleanTextInput(body?.namaSekolah, 140) || 'Satuan Pendidikan';
    const tempat = cleanTextInput(body?.tempat, 140) || namaSekolah;
    const tanggal = formatTanggalSingkat(cleanTextInput(body?.tanggal, 32));
    const waktu = cleanTextInput(body?.waktu, 60);
    const existingAgenda = cleanTextInput(body?.existingAgenda, 1600);
    const jumlahPesertaRaw = Number(body?.jumlahPeserta);
    const jumlahPeserta =
      Number.isFinite(jumlahPesertaRaw) && jumlahPesertaRaw > 0
        ? Math.min(500, Math.round(jumlahPesertaRaw))
        : 0;

    const ai = new GoogleGenAI({
      apiKey: String(apiKey).trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contextLines = [
      `Satuan Pendidikan: ${namaSekolah}`,
      `Acara / Topik Rapat: ${topic}`,
      tanggal ? `Tanggal Rapat: ${tanggal}` : '',
      waktu ? `Waktu: ${waktu}` : '',
      tempat ? `Tempat: ${tempat}` : '',
      jumlahPeserta > 0 ? `Perkiraan Peserta (PTK): ${jumlahPeserta} orang` : '',
      existingAgenda
        ? `Rincian Agenda yang sudah ditulis pengguna:\n${existingAgenda}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const instructionByMode =
      mode === 'agenda'
        ? 'Fokus menyusun 4 sampai 6 poin rincian agenda rapat yang runtut dan formal. Biarkan field hasilRapat sebagai string kosong.'
        : mode === 'hasil'
          ? 'Fokus menyusun ringkasan Hasil / Keputusan Rapat yang formal, spesifik mengikuti topik serta rincian agenda yang sudah ada. Biarkan field rincianAgenda sebagai array kosong.'
          : 'Susun 4 sampai 6 poin rincian agenda rapat yang runtut dan formal, serta ringkasan Hasil / Keputusan Rapat yang selaras dengan agenda tersebut.';

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'Anda adalah notulis administrasi sekolah resmi di Indonesia (jenjang SD/SMP/SMA/SMK). ' +
        'Buat draf Rincian Agenda Rapat dan Hasil/Keputusan Rapat dalam bahasa Indonesia formal, ringkas, realistis, dan siap dicetak di Berita Acara Rapat resmi satuan pendidikan. ' +
        'Jangan menuliskan nomor urut (seperti "1.", "2.", atau bullet "-") pada setiap item rincianAgenda karena sistem cetak akan menomori otomatis. ' +
        'Jangan mengarang nominal uang spesifik, NIP, atau nama orang yang tidak diberikan; gunakan frasa umum yang akurat seperti "seluruh guru dan tenaga kependidikan" atau "sesuai ketentuan dan anggaran yang berlaku".',
      input: `${contextLines}\n\nInstruksi:\n${instructionByMode}`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            rincianAgenda: {
              type: 'array',
              items: { type: 'string' },
              description:
                'Daftar 4-6 poin agenda rapat yang runtut dan formal tanpa nomor urut di awal kalimat.',
            },
            hasilRapat: {
              type: 'string',
              description:
                'Paragraf atau kesimpulan hasil/keputusan rapat yang formal, konkret, dan siap dicetak dalam Berita Acara Rapat.',
            },
          },
          required: ['rincianAgenda', 'hasilRapat'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return jsonResponse(502, {
        error: 'Layanan AI tidak mengembalikan teks hasil. Silakan coba kembali.',
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonResponse(502, {
        error: 'Format jawaban AI tidak dapat dibaca. Silakan coba klik ulang.',
      });
    }

    const rincianList = Array.isArray(parsed?.rincianAgenda)
      ? parsed.rincianAgenda
          .map((item) => stripLeadingListMarker(String(item || '')))
          .filter((item) => item.length > 0)
          .slice(0, 10)
      : [];

    const hasilText =
      typeof parsed?.hasilRapat === 'string'
        ? parsed.hasilRapat.replace(/\r\n/g, '\n').trim()
        : '';

    return jsonResponse(200, {
      rincianAgenda: rincianList.join('\n'),
      hasilRapat: hasilText,
    });
  } catch (error) {
    const mapped = mapGeminiError(error);
    console.error('[cloudflare worker rapat/autofill] error:', error);
    return jsonResponse(mapped.status, { error: mapped.message });
  }
}

const DOC_TYPE_PROMPTS = {
  program_ekskul: {
    label: 'Program Ekstrakurikuler',
    guide:
      'Susun struktur: A. Latar Belakang, B. Tujuan dan Sasaran (bullets), C. Materi dan Metode Latihan (bullets), D. Jadwal dan Pelaksanaan (tabel kolom: Hari/Waktu, Materi/Kegiatan, Keterangan — 4-6 baris), E. Evaluasi dan Indikator Keberhasilan (bullets), F. Rencana Anggaran Singkat (tabel kolom: No, Uraian Kebutuhan, Sumber Dana — 3-5 baris tanpa mengarang nominal pasti jika tidak diberikan).',
  },
  proposal_kegiatan: {
    label: 'Proposal / KAK Kegiatan',
    guide:
      'Susun struktur: A. Latar Belakang, B. Dasar Hukum / Acuan (bullets), C. Tujuan dan Sasaran (bullets), D. Waktu, Tempat, dan Bentuk Kegiatan (tabel kolom: Hari/Tanggal, Kegiatan, Penanggung Jawab — 3-5 baris), E. Susunan Kepanitiaan Singkat (bullets), F. Rencana Anggaran Biaya (tabel kolom: No, Komponen, Keterangan/Sumber — 3-5 baris tanpa mengarang angka jika tidak diberikan).',
  },
  laporan_kegiatan: {
    label: 'Laporan Pelaksanaan Kegiatan',
    guide:
      'Susun struktur: A. Pendahuluan, B. Pelaksanaan Kegiatan (waktu, tempat, peserta), C. Hasil dan Capaian Kegiatan (bullets), D. Kendala dan Solusi (tabel kolom: Kendala, Tindak Lanjut/Solusi — 2-4 baris), E. Rekomendasi dan Tindak Lanjut (bullets).',
  },
  sk_panitia: {
    label: 'Surat Keputusan (SK) Penugasan / Panitia',
    guide:
      'Susun struktur formal SK sekolah: MENIMBANG (bullets huruf a, b...), MENGINGAT (bullets peraturan umum pendidikan & BOSP), MEMUTUSKAN (Kesatu, Kedua, Ketiga...), dan LAMPIRAN SUSUNAN TUGAS (tabel kolom: No, Jabatan dalam Tim, Tugas Utama — 4-6 baris).',
  },
  surat_pemberitahuan: {
    label: 'Surat Undangan / Pemberitahuan Resmi',
    guide:
      'Susun surat resmi singkat dan sopan tanpa bagian "A."/"B." yang kaku: sapaan/tujuan surat ("Kepada Yth..."), isi pemberitahuan/undangan, tabel jadwal singkat jika relevan (Hari/Tanggal, Waktu, Tempat, Agenda/Kegiatan), serta harapan kehadiran/dukungan.',
  },
};

function sanitizeGeneratedSections(rawSections) {
  if (!Array.isArray(rawSections)) return [];
  return rawSections
    .slice(0, 8)
    .map((sec) => {
      const obj = sec && typeof sec === 'object' ? sec : {};
      const heading = cleanTextInput(obj.heading, 140);
      const paragraphs = Array.isArray(obj.paragraphs)
        ? obj.paragraphs
            .map((p) => cleanTextInput(String(p || ''), 1200))
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const bullets = Array.isArray(obj.bullets)
        ? obj.bullets
            .map((b) => stripLeadingListMarker(cleanTextInput(String(b || ''), 400)))
            .filter(Boolean)
            .slice(0, 12)
        : [];
      let table;
      if (obj.table && typeof obj.table === 'object') {
        const headers = Array.isArray(obj.table.headers)
          ? obj.table.headers
              .map((h) => cleanTextInput(String(h || ''), 80))
              .filter(Boolean)
              .slice(0, 5)
          : [];
        const rows = Array.isArray(obj.table.rows)
          ? obj.table.rows
              .slice(0, 10)
              .map((r) =>
                Array.isArray(r)
                  ? headers.map((_, idx) => cleanTextInput(String(r[idx] ?? ''), 180))
                  : []
              )
              .filter((r) => r.length > 0)
          : [];
        if (headers.length > 0 && rows.length > 0) {
          table = { headers, rows };
        }
      }
      return { heading, paragraphs, bullets, ...(table ? { table } : {}) };
    })
    .filter(
      (s) =>
        s.heading.length > 0 ||
        s.paragraphs.length > 0 ||
        s.bullets.length > 0 ||
        Boolean(s.table)
    );
}

async function handleDokumenGenerate(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Metode tidak diizinkan. Gunakan POST.' });
  }

  try {
    let body = {};
    try {
      body = await request.json();
    } catch {
      return jsonResponse(400, { error: 'Format permintaan tidak valid.' });
    }

    const jenisRaw = cleanTextInput(body?.jenis, 40);
    const preset = DOC_TYPE_PROMPTS[jenisRaw] || DOC_TYPE_PROMPTS.program_ekskul;
    const jenis = jenisRaw in DOC_TYPE_PROMPTS ? jenisRaw : 'program_ekskul';

    const topik = cleanTextInput(body?.topik, 240);
    if (!topik || topik.length < 3) {
      return jsonResponse(400, {
        error: 'Mohon isi Judul / Topik Dokumen minimal 3 karakter terlebih dahulu.',
      });
    }

    const schoolId = cleanTextInput(body?.schoolId, 80);
    const access = await verifySchoolAiAccess(schoolId, env);
    if (!access.allowed) {
      return jsonResponse(access.status, { error: access.message });
    }

    const apiKey = env?.GEMINI_API_KEY || globalThis.process?.env?.GEMINI_API_KEY;
    if (!apiKey || !String(apiKey).trim()) {
      return jsonResponse(503, {
        error: 'Layanan penyusunan otomatis belum aktif pada server. Hubungi administrator.',
      });
    }

    const namaSekolah = cleanTextInput(body?.namaSekolah, 140) || 'Satuan Pendidikan';
    const tahunPelajaran = cleanTextInput(body?.tahunPelajaran, 40) || '2026/2027';
    const tanggal = formatTanggalSingkat(cleanTextInput(body?.tanggal, 32));
    const tempat = cleanTextInput(body?.tempat, 120) || namaSekolah;
    const penanggungJawab = cleanTextInput(body?.penanggungJawab, 120);
    const catatan = cleanTextInput(body?.catatan, 1200);

    const ai = new GoogleGenAI({
      apiKey: String(apiKey).trim(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contextLines = [
      `Jenis Dokumen: ${preset.label}`,
      `Satuan Pendidikan: ${namaSekolah}`,
      `Judul / Topik: ${topik}`,
      `Tahun Pelajaran / Anggaran: ${tahunPelajaran}`,
      tanggal ? `Tanggal Dokumen: ${tanggal}` : '',
      tempat ? `Tempat: ${tempat}` : '',
      penanggungJawab ? `Penanggung Jawab / Pembina: ${penanggungJawab}` : '',
      catatan ? `Detail / Catatan Tambahan dari Sekolah:\n${catatan}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'Anda adalah penyusun administrasi sekolah resmi di Indonesia (SD/SMP/SMA/SMK). ' +
        'Buat draf dokumen pendukung sekolah dalam bahasa Indonesia baku, formal, ringkas, realistis, dan siap dicetak dengan kop sekolah untuk arsip SPJ/BOSP atau supervisi. ' +
        'Jangan menuliskan markup HTML atau Markdown (**tebal**, #judul, dsb.) di dalam string teks. ' +
        'Jangan menuliskan nomor/bullet di awal string dalam array bullets. ' +
        'Jangan mengarang NIP, nomor SK fiktif, atau nominal uang yang tidak diberikan oleh pengguna; gunakan catatan "sesuai pagu BOSP/RKAS" jika biaya tidak disebutkan. ' +
        `Panduan struktur untuk jenis dokumen ini: ${preset.guide}`,
      input: `${contextLines}\n\nHasilkan JSON terstruktur yang rapi dan siap dicetak.`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            judul: { type: 'string', description: 'Judul resmi dokumen.' },
            subjudul: { type: 'string', description: 'Subjudul singkat atau periode/tahun.' },
            sections: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  heading: { type: 'string' },
                  paragraphs: { type: 'array', items: { type: 'string' } },
                  bullets: { type: 'array', items: { type: 'string' } },
                  table: {
                    type: 'object',
                    properties: {
                      headers: { type: 'array', items: { type: 'string' } },
                      rows: {
                        type: 'array',
                        items: { type: 'array', items: { type: 'string' } },
                      },
                    },
                    required: ['headers', 'rows'],
                  },
                },
                required: ['heading', 'paragraphs', 'bullets'],
              },
            },
            penutup: { type: 'string', description: 'Paragraf penutup resmi.' },
          },
          required: ['judul', 'subjudul', 'sections', 'penutup'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return jsonResponse(502, {
        error: 'Draf dokumen tidak dapat dihasilkan saat ini. Silakan coba kembali.',
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonResponse(502, {
        error: 'Format draf dokumen tidak dapat dibaca. Silakan coba klik ulang.',
      });
    }

    const sections = sanitizeGeneratedSections(parsed?.sections);
    if (sections.length === 0) {
      return jsonResponse(502, {
        error: 'Draf dokumen kosong. Silakan perjelas topik lalu coba lagi.',
      });
    }

    return jsonResponse(200, {
      jenis,
      judul: cleanTextInput(parsed?.judul, 200) || topik.toUpperCase(),
      subjudul:
        cleanTextInput(parsed?.subjudul, 180) ||
        `${namaSekolah} — Tahun Pelajaran ${tahunPelajaran}`,
      sections,
      penutup: cleanTextInput(parsed?.penutup, 1000),
    });
  } catch (error) {
    const mapped = mapGeminiError(error);
    console.error('[cloudflare worker dokumen/generate] error:', error);
    return jsonResponse(mapped.status, { error: mapped.message });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/rapat/autofill') {
      return handleRapatAutofill(request, env);
    }
    if (url.pathname === '/api/dokumen/generate') {
      return handleDokumenGenerate(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
