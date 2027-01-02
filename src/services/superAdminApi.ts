import * as XLSX from 'xlsx';
import {
  BkuRecord,
  IdentitasSekolah,
  ManagedSchool,
  SuperAdminConfig,
} from '../types/bosmart';
import { getGasConfig, saveGasConfig } from './gasApi';
import { calculateSummaryFromBku } from '../utils/calculations';
import {
  hashPasswordWithSalt,
  isHashedPassword,
  verifyPasswordWithHash,
} from '../utils/passwordHash';
import {
  DEFAULT_PRINT_PAGE_SETTINGS,
  normalizePrintPageSettings,
} from '../utils/printSettings';

const SA_KEYS = {
  SCHOOLS: 'bosmart_superadmin_schools',
  CONFIG: 'bosmart_superadmin_config',
  PASSWORD: 'bosmart_superadmin_password',
  ACTIVE_SCHOOL_CACHE_ID: 'bosmart_active_school_cache_id',
};

const BOSMART_SCHOOL_PASS_CONTEXT = 'bosmart-school-operator';
const BOSMART_SUPERADMIN_PASS_CONTEXT = 'bosmart-superadmin';

const SCHOOL_CACHE_KEYS = [
  'bosmart_bku_data',
  'bosmart_rapbs_data',
  'bosmart_ptk_data',
  'bosmart_toko_list',
  'kwitansi_shop_profile',
  'bosmart_menu_makan',
  'bosmart_identitas_sekolah',
];

const DEFAULT_PORTAL_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1NMtuYXSYpu_hj1h2UhlS0eZLF6MwmXNxmViBKta0RXw/edit';

const DEFAULT_SA_CONFIG: SuperAdminConfig = {
  masterGasUrl: (import.meta.env.VITE_MASTER_GAS_URL as string | undefined) || '',
  portalSpreadsheetUrl: DEFAULT_PORTAL_SHEET_URL,
  adminUsername: 'superadmin',
  namaPengelola: 'Koordinator BOSMART',
  wilayahKerja: 'Kementerian / Dinas Pendidikan (50 Sekolah)',
  maxSchools: 50,
  printSettings: { ...DEFAULT_PRINT_PAGE_SETTINGS },
};

export function getSuperAdminConfig(): SuperAdminConfig {
  const envMasterUrl = (import.meta.env.VITE_MASTER_GAS_URL as string | undefined) || '';
  try {
    const raw = localStorage.getItem(SA_KEYS.CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SuperAdminConfig>;
      return {
        masterGasUrl: parsed.masterGasUrl ?? envMasterUrl,
        portalSpreadsheetUrl:
          parsed.portalSpreadsheetUrl !== undefined
            ? parsed.portalSpreadsheetUrl
            : DEFAULT_PORTAL_SHEET_URL,
        adminUsername: parsed.adminUsername || DEFAULT_SA_CONFIG.adminUsername,
        namaPengelola: parsed.namaPengelola || DEFAULT_SA_CONFIG.namaPengelola,
        wilayahKerja: parsed.wilayahKerja || DEFAULT_SA_CONFIG.wilayahKerja,
        maxSchools: parsed.maxSchools || 50,
        printSettings: normalizePrintPageSettings(parsed.printSettings),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    ...DEFAULT_SA_CONFIG,
    masterGasUrl: envMasterUrl,
    printSettings: { ...DEFAULT_PRINT_PAGE_SETTINGS },
  };
}

export function saveSuperAdminConfig(config: SuperAdminConfig): void {
  localStorage.setItem(SA_KEYS.CONFIG, JSON.stringify(config));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('bosmart-config-updated'));
  }
}

export function isUsingDefaultSuperAdminPassword(): boolean {
  return !localStorage.getItem(SA_KEYS.PASSWORD);
}

function sanitizeSchoolForStorage(school: ManagedSchool): ManagedSchool {
  const clean: ManagedSchool = { ...school };
  delete clean.password;
  return clean;
}

export async function prepareBosmartSchoolCredentials(
  school: ManagedSchool,
  plainPassword?: string,
  allowDefaultWhenMissing = true
): Promise<ManagedSchool> {
  const trimmedPass = plainPassword !== undefined ? plainPassword.trim() : '';
  const legacyPass = school.password ? school.password : '';
  let nextHash = school.passwordHash;

  if (trimmedPass) {
    nextHash = isHashedPassword(trimmedPass)
      ? trimmedPass
      : await hashPasswordWithSalt(trimmedPass, BOSMART_SCHOOL_PASS_CONTEXT);
  } else if (legacyPass) {
    nextHash = isHashedPassword(legacyPass)
      ? legacyPass
      : await hashPasswordWithSalt(legacyPass, BOSMART_SCHOOL_PASS_CONTEXT);
  } else if (!nextHash && allowDefaultWhenMissing) {
    nextHash = await hashPasswordWithSalt('admin', BOSMART_SCHOOL_PASS_CONTEXT);
  }

  const clean: ManagedSchool = {
    ...school,
    username: (school.username || 'admin').trim() || 'admin',
    passwordHash: nextHash,
  };
  delete clean.password;
  return clean;
}

function buildInitialSeedSchool(): ManagedSchool {
  const currentGas = getGasConfig();
  let namaSekolah = 'SD Negeri 2 Rajamandalawetan';
  let kepalaSekolah = '';
  let bendahara = '';

  try {
    const rawId = localStorage.getItem('bosmart_identitas_sekolah');
    if (rawId) {
      const parsed = JSON.parse(rawId) as Partial<IdentitasSekolah>;
      if (parsed.namaSekolah) namaSekolah = parsed.namaSekolah;
      if (parsed.namaKepsek) kepalaSekolah = parsed.namaKepsek;
      if (parsed.namaBendahara) bendahara = parsed.namaBendahara;
    }
  } catch {
    // ignore
  }

  return {
    id: currentGas.schoolId || 'SEKOLAH-01',
    npsn: '',
    namaSekolah,
    kecamatan: '',
    kabupaten: '',
    kepalaSekolah,
    bendahara,
    username: 'admin',
    gasApiUrl: currentGas.gasApiUrl || '',
    spreadsheetUrl: '',
    externalUrls: {
      rekonsiliasi: currentGas.externalUrls.rekonsiliasi || '',
      rekapPajak: currentGas.externalUrls.rekapPajak || '',
      komponenPenggunaan: currentGas.externalUrls.komponenPenggunaan || '',
    },
    useLocalFallback: currentGas.useLocalFallback ?? true,
    status: 'active',
    aiAutofillEnabled: false,
    connectionState: currentGas.gasApiUrl?.trim().startsWith('http') ? 'untested' : 'local',
  };
}

let bosmartMigrationStarted = false;

async function migrateLegacyBosmartCredentials(): Promise<void> {
  try {
    const rawSaPass = localStorage.getItem(SA_KEYS.PASSWORD);
    if (rawSaPass && !isHashedPassword(rawSaPass)) {
      const hashed = await hashPasswordWithSalt(rawSaPass, BOSMART_SUPERADMIN_PASS_CONTEXT);
      localStorage.setItem(SA_KEYS.PASSWORD, hashed);
    }

    const rawLocalPass = localStorage.getItem('bosmart_local_password');
    if (rawLocalPass && !isHashedPassword(rawLocalPass)) {
      const hashedLocal = await hashPasswordWithSalt(rawLocalPass, BOSMART_SCHOOL_PASS_CONTEXT);
      localStorage.setItem('bosmart_local_password', hashedLocal);
    }

    const rawSchools = localStorage.getItem(SA_KEYS.SCHOOLS);
    if (rawSchools) {
      const parsed = JSON.parse(rawSchools) as ManagedSchool[];
      if (Array.isArray(parsed) && parsed.some((s) => Boolean(s.password))) {
        const migrated = await Promise.all(
          parsed.map((s) => prepareBosmartSchoolCredentials(s, undefined, false))
        );
        localStorage.setItem(
          SA_KEYS.SCHOOLS,
          JSON.stringify(migrated.map(sanitizeSchoolForStorage))
        );
      }
    }
  } catch {
    // ignore migration errors
  }
}

export function getManagedSchools(): ManagedSchool[] {
  if (!bosmartMigrationStarted && typeof window !== 'undefined') {
    bosmartMigrationStarted = true;
    void migrateLegacyBosmartCredentials();
  }

  try {
    const raw = localStorage.getItem(SA_KEYS.SCHOOLS);
    if (raw) {
      const parsed = JSON.parse(raw) as ManagedSchool[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const defaultGas = getGasConfig();
        if (defaultGas.gasApiUrl) {
          let updated = false;
          const hydrated = parsed.map((school) => {
            if (school.id === 'SEKOLAH-01' && !school.gasApiUrl?.trim()) {
              updated = true;
              return {
                ...school,
                gasApiUrl: defaultGas.gasApiUrl,
                connectionState: 'untested' as const,
              };
            }
            return school;
          });
          if (updated) {
            localStorage.setItem(
              SA_KEYS.SCHOOLS,
              JSON.stringify(hydrated.map(sanitizeSchoolForStorage))
            );
          }
          return hydrated;
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  const seeded = [buildInitialSeedSchool()];
  localStorage.setItem(SA_KEYS.SCHOOLS, JSON.stringify(seeded));
  return seeded;
}

export function saveManagedSchools(schools: ManagedSchool[]): void {
  const sanitized = schools.map(sanitizeSchoolForStorage);
  localStorage.setItem(SA_KEYS.SCHOOLS, JSON.stringify(sanitized));
  window.dispatchEvent(new Event('bosmart-schools-updated'));
}

export function resetBosmartBrowserStorage(): void {
  try {
    const prefixes = ['bosmart_', 'kwitansi_', 'gmf_offline_cred_'];
    const wipe = (storage: Storage) => {
      const keys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && prefixes.some((p) => k.startsWith(p))) keys.push(k);
      }
      keys.forEach((k) => storage.removeItem(k));
    };
    wipe(localStorage);
    wipe(sessionStorage);
    window.dispatchEvent(new Event('bosmart-schools-updated'));
  } catch {
    // ignore storage errors
  }
}

export function isBosmartSchoolLocked(schoolId?: string): boolean {
  if (!schoolId) return false;
  const cleanId = schoolId.trim().toUpperCase();
  const list = getManagedSchools();
  const found = list.find(
    (s) => s.id.trim().toUpperCase() === cleanId || s.namaSekolah.trim().toUpperCase() === cleanId
  );
  return found?.status === 'locked';
}

const AI_AUTOFILL_COL_NAMES = [
  'ISI OTOMATIS AI',
  'ISI_OTOMATIS_AI',
  'AI AUTOFILL',
  'AI_AUTOFILL',
  'AUTOFILL_AI',
  'AUTOFILL',
  'FITUR AI',
];

export function parseAiAutofillFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  const text = String(raw ?? '').trim().toLowerCase();
  return [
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
  ].includes(text);
}

export function isBosmartSchoolAiAutofillEnabled(schoolId?: string): boolean {
  if (!schoolId) return false;
  const cleanId = schoolId.trim().toUpperCase();
  const list = getManagedSchools();
  const found = list.find(
    (s) => s.id.trim().toUpperCase() === cleanId || s.namaSekolah.trim().toUpperCase() === cleanId
  );
  return Boolean(found?.aiAutofillEnabled);
}

export function activateSchoolContext(school: ManagedSchool): void {
  const prevCacheId = localStorage.getItem(SA_KEYS.ACTIVE_SCHOOL_CACHE_ID);
  if (prevCacheId && prevCacheId !== school.id) {
    SCHOOL_CACHE_KEYS.forEach((k) => localStorage.removeItem(k));
  }
  localStorage.setItem(SA_KEYS.ACTIVE_SCHOOL_CACHE_ID, school.id);

  saveGasConfig({
    gasApiUrl: school.gasApiUrl || '',
    schoolId: school.id,
    useLocalFallback: school.useLocalFallback ?? true,
    externalUrls: {
      rekonsiliasi: school.externalUrls?.rekonsiliasi || '',
      rekapPajak: school.externalUrls?.rekapPajak || '',
      komponenPenggunaan: school.externalUrls?.komponenPenggunaan || '',
    },
  });
}

async function callSchoolEndpoint<T>(
  gasApiUrl: string,
  schoolId: string,
  action: string,
  payload: Record<string, unknown> = {},
  options: { timeoutMs?: number; signal?: AbortSignal } = {}
): Promise<T> {
  const cleanUrl = gasApiUrl.trim();
  const timeoutMs = options.timeoutMs ?? 12000;
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();

  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(cleanUrl, {
      method: 'POST',
      mode: 'cors',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action,
        schoolId,
        ...payload,
      }),
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new DOMException('Sinkronisasi dibatalkan.', 'AbortError');
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Timeout (>12 detik): Server Database lambat atau tidak merespons.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const text = (await response.text()).trim();
  if (text.startsWith('<')) {
    throw new Error('Respons HTML (pastikan Web App "Anyone" & ada doPost)');
  }

  const json = JSON.parse(text) as { success?: boolean; data?: T; message?: string } & T;
  if (json && typeof json === 'object' && 'success' in json && json.success === false) {
    throw new Error(json.message || `Action ${action} gagal`);
  }

  return ('data' in json && json.data !== undefined ? json.data : json) as T;
}

export async function syncSingleSchool(
  school: ManagedSchool,
  signal?: AbortSignal
): Promise<ManagedSchool> {
  const cleanUrl = (school.gasApiUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http')) {
    return {
      ...school,
      connectionState: 'local',
      lastError: undefined,
      lastSyncedAt: new Date().toISOString(),
    };
  }

  if (cleanUrl.endsWith('/dev')) {
    return {
      ...school,
      connectionState: 'error',
      lastError: 'URL masih berakhiran /dev (gunakan /exec).',
    };
  }

  try {
    const [bkuData, summaryData, idData] = await Promise.all([
      callSchoolEndpoint<BkuRecord[]>(
        cleanUrl,
        school.id,
        'getDataFromSpreadsheet',
        {},
        { signal }
      ),
      callSchoolEndpoint<{ penerimaan?: number; pengeluaran?: number; saldo?: number }>(
        cleanUrl,
        school.id,
        'getSummaryCustomBKU',
        {},
        { signal }
      ).catch(() => null),
      callSchoolEndpoint<IdentitasSekolah>(
        cleanUrl,
        school.id,
        'ambilIdentitasDariSheets',
        { idSekolah: school.id },
        { signal }
      ).catch(() => null),
    ]);

    const records = Array.isArray(bkuData) ? bkuData : [];
    const filteredSummary = calculateSummaryFromBku(records);
    const hasSaldoField =
      summaryData !== null &&
      typeof summaryData === 'object' &&
      'saldo' in summaryData &&
      summaryData.saldo !== undefined &&
      summaryData.saldo !== null;
    const serverPenerimaan = Number(summaryData?.penerimaan) || 0;
    const serverPengeluaran = Number(summaryData?.pengeluaran) || 0;
    const serverSaldo = hasSaldoField
      ? Number(summaryData?.saldo) || 0
      : serverPenerimaan - serverPengeluaran;
    const useServerSummary =
      summaryData !== null &&
      (serverPenerimaan !== 0 || serverPengeluaran !== 0 || serverSaldo !== 0 || records.length === 0);

    const penerimaan = useServerSummary ? serverPenerimaan : filteredSummary.penerimaan;
    const pengeluaran = useServerSummary ? serverPengeluaran : filteredSummary.pengeluaran;
    const saldo = useServerSummary ? serverSaldo : filteredSummary.saldo;

    const portalNameAlreadySet =
      Boolean(school.namaSekolah?.trim()) &&
      school.namaSekolah.trim().toUpperCase() !== school.id.trim().toUpperCase() &&
      !/^sd\s+negeri\s*\.+$/i.test(school.namaSekolah.trim());

    return {
      ...school,
      namaSekolah: portalNameAlreadySet
        ? school.namaSekolah
        : idData?.namaSekolah || school.namaSekolah,
      kepalaSekolah: idData ? idData.namaKepsek || '' : school.kepalaSekolah,
      bendahara: idData ? idData.namaBendahara || '' : school.bendahara,
      npsn: idData ? idData.npsn || '' : school.npsn,
      bkuCount: records.length,
      summary: {
        penerimaan,
        pengeluaran,
        saldo,
      },
      connectionState: 'connected',
      lastError: undefined,
      lastSyncedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return school;
    }
    return {
      ...school,
      connectionState: 'error',
      lastError: err instanceof Error ? err.message : 'Gagal menghubungi endpoint GAS.',
      lastSyncedAt: new Date().toISOString(),
    };
  }
}

export async function syncAllSchools(
  schools: ManagedSchool[],
  onProgress?: (completed: number, total: number, updatedList: ManagedSchool[]) => void,
  options: { concurrency?: number; signal?: AbortSignal; onlyUnsynced?: boolean } = {}
): Promise<ManagedSchool[]> {
  if (schools.length === 0) return [];

  const results = [...schools];
  const onlineIndices: number[] = [];
  let completed = 0;

  // Step 1: Instant 0ms pass for local-only, invalid /dev, or already synced (when selective)
  schools.forEach((s, idx) => {
    const cleanUrl = (s.gasApiUrl || '').trim();
    if (!cleanUrl || !cleanUrl.startsWith('http')) {
      results[idx] = {
        ...s,
        connectionState: 'local',
        lastError: undefined,
        lastSyncedAt: new Date().toISOString(),
      };
      completed += 1;
    } else if (cleanUrl.endsWith('/dev')) {
      results[idx] = {
        ...s,
        connectionState: 'error',
        lastError: 'URL masih berakhiran /dev (gunakan /exec).',
      };
      completed += 1;
    } else if (
      options.onlyUnsynced &&
      s.connectionState === 'connected' &&
      Boolean(s.lastSyncedAt) &&
      Boolean(s.summary)
    ) {
      completed += 1;
    } else {
      onlineIndices.push(idx);
    }
  });

  if (completed > 0) {
    onProgress?.(completed, schools.length, [...results]);
  }

  // Step 2: Non-blocking worker pool across online schools (no batch stalls)
  if (onlineIndices.length > 0 && !options.signal?.aborted) {
    const workerCount = Math.min(options.concurrency ?? 5, onlineIndices.length);
    let cursor = 0;

    const worker = async () => {
      while (cursor < onlineIndices.length) {
        if (options.signal?.aborted) return;
        const myPos = cursor;
        cursor += 1;
        const schoolIdx = onlineIndices[myPos];
        const updated = await syncSingleSchool(schools[schoolIdx], options.signal);
        if (options.signal?.aborted) return;
        results[schoolIdx] = updated;
        completed += 1;
        if (completed % 5 === 0 || completed === schools.length) {
          saveManagedSchools(results);
        }
        onProgress?.(completed, schools.length, [...results]);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  saveManagedSchools(results);
  return results;
}

async function runBosmartSchoolCredentialCheck(
  schoolId: string,
  username: string,
  password: string
): Promise<{ valid: boolean; school?: ManagedSchool; reason?: string; canRetryPortal?: boolean }> {
  const schools = getManagedSchools();
  const cleanId = schoolId.trim().toUpperCase();
  const school = schools.find(
    (s) => s.id.trim().toUpperCase() === cleanId || s.namaSekolah.trim().toUpperCase() === cleanId
  );

  if (!school) {
    return {
      valid: false,
      reason: 'Sekolah tidak ditemukan di data Superuser.',
      canRetryPortal: true,
    };
  }
  if (school.status === 'locked') {
    return { valid: false, school, reason: 'Akses sekolah ini sedang dikunci oleh Superuser.' };
  }

  const expectedUsername = (school.username || 'admin').trim().toLowerCase();
  const inputUsername = username.trim().toLowerCase();
  if (inputUsername !== expectedUsername) {
    return {
      valid: false,
      school,
      reason: 'Username atau password tidak sesuai dengan data Superuser.',
      canRetryPortal: true,
    };
  }

  let passMatch = false;
  if (school.passwordHash) {
    passMatch = await verifyPasswordWithHash(
      password,
      BOSMART_SCHOOL_PASS_CONTEXT,
      school.passwordHash
    );
  } else if (school.password) {
    passMatch = isHashedPassword(school.password)
      ? await verifyPasswordWithHash(password, BOSMART_SCHOOL_PASS_CONTEXT, school.password)
      : password === school.password;
  } else {
    passMatch = password === 'admin';
  }

  if (!passMatch) {
    return {
      valid: false,
      school,
      reason: 'Username atau password tidak sesuai dengan data Superuser.',
      canRetryPortal: true,
    };
  }

  // Upgrade legacy/default password into salted SHA-256 hash automatically
  if (!school.passwordHash || school.password) {
    const upgraded = await prepareBosmartSchoolCredentials(school, password, true);
    const updatedList = schools.map((s) => (s.id === school.id ? upgraded : s));
    saveManagedSchools(updatedList);
    return { valid: true, school: upgraded };
  }

  return { valid: true, school };
}

export async function verifyBosmartSchoolLoginFromSuperuser(
  schoolId: string,
  username: string,
  password: string,
  allowPortalRetry = true
): Promise<{ valid: boolean; school?: ManagedSchool; reason?: string }> {
  const firstCheck = await runBosmartSchoolCredentialCheck(schoolId, username, password);
  if (firstCheck.valid || !allowPortalRetry || !firstCheck.canRetryPortal) {
    return { valid: firstCheck.valid, school: firstCheck.school, reason: firstCheck.reason };
  }

  try {
    const synced = await syncFromPortalSpreadsheet();
    if (synced.success) {
      const retryCheck = await runBosmartSchoolCredentialCheck(schoolId, username, password);
      return { valid: retryCheck.valid, school: retryCheck.school, reason: retryCheck.reason };
    }
  } catch {
    // ignore portal retry errors
  }

  return { valid: firstCheck.valid, school: firstCheck.school, reason: firstCheck.reason };
}

async function pullSuperAdminCredsFromPortalCsv(
  spreadsheetUrlOrId: string
): Promise<Array<{ username: string; password: string }> | null> {
  const sheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!sheetId) return null;

  const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
    'Super Admin'
  )}&_t=${Date.now()}`;

  try {
    const res = await fetch(csvUrl, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.trim().startsWith('<')) return null;

    const wb = XLSX.read(text, { type: 'string' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (rows.length === 0) return null;

    const firstKeys = Object.keys(rows[0]).map((k) => k.trim().toLowerCase());
    if (
      firstKeys.some((k) =>
        ['id sekolah', 'id_sekolah', 'url gas', 'url_gas', 'npsn', 'wilayah'].includes(k)
      )
    ) {
      return null;
    }

    const creds: Array<{ username: string; password: string }> = [];

    rows.forEach((row) => {
      const keys = Object.keys(row);
      const userKey = keys.find((k) =>
        ['username', 'user', 'email', 'akun'].includes(k.trim().toLowerCase())
      );
      const passKey = keys.find((k) =>
        ['password', 'pass', 'sandi', 'kata sandi'].includes(k.trim().toLowerCase())
      );
      const u = userKey ? String(row[userKey] ?? '').trim() : '';
      const p = passKey ? String(row[passKey] ?? '').trim() : '';
      if (u && p) creds.push({ username: u, password: p });
    });

    return creds.length > 0 ? creds : null;
  } catch {
    return null;
  }
}

export async function verifikasiLoginSuperAdmin(
  username: string,
  password: string
): Promise<boolean> {
  let cfg = getSuperAdminConfig();
  if (!cfg.masterGasUrl?.trim() && cfg.portalSpreadsheetUrl) {
    await pullPortalSettingsFromCsv(cfg.portalSpreadsheetUrl);
    cfg = getSuperAdminConfig();
  }

  const cleanUser = username.trim().toLowerCase();
  const expectedUser = (cfg.adminUsername || 'superadmin').trim().toLowerCase();

  // 1. Verifikasi via Master Apps Script bila aktif
  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const res = await callSchoolEndpoint<{ valid?: boolean; username?: string } | boolean>(
        cfg.masterGasUrl,
        'MASTER',
        'verifySuperAdmin',
        { username: username.trim(), password }
      );
      const isValid =
        typeof res === 'boolean'
          ? res
          : Boolean(res && typeof res === 'object' && 'valid' in res && res.valid);
      if (isValid) {
        const matchedUser =
          res && typeof res === 'object' && 'username' in res && res.username
            ? String(res.username).trim()
            : username.trim() || cfg.adminUsername;
        saveSuperAdminConfig({ ...cfg, adminUsername: matchedUser });
        const hashed = await hashPasswordWithSalt(password, BOSMART_SUPERADMIN_PASS_CONTEXT);
        localStorage.setItem(SA_KEYS.PASSWORD, hashed);
        return true;
      }
      return false;
    } catch {
      // Fallback ke verifikasi lokal / Portal CSV bila Master GAS tidak terjangkau
    }
  }

  // 2. Cek tab "Super Admin" di Google Spreadsheet Portal Bosmart (sumber live)
  //    sebelum fallback ke hash localStorage yang mungkin sudah usang.
  const portalUrl = (cfg.portalSpreadsheetUrl || DEFAULT_PORTAL_SHEET_URL).trim();
  if (portalUrl) {
    const portalCreds = await pullSuperAdminCredsFromPortalCsv(portalUrl);
    if (portalCreds && portalCreds.length > 0) {
      const matched = portalCreds.find(
        (c) => c.username.trim().toLowerCase() === cleanUser && c.password.trim() === password.trim()
      );
      if (matched) {
        saveSuperAdminConfig({ ...cfg, adminUsername: matched.username.trim() });
        const hashed = await hashPasswordWithSalt(password.trim(), BOSMART_SUPERADMIN_PASS_CONTEXT);
        localStorage.setItem(SA_KEYS.PASSWORD, hashed);
        return true;
      }
      return false;
    }
  }

  // 3. Hash lokal bila offline / Portal CSV tidak terjangkau
  const storedPass = localStorage.getItem(SA_KEYS.PASSWORD);
  if (storedPass) {
    if (cleanUser !== expectedUser) return false;
    if (isHashedPassword(storedPass)) {
      return verifyPasswordWithHash(password, BOSMART_SUPERADMIN_PASS_CONTEXT, storedPass);
    }
    if (password === storedPass) {
      const hashed = await hashPasswordWithSalt(password, BOSMART_SUPERADMIN_PASS_CONTEXT);
      localStorage.setItem(SA_KEYS.PASSWORD, hashed);
      return true;
    }
    return false;
  }

  // 4. Fallback awal
  return cleanUser === expectedUser && password === 'bosmart2026';
}

export async function gantiPasswordSuperAdmin(
  passLama: string,
  passBaru: string,
  username?: string
): Promise<{ success: boolean; message: string }> {
  if (passBaru.trim().length < 4) {
    return { success: false, message: 'Password baru minimal 4 karakter.' };
  }

  const cfg = getSuperAdminConfig();
  const targetUser = (username || cfg.adminUsername || 'superadmin').trim().toLowerCase();
  const storedPass = localStorage.getItem(SA_KEYS.PASSWORD);

  let oldMatches = false;
  if (storedPass) {
    oldMatches = isHashedPassword(storedPass)
      ? await verifyPasswordWithHash(passLama, BOSMART_SUPERADMIN_PASS_CONTEXT, storedPass)
      : passLama === storedPass;
  } else {
    const portalUrl = (cfg.portalSpreadsheetUrl || DEFAULT_PORTAL_SHEET_URL).trim();
    const portalCreds = portalUrl ? await pullSuperAdminCredsFromPortalCsv(portalUrl) : null;
    if (portalCreds && portalCreds.length > 0) {
      oldMatches = portalCreds.some(
        (c) => c.username.toLowerCase() === targetUser && c.password === passLama
      );
    } else {
      oldMatches = passLama === 'bosmart2026';
    }
  }

  if (!oldMatches) {
    return { success: false, message: 'Password lama tidak sesuai.' };
  }

  const hashedNew = await hashPasswordWithSalt(passBaru, BOSMART_SUPERADMIN_PASS_CONTEXT);
  localStorage.setItem(SA_KEYS.PASSWORD, hashedNew);

  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      await callSchoolEndpoint<{ success?: boolean; message?: string }>(
        cfg.masterGasUrl,
        'MASTER',
        'changeSuperAdminPassword',
        { passLama, passBaru, username: username || cfg.adminUsername }
      );
    } catch {
      // Tetap berhasil tersimpan lokal di Superuser
    }
  }

  return { success: true, message: 'Password Super Admin berhasil diperbarui.' };
}

export async function pushPortalConfigToMaster(
  configOverride?: Partial<SuperAdminConfig>
): Promise<boolean> {
  const cfg = { ...getSuperAdminConfig(), ...configOverride };
  const url = (cfg.masterGasUrl || '').trim();
  if (!url.startsWith('http') || url.endsWith('/dev')) return false;

  try {
    const ps = normalizePrintPageSettings(cfg.printSettings);
    await callSchoolEndpoint(url, 'MASTER', 'savePortalConfig', {
      masterGasUrl: url,
      adminUsername: cfg.adminUsername,
      namaPengelola: cfg.namaPengelola,
      wilayahKerja: cfg.wilayahKerja,
      maxSchools: cfg.maxSchools,
      printSettingsEnabled: ps.enabled ? 'true' : 'false',
      printPaperSize: ps.paperSize,
      printMarginTopMm: String(ps.marginTopMm),
      printMarginRightMm: String(ps.marginRightMm),
      printMarginBottomMm: String(ps.marginBottomMm),
      printMarginLeftMm: String(ps.marginLeftMm),
    });
    return true;
  } catch {
    return false;
  }
}

export async function pushSchoolsToMasterSheet(
  schools: ManagedSchool[],
  masterUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = (masterUrl || getSuperAdminConfig().masterGasUrl || '').trim();
  if (!url.startsWith('http')) {
    return { success: false, message: 'URL Master Database belum diisi.' };
  }

  try {
    const safeSchools = schools.map(({ password: _p, ...rest }) => rest);
    await callSchoolEndpoint(url, 'MASTER', 'saveSchools', {
      schools: safeSchools,
      masterGasUrl: url,
    });
    return {
      success: true,
      message: `${schools.length} data sekolah (termasuk username & hash) tersinkron ke Master Database.`,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menyinkronkan ke Master Database.',
    };
  }
}

export async function pullSchoolsFromMasterSheet(
  masterUrl?: string
): Promise<{ success: boolean; schools?: ManagedSchool[]; message: string }> {
  const url = (masterUrl || getSuperAdminConfig().masterGasUrl || '').trim();
  if (!url.startsWith('http')) {
    return { success: false, message: 'URL Master Database belum diisi.' };
  }

  try {
    const res = await callSchoolEndpoint<ManagedSchool[]>(url, 'MASTER', 'getSchools');
    if (!Array.isArray(res)) {
      return { success: false, message: 'Format daftar sekolah dari Master Database tidak valid.' };
    }
    let normalized = res;
    if (res.length > 0) {
      normalized = await Promise.all(
        res.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
      );
      saveManagedSchools(normalized);
    }
    return {
      success: true,
      schools: normalized,
      message: `Berhasil menarik ${res.length} sekolah dari Master Database.`,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal mengambil daftar sekolah dari Master Database.',
    };
  }
}

export async function testMasterGasConnection(
  masterUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = (masterUrl || getSuperAdminConfig().masterGasUrl || '').trim();
  if (!url.startsWith('http')) {
    return { success: false, message: 'URL Master Database harus diawali https://...' };
  }
  if (url.endsWith('/dev')) {
    return { success: false, message: 'Gunakan URL endpoint produksi berakhiran /exec, bukan /dev.' };
  }

  try {
    await callSchoolEndpoint(url, 'MASTER', 'ping', { masterGasUrl: url });
    void pushPortalConfigToMaster({ masterGasUrl: url });
    return {
      success: true,
      message: 'Master Database Portal Bosmart terhubung! Sinkronisasi online lintas perangkat aktif.',
    };
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke Master Database. Periksa kembali URL endpoint.',
    };
  }
}

export function exportSchoolsTemplateXlsx(): void {
  const sampleRows = [
    {
      ID_SEKOLAH: 'SEKOLAH-01',
      NPSN: '20206201',
      NAMA_SEKOLAH: 'SD Negeri 2 Rajamandalawetan',
      KECAMATAN: 'Cipatat',
      KABUPATEN: 'Bandung Barat',
      KEPALA_SEKOLAH: 'Yuniarti, S.Pd.',
      BENDAHARA: 'Bendahara BOSP',
      URL_GAS_EXEC: 'https://script.google.com/macros/s/.../exec',
      URL_SPREADSHEET: 'https://docs.google.com/spreadsheets/d/...',
      STATUS: 'active',
      ISI_OTOMATIS_AI: 'aktif',
    },
    {
      ID_SEKOLAH: 'SEKOLAH-02',
      NPSN: '20206202',
      NAMA_SEKOLAH: 'SD Negeri Contoh 02',
      KECAMATAN: 'Cipatat',
      KABUPATEN: 'Bandung Barat',
      KEPALA_SEKOLAH: '',
      BENDAHARA: '',
      URL_GAS_EXEC: '',
      URL_SPREADSHEET: '',
      STATUS: 'active',
      ISI_OTOMATIS_AI: 'nonaktif',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_50_Sekolah');
  XLSX.writeFile(wb, 'Template_50_Sekolah_BOSMART.xlsx');
}

export function exportSchoolsSummaryXlsx(schools: ManagedSchool[]): void {
  const rows = schools.map((s, idx) => ({
    No: idx + 1,
    'ID Sekolah': s.id,
    NPSN: s.npsn || '-',
    'Nama Sekolah': s.namaSekolah,
    Kecamatan: s.kecamatan || '-',
    Kabupaten: s.kabupaten || '-',
    'Kepala Sekolah': s.kepalaSekolah || '-',
    Bendahara: s.bendahara || '-',
    'Total Penerimaan': s.summary?.penerimaan ?? 0,
    'Total Pengeluaran': s.summary?.pengeluaran ?? 0,
    'Saldo Akhir': s.summary?.saldo ?? 0,
    'Jumlah Baris BKU': s.bkuCount ?? 0,
    'Status Koneksi': s.connectionState || 'untested',
    'Status Akses': s.status === 'locked' ? 'Terkunci' : 'Aktif',
    'Isi Otomatis AI': s.aiAutofillEnabled ? 'Aktif' : 'Nonaktif',
    'URL Database API': s.gasApiUrl || '-',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Sekolah');
  XLSX.writeFile(
    wb,
    `Rekap_BOSMART_${schools.length}_Sekolah_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export function extractSpreadsheetId(inputUrl: string): string {
  const trimmed = inputUrl.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

function mapSpreadsheetRowsToSchools(rows: Record<string, unknown>[]): ManagedSchool[] {
  const pick = (row: Record<string, unknown>, keys: string[]) => {
    for (const k of keys) {
      const foundKey = Object.keys(row).find(
        (rk) => rk.trim().toUpperCase() === k.toUpperCase()
      );
      if (foundKey && row[foundKey] !== '' && row[foundKey] !== undefined && row[foundKey] !== null) {
        return String(row[foundKey]).trim();
      }
    }
    return '';
  };

  const parsed: ManagedSchool[] = [];
  rows.forEach((row, index) => {
    const id =
      pick(row, ['ID Sekolah', 'ID_SEKOLAH', 'KODE', 'ID']) ||
      `SEKOLAH-${String(index + 1).padStart(2, '0')}`;
    const namaSekolah = pick(row, ['Nama Sekolah', 'NAMA_SEKOLAH', 'NAMA SEKOLAH']);
    const gasApiUrl = pick(row, [
      'URL',
      'URL_GAS_EXEC',
      'URL_GAS',
      'GAS_URL',
      'URL GAS',
      'ENDPOINT',
    ]);
    const wilayah = pick(row, ['Wilayah', 'WILAYAH']);
    const tipe = pick(row, ['Tipe', 'TIPE', 'JENJANG']);

    if (!namaSekolah && !id && !gasApiUrl) return;
    if (id.toUpperCase().startsWith('SEKOLAH-') === false && !namaSekolah && !gasApiUrl) return;

    const rawStatus = pick(row, ['STATUS', 'STATUS_AKSES']).toLowerCase();
    const hasAiColumn = Object.keys(row).some((rk) =>
      AI_AUTOFILL_COL_NAMES.includes(rk.trim().toUpperCase())
    );
    const rawAiAutofill = hasAiColumn ? pick(row, AI_AUTOFILL_COL_NAMES) : undefined;

    parsed.push({
      id,
      npsn: pick(row, ['NPSN']),
      namaSekolah: namaSekolah || id,
      tipe,
      wilayah,
      kecamatan: pick(row, ['KECAMATAN']),
      kabupaten: pick(row, ['KABUPATEN', 'KOTA']) || wilayah,
      kepalaSekolah: pick(row, ['KEPALA_SEKOLAH', 'KEPALA SEKOLAH']),
      bendahara: pick(row, ['BENDAHARA']),
      username: pick(row, ['USERNAME', 'USER']) || undefined,
      passwordHash: pick(row, ['PASSWORD_HASH', 'PASSWORD HASH', 'PASS_HASH']) || undefined,
      password: pick(row, ['PASSWORD', 'PASS']) || undefined,
      gasApiUrl,
      spreadsheetUrl: pick(row, ['URL_SPREADSHEET', 'URL SPREADSHEET', 'SPREADSHEET']),
      externalUrls: {
        rekonsiliasi: pick(row, ['URL_REKONSILIASI', 'URL REKON']),
        rekapPajak: pick(row, ['URL_REKAP_PAJAK', 'URL PAJAK']),
        komponenPenggunaan: pick(row, ['URL_PENGGUNAAN', 'URL PENGGUNAAN']),
      },
      useLocalFallback: true,
      status: rawStatus === 'locked' || rawStatus === 'terkunci' ? 'locked' : 'active',
      aiAutofillEnabled: hasAiColumn ? parseAiAutofillFlag(rawAiAutofill) : undefined,
      connectionState: gasApiUrl.startsWith('http') ? 'untested' : 'local',
    });
  });

  return parsed;
}

export async function pullSchoolsFromPortalCsv(
  spreadsheetUrlOrId: string,
  sheetName = 'Schools'
): Promise<{ success: boolean; schools?: ManagedSchool[]; message: string }> {
  const sheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!sheetId) {
    return {
      success: false,
      message: 'Link atau ID Database tidak valid.',
    };
  }

  const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
    sheetName
  )}&_t=${Date.now()}`;

  try {
    const res = await fetch(csvUrl, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    if (text.trim().startsWith('<')) {
      return {
        success: false,
        message:
          'Sumber Database belum dapat diakses. Periksa pengaturan izin akses atau gunakan jalur Master Database di bawah.',
      };
    }

    const wb = XLSX.read(text, { type: 'string' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    const schools = mapSpreadsheetRowsToSchools(rows);

    if (schools.length === 0) {
      return {
        success: false,
        message: `Data "${sheetName}" terbaca tetapi belum ditemukan baris sekolah yang valid.`,
      };
    }

    return {
      success: true,
      schools,
      message: `Berhasil menarik ${schools.length} sekolah dari Database.`,
    };
  } catch (err) {
    return {
      success: false,
      message: `Database belum dapat diakses (${err instanceof Error ? err.message : 'CORS/Jaringan'}).`,
    };
  }
}

export function mergePortalSchools(
  existingSchools: ManagedSchool[],
  incomingSchools: ManagedSchool[],
  maxSchools = 50,
  options: { authoritativePortal?: boolean } = {}
): ManagedSchool[] {
  const authoritative = options.authoritativePortal ?? false;
  const existingById = new Map<string, ManagedSchool>();
  existingSchools.forEach((s) => existingById.set(s.id.toUpperCase(), s));

  const mergeOne = (imp: ManagedSchool, existing?: ManagedSchool): ManagedSchool => {
    if (!existing) return imp;

    const prevUrl = (existing.gasApiUrl || '').trim();
    const nextUrl = authoritative
      ? (imp.gasApiUrl || '').trim()
      : (imp.gasApiUrl || existing.gasApiUrl || '').trim();
    const urlChanged = prevUrl !== nextUrl;

    const impHasRealName =
      Boolean(imp.namaSekolah?.trim()) &&
      imp.namaSekolah.trim().toUpperCase() !== imp.id.trim().toUpperCase();
    const existingHasRealName =
      Boolean(existing.namaSekolah?.trim()) &&
      existing.namaSekolah.trim().toUpperCase() !== existing.id.trim().toUpperCase();

    const resolvedName = impHasRealName
      ? imp.namaSekolah
      : !urlChanged && existingHasRealName
      ? existing.namaSekolah
      : imp.id;

      const hasIncomingHash = Boolean(imp.passwordHash && isHashedPassword(imp.passwordHash));

      return {
        ...existing,
        id: imp.id,
        wilayah: imp.wilayah || (authoritative ? '' : existing.wilayah),
        kabupaten: imp.wilayah || imp.kabupaten || (authoritative ? '' : existing.kabupaten),
        kecamatan: imp.kecamatan || (urlChanged ? '' : existing.kecamatan),
        tipe: imp.tipe || (authoritative ? '' : existing.tipe),
        gasApiUrl: nextUrl,
        namaSekolah: resolvedName,
        npsn: imp.npsn || (urlChanged ? '' : existing.npsn),
        kepalaSekolah: imp.kepalaSekolah || (urlChanged ? '' : existing.kepalaSekolah),
        bendahara: imp.bendahara || (urlChanged ? '' : existing.bendahara),
        username: imp.username || existing.username || 'admin',
        password: hasIncomingHash ? undefined : imp.password || existing.password,
        passwordHash: hasIncomingHash
          ? imp.passwordHash
          : imp.password
          ? undefined
          : imp.passwordHash || existing.passwordHash,
        spreadsheetUrl: imp.spreadsheetUrl || (authoritative ? '' : existing.spreadsheetUrl),
      externalUrls: {
        rekonsiliasi:
          imp.externalUrls?.rekonsiliasi ||
          (authoritative ? '' : existing.externalUrls?.rekonsiliasi || ''),
        rekapPajak:
          imp.externalUrls?.rekapPajak ||
          (authoritative ? '' : existing.externalUrls?.rekapPajak || ''),
        komponenPenggunaan:
          imp.externalUrls?.komponenPenggunaan ||
          (authoritative ? '' : existing.externalUrls?.komponenPenggunaan || ''),
      },
      status: imp.status || existing.status,
      aiAutofillEnabled:
        imp.aiAutofillEnabled !== undefined
          ? imp.aiAutofillEnabled
          : Boolean(existing.aiAutofillEnabled),
      summary: urlChanged ? undefined : existing.summary,
      bkuCount: urlChanged ? undefined : existing.bkuCount,
      lastError: urlChanged ? undefined : existing.lastError,
      lastSyncedAt: urlChanged ? undefined : existing.lastSyncedAt,
      connectionState: urlChanged
        ? nextUrl.startsWith('http')
          ? 'untested'
          : 'local'
        : nextUrl.startsWith('http')
        ? existing.connectionState === 'local'
          ? 'untested'
          : existing.connectionState
        : 'local',
    };
  };

  if (authoritative && incomingSchools.length > 0) {
    return incomingSchools
      .slice(0, maxSchools)
      .map((imp) => mergeOne(imp, existingById.get(imp.id.toUpperCase())));
  }

  const map = new Map<string, ManagedSchool>();
  const incomingHasDefaultSeedId = incomingSchools.some(
    (s) => s.id.toUpperCase() === 'SEKOLAH-01'
  );

  existingSchools.forEach((s) => {
    if (
      s.id.toUpperCase() === 'SEKOLAH-01' &&
      incomingSchools.length > 0 &&
      !incomingHasDefaultSeedId
    ) {
      return;
    }
    map.set(s.id.toUpperCase(), s);
  });

  incomingSchools.forEach((imp) => {
    const key = imp.id.toUpperCase();
    const existing = map.get(key);
    if (existing) {
      map.set(key, mergeOne(imp, existing));
    } else if (map.size < maxSchools) {
      map.set(key, imp);
    }
  });

  return Array.from(map.values()).slice(0, maxSchools);
}

const DEFAULT_PORTAL_SETTINGS_GID = '1070152896';

export async function pullPortalSettingsFromCsv(
  spreadsheetUrlOrId?: string,
  options?: { force?: boolean; forcePrintSettings?: boolean }
): Promise<{
  masterGasUrl?: string;
  adminUsername?: string;
  namaPengelola?: string;
  wilayahKerja?: string;
  maxSchools?: number;
  printSettings?: SuperAdminConfig['printSettings'];
} | null> {
  const targetRef = (
    spreadsheetUrlOrId ||
    getSuperAdminConfig().portalSpreadsheetUrl ||
    DEFAULT_PORTAL_SHEET_URL
  ).trim();
  const sheetId = extractSpreadsheetId(targetRef);
  if (!sheetId) return null;

  const defaultSheetId = extractSpreadsheetId(DEFAULT_PORTAL_SHEET_URL);
  const candidates = [
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
      'Settings'
    )}&_t=${Date.now()}`,
    `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
      'settings'
    )}&_t=${Date.now()}`,
  ];
  if (defaultSheetId && sheetId === defaultSheetId) {
    candidates.push(
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${DEFAULT_PORTAL_SETTINGS_GID}&_t=${Date.now()}`
    );
  }

  let map: Record<string, string> | null = null;

  for (const csvUrl of candidates) {
    try {
      const res = await fetch(csvUrl, {
        method: 'GET',
        mode: 'cors',
        redirect: 'follow',
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (!text.trim() || text.trim().startsWith('<')) continue;

      const wb = XLSX.read(text, { type: 'string' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
      if (!rows || rows.length === 0) continue;

      const firstRow = (rows[0] || []).map((c) => String(c ?? '').trim().toLowerCase());
      if (
        firstRow.some((k) =>
          ['id sekolah', 'id_sekolah', 'nama sekolah', 'url gas', 'npsn'].includes(k)
        )
      ) {
        continue;
      }

      const parsedMap: Record<string, string> = {};
      rows.forEach((row) => {
        if (!Array.isArray(row) || row.length < 2) return;
        const k = String(row[0] ?? '')
          .trim()
          .toLowerCase()
          .replace(/\s+/g, '_');
        const v = String(row[1] ?? '').trim();
        if (!k || k === 'key' || !v) return;
        parsedMap[k] = v;
      });

      if (Object.keys(parsedMap).length > 0) {
        map = parsedMap;
        break;
      }
    } catch {
      // try next candidate URL
    }
  }

  if (!map) return null;

  const force = Boolean(options?.force);
  const masterGasUrl = map['master_gas_url'] || '';
  const maxSchoolsRaw = parseInt(map['max_schools'] || '', 10);
  const cur = getSuperAdminConfig();
  let changed = false;
  const nextCfg: SuperAdminConfig = { ...cur };

  if (
    masterGasUrl &&
    masterGasUrl.startsWith('http') &&
    (force || !cur.masterGasUrl?.trim()) &&
    cur.masterGasUrl?.trim() !== masterGasUrl
  ) {
    nextCfg.masterGasUrl = masterGasUrl;
    changed = true;
  }
  if (
    map['admin_username'] &&
    (force || cur.adminUsername === DEFAULT_SA_CONFIG.adminUsername) &&
    cur.adminUsername !== map['admin_username']
  ) {
    nextCfg.adminUsername = map['admin_username'];
    changed = true;
  }
  if (
    map['nama_pengelola'] &&
    (force || cur.namaPengelola === DEFAULT_SA_CONFIG.namaPengelola) &&
    cur.namaPengelola !== map['nama_pengelola']
  ) {
    nextCfg.namaPengelola = map['nama_pengelola'];
    changed = true;
  }
  if (
    map['wilayah_kerja'] &&
    (force || cur.wilayahKerja === DEFAULT_SA_CONFIG.wilayahKerja) &&
    cur.wilayahKerja !== map['wilayah_kerja']
  ) {
    nextCfg.wilayahKerja = map['wilayah_kerja'];
    changed = true;
  }
  if (
    !isNaN(maxSchoolsRaw) &&
    maxSchoolsRaw > 0 &&
    (force || cur.maxSchools === DEFAULT_SA_CONFIG.maxSchools) &&
    cur.maxSchools !== maxSchoolsRaw
  ) {
    nextCfg.maxSchools = maxSchoolsRaw;
    changed = true;
  }

  const hasRemotePrintKeys =
    map['print_settings_enabled'] !== undefined ||
    map['print_paper_size'] !== undefined ||
    map['print_margin_top_mm'] !== undefined ||
    map['print_margin_right_mm'] !== undefined ||
    map['print_margin_bottom_mm'] !== undefined ||
    map['print_margin_left_mm'] !== undefined;

  if (hasRemotePrintKeys && (force || options?.forcePrintSettings !== false)) {
    const enabledRaw = String(map['print_settings_enabled'] || '').trim().toLowerCase();
    const remotePrint = normalizePrintPageSettings({
      enabled: enabledRaw === 'true' || enabledRaw === '1' || enabledRaw === 'aktif' || enabledRaw === 'ya',
      paperSize: (map['print_paper_size'] || cur.printSettings?.paperSize || 'A4') as 'A4' | 'F4' | 'Letter' | 'Legal',
      marginTopMm: map['print_margin_top_mm'] !== undefined ? Number(map['print_margin_top_mm']) : cur.printSettings?.marginTopMm,
      marginRightMm: map['print_margin_right_mm'] !== undefined ? Number(map['print_margin_right_mm']) : cur.printSettings?.marginRightMm,
      marginBottomMm: map['print_margin_bottom_mm'] !== undefined ? Number(map['print_margin_bottom_mm']) : cur.printSettings?.marginBottomMm,
      marginLeftMm: map['print_margin_left_mm'] !== undefined ? Number(map['print_margin_left_mm']) : cur.printSettings?.marginLeftMm,
    });
    const curPrint = normalizePrintPageSettings(cur.printSettings);
    if (JSON.stringify(remotePrint) !== JSON.stringify(curPrint)) {
      nextCfg.printSettings = remotePrint;
      changed = true;
    }
  }

  if (changed) {
    saveSuperAdminConfig(nextCfg);
  }

  return {
    masterGasUrl: nextCfg.masterGasUrl,
    adminUsername: nextCfg.adminUsername,
    namaPengelola: nextCfg.namaPengelola,
    wilayahKerja: nextCfg.wilayahKerja,
    maxSchools: nextCfg.maxSchools,
    printSettings: nextCfg.printSettings,
  };
}

export async function syncFromPortalSpreadsheet(
  spreadsheetUrl?: string,
  maxSchools = 50
): Promise<{ success: boolean; schools?: ManagedSchool[]; message: string }> {
  let cfg = getSuperAdminConfig();
  const target = (spreadsheetUrl || cfg.portalSpreadsheetUrl || '').trim();

  if (target) {
    await pullPortalSettingsFromCsv(target);
    cfg = getSuperAdminConfig();
  }

  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const remoteList = await callSchoolEndpoint<ManagedSchool[]>(
        cfg.masterGasUrl,
        'MASTER',
        'getSchools',
        {}
      );
      if (Array.isArray(remoteList) && remoteList.length > 0) {
        const merged = mergePortalSchools(getManagedSchools(), remoteList, maxSchools, {
          authoritativePortal: true,
        });
        const hashed = await Promise.all(
          merged.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
        );
        saveManagedSchools(hashed);
        return {
          success: true,
          schools: hashed,
          message: `Berhasil menyinkronkan ${remoteList.length} sekolah secara langsung dari Database.`,
        };
      }
    } catch {
      // Fallback ke CSV jika Master GAS belum mendukung getSchools
    }
  }

  if (!target) {
    return { success: false, message: 'Link Database Portal Bosmart belum diisi.' };
  }
  const res = await pullSchoolsFromPortalCsv(target, 'Schools');
  if (!res.success || !res.schools) {
    return res;
  }
  const merged = mergePortalSchools(getManagedSchools(), res.schools, maxSchools, {
    authoritativePortal: true,
  });
  const hashed = await Promise.all(
    merged.map((s) => prepareBosmartSchoolCredentials(s, s.password, false))
  );
  saveManagedSchools(hashed);
  return {
    success: true,
    schools: hashed,
    message: res.message,
  };
}

export async function setRemoteBosmartSchoolStatus(
  schoolIdTarget: string,
  status: 'active' | 'locked',
  schoolNameTarget?: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    const res = await callSchoolEndpoint<{
      updatedCount?: number;
      message?: string;
      status?: string;
    }>(cfg.masterGasUrl, 'MASTER', 'setSchoolStatus', {
      schoolIdTarget,
      schoolNameTarget: schoolNameTarget || '',
      status,
    });
    const resMsg = typeof res?.message === 'string' ? res.message : '';
    const zeroByField = typeof res?.updatedCount === 'number' && res.updatedCount === 0;
    const zeroByText = /\(\s*0\s*sekolah\s*\)/i.test(resMsg);
    if (zeroByField || zeroByText) {
      return {
        syncedRemote: false,
        message:
          resMsg ||
          `Baris sekolah "${schoolIdTarget}" (${schoolNameTarget || '-'}) tidak ditemukan di tab Schools Portal Bosmart.`,
      };
    }
    return { syncedRemote: true, message: resMsg || undefined };
  } catch (err) {
    return {
      syncedRemote: false,
      message: err instanceof Error ? err.message : 'Gagal menyinkronkan status ke Portal Bosmart.',
    };
  }
}

export async function setRemoteBosmartSchoolAiAutofill(
  schoolIdTarget: string,
  enabled: boolean,
  schoolNameTarget?: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    const res = await callSchoolEndpoint<{
      updatedCount?: number;
      message?: string;
      aiAutofillEnabled?: boolean;
    }>(cfg.masterGasUrl, 'MASTER', 'setSchoolAiAutofill', {
      schoolIdTarget,
      schoolNameTarget: schoolNameTarget || '',
      aiAutofillEnabled: enabled,
    });
    const resMsg = typeof res?.message === 'string' ? res.message : '';
    const zeroByField = typeof res?.updatedCount === 'number' && res.updatedCount === 0;
    const zeroByText = /\(\s*0\s*sekolah\s*\)/i.test(resMsg);
    if (zeroByField || zeroByText) {
      return {
        syncedRemote: false,
        message:
          resMsg ||
          `Baris sekolah "${schoolIdTarget}" (${schoolNameTarget || '-'}) tidak ditemukan di tab Schools Portal Bosmart.`,
      };
    }
    return { syncedRemote: true, message: resMsg || undefined };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan aturan Isi Otomatis AI ke Portal Bosmart.',
    };
  }
}

export async function parseSchoolsExcel(file: File): Promise<ManagedSchool[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  return mapSpreadsheetRowsToSchools(rows);
}

export const MASTER_GAS_CODE_TEMPLATE = `// ============================================================================
// KONTROLER 50 SEKOLAH - KOMPATIBEL LANGSUNG DENGAN SPREADSHEET "Portal Bosmart"
// Tempelkan kode ini di Ekstensi -> Apps Script milik Spreadsheet "Portal Bosmart"
// (Jangan khawatir: tab LINK ARB, LINK CENDEKIA, Feedback, Subscribers, ChatLogs tetap aman)
// Lalu klik Deploy -> Manage deployments / New deployment -> Web app (Access: Anyone)
// ============================================================================

var MASTER_SHEET_SCHOOLS = "Schools";
var MASTER_SHEET_ARB = "LINK ARB";
var MASTER_SHEET_CENDEKIA = "LINK CENDEKIA";
var MASTER_SHEET_SUPERADMIN = "Super Admin";
var MASTER_SHEET_CONFIG = "Settings";

function ensurePortalSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var shSchools = ss.getSheetByName(MASTER_SHEET_SCHOOLS);
  if (!shSchools) {
    shSchools = ss.insertSheet(MASTER_SHEET_SCHOOLS);
    shSchools.appendRow([
      "ID Sekolah", "Wilayah", "Tipe", "URL",
      "NPSN", "Nama Sekolah", "Kecamatan",
      "Kepala Sekolah", "Bendahara", "URL Spreadsheet",
      "URL Rekon", "URL Pajak", "URL Penggunaan", "Status",
      "Username", "Password Hash", "Isi Otomatis AI"
    ]);
  }
  var shArb = ss.getSheetByName(MASTER_SHEET_ARB);
  if (!shArb) {
    shArb = ss.insertSheet(MASTER_SHEET_ARB);
    shArb.appendRow(["ID Sekolah", "Wilayah", "Tipe", "URL", "URL GAS", "Status"]);
  }
  var shCendekia = ss.getSheetByName(MASTER_SHEET_CENDEKIA);
  if (!shCendekia) {
    shCendekia = ss.insertSheet(MASTER_SHEET_CENDEKIA);
    shCendekia.appendRow(["ID Sekolah", "Wilayah", "Tipe", "URL", "URL GAS", "Status", "Nama Sekolah", "NPSN"]);
  }
  var shSuperAdmin = ss.getSheetByName(MASTER_SHEET_SUPERADMIN);
  if (!shSuperAdmin) {
    shSuperAdmin = ss.insertSheet(MASTER_SHEET_SUPERADMIN);
    shSuperAdmin.appendRow(["Username", "Password"]);
    shSuperAdmin.appendRow(["superadmin", "bosmart2026"]);
  }
  var shConfig = ss.getSheetByName(MASTER_SHEET_CONFIG);
  if (!shConfig) {
    shConfig = ss.insertSheet(MASTER_SHEET_CONFIG);
    shConfig.appendRow(["Key", "Value"]);
  }
  return { shSchools: shSchools, shArb: shArb, shCendekia: shCendekia, shSuperAdmin: shSuperAdmin, shConfig: shConfig };
}

function ensureColumnHeader(sheet, colName) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || "").trim().toLowerCase() === colName.toLowerCase()) {
      return i + 1;
    }
  }
  var newCol = lastCol + 1;
  sheet.getRange(1, newCol).setValue(colName);
  return newCol;
}

function doGet() {
  return jsonOut({ success: true, message: "Portal Bosmart Master API Aktif." });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    var action = body.action || "";
    var sheets = ensurePortalSheets();

    if (body.masterGasUrl && String(body.masterGasUrl).indexOf("http") === 0) {
      writeConfigValue(sheets.shConfig, "master_gas_url", String(body.masterGasUrl).trim());
    }

    if (action === "ping") {
      return jsonOut({ success: true, message: "Portal Bosmart Master Sheet terhubung!" });
    }

    if (action === "savePortalConfig") {
      if (body.masterGasUrl) writeConfigValue(sheets.shConfig, "master_gas_url", String(body.masterGasUrl).trim());
      if (body.adminUsername) writeConfigValue(sheets.shConfig, "admin_username", String(body.adminUsername).trim());
      if (body.namaPengelola) writeConfigValue(sheets.shConfig, "nama_pengelola", String(body.namaPengelola).trim());
      if (body.wilayahKerja) writeConfigValue(sheets.shConfig, "wilayah_kerja", String(body.wilayahKerja).trim());
      if (body.maxSchools) writeConfigValue(sheets.shConfig, "max_schools", String(body.maxSchools));
      if (body.printSettingsEnabled !== undefined) writeConfigValue(sheets.shConfig, "print_settings_enabled", String(body.printSettingsEnabled).trim());
      if (body.printPaperSize !== undefined) writeConfigValue(sheets.shConfig, "print_paper_size", String(body.printPaperSize).trim());
      if (body.printMarginTopMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_top_mm", String(body.printMarginTopMm).trim());
      if (body.printMarginRightMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_right_mm", String(body.printMarginRightMm).trim());
      if (body.printMarginBottomMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_bottom_mm", String(body.printMarginBottomMm).trim());
      if (body.printMarginLeftMm !== undefined) writeConfigValue(sheets.shConfig, "print_margin_left_mm", String(body.printMarginLeftMm).trim());
      return jsonOut({ success: true, message: "Pengaturan Portal Bosmart tersimpan online." });
    }

    if (action === "verifySuperAdmin") {
      var uInput = String(body.username || "").trim().toLowerCase();
      var pInput = String(body.password || "").trim();
      var saRows = sheets.shSuperAdmin.getDataRange().getDisplayValues();
      var valid = false;
      var matchedUsername = "";
      for (var i = 1; i < saRows.length; i++) {
        var uRaw = String(saRows[i][0] || "").trim();
        var uCell = uRaw.toLowerCase();
        var pCell = String(saRows[i][1] || "").trim();
        if (uCell && uCell === uInput && pCell === pInput) {
          valid = true;
          matchedUsername = uRaw;
          break;
        }
      }
      if (!valid && saRows.length <= 1 && sheets.shConfig) {
        var cfg = readConfigMap(sheets.shConfig);
        valid =
          uInput === String(cfg.superadmin_username || "superadmin").toLowerCase() &&
          pInput === String(cfg.superadmin_password || "bosmart2026");
        if (valid) matchedUsername = String(cfg.superadmin_username || "superadmin");
      }
      return jsonOut({ success: true, data: { valid: valid, username: matchedUsername } });
    }

    if (action === "changeSuperAdminPassword") {
      var targetUser = String(body.username || "").trim().toLowerCase();
      var passLama = String(body.passLama || "");
      var passBaru = String(body.passBaru || "");
      if (passBaru.trim().length < 4) {
        return jsonOut({ success: false, message: "Password baru minimal 4 karakter." });
      }
      var rows = sheets.shSuperAdmin.getDataRange().getDisplayValues();
      for (var r = 1; r < rows.length; r++) {
        var rowUser = String(rows[r][0] || "").trim().toLowerCase();
        var rowPass = String(rows[r][1] || "");
        if ((!targetUser || rowUser === targetUser) && rowPass === passLama) {
          sheets.shSuperAdmin.getRange(r + 1, 2).setValue(passBaru);
          return jsonOut({ success: true, message: "Password Super Admin diperbarui di tab Super Admin Portal Bosmart." });
        }
      }
      return jsonOut({ success: false, message: "Username atau password lama tidak sesuai di tab Super Admin." });
    }

    if (action === "getSchools") {
      var values = sheets.shSchools.getDataRange().getValues();
      if (values.length <= 1) return jsonOut({ success: true, data: [] });

      var headers = values[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var col = function(names, fallbackIdx) {
        for (var k = 0; k < names.length; k++) {
          var idx = headers.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fallbackIdx;
      };

      var idxId = col(["ID Sekolah", "id", "id_sekolah"], 0);
      var idxWilayah = col(["Wilayah", "kabupaten"], 1);
      var idxTipe = col(["Tipe", "jenjang"], 2);
      var idxUrl = col(["URL", "gasApiUrl"], 3);
      var idxNpsn = col(["NPSN"], 4);
      var idxNama = col(["Nama Sekolah", "namaSekolah"], 5);
      var idxKec = col(["Kecamatan"], 6);
      var idxKepsek = col(["Kepala Sekolah", "kepalaSekolah"], 7);
      var idxBendahara = col(["Bendahara"], 8);
      var idxSheetUrl = col(["URL Spreadsheet", "spreadsheetUrl"], 9);
      var idxRekon = col(["URL Rekon", "urlRekon"], 10);
      var idxPajak = col(["URL Pajak", "urlPajak"], 11);
      var idxGuna = col(["URL Penggunaan", "urlPenggunaan"], 12);
      var idxStatus = col(["Status"], 13);
      var idxUsername = col(["Username", "user"], -1);
      var idxPassHash = col(["Password Hash", "password_hash", "pass_hash"], -1);
      var idxPassPlain = col(["Password", "pass"], -1);
      var idxAiAutofill = col(["Isi Otomatis AI", "isi_otomatis_ai", "ai autofill", "ai_autofill", "autofill_ai", "autofill", "fitur ai"], -1);

      var isAiTruthy = function(val) {
        var t = String(val || "").trim().toLowerCase();
        return ["true", "1", "yes", "ya", "on", "aktif", "active", "enabled", "buka", "unlocked", "paid", "bayar"].indexOf(t) >= 0;
      };

      var list = [];
      for (var i = 1; i < values.length; i++) {
        var r = values[i];
        var idVal = String(r[idxId] || "").trim();
        var urlVal = String(r[idxUrl] || "").trim();
        var namaVal = idxNama < r.length ? String(r[idxNama] || "").trim() : "";
        if (!idVal && !urlVal && !namaVal) continue;

        var wilayahVal = idxWilayah < r.length ? String(r[idxWilayah] || "").trim() : "";
        var tipeVal = idxTipe < r.length ? String(r[idxTipe] || "").trim() : "";

        list.push({
          id: idVal || ("SEKOLAH-" + i),
          wilayah: wilayahVal,
          kabupaten: wilayahVal,
          tipe: tipeVal,
          gasApiUrl: urlVal,
          npsn: idxNpsn < r.length ? String(r[idxNpsn] || "").trim() : "",
          namaSekolah: namaVal || idVal || ("Sekolah " + i),
          kecamatan: idxKec < r.length ? String(r[idxKec] || "").trim() : "",
          kepalaSekolah: idxKepsek < r.length ? String(r[idxKepsek] || "").trim() : "",
          bendahara: idxBendahara < r.length ? String(r[idxBendahara] || "").trim() : "",
          spreadsheetUrl: idxSheetUrl < r.length ? String(r[idxSheetUrl] || "").trim() : "",
          username: (idxUsername >= 0 && idxUsername < r.length && String(r[idxUsername] || "").trim()) || "admin",
          passwordHash: (idxPassHash >= 0 && idxPassHash < r.length) ? String(r[idxPassHash] || "").trim() : undefined,
          password: (idxPassPlain >= 0 && idxPassPlain < r.length) ? String(r[idxPassPlain] || "").trim() : undefined,
          externalUrls: {
            rekonsiliasi: idxRekon < r.length ? String(r[idxRekon] || "").trim() : "",
            rekapPajak: idxPajak < r.length ? String(r[idxPajak] || "").trim() : "",
            komponenPenggunaan: idxGuna < r.length ? String(r[idxGuna] || "").trim() : ""
          },
          useLocalFallback: true,
          status: (idxStatus < r.length && String(r[idxStatus] || "").toLowerCase() === "locked") ? "locked" : "active",
          aiAutofillEnabled: (idxAiAutofill >= 0 && idxAiAutofill < r.length) ? isAiTruthy(r[idxAiAutofill]) : false
        });
      }
      return jsonOut({ success: true, data: list });
    }

    if (action === "saveSchools") {
      var schools = body.schools || [];
      sheets.shSchools.clearContents();
      sheets.shSchools.appendRow([
        "ID Sekolah", "Wilayah", "Tipe", "URL",
        "NPSN", "Nama Sekolah", "Kecamatan",
        "Kepala Sekolah", "Bendahara", "URL Spreadsheet",
        "URL Rekon", "URL Pajak", "URL Penggunaan", "Status",
        "Username", "Password Hash", "Isi Otomatis AI"
      ]);
      if (schools.length > 0) {
        var rows = schools.map(function(s) {
          return [
            s.id || "",
            s.wilayah || s.kabupaten || "",
            s.tipe || "SD",
            s.gasApiUrl || "",
            s.npsn || "",
            s.namaSekolah || "",
            s.kecamatan || "",
            s.kepalaSekolah || "",
            s.bendahara || "",
            s.spreadsheetUrl || "",
            (s.externalUrls && s.externalUrls.rekonsiliasi) || "",
            (s.externalUrls && s.externalUrls.rekapPajak) || "",
            (s.externalUrls && s.externalUrls.komponenPenggunaan) || "",
            s.status === "locked" ? "locked" : "",
            s.username || "admin",
            s.passwordHash || "",
            s.aiAutofillEnabled ? "aktif" : ""
          ];
        });
        sheets.shSchools.getRange(2, 1, rows.length, 17).setValues(rows);
      }
      return jsonOut({ success: true, message: "Daftar sekolah, akun & aturan Isi Otomatis AI tersinkron ke tab Schools Portal Bosmart." });
    }

    if (action === "setSchoolStatus") {
      var targetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var targetName = String(body.schoolNameTarget || "").trim().toLowerCase();
      var isLocking = String(body.status || "").toLowerCase() === "locked";
      var statusCol = ensureColumnHeader(sheets.shSchools, "Status");
      var sVals = sheets.shSchools.getDataRange().getDisplayValues();
      var sHeaders = sVals[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var findSchoolCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = sHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var idxIdCol = findSchoolCol(["ID Sekolah", "id", "id_sekolah"], 0);
      var idxNamaCol = findSchoolCol(["Nama Sekolah", "nama sekolah", "namaSekolah"], 4);
      var idxUrlCol = findSchoolCol(["URL", "gasApiUrl"], 3);
      var updatedCount = 0;
      var updatedCells = [];
      for (var sr = 1; sr < sVals.length; sr++) {
        var rowId = (idxIdCol >= 0 && idxIdCol < sVals[sr].length) ? String(sVals[sr][idxIdCol] || "").trim().toLowerCase() : "";
        var rowNama = (idxNamaCol >= 0 && idxNamaCol < sVals[sr].length) ? String(sVals[sr][idxNamaCol] || "").trim().toLowerCase() : "";
        var rowUrl = (idxUrlCol >= 0 && idxUrlCol < sVals[sr].length) ? String(sVals[sr][idxUrlCol] || "").trim() : "";
        if (!rowId && (!rowNama || rowNama === "kosong") && !rowUrl) continue;
        var padded = "sekolah-" + (sr < 10 ? "0" + sr : String(sr));
        var isMatch =
          targetId === "*" ||
          targetId === "all" ||
          (rowId && rowId === targetId) ||
          (!rowId && padded === targetId) ||
          (targetName && rowNama && rowNama === targetName) ||
          (rowNama && rowNama === targetId);
        if (isMatch) {
          var targetCell = sheets.shSchools.getRange(sr + 1, statusCol);
          if (isLocking) {
            targetCell.setValue("locked");
          } else {
            targetCell.clearContent();
          }
          updatedCells.push(targetCell.getA1Notation());
          updatedCount++;
        }
      }
      SpreadsheetApp.flush();
      if (updatedCount === 0) {
        return jsonOut({
          success: false,
          message: "Baris sekolah (" + (body.schoolIdTarget || body.schoolNameTarget || "-") + ") tidak ditemukan di tab Schools Portal Bosmart."
        });
      }
      return jsonOut({
        success: true,
        data: { updatedCount: updatedCount, cells: updatedCells },
        message: isLocking
          ? "Tulisan 'locked' ditulis ke sel " + updatedCells.join(", ") + " (" + updatedCount + " sekolah)."
          : "Tulisan 'locked' dihapus dari sel " + updatedCells.join(", ") + " (" + updatedCount + " sekolah)."
      });
    }

    if (action === "setSchoolAiAutofill") {
      var aiTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var aiTargetName = String(body.schoolNameTarget || "").trim().toLowerCase();
      var aiEnabled = body.aiAutofillEnabled === true || String(body.aiAutofillEnabled || "").toLowerCase() === "true" || String(body.aiAutofillEnabled || "").toLowerCase() === "aktif";
      var aiCol = ensureColumnHeader(sheets.shSchools, "Isi Otomatis AI");
      var aiVals = sheets.shSchools.getDataRange().getDisplayValues();
      var aiHeaders = aiVals[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var findAiSchoolCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = aiHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var aiIdxIdCol = findAiSchoolCol(["ID Sekolah", "id", "id_sekolah"], 0);
      var aiIdxNamaCol = findAiSchoolCol(["Nama Sekolah", "nama sekolah", "namaSekolah"], 5);
      var aiIdxUrlCol = findAiSchoolCol(["URL", "gasApiUrl"], 3);
      var aiUpdatedCount = 0;
      var aiUpdatedCells = [];
      for (var ar = 1; ar < aiVals.length; ar++) {
        var aRowId = (aiIdxIdCol >= 0 && aiIdxIdCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxIdCol] || "").trim().toLowerCase() : "";
        var aRowNama = (aiIdxNamaCol >= 0 && aiIdxNamaCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxNamaCol] || "").trim().toLowerCase() : "";
        var aRowUrl = (aiIdxUrlCol >= 0 && aiIdxUrlCol < aiVals[ar].length) ? String(aiVals[ar][aiIdxUrlCol] || "").trim() : "";
        if (!aRowId && (!aRowNama || aRowNama === "kosong") && !aRowUrl) continue;
        var aPadded = "sekolah-" + (ar < 10 ? "0" + ar : String(ar));
        var aIsMatch =
          aiTargetId === "*" ||
          aiTargetId === "all" ||
          (aRowId && aRowId === aiTargetId) ||
          (!aRowId && aPadded === aiTargetId) ||
          (aiTargetName && aRowNama && aRowNama === aiTargetName) ||
          (aRowNama && aRowNama === aiTargetId);
        if (aIsMatch) {
          var aTargetCell = sheets.shSchools.getRange(ar + 1, aiCol);
          if (aiEnabled) {
            aTargetCell.setValue("aktif");
          } else {
            aTargetCell.clearContent();
          }
          aiUpdatedCells.push(aTargetCell.getA1Notation());
          aiUpdatedCount++;
        }
      }
      SpreadsheetApp.flush();
      if (aiUpdatedCount === 0) {
        return jsonOut({
          success: false,
          message: "Baris sekolah (" + (body.schoolIdTarget || body.schoolNameTarget || "-") + ") tidak ditemukan di tab Schools Portal Bosmart."
        });
      }
      return jsonOut({
        success: true,
        data: { updatedCount: aiUpdatedCount, cells: aiUpdatedCells, aiAutofillEnabled: aiEnabled },
        message: aiEnabled
          ? "Fitur Isi Otomatis AI diaktifkan ('aktif') di sel " + aiUpdatedCells.join(", ") + " (" + aiUpdatedCount + " sekolah)."
          : "Fitur Isi Otomatis AI dinonaktifkan di sel " + aiUpdatedCells.join(", ") + " (" + aiUpdatedCount + " sekolah)."
      });
    }

    if (action === "getArbSchools") {
      var arbValues = sheets.shArb.getDataRange().getValues();
      if (arbValues.length <= 1) return jsonOut({ success: true, data: [] });
      var arbHeaders = arbValues[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var arbCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = arbHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var cId = arbCol(["ID Sekolah", "id_sekolah", "id"], 0);
      var cWil = arbCol(["Wilayah"], 1);
      var cTip = arbCol(["Tipe", "jenjang"], 2);
      var cUrl = arbCol(["URL", "url web"], 3);
      var cGas = arbCol(["URL GAS", "URL_GAS_EXEC", "URL_GAS", "GAS_URL"], -1);
      var cStat = arbCol(["Status", "status_akses"], -1);
      var cIdLock = arbCol(["Kunci Identitas", "Status Identitas", "kunci_identitas", "identity_status"], -1);
      var cRaporLock = arbCol(["Kunci Rapor", "Kunci Upload Rapor", "Status Rapor", "kunci_rapor", "rapor_status"], -1);
      var cAnLock = arbCol(["Kunci Analisis", "Status Analisis", "kunci_analisis", "analisis_lock"], -1);
      var cAnNote = arbCol(["Keterangan Analisis", "Catatan Analisis", "keterangan_analisis", "analisis_note"], -1);
      var cNama = arbCol(["Nama Sekolah", "nama_sekolah"], -1);
      var cUser = arbCol(["Username", "user"], -1);
      var cHash = arbCol(["Password Hash", "password_hash", "pass_hash"], -1);
      var cPass = arbCol(["Password", "pass"], -1);

      var arbList = [];
      for (var ai = 1; ai < arbValues.length; ai++) {
        var ar = arbValues[ai];
        var aId = String(ar[cId] || "").trim();
        if (!aId) continue;
        var aUrl = cUrl < ar.length ? String(ar[cUrl] || "").trim() : "";
        var aGas = (cGas >= 0 && cGas < ar.length) ? String(ar[cGas] || "").trim() : "";
        var aStatRaw = (cStat >= 0 && cStat < ar.length) ? String(ar[cStat] || "").trim().toLowerCase() : "";
        var aIdLockRaw = (cIdLock >= 0 && cIdLock < ar.length) ? String(ar[cIdLock] || "").trim().toLowerCase() : "";
        var aRaporLockRaw = (cRaporLock >= 0 && cRaporLock < ar.length) ? String(ar[cRaporLock] || "").trim().toLowerCase() : "";
        var aAnLockRaw = (cAnLock >= 0 && cAnLock < ar.length) ? String(ar[cAnLock] || "").trim() : "";
        var aAnNoteRaw = (cAnNote >= 0 && cAnNote < ar.length) ? String(ar[cAnNote] || "").trim() : "";
        var normalizedRaporRaw = "";
        if (aRaporLockRaw === "unlocked" || aRaporLockRaw === "terbuka" || aRaporLockRaw === "open" || aRaporLockRaw === "buka") {
          normalizedRaporRaw = "unlocked";
        } else if (aRaporLockRaw === "locked" || aRaporLockRaw === "terkunci" || aRaporLockRaw === "tutup") {
          normalizedRaporRaw = "locked";
        }
        arbList.push({
          "ID Sekolah": aId,
          "Nama Sekolah": (cNama >= 0 && cNama < ar.length) ? String(ar[cNama] || "").trim() : aId,
          "Wilayah": cWil < ar.length ? String(ar[cWil] || "").trim() : "",
          "Tipe": cTip < ar.length ? String(ar[cTip] || "").trim() : "",
          "URL": aUrl,
          "URL GAS": aGas,
          "Status": (aStatRaw === "locked" || aStatRaw === "terkunci") ? "locked" : "active",
          "Kunci Identitas": (aIdLockRaw === "unlocked" || aIdLockRaw === "terbuka" || aIdLockRaw === "open" || aIdLockRaw === "buka") ? "unlocked" : "locked",
          "Kunci Rapor": normalizedRaporRaw,
          "Kunci Analisis": aAnLockRaw,
          "Keterangan Analisis": aAnNoteRaw,
          "Username": (cUser >= 0 && cUser < ar.length) ? String(ar[cUser] || "").trim() : "",
          "Password Hash": (cHash >= 0 && cHash < ar.length) ? String(ar[cHash] || "").trim() : "",
          "Password": (cPass >= 0 && cPass < ar.length) ? String(ar[cPass] || "").trim() : ""
        });
      }
      return jsonOut({ success: true, data: arbList });
    }

    if (action === "setArbSchoolStatus") {
      var arbTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var arbLocking = String(body.status || "").toLowerCase() === "locked";
      var arbStatusCol = ensureColumnHeader(sheets.shArb, "Status");
      var aVals = sheets.shArb.getDataRange().getValues();
      var aUpdated = 0;
      for (var arIdx = 1; arIdx < aVals.length; arIdx++) {
        var aRowId = String(aVals[arIdx][0] || "").trim().toLowerCase();
        if (!aRowId) continue;
        if (arbTargetId === "*" || arbTargetId === "all" || aRowId === arbTargetId) {
          var arbCell = sheets.shArb.getRange(arIdx + 1, arbStatusCol);
          if (arbLocking) {
            arbCell.setValue("locked");
          } else {
            arbCell.clearContent();
          }
          aUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: arbLocking
          ? "Tulisan 'locked' ditulis ke LINK ARB (" + aUpdated + " sekolah)."
          : "Tulisan 'locked' dihapus dari LINK ARB (" + aUpdated + " sekolah)."
      });
    }

    if (action === "setArbIdentityStatus") {
      var idTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var unlockIdentity = String(body.identityStatus || "").toLowerCase() === "unlocked";
      var idLockCol = ensureColumnHeader(sheets.shArb, "Kunci Identitas");
      var idVals = sheets.shArb.getDataRange().getValues();
      var idUpdated = 0;
      for (var idIdx = 1; idIdx < idVals.length; idIdx++) {
        var idRowKey = String(idVals[idIdx][0] || "").trim().toLowerCase();
        if (!idRowKey) continue;
        if (idTarget === "*" || idTarget === "all" || idRowKey === idTarget) {
          var idLockCell = sheets.shArb.getRange(idIdx + 1, idLockCol);
          if (unlockIdentity) {
            idLockCell.setValue("unlocked");
          } else {
            idLockCell.clearContent();
          }
          idUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: unlockIdentity
          ? "Kunci identitas sekolah dibuka di LINK ARB (" + idUpdated + " sekolah)."
          : "Kunci identitas sekolah ditutup/dikunci kembali di LINK ARB (" + idUpdated + " sekolah)."
      });
    }

    if (action === "setArbRaporStatus") {
      var rpTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var unlockRapor = String(body.raporStatus || "").toLowerCase() === "unlocked";
      var rpLockCol = ensureColumnHeader(sheets.shArb, "Kunci Rapor");
      var rpVals = sheets.shArb.getDataRange().getValues();
      var rpUpdated = 0;
      for (var rpIdx = 1; rpIdx < rpVals.length; rpIdx++) {
        var rpRowKey = String(rpVals[rpIdx][0] || "").trim().toLowerCase();
        if (!rpRowKey) continue;
        if (rpTarget === "*" || rpTarget === "all" || rpRowKey === rpTarget) {
          var rpLockCell = sheets.shArb.getRange(rpIdx + 1, rpLockCol);
          rpLockCell.setValue(unlockRapor ? "unlocked" : "locked");
          rpUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: unlockRapor
          ? "Upload Rapor Pendidikan dibuka di LINK ARB (" + rpUpdated + " sekolah)."
          : "Upload Rapor Pendidikan dikunci di LINK ARB (" + rpUpdated + " sekolah)."
      });
    }

    if (action === "setArbAnalisisLock") {
      var anTarget = String(body.schoolIdTarget || "").trim().toLowerCase();
      var anLocksStr = String(body.analisisLocksText || "").trim();
      var anNoteStr = String(body.analisisLockNote || "").trim();
      var colAnLock = ensureColumnHeader(sheets.shArb, "Kunci Analisis");
      var colAnNote = ensureColumnHeader(sheets.shArb, "Keterangan Analisis");
      var anVals = sheets.shArb.getDataRange().getValues();
      var anUpdated = 0;
      for (var anIdx = 1; anIdx < anVals.length; anIdx++) {
        var anRowKey = String(anVals[anIdx][0] || "").trim().toLowerCase();
        if (!anRowKey) continue;
        if (anTarget === "*" || anTarget === "all" || anRowKey === anTarget) {
          var anLockCell = sheets.shArb.getRange(anIdx + 1, colAnLock);
          var anNoteCell = sheets.shArb.getRange(anIdx + 1, colAnNote);
          if (anLocksStr) {
            anLockCell.setValue(anLocksStr);
          } else {
            anLockCell.clearContent();
          }
          if (anNoteStr) {
            anNoteCell.setValue(anNoteStr);
          } else {
            anNoteCell.clearContent();
          }
          anUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: "Pengaturan Kunci Analisis tersimpan ke LINK ARB (" + anUpdated + " sekolah)."
      });
    }

    if (action === "updateArbSchoolInPortal") {
      var sObj = body.school || {};
      var targetCode = String(sObj.id || "").trim();
      var matchCode = String(body.previousId || targetCode).trim();
      if (!targetCode) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var colStat = ensureColumnHeader(sheets.shArb, "Status");
      var colIdLock = ensureColumnHeader(sheets.shArb, "Kunci Identitas");
      var colRaporLockUpd = ensureColumnHeader(sheets.shArb, "Kunci Rapor");
      var colAnLockUpd = ensureColumnHeader(sheets.shArb, "Kunci Analisis");
      var colAnNoteUpd = ensureColumnHeader(sheets.shArb, "Keterangan Analisis");
      var colUser = ensureColumnHeader(sheets.shArb, "Username");
      var colHash = ensureColumnHeader(sheets.shArb, "Password Hash");
      var colNama = ensureColumnHeader(sheets.shArb, "Nama Sekolah");
      var aRows = sheets.shArb.getDataRange().getValues();
      var aHeaders = aRows[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var existingColGas = aHeaders.indexOf("url gas") + 1;
      var existingColPass = aHeaders.indexOf("password") + 1;
      var foundRow = -1;
      for (var rIdx = 1; rIdx < aRows.length; rIdx++) {
        if (String(aRows[rIdx][0] || "").trim().toLowerCase() === matchCode.toLowerCase()) {
          foundRow = rIdx + 1;
          break;
        }
      }
      if (foundRow === -1) {
        foundRow = Math.max(2, aRows.length + 1);
      }
      sheets.shArb.getRange(foundRow, 1).setValue(targetCode);
      if (sObj.wilayah !== undefined) sheets.shArb.getRange(foundRow, 2).setValue(sObj.wilayah || "");
      if (sObj.tipe !== undefined) sheets.shArb.getRange(foundRow, 3).setValue(sObj.tipe || "SD");
      if (sObj.webUrl && sObj.gasApiUrl) {
        sheets.shArb.getRange(foundRow, 4).setValue(sObj.webUrl);
        var gasCol = existingColGas > 0 ? existingColGas : ensureColumnHeader(sheets.shArb, "URL GAS");
        sheets.shArb.getRange(foundRow, gasCol).setValue(sObj.gasApiUrl);
      } else if (sObj.gasApiUrl !== undefined) {
        if (existingColGas > 0) {
          sheets.shArb.getRange(foundRow, existingColGas).setValue(sObj.gasApiUrl || "");
        } else {
          sheets.shArb.getRange(foundRow, 4).setValue(sObj.gasApiUrl || "");
        }
      }
      if (sObj.namaSekolah) sheets.shArb.getRange(foundRow, colNama).setValue(sObj.namaSekolah);
      if (sObj.username) sheets.shArb.getRange(foundRow, colUser).setValue(String(sObj.username).trim());
      if (sObj.passwordHash) {
        sheets.shArb.getRange(foundRow, colHash).setValue(String(sObj.passwordHash).trim());
        if (existingColPass > 0) sheets.shArb.getRange(foundRow, existingColPass).clearContent();
      }
      var statCell = sheets.shArb.getRange(foundRow, colStat);
      if (sObj.status === "locked") {
        statCell.setValue("locked");
      } else {
        statCell.clearContent();
      }
      var idLockCellUpd = sheets.shArb.getRange(foundRow, colIdLock);
      if (sObj.identityLocked === false) {
        idLockCellUpd.setValue("unlocked");
      } else {
        idLockCellUpd.clearContent();
      }
      if (sObj.raporUploadLocked !== undefined) {
        var rpLockCellUpd = sheets.shArb.getRange(foundRow, colRaporLockUpd);
        rpLockCellUpd.setValue(sObj.raporUploadLocked === false ? "unlocked" : "locked");
      }
      if (sObj.analisisLocks !== undefined) {
        var anKeys = ["honor", "gugus", "workshop", "buku", "sarpras"];
        var activeAn = [];
        for (var ak = 0; ak < anKeys.length; ak++) {
          if (sObj.analisisLocks && sObj.analisisLocks[anKeys[ak]]) activeAn.push(anKeys[ak]);
        }
        var anCellUpd = sheets.shArb.getRange(foundRow, colAnLockUpd);
        if (activeAn.length > 0) anCellUpd.setValue(activeAn.join(","));
        else anCellUpd.clearContent();
      }
      if (sObj.analisisLockNote !== undefined) {
        var noteCellUpd = sheets.shArb.getRange(foundRow, colAnNoteUpd);
        if (String(sObj.analisisLockNote || "").trim()) noteCellUpd.setValue(String(sObj.analisisLockNote).trim());
        else noteCellUpd.clearContent();
      }
      return jsonOut({ success: true, message: "Data " + targetCode + " tersinkron ke tab LINK ARB Portal Bosmart." });
    }

    if (action === "deleteArbSchoolInPortal") {
      var delId = String(body.schoolId || "").trim().toLowerCase();
      if (!delId) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var dRows = sheets.shArb.getDataRange().getValues();
      for (var dIdx = dRows.length - 1; dIdx >= 1; dIdx--) {
        if (String(dRows[dIdx][0] || "").trim().toLowerCase() === delId) {
          sheets.shArb.deleteRow(dIdx + 1);
          return jsonOut({ success: true, message: "Sekolah dihapus dari LINK ARB Portal Bosmart." });
        }
      }
      return jsonOut({ success: true, message: "Sekolah tidak ditemukan di LINK ARB." });
    }

    if (action === "getCendekiaSchools") {
      var cenValues = sheets.shCendekia.getDataRange().getValues();
      if (cenValues.length <= 1) return jsonOut({ success: true, data: [] });
      var cenHeaders = cenValues[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var cenCol = function(names, fb) {
        for (var k = 0; k < names.length; k++) {
          var idx = cenHeaders.indexOf(names[k].toLowerCase());
          if (idx >= 0) return idx;
        }
        return fb;
      };
      var ccId = cenCol(["ID Sekolah", "id_sekolah", "id"], 0);
      var ccWil = cenCol(["Wilayah"], 1);
      var ccTip = cenCol(["Tipe", "jenjang"], 2);
      var ccUrl = cenCol(["URL", "url web", "website"], 3);
      var ccGas = cenCol(["URL GAS", "URL_GAS_EXEC", "URL_GAS", "GAS_URL", "URL LIBRARY", "API_URL"], -1);
      var ccStat = cenCol(["Status", "status_akses"], -1);
      var ccNama = cenCol(["Nama Sekolah", "nama_sekolah"], -1);
      var ccNpsn = cenCol(["NPSN"], -1);
      var ccUser = cenCol(["Username", "user"], -1);
      var ccHash = cenCol(["Password Hash", "password_hash", "pass_hash"], -1);
      var ccPass = cenCol(["Password", "pass"], -1);

      var cenList = [];
      for (var ci = 1; ci < cenValues.length; ci++) {
        var cr = cenValues[ci];
        var cIdVal = String(cr[ccId] || "").trim();
        var cUrlVal = ccUrl < cr.length ? String(cr[ccUrl] || "").trim() : "";
        var cGasVal = (ccGas >= 0 && ccGas < cr.length) ? String(cr[ccGas] || "").trim() : "";
        var cNamaVal = (ccNama >= 0 && ccNama < cr.length) ? String(cr[ccNama] || "").trim() : "";
        if (!cIdVal && !cNamaVal && !cUrlVal && !cGasVal) continue;
        var resolvedId = cIdVal || cNamaVal || ("SEKOLAH-" + (ci < 10 ? "0" + ci : String(ci)));
        var cStatRaw = (ccStat >= 0 && ccStat < cr.length) ? String(cr[ccStat] || "").trim().toLowerCase() : "";
        cenList.push({
          "ID Sekolah": resolvedId,
          "Nama Sekolah": cNamaVal || resolvedId,
          "Wilayah": ccWil < cr.length ? String(cr[ccWil] || "").trim() : "",
          "Tipe": ccTip < cr.length ? String(cr[ccTip] || "").trim() : "",
          "NPSN": (ccNpsn >= 0 && ccNpsn < cr.length) ? String(cr[ccNpsn] || "").trim() : "",
          "URL": cUrlVal,
          "URL GAS": cGasVal,
          "Status": (cStatRaw === "locked" || cStatRaw === "terkunci") ? "locked" : "active",
          "Username": (ccUser >= 0 && ccUser < cr.length) ? String(cr[ccUser] || "").trim() : "",
          "Password Hash": (ccHash >= 0 && ccHash < cr.length) ? String(cr[ccHash] || "").trim() : "",
          "Password": (ccPass >= 0 && ccPass < cr.length) ? String(cr[ccPass] || "").trim() : ""
        });
      }
      return jsonOut({ success: true, data: cenList });
    }

    if (action === "setCendekiaSchoolStatus") {
      var cenTargetId = String(body.schoolIdTarget || "").trim().toLowerCase();
      var cenLocking = String(body.status || "").toLowerCase() === "locked";
      var cenStatusCol = ensureColumnHeader(sheets.shCendekia, "Status");
      var cVals = sheets.shCendekia.getDataRange().getValues();
      var cUpdated = 0;
      for (var crIdx = 1; crIdx < cVals.length; crIdx++) {
        var cRowId = String(cVals[crIdx][0] || "").trim().toLowerCase();
        if (!cRowId) continue;
        if (cenTargetId === "*" || cenTargetId === "all" || cRowId === cenTargetId) {
          var cenCell = sheets.shCendekia.getRange(crIdx + 1, cenStatusCol);
          if (cenLocking) {
            cenCell.setValue("locked");
          } else {
            cenCell.clearContent();
          }
          cUpdated++;
        }
      }
      return jsonOut({
        success: true,
        message: cenLocking
          ? "Tulisan 'locked' ditulis ke LINK CENDEKIA (" + cUpdated + " sekolah)."
          : "Tulisan 'locked' dihapus dari LINK CENDEKIA (" + cUpdated + " sekolah)."
      });
    }

    if (action === "updateCendekiaSchoolInPortal") {
      var cObj = body.school || {};
      var cTargetCode = String(cObj.id || "").trim();
      var cMatchCode = String(body.previousId || cTargetCode).trim();
      if (!cTargetCode) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var cColStat = ensureColumnHeader(sheets.shCendekia, "Status");
      var cColNama = ensureColumnHeader(sheets.shCendekia, "Nama Sekolah");
      var cColNpsn = ensureColumnHeader(sheets.shCendekia, "NPSN");
      var cRows = sheets.shCendekia.getDataRange().getValues();
      var cHeaders = cRows[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
      var cExistingColGas = cHeaders.indexOf("url gas") + 1;
      var cFoundRow = -1;
      for (var crRowIdx = 1; crRowIdx < cRows.length; crRowIdx++) {
        if (String(cRows[crRowIdx][0] || "").trim().toLowerCase() === cMatchCode.toLowerCase()) {
          cFoundRow = crRowIdx + 1;
          break;
        }
      }
      if (cFoundRow === -1) {
        cFoundRow = Math.max(2, cRows.length + 1);
      }
      sheets.shCendekia.getRange(cFoundRow, 1).setValue(cTargetCode);
      if (cObj.wilayah !== undefined) sheets.shCendekia.getRange(cFoundRow, 2).setValue(cObj.wilayah || "");
      if (cObj.tipe !== undefined) sheets.shCendekia.getRange(cFoundRow, 3).setValue(cObj.tipe || "SD");
      if (cObj.webUrl && cObj.gasApiUrl) {
        sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.webUrl);
        var cGasCol = cExistingColGas > 0 ? cExistingColGas : ensureColumnHeader(sheets.shCendekia, "URL GAS");
        sheets.shCendekia.getRange(cFoundRow, cGasCol).setValue(cObj.gasApiUrl);
      } else if (cObj.gasApiUrl !== undefined) {
        if (cExistingColGas > 0) {
          sheets.shCendekia.getRange(cFoundRow, cExistingColGas).setValue(cObj.gasApiUrl || "");
        } else {
          sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.gasApiUrl || "");
        }
      } else if (cObj.webUrl !== undefined) {
        sheets.shCendekia.getRange(cFoundRow, 4).setValue(cObj.webUrl || "");
      }
      if (cObj.namaSekolah) sheets.shCendekia.getRange(cFoundRow, cColNama).setValue(cObj.namaSekolah);
      if (cObj.npsn !== undefined) sheets.shCendekia.getRange(cFoundRow, cColNpsn).setValue(cObj.npsn || "");
      var cStatCell = sheets.shCendekia.getRange(cFoundRow, cColStat);
      if (cObj.status === "locked") {
        cStatCell.setValue("locked");
      } else {
        cStatCell.clearContent();
      }
      return jsonOut({ success: true, message: "Data " + cTargetCode + " tersinkron ke tab LINK CENDEKIA Portal Bosmart." });
    }

    if (action === "deleteCendekiaSchoolInPortal") {
      var cDelId = String(body.schoolId || "").trim().toLowerCase();
      if (!cDelId) return jsonOut({ success: false, message: "ID Sekolah wajib diisi." });
      var cDelRows = sheets.shCendekia.getDataRange().getValues();
      for (var cDelIdx = cDelRows.length - 1; cDelIdx >= 1; cDelIdx--) {
        if (String(cDelRows[cDelIdx][0] || "").trim().toLowerCase() === cDelId) {
          sheets.shCendekia.deleteRow(cDelIdx + 1);
          return jsonOut({ success: true, message: "Sekolah dihapus dari LINK CENDEKIA Portal Bosmart." });
        }
      }
      return jsonOut({ success: true, message: "Sekolah tidak ditemukan di LINK CENDEKIA." });
    }

    return jsonOut({ success: false, message: "Action tidak dikenali: " + action });
  } catch (err) {
    return jsonOut({ success: false, message: err.toString() });
  }
}

function readConfigMap(sheet) {
  var rows = sheet.getDataRange().getValues();
  var map = {};
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0]) map[String(rows[i][0])] = rows[i][1];
  }
  return map;
}

function writeConfigValue(sheet, key, value) {
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === key) {
      sheet.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  sheet.appendRow([key, value]);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
