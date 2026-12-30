import {
  BkuRecord,
  GasConfig,
  IdentitasSekolah,
  MenuMakan,
  PtkRecord,
  RapbsRow,
  RegisterBulananData,
  ShopProfile,
  SummaryBku,
  TaxSheetRow,
  RekonSheetData,
  DataEnrichmentRow,
} from '../types/bosmart';
import {
  clearOfflineCredentialCache,
  saveOfflineCredentialCache,
  verifyOfflineCredentialCache,
} from '../utils/offlineBackup';
import {
  calculateRegisterBulananLocal,
  calculateSummaryFromBku,
  hasDataEnrichmentStructure,
  hasRekonSheetStructure,
  hasTaxSheetStructure,
  parseCsvToMatrix,
  parseDataEnrichmentMatrix,
  parseRekonSheetMatrix,
  parseTaxSheetMatrix,
  recalculateBkuSaldo,
} from '../utils/calculations';
import {
  hashPasswordWithSalt,
  isHashedPassword,
  verifyPasswordWithHash,
} from '../utils/passwordHash';

const KEYS = {
  CONFIG: 'bosmart_gas_config',
  BKU: 'bosmart_bku_data',
  RAPBS: 'bosmart_rapbs_data',
  PTK: 'bosmart_ptk_data',
  TOKO: 'bosmart_toko_list',
  TOKO_LEGACY: 'kwitansi_shop_profile',
  MENU: 'bosmart_menu_makan',
  MENU_OPTIONS: 'bosmart_menu_makan_options',
  IDENTITAS: 'bosmart_identitas_sekolah',
  PASSWORD: 'bosmart_local_password',
};

const DEFAULT_IDENTITAS: IdentitasSekolah = {
  namaSekolah: 'SD Negeri 2 Rajamandalawetan',
  namaKepsek: 'Yuniarti, S.Pd.',
  nipKepsek: '',
  skKepsek: '',
  namaBendahara: 'Bendahara BOSP',
  nipBendahara: '',
  skBendahara: '',
  namaPbj: 'Pelaksana PBJ',
  nipPbj: '',
  terkunci: false,
};

const DEFAULT_TOKO: ShopProfile = {
  nama_toko: 'Toko Mitra Sekolah',
  alamat_toko: 'Bandung Barat',
  telepon_toko: '',
  pemilik_toko: 'Geofaldi',
  logo_toko: '',
  no_rekening: '',
};

const DEFAULT_PTK: PtkRecord[] = [
  { nama: 'Yuniarti, S.Pd.', nip: '-', jabatan: 'Kepala Sekolah' },
  { nama: 'Geofaldi, S.Pd.', nip: '-', jabatan: 'Guru / Bendahara' },
];

const DEFAULT_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbxT1iv8rzpQ_n4dfxv-MBGRXOO1_GGhRy_qHtVWktQT_39sKMdHV9tPcYU85mtpQaF2/exec';

export function getGasConfig(): GasConfig {
  const envUrl =
    (import.meta.env.VITE_GAS_API_URL as string | undefined) || DEFAULT_GAS_API_URL;
  try {
    const raw = localStorage.getItem(KEYS.CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GasConfig>;
      const schoolId = parsed.schoolId || 'SEKOLAH-01';
      const storedUrl = typeof parsed.gasApiUrl === 'string' ? parsed.gasApiUrl.trim() : '';
      const resolvedUrl =
        storedUrl || (schoolId !== 'SEKOLAH-01' ? parsed.gasApiUrl ?? '' : envUrl);
      return {
        gasApiUrl: resolvedUrl,
        schoolId,
        useLocalFallback: parsed.useLocalFallback ?? true,
        externalUrls: {
          rekonsiliasi: parsed.externalUrls?.rekonsiliasi || '',
          rekapPajak: parsed.externalUrls?.rekapPajak || '',
          komponenPenggunaan: parsed.externalUrls?.komponenPenggunaan || '',
        },
      };
    }
  } catch {
    // ignore storage errors
  }

  return {
    gasApiUrl: envUrl,
    schoolId: 'SEKOLAH-01',
    useLocalFallback: true,
    externalUrls: {
      rekonsiliasi: '',
      rekapPajak: '',
      komponenPenggunaan: '',
    },
  };
}

export function saveGasConfig(config: GasConfig): void {
  localStorage.setItem(KEYS.CONFIG, JSON.stringify(config));
}

function hasActiveGasEndpoint(): boolean {
  const cfg = getGasConfig();
  return Boolean(cfg.gasApiUrl && cfg.gasApiUrl.trim().startsWith('http'));
}

async function callGasEndpoint<T>(
  action: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 15000
): Promise<T> {
  const cfg = getGasConfig();
  if (!cfg.gasApiUrl || !cfg.gasApiUrl.trim().startsWith('http')) {
    throw new Error('URL endpoint Database belum diatur.');
  }

  const targetUrl = cfg.gasApiUrl.trim();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        schoolId: cfg.schoolId,
        ...payload,
      }),
    });
  } catch (networkErr) {
    if (networkErr instanceof DOMException && networkErr.name === 'AbortError') {
      throw new Error(
        'Koneksi ke Database terlalu lama (timeout 15 detik). Silakan tekan "Sinkronkan Data" untuk mencoba ulang.'
      );
    }
    throw new Error(
      `Gagal menghubungi endpoint Database (${networkErr instanceof Error ? networkErr.message : 'CORS/Jaringan'}). Pastikan URL koneksi aktif dan dapat diakses.`
    );
  } finally {
    window.clearTimeout(timer);
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal terhubung ke Database.`);
  }

  const text = await response.text();
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      'Database mengembalikan halaman HTML (bukan JSON). Pastikan layanan Database sudah aktif dan izin akses publik diaktifkan.'
    );
  }

  let parsed: { success?: boolean; data?: T; message?: string } & T;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Respons dari Database bukan JSON yang valid.');
  }

  if (parsed && typeof parsed === 'object' && 'success' in parsed && parsed.success === false && !('url' in parsed)) {
    throw new Error(parsed.message || 'Operasi Database gagal.');
  }

  return ('data' in parsed && parsed.data !== undefined ? parsed.data : parsed) as T;
}

export async function testGasConnection(
  url: string,
  schoolId = 'SEKOLAH-01'
): Promise<{ ok: boolean; message: string; bkuCount?: number; schoolName?: string }> {
  const cleanUrl = url.trim();
  if (!cleanUrl.startsWith('http')) {
    return { ok: false, message: 'URL endpoint Database harus diawali https://...' };
  }
  if (cleanUrl.endsWith('/dev')) {
    return {
      ok: false,
      message: 'Jangan gunakan URL /dev (hanya untuk editor). Gunakan URL Web App yang berakhiran /exec.',
    };
  }

  const postAction = async <T,>(action: string, extra: Record<string, unknown> = {}) => {
    const response = await fetch(cleanUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, schoolId, ...extra }),
    });
    if (!response.ok) {
      throw new Error(`Server merespons status HTTP ${response.status}`);
    }
    const text = (await response.text()).trim();
    if (text.startsWith('<')) {
      throw new Error(
        'Server mengembalikan HTML (bukan JSON). Pastikan doPost(e) sudah di-deploy dengan New Version, Execute as: Me, dan Who has access: Anyone.'
      );
    }
    const json = JSON.parse(text) as { success?: boolean; data?: T; message?: string };
    if (json.success === false) {
      throw new Error(json.message || `Action ${action} gagal di Database.`);
    }
    return json;
  };

  try {
    const pingRes = await postAction<unknown>('ping');
    let bkuCount: number | undefined;
    let schoolName: string | undefined;

    try {
      const bkuRes = await postAction<BkuRecord[]>('getDataFromSpreadsheet');
      if (Array.isArray(bkuRes.data)) {
        bkuCount = bkuRes.data.length;
      } else if (Array.isArray(bkuRes)) {
        bkuCount = bkuRes.length;
      }
    } catch (bkuErr) {
      return {
        ok: false,
        message: `Ping berhasil, tetapi gagal membaca BKU: ${bkuErr instanceof Error ? bkuErr.message : 'Unknown error'}`,
      };
    }

    try {
      const idRes = await postAction<IdentitasSekolah>('ambilIdentitasDariSheets', { idSekolah: schoolId });
      if (idRes.data?.namaSekolah) {
        schoolName = idRes.data.namaSekolah;
      }
    } catch {
      // optional diagnostic
    }

    const baseMsg = pingRes.message || 'Terhubung ke Database!';
    const detail = [
      bkuCount !== undefined ? `${bkuCount} baris BKU ditemukan` : null,
      schoolName ? `Sekolah: ${schoolName}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      ok: true,
      message: detail ? `${baseMsg} (${detail})` : baseMsg,
      bkuCount,
      schoolName,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menghubungi endpoint GAS. Pastikan akses deployment Web App adalah "Anyone".',
    };
  }
}

export async function verifikasiLoginSekolah(username: string, password: string): Promise<boolean> {
  const cfg = getGasConfig();
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{ valid?: boolean } | boolean>('verifikasiLoginSekolah', {
        username,
        password,
      });
      const isValid =
        typeof res === 'boolean'
          ? res
          : res && typeof res === 'object' && 'valid' in res
          ? Boolean(res.valid)
          : Boolean(res);
      if (isValid) {
        saveOfflineCredentialCache({
          app: 'bosmart',
          schoolId: cfg.schoolId,
          username,
          password,
        });
      }
      return isValid;
    } catch (err) {
      const cached = verifyOfflineCredentialCache({
        app: 'bosmart',
        schoolId: cfg.schoolId,
        username,
        password,
      });
      if (cached) return true;
      if (!cfg.useLocalFallback) throw err;
    }
  }

  const cached = verifyOfflineCredentialCache({
    app: 'bosmart',
    schoolId: cfg.schoolId,
    username,
    password,
  });
  if (cached) return true;

  const storedPass = localStorage.getItem(KEYS.PASSWORD);
  if (username.trim().toLowerCase() !== 'admin') return false;
  if (!storedPass) return password === 'admin';
  if (isHashedPassword(storedPass)) {
    return verifyPasswordWithHash(password, 'bosmart-school-operator', storedPass);
  }
  if (password === storedPass) {
    const hashed = await hashPasswordWithSalt(password, 'bosmart-school-operator');
    localStorage.setItem(KEYS.PASSWORD, hashed);
    return true;
  }
  return false;
}

export async function gantiPasswordSekolah(
  idSekolah: string,
  passLama: string,
  passBaru: string,
  fallbackIds: string[] = []
): Promise<{ success: boolean; message: string }> {
  const cleanId = String(idSekolah || '').trim();
  const cleanLama = String(passLama || '').trim();
  const cleanBaru = String(passBaru || '').trim();

  if (!cleanLama) {
    return { success: false, message: 'Password lama tidak boleh kosong.' };
  }
  if (cleanBaru.length < 4) {
    return { success: false, message: 'Password baru minimal 4 karakter.' };
  }
  if (cleanLama === cleanBaru) {
    return { success: false, message: 'Password baru harus berbeda dari password lama.' };
  }

  if (hasActiveGasEndpoint()) {
    const candidates = Array.from(
      new Set([cleanId, ...fallbackIds.map((v) => String(v || '').trim())].filter(Boolean))
    );
    const idCandidates = candidates.length > 0 ? candidates : [''];
    let lastError = 'Gagal mengganti password di Database.';

    for (let i = 0; i < idCandidates.length; i++) {
      const candidateId = idCandidates[i];
      try {
        const res = await callGasEndpoint<{ success?: boolean; message?: string }>(
          'gantiPasswordSekolah',
          {
            idSekolah: candidateId,
            passLama: cleanLama,
            passBaru: cleanBaru,
          }
        );
        const ok = res?.success !== false;
        if (ok) {
          clearOfflineCredentialCache('bosmart', cleanId);
          return {
            success: true,
            message: res?.message || 'Password berhasil diperbarui!',
          };
        }
        lastError = res?.message || 'Gagal mengganti password.';
        const isIdMissing = /id\s*sekolah\s*tidak\s*ditemukan/i.test(lastError);
        if (!isIdMissing || i === idCandidates.length - 1) {
          return { success: false, message: lastError };
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Gagal mengganti password di Database.';
        const isIdMissing = /id\s*sekolah\s*tidak\s*ditemukan/i.test(lastError);
        if (!isIdMissing || i === idCandidates.length - 1) {
          // Jangan fallback ke password lokal ('admin') ketika server Database aktif
          return { success: false, message: lastError };
        }
      }
    }

    return { success: false, message: lastError };
  }

  const storedPass = localStorage.getItem(KEYS.PASSWORD);
  const oldMatches = !storedPass
    ? cleanLama === 'admin'
    : isHashedPassword(storedPass)
    ? await verifyPasswordWithHash(cleanLama, 'bosmart-school-operator', storedPass)
    : cleanLama === storedPass;

  if (!oldMatches) {
    return { success: false, message: 'Password lama tidak sesuai.' };
  }
  const hashedNew = await hashPasswordWithSalt(cleanBaru, 'bosmart-school-operator');
  localStorage.setItem(KEYS.PASSWORD, hashedNew);
  clearOfflineCredentialCache('bosmart', cleanId);
  return { success: true, message: 'Password lokal berhasil diperbarui.' };
}

export async function getDataFromSpreadsheetWithStatus(): Promise<{
  records: BkuRecord[];
  source: 'gas' | 'local';
  gasError?: string;
}> {
  let gasError: string | undefined;

  if (hasActiveGasEndpoint()) {
    try {
      const data = await callGasEndpoint<BkuRecord[]>('getDataFromSpreadsheet');
      if (Array.isArray(data)) {
        const normalized = recalculateBkuSaldo(data);
        localStorage.setItem(KEYS.BKU, JSON.stringify(normalized));
        return { records: normalized, source: 'gas' };
      }
      gasError = 'Respons data dari Database bukan berupa array data BKU.';
    } catch (err) {
      const cfg = getGasConfig();
      gasError = err instanceof Error ? err.message : 'Gagal mengambil data BKU dari Database.';
      if (!cfg.useLocalFallback) throw new Error(gasError);
    }
  }

  const raw = localStorage.getItem(KEYS.BKU);
  if (!raw) return { records: [], source: 'local', gasError };
  try {
    return {
      records: recalculateBkuSaldo(JSON.parse(raw) as BkuRecord[]),
      source: 'local',
      gasError,
    };
  } catch {
    return { records: [], source: 'local', gasError };
  }
}

export async function getDataFromSpreadsheet(): Promise<BkuRecord[]> {
  const res = await getDataFromSpreadsheetWithStatus();
  return res.records;
}

export async function saveAllDataToSpreadsheet(records: BkuRecord[]): Promise<BkuRecord[]> {
  const cfg = getGasConfig();
  const withSchoolId = records.map((r) => ({
    ...r,
    id_sekolah: r.id_sekolah || cfg.schoolId,
  }));
  const normalized = recalculateBkuSaldo(withSchoolId);
  localStorage.setItem(KEYS.BKU, JSON.stringify(normalized));

  if (hasActiveGasEndpoint()) {
    try {
      await callGasEndpoint('saveAllDataToSpreadsheet', { data: normalized });
    } catch (err) {
      if (!cfg.useLocalFallback) throw err;
    }
  }

  return normalized;
}

export async function kosongkanBKU(): Promise<void> {
  localStorage.removeItem(KEYS.BKU);
  if (hasActiveGasEndpoint()) {
    try {
      await callGasEndpoint('kosongkanBKU');
    } catch (err) {
      const cfg = getGasConfig();
      if (!cfg.useLocalFallback) throw err;
    }
  }
}

export async function getSummaryCustomBKU(localRecords: BkuRecord[]): Promise<SummaryBku> {
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{
        penerimaan?: number;
        pengeluaran?: number;
        saldo?: number;
      }>('getSummaryCustomBKU');
      const hasSaldoField =
        res !== null &&
        typeof res === 'object' &&
        'saldo' in res &&
        res.saldo !== undefined &&
        res.saldo !== null;
      const penerimaan = Number(res?.penerimaan) || 0;
      const pengeluaran = Number(res?.pengeluaran) || 0;
      const saldo = hasSaldoField ? Number(res?.saldo) || 0 : penerimaan - pengeluaran;
      if (penerimaan !== 0 || pengeluaran !== 0 || saldo !== 0 || localRecords.length === 0) {
        return { penerimaan, pengeluaran, saldo };
      }
    } catch {
      // Fallback to local BKU computation when offline/unreachable
    }
  }
  return calculateSummaryFromBku(localRecords);
}

export async function getRapbsLocal(): Promise<RapbsRow[]> {
  try {
    const raw = localStorage.getItem(KEYS.RAPBS);
    return raw ? (JSON.parse(raw) as RapbsRow[]) : [];
  } catch {
    return [];
  }
}

export async function simpanRapbsKeSheets(
  dataRapbs: RapbsRow[]
): Promise<{ success: boolean; message: string }> {
  localStorage.setItem(KEYS.RAPBS, JSON.stringify(dataRapbs));

  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{ success: boolean; message: string }>('simpanRapbsKeSheets', {
        dataRapbs,
      });
      return res;
    } catch (err) {
      const cfg = getGasConfig();
      if (!cfg.useLocalFallback) {
        return { success: false, message: err instanceof Error ? err.message : 'Gagal menyimpan RAPBS.' };
      }
    }
  }

  return {
    success: true,
    message: `Berhasil mengimpor ${dataRapbs.length} baris RAPBS ke aplikasi.`,
  };
}

export async function getDaftarPtkFromSheets(): Promise<PtkRecord[]> {
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<PtkRecord[]>('getDaftarPtkFromSheets');
      if (Array.isArray(res) && res.length > 0) {
        localStorage.setItem(KEYS.PTK, JSON.stringify(res));
        return res;
      }
    } catch {
      // fallback
    }
  }

  try {
    const raw = localStorage.getItem(KEYS.PTK);
    if (raw) {
      const parsed = JSON.parse(raw) as PtkRecord[];
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_PTK;
}

export async function simpanPtkKeSheets(
  dataPtk: PtkRecord[]
): Promise<{ success: boolean; message: string }> {
  localStorage.setItem(KEYS.PTK, JSON.stringify(dataPtk));

  if (hasActiveGasEndpoint()) {
    try {
      return await callGasEndpoint<{ success: boolean; message: string }>('simpanPtkKeSheets', {
        dataPtk,
      });
    } catch (err) {
      const cfg = getGasConfig();
      if (!cfg.useLocalFallback) {
        return { success: false, message: err instanceof Error ? err.message : 'Gagal menyimpan PTK.' };
      }
    }
  }

  return {
    success: true,
    message: `Berhasil mengimpor ${dataPtk.length} data PTK.`,
  };
}

function normalizeShopProfile(raw: ShopProfile & Record<string, unknown>): ShopProfile {
  let noRekening = typeof raw.no_rekening === 'string' ? raw.no_rekening.trim() : '';
  if (!noRekening && raw.no_rekening != null) {
    noRekening = String(raw.no_rekening).trim();
  }
  if (!noRekening) {
    const matchedKey = Object.keys(raw).find((k) => k.toLowerCase().includes('reken'));
    if (matchedKey && raw[matchedKey] != null) {
      noRekening = String(raw[matchedKey]).trim();
    }
  }
  return {
    ...raw,
    nama_toko: String(raw.nama_toko || '').trim(),
    logo_toko: String(raw.logo_toko || '').trim(),
    alamat_toko: String(raw.alamat_toko || '').trim(),
    pemilik_toko: String(raw.pemilik_toko || '').trim(),
    telepon_toko: String(raw.telepon_toko || '').trim(),
    no_rekening: noRekening,
  };
}

export async function getDatabaseToko(): Promise<ShopProfile[]> {
  if (hasActiveGasEndpoint()) {
    try {
      const list = await callGasEndpoint<Array<ShopProfile & Record<string, unknown>>>(
        'getDatabaseToko'
      );
      if (Array.isArray(list) && list.length > 0) {
        const normalized = list.map(normalizeShopProfile);
        localStorage.setItem(KEYS.TOKO, JSON.stringify(normalized));
        return normalized;
      }
    } catch {
      // fallback
    }
  }

  try {
    const rawList = localStorage.getItem(KEYS.TOKO);
    if (rawList) {
      const parsed = JSON.parse(rawList) as Array<ShopProfile & Record<string, unknown>>;
      if (parsed.length > 0) return parsed.map(normalizeShopProfile);
    }
    const legacy = localStorage.getItem(KEYS.TOKO_LEGACY);
    if (legacy) {
      return [normalizeShopProfile(JSON.parse(legacy) as ShopProfile & Record<string, unknown>)];
    }
  } catch {
    // ignore
  }
  return [DEFAULT_TOKO];
}

export async function simpanPengaturanToko(dataForm: ShopProfile): Promise<ShopProfile[]> {
  const payload: ShopProfile = normalizeShopProfile(
    dataForm as ShopProfile & Record<string, unknown>
  );
  localStorage.setItem(KEYS.TOKO_LEGACY, JSON.stringify(payload));

  const existing = await getDatabaseToko();
  const idx = existing.findIndex(
    (t) => t.nama_toko.trim().toLowerCase() === payload.nama_toko.trim().toLowerCase()
  );
  const updatedList = [...existing];
  if (idx >= 0) {
    updatedList[idx] = payload;
  } else {
    updatedList.unshift(payload);
  }
  localStorage.setItem(KEYS.TOKO, JSON.stringify(updatedList));

  if (hasActiveGasEndpoint()) {
    try {
      await callGasEndpoint('simpanPengaturanToko', { dataForm: payload });
    } catch (err) {
      const cfg = getGasConfig();
      if (!cfg.useLocalFallback) throw err;
    }
  }

  return updatedList;
}

export async function getMenuMakan(): Promise<MenuMakan | null> {
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<MenuMakan | MenuMakan[]>('getMenuMakan');
      const obj = Array.isArray(res) ? res[0] : res;
      if (obj) {
        if (Array.isArray(obj.daftarMenu) && obj.daftarMenu.length > 0) {
          localStorage.setItem(
            KEYS.MENU_OPTIONS,
            JSON.stringify(normalizeMenuOptions(obj.daftarMenu))
          );
        }
        localStorage.setItem(KEYS.MENU, JSON.stringify(obj));
        return obj;
      }
    } catch {
      // fallback
    }
  }

  try {
    const raw = localStorage.getItem(KEYS.MENU);
    return raw ? (JSON.parse(raw) as MenuMakan) : null;
  } catch {
    return null;
  }
}

function normalizeMenuOptions(rawItems: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawItems) {
    const text = String(item ?? '').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

export interface FetchMenuOptionsResult {
  options: string[];
  source: 'gas' | 'csv' | 'cache' | 'none';
  error?: string;
}

export async function fetchMenuMakanOptions(
  schoolSpreadsheetUrl?: string
): Promise<FetchMenuOptionsResult> {
  // 1) Utamakan action Apps Script getDaftarMenuMakan (mendukung spreadsheet privat)
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<string[] | { options?: string[]; daftarMenu?: string[] }>(
        'getDaftarMenuMakan'
      );
      const rawList = Array.isArray(res)
        ? res
        : Array.isArray(res?.options)
          ? res.options
          : Array.isArray(res?.daftarMenu)
            ? res.daftarMenu
            : null;
      if (rawList) {
        const options = normalizeMenuOptions(rawList);
        localStorage.setItem(KEYS.MENU_OPTIONS, JSON.stringify(options));
        return { options, source: 'gas' };
      }
    } catch {
      // Fallback ke pembacaan CSV langsung atau data daftarMenu dari getMenuMakan
    }
  }

  // 2) Coba dari getMenuMakan jika versi Code.gs sudah menyertakan daftarMenu
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<MenuMakan | MenuMakan[]>('getMenuMakan');
      const obj = Array.isArray(res) ? res[0] : res;
      if (obj && Array.isArray(obj.daftarMenu)) {
        const options = normalizeMenuOptions(obj.daftarMenu);
        if (options.length > 0) {
          localStorage.setItem(KEYS.MENU_OPTIONS, JSON.stringify(options));
          return { options, source: 'gas' };
        }
      }
    } catch {
      // Lanjut ke fallback CSV
    }
  }

  // 3) Fallback langsung via Google Sheets gviz CSV (tab BKU rentang BQ17:BQ25)
  const schoolSheetUrl = (schoolSpreadsheetUrl || '').trim();
  const parsed = extractSheetIdAndGid(schoolSheetUrl);
  if (parsed) {
    const csvUrls = [
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&sheet=BKU&range=BQ17:BQ25&headers=0`,
    ];
    if (parsed.gid) {
      csvUrls.push(
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&gid=${parsed.gid}&range=BQ17:BQ25&headers=0`
      );
    }
    for (const csvUrl of csvUrls) {
      try {
        const res = await fetch(csvUrl, { method: 'GET' });
        if (!res.ok) continue;
        const text = await res.text();
        const trimmed = text.trim();
        if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
          continue;
        }
        const matrix = parseCsvToMatrix(text);
        const options = normalizeMenuOptions(matrix.map((row) => row[0]));
        localStorage.setItem(KEYS.MENU_OPTIONS, JSON.stringify(options));
        return { options, source: 'csv' };
      } catch {
        // Coba kandidat berikutnya
      }
    }
  }

  // 4) Fallback cache lokal terakhir bila tersedia
  try {
    const cachedRaw = localStorage.getItem(KEYS.MENU_OPTIONS);
    if (cachedRaw) {
      const parsedCache = JSON.parse(cachedRaw);
      if (Array.isArray(parsedCache)) {
        const options = normalizeMenuOptions(parsedCache);
        if (options.length > 0) {
          return { options, source: 'cache' };
        }
      }
    }
  } catch {
    // Abaikan cache rusak
  }

  return {
    options: [],
    source: 'none',
    error: 'Daftar menu belum dapat dimuat dari Database.',
  };
}

export async function simpanMenuMakan(dataMenu: MenuMakan): Promise<void> {
  localStorage.setItem(KEYS.MENU, JSON.stringify(dataMenu));
  if (hasActiveGasEndpoint()) {
    try {
      await callGasEndpoint('simpanMenuMakan', { dataMenu });
    } catch (err) {
      const cfg = getGasConfig();
      if (!cfg.useLocalFallback) throw err;
    }
  }
}

export async function ambilIdentitasDariSheets(idSekolah?: string): Promise<IdentitasSekolah> {
  const cfg = getGasConfig();
  const lockKey = `bosmart_identitas_locked_${(idSekolah || cfg.schoolId || 'DEFAULT').toUpperCase()}`;
  const isLocallyLocked = localStorage.getItem(lockKey) === 'true';

  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<IdentitasSekolah>('ambilIdentitasDariSheets', {
        idSekolah,
      });
      if (res && res.namaSekolah) {
        const merged = {
          ...DEFAULT_IDENTITAS,
          ...res,
          terkunci: Boolean(res.terkunci || isLocallyLocked),
        };
        if (merged.terkunci) {
          localStorage.setItem(lockKey, 'true');
        }
        localStorage.setItem(KEYS.IDENTITAS, JSON.stringify(merged));
        return merged;
      }
    } catch {
      // fallback
    }
  }

  try {
    const raw = localStorage.getItem(KEYS.IDENTITAS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<IdentitasSekolah>;
      return {
        ...DEFAULT_IDENTITAS,
        ...parsed,
        terkunci: Boolean(parsed.terkunci || isLocallyLocked),
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_IDENTITAS, terkunci: isLocallyLocked };
}

export async function simpanIdentitasKeSheets(dataSekolah: IdentitasSekolah): Promise<void> {
  const cfg = getGasConfig();
  const schoolKey = (dataSekolah.id_sekolah || cfg.schoolId || 'DEFAULT').toUpperCase();
  const lockKey = `bosmart_identitas_locked_${schoolKey}`;
  if (dataSekolah.terkunci) {
    localStorage.setItem(lockKey, 'true');
  } else {
    localStorage.removeItem(lockKey);
  }
  const payload = {
    ...dataSekolah,
    id_sekolah: dataSekolah.id_sekolah || cfg.schoolId,
  };
  localStorage.setItem(KEYS.IDENTITAS, JSON.stringify(payload));
  if (hasActiveGasEndpoint()) {
    try {
      await callGasEndpoint('simpanIdentitasKeSheets', { dataSekolah: payload });
    } catch (err) {
      if (!cfg.useLocalFallback) throw err;
    }
  }
}

export async function getDataRegisterBulanan(
  idSekolah: string,
  bulanPilihan: string,
  localRecords: BkuRecord[],
  identitas: IdentitasSekolah,
  customBankAmount?: number
): Promise<RegisterBulananData> {
  if (hasActiveGasEndpoint() && customBankAmount === undefined) {
    try {
      const res = await callGasEndpoint<RegisterBulananData>('getDataRegisterBulanan', {
        idSekolah,
        bulanPilihan,
      });
      if (res && res.rincianUang) return res;
    } catch {
      // fallback to local BKU calculation
    }
  }

  return calculateRegisterBulananLocal(localRecords, bulanPilihan, identitas, customBankAmount);
}

export async function fetchSheetExternalUrl(
  type: 'rekonsiliasi' | 'rekapPajak' | 'komponenPenggunaan'
): Promise<string> {
  const cfg = getGasConfig();
  const configured = cfg.externalUrls[type];
  if (configured && configured.trim()) return configured.trim();

  if (hasActiveGasEndpoint()) {
    const actionMap = {
      rekonsiliasi: 'ambilUrlRekonsiliasi',
      rekapPajak: 'ambilUrlRekapPajak',
      komponenPenggunaan: 'ambilUrlKomponenPenggunaan',
    };
    try {
      const res = await callGasEndpoint<{ success?: boolean; url?: string }>(actionMap[type]);
      if (res?.url) return res.url;
    } catch {
      // ignore
    }
  }
  return '';
}

const TAX_SHEET_NAME_CANDIDATES = ['Ohjdury4k51%?;', '0hjdury4k51%?;'];

function extractSheetIdAndGid(url: string): { spreadsheetId: string; gid: string } | null {
  if (!url) return null;
  const idMatch = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return null;
  const gidMatch = url.match(/[?&#]gid=(\d+)/);
  return {
    spreadsheetId: idMatch[1],
    gid: gidMatch ? gidMatch[1] : '',
  };
}

export interface FetchRekapPajakResult {
  success: boolean;
  rows: TaxSheetRow[];
  sheetName?: string;
  sheetUrl: string;
  source: 'gas' | 'csv' | 'none';
  error?: string;
}

export async function fetchRekapPajakFromSheets(
  preferredUrl?: string,
  schoolSpreadsheetUrl?: string
): Promise<FetchRekapPajakResult> {
  let resolvedUrl = (preferredUrl || '').trim();
  if (!resolvedUrl) {
    resolvedUrl = await fetchSheetExternalUrl('rekapPajak');
  }
  const schoolSheetUrl = (schoolSpreadsheetUrl || '').trim();

  // 1) Utamakan action Apps Script getRekapPajakFromSheets (mendukung spreadsheet privat & nama tab langsung)
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{
        rows?: TaxSheetRow[];
        matrix?: unknown[][];
        sheetName?: string;
        sheetUrl?: string;
      }>('getRekapPajakFromSheets', {
        sheetName: TAX_SHEET_NAME_CANDIDATES[0],
        sheetNames: TAX_SHEET_NAME_CANDIDATES,
        sheetUrl: resolvedUrl || schoolSheetUrl,
      });

      if (res?.sheetUrl) {
        resolvedUrl = res.sheetUrl;
      }

      if (res && Array.isArray(res.rows)) {
        return {
          success: true,
          rows: res.rows,
          sheetName: res.sheetName || TAX_SHEET_NAME_CANDIDATES[0],
          sheetUrl: resolvedUrl || schoolSheetUrl,
          source: 'gas',
        };
      }
      if (res && Array.isArray(res.matrix) && hasTaxSheetStructure(res.matrix)) {
        return {
          success: true,
          rows: parseTaxSheetMatrix(res.matrix),
          sheetName: res.sheetName || TAX_SHEET_NAME_CANDIDATES[0],
          sheetUrl: resolvedUrl || schoolSheetUrl,
          source: 'gas',
        };
      }
    } catch {
      // Fallback ke pembacaan CSV langsung jika Code.gs belum diperbarui
    }
  }

  // 2) Fallback langsung via Google Sheets gviz/export CSV
  // Prioritaskan spreadsheetUrl sekolah dengan tab Ohjdury4k51%?; (atau 0hjdury4k51%?;), lalu fallback URL sel P2
  const urlCandidates: Array<{ url: string; gid: string; label: string }> = [];
  const seenKey = new Set<string>();

  const addSheetNameCandidates = (sourceUrl: string) => {
    const parsed = extractSheetIdAndGid(sourceUrl);
    if (!parsed) return;
    for (const tabName of TAX_SHEET_NAME_CANDIDATES) {
      const csvUrl = `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
      if (!seenKey.has(csvUrl)) {
        seenKey.add(csvUrl);
        urlCandidates.push({ url: csvUrl, gid: parsed.gid, label: tabName });
      }
    }
  };

  if (schoolSheetUrl) addSheetNameCandidates(schoolSheetUrl);
  if (resolvedUrl) addSheetNameCandidates(resolvedUrl);

  for (const sourceUrl of [resolvedUrl, schoolSheetUrl]) {
    const parsed = extractSheetIdAndGid(sourceUrl);
    if (!parsed) continue;
    if (parsed.gid) {
      for (const csvUrl of [
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&gid=${parsed.gid}`,
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv&gid=${parsed.gid}`,
      ]) {
        if (!seenKey.has(csvUrl)) {
          seenKey.add(csvUrl);
          urlCandidates.push({ url: csvUrl, gid: parsed.gid, label: TAX_SHEET_NAME_CANDIDATES[0] });
        }
      }
    }
  }

  for (const candidate of urlCandidates) {
    try {
      const res = await fetch(candidate.url, { method: 'GET' });
      if (!res.ok) continue;
      const text = await res.text();
      const trimmed = text.trim();
      if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
        continue;
      }
      const matrix = parseCsvToMatrix(text);
      if (!hasTaxSheetStructure(matrix)) {
        continue;
      }
      const rows = parseTaxSheetMatrix(matrix);
      return {
        success: true,
        rows,
        sheetName: candidate.label,
        sheetUrl: resolvedUrl || schoolSheetUrl,
        source: 'csv',
      };
    } catch {
      // Coba kandidat berikutnya
    }
  }

  if (schoolSheetUrl || resolvedUrl) {
    return {
      success: false,
      rows: [],
      sheetUrl: resolvedUrl || schoolSheetUrl,
      source: 'none',
      error:
        'Tidak dapat membaca tab Ohjdury4k51%?; dari Google Sheets. Pastikan Code.gs sudah diperbarui dengan fungsi getRekapPajakFromSheets atau spreadsheet dapat dilihat dengan link.',
    };
  }

  return {
    success: false,
    rows: [],
    sheetUrl: '',
    source: 'none',
    error: 'URL Spreadsheet sekolah atau link Rekap Pajak (sel P2) belum diatur.',
  };
}

const REKON_SHEET_NAME_CANDIDATES = ['Kcvmerop&%$?'];

export interface FetchRekonsiliasiResult {
  success: boolean;
  data: RekonSheetData | null;
  sheetName?: string;
  sheetUrl: string;
  source: 'gas' | 'csv' | 'none';
  error?: string;
}

export async function fetchRekonsiliasiFromSheets(
  preferredUrl?: string,
  schoolSpreadsheetUrl?: string
): Promise<FetchRekonsiliasiResult> {
  let resolvedUrl = (preferredUrl || '').trim();
  if (!resolvedUrl) {
    resolvedUrl = await fetchSheetExternalUrl('rekonsiliasi');
  }
  const schoolSheetUrl = (schoolSpreadsheetUrl || '').trim();

  // 1) Utamakan action Apps Script getRekonsiliasiFromSheets (mendukung spreadsheet privat)
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{
        matrix?: unknown[][];
        sheetName?: string;
        sheetUrl?: string;
      }>('getRekonsiliasiFromSheets', {
        sheetName: REKON_SHEET_NAME_CANDIDATES[0],
        sheetNames: REKON_SHEET_NAME_CANDIDATES,
        sheetUrl: resolvedUrl || schoolSheetUrl,
      });

      if (res?.sheetUrl) {
        resolvedUrl = res.sheetUrl;
      }

      if (res && Array.isArray(res.matrix) && hasRekonSheetStructure(res.matrix)) {
        return {
          success: true,
          data: parseRekonSheetMatrix(res.matrix),
          sheetName: res.sheetName || REKON_SHEET_NAME_CANDIDATES[0],
          sheetUrl: resolvedUrl || schoolSheetUrl,
          source: 'gas',
        };
      }
    } catch {
      // Fallback ke pembacaan CSV langsung jika Code.gs belum diperbarui
    }
  }

  // 2) Fallback langsung via Google Sheets gviz/export CSV
  const urlCandidates: Array<{ url: string; label: string }> = [];
  const seenKey = new Set<string>();

  const addSheetNameCandidates = (sourceUrl: string) => {
    const parsed = extractSheetIdAndGid(sourceUrl);
    if (!parsed) return;
    for (const tabName of REKON_SHEET_NAME_CANDIDATES) {
      const csvUrl = `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}&headers=0`;
      if (!seenKey.has(csvUrl)) {
        seenKey.add(csvUrl);
        urlCandidates.push({ url: csvUrl, label: tabName });
      }
    }
  };

  if (schoolSheetUrl) addSheetNameCandidates(schoolSheetUrl);
  if (resolvedUrl) addSheetNameCandidates(resolvedUrl);

  for (const sourceUrl of [resolvedUrl, schoolSheetUrl]) {
    const parsed = extractSheetIdAndGid(sourceUrl);
    if (!parsed || !parsed.gid) continue;
    for (const csvUrl of [
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/gviz/tq?tqx=out:csv&gid=${parsed.gid}&headers=0`,
      `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/export?format=csv&gid=${parsed.gid}`,
    ]) {
      if (!seenKey.has(csvUrl)) {
        seenKey.add(csvUrl);
        urlCandidates.push({ url: csvUrl, label: REKON_SHEET_NAME_CANDIDATES[0] });
      }
    }
  }

  for (const candidate of urlCandidates) {
    try {
      const res = await fetch(candidate.url, { method: 'GET' });
      if (!res.ok) continue;
      const text = await res.text();
      const trimmed = text.trim();
      if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
        continue;
      }
      const matrix = parseCsvToMatrix(text);
      if (!hasRekonSheetStructure(matrix)) {
        continue;
      }
      return {
        success: true,
        data: parseRekonSheetMatrix(matrix),
        sheetName: candidate.label,
        sheetUrl: resolvedUrl || schoolSheetUrl,
        source: 'csv',
      };
    } catch {
      // Coba kandidat berikutnya
    }
  }

  return {
    success: false,
    data: null,
    sheetUrl: resolvedUrl || schoolSheetUrl,
    source: 'none',
    error: 'Gagal memuat data rekonsiliasi dari Database.',
  };
}

const DATA_ENRICHMENT_SHEET_NAME_CANDIDATES = ['Lkbvyri%*@#'];

export interface FetchDataEnrichmentResult {
  success: boolean;
  totalRows: number;
  decimalRows: DataEnrichmentRow[];
  source: 'gas' | 'csv' | 'none';
  error?: string;
}

export async function fetchDataEnrichmentFromSheets(
  schoolSpreadsheetUrl?: string
): Promise<FetchDataEnrichmentResult> {
  const schoolSheetUrl = (schoolSpreadsheetUrl || '').trim();

  // 1) Utamakan action Apps Script getDataEnrichmentFromSheets (mendukung spreadsheet privat)
  if (hasActiveGasEndpoint()) {
    try {
      const res = await callGasEndpoint<{
        matrix?: unknown[][];
        sheetName?: string;
      }>('getDataEnrichmentFromSheets', {
        sheetName: DATA_ENRICHMENT_SHEET_NAME_CANDIDATES[0],
        sheetNames: DATA_ENRICHMENT_SHEET_NAME_CANDIDATES,
      });

      if (res && Array.isArray(res.matrix) && hasDataEnrichmentStructure(res.matrix)) {
        const parsed = parseDataEnrichmentMatrix(res.matrix);
        return {
          success: true,
          totalRows: parsed.totalRows,
          decimalRows: parsed.decimalRows,
          source: 'gas',
        };
      }
    } catch {
      // Fallback ke pembacaan CSV langsung jika Code.gs belum diperbarui
    }
  }

  // 2) Fallback langsung via Google Sheets gviz CSV
  const parsedUrl = extractSheetIdAndGid(schoolSheetUrl);
  if (parsedUrl) {
    for (const tabName of DATA_ENRICHMENT_SHEET_NAME_CANDIDATES) {
      const csvUrl = `https://docs.google.com/spreadsheets/d/${parsedUrl.spreadsheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}&headers=0`;
      try {
        const res = await fetch(csvUrl, { method: 'GET' });
        if (!res.ok) continue;
        const text = await res.text();
        const trimmed = text.trim();
        if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
          continue;
        }
        const matrix = parseCsvToMatrix(text);
        if (!hasDataEnrichmentStructure(matrix)) {
          continue;
        }
        const parsed = parseDataEnrichmentMatrix(matrix);
        return {
          success: true,
          totalRows: parsed.totalRows,
          decimalRows: parsed.decimalRows,
          source: 'csv',
        };
      } catch {
        // Coba kandidat berikutnya
      }
    }
  }

  return {
    success: false,
    totalRows: 0,
    decimalRows: [],
    source: 'none',
    error: 'Gagal memuat data pemeriksaan dari Database.',
  };
}

export const GAS_CODE_TEMPLATE = `// PENTING: JANGAN HAPUS / MENIMPA isi file Code.gs Anda yang sudah ada!
// 1. Buka Google Sheets Anda -> menu Ekstensi (Extensions) -> Apps Script.
// 2. Scroll ke bagian PALING BAWAH file Code.gs Anda, lalu tempelkan doPost(e) & jsonResponse(obj) ini.
// 3. Ubah fungsi doGet() lama menjadi return jsonResponse(...) di bawah ini.
// 4. Klik Deploy -> Manage deployments -> Edit (ikon pensil) -> Version: New version -> Deploy
//    (Execute as: Me, Who has access: Anyone).

function doGet(e) {
  return jsonResponse({ success: true, message: "BOSMART Web App API aktif dan siap diakses Netlify." });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    var action = body.action || "";
    var data = null;

    if (action !== "ping" && typeof getDataFromSpreadsheet !== "function") {
      return jsonResponse({
        success: false,
        message: "Fungsi Code.gs tidak ditemukan! Tempel kode router ini di bagian paling bawah Code.gs milik Google Sheets Anda (jangan menimpa isi Code.gs lama atau membuat project Apps Script terpisah)."
      });
    }

    switch (action) {
      case "ping":
        return jsonResponse({ success: true, message: "Koneksi GAS Web App berhasil!" });
      case "verifikasiLoginSekolah":
        data = { valid: verifikasiLoginSekolah(body.username, body.password) };
        break;
      case "gantiPasswordSekolah":
        return jsonResponse(gantiPasswordSekolah(body.idSekolah || body.schoolId, body.passLama, body.passBaru));
      case "getDataFromSpreadsheet":
        data = getDataFromSpreadsheet();
        break;
      case "saveAllDataToSpreadsheet":
        return jsonResponse(saveAllDataToSpreadsheet(body.data || []));
      case "kosongkanBKU":
        return jsonResponse(kosongkanBKU());
      case "getSummaryCustomBKU":
        data = getSummaryCustomBKU();
        break;
      case "simpanRapbsKeSheets":
        return jsonResponse(simpanRapbsKeSheets(body.dataRapbs || []));
      case "simpanPtkKeSheets":
        return jsonResponse(simpanPtkKeSheets(body.dataPtk || []));
      case "getDaftarPtkFromSheets":
        data = getDaftarPtkFromSheets();
        break;
      case "getDatabaseToko":
        data = getDatabaseToko();
        break;
      case "simpanPengaturanToko":
        simpanPengaturanToko(body.dataForm || {});
        data = { saved: true };
        break;
      case "getMenuMakan":
        data = getMenuMakan();
        break;
      case "getDaftarMenuMakan":
        data = getDaftarMenuMakan();
        break;
      case "simpanMenuMakan":
        simpanMenuMakan(body.dataMenu || {});
        data = { saved: true };
        break;
      case "ambilIdentitasDariSheets":
        var idData = ambilIdentitasDariSheets(body.idSekolah || body.schoolId);
        var lockStatus = cekStatusKunciIdentitas(body.idSekolah || body.schoolId);
        idData.terkunci = lockStatus.terkunci;
        data = idData;
        break;
      case "simpanIdentitasKeSheets":
        return jsonResponse(simpanIdentitasKeSheets(body.dataSekolah || {}));
      case "getDataRegisterBulanan":
        data = getDataRegisterBulanan(body.idSekolah || body.schoolId, body.bulanPilihan);
        break;
      case "ambilUrlRekonsiliasi":
        return jsonResponse(ambilUrlRekonsiliasi());
      case "getRekonsiliasiFromSheets":
        data = getRekonsiliasiFromSheets(body.sheetUrl, body.sheetNames || body.sheetName);
        break;
      case "ambilUrlRekapPajak":
        return jsonResponse(ambilUrlRekapPajak());
      case "getRekapPajakFromSheets":
        data = getRekapPajakFromSheets(body.sheetUrl, body.sheetNames || body.sheetName);
        break;
      case "getDataEnrichmentFromSheets":
        data = getDataEnrichmentFromSheets(body.sheetNames || body.sheetName);
        break;
      case "ambilUrlKomponenPenggunaan":
        return jsonResponse(ambilUrlKomponenPenggunaan());
      default:
        return jsonResponse({ success: false, message: "Action tidak dikenali: " + action });
    }
    return jsonResponse({ success: true, data: data });
  } catch (err) {
    return jsonResponse({ success: false, message: err.toString() });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;

