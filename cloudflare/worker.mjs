import { GoogleGenAI } from '@google/genai';

const MODEL_NAME = 'gemini-helium';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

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
      message:
        'Layanan AI belum aktif karena GEMINI_API_KEY belum diatur di Variables and Secrets Cloudflare.',
    };
  }
  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return {
      status: 403,
      message:
        'Akses layanan AI ditolak atau API key tidak valid. Periksa GEMINI_API_KEY di Cloudflare.',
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

    const apiKey = env?.GEMINI_API_KEY || globalThis.process?.env?.GEMINI_API_KEY;
    if (!apiKey || !String(apiKey).trim()) {
      return jsonResponse(503, {
        error:
          'Layanan AI belum aktif karena GEMINI_API_KEY belum diatur di Settings -> Variables and Secrets Cloudflare.',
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/rapat/autofill') {
      return handleRapatAutofill(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
