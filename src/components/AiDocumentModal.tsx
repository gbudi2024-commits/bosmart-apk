import React, { useEffect, useState } from 'react';
import {
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { IdentitasSekolah, PtkRecord, SignaturesConfig } from '../types/bosmart';
import {
  AI_DOC_TYPE_OPTIONS,
  AiDocSection,
  AiDocType,
  AiGeneratedDocument,
  buildAiDokumenBodyHtml,
  buildAiDokumenPrintHtml,
} from '../utils/aiDocPrintTemplates';
import { downloadDokumenWord, printHtmlViaIframe } from '../utils/printTemplates';

interface AiDocumentModalProps {
  isOpen: boolean;
  schoolId: string;
  ptkList: PtkRecord[];
  identitas: IdentitasSekolah;
  customKopHtml: string;
  signatures?: Partial<SignaturesConfig>;
  aiAutofillAllowed: boolean;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

function makeDocId(): string {
  return `aidoc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyManualDoc(
  jenis: AiDocType,
  topik: string,
  tahunPelajaran: string,
  tempatTtd: string,
  tanggalTtd: string,
  pjNama: string,
  pjNip: string,
  pjJabatan: string,
  nomorDokumen: string,
  namaSekolah: string
): AiGeneratedDocument {
  const preset = AI_DOC_TYPE_OPTIONS.find((o) => o.value === jenis) || AI_DOC_TYPE_OPTIONS[0];
  return {
    id: makeDocId(),
    jenis,
    judul: (topik || preset.label).toUpperCase(),
    subjudul: `${namaSekolah || 'Satuan Pendidikan'} — Tahun Pelajaran ${tahunPelajaran}`,
    nomorDokumen,
    tahunPelajaran,
    tempatTtd,
    tanggalTtd,
    penanggungJawabNama: pjNama,
    penanggungJawabNip: pjNip,
    penanggungJawabJabatan: pjJabatan || preset.defaultPjJabatan,
    sections: [
      {
        heading: 'A. Latar Belakang',
        paragraphs: ['Tuliskan latar belakang pelaksanaan kegiatan di sini.'],
        bullets: [],
      },
      {
        heading: 'B. Tujuan',
        paragraphs: [],
        bullets: ['Tujuan pertama kegiatan.', 'Tujuan kedua kegiatan.'],
      },
    ],
    penutup: 'Demikian dokumen ini disusun untuk dapat digunakan sebagaimana mestinya.',
    updatedAt: new Date().toISOString(),
  };
}

export const AiDocumentModal: React.FC<AiDocumentModalProps> = ({
  isOpen,
  schoolId,
  ptkList,
  identitas,
  customKopHtml,
  signatures,
  aiAutofillAllowed,
  onClose,
  onNotify,
}) => {
  const storageKey = `bosmart_ai_docs_${(schoolId || 'SEKOLAH-01').trim()}`;

  const [activeTab, setActiveTab] = useState<'buat' | 'editor'>('buat');
  const [savedDocs, setSavedDocs] = useState<AiGeneratedDocument[]>([]);
  const [currentDoc, setCurrentDoc] = useState<AiGeneratedDocument | null>(null);

  // Form fields for generation
  const [jenis, setJenis] = useState<AiDocType>('program_ekskul');
  const [topik, setTopik] = useState('');
  const [tahunPelajaran, setTahunPelajaran] = useState('2026/2027');
  const [nomorDokumen, setNomorDokumen] = useState('');
  const [tempatTtd, setTempatTtd] = useState('Bandung Barat');
  const [tanggalTtd, setTanggalTtd] = useState(todayIso);
  const [pjNama, setPjNama] = useState('');
  const [pjNip, setPjNip] = useState('');
  const [pjJabatan, setPjJabatan] = useState('Pembina Ekstrakurikuler');
  const [catatan, setCatatan] = useState('');

  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [busyWord, setBusyWord] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as AiGeneratedDocument[];
        if (Array.isArray(parsed)) setSavedDocs(parsed);
      } else {
        setSavedDocs([]);
      }
    } catch {
      setSavedDocs([]);
    }
    setAiError(null);
  }, [isOpen, storageKey]);

  const persistDocs = (nextDocs: AiGeneratedDocument[]) => {
    const trimmed = nextDocs.slice(0, 15);
    setSavedDocs(trimmed);
    try {
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
      // ignore quota errors
    }
  };

  const saveCurrentDoc = (doc: AiGeneratedDocument) => {
    const updated: AiGeneratedDocument = { ...doc, updatedAt: new Date().toISOString() };
    setCurrentDoc(updated);
    const existsIdx = savedDocs.findIndex((d) => d.id === updated.id);
    const nextList =
      existsIdx >= 0
        ? savedDocs.map((d) => (d.id === updated.id ? updated : d))
        : [updated, ...savedDocs];
    persistDocs(nextList);
  };

  if (!isOpen) return null;

  const hasKopImage = /src=["'][^"']+["']/i.test(customKopHtml || '');
  const activePreset =
    AI_DOC_TYPE_OPTIONS.find((o) => o.value === jenis) || AI_DOC_TYPE_OPTIONS[0];

  const handleJenisChange = (val: AiDocType) => {
    setJenis(val);
    const preset = AI_DOC_TYPE_OPTIONS.find((o) => o.value === val);
    if (preset) setPjJabatan(preset.defaultPjJabatan);
  };

  const handlePjNamaChange = (val: string) => {
    setPjNama(val);
    const matched = ptkList.find((p) => p.nama.toLowerCase() === val.trim().toLowerCase());
    if (matched) {
      setPjNip(matched.nip || '');
    }
  };

  const handleGenerateAi = async () => {
    if (!aiAutofillAllowed) {
      const msg =
        'Fitur buat draf otomatis belum diaktifkan untuk sekolah Anda. Hubungi Super Admin atau gunakan tombol "Buat Draf Manual".';
      setAiError(msg);
      onNotify(msg, 'info');
      return;
    }

    const cleanTopic = topik.trim();
    if (cleanTopic.length < 3) {
      const msg = 'Mohon isi Judul / Topik Dokumen minimal 3 karakter terlebih dahulu.';
      setAiError(msg);
      onNotify(msg, 'info');
      return;
    }

    setAiError(null);
    setLoadingAi(true);
    try {
      const requestBody = JSON.stringify({
        schoolId: (schoolId || '').trim(),
        jenis,
        topik: cleanTopic,
        namaSekolah: identitas.namaSekolah,
        tahunPelajaran: tahunPelajaran.trim() || '2026/2027',
        tempat: tempatTtd.trim(),
        tanggal: tanggalTtd,
        penanggungJawab: pjNama.trim(),
        catatan: catatan.trim(),
      });

      const endpoints = ['/api/dokumen/generate', '/.netlify/functions/dokumen-generate'];
      let response: Response | null = null;
      let payload: {
        jenis?: AiDocType;
        judul?: string;
        subjudul?: string;
        sections?: AiDocSection[];
        penutup?: string;
        error?: string;
      } = {};
      let parsedJson = false;

      for (const endpoint of endpoints) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
        });
        const contentType = res.headers.get('content-type') || '';
        const rawText = await res.text();
        let nextPayload: typeof payload = {};
        let isJson = false;
        if (rawText && (contentType.includes('application/json') || rawText.trim().startsWith('{'))) {
          try {
            nextPayload = JSON.parse(rawText) as typeof payload;
            isJson = true;
          } catch {
            isJson = false;
          }
        }
        response = res;
        payload = nextPayload;
        parsedJson = isJson;
        if (isJson || (res.status !== 404 && res.status !== 405)) {
          break;
        }
      }

      if (!response || !response.ok || !parsedJson) {
        if (!response || response.status === 404 || !parsedJson) {
          throw new Error(
            'Fitur buat draf otomatis memerlukan server aplikasi aktif. Pada mode file HTML statis, gunakan tombol "Buat Draf Manual".'
          );
        }
        const rawErr =
          typeof payload.error === 'string' && payload.error.trim()
            ? payload.error
                .replace(/Isi Otomatis AI/gi, 'Buat Draf Otomatis')
                .replace(/Layanan AI/gi, 'Layanan penyusunan otomatis')
                .replace(/Model AI/gi, 'Layanan penyusunan dokumen')
                .replace(/fitur AI/gi, 'fitur buat draf otomatis')
                .replace(/\bAI\b/g, 'sistem')
            : '';
        throw new Error(
          rawErr || 'Gagal menyusun draf dokumen. Silakan coba kembali.'
        );
      }

      const generated: AiGeneratedDocument = {
        id: makeDocId(),
        jenis: payload.jenis || jenis,
        judul: payload.judul || cleanTopic.toUpperCase(),
        subjudul:
          payload.subjudul || `${identitas.namaSekolah} — Tahun Pelajaran ${tahunPelajaran}`,
        nomorDokumen: nomorDokumen.trim(),
        tahunPelajaran: tahunPelajaran.trim() || '2026/2027',
        tempatTtd: tempatTtd.trim(),
        tanggalTtd,
        penanggungJawabNama: pjNama.trim(),
        penanggungJawabNip: pjNip.trim(),
        penanggungJawabJabatan: pjJabatan.trim() || activePreset.defaultPjJabatan,
        sections: Array.isArray(payload.sections) ? payload.sections : [],
        penutup: payload.penutup || '',
        updatedAt: new Date().toISOString(),
      };

      saveCurrentDoc(generated);
      setActiveTab('editor');
      onNotify('Draf dokumen berhasil dibuat dan tersimpan di browser.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses pembuatan draf dokumen.';
      setAiError(msg);
      onNotify(msg, 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleCreateManual = () => {
    const manual = createEmptyManualDoc(
      jenis,
      topik.trim(),
      tahunPelajaran.trim() || '2026/2027',
      tempatTtd.trim(),
      tanggalTtd,
      pjNama.trim(),
      pjNip.trim(),
      pjJabatan.trim(),
      nomorDokumen.trim(),
      identitas.namaSekolah
    );
    saveCurrentDoc(manual);
    setActiveTab('editor');
    onNotify('Draf manual siap diedit.', 'info');
  };

  const handleOpenDraft = (doc: AiGeneratedDocument) => {
    setCurrentDoc(doc);
    setActiveTab('editor');
  };

  const handleDeleteDraft = (id: string) => {
    const next = savedDocs.filter((d) => d.id !== id);
    persistDocs(next);
    if (currentDoc?.id === id) {
      setCurrentDoc(null);
      setActiveTab('buat');
    }
    onNotify('Draf dokumen dihapus.', 'info');
  };

  const updateSection = (idx: number, patch: Partial<AiDocSection>) => {
    if (!currentDoc) return;
    const nextSections = currentDoc.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    saveCurrentDoc({ ...currentDoc, sections: nextSections });
  };

  const removeSection = (idx: number) => {
    if (!currentDoc) return;
    const nextSections = currentDoc.sections.filter((_, i) => i !== idx);
    saveCurrentDoc({ ...currentDoc, sections: nextSections });
  };

  const addSection = () => {
    if (!currentDoc) return;
    const nextSections: AiDocSection[] = [
      ...currentDoc.sections,
      { heading: 'Bagian Baru', paragraphs: [''], bullets: [] },
    ];
    saveCurrentDoc({ ...currentDoc, sections: nextSections });
  };

  const updateTableCell = (secIdx: number, rowIdx: number, colIdx: number, value: string) => {
    if (!currentDoc) return;
    const sec = currentDoc.sections[secIdx];
    if (!sec?.table) return;
    const nextRows = sec.table.rows.map((r, rI) =>
      rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? value : c)) : r
    );
    updateSection(secIdx, { table: { ...sec.table, rows: nextRows } });
  };

  const addTableRow = (secIdx: number) => {
    if (!currentDoc) return;
    const sec = currentDoc.sections[secIdx];
    if (!sec?.table) return;
    const emptyRow = sec.table.headers.map(() => '');
    updateSection(secIdx, { table: { ...sec.table, rows: [...sec.table.rows, emptyRow] } });
  };

  const removeTableRow = (secIdx: number, rowIdx: number) => {
    if (!currentDoc) return;
    const sec = currentDoc.sections[secIdx];
    if (!sec?.table) return;
    const nextRows = sec.table.rows.filter((_, rI) => rI !== rowIdx);
    updateSection(secIdx, { table: { ...sec.table, rows: nextRows } });
  };

  const handlePrintPdf = () => {
    if (!currentDoc) return;
    const html = buildAiDokumenPrintHtml(currentDoc, identitas, customKopHtml, signatures);
    printHtmlViaIframe(html, 'print-ai-doc-iframe');
    onNotify('Menyiapkan dokumen untuk dicetak / simpan PDF...', 'success');
  };

  const handleDownloadWord = async () => {
    if (!currentDoc) return;
    setBusyWord(true);
    try {
      const body = buildAiDokumenBodyHtml(currentDoc, identitas, customKopHtml, signatures);
      await downloadDokumenWord(body, currentDoc.judul || 'Dokumen_Pendukung');
      onNotify('Dokumen Word (.doc) berhasil diunduh.', 'success');
    } catch {
      onNotify('Gagal mengunduh dokumen Word.', 'error');
    } finally {
      setBusyWord(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white border border-slate-200 w-full max-w-5xl rounded-2xl overflow-hidden flex flex-col max-h-[92vh] shadow-xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm truncate">
                Pembuat Dokumen Pendukung
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {hasKopImage
                  ? 'Otomatis memakai kop surat sekolah + garis resmi dari Upload Header.'
                  : 'Memakai kop teks identitas sekolah. Unggah gambar di Upload Header untuk kop resmi.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pembuat dokumen"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-5 border-b border-slate-200 bg-white flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('buat')}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'buat'
                ? 'border-amber-500 text-amber-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Buat &amp; Arsip Draf ({savedDocs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('editor')}
            disabled={!currentDoc}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
              activeTab === 'editor'
                ? 'border-amber-500 text-amber-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Edit &amp; Cetak</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'buat' ? (
            <>
              <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jenis Dokumen
                    </label>
                    <select
                      value={jenis}
                      onChange={(e) => handleJenisChange(e.target.value as AiDocType)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 focus:outline-none focus:border-amber-500"
                    >
                      {AI_DOC_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Judul / Topik Kegiatan
                    </label>
                    <input
                      type="text"
                      value={topik}
                      onChange={(e) => setTopik(e.target.value)}
                      placeholder={activePreset.placeholder}
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Tahun Pelajaran / Anggaran
                    </label>
                    <input
                      type="text"
                      value={tahunPelajaran}
                      onChange={(e) => setTahunPelajaran(e.target.value)}
                      placeholder="2026/2027"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Nomor Dokumen / SK (Opsional)
                    </label>
                    <input
                      type="text"
                      value={nomorDokumen}
                      onChange={(e) => setNomorDokumen(e.target.value)}
                      placeholder="mis. 421.2/015/SD/2026"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Kota / Tempat
                      </label>
                      <input
                        type="text"
                        value={tempatTtd}
                        onChange={(e) => setTempatTtd(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Tanggal</label>
                      <input
                        type="date"
                        value={tanggalTtd}
                        onChange={(e) => setTanggalTtd(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Penanggung Jawab / Pembina (Opsional)
                    </label>
                    <datalist id="bosmart-aidoc-ptk-list">
                      {ptkList.map((p, idx) => (
                        <option key={`${p.nama}-${idx}`} value={p.nama} />
                      ))}
                    </datalist>
                    <input
                      type="text"
                      list="bosmart-aidoc-ptk-list"
                      value={pjNama}
                      onChange={(e) => handlePjNamaChange(e.target.value)}
                      placeholder="Pilih PTK atau ketik nama..."
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      NIP Penanggung Jawab
                    </label>
                    <input
                      type="text"
                      value={pjNip}
                      onChange={(e) => setPjNip(e.target.value)}
                      placeholder="-"
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Jabatan Penanggung Jawab
                    </label>
                    <input
                      type="text"
                      value={pjJabatan}
                      onChange={(e) => setPjJabatan(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Detail / Catatan Khusus (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Contoh: Latihan setiap Sabtu pukul 08.00–10.00 di halaman sekolah, peserta kelas IV–VI (32 siswa), kebutuhan perlengkapan dibiayai BOSP Reguler."
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 resize-y"
                  />
                </div>

                {aiError && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-[11px] font-medium">
                    {aiError}
                  </div>
                )}

                {!aiAutofillAllowed && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-[11px]">
                    Fitur buat draf otomatis belum aktif untuk sekolah ini. Anda tetap dapat menggunakan{' '}
                    <strong>Buat Draf Manual</strong> dengan template kop sekolah resmi.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCreateManual}
                    className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Buat Draf Manual</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateAi}
                    disabled={loadingAi}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {loadingAi ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Menyusun Dokumen...</span>
                      </>
                    ) : (
                      <>
                        <FileText className="w-3.5 h-3.5" />
                        <span>Buat Draf Otomatis</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Saved drafts */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-slate-500" />
                  <span>Arsip Draf Tersimpan (Dapat diedit &amp; dicetak ulang kapan saja)</span>
                </p>
                {savedDocs.length === 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
                    Belum ada draf tersimpan untuk sekolah ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {savedDocs.map((d) => {
                      const lbl =
                        AI_DOC_TYPE_OPTIONS.find((o) => o.value === d.jenis)?.label || 'Dokumen';
                      return (
                        <div
                          key={d.id}
                          className="p-3 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">{d.judul}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {lbl} · TP {d.tahunPelajaran} ·{' '}
                              {new Date(d.updatedAt).toLocaleDateString('id-ID')}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenDraft(d)}
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-semibold cursor-pointer"
                            >
                              Buka
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDraft(d.id)}
                              aria-label="Hapus draf"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : currentDoc ? (
            <div className="space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Judul Dokumen</label>
                  <input
                    type="text"
                    value={currentDoc.judul}
                    onChange={(e) => saveCurrentDoc({ ...currentDoc, judul: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Nomor Dokumen</label>
                  <input
                    type="text"
                    value={currentDoc.nomorDokumen}
                    onChange={(e) =>
                      saveCurrentDoc({ ...currentDoc, nomorDokumen: e.target.value })
                    }
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Subjudul</label>
                  <input
                    type="text"
                    value={currentDoc.subjudul}
                    onChange={(e) => saveCurrentDoc({ ...currentDoc, subjudul: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-3 py-1.5"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tempat TTD</label>
                    <input
                      type="text"
                      value={currentDoc.tempatTtd}
                      onChange={(e) => saveCurrentDoc({ ...currentDoc, tempatTtd: e.target.value })}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Tanggal TTD</label>
                    <input
                      type="date"
                      value={currentDoc.tanggalTtd}
                      onChange={(e) =>
                        saveCurrentDoc({ ...currentDoc, tanggalTtd: e.target.value })
                      }
                      className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* Sections editor */}
              <div className="space-y-3">
                {currentDoc.sections.map((sec, sIdx) => (
                  <div
                    key={sIdx}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sec.heading}
                        onChange={(e) => updateSection(sIdx, { heading: e.target.value })}
                        placeholder="Judul bagian (mis. A. Latar Belakang)"
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-bold text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => removeSection(sIdx)}
                        aria-label="Hapus bagian"
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Paragraf (1 baris = 1 paragraf)
                      </label>
                      <textarea
                        rows={Math.max(2, (sec.paragraphs || []).length + 1)}
                        value={(sec.paragraphs || []).join('\n')}
                        onChange={(e) =>
                          updateSection(sIdx, { paragraphs: e.target.value.split('\n') })
                        }
                        className="w-full border border-slate-200 rounded-lg px-3 py-1.5 leading-relaxed resize-y"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Poin / Daftar (opsional, 1 baris = 1 poin)
                      </label>
                      <textarea
                        rows={Math.max(2, (sec.bullets || []).length)}
                        value={(sec.bullets || []).join('\n')}
                        onChange={(e) =>
                          updateSection(sIdx, {
                            bullets: e.target.value.split('\n'),
                          })
                        }
                        className="w-full border border-slate-200 rounded-lg px-3 py-1.5 leading-relaxed resize-y"
                      />
                    </div>

                    {sec.table && sec.table.headers.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-slate-500">
                            Tabel Lampiran / Jadwal
                          </label>
                          <button
                            type="button"
                            onClick={() => addTableRow(sIdx)}
                            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Tambah Baris
                          </button>
                        </div>
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full border-collapse text-[11px]">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200">
                                {sec.table.headers.map((h, hIdx) => (
                                  <th key={hIdx} className="p-1.5 text-left font-semibold">
                                    {h}
                                  </th>
                                ))}
                                <th className="w-8" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {sec.table.rows.map((row, rIdx) => (
                                <tr key={rIdx}>
                                  {sec.table!.headers.map((_, cIdx) => (
                                    <td key={cIdx} className="p-1">
                                      <input
                                        type="text"
                                        value={row[cIdx] ?? ''}
                                        onChange={(e) =>
                                          updateTableCell(sIdx, rIdx, cIdx, e.target.value)
                                        }
                                        className="w-full border border-slate-200 rounded px-1.5 py-1"
                                      />
                                    </td>
                                  ))}
                                  <td className="p-1 text-center">
                                    <button
                                      type="button"
                                      onClick={() => removeTableRow(sIdx, rIdx)}
                                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addSection}
                  className="w-full py-2 border border-dashed border-slate-300 hover:border-amber-400 hover:bg-amber-50/40 text-slate-600 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Bagian Dokumen</span>
                </button>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Paragraf Penutup</label>
                <textarea
                  rows={2}
                  value={currentDoc.penutup}
                  onChange={(e) => saveCurrentDoc({ ...currentDoc, penutup: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg px-3 py-1.5 resize-y"
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            {currentDoc
              ? 'Semua perubahan tersimpan otomatis di browser.'
              : 'Pilih jenis dokumen lalu klik Buat Draf Otomatis.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadWord}
              disabled={!currentDoc || busyWord}
              className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5 text-blue-600" />
              <span>{busyWord ? 'Menyiapkan...' : 'Unduh Word (.doc)'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={!currentDoc}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
