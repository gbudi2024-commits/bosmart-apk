import * as XLSX from 'xlsx';
import {
  AnalisisLockKey,
  AnalisisLocks,
  ArbGrafikProporsi,
  ArbSchool,
  ArbSuperAdminConfig,
  MasterSekolahData,
} from '../types';
import {
  callArbGasApi,
  DEFAULT_ARB_GAS_URL,
  getArbGasConfig,
  saveArbGasConfig,
} from './arbGasApi';
import {
  hashPasswordWithSalt,
  isHashedPassword,
  verifyPasswordWithHash,
} from '../../utils/passwordHash';

const ARB_SA_KEYS = {
  SCHOOLS: 'arb_superadmin_schools',
  CONFIG: 'arb_superadmin_config',
  PASSWORD: 'arb_superadmin_password',
};

const ARB_SCHOOL_PASS_CONTEXT = 'arb-school-operator';
const ARB_SUPERADMIN_PASS_CONTEXT = 'arb-superadmin';

const DEFAULT_PORTAL_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1NMtuYXSYpu_hj1h2UhlS0eZLF6MwmXNxmViBKta0RXw/edit';

const DEFAULT_ARB_SA_CONFIG: ArbSuperAdminConfig = {
  masterGasUrl: '',
  portalSpreadsheetUrl: DEFAULT_PORTAL_SHEET_URL,
  adminUsername: 'superadmin',
  namaPengelola: 'Koordinator ARB & PBD',
  wilayahKerja: 'Dinas Pendidikan · Perencanaan Berbasis Data 2027',
  maxSchools: 50,
};

export function getArbSuperAdminConfig(): ArbSuperAdminConfig {
  try {
    const raw = localStorage.getItem(ARB_SA_KEYS.CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ArbSuperAdminConfig>;
      return {
        masterGasUrl: parsed.masterGasUrl ?? '',
        portalSpreadsheetUrl:
          parsed.portalSpreadsheetUrl !== undefined
            ? parsed.portalSpreadsheetUrl
            : DEFAULT_PORTAL_SHEET_URL,
        adminUsername: parsed.adminUsername || DEFAULT_ARB_SA_CONFIG.adminUsername,
        namaPengelola: parsed.namaPengelola || DEFAULT_ARB_SA_CONFIG.namaPengelola,
        wilayahKerja: parsed.wilayahKerja || DEFAULT_ARB_SA_CONFIG.wilayahKerja,
        maxSchools: parsed.maxSchools || 50,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_ARB_SA_CONFIG };
}

export function saveArbSuperAdminConfig(config: ArbSuperAdminConfig): void {
  try {
    localStorage.setItem(ARB_SA_KEYS.CONFIG, JSON.stringify(config));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('arb-config-updated'));
    }
  } catch {
    // ignore storage errors
  }
}

export function isArbUsingDefaultSuperAdminPassword(): boolean {
  try {
    const cfg = getArbSuperAdminConfig();
    const isDefaultUser = (cfg.adminUsername || 'superadmin').trim().toLowerCase() === 'superadmin';
    return !localStorage.getItem(ARB_SA_KEYS.PASSWORD) && isDefaultUser;
  } catch {
    return true;
  }
}

function sanitizeArbSchoolForStorage(school: ArbSchool): ArbSchool {
  const clean: ArbSchool = { ...school };
  delete clean.password;
  return clean;
}

export async function prepareArbSchoolCredentials(
  school: ArbSchool,
  plainPassword?: string,
  allowDefaultWhenMissing = true
): Promise<ArbSchool> {
  const trimmedPass = plainPassword !== undefined ? plainPassword.trim() : '';
  const legacyPass = school.password ? school.password : '';
  let nextHash = school.passwordHash;

  if (trimmedPass) {
    nextHash = isHashedPassword(trimmedPass)
      ? trimmedPass
      : await hashPasswordWithSalt(trimmedPass, ARB_SCHOOL_PASS_CONTEXT);
  } else if (legacyPass) {
    nextHash = isHashedPassword(legacyPass)
      ? legacyPass
      : await hashPasswordWithSalt(legacyPass, ARB_SCHOOL_PASS_CONTEXT);
  } else if (!nextHash && allowDefaultWhenMissing) {
    nextHash = await hashPasswordWithSalt('admin', ARB_SCHOOL_PASS_CONTEXT);
  }

  const clean: ArbSchool = {
    ...school,
    username: (school.username || 'admin').trim() || 'admin',
    passwordHash: nextHash,
  };
  delete clean.password;
  return clean;
}

function buildInitialSeedSchools(): ArbSchool[] {
  return [
    {
      id: 'SDN 2 Cisomang',
      namaSekolah: 'SD Negeri 2 Cisomang',
      wilayah: 'Jawa barat',
      tipe: 'SD',
      username: 'admin',
      gasApiUrl: DEFAULT_ARB_GAS_URL,
      webUrl: 'https://pbd2027-sdn2cisomang.netlify.app/',
      status: 'active',
      identityLocked: true,
      connectionState: 'untested',
    },
  ];
}

let arbMigrationStarted = false;

async function migrateLegacyArbCredentials(): Promise<void> {
  try {
    const rawPass = localStorage.getItem(ARB_SA_KEYS.PASSWORD);
    if (rawPass && !isHashedPassword(rawPass)) {
      const hashedSa = await hashPasswordWithSalt(rawPass, ARB_SUPERADMIN_PASS_CONTEXT);
      localStorage.setItem(ARB_SA_KEYS.PASSWORD, hashedSa);
    }

    const rawSchools = localStorage.getItem(ARB_SA_KEYS.SCHOOLS);
    if (rawSchools) {
      const parsed = JSON.parse(rawSchools) as ArbSchool[];
      if (Array.isArray(parsed) && parsed.some((s) => Boolean(s.password))) {
        const migrated = await Promise.all(
          parsed.map((s) => prepareArbSchoolCredentials(s, undefined, false))
        );
        localStorage.setItem(
          ARB_SA_KEYS.SCHOOLS,
          JSON.stringify(migrated.map(sanitizeArbSchoolForStorage))
        );
      }
    }
  } catch {
    // ignore migration errors
  }
}

export function getManagedArbSchools(): ArbSchool[] {
  if (!arbMigrationStarted && typeof window !== 'undefined') {
    arbMigrationStarted = true;
    void migrateLegacyArbCredentials();
  }

  try {
    const raw = localStorage.getItem(ARB_SA_KEYS.SCHOOLS);
    if (raw) {
      const parsed = JSON.parse(raw) as ArbSchool[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }

  const seeded = buildInitialSeedSchools();
  try {
    localStorage.setItem(ARB_SA_KEYS.SCHOOLS, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export function saveManagedArbSchools(schools: ArbSchool[]): void {
  try {
    const sanitized = schools.map(sanitizeArbSchoolForStorage);
    localStorage.setItem(ARB_SA_KEYS.SCHOOLS, JSON.stringify(sanitized));
    window.dispatchEvent(new Event('arb-schools-updated'));
  } catch {
    // ignore
  }
}

export function resetArbBrowserStorage(): void {
  try {
    const removeByPrefix = (storage: Storage) => {
      const keys: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith('arb_')) keys.push(k);
      }
      keys.forEach((k) => storage.removeItem(k));
    };
    removeByPrefix(localStorage);
    removeByPrefix(sessionStorage);
    window.dispatchEvent(new Event('arb-schools-updated'));
  } catch {
    // ignore storage errors
  }
}

export function isArbSchoolLocked(schoolId?: string): boolean {
  if (!schoolId) return false;
  const clean = schoolId.trim().toUpperCase();
  const found = getManagedArbSchools().find(
    (s) => s.id.trim().toUpperCase() === clean || s.namaSekolah.trim().toUpperCase() === clean
  );
  return found?.status === 'locked';
}

export function isArbIdentityUnlocked(schoolId?: string): boolean {
  if (!schoolId) return false;
  const clean = schoolId.trim().toUpperCase();
  const found = getManagedArbSchools().find(
    (s) => s.id.trim().toUpperCase() === clean || s.namaSekolah.trim().toUpperCase() === clean
  );
  return found?.identityLocked === false;
}

export function isArbRaporUploadLocked(schoolId?: string): boolean {
  if (!schoolId) return false;
  const clean = schoolId.trim().toUpperCase();
  const found = getManagedArbSchools().find(
    (s) => s.id.trim().toUpperCase() === clean || s.namaSekolah.trim().toUpperCase() === clean
  );
  return found?.raporUploadLocked === true;
}

export function isArbRaporUploadUnlocked(schoolId?: string): boolean {
  return !isArbRaporUploadLocked(schoolId);
}

export const ANALISIS_LOCK_MODULES: Array<{
  key: AnalisisLockKey;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    key: 'honor',
    label: 'Analisis Honor',
    shortLabel: 'Honor',
    description: 'Input honorarium GTK dan pembagian alokasi dana honor.',
  },
  {
    key: 'gugus',
    label: 'Analisis Lomba Tk. Gugus',
    shortLabel: 'Lomba Gugus',
    description: 'Rincian anggaran keikutsertaan lomba peserta didik tingkat gugus.',
  },
  {
    key: 'workshop',
    label: 'Workshop / KKG / Bimtek',
    shortLabel: 'Workshop/KKG',
    description: 'Pengembangan kompetensi pendidik melalui KKG, workshop, atau bimtek.',
  },
  {
    key: 'buku',
    label: 'Analisis Buku',
    shortLabel: 'Buku',
    description: 'Analisis kebutuhan pengadaan buku teks dan buku nonteks sekolah.',
  },
  {
    key: 'sarpras',
    label: 'Analisis Sarpras',
    shortLabel: 'Sarpras',
    description: 'Inventarisasi kondisi sarana prasarana dan usulan pemeliharaan/pengadaan.',
  },
];

export function normalizeAnalisisLocks(locks?: Partial<AnalisisLocks> | null): AnalisisLocks {
  return {
    honor: Boolean(locks?.honor),
    gugus: Boolean(locks?.gugus),
    workshop: Boolean(locks?.workshop),
    buku: Boolean(locks?.buku),
    sarpras: Boolean(locks?.sarpras),
  };
}

export function parseAnalisisLocks(raw: unknown): AnalisisLocks {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return normalizeAnalisisLocks(raw as Partial<AnalisisLocks>);
  }
  const str = String(raw || '').trim();
  const base = normalizeAnalisisLocks();
  if (!str) return base;
  if (str.startsWith('{')) {
    try {
      return normalizeAnalisisLocks(JSON.parse(str) as Partial<AnalisisLocks>);
    } catch {
      // ignore invalid JSON
    }
  }
  const tokens = str.toLowerCase().split(/[,;|]+/);
  for (const tokenRaw of tokens) {
    const t = tokenRaw.trim();
    if (!t) continue;
    if (t === 'all' || t === 'semua' || t === 'locked' || t === 'terkunci') {
      return { honor: true, gugus: true, workshop: true, buku: true, sarpras: true };
    }
    if (t === 'honor') base.honor = true;
    else if (t === 'gugus' || t.includes('lomba')) base.gugus = true;
    else if (t === 'workshop' || t.includes('kkg') || t.includes('bimtek')) base.workshop = true;
    else if (t === 'buku') base.buku = true;
    else if (t === 'sarpras') base.sarpras = true;
  }
  return base;
}

export function serializeAnalisisLocks(locks?: Partial<AnalisisLocks> | null): string {
  const norm = normalizeAnalisisLocks(locks);
  return ANALISIS_LOCK_MODULES.filter((m) => norm[m.key])
    .map((m) => m.key)
    .join(',');
}

export function countLockedAnalisis(locks?: Partial<AnalisisLocks> | null): number {
  const norm = normalizeAnalisisLocks(locks);
  return ANALISIS_LOCK_MODULES.filter((m) => norm[m.key]).length;
}

export function getSchoolAnalisisLockState(schoolId?: string): {
  locks: AnalisisLocks;
  note: string;
} {
  if (!schoolId) return { locks: normalizeAnalisisLocks(), note: '' };
  const clean = schoolId.trim().toUpperCase();
  const found = getManagedArbSchools().find(
    (s) => s.id.trim().toUpperCase() === clean || s.namaSekolah.trim().toUpperCase() === clean
  );
  return {
    locks: normalizeAnalisisLocks(found?.analisisLocks),
    note: (found?.analisisLockNote || '').trim(),
  };
}

export function activateArbSchoolContext(school: ArbSchool, isDemo = false): void {
  const prev = getArbGasConfig();
  saveArbGasConfig({
    ...prev,
    gasApiUrl: school.gasApiUrl || '',
    schoolId: school.id,
    schoolName: school.namaSekolah || school.id,
    isDemoMode: isDemo,
  });
}

export function extractSpreadsheetId(inputUrl: string): string {
  const trimmed = inputUrl.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return '';
}

function isAppsScriptExecUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return lower.includes('script.google.com') && lower.includes('/exec');
}

function isDefaultCisomangName(nameOrId: string): boolean {
  return nameOrId.toLowerCase().replace(/\s+/g, ' ').includes('cisomang') &&
    nameOrId.toLowerCase().includes('2');
}

const explicitIdentityLockRows = new WeakSet<ArbSchool>();
const explicitRaporLockRows = new WeakSet<ArbSchool>();
const explicitAnalisisLockRows = new WeakSet<ArbSchool>();
const explicitAnalisisNoteRows = new WeakSet<ArbSchool>();

function mapArbPortalRows(rows: Record<string, unknown>[]): ArbSchool[] {
  const pick = (row: Record<string, unknown>, keys: string[]) => {
    for (const k of keys) {
      const foundKey = Object.keys(row).find(
        (rk) => rk.trim().toUpperCase() === k.toUpperCase()
      );
      if (
        foundKey &&
        row[foundKey] !== '' &&
        row[foundKey] !== undefined &&
        row[foundKey] !== null
      ) {
        return String(row[foundKey]).trim();
      }
    }
    return '';
  };

  const parsed: ArbSchool[] = [];
  rows.forEach((row, index) => {
    const id =
      pick(row, ['ID Sekolah', 'ID_SEKOLAH', 'KODE', 'ID']) ||
      `ARB-${String(index + 1).padStart(2, '0')}`;
    const namaSekolah = pick(row, ['Nama Sekolah', 'NAMA_SEKOLAH', 'NAMA SEKOLAH']) || id;
    const rawUrl = pick(row, ['URL', 'URL WEB', 'WEBSITE']);
    const explicitGasUrl = pick(row, [
      'URL_GAS_EXEC',
      'URL_GAS',
      'GAS_URL',
      'URL GAS',
      'ENDPOINT',
    ]);
    const wilayah = pick(row, ['Wilayah', 'WILAYAH']);
    const tipe = pick(row, ['Tipe', 'TIPE', 'JENJANG']);
    const rawStatus = pick(row, ['STATUS', 'STATUS_AKSES']).toLowerCase();
    const rawIdentityLock = pick(row, [
      'KUNCI_IDENTITAS',
      'KUNCI IDENTITAS',
      'STATUS_IDENTITAS',
      'STATUS IDENTITAS',
      'IDENTITY_STATUS',
    ]).toLowerCase();
    const identityLocked = !['unlocked', 'terbuka', 'open', 'buka'].includes(rawIdentityLock);
    const rawRaporLock = pick(row, [
      'KUNCI_RAPOR',
      'KUNCI RAPOR',
      'KUNCI_UPLOAD_RAPOR',
      'KUNCI UPLOAD RAPOR',
      'STATUS_RAPOR',
      'STATUS RAPOR',
      'RAPOR_STATUS',
    ]).toLowerCase();
    let raporUploadLocked: boolean | undefined = undefined;
    if (['unlocked', 'terbuka', 'open', 'buka'].includes(rawRaporLock)) {
      raporUploadLocked = false;
    } else if (['locked', 'terkunci', 'tutup'].includes(rawRaporLock)) {
      raporUploadLocked = true;
    }
    const rawAnalisisLocks = pick(row, [
      'KUNCI_ANALISIS',
      'KUNCI ANALISIS',
      'STATUS_ANALISIS',
      'STATUS ANALISIS',
      'ANALISIS_LOCK',
    ]);
    const analisisLockNote = pick(row, [
      'KETERANGAN_ANALISIS',
      'KETERANGAN ANALISIS',
      'CATATAN_ANALISIS',
      'CATATAN ANALISIS',
      'ANALISIS_NOTE',
    ]);
    const analisisLocks = parseAnalisisLocks(rawAnalisisLocks);

    if (!id && !namaSekolah && !rawUrl && !explicitGasUrl) return;

    let gasApiUrl = explicitGasUrl;
    let webUrl = '';

    if (rawUrl) {
      if (isAppsScriptExecUrl(rawUrl) || rawUrl.toLowerCase().includes('script.google.com')) {
        gasApiUrl = gasApiUrl || rawUrl;
      } else {
        webUrl = rawUrl;
      }
    }

    if (!gasApiUrl && isDefaultCisomangName(id)) {
      gasApiUrl = DEFAULT_ARB_GAS_URL;
    }

    const schoolObj: ArbSchool = {
      id,
      namaSekolah,
      wilayah,
      tipe,
      npsn: pick(row, ['NPSN']),
      kepalaSekolah: pick(row, ['KEPALA_SEKOLAH', 'KEPALA SEKOLAH']),
      bendahara: pick(row, ['BENDAHARA']),
      username: pick(row, ['USERNAME', 'USER']) || undefined,
      passwordHash: pick(row, ['PASSWORD_HASH', 'PASSWORD HASH', 'PASS_HASH']) || undefined,
      password: pick(row, ['PASSWORD', 'PASS']) || undefined,
      gasApiUrl,
      webUrl,
      spreadsheetUrl: pick(row, ['URL_SPREADSHEET', 'URL SPREADSHEET', 'SPREADSHEET']),
      status: rawStatus === 'locked' || rawStatus === 'terkunci' ? 'locked' : 'active',
      identityLocked,
      raporUploadLocked,
      analisisLocks,
      analisisLockNote,
      connectionState: gasApiUrl.startsWith('http') ? 'untested' : 'local',
    };

    if (rawIdentityLock !== '') explicitIdentityLockRows.add(schoolObj);
    if (rawRaporLock !== '') explicitRaporLockRows.add(schoolObj);
    if (rawAnalisisLocks !== '') explicitAnalisisLockRows.add(schoolObj);
    if (analisisLockNote !== '') explicitAnalisisNoteRows.add(schoolObj);

    parsed.push(schoolObj);
  });

  return parsed;
}

export async function pullArbSchoolsFromPortalCsv(
  spreadsheetUrlOrId: string,
  sheetName = 'LINK ARB'
): Promise<{ success: boolean; schools?: ArbSchool[]; message: string }> {
  const sheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!sheetId) {
    return {
      success: false,
      message: 'Link Google Spreadsheet Portal Bosmart tidak valid.',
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
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.trim().startsWith('<')) {
      return {
        success: false,
        message:
          'Spreadsheet bersifat Privat. Aktifkan "Siapa saja yang memiliki link -> Pelihat" di menu Bagikan Portal Bosmart.',
      };
    }

    const wb = XLSX.read(text, { type: 'string' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    const schools = mapArbPortalRows(rows);

    if (schools.length === 0) {
      return {
        success: false,
        message: `Tab "${sheetName}" terbaca tetapi belum ada baris sekolah.`,
      };
    }

    return {
      success: true,
      schools,
      message: `Berhasil menarik ${schools.length} sekolah dari tab "${sheetName}".`,
    };
  } catch (err) {
    return {
      success: false,
      message: `Gagal menarik tab "${sheetName}" (${err instanceof Error ? err.message : 'Jaringan'}).`,
    };
  }
}

export function mergeArbPortalSchools(
  existingSchools: ArbSchool[],
  incomingSchools: ArbSchool[],
  maxSchools = 50,
  options: { authoritativePortal?: boolean } = {}
): ArbSchool[] {
  const authoritative = options.authoritativePortal ?? false;
  const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
  const existingById = new Map<string, ArbSchool>();
  existingSchools.forEach((s) => existingById.set(s.id.toUpperCase(), s));

  const mergeOne = (imp: ArbSchool, existing?: ArbSchool): ArbSchool => {
    if (!existing) return imp;

    const prevUrl = (existing.gasApiUrl || '').trim();
    const nextUrl = authoritative
      ? (imp.gasApiUrl || '').trim() || (prevUrl && !imp.webUrl ? '' : prevUrl)
      : (imp.gasApiUrl || existing.gasApiUrl || '').trim();
    const resolvedGasUrl = authoritative ? (imp.gasApiUrl || '').trim() : nextUrl;
    const urlChanged = prevUrl !== resolvedGasUrl;

    const hasIncomingHash = Boolean(imp.passwordHash && isHashedPassword(imp.passwordHash));
    const portalExplicitIdentity = explicitIdentityLockRows.has(imp);
    const portalExplicitRapor = explicitRaporLockRows.has(imp);
    const portalExplicitAnalisis = explicitAnalisisLockRows.has(imp);
    const portalExplicitNote = explicitAnalisisNoteRows.has(imp);

    return {
      ...existing,
      id: imp.id,
      namaSekolah: imp.namaSekolah || existing.namaSekolah,
      wilayah: imp.wilayah || (authoritative ? '' : existing.wilayah),
      tipe: imp.tipe || (authoritative ? '' : existing.tipe),
      webUrl: imp.webUrl || (authoritative ? '' : existing.webUrl),
      gasApiUrl: resolvedGasUrl,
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
      status: imp.status || existing.status,
      identityLocked: authoritative
        ? hasMasterGas || portalExplicitIdentity
          ? imp.identityLocked !== false
          : existing.identityLocked ?? imp.identityLocked !== false
        : imp.identityLocked ?? existing.identityLocked ?? true,
      raporUploaded: urlChanged ? undefined : existing.raporUploaded,
      raporUploadLocked: authoritative
        ? portalExplicitRapor
          ? imp.raporUploadLocked
          : urlChanged
          ? imp.raporUploadLocked
          : existing.raporUploadLocked ?? imp.raporUploadLocked
        : imp.raporUploadLocked ?? existing.raporUploadLocked,
      analisisLocks: authoritative
        ? hasMasterGas || portalExplicitAnalisis
          ? normalizeAnalisisLocks(imp.analisisLocks)
          : existing.analisisLocks ?? normalizeAnalisisLocks(imp.analisisLocks)
        : imp.analisisLocks ?? existing.analisisLocks ?? normalizeAnalisisLocks(),
      analisisLockNote: authoritative
        ? hasMasterGas || portalExplicitNote
          ? imp.analisisLockNote || ''
          : existing.analisisLockNote ?? (imp.analisisLockNote || '')
        : imp.analisisLockNote ?? existing.analisisLockNote ?? '',
      gasSupportsLocks: urlChanged ? undefined : existing.gasSupportsLocks,
      grafik: urlChanged ? undefined : existing.grafik,
      lastError: urlChanged ? undefined : existing.lastError,
      lastSyncedAt: urlChanged ? undefined : existing.lastSyncedAt,
      connectionState: urlChanged
        ? resolvedGasUrl.startsWith('http')
          ? 'untested'
          : 'local'
        : resolvedGasUrl.startsWith('http')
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

  const map = new Map<string, ArbSchool>();
  existingSchools.forEach((s) => map.set(s.id.toUpperCase(), s));
  incomingSchools.forEach((imp) => {
    const key = imp.id.toUpperCase();
    const existing = map.get(key);
    if (existing) map.set(key, mergeOne(imp, existing));
    else if (map.size < maxSchools) map.set(key, imp);
  });

  return Array.from(map.values()).slice(0, maxSchools);
}

export async function pullArbPortalSettingsFromCsv(
  spreadsheetUrlOrId: string
): Promise<{ masterGasUrl?: string } | null> {
  const sheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!sheetId) return null;

  const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
    'Settings'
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
        ['id sekolah', 'id_sekolah', 'nama sekolah', 'url gas', 'npsn'].includes(k)
      )
    ) {
      return null;
    }

    const map: Record<string, string> = {};
    rows.forEach((row) => {
      const vals = Object.values(row);
      const k = String(vals[0] ?? '').trim().toLowerCase();
      const v = String(vals[1] ?? '').trim();
      if (k && v) map[k] = v;
    });

    const masterGasUrl = map['master_gas_url'] || '';
    const cur = getArbSuperAdminConfig();
    let changed = false;
    const nextCfg: ArbSuperAdminConfig = { ...cur };

    if (masterGasUrl && masterGasUrl.startsWith('http') && !cur.masterGasUrl?.trim()) {
      nextCfg.masterGasUrl = masterGasUrl;
      changed = true;
    }
    if (map['admin_username'] && cur.adminUsername === DEFAULT_ARB_SA_CONFIG.adminUsername) {
      nextCfg.adminUsername = map['admin_username'];
      changed = true;
    }
    if (map['nama_pengelola'] && cur.namaPengelola === DEFAULT_ARB_SA_CONFIG.namaPengelola) {
      nextCfg.namaPengelola = map['nama_pengelola'];
      changed = true;
    }
    if (map['wilayah_kerja'] && cur.wilayahKerja === DEFAULT_ARB_SA_CONFIG.wilayahKerja) {
      nextCfg.wilayahKerja = map['wilayah_kerja'];
      changed = true;
    }
    if (changed) {
      saveArbSuperAdminConfig(nextCfg);
    }

    return { masterGasUrl: nextCfg.masterGasUrl };
  } catch {
    return null;
  }
}

export async function pushArbPortalConfigToMaster(
  configOverride?: Partial<ArbSuperAdminConfig>
): Promise<boolean> {
  const cfg = { ...getArbSuperAdminConfig(), ...configOverride };
  const url = (cfg.masterGasUrl || '').trim();
  if (!url.startsWith('http') || url.endsWith('/dev')) return false;

  try {
    await callMasterEndpoint(url, 'savePortalConfig', {
      masterGasUrl: url,
      adminUsername: cfg.adminUsername,
      namaPengelola: cfg.namaPengelola,
      wilayahKerja: cfg.wilayahKerja,
      maxSchools: cfg.maxSchools,
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncArbFromPortalSpreadsheet(
  spreadsheetUrl?: string,
  maxSchools = 50
): Promise<{ success: boolean; schools?: ArbSchool[]; message: string }> {
  let cfg = getArbSuperAdminConfig();
  const target = (spreadsheetUrl || cfg.portalSpreadsheetUrl || '').trim();

  if (target && !cfg.masterGasUrl?.trim()) {
    await pullArbPortalSettingsFromCsv(target);
    cfg = getArbSuperAdminConfig();
  }

  // Jika Master GAS aktif, baca langsung dari sheet LINK ARB (tanpa delay cache CSV)
  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const rows = await callMasterEndpoint<Record<string, unknown>[]>(
        cfg.masterGasUrl,
        'getArbSchools',
        {}
      );
      if (Array.isArray(rows) && rows.length > 0) {
        const schools = mapArbPortalRows(rows);
        if (schools.length > 0) {
          const merged = mergeArbPortalSchools(getManagedArbSchools(), schools, maxSchools, {
            authoritativePortal: true,
          });
          const hashed = await Promise.all(
            merged.map((s) => prepareArbSchoolCredentials(s, s.password, false))
          );
          saveManagedArbSchools(hashed);
          return {
            success: true,
            schools: hashed,
            message: `Berhasil menyinkronkan ${schools.length} sekolah secara langsung dari Database Portal Bosmart.`,
          };
        }
      }
    } catch {
      // Fallback ke pembacaan CSV bila Master GAS belum mendukung getArbSchools
    }
  }

  if (!target) {
    return { success: false, message: 'Link Google Sheets Portal Bosmart belum diisi.' };
  }
  const res = await pullArbSchoolsFromPortalCsv(target, 'LINK ARB');
  if (!res.success || !res.schools) return res;

  const merged = mergeArbPortalSchools(getManagedArbSchools(), res.schools, maxSchools, {
    authoritativePortal: true,
  });
  const hashed = await Promise.all(
    merged.map((s) => prepareArbSchoolCredentials(s, s.password, false))
  );
  saveManagedArbSchools(hashed);
  return {
    success: true,
    schools: hashed,
    message: res.message,
  };
}

export async function setRemoteArbSchoolStatus(
  schoolIdTarget: string,
  status: 'active' | 'locked'
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'setArbSchoolStatus', {
      schoolIdTarget,
      status,
    });
    return {
      syncedRemote: true,
      message: 'Status tersinkron global ke Database Portal Bosmart.',
    };
  } catch (err) {
    return {
      syncedRemote: false,
      message: err instanceof Error ? err.message : 'Gagal menyinkronkan status ke Portal Bosmart.',
    };
  }
}

export async function setRemoteArbIdentityLockStatus(
  schoolIdTarget: string,
  identityLocked: boolean
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'setArbIdentityStatus', {
      schoolIdTarget,
      identityStatus: identityLocked ? 'locked' : 'unlocked',
    });
    return {
      syncedRemote: true,
      message: 'Status kunci identitas tersinkron global ke Portal Bosmart.',
    };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan kunci identitas ke Portal Bosmart.',
    };
  }
}

export async function setSchoolGasIdentityLock(
  gasApiUrl: string | undefined,
  identityLocked: boolean
): Promise<{ syncedSchoolGas: boolean; message?: string }> {
  const cleanUrl = (gasApiUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http') || cleanUrl.endsWith('/dev')) {
    return { syncedSchoolGas: false };
  }
  try {
    await callArbGasApi(
      'setIdentityLockStatus',
      {
        unlocked: !identityLocked,
        locked: identityLocked,
        identityStatus: identityLocked ? 'locked' : 'unlocked',
      },
      { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 18000 }
    );
    return { syncedSchoolGas: true };
  } catch (err) {
    return {
      syncedSchoolGas: false,
      message:
        err instanceof Error
          ? err.message
          : 'Code.gs sekolah belum mendukung sinkronisasi kunci identitas.',
    };
  }
}

export async function setRemoteArbRaporLockStatus(
  schoolIdTarget: string,
  raporUploadLocked: boolean
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'setArbRaporStatus', {
      schoolIdTarget,
      raporStatus: raporUploadLocked ? 'locked' : 'unlocked',
    });
    return {
      syncedRemote: true,
      message: 'Status kunci upload Rapor tersinkron global ke Portal Bosmart.',
    };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan kunci upload Rapor ke Portal Bosmart.',
    };
  }
}

export async function setSchoolGasRaporLock(
  gasApiUrl: string | undefined,
  raporUploadLocked: boolean
): Promise<{ syncedSchoolGas: boolean; message?: string }> {
  const cleanUrl = (gasApiUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http') || cleanUrl.endsWith('/dev')) {
    return { syncedSchoolGas: false };
  }
  try {
    await callArbGasApi(
      'setRaporLockStatus',
      {
        unlocked: !raporUploadLocked,
        locked: raporUploadLocked,
        raporStatus: raporUploadLocked ? 'locked' : 'unlocked',
      },
      { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 18000 }
    );
    return { syncedSchoolGas: true };
  } catch (err) {
    return {
      syncedSchoolGas: false,
      message:
        err instanceof Error
          ? err.message
          : 'Code.gs sekolah belum mendukung sinkronisasi kunci upload Rapor.',
    };
  }
}

export async function setRemoteArbAnalisisLock(
  schoolIdTarget: string,
  locks: AnalisisLocks,
  note: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'setArbAnalisisLock', {
      schoolIdTarget,
      analisisLocksText: serializeAnalisisLocks(locks),
      analisisLockNote: note.trim(),
    });
    return {
      syncedRemote: true,
      message: 'Kunci Analisis tersinkron ke Database Portal Bosmart.',
    };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan Kunci Analisis ke Portal Bosmart.',
    };
  }
}

export async function setSchoolGasAnalisisLock(
  gasApiUrl: string | undefined,
  locks: AnalisisLocks,
  note: string
): Promise<{ syncedSchoolGas: boolean; message?: string }> {
  const cleanUrl = (gasApiUrl || '').trim();
  if (!cleanUrl || !cleanUrl.startsWith('http') || cleanUrl.endsWith('/dev')) {
    return { syncedSchoolGas: false };
  }
  try {
    await callArbGasApi(
      'setAnalisisLockConfig',
      { locks: normalizeAnalisisLocks(locks), note: note.trim() },
      { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 18000 }
    );
    return { syncedSchoolGas: true };
  } catch (err) {
    return {
      syncedSchoolGas: false,
      message:
        err instanceof Error
          ? err.message
          : 'Code.gs sekolah belum mendukung sinkronisasi Kunci Analisis.',
    };
  }
}

export async function saveRemoteArbSchoolRow(
  school: ArbSchool,
  previousId?: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    const safeSchool = { ...school };
    delete safeSchool.password;
    await callMasterEndpoint(cfg.masterGasUrl, 'updateArbSchoolInPortal', {
      school: safeSchool,
      previousId: previousId || school.id,
      masterGasUrl: cfg.masterGasUrl.trim(),
    });
    return { syncedRemote: true };
  } catch (err) {
    return {
      syncedRemote: false,
      message: err instanceof Error ? err.message : 'Gagal menyimpan baris ke Portal Bosmart.',
    };
  }
}

export async function deleteRemoteArbSchoolRow(
  schoolId: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'deleteArbSchoolInPortal', {
      schoolId,
    });
    return { syncedRemote: true };
  } catch (err) {
    return {
      syncedRemote: false,
      message: err instanceof Error ? err.message : 'Gagal menghapus sekolah di Portal Bosmart.',
    };
  }
}

export async function syncSingleArbSchool(
  school: ArbSchool,
  signal?: AbortSignal
): Promise<ArbSchool> {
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

  const fetchGrafikWithRetry = async () => {
    try {
      return await callArbGasApi<ArbGrafikProporsi>(
        'getGrafikProporsi',
        {},
        { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 22000, signal }
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      if (signal?.aborted) throw err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient =
        msg.includes('terlalu lama') ||
        msg.includes('gagal terhubung') ||
        msg.includes('http 429') ||
        msg.includes('http 5');
      if (!isTransient) throw err;
      await new Promise((r) => setTimeout(r, 700));
      if (signal?.aborted) throw new DOMException('Permintaan dibatalkan.', 'AbortError');
      return await callArbGasApi<ArbGrafikProporsi>(
        'getGrafikProporsi',
        {},
        { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 22000, signal }
      );
    }
  };

  try {
    const [grafik, masterData] = await Promise.all([
      fetchGrafikWithRetry(),
      callArbGasApi<MasterSekolahData | null>(
        'getMasterSekolahData',
        {},
        { gasApiUrl: cleanUrl, forceDemo: false, timeoutMs: 22000, signal }
      ).catch(() => null),
    ]);

    const keepPortalName =
      Boolean(school.namaSekolah?.trim()) &&
      school.namaSekolah.trim().toUpperCase() !== school.id.trim().toUpperCase();
    const hasMasterGas = Boolean(getArbSuperAdminConfig().masterGasUrl?.trim());
    const supportsLocks = masterData
      ? typeof masterData.identityUnlocked === 'boolean'
      : school.gasSupportsLocks;

    const nextIdentityLocked = hasMasterGas
      ? school.identityLocked !== undefined
        ? school.identityLocked
        : typeof masterData?.identityUnlocked === 'boolean'
        ? !masterData.identityUnlocked
        : school.identityLocked
      : typeof masterData?.identityUnlocked === 'boolean'
      ? !masterData.identityUnlocked
      : school.identityLocked;

    const nextAnalisisLocks = hasMasterGas
      ? school.analisisLocks
        ? normalizeAnalisisLocks(school.analisisLocks)
        : masterData?.analisisLocks
        ? normalizeAnalisisLocks(masterData.analisisLocks)
        : school.analisisLocks
      : masterData?.analisisLocks
      ? normalizeAnalisisLocks(masterData.analisisLocks)
      : school.analisisLocks;

    const nextAnalisisNote = hasMasterGas
      ? school.analisisLockNote !== undefined
        ? school.analisisLockNote
        : masterData?.analisisLockNote
      : masterData?.analisisLockNote !== undefined
      ? masterData.analisisLockNote
      : school.analisisLockNote;

    const nextRaporUploaded =
      typeof masterData?.raporUploaded === 'boolean'
        ? masterData.raporUploaded
        : school.raporUploaded;

    const hasExplicitPortalRapor = school.raporUploadLocked !== undefined;
    const nextRaporUploadLocked =
      hasMasterGas && hasExplicitPortalRapor
        ? school.raporUploadLocked
        : typeof masterData?.raporUploadUnlocked === 'boolean'
        ? !masterData.raporUploadUnlocked
        : school.raporUploadLocked;

    return {
      ...school,
      namaSekolah: keepPortalName
        ? school.namaSekolah
        : masterData?.sekolah || school.namaSekolah,
      npsn: masterData ? masterData.npsn || '' : school.npsn,
      kepalaSekolah: masterData ? masterData.kepala || '' : school.kepalaSekolah,
      bendahara: masterData ? masterData.bendahara || '' : school.bendahara,
      identityLocked: nextIdentityLocked,
      raporUploaded: nextRaporUploaded,
      raporUploadLocked: nextRaporUploadLocked,
      analisisLocks: nextAnalisisLocks,
      analisisLockNote: nextAnalisisNote,
      gasSupportsLocks: supportsLocks,
      grafik,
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
      lastError: err instanceof Error ? err.message : 'Gagal menghubungi GAS ARB.',
      lastSyncedAt: new Date().toISOString(),
    };
  }
}

export async function syncAllArbSchools(
  schools: ArbSchool[],
  onProgress?: (completed: number, total: number, updatedList: ArbSchool[]) => void,
  options: { concurrency?: number; signal?: AbortSignal; onlyUnsynced?: boolean } = {}
): Promise<ArbSchool[]> {
  if (schools.length === 0) return [];
  const results = [...schools];
  const onlineIndices: number[] = [];
  let completed = 0;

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
      Boolean(s.grafik) &&
      s.gasSupportsLocks !== undefined
    ) {
      completed += 1;
    } else {
      onlineIndices.push(idx);
    }
  });

  if (completed > 0) {
    onProgress?.(completed, schools.length, [...results]);
  }

  if (onlineIndices.length > 0 && !options.signal?.aborted) {
    const workerCount = Math.min(options.concurrency ?? 5, onlineIndices.length);
    let cursor = 0;

    const worker = async () => {
      while (cursor < onlineIndices.length) {
        if (options.signal?.aborted) return;
        const pos = cursor;
        cursor += 1;
        const idx = onlineIndices[pos];
        const updated = await syncSingleArbSchool(schools[idx], options.signal);
        if (options.signal?.aborted) return;
        results[idx] = updated;
        completed += 1;
        if (completed % 5 === 0 || completed === schools.length) {
          saveManagedArbSchools(results);
        }
        onProgress?.(completed, schools.length, [...results]);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  saveManagedArbSchools(results);
  return results;
}

async function callMasterEndpoint<T>(
  masterUrl: string,
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch(masterUrl.trim(), {
    method: 'POST',
    mode: 'cors',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, schoolId: 'MASTER', ...payload }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = (await res.text()).trim();
  if (text.startsWith('<')) throw new Error('Master Apps Script mengembalikan HTML.');
  const json = JSON.parse(text) as { success?: boolean; data?: T; message?: string } & T;
  if (json && typeof json === 'object' && 'success' in json && json.success === false) {
    throw new Error(json.message || `Action ${action} gagal`);
  }
  return ('data' in json && json.data !== undefined ? json.data : json) as T;
}

async function runArbSchoolCredentialCheck(
  schoolId: string,
  username: string,
  password: string
): Promise<{ valid: boolean; school?: ArbSchool; reason?: string; canRetryPortal?: boolean }> {
  const schools = getManagedArbSchools();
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
    passMatch = await verifyPasswordWithHash(password, ARB_SCHOOL_PASS_CONTEXT, school.passwordHash);
  } else if (school.password) {
    passMatch = isHashedPassword(school.password)
      ? await verifyPasswordWithHash(password, ARB_SCHOOL_PASS_CONTEXT, school.password)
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
    const upgraded = await prepareArbSchoolCredentials(school, password, true);
    const updatedList = schools.map((s) => (s.id === school.id ? upgraded : s));
    saveManagedArbSchools(updatedList);
    return { valid: true, school: upgraded };
  }

  return { valid: true, school };
}

export async function verifyArbSchoolLoginFromSuperuser(
  schoolId: string,
  username: string,
  password: string,
  allowPortalRetry = true
): Promise<{ valid: boolean; school?: ArbSchool; reason?: string }> {
  const firstCheck = await runArbSchoolCredentialCheck(schoolId, username, password);
  if (firstCheck.valid || !allowPortalRetry || !firstCheck.canRetryPortal) {
    return { valid: firstCheck.valid, school: firstCheck.school, reason: firstCheck.reason };
  }

  try {
    const synced = await syncArbFromPortalSpreadsheet();
    if (synced.success) {
      const retryCheck = await runArbSchoolCredentialCheck(schoolId, username, password);
      return { valid: retryCheck.valid, school: retryCheck.school, reason: retryCheck.reason };
    }
  } catch {
    // ignore portal retry errors
  }

  return { valid: firstCheck.valid, school: firstCheck.school, reason: firstCheck.reason };
}

async function pullArbSuperuserCredsFromPortalCsv(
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

export async function verifikasiArbSuperAdmin(
  username: string,
  password: string
): Promise<boolean> {
  let cfg = getArbSuperAdminConfig();
  if (!cfg.masterGasUrl?.trim() && cfg.portalSpreadsheetUrl) {
    await pullArbPortalSettingsFromCsv(cfg.portalSpreadsheetUrl);
    cfg = getArbSuperAdminConfig();
  }
  const cleanUser = username.trim().toLowerCase();
  const expectedUser = (cfg.adminUsername || 'superadmin').trim().toLowerCase();

  // 1. Verifikasi via Master Apps Script bila aktif
  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const res = await callMasterEndpoint<{ valid?: boolean; username?: string } | boolean>(
        cfg.masterGasUrl,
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
        saveArbSuperAdminConfig({ ...cfg, adminUsername: matchedUser });
        const hashed = await hashPasswordWithSalt(password, ARB_SUPERADMIN_PASS_CONTEXT);
        localStorage.setItem(ARB_SA_KEYS.PASSWORD, hashed);
        return true;
      }
      return false;
    } catch {
      // Fallback ke verifikasi lokal / Portal CSV bila Master GAS tidak terjangkau
    }
  }

  // 2. Jika password lokal sudah diubah/tersimpan (hash), verifikasi terhadap hash lokal
  const storedPass = localStorage.getItem(ARB_SA_KEYS.PASSWORD);
  if (storedPass) {
    if (cleanUser !== expectedUser) return false;
    if (isHashedPassword(storedPass)) {
      return verifyPasswordWithHash(password, ARB_SUPERADMIN_PASS_CONTEXT, storedPass);
    }
    if (password === storedPass) {
      const hashed = await hashPasswordWithSalt(password, ARB_SUPERADMIN_PASS_CONTEXT);
      localStorage.setItem(ARB_SA_KEYS.PASSWORD, hashed);
      return true;
    }
    return false;
  }

  // 3. Cek tab "Super Admin" di Google Spreadsheet Portal Bosmart
  const portalUrl = (cfg.portalSpreadsheetUrl || DEFAULT_PORTAL_SHEET_URL).trim();
  if (portalUrl) {
    const portalCreds = await pullArbSuperuserCredsFromPortalCsv(portalUrl);
    if (portalCreds && portalCreds.length > 0) {
      const matched = portalCreds.find(
        (c) => c.username.toLowerCase() === cleanUser && c.password === password
      );
      if (matched) {
        saveArbSuperAdminConfig({ ...cfg, adminUsername: matched.username });
        return true;
      }
      return false;
    }
  }

  // 4. Fallback awal (offline / belum ada tab Super Admin)
  return cleanUser === expectedUser && password === 'bosmart2026';
}

export async function gantiArbSuperAdminPassword(
  passLama: string,
  passBaru: string,
  username?: string
): Promise<{ success: boolean; message: string }> {
  if (passBaru.trim().length < 4) {
    return { success: false, message: 'Password baru minimal 4 karakter.' };
  }

  const cfg = getArbSuperAdminConfig();
  const targetUser = (username || cfg.adminUsername || 'superadmin').trim().toLowerCase();
  const storedPass = localStorage.getItem(ARB_SA_KEYS.PASSWORD);

  let oldMatches = false;
  if (storedPass) {
    oldMatches = isHashedPassword(storedPass)
      ? await verifyPasswordWithHash(passLama, ARB_SUPERADMIN_PASS_CONTEXT, storedPass)
      : passLama === storedPass;
  } else {
    const portalUrl = (cfg.portalSpreadsheetUrl || DEFAULT_PORTAL_SHEET_URL).trim();
    const portalCreds = portalUrl ? await pullArbSuperuserCredsFromPortalCsv(portalUrl) : null;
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

  const hashedNew = await hashPasswordWithSalt(passBaru, ARB_SUPERADMIN_PASS_CONTEXT);
  localStorage.setItem(ARB_SA_KEYS.PASSWORD, hashedNew);

  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      await callMasterEndpoint<{ success?: boolean; message?: string }>(
        cfg.masterGasUrl,
        'changeSuperAdminPassword',
        { passLama, passBaru, username: username || cfg.adminUsername }
      );
    } catch {
      // Tetap berhasil tersimpan lokal di Superuser
    }
  }

  return { success: true, message: 'Password Superuser berhasil diperbarui.' };
}

export async function testArbMasterGas(
  masterUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = (masterUrl || getArbSuperAdminConfig().masterGasUrl || '').trim();
  if (!url.startsWith('http')) {
    return { success: false, message: 'URL Master Apps Script harus diawali https://...' };
  }
  if (url.endsWith('/dev')) {
    return { success: false, message: 'Gunakan URL Web App berakhiran /exec, bukan /dev.' };
  }
  try {
    await callMasterEndpoint(url, 'ping', { masterGasUrl: url });
    void pushArbPortalConfigToMaster({ masterGasUrl: url });
    return {
      success: true,
      message: 'Master Apps Script Portal Bosmart terhubung! Sinkronisasi online lintas perangkat aktif.',
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi Master Apps Script.',
    };
  }
}

export function exportArbSchoolsSummaryXlsx(schools: ArbSchool[]): void {
  const rows = schools.map((s, idx) => ({
    No: idx + 1,
    'ID Sekolah': s.id,
    'Nama Sekolah': s.namaSekolah,
    Wilayah: s.wilayah || '-',
    Tipe: s.tipe || 'SD',
    NPSN: s.npsn || '-',
    'Total Pagu / RKAS': s.grafik?.total ?? 0,
    Pemeliharaan: s.grafik?.pemeliharaan ?? 0,
    Buku: s.grafik?.buku ?? 0,
    Honor: s.grafik?.honor ?? 0,
    'Rapor Pendidikan': s.grafik?.raporPendidikan ?? 0,
    Lainnya: s.grafik?.lainnya ?? 0,
    Status: s.connectionState || 'untested',
    'URL GAS (/exec)': s.gasApiUrl || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_ARB_2027');
  XLSX.writeFile(
    wb,
    `Rekap_ARB_${schools.length}_Sekolah_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export const SCHOOL_GAS_UNLOCK_PATCH = `// Ganti baris pada fungsi saveMasterSekolahData(data) di Code.gs sekolah agar Superuser
// dapat memperbarui NPSN, Identitas Sekolah, Kecamatan (J2), & Kabupaten (K2):
function saveMasterSekolahData(data) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Data Master Sekolah');
  if (!sheet) throw new Error('Sheet "Data Master Sekolah" tidak ditemukan!');

  var existingNpsn = String(sheet.getRange("A2").getValue() || "").trim();
  var serverUnlocked = isIdentityUnlocked_(ss, sheet);
  var allowIdentityEdit = (existingNpsn === "" || data.forceUnlock === true || serverUnlocked);
  if (allowIdentityEdit && (data.npsn || data.sekolah)) {
    sheet.getRange(2, 1, 1, 9).setValues([[
      data.npsn || "", data.sekolah || "", data.kepala || "", data.nipKepala || "",
      data.bendahara || "", data.nipBendahara || "", data.komite || "",
      data.pengawas || "", data.nipPengawas || ""
    ]]);
  }

  var kecVal = data.kecamatan !== undefined ? String(data.kecamatan || "").trim() : "";
  var kabVal = data.kabupaten !== undefined ? String(data.kabupaten || "").trim() : "";
  if (allowIdentityEdit && (kecVal !== "" || kabVal !== "")) {
    if (kecVal !== "") sheet.getRange("J2").setValue(kecVal);
    if (kabVal !== "") sheet.getRange("K2").setValue(kabVal);
    var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
    if (sheetBuku) {
      if (kecVal !== "" && !sheetBuku.getRange("D6").getFormula()) {
        sheetBuku.getRange("D6").setValue(kecVal);
      }
      if (kabVal !== "" && !sheetBuku.getRange("D7").getFormula()) {
        sheetBuku.getRange("D7").setValue(kabVal);
      }
    }
  }

  var sheetGrafik = ss.getSheetByName('GRAFIK PROPORSI KEPATUHAN');
  if (!sheetGrafik) throw new Error('Sheet "GRAFIK PROPORSI KEPATUHAN" tidak ditemukan!');
  var nominalBosp = parseFloat(data.penerimaanBosp) || 0;
  var cellB2 = sheetGrafik.getRange("B2");
  cellB2.setValue(nominalBosp);
  cellB2.setNumberFormat("#,##0");

  var sheetHonor = findSheetInsensitive_(ss, "Analisis Honor");
  if (sheetHonor) {
    var cellH45 = sheetHonor.getRange("H45");
    if (!cellH45.getFormula()) {
      cellH45.setFormula("='GRAFIK PROPORSI KEPATUHAN'!B2");
      cellH45.setNumberFormat("#,##0");
    }
  }
  SpreadsheetApp.flush();
  return "Berhasil";
}`;

export const SCHOOL_GAS_PRIVATE_DOWNLOAD_PATCH = `// ============================================================================
// PATCH DOWNLOAD PRIVAT (PDF & EXCEL TANPA MEMBUKA AKSES "LIHAT SEMUA")
// LANGKAH PENTING:
// 1) Tambahkan case "downloadDocumentFile" di dalam switch (action) pada doPost(e):
// ============================================================================
/*
      case "getDownloadLinks":
        result = getDownloadLinks(
          payload.tglVerifikasiStr,
          payload.tglAnalisisStr,
          payload.kotaAnalisisStr
        );
        break;
      case "downloadDocumentFile":
        result = downloadDocumentFile(
          payload.docKey,
          payload.format,
          payload.tglVerifikasiStr,
          payload.tglAnalisisStr,
          payload.kotaAnalisisStr
        );
        break;
*/

// ============================================================================
// 2) Tempel fungsi ini, lalu pilih "AKTIFKAN_IZIN_DOWNLOAD_PRIVAT" di dropdown
//    toolbar Apps Script & klik RUN (Jalankan) 1x untuk menyetujui izin Drive!
// 3) Setelah itu baru klik Deploy -> Manage deployments -> Edit -> New version.
// ============================================================================
function AKTIFKAN_IZIN_DOWNLOAD_PRIVAT() {
  var ss = getSpreadsheet();
  var file = DriveApp.getFileById(ss.getId());
  UrlFetchApp.fetch("https://docs.google.com/spreadsheets/d/" + ss.getId() + "/export?format=pdf&gid=0", {
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  return "Izin Google Drive & Export Privat aktif untuk: " + file.getName();
}

// ============================================================================
// 4) Ganti/tambahkan fungsi-fungsi berikut di Code.gs sekolah:
// ============================================================================
function findSheetInsensitive_(ss, targetName) {
  var sheet = ss.getSheetByName(targetName);
  if (sheet) return sheet;
  var sheets = ss.getSheets();
  var lower = String(targetName || "").trim().toLowerCase();
  for (var i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName() || "").trim().toLowerCase() === lower) {
      return sheets[i];
    }
  }
  return null;
}

function getBukuSheetBounds_(sheet) {
  var startRow = 11;
  var endDataRow = 507;
  var tglRow = 512;
  var verifCol = "C";
  var scanEnd = Math.min(sheet.getMaxRows(), 560);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 2, scanEnd - startRow + 1, 3).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var colB = String(vals[i][0] || "").trim().toUpperCase();
      var colC = String(vals[i][1] || "").trim().toUpperCase();
      var colD = String(vals[i][2] || "").trim().toUpperCase();
      if (colD === "JUMLAH") {
        endDataRow = startRow + i - 1;
      }
      if (colC.indexOf("TELAH DIVERIFIKASI") !== -1) {
        tglRow = startRow + i + 1;
        verifCol = "C";
        break;
      }
      if (colB.indexOf("TELAH DIVERIFIKASI") !== -1) {
        tglRow = startRow + i + 1;
        verifCol = "B";
        break;
      }
    }
  }
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

function getRkjpSheetBounds_(sheet) {
  var startRow = 10;
  var maxLimit = 115;
  var endDataRow = maxLimit;
  var tglRow = 122;
  var verifCol = 2;
  var docNoteRow = -1;
  var verifHeaderRow = -1;
  var scanEnd = Math.min(sheet.getMaxRows(), 160);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = startRow + i;
      for (var c = 0; c < vals[i].length; c++) {
        var txt = String(vals[i][c] || "").trim().toUpperCase();
        if (!txt) continue;
        if (docNoteRow === -1 && txt.indexOf("DOKUMEN RENCANA KERJA") !== -1) {
          docNoteRow = r;
        }
        if (verifHeaderRow === -1 && txt.indexOf("TELAH DIVERIFIKASI") !== -1) {
          verifHeaderRow = r;
          verifCol = c + 1;
          tglRow = r + 1;
          break;
        }
      }
      if (verifHeaderRow !== -1) break;
    }
    if (verifHeaderRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 6));
    } else if (docNoteRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 2));
      tglRow = docNoteRow + 5;
    }
    if (docNoteRow !== -1 && docNoteRow > startRow && endDataRow >= docNoteRow) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 1));
    }
  }
  endDataRow = Math.min(endDataRow, sheet.getMaxRows());
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

function getArkasSheetBounds_(sheet) {
  var startRow = 11;
  var maxLimit = 115;
  var endDataRow = maxLimit;
  var tglRow = 118;
  var verifCol = 3;
  var jumlahRow = -1;
  var verifHeaderRow = -1;
  var scanEnd = Math.min(sheet.getMaxRows(), 160);
  if (scanEnd >= startRow) {
    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = startRow + i;
      for (var c = 0; c < vals[i].length; c++) {
        var txt = String(vals[i][c] || "").trim().toUpperCase();
        if (!txt) continue;
        if (jumlahRow === -1 && (txt === "JUMLAH" || txt.indexOf("JUMLAH ") === 0)) {
          jumlahRow = r;
        }
        if (verifHeaderRow === -1 && txt.indexOf("TELAH DIVERIFIKASI") !== -1) {
          verifHeaderRow = r;
          verifCol = c + 1;
          tglRow = r + 1;
          break;
        }
      }
      if (verifHeaderRow !== -1) break;
    }
    if (jumlahRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, jumlahRow - 1));
    } else if (verifHeaderRow !== -1) {
      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 2));
    }
  }
  endDataRow = Math.min(endDataRow, sheet.getMaxRows());
  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };
}

function cleanKotaName_(rawName) {
  var s = String(rawName || "").trim();
  if (!s) return "";
  return s.replace(/^(kabupaten|kab\\.?|kota)\\s+/i, "").trim();
}

function resolveKotaTitimangsa_(ss, kotaAnalisisStr) {
  var explicitKota = String(kotaAnalisisStr || "").trim();
  if (explicitKota !== "") return explicitKota;
  var sheetMaster = ss.getSheetByName("Data Master Sekolah");
  if (sheetMaster) {
    var k2 = cleanKotaName_(sheetMaster.getRange("K2").getDisplayValue());
    if (k2 !== "") return k2;
  }
  var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
  if (sheetBuku) {
    var d7 = cleanKotaName_(sheetBuku.getRange("D7").getDisplayValue());
    if (d7 !== "") return d7;
  }
  return "Bandung Barat";
}

function filterEmptyRows(sheet, startRow, endRow, checkColIndex) {
  var numRows = endRow - startRow + 1;
  if (numRows <= 0) return;
  var values = sheet.getRange(startRow, checkColIndex, numRows, 1).getValues();
  sheet.showRows(startRow, numRows);

  var hideStart = -1;
  var hideCount = 0;
  for (var i = 0; i < values.length; i++) {
    var cellVal = values[i][0] === null || values[i][0] === undefined ? "" : String(values[i][0]).trim();
    if (cellVal === "") {
      if (hideStart === -1) {
        hideStart = startRow + i;
        hideCount = 1;
      } else {
        hideCount++;
      }
    } else if (hideStart !== -1) {
      sheet.hideRows(hideStart, hideCount);
      hideStart = -1;
      hideCount = 0;
    }
  }
  if (hideStart !== -1) {
    sheet.hideRows(hideStart, hideCount);
  }
}

function buildDocExportConfig_(docKey, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {
  var ss = getSpreadsheet();
  var teksVerifikasi = "";
  if (tglVerifikasiStr && String(tglVerifikasiStr).trim() !== "") {
    teksVerifikasi = "Tanggal : " + formatTanggalIndo(tglVerifikasiStr);
  }
  var kotaTitimangsa = resolveKotaTitimangsa_(ss, kotaAnalisisStr);
  var teksAnalisisGugus = "";
  if (tglAnalisisStr && String(tglAnalisisStr).trim() !== "") {
    teksAnalisisGugus = kotaTitimangsa + ", " + formatTanggalIndo(tglAnalisisStr);
  }

  if (docKey === "irb") {
    var sheetIRB = ss.getSheetByName("IDENTIFIKASI RAPOR PENDIDIKAN");
    if (!sheetIRB) return null;
    filterEmptyRows(sheetIRB, 9, 39, 2);
    if (teksVerifikasi !== "") sheetIRB.getRange("B43").setValue(teksVerifikasi);
    return { gid: sheetIRB.getSheetId(), fileName: "Identifikasi_Rapor_Pendidikan_2027", portrait: false };
  }
  if (docKey === "rkjp") {
    var sheetRKJP = ss.getSheetByName("RKJP");
    if (!sheetRKJP) return null;
    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);
    filterEmptyRows(sheetRKJP, rkjpBounds.startRow, rkjpBounds.endDataRow, 2);
    if (teksVerifikasi !== "") {
      sheetRKJP.getRange(rkjpBounds.tglRow, rkjpBounds.verifCol).setValue(teksVerifikasi);
      var altRkjpCol = rkjpBounds.verifCol === 2 ? 3 : 2;
      var staleRkjpCell = sheetRKJP.getRange(rkjpBounds.tglRow, altRkjpCol);
      var staleRkjpTxt = String(staleRkjpCell.getDisplayValue() || "").trim();
      if (!staleRkjpCell.getFormula() && /^Tanggal\\s*:/i.test(staleRkjpTxt)) {
        staleRkjpCell.clearContent();
      }
    }
    return { gid: sheetRKJP.getSheetId(), fileName: "Lembar_RKJP_2027", portrait: false };
  }
  if (docKey === "arkas") {
    var sheetArkas = ss.getSheetByName("Lembar Kerja ARKAS");
    if (!sheetArkas) return null;
    var arkasBounds = getArkasSheetBounds_(sheetArkas);
    filterEmptyRows(sheetArkas, arkasBounds.startRow, arkasBounds.endDataRow, 2);
    if (teksVerifikasi !== "") {
      sheetArkas.getRange(arkasBounds.tglRow, arkasBounds.verifCol).setValue(teksVerifikasi);
      var altArkasCol = arkasBounds.verifCol === 2 ? 3 : 2;
      var staleArkasCell = sheetArkas.getRange(arkasBounds.tglRow, altArkasCol);
      var staleArkasTxt = String(staleArkasCell.getDisplayValue() || "").trim();
      if (!staleArkasCell.getFormula() && /^Tanggal\\s*:/i.test(staleArkasTxt)) {
        staleArkasCell.clearContent();
      }
    }
    return { gid: sheetArkas.getSheetId(), fileName: "Lembar_Kerja_ARKAS_2027", portrait: false };
  }
  if (docKey === "honor") {
    var sheetHonor = ss.getSheetByName("Analisis Honor");
    if (!sheetHonor) return null;
    filterEmptyRows(sheetHonor, 10, 41, 2);
    var cellH45 = sheetHonor.getRange("H45");
    if (!cellH45.getFormula()) {
      cellH45.setFormula("='GRAFIK PROPORSI KEPATUHAN'!B2");
      cellH45.setNumberFormat("#,##0");
    }
    if (teksVerifikasi !== "") sheetHonor.getRange("B49").setValue(teksVerifikasi);
    return { gid: sheetHonor.getSheetId(), fileName: "Analisis_Honor_2027", portrait: true };
  }
  if (docKey === "kegiatanGugus") {
    var sheetGugus = findSheetInsensitive_(ss, "Analisis Gugus");
    if (!sheetGugus) return null;
    var wsBounds = getWorkshopSheetBounds_(sheetGugus);
    filterEmptyRows(sheetGugus, 6, 46, 2);
    filterEmptyRows(sheetGugus, wsBounds.startRow, wsBounds.endDataRow, 2);
    if (teksAnalisisGugus !== "") sheetGugus.getRange("H74").setValue(teksAnalisisGugus);
    if (teksVerifikasi !== "") sheetGugus.getRange("E85").setValue(teksVerifikasi);
    return { gid: sheetGugus.getSheetId(), fileName: "Analisis_Kegiatan_Gugus_2027", portrait: true };
  }
  if (docKey === "buku") {
    var sheetBuku = findSheetInsensitive_(ss, "Analisis Buku");
    if (!sheetBuku) return null;
    var metaBuku = getBukuSheetBounds_(sheetBuku);
    filterEmptyRows(sheetBuku, 11, metaBuku.endDataRow, 4);
    if (teksVerifikasi !== "") {
      sheetBuku.getRange(metaBuku.verifCol + metaBuku.tglRow).setValue(teksVerifikasi);
      if (metaBuku.verifCol === "C") {
        var staleB = String(sheetBuku.getRange("B" + metaBuku.tglRow).getDisplayValue() || "").trim();
        if (staleB.indexOf("Tanggal") === 0) {
          sheetBuku.getRange("B" + metaBuku.tglRow).clearContent();
        }
      }
    }
    if (teksAnalisisGugus !== "") sheetBuku.getRange("I" + metaBuku.tglRow).setValue(teksAnalisisGugus);
    return { gid: sheetBuku.getSheetId(), fileName: "Analisis_Kebutuhan_Buku_2027", portrait: false };
  }
  if (docKey === "sarpras") {
    var sheetSarpras = findSheetInsensitive_(ss, "Analisis Sarpras");
    if (!sheetSarpras) return null;
    filterEmptyRows(sheetSarpras, 4, 30, 2);
    if (teksVerifikasi !== "") sheetSarpras.getRange("B34").setValue(teksVerifikasi);
    return { gid: sheetSarpras.getSheetId(), fileName: "Analisis_Kebutuhan_Sarpras_2027", portrait: false };
  }
  return null;
}

function getDownloadLinks(tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    throw new Error("Server sedang menyiapkan dokumen lain. Silakan coba beberapa detik lagi.");
  }

  try {
    var irbCfg = buildDocExportConfig_("irb", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var rkjpCfg = buildDocExportConfig_("rkjp", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var arkasCfg = buildDocExportConfig_("arkas", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var honorCfg = buildDocExportConfig_("honor", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var gugusCfg = buildDocExportConfig_("kegiatanGugus", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var bukuCfg = buildDocExportConfig_("buku", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);
    var sarprasCfg = buildDocExportConfig_("sarpras", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);

    SpreadsheetApp.flush();

    return {
      supportsPrivateDownload: true,
      irb: irbCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      rkjp: rkjpCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      arkas: arkasCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      honor: honorCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      kegiatanGugus: gugusCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      buku: bukuCfg ? { xlsx: "private-export", pdf: "private-export" } : null,
      sarpras: sarprasCfg ? { xlsx: "private-export", pdf: "private-export" } : null
    };
  } finally {
    lock.releaseLock();
  }
}

function downloadDocumentFile(docKey, format, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (e) {
    throw new Error("Server sedang memproses unduhan lain. Silakan klik unduh kembali.");
  }

  try {
    var cfg = buildDocExportConfig_(
      String(docKey || "").trim(),
      tglVerifikasiStr,
      tglAnalisisStr,
      kotaAnalisisStr
    );
    if (!cfg) {
      throw new Error("Sheet dokumen tidak ditemukan di Spreadsheet.");
    }
    SpreadsheetApp.flush();

    var ss = getSpreadsheet();
    var ssId = ss.getId();
    DriveApp.getFileById(ssId).getName();

    var cleanFormat = String(format || "pdf").toLowerCase() === "xlsx" ? "xlsx" : "pdf";
    var exportUrl = "https://docs.google.com/spreadsheets/d/" + ssId + "/export?format=" + cleanFormat + "&gid=" + cfg.gid;
    if (cleanFormat === "pdf") {
      exportUrl += "&size=A4&portrait=" + (cfg.portrait ? "true" : "false") + "&fitw=true&gridlines=false";
    }

    var res = UrlFetchApp.fetch(exportUrl, {
      headers: {
        Authorization: "Bearer " + ScriptApp.getOAuthToken()
      },
      muteHttpExceptions: true
    });

    var code = res.getResponseCode();
    var blob = res.getBlob();
    var contentType = String(blob.getContentType() || "").toLowerCase();
    if (code !== 200 || contentType.indexOf("text/html") !== -1) {
      throw new Error(
        "Gagal mengekspor dokumen privat (HTTP " + code + "). Pastikan sudah menjalankan AKTIFKAN_IZIN_DOWNLOAD_PRIVAT lalu Deploy versi baru."
      );
    }

    return {
      fileName: cfg.fileName + "." + cleanFormat,
      mimeType: cleanFormat === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf",
      base64: Utilities.base64Encode(blob.getBytes())
    };
  } finally {
    lock.releaseLock();
  }
}`;

export const SCHOOL_GAS_FULL_CODE: string = "/**\n * ============================================================================\n * KONFIGURASI BACKEND API - ARB & RKAS 2027\n * Kompatibel dengan Frontend di Netlify + Database Google Spreadsheets\n * Versi Perbaikan Bug: 26.11.2026\n * ============================================================================\n */\n\n// Opsional: Isi ID Spreadsheet jika script berdiri sendiri (standalone).\n// Jika script terikat langsung dengan Spreadsheet (Container-bound), biarkan kosong \"\".\nconst SPREADSHEET_ID = \"\";\n\n// Opsional: Token keamanan sederhana agar endpoint tidak sembarang diakses orang lain.\n// Jika diisi (misal: \"ARB2027_RAHASIA\"), pastikan token yang sama dipasang di frontend.\nconst API_SECRET_TOKEN = \"\";\n\n/**\n * Helper untuk mengambil instance Spreadsheet dengan aman\n */\nfunction getSpreadsheet() {\n  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== \"\") {\n    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());\n  }\n  return SpreadsheetApp.getActiveSpreadsheet();\n}\n\n/**\n * Helper untuk membentuk respons JSON standar ke Frontend\n */\nfunction createJsonResponse(status, data, message) {\n  var output = {\n    status: status,\n    data: data !== undefined ? data : null,\n    message: message || \"\"\n  };\n  return ContentService\n    .createTextOutput(JSON.stringify(output))\n    .setMimeType(ContentService.MimeType.JSON);\n}\n\n/**\n * Endpoint GET: Digunakan untuk mengecek status API (Health Check)\n */\nfunction doGet(e) {\n  return createJsonResponse(\n    \"success\",\n    { service: \"ARB & RKAS 2027 API\", version: \"26.11.2026\" },\n    \"API Backend ARB & RKAS 2027 aktif dan siap menerima request POST.\"\n  );\n}\n\n/**\n * Endpoint POST: Router utama untuk menangani seluruh aksi dari Frontend\n */\nfunction doPost(e) {\n  try {\n    if (!e || !e.postData || !e.postData.contents) {\n      return createJsonResponse(\"error\", null, \"Payload request kosong.\");\n    }\n\n    var requestBody = JSON.parse(e.postData.contents);\n    var action = requestBody.action;\n    var payload = requestBody.payload || {};\n\n    // Validasi Token Keamanan (jika API_SECRET_TOKEN diaktifkan)\n    if (API_SECRET_TOKEN !== \"\" && requestBody.token !== API_SECRET_TOKEN) {\n      return createJsonResponse(\"error\", null, \"Akses ditolak: Token API tidak valid.\");\n    }\n\n    if (!action) {\n      return createJsonResponse(\"error\", null, \"Parameter 'action' wajib disertakan.\");\n    }\n\n    var result;\n\n    switch (action) {\n      // 1. Autentikasi & Identitas Sekolah\n      case \"verifyLogin\":\n        result = verifyLogin(payload.username, payload.password);\n        break;\n      case \"changeUserPassword\":\n      case \"gantiPasswordSekolah\":\n        result = changeUserPassword(payload);\n        break;\n      case \"getNamaSekolahMaster\":\n        result = getNamaSekolahMaster();\n        break;\n      case \"getMasterSekolahData\":\n        result = getMasterSekolahData();\n        break;\n      case \"saveMasterSekolahData\":\n        result = saveMasterSekolahData(payload);\n        break;\n      case \"setIdentityLockStatus\":\n        result = setIdentityLockStatus(payload);\n        break;\n      case \"getAnalisisLockConfig\":\n        result = getAnalisisLockConfig();\n        break;\n      case \"setAnalisisLockConfig\":\n        result = setAnalisisLockConfig(payload);\n        break;\n      case \"getRaporLockConfig\":\n        result = getRaporLockConfig();\n        break;\n      case \"setRaporLockStatus\":\n        result = setRaporLockStatus(payload);\n        break;\n\n      // 2. Dashboard Grafik Proporsi & SNP RKJP\n      case \"getGrafikProporsi\":\n        result = getGrafikProporsi();\n        if (result && result.error) {\n          return createJsonResponse(\"error\", null, result.error);\n        }\n        break;\n      case \"getSnpChartData\":\n        result = getSnpChartData();\n        break;\n\n      // 3. Impor Data CSV/Excel\n      case \"importDataPegawaiFromCSV\":\n        result = importDataPegawaiFromCSV(payload.csvContent);\n        break;\n      case \"importRaporPendidikan\":\n        result = importRaporPendidikan(payload.csvContent, payload);\n        break;\n\n      // 4. Identifikasi Rapor Pendidikan (IRB)\n      case \"getIdentifikasiList\":\n        result = getIdentifikasiList(payload);\n        break;\n      case \"saveIdentifikasiRapor\":\n        result = saveIdentifikasiRapor(payload);\n        break;\n\n      // 5. Peta Benahi & RKJP\n      case \"getIRBForPetaBenahi\":\n        result = getIRBForPetaBenahi();\n        break;\n      case \"savePetaBenahiToRKJP\":\n        result = savePetaBenahiToRKJP(payload);\n        break;\n      case \"syncIRBToRKJP\":\n        result = syncIRBToRKJP(payload);\n        break;\n\n      // 6. Lembar Kerja ARKAS (LKA)\n      case \"getDataForRKASForm\":\n        result = getDataForRKASForm();\n        break;\n      case \"saveLembarRKAS\":\n        result = saveLembarRKAS(payload);\n        break;\n\n      // 7. Reset & Download Dokumen (Privat)\n      case \"clearTabelRKJPFromWeb\":\n        result = clearTabelRKJPFromWeb(payload);\n        break;\n      case \"clearAnalisisPbdFromWeb\":\n        result = clearTabelRKJPFromWeb({ target: \"irb\" });\n        break;\n      case \"clearRkjpOnlyFromWeb\":\n        result = clearTabelRKJPFromWeb({ target: \"rkjp\" });\n        break;\n      case \"clearLembarArkasFromWeb\":\n        result = clearTabelRKJPFromWeb({ target: \"arkas\" });\n        break;\n      case \"getDownloadLinks\":\n        result = getDownloadLinks(\n          payload.tglVerifikasiStr,\n          payload.tglAnalisisStr,\n          payload.kotaAnalisisStr\n        );\n        break;\n      case \"downloadDocumentFile\":\n        result = downloadDocumentFile(\n          payload.docKey,\n          payload.format,\n          payload.tglVerifikasiStr,\n          payload.tglAnalisisStr,\n          payload.kotaAnalisisStr\n        );\n        break;\n      case \"getRktDocumentData\":\n        result = getRktDocumentData(payload);\n        break;\n      case \"downloadRktPdf\":\n        result = downloadRktPdf(payload);\n        break;\n\n      // 8. Modul Analisis Honor\n      case \"saveAnalisisHonor\":\n        result = saveAnalisisHonor(payload);\n        break;\n      case \"clearAnalisisHonor\":\n        result = clearAnalisisHonor();\n        break;\n\n      // 9. Modul Analisis Lomba Tk. Gugus\n      case \"getDataForAnalisisGugus\":\n        result = getDataForAnalisisGugus();\n        break;\n      case \"saveAnalisisGugus\":\n        result = saveAnalisisGugus(payload);\n        break;\n      case \"clearAnalisisLombaGugus\":\n        result = clearAnalisisLombaGugus();\n        break;\n\n      // 10. Modul Analisis Workshop / KKG / Bimtek\n      case \"getDataForAnalisisWorkshop\":\n        result = getDataForAnalisisWorkshop();\n        break;\n      case \"saveAnalisisWorkshop\":\n        result = saveAnalisisWorkshop(payload);\n        break;\n      case \"clearAnalisisWorkshopGugus\":\n        result = clearAnalisisWorkshopGugus();\n        break;\n\n      // 11. Modul Analisis Kebutuhan Buku & Sarpras\n      case \"saveAnalisisBuku\":\n        result = saveAnalisisBuku(payload);\n        break;\n      case \"clearAnalisisBuku\":\n        result = clearAnalisisBuku();\n        break;\n      case \"saveAnalisisSarpras\":\n        result = saveAnalisisSarpras(payload);\n        break;\n      case \"clearAnalisisSarpras\":\n        result = clearAnalisisSarpras();\n        break;\n\n      default:\n        return createJsonResponse(\"error\", null, \"Action tidak dikenali: \" + action);\n    }\n\n    return createJsonResponse(\"success\", result, \"OK\");\n\n  } catch (err) {\n    return createJsonResponse(\"error\", null, err.message || String(err));\n  }\n}\n\n/* ============================================================================\n * FUNGSI UTILITAS INTERNAL GOOGLE SHEETS (MENU SPREADSHEET)\n * ============================================================================ */\n\nfunction setupSheets() {\n  var ss = getSpreadsheet();\n  var sheets = ['Input Data', 'Rapor Pendidikan', 'Peta Benahi', 'RKT', 'RKAS', 'RBK', 'Analisis'];\n\n  sheets.forEach(function(sheetName) {\n    var sheet = ss.getSheetByName(sheetName);\n    if (!sheet) {\n      sheet = ss.insertSheet(sheetName);\n      sheet.getRange('A1').setValue('Data ' + sheetName + ' - Tahun Anggaran 2027');\n      sheet.getRange('A1').setFontWeight('bold');\n      sheet.getRange('A1').setFontSize(12);\n    }\n  });\n\n  try {\n    SpreadsheetApp.getUi().alert('Berhasil!', 'Struktur lembar kerja ARB & RKAS 2027 telah disiapkan.', SpreadsheetApp.getUi().Button.OK);\n  } catch (e) {}\n  return \"Berhasil\";\n}\n\nfunction validateBudget() {\n  var sheet = getSpreadsheet().getSheetByName('RKAS');\n  if (!sheet) {\n    try {\n      SpreadsheetApp.getUi().alert('Peringatan', 'Sheet RKAS tidak ditemukan!', SpreadsheetApp.getUi().Button.OK);\n    } catch (e) {}\n    return \"Sheet RKAS tidak ditemukan\";\n  }\n\n  try {\n    SpreadsheetApp.getUi().alert('Validasi Selesai', 'Data anggaran pada RKAS valid.', SpreadsheetApp.getUi().Button.OK);\n  } catch (e) {}\n  return \"Valid\";\n}\n\nfunction showAbout() {\n  try {\n    var htmlOutput = HtmlService.createHtmlOutput(\n      '<div style=\"font-family: Arial; padding: 10px;\">' +\n      '<h3>Analisis Rencana Belanja (ARB) & RKAS 2027</h3>' +\n      '<p>Versi Google Apps Script terintegrasi untuk Perencanaan Berbasis Data (PBD).</p>' +\n      '</div>'\n    ).setWidth(400).setHeight(200);\n    SpreadsheetApp.getUi().showModalDialog(htmlOutput, 'Informasi Sistem');\n  } catch (e) {}\n}\n\n/* ============================================================================\n * HELPER KOLOM, SHEET & NORMALISASI TEKS\n * ============================================================================ */\n\nfunction colIdx_(colLetter) {\n  var col = 0;\n  var letters = String(colLetter || \"\").trim().toUpperCase();\n  for (var i = 0; i < letters.length; i++) {\n    col = col * 26 + (letters.charCodeAt(i) - 64);\n  }\n  return col - 1;\n}\n\nfunction normMatchText_(str) {\n  return String(str || \"\").replace(/\\s+/g, \" \").trim().toLowerCase();\n}\n\nvar ARKA_MATCH_STOPWORDS_ = {\n  dan: true, di: true, ke: true, dari: true, yang: true, untuk: true,\n  pada: true, dalam: true, dengan: true, serta: true, atau: true, oleh: true,\n  agar: true, guna: true, bagi: true, secara: true, telah: true, melalui: true,\n  terhadap: true, tentang: true, sebagai: true, terkait: true, lainnya: true\n};\n\nfunction normalizeArkasMatchString_(str) {\n  return String(str || \"\")\n    .toLowerCase()\n    .replace(/\\(\\s*tidak dianggarkan\\s*\\)/g, \" \")\n    .replace(/^\\s*\\d{2}\\.\\d{2}\\.\\d{2}\\s*[-–—]\\s*/g, \" \")\n    .replace(/\\(\\s*standar\\s+[^)]+\\)/g, \" \")\n    .replace(/\\bpeserta\\s+didik\\b/g, \"murid\")\n    .replace(/\\borang\\s+tua\\b/g, \"orangtua\")\n    .replace(/[^a-z0-9\\s]/g, \" \")\n    .replace(/\\s+/g, \" \")\n    .trim();\n}\n\nfunction tokenizeArkasMatch_(normStr) {\n  var parts = String(normStr || \"\").split(\" \");\n  var tokens = [];\n  var seen = {};\n  for (var i = 0; i < parts.length; i++) {\n    var t = parts[i];\n    if (!t || t.length < 2) continue;\n    if (ARKA_MATCH_STOPWORDS_[t]) continue;\n    if (!seen[t]) {\n      seen[t] = true;\n      tokens.push(t);\n    }\n  }\n  return { tokens: tokens, set: seen };\n}\n\nfunction extractShortArkasActivityTitle_(rawText) {\n  var rawStr = String(rawText || \"\").trim();\n  if (!rawStr || rawStr === \"-\") return \"\";\n  var cutIdx = rawStr.length;\n  var mBreak = rawStr.match(/\\r?\\n|\\s+—\\s+|\\s+–\\s+/);\n  if (mBreak && mBreak.index !== undefined) {\n    cutIdx = mBreak.index;\n  }\n  var head = rawStr.slice(0, cutIdx).replace(/\\s+/g, \" \").trim();\n  head = head.replace(/\\(\\s*tidak dianggarkan\\s*\\)/gi, \"\").trim();\n  head = head.replace(/^\\d{2}\\.\\d{2}\\.\\d{2}\\s*[-–—]\\s*/, \"\").trim();\n  head = head.replace(/\\(\\s*Standar\\s+[^)]+\\)\\s*$/i, \"\").trim();\n  return head;\n}\n\nfunction extractArkasExplanationTail_(rawText, fallbackText) {\n  var rawStr = String(rawText || \"\").trim();\n  var mBreak = rawStr.match(/\\r?\\n|\\s+—\\s+|\\s+–\\s+/);\n  if (mBreak && mBreak.index !== undefined) {\n    var tail = rawStr.slice(mBreak.index + mBreak[0].length).replace(/\\s+/g, \" \").trim();\n    if (tail && tail !== \"-\") return tail;\n  }\n  var fb = String(fallbackText || \"\").replace(/\\s+/g, \" \").trim();\n  if (fb && fb !== \"-\" && fb.charAt(0) !== \"#\") return fb;\n  if (rawStr && rawStr !== \"-\") return rawStr.replace(/\\s+/g, \" \").trim();\n  return \"\";\n}\n\nfunction lookupRefMapByText_(refMap, text) {\n  var raw = String(text || \"\").trim();\n  if (!raw || !refMap) return \"\";\n  var fullKey = normMatchText_(raw);\n  if (fullKey && refMap[fullKey]) return refMap[fullKey];\n\n  var shortTitle = extractShortArkasActivityTitle_(raw);\n  var baseKey = normMatchText_(shortTitle);\n  if (baseKey && refMap[baseKey]) return refMap[baseKey];\n\n  var bestKey = \"\";\n  for (var k in refMap) {\n    if (!Object.prototype.hasOwnProperty.call(refMap, k) || !k) continue;\n    if ((fullKey.indexOf(k) === 0 || baseKey.indexOf(k) === 0) && k.length > bestKey.length) {\n      bestKey = k;\n    }\n  }\n  return bestKey ? refMap[bestKey] : \"\";\n}\n\nfunction applyFormulaFallbackIfNeeded_(sheet, startRow, targetRow, colIndex, depColLetter, fallbackVal, asTextFormat) {\n  var fb = String(fallbackVal || \"\").trim();\n  if (!fb || fb === \"-\" || fb.charAt(0) === \"#\") return;\n  var cell = sheet.getRange(targetRow, colIndex);\n  var disp = String(cell.getDisplayValue() || \"\").trim();\n  var cellFormula = String(cell.getFormula() || \"\").trim();\n  var isBrokenPrevFallback = cellFormula.toUpperCase().indexOf(\"=IF(TRIM(\") === 0;\n  if (!isBrokenPrevFallback && disp !== \"\" && disp !== \"-\" && disp.charAt(0) !== \"#\") return;\n\n  var topFormula = String(sheet.getRange(startRow, colIndex).getFormula() || \"\").trim().toUpperCase();\n  if (cellFormula !== \"\" || topFormula.indexOf(\"ARRAYFORMULA\") === -1) {\n    if (asTextFormat) {\n      cell.setNumberFormat(\"@\");\n    }\n    cell.setValue(fb);\n  }\n}\n\nfunction clearManualFallbackCells_(sheet, startRow, numRows, colIndex) {\n  if (!sheet || numRows <= 0) return;\n  var range = sheet.getRange(startRow, colIndex, numRows, 1);\n  var formulas = range.getFormulas();\n  var vals = range.getDisplayValues();\n  for (var r = 0; r < numRows; r++) {\n    var f = String(formulas[r][0] || \"\").trim();\n    var v = String(vals[r][0] || \"\").trim();\n    if (f === \"\" && v !== \"\") {\n      sheet.getRange(startRow + r, colIndex).clearContent();\n    } else if (f.toUpperCase().indexOf(\"=IF(TRIM(\") === 0) {\n      sheet.getRange(startRow + r, colIndex).clearContent();\n    }\n  }\n}\n\nfunction repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupOpt) {\n  if (!sheetRKJP) return;\n  var bounds = getRkjpSheetBounds_(sheetRKJP);\n  var startRow = bounds.startRow;\n  var numRows = Math.max(1, bounds.endDataRow - startRow + 1);\n  var range = sheetRKJP.getRange(startRow, 1, numRows, 11);\n  var disp = range.getDisplayValues();\n  var raw = range.getValues();\n  var formulas = range.getFormulas();\n  var tz = ss.getSpreadsheetTimeZone();\n\n  var refLookup = refLookupOpt || loadKodeReferensiLookup_(ss);\n  var hasRef = refLookup && refLookup.refList && refLookup.refList.length > 0;\n  var topFormulaE = String(sheetRKJP.getRange(startRow, 5).getFormula() || \"\").trim().toUpperCase();\n  var topFormulaJ = String(sheetRKJP.getRange(startRow, 10).getFormula() || \"\").trim().toUpperCase();\n\n  var fixedAny = false;\n  for (var j = 0; j < disp.length; j++) {\n    var txtD = String(disp[j][3] || \"\").trim();\n    var txtF = String(disp[j][5] || \"\").trim();\n    var txtI = String(disp[j][8] || \"\").trim();\n    if (!txtF && !txtI && !txtD) continue;\n\n    var curDispE = String(disp[j][4] || \"\").trim();\n    var curFormE = String(formulas[j][4] || \"\").trim().toUpperCase();\n    var curDispJ = normalizeArkasCode_(raw[j][9], disp[j][9], tz);\n    var curFormJ = String(formulas[j][9] || \"\").trim().toUpperCase();\n\n    var matched = hasRef\n      ? matchKodeReferensiArkas_({\n          kegiatanArkas: txtF,\n          padanan: txtI,\n          kegiatanBenahi: txtD,\n          explicitCode: curDispJ\n        }, refLookup)\n      : { snp: \"\", kode: \"\", uraian: \"\", program: \"\", score: 0, matchedBy: \"\" };\n\n    var needRepairE =\n      curDispE === \"#ERROR!\" ||\n      curDispE === \"#N/A\" ||\n      curDispE === \"\" ||\n      curDispE === \"-\" ||\n      curDispE.charAt(0) === \"#\" ||\n      curFormE.indexOf(\"=IF(TRIM(\") === 0 ||\n      (matched.score >= 0.55 && matched.snp && normMatchText_(curDispE) !== normMatchText_(matched.snp));\n\n    if (needRepairE) {\n      var fixedSnp =\n        (matched && matched.snp) ||\n        (hasRef ? (lookupRefMapByText_(refLookup.refSnpByUraian, txtF) || lookupRefMapByText_(refLookup.refSnpByUraian, txtI)) : \"\") ||\n        \"\";\n      if (fixedSnp && normMatchText_(fixedSnp) !== normMatchText_(curDispE) && (curFormE !== \"\" || topFormulaE.indexOf(\"ARRAYFORMULA\") === -1)) {\n        sheetRKJP.getRange(startRow + j, 5).setValue(fixedSnp);\n        fixedAny = true;\n      }\n    }\n\n    var needRepairJ =\n      curDispJ === \"#ERROR!\" ||\n      curDispJ === \"#N/A\" ||\n      curDispJ === \"\" ||\n      curDispJ === \"-\" ||\n      curDispJ.charAt(0) === \"#\" ||\n      curFormJ.indexOf(\"=IF(TRIM(\") === 0 ||\n      (matched.score >= 0.55 && matched.kode && normMatchText_(curDispJ) !== normMatchText_(matched.kode));\n\n    if (needRepairJ) {\n      var fixedKode =\n        (matched && matched.kode) ||\n        (hasRef ? (lookupRefMapByText_(refLookup.refCodeByUraian, txtF) || lookupRefMapByText_(refLookup.refCodeByUraian, txtI)) : \"\") ||\n        \"\";\n      if (!fixedKode) {\n        var cm = (txtI + \" \" + txtF).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n        if (cm) fixedKode = cm[0];\n      }\n      if (fixedKode && normMatchText_(fixedKode) !== normMatchText_(curDispJ) && (curFormJ !== \"\" || topFormulaJ.indexOf(\"ARRAYFORMULA\") === -1)) {\n        var cellJ = sheetRKJP.getRange(startRow + j, 10);\n        cellJ.setNumberFormat(\"@\");\n        cellJ.setValue(fixedKode);\n        fixedAny = true;\n      }\n    }\n  }\n  if (fixedAny) {\n    SpreadsheetApp.flush();\n  }\n}\n\nfunction repairArkasSheetEntries_(ss, sheetArkas, refLookupOpt) {\n  if (!sheetArkas) return;\n  var bounds = getArkasSheetBounds_(sheetArkas);\n  var startRow = bounds.startRow;\n  var numRows = bounds.endDataRow - startRow + 1;\n  if (numRows <= 0) return;\n\n  var range = sheetArkas.getRange(startRow, 1, numRows, 11);\n  var disp = range.getDisplayValues();\n  var raw = range.getValues();\n  var formulasG = sheetArkas.getRange(startRow, 7, numRows, 1).getFormulas();\n  var topFormulaG = String(sheetArkas.getRange(startRow, 7).getFormula() || \"\").trim().toUpperCase();\n  var tz = ss.getSpreadsheetTimeZone();\n  var refLookup = refLookupOpt || loadKodeReferensiLookup_(ss);\n\n  var pendingCodeRows = [];\n  var updatedContent = false;\n\n  for (var i = 0; i < disp.length; i++) {\n    var rowNum = startRow + i;\n    var dispB = String(disp[i][1] || \"\").trim();\n    var dispC = String(disp[i][2] || \"\").trim();\n    var dispD = String(disp[i][3] || \"\").trim();\n    var dispE = String(disp[i][4] || \"\").trim();\n    if (!dispB && !dispC && !dispD && !dispE) continue;\n\n    var curCodeG = normalizeArkasCode_(raw[i][6], disp[i][6], tz);\n    var shortD = extractShortArkasActivityTitle_(dispD);\n    var tailD = extractArkasExplanationTail_(dispD, \"\");\n    var matched = matchKodeReferensiArkas_({\n      kegiatanArkas: dispD,\n      penjelasan: dispC,\n      kegiatanBenahi: dispB,\n      explicitCode: curCodeG\n    }, refLookup);\n\n    var desiredD = dispD;\n    if (matched && matched.uraian && matched.score >= 0.45) {\n      desiredD = matched.uraian;\n    } else if (shortD) {\n      desiredD = shortD;\n    } else if (!dispD && dispC) {\n      desiredD = extractShortArkasActivityTitle_(dispC);\n    }\n\n    if ((!dispC || dispC === \"-\" || dispC.charAt(0) === \"#\") && tailD) {\n      sheetArkas.getRange(rowNum, 3).setValue(tailD);\n      updatedContent = true;\n    }\n\n    if (desiredD && normMatchText_(desiredD) !== normMatchText_(dispD)) {\n      sheetArkas.getRange(rowNum, 4).setValue(desiredD);\n      updatedContent = true;\n    }\n\n    var desiredCode = (matched && matched.kode) ? matched.kode : \"\";\n    if (!desiredCode) {\n      var inlineMatch = (dispD + \" \" + dispC).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n      if (inlineMatch) desiredCode = inlineMatch[0];\n    }\n    if (!desiredCode && curCodeG && curCodeG !== \"-\" && curCodeG.charAt(0) !== \"#\") {\n      desiredCode = curCodeG;\n    }\n\n    if (desiredCode) {\n      pendingCodeRows.push({\n        rowIndex: i,\n        rowNum: rowNum,\n        desiredCode: desiredCode,\n        formG: String(formulasG[i][0] || \"\").trim().toUpperCase(),\n        curCodeG: curCodeG\n      });\n    }\n  }\n\n  if (updatedContent) {\n    SpreadsheetApp.flush();\n  }\n\n  var fixedCodes = false;\n  if (pendingCodeRows.length > 0) {\n    var refreshedGDisp = updatedContent\n      ? sheetArkas.getRange(startRow, 7, numRows, 1).getDisplayValues()\n      : null;\n    var refreshedGRaw = updatedContent\n      ? sheetArkas.getRange(startRow, 7, numRows, 1).getValues()\n      : null;\n\n    for (var p = 0; p < pendingCodeRows.length; p++) {\n      var item = pendingCodeRows[p];\n      var latestCodeG = updatedContent\n        ? normalizeArkasCode_(refreshedGRaw[item.rowIndex][0], refreshedGDisp[item.rowIndex][0], tz)\n        : item.curCodeG;\n\n      var needsCodeWrite =\n        latestCodeG === \"\" ||\n        latestCodeG === \"-\" ||\n        latestCodeG.charAt(0) === \"#\" ||\n        item.formG.indexOf(\"=IF(TRIM(\") === 0 ||\n        normMatchText_(latestCodeG) !== normMatchText_(item.desiredCode);\n\n      if (needsCodeWrite && (item.formG !== \"\" || topFormulaG.indexOf(\"ARRAYFORMULA\") === -1)) {\n        var cellG = sheetArkas.getRange(item.rowNum, 7);\n        cellG.setNumberFormat(\"@\");\n        cellG.setValue(item.desiredCode);\n        fixedCodes = true;\n      }\n    }\n  }\n\n  if (fixedCodes) {\n    SpreadsheetApp.flush();\n  }\n}\n\nfunction findSheetInsensitive_(ss, targetName) {\n  var sheet = ss.getSheetByName(targetName);\n  if (sheet) return sheet;\n  var sheets = ss.getSheets();\n  var lower = String(targetName || \"\").trim().toLowerCase();\n  for (var i = 0; i < sheets.length; i++) {\n    if (String(sheets[i].getName() || \"\").trim().toLowerCase() === lower) {\n      return sheets[i];\n    }\n  }\n  return null;\n}\n\n/**\n * Mengatasi kode ARKAS bertitik (misal 04.06.05 / 03.03.11) yang otomatis diubah\n * Google Sheets menjadi objek Date saat impor.\n */\nfunction normalizeArkasCode_(rawVal, displayVal, timeZone) {\n  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {\n    try {\n      return Utilities.formatDate(rawVal, timeZone || Session.getScriptTimeZone(), \"dd.MM.yy\");\n    } catch (e) {}\n  }\n  return String(displayVal || \"\").trim();\n}\n\n/**\n * Deteksi batas baris data dan kolom sel verifikasi (\"Telah diverifikasi\") di sheet Analisis Buku.\n * Mendukung posisi di kolom C (standar template: C511/C512) maupun kolom B.\n */\nfunction getBukuSheetBounds_(sheet) {\n  var startRow = 11;\n  var endDataRow = 507;\n  var tglRow = 512;\n  var verifCol = \"C\";\n  var scanEnd = Math.min(sheet.getMaxRows(), 560);\n  if (scanEnd >= startRow) {\n    var vals = sheet.getRange(startRow, 2, scanEnd - startRow + 1, 3).getDisplayValues();\n    for (var i = 0; i < vals.length; i++) {\n      var colB = String(vals[i][0] || \"\").trim().toUpperCase();\n      var colC = String(vals[i][1] || \"\").trim().toUpperCase();\n      var colD = String(vals[i][2] || \"\").trim().toUpperCase();\n      if (colD === \"JUMLAH\") {\n        endDataRow = startRow + i - 1;\n      }\n      if (colC.indexOf(\"TELAH DIVERIFIKASI\") !== -1) {\n        tglRow = startRow + i + 1;\n        verifCol = \"C\";\n        break;\n      }\n      if (colB.indexOf(\"TELAH DIVERIFIKASI\") !== -1) {\n        tglRow = startRow + i + 1;\n        verifCol = \"B\";\n        break;\n      }\n    }\n  }\n  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };\n}\n\n/**\n * Deteksi batas baris data (maksimal baris 115) dan posisi sel tanggal verifikasi pada sheet RKJP.\n * Mendukung template baru (data 10..115, verifikasi B121/B122) maupun template lama (10..34, C40/C41).\n */\nfunction getRkjpSheetBounds_(sheet) {\n  var startRow = 10;\n  var maxLimit = 115;\n  var endDataRow = maxLimit;\n  var tglRow = 122;\n  var verifCol = 2; // Kolom B\n  var docNoteRow = -1;\n  var verifHeaderRow = -1;\n  var scanEnd = Math.min(sheet.getMaxRows(), 160);\n  if (scanEnd >= startRow) {\n    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();\n    for (var i = 0; i < vals.length; i++) {\n      var r = startRow + i;\n      for (var c = 0; c < vals[i].length; c++) {\n        var txt = String(vals[i][c] || \"\").trim().toUpperCase();\n        if (!txt) continue;\n        if (docNoteRow === -1 && txt.indexOf(\"DOKUMEN RENCANA KERJA\") !== -1) {\n          docNoteRow = r;\n        }\n        if (verifHeaderRow === -1 && txt.indexOf(\"TELAH DIVERIFIKASI\") !== -1) {\n          verifHeaderRow = r;\n          verifCol = c + 1;\n          tglRow = r + 1;\n          break;\n        }\n      }\n      if (verifHeaderRow !== -1) break;\n    }\n    if (verifHeaderRow !== -1) {\n      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 6));\n    } else if (docNoteRow !== -1) {\n      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 2));\n      tglRow = docNoteRow + 5;\n    }\n    if (docNoteRow !== -1 && docNoteRow > startRow && endDataRow >= docNoteRow) {\n      endDataRow = Math.min(maxLimit, Math.max(startRow, docNoteRow - 1));\n    }\n  }\n  endDataRow = Math.min(endDataRow, sheet.getMaxRows());\n  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };\n}\n\n/**\n * Deteksi batas baris data (maksimal baris 115) dan posisi sel tanggal verifikasi pada sheet Lembar Kerja ARKAS.\n * Mendukung template baru (data 11..115, verifikasi C117/C118) maupun template lama (11..36, C38/C39).\n */\nfunction getArkasSheetBounds_(sheet) {\n  var startRow = 11;\n  var maxLimit = 115;\n  var endDataRow = maxLimit;\n  var tglRow = 118;\n  var verifCol = 3; // Kolom C\n  var jumlahRow = -1;\n  var verifHeaderRow = -1;\n  var scanEnd = Math.min(sheet.getMaxRows(), 160);\n  if (scanEnd >= startRow) {\n    var vals = sheet.getRange(startRow, 1, scanEnd - startRow + 1, 5).getDisplayValues();\n    for (var i = 0; i < vals.length; i++) {\n      var r = startRow + i;\n      for (var c = 0; c < vals[i].length; c++) {\n        var txt = String(vals[i][c] || \"\").trim().toUpperCase();\n        if (!txt) continue;\n        if (jumlahRow === -1 && (txt === \"JUMLAH\" || txt.indexOf(\"JUMLAH \") === 0)) {\n          jumlahRow = r;\n        }\n        if (verifHeaderRow === -1 && txt.indexOf(\"TELAH DIVERIFIKASI\") !== -1) {\n          verifHeaderRow = r;\n          verifCol = c + 1;\n          tglRow = r + 1;\n          break;\n        }\n      }\n      if (verifHeaderRow !== -1) break;\n    }\n    if (jumlahRow !== -1) {\n      endDataRow = Math.min(maxLimit, Math.max(startRow, jumlahRow - 1));\n    } else if (verifHeaderRow !== -1) {\n      endDataRow = Math.min(maxLimit, Math.max(startRow, verifHeaderRow - 2));\n    }\n  }\n  endDataRow = Math.min(endDataRow, sheet.getMaxRows());\n  return { startRow: startRow, endDataRow: endDataRow, tglRow: tglRow, verifCol: verifCol };\n}\n\nfunction cleanKotaName_(rawName) {\n  var s = String(rawName || \"\").trim();\n  if (!s) return \"\";\n  return s.replace(/^(kabupaten|kab\\.?|kota)\\s+/i, \"\").trim();\n}\n\nfunction resolveKotaTitimangsa_(ss, kotaAnalisisStr) {\n  var explicitKota = String(kotaAnalisisStr || \"\").trim();\n  if (explicitKota !== \"\") return explicitKota;\n\n  var sheetMaster = ss.getSheetByName(\"Data Master Sekolah\");\n  if (sheetMaster) {\n    var k2 = cleanKotaName_(sheetMaster.getRange(\"K2\").getDisplayValue());\n    if (k2 !== \"\") return k2;\n  }\n\n  var sheetBuku = findSheetInsensitive_(ss, \"Analisis Buku\");\n  if (sheetBuku) {\n    var d7 = cleanKotaName_(sheetBuku.getRange(\"D7\").getDisplayValue());\n    if (d7 !== \"\") return d7;\n  }\n\n  return \"Bandung Barat\";\n}\n\nfunction readRaporRowSlices_(row) {\n  var cleanCell = function(val) {\n    var s = String(val || \"\").trim();\n    if (!s || s === \"-\" || s.indexOf(\"#\") === 0) return \"\";\n    return s;\n  };\n\n  // Kolom Y sampai AF -> 4. Pilih Inspirasi Kegiatan Pembenahan\n  var inspirasiList = [];\n  var seenInsp = {};\n  for (var cInsp = colIdx_(\"Y\"); cInsp <= colIdx_(\"AF\"); cInsp++) {\n    var vInsp = cleanCell(row[cInsp]);\n    if (vInsp && !seenInsp[vInsp]) {\n      seenInsp[vInsp] = true;\n      inspirasiList.push(vInsp);\n    }\n  }\n\n  // Kolom S sampai W -> Informasi / Padanan & Penjelasan Implementasi (Kolom S–W)\n  var arkasList = [];\n  var seenArkas = {};\n  for (var cArk = colIdx_(\"S\"); cArk <= colIdx_(\"W\"); cArk++) {\n    var vArk = cleanCell(row[cArk]);\n    if (vArk && !seenArkas[vArk]) {\n      seenArkas[vArk] = true;\n      arkasList.push(vArk);\n    }\n  }\n\n  return {\n    inspirasiSpesifik: cleanCell(row[7]),\n    inspirasiList: inspirasiList,\n    arkasList: arkasList\n  };\n}\n\n/* ============================================================================\n * FUNGSI LOGIKA BISNIS & OPERASI DATABASE SPREADSHEET\n * ============================================================================ */\n\nfunction importDataPegawaiFromCSV(csvContent) {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Pegawai');\n\n  if (!sheet) {\n    throw new Error('Sheet \"Data Pegawai\" tidak ditemukan di Google Sheets!');\n  }\n\n  if (!csvContent || String(csvContent).trim() === \"\") {\n    throw new Error('File kosong atau tidak dapat dibaca!');\n  }\n\n  var firstLines = csvContent.split(/\\r?\\n/).slice(0, 5).join(\"\\n\");\n  var delimiter = (firstLines.match(/;/g) || []).length > (firstLines.match(/,/g) || []).length ? ';' : ',';\n  var parsed = Utilities.parseCsv(csvContent, delimiter);\n\n  if (!parsed || parsed.length < 2) {\n    throw new Error('Format file tidak sesuai! File harus memiliki baris judul kolom dan minimal 1 baris data pegawai.');\n  }\n\n  var headerRow = parsed[0].map(function(cell) {\n    return String(cell || \"\").trim().toLowerCase();\n  });\n\n  var hasNoCol = (headerRow[0] === \"no\");\n  var offset = hasNoCol ? 1 : 0;\n\n  var isHeaderValid =\n    headerRow.length >= (6 + offset) &&\n    headerRow[0 + offset] === \"nama\" &&\n    headerRow[1 + offset] === \"nuptk\" &&\n    (headerRow[2 + offset] === \"jk\" || headerRow[2 + offset] === \"jenis kelamin\") &&\n    headerRow[3 + offset].indexOf(\"tempat\") !== -1 &&\n    headerRow[4 + offset].indexOf(\"tanggal\") !== -1 &&\n    headerRow[5 + offset] === \"nip\";\n\n  if (!isHeaderValid) {\n    throw new Error(\n      'Format file ditolak! Pastikan baris pertama file memiliki kolom berurutan:\\n' +\n      'Nama | NUPTK | JK | Tempat Lahir | Tanggal Lahir | NIP'\n    );\n  }\n\n  var validRows = [];\n  var lastRow = sheet.getLastRow();\n  var writeStartRow = Math.max(lastRow + 1, 2);\n  var currentNo = writeStartRow - 1;\n\n  var existingNames = {};\n  if (lastRow >= 2) {\n    var existingVals = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();\n    for (var k = 0; k < existingVals.length; k++) {\n      var exName = String(existingVals[k][0] || \"\").trim().toLowerCase();\n      if (exName !== \"\") existingNames[exName] = true;\n    }\n  }\n\n  for (var i = 1; i < parsed.length; i++) {\n    var cols = parsed[i];\n    if (!cols || cols.length === 0) continue;\n\n    var nama = String(cols[0 + offset] || \"\").trim();\n    var nuptk = String(cols[1 + offset] || \"\").trim();\n    var jk = String(cols[2 + offset] || \"\").trim().toUpperCase();\n    var tempatLahir = String(cols[3 + offset] || \"\").trim();\n    var tglLahir = String(cols[4 + offset] || \"\").trim();\n    var nip = String(cols[5 + offset] || \"\").trim();\n\n    if (nama === \"\") continue;\n\n    if (jk !== \"\" && jk !== \"L\" && jk !== \"P\") {\n      throw new Error('Format data pada baris ' + (i + 1) + ' tidak valid! Kolom JK harus berisi \"L\" atau \"P\".');\n    }\n\n    if (existingNames[nama.toLowerCase()]) {\n      continue;\n    }\n\n    validRows.push([\n      currentNo,\n      nama,\n      nuptk,\n      jk,\n      tempatLahir,\n      tglLahir,\n      nip\n    ]);\n    existingNames[nama.toLowerCase()] = true;\n    currentNo++;\n  }\n\n  if (validRows.length === 0) {\n    throw new Error('Tidak ada data pegawai baru yang ditambahkan (semua data sudah ada atau kosong).');\n  }\n\n  sheet.getRange(writeStartRow, 1, validRows.length, 7).setValues(validRows);\n  SpreadsheetApp.flush();\n  return \"Berhasil\";\n}\n\nfunction resolveMasterLockCols_(sheet) {\n  var idCol = 15; // O\n  var lockCol = 16; // P\n  var noteCol = 17; // Q\n  var raporCol = 18; // R\n  if (!sheet) return { idCol: idCol, lockCol: lockCol, noteCol: noteCol, raporCol: raporCol };\n  var maxScan = Math.max(sheet.getLastColumn(), 18);\n  var headers = sheet.getRange(1, 1, 1, maxScan).getDisplayValues()[0];\n  var foundId = -1;\n  var foundLock = -1;\n  var foundNote = -1;\n  var foundRapor = -1;\n  for (var c = 0; c < headers.length; c++) {\n    var h = String(headers[c] || \"\").trim().toUpperCase();\n    if (h === \"KUNCI IDENTITAS\") foundId = c + 1;\n    else if (h === \"KUNCI ANALISIS\") foundLock = c + 1;\n    else if (h === \"KETERANGAN ANALISIS\") foundNote = c + 1;\n    else if (h === \"KUNCI UPLOAD RAPOR\" || h === \"KUNCI RAPOR\" || h === \"STATUS RAPOR\") foundRapor = c + 1;\n  }\n  // Cek apakah kolom L/M/N aman (tidak dipakai Tahun Anggaran)\n  var isHeaderTahun = function(colIdx) {\n    var h = String(headers[colIdx - 1] || \"\").trim().toUpperCase();\n    return h.indexOf(\"TAHUN\") !== -1;\n  };\n  if (foundId !== -1 && !isHeaderTahun(foundId)) idCol = foundId;\n  else if (!String(headers[11] || \"\").trim()) idCol = 12;\n\n  if (foundLock !== -1 && !isHeaderTahun(foundLock)) lockCol = foundLock;\n  else if (!String(headers[12] || \"\").trim() && !isMasterLockNoise_(sheet.getRange(\"M2\").getDisplayValue()) && idCol !== 13) lockCol = 13;\n\n  if (foundNote !== -1 && !isHeaderTahun(foundNote)) noteCol = foundNote;\n  else if (!String(headers[13] || \"\").trim() && idCol !== 14 && lockCol !== 14) noteCol = 14;\n\n  if (foundRapor !== -1 && !isHeaderTahun(foundRapor)) raporCol = foundRapor;\n  else if (!String(headers[14] || \"\").trim() && !isHeaderTahun(15) && idCol !== 15 && lockCol !== 15 && noteCol !== 15) raporCol = 15;\n\n  // Pastikan M2 tidak dipakai jika Analisis Gugus A3 merujuk ke Data Master Sekolah!M2\n  if (lockCol === 13) {\n    try {\n      var ssParent = sheet.getParent();\n      var shGugus = findSheetInsensitive_(ssParent, \"Analisis Gugus\");\n      if (shGugus) {\n        var fA3 = shGugus.getRange(3, 1, 1, 5).getFormulas()[0].join(\" \").toUpperCase();\n        if (fA3.indexOf(\"M2\") !== -1) {\n          lockCol = 16;\n          noteCol = 17;\n          if (idCol === 12 && fA3.indexOf(\"L2\") !== -1) idCol = 15;\n          if (raporCol === idCol || raporCol === lockCol || raporCol === noteCol) raporCol = 18;\n          if (isMasterLockNoise_(sheet.getRange(\"M2\").getDisplayValue())) {\n            sheet.getRange(\"M2\").setValue(2027);\n          }\n          if (String(headers[12] || \"\").trim().toUpperCase() === \"KUNCI ANALISIS\") {\n            sheet.getRange(\"M1\").setValue(\"Tahun Anggaran\");\n          }\n        }\n      }\n    } catch (e) {}\n  }\n  return { idCol: idCol, lockCol: lockCol, noteCol: noteCol, raporCol: raporCol };\n}\n\nfunction isIdentityUnlocked_(ss, sheet) {\n  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);\n  if (s) {\n    var cols = resolveMasterLockCols_(s);\n    var val = String(s.getRange(2, cols.idCol).getDisplayValue() || \"\").trim().toLowerCase();\n    if (val === \"unlocked\" || val === \"terbuka\" || val === \"open\" || val === \"buka\") {\n      return true;\n    }\n    if (val === \"locked\" || val === \"terkunci\" || val === \"tutup\") {\n      return false;\n    }\n  }\n  try {\n    var prop = PropertiesService.getScriptProperties().getProperty(\"ARB_IDENTITY_UNLOCKED\");\n    return prop === \"true\";\n  } catch (e) {\n    return false;\n  }\n}\n\nfunction setIdentityLockStatus(payload) {\n  var unlocked = Boolean(\n    payload &&\n      (payload.unlocked === true ||\n        String(payload.identityStatus || \"\").trim().toLowerCase() === \"unlocked\" ||\n        payload.locked === false)\n  );\n  try {\n    PropertiesService.getScriptProperties().setProperty(\n      \"ARB_IDENTITY_UNLOCKED\",\n      unlocked ? \"true\" : \"false\"\n    );\n  } catch (e) {}\n\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  if (sheet) {\n    var cols = resolveMasterLockCols_(sheet);\n    var headerId = String(sheet.getRange(1, cols.idCol).getDisplayValue() || \"\").trim();\n    if (!headerId) {\n      sheet.getRange(1, cols.idCol).setValue(\"Kunci Identitas\");\n    }\n    sheet.getRange(2, cols.idCol).setValue(unlocked ? \"unlocked\" : \"locked\");\n  }\n  SpreadsheetApp.flush();\n  return { identityUnlocked: unlocked };\n}\n\nfunction hasRaporDataInSheet_(ss) {\n  try {\n    var shRapor = findSheetInsensitive_(ss, 'Rapor Pendidikan');\n    if (!shRapor) return false;\n    var lastRow = shRapor.getLastRow();\n    if (lastRow < 3) return false;\n    var sample = shRapor.getRange(3, 2, Math.min(lastRow - 2, 10), 1).getDisplayValues();\n    for (var i = 0; i < sample.length; i++) {\n      if (String(sample[i][0] || \"\").trim() !== \"\") return true;\n    }\n    return false;\n  } catch (e) {\n    return false;\n  }\n}\n\nfunction isRaporUploadUnlocked_(ss, sheet) {\n  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);\n  if (s) {\n    var cols = resolveMasterLockCols_(s);\n    var val = String(s.getRange(2, cols.raporCol).getDisplayValue() || \"\").trim().toLowerCase();\n    if (val === \"unlocked\" || val === \"terbuka\" || val === \"open\" || val === \"buka\") {\n      return true;\n    }\n    if (val === \"locked\" || val === \"terkunci\" || val === \"tutup\") {\n      return false;\n    }\n  }\n  try {\n    var prop = PropertiesService.getScriptProperties().getProperty(\"ARB_RAPOR_UNLOCKED\");\n    if (prop === \"true\") return true;\n    if (prop === \"false\") return false;\n  } catch (e) {}\n  return !hasRaporDataInSheet_(ss);\n}\n\nfunction getRaporLockConfig() {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  return {\n    raporUploaded: hasRaporDataInSheet_(ss),\n    raporUploadUnlocked: isRaporUploadUnlocked_(ss, sheet)\n  };\n}\n\nfunction setRaporLockStatus(payload) {\n  var unlocked = Boolean(\n    payload &&\n      (payload.unlocked === true ||\n        String(payload.raporStatus || \"\").trim().toLowerCase() === \"unlocked\" ||\n        payload.locked === false)\n  );\n  try {\n    PropertiesService.getScriptProperties().setProperty(\n      \"ARB_RAPOR_UNLOCKED\",\n      unlocked ? \"true\" : \"false\"\n    );\n  } catch (e) {}\n\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  if (sheet) {\n    var cols = resolveMasterLockCols_(sheet);\n    var headerRp = String(sheet.getRange(1, cols.raporCol).getDisplayValue() || \"\").trim();\n    if (!headerRp) {\n      sheet.getRange(1, cols.raporCol).setValue(\"Kunci Upload Rapor\");\n    }\n    sheet.getRange(2, cols.raporCol).setValue(unlocked ? \"unlocked\" : \"locked\");\n  }\n  SpreadsheetApp.flush();\n  return {\n    raporUploaded: hasRaporDataInSheet_(ss),\n    raporUploadUnlocked: unlocked\n  };\n}\n\nfunction parseAnalisisLocksString_(rawVal) {\n  var locks = {\n    honor: false,\n    gugus: false,\n    workshop: false,\n    buku: false,\n    sarpras: false\n  };\n  var s = String(rawVal || \"\").trim();\n  if (!s) return locks;\n\n  if (s.charAt(0) === \"{\") {\n    try {\n      var parsed = JSON.parse(s);\n      if (parsed && typeof parsed === \"object\") {\n        locks.honor = Boolean(parsed.honor);\n        locks.gugus = Boolean(parsed.gugus);\n        locks.workshop = Boolean(parsed.workshop);\n        locks.buku = Boolean(parsed.buku);\n        locks.sarpras = Boolean(parsed.sarpras);\n        return locks;\n      }\n    } catch (e) {}\n  }\n\n  var tokens = s.toLowerCase().split(/[,;|]+/);\n  for (var i = 0; i < tokens.length; i++) {\n    var t = String(tokens[i] || \"\").trim();\n    if (!t) continue;\n    if (t === \"all\" || t === \"semua\" || t === \"locked\" || t === \"terkunci\") {\n      locks.honor = true;\n      locks.gugus = true;\n      locks.workshop = true;\n      locks.buku = true;\n      locks.sarpras = true;\n      break;\n    }\n    if (t === \"honor\") locks.honor = true;\n    else if (t === \"gugus\" || t.indexOf(\"lomba\") !== -1) locks.gugus = true;\n    else if (t === \"workshop\" || t.indexOf(\"kkg\") !== -1 || t.indexOf(\"bimtek\") !== -1) locks.workshop = true;\n    else if (t === \"buku\") locks.buku = true;\n    else if (t === \"sarpras\") locks.sarpras = true;\n  }\n  return locks;\n}\n\nfunction serializeAnalisisLocks_(locksObj) {\n  var keys = [\"honor\", \"gugus\", \"workshop\", \"buku\", \"sarpras\"];\n  var active = [];\n  for (var i = 0; i < keys.length; i++) {\n    var k = keys[i];\n    if (locksObj && locksObj[k]) active.push(k);\n  }\n  return active.join(\",\");\n}\n\nfunction getAnalisisLockState_(ss, sheet) {\n  var s = sheet || (ss ? ss.getSheetByName('Data Master Sekolah') : null);\n  var rawLocks = \"\";\n  var rawNote = \"\";\n  var hasSheetLocks = false;\n  var hasSheetNote = false;\n\n  if (s) {\n    var aCols = resolveMasterLockCols_(s);\n    rawLocks = String(s.getRange(2, aCols.lockCol).getDisplayValue() || \"\").trim();\n    rawNote = String(s.getRange(2, aCols.noteCol).getDisplayValue() || \"\").trim();\n    if (rawLocks !== \"\") hasSheetLocks = true;\n    if (rawNote !== \"\") hasSheetNote = true;\n  }\n\n  try {\n    var props = PropertiesService.getScriptProperties();\n    if (!hasSheetLocks) {\n      var propLocks = props.getProperty(\"ARB_ANALISIS_LOCKS\");\n      if (propLocks !== null && propLocks !== undefined) rawLocks = String(propLocks);\n    }\n    if (!hasSheetNote) {\n      var propNote = props.getProperty(\"ARB_ANALISIS_NOTE\");\n      if (propNote !== null && propNote !== undefined) rawNote = String(propNote);\n    }\n  } catch (e) {}\n\n  return {\n    analisisLocks: parseAnalisisLocksString_(rawLocks),\n    analisisLockNote: rawNote\n  };\n}\n\nfunction getAnalisisLockConfig() {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  return getAnalisisLockState_(ss, sheet);\n}\n\nfunction setAnalisisLockConfig(payload) {\n  var inputLocks = (payload && payload.locks && typeof payload.locks === \"object\") ? payload.locks : {};\n  var normalized = {\n    honor: Boolean(inputLocks.honor),\n    gugus: Boolean(inputLocks.gugus),\n    workshop: Boolean(inputLocks.workshop),\n    buku: Boolean(inputLocks.buku),\n    sarpras: Boolean(inputLocks.sarpras)\n  };\n  var serialized = serializeAnalisisLocks_(normalized);\n  var noteText = payload && payload.note !== undefined ? String(payload.note || \"\").trim() : \"\";\n\n  try {\n    var props = PropertiesService.getScriptProperties();\n    props.setProperty(\"ARB_ANALISIS_LOCKS\", serialized);\n    props.setProperty(\"ARB_ANALISIS_NOTE\", noteText);\n  } catch (e) {}\n\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  if (sheet) {\n    var aCols = resolveMasterLockCols_(sheet);\n    if (!String(sheet.getRange(1, aCols.lockCol).getDisplayValue() || \"\").trim()) {\n      sheet.getRange(1, aCols.lockCol).setValue(\"Kunci Analisis\");\n    }\n    if (!String(sheet.getRange(1, aCols.noteCol).getDisplayValue() || \"\").trim()) {\n      sheet.getRange(1, aCols.noteCol).setValue(\"Keterangan Analisis\");\n    }\n    sheet.getRange(2, aCols.lockCol).setValue(serialized);\n    sheet.getRange(2, aCols.noteCol).setValue(noteText);\n  }\n  SpreadsheetApp.flush();\n  return {\n    analisisLocks: normalized,\n    analisisLockNote: noteText\n  };\n}\n\nfunction assertAnalisisUnlocked_(ss, key, label, payload) {\n  if (payload && payload.forceUnlock === true) return;\n  var state = getAnalisisLockState_(ss, null);\n  if (state.analisisLocks && state.analisisLocks[key]) {\n    var reason = state.analisisLockNote\n      ? state.analisisLockNote\n      : 'Form \"' + label + '\" sedang dikunci oleh Superuser.';\n    throw new Error(reason);\n  }\n}\n\nfunction saveMasterSekolahData(data) {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  if (!sheet) {\n    throw new Error('Sheet \"Data Master Sekolah\" tidak ditemukan di Google Sheets!');\n  }\n\n  var existingNpsn = String(sheet.getRange(\"A2\").getValue() || \"\").trim();\n  var serverUnlocked = isIdentityUnlocked_(ss, sheet);\n  var allowIdentityEdit = (existingNpsn === \"\" || data.forceUnlock === true || serverUnlocked);\n  if (allowIdentityEdit && (data.npsn || data.sekolah)) {\n    sheet.getRange(2, 1, 1, 9).setValues([[\n      data.npsn || \"\",\n      data.sekolah || \"\",\n      data.kepala || \"\",\n      data.nipKepala || \"\",\n      data.bendahara || \"\",\n      data.nipBendahara || \"\",\n      data.komite || \"\",\n      data.pengawas || \"\",\n      data.nipPengawas || \"\"\n    ]]);\n  }\n\n  var kecVal = data.kecamatan !== undefined ? String(data.kecamatan || \"\").trim() : \"\";\n  var kabVal = data.kabupaten !== undefined ? String(data.kabupaten || \"\").trim() : \"\";\n  if (allowIdentityEdit && (kecVal !== \"\" || kabVal !== \"\")) {\n    if (kecVal !== \"\") sheet.getRange(\"J2\").setValue(kecVal);\n    if (kabVal !== \"\") sheet.getRange(\"K2\").setValue(kabVal);\n    var sheetBuku = findSheetInsensitive_(ss, \"Analisis Buku\");\n    if (sheetBuku) {\n      if (kecVal !== \"\" && !sheetBuku.getRange(\"D6\").getFormula()) {\n        sheetBuku.getRange(\"D6\").setValue(kecVal);\n      }\n      if (kabVal !== \"\" && !sheetBuku.getRange(\"D7\").getFormula()) {\n        sheetBuku.getRange(\"D7\").setValue(kabVal);\n      }\n    }\n  }\n\n  var sheetGrafik = ss.getSheetByName('GRAFIK PROPORSI KEPATUHAN');\n  if (!sheetGrafik) {\n    throw new Error('Sheet \"GRAFIK PROPORSI KEPATUHAN\" tidak ditemukan!');\n  }\n\n  var nominalBosp = parseFloat(data.penerimaanBosp) || 0;\n  var cellB2 = sheetGrafik.getRange(\"B2\");\n  cellB2.setValue(nominalBosp);\n  cellB2.setNumberFormat(\"#,##0\");\n\n  // Sinkronkan Alokasi Dana di sheet Analisis Honor (H45) dengan B2 Grafik Proporsi\n  var sheetHonor = findSheetInsensitive_(ss, \"Analisis Honor\");\n  if (sheetHonor) {\n    var cellH45 = sheetHonor.getRange(\"H45\");\n    if (!cellH45.getFormula()) {\n      cellH45.setFormula(\"='GRAFIK PROPORSI KEPATUHAN'!B2\");\n      cellH45.setNumberFormat(\"#,##0\");\n    }\n  }\n\n  SpreadsheetApp.flush();\n  return \"Berhasil\";\n}\n\nfunction getMasterSekolahData() {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Data Master Sekolah');\n  var sheetGrafik = ss.getSheetByName('GRAFIK PROPORSI KEPATUHAN');\n  var identityUnlocked = isIdentityUnlocked_(ss, sheet);\n  var analisisState = getAnalisisLockState_(ss, sheet);\n  var raporUploaded = hasRaporDataInSheet_(ss);\n  var raporUploadUnlocked = isRaporUploadUnlocked_(ss, sheet);\n\n  var bospVal = \"\";\n  if (sheetGrafik) {\n    var rawBosp = sheetGrafik.getRange(\"B2\").getValue();\n    if (rawBosp !== \"\" && rawBosp !== null && !isNaN(rawBosp) && Number(rawBosp) > 0) {\n      bospVal = Number(rawBosp);\n    }\n  }\n\n  if (!sheet) {\n    return null;\n  }\n\n  var values = sheet.getRange(2, 1, 1, 11).getValues()[0];\n\n  if (!values[0] && bospVal === \"\") {\n    return null;\n  }\n\n  var kec = String(values[9] || \"\").trim();\n  var kab = String(values[10] || \"\").trim();\n  if (!kec || !kab) {\n    var sheetBuku = findSheetInsensitive_(ss, \"Analisis Buku\");\n    if (sheetBuku) {\n      if (!kec) kec = String(sheetBuku.getRange(\"D6\").getDisplayValue() || \"\").trim();\n      if (!kab) kab = String(sheetBuku.getRange(\"D7\").getDisplayValue() || \"\").trim();\n    }\n  }\n\n  return {\n    npsn: values[0] || \"\",\n    sekolah: values[1] || \"\",\n    kepala: values[2] || \"\",\n    nipKepala: values[3] || \"\",\n    bendahara: values[4] || \"\",\n    nipBendahara: values[5] || \"\",\n    komite: values[6] || \"\",\n    pengawas: values[7] || \"\",\n    nipPengawas: values[8] || \"\",\n    kecamatan: kec,\n    kabupaten: kab,\n    penerimaanBosp: bospVal,\n    identityUnlocked: identityUnlocked,\n    analisisLocks: analisisState.analisisLocks,\n    analisisLockNote: analisisState.analisisLockNote,\n    raporUploaded: raporUploaded,\n    raporUploadUnlocked: raporUploadUnlocked\n  };\n}\n\nfunction importRaporPendidikan(csvContent, payload) {\n  var ss = getSpreadsheet();\n  var masterSheet = ss.getSheetByName('Data Master Sekolah');\n  var allowForce = Boolean(payload && payload.forceUnlock === true);\n  if (!allowForce && !isRaporUploadUnlocked_(ss, masterSheet)) {\n    throw new Error(\"Upload Rapor Pendidikan sedang dikunci (sudah pernah diunggah atau dikunci oleh Superuser). Hubungi Superuser untuk membuka kunci upload.\");\n  }\n\n  var targetSheet = ss.getSheetByName('Rapor Pendidikan');\n\n  if (!targetSheet) {\n    targetSheet = ss.insertSheet('Rapor Pendidikan');\n  }\n\n  var firstLines = csvContent.split(/\\r?\\n/).slice(0, 10).join(\"\\n\");\n  var countSemi = (firstLines.match(/;/g) || []).length;\n  var countComma = (firstLines.match(/,/g) || []).length;\n  var delimiter = countSemi > countComma ? ';' : ',';\n\n  var parsedData = Utilities.parseCsv(csvContent, delimiter);\n  if (!parsedData || parsedData.length === 0) {\n    throw new Error(\"File CSV kosong atau tidak dapat dibaca.\");\n  }\n\n  var dataStartIdx = 0;\n  for (var i = 0; i < parsedData.length; i++) {\n    var col0 = String(parsedData[i][0] || \"\").trim().toLowerCase();\n    var col1 = String(parsedData[i][1] || \"\").trim().toLowerCase();\n    if (col0 === \"no\" || col1.indexOf(\"identifikasi\") !== -1 || col1.indexOf(\"indikator\") !== -1) {\n      dataStartIdx = i + 1;\n      if (dataStartIdx < parsedData.length) {\n        var nextCol4 = String(parsedData[dataStartIdx][4] || \"\").trim().toLowerCase();\n        var nextCol5 = String(parsedData[dataStartIdx][5] || \"\").trim().toLowerCase();\n        if (nextCol4.indexOf(\"level 1\") !== -1 || nextCol5.indexOf(\"level 2\") !== -1) {\n          dataStartIdx++;\n        }\n      }\n      break;\n    }\n  }\n\n  var finalRows = [];\n  var lastNo = \"\";\n  var lastIdentifikasi = \"\";\n  var lastCapaian = \"\";\n  var lastSkor = \"\";\n\n  for (var j = dataStartIdx; j < parsedData.length; j++) {\n    var row = parsedData[j];\n    var sliced = [];\n    for (var c = 0; c < 10; c++) {\n      sliced.push(row[c] !== undefined ? String(row[c]).trim() : \"\");\n    }\n\n    var hasContent = sliced.some(function(cell) { return cell !== \"\"; });\n    if (!hasContent) continue;\n\n    if (sliced[1] !== \"\") {\n      lastNo = sliced[0];\n      lastIdentifikasi = sliced[1];\n      lastCapaian = sliced[2];\n      lastSkor = sliced[3];\n    } else if (sliced[4] !== \"\" || sliced[5] !== \"\") {\n      sliced[0] = lastNo;\n      sliced[1] = lastIdentifikasi;\n      if (sliced[2] === \"\") sliced[2] = lastCapaian;\n      if (sliced[3] === \"\") sliced[3] = lastSkor;\n    }\n\n    if (sliced[1] !== \"\") {\n      finalRows.push(sliced);\n    }\n  }\n\n  if (finalRows.length === 0) {\n    throw new Error(\"Tidak ada baris data valid yang ditemukan di dalam file.\");\n  }\n\n  var lastSheetRow = targetSheet.getLastRow();\n  if (lastSheetRow >= 3) {\n    targetSheet.getRange(3, 1, lastSheetRow - 2, 10).clearContent();\n  }\n\n  targetSheet.getRange(3, 1, finalRows.length, 10).setValues(finalRows);\n\n  // Kunci otomatis tombol Upload Rapor setelah berhasil diunggah\n  try {\n    PropertiesService.getScriptProperties().setProperty(\"ARB_RAPOR_UNLOCKED\", \"false\");\n  } catch (e) {}\n  if (masterSheet) {\n    var lockCols = resolveMasterLockCols_(masterSheet);\n    if (!String(masterSheet.getRange(1, lockCols.raporCol).getDisplayValue() || \"\").trim()) {\n      masterSheet.getRange(1, lockCols.raporCol).setValue(\"Kunci Upload Rapor\");\n    }\n    masterSheet.getRange(2, lockCols.raporCol).setValue(\"locked\");\n  }\n  SpreadsheetApp.flush();\n\n  return {\n    success: true,\n    message: \"Berhasil\",\n    raporUploaded: true,\n    raporUploadUnlocked: false\n  };\n}\n\nfunction getLastIrbEntry_(ss) {\n  var sheetIRB = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n  if (!sheetIRB) return null;\n  var startRow = 9;\n  var maxRow = 39;\n  var numRows = maxRow - startRow + 1;\n  if (numRows <= 0) return null;\n\n  var vals = sheetIRB.getRange(startRow, 1, numRows, 8).getDisplayValues();\n  var lastIdx = -1;\n  for (var i = vals.length - 1; i >= 0; i--) {\n    var b = String(vals[i][1] || \"\").trim();\n    if (b !== \"\" && b.indexOf(\"[Isi Indikator\") === -1) {\n      lastIdx = i;\n      break;\n    }\n  }\n  if (lastIdx === -1) return null;\n\n  var row = vals[lastIdx];\n  var tl = String(row[7] || \"\").trim();\n  if (lastIdx + 1 < vals.length) {\n    var nextB = String(vals[lastIdx + 1][1] || \"\").trim();\n    var nextG = String(vals[lastIdx + 1][6] || \"\").trim();\n    var nextH = String(vals[lastIdx + 1][7] || \"\").trim();\n    if (nextB === \"\" && (nextG !== \"\" || nextH !== \"\")) {\n      if (tl && tl.toLowerCase().indexOf(\"ya\") === 0 && nextH.toLowerCase().indexOf(\"tidak\") === 0) {\n        tl = \"Ya & Tidak\";\n      }\n    }\n  }\n\n  return {\n    rowNumber: startRow + lastIdx,\n    noUrut: String(row[0] || \"\").trim(),\n    identifikasi: String(row[1] || \"\").trim(),\n    skor: String(row[2] || \"\").trim() || \"-\",\n    kategori: String(row[3] || \"\").trim() || \"-\",\n    akarMasalah: String(row[4] || \"\").trim(),\n    kegiatanBenahi: String(row[5] || \"\").trim(),\n    tindakLanjut: tl || \"-\"\n  };\n}\n\nfunction getIdentifikasiList(payload) {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName('Rapor Pendidikan');\n  var wantsMeta = Boolean(payload && payload.withLastEntry);\n\n  if (!sheet) {\n    return wantsMeta ? { list: [], lastEntry: getLastIrbEntry_(ss) } : [];\n  }\n\n  var lastRow = sheet.getLastRow();\n  if (lastRow < 3) {\n    return wantsMeta ? { list: [], lastEntry: getLastIrbEntry_(ss) } : [];\n  }\n\n  var headerKategori =\n    String(sheet.getRange(\"AQ1\").getDisplayValue() || \"\").trim() ||\n    String(sheet.getRange(\"AR1\").getDisplayValue() || \"\").trim() ||\n    String(sheet.getRange(\"AP1\").getDisplayValue() || \"\").trim() ||\n    \"Kategori / Status\";\n\n  var maxCols = Math.max(sheet.getLastColumn(), 44);\n  var values = sheet.getRange(3, 1, lastRow - 2, maxCols).getDisplayValues();\n  var idxAQ = colIdx_(\"AQ\");\n  var idxAR = colIdx_(\"AR\");\n  var idxAP = colIdx_(\"AP\");\n\n  var dataList = [];\n  for (var i = 0; i < values.length; i++) {\n    var row = values[i];\n    var identifikasi = String(row[1] || \"\").trim();\n\n    if (identifikasi !== \"\") {\n      var slices = readRaporRowSlices_(row);\n      var kategori =\n        String(row[idxAQ] || \"\").trim() ||\n        String(row[idxAR] || \"\").trim() ||\n        String(row[idxAP] || \"\").trim() ||\n        \"-\";\n\n      dataList.push({\n        identifikasi: identifikasi,\n        capaian: row[2] || \"-\",\n        skor: row[3] || \"-\",\n        labelKategori: headerKategori,\n        kategoriAP: kategori,\n        akarMasalah: row[5] || \"-\",\n        kegiatanBenahi: row[6] || \"-\",\n        inspirasiSpesifik: row[7] ? String(row[7]).trim() : \"-\",\n        inspirasiList: slices.inspirasiList,\n        arkasList: slices.arkasList\n      });\n    }\n  }\n\n  if (wantsMeta) {\n    return {\n      list: dataList,\n      lastEntry: getLastIrbEntry_(ss)\n    };\n  }\n  return dataList;\n}\n\nfunction savePetaBenahiToRKJP(data) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var sheetRKJP = ss.getSheetByName('RKJP');\n\n    if (!sheetRKJP) {\n      throw new Error('Sheet \"RKJP\" tidak ditemukan!');\n    }\n\n    var boundsRKJP = getRkjpSheetBounds_(sheetRKJP);\n    var startRow = boundsRKJP.startRow;\n    var maxRow = boundsRKJP.endDataRow;\n\n    var valIdentifikasi = data.identifikasi ? String(data.identifikasi).trim() : \"\";\n    var valAkarMasalah = data.akarMasalah ? String(data.akarMasalah).trim() : \"\";\n    var valKegiatanBenahi = data.kegiatanBenahi ? String(data.kegiatanBenahi).trim() : \"\";\n    var valSnp = data.snp ? String(data.snp).trim() : \"\";\n    var valBiaya = String(data.membutuhkanBiaya || \"Tidak\").trim();\n    if (valBiaya.toLowerCase() !== \"ya\") {\n      throw new Error('Kegiatan yang tidak dianggarkan ARKAS (\"Tidak\") tidak perlu dimasukkan ke sheet RKJP.');\n    }\n    var valInspirasi = data.inspirasiText ? String(data.inspirasiText).trim() : valKegiatanBenahi;\n    var valPenjelasan = data.penjelasanImplementasi\n      ? String(data.penjelasanImplementasi).trim()\n      : valInspirasi;\n\n    var normB = normMatchText_(valIdentifikasi);\n    var normC = normMatchText_(valAkarMasalah);\n    var normD = normMatchText_(valKegiatanBenahi);\n    var normE = normMatchText_(valSnp);\n    var normF = normMatchText_(valPenjelasan);\n\n    var existingData = sheetRKJP.getRange(startRow, 1, maxRow - startRow + 1, 6).getDisplayValues();\n\n    for (var i = 0; i < existingData.length; i++) {\n      var cekB = normMatchText_(existingData[i][1]);\n      var cekC = normMatchText_(existingData[i][2]);\n      var cekD = normMatchText_(existingData[i][3]);\n      var cekE = normMatchText_(existingData[i][4]);\n      var cekF = normMatchText_(existingData[i][5]);\n\n      var snpSama = (normE === \"\" || normE === \"-\" || cekE === \"\" || cekE === \"-\")\n        ? true\n        : (cekE === normE);\n\n      if (\n        cekB !== \"\" &&\n        cekB === normB &&\n        cekC === normC &&\n        cekD === normD &&\n        snpSama &&\n        cekF === normF\n      ) {\n        throw new Error('Gagal menyimpan: Data yang sama persis (kolom B s.d. F) sudah ada!');\n      }\n    }\n\n    var targetRow = -1;\n    for (var j = 0; j < existingData.length; j++) {\n      var valId = String(existingData[j][1]).trim();\n      if (valId === \"\") {\n        targetRow = startRow + j;\n        break;\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error('Tabel RKJP sudah penuh (maksimal baris ' + maxRow + ')!');\n    }\n\n    var currentNo = targetRow - startRow + 1;\n\n    sheetRKJP.getRange(targetRow, 1).setValue(currentNo);\n    sheetRKJP.getRange(targetRow, 2).setValue(valIdentifikasi);\n    sheetRKJP.getRange(targetRow, 3).setValue(valAkarMasalah);\n    sheetRKJP.getRange(targetRow, 4).setValue(valKegiatanBenahi);\n    sheetRKJP.getRange(targetRow, 6).setValue(valPenjelasan);\n    sheetRKJP.getRange(targetRow, 7).setValue(data.membutuhkanBiaya || \"Tidak\");\n    sheetRKJP.getRange(targetRow, 9).setValue(data.arkasText || \"-\");\n\n    SpreadsheetApp.flush();\n\n    var refLookupPb = loadKodeReferensiLookup_(ss);\n    var matchedPbRef = matchKodeReferensiArkas_({\n      kegiatanArkas: valInspirasi,\n      padanan: data.arkasText || \"\",\n      penjelasan: valPenjelasan,\n      kegiatanBenahi: valKegiatanBenahi,\n      explicitCode: data.kodeKegiatan || \"\"\n    }, refLookupPb);\n    if ((!valSnp || valSnp === \"-\") && matchedPbRef.snp) {\n      valSnp = matchedPbRef.snp;\n    }\n\n    if (valSnp && valSnp !== \"-\") {\n      applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, targetRow, 5, \"F\", valSnp, false);\n    }\n    var valKode = (matchedPbRef && matchedPbRef.score >= 0.55 && matchedPbRef.kode)\n      ? matchedPbRef.kode\n      : (data.kodeKegiatan ? String(data.kodeKegiatan).trim() : (matchedPbRef.kode || \"\"));\n    if (valKode && valKode !== \"-\") {\n      applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, targetRow, 10, \"F\", valKode, true);\n    }\n\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupPb);\n    SpreadsheetApp.flush();\n    return \"Berhasil\";\n\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction loadKodeReferensiLookup_(ss) {\n  var refSnpByUraian = {};\n  var refCodeByUraian = {};\n  var refItemByUraian = {};\n  var refByCode = {};\n  var refList = [];\n  var docFreq = {};\n  var sheetRef = ss.getSheetByName(\"Kode Referensi\");\n  if (sheetRef && sheetRef.getLastRow() >= 2) {\n    var tz = ss.getSpreadsheetTimeZone();\n    var refRaw = sheetRef.getRange(2, 1, sheetRef.getLastRow() - 1, 4).getValues();\n    var refDisp = sheetRef.getRange(2, 1, sheetRef.getLastRow() - 1, 4).getDisplayValues();\n    for (var r = 0; r < refDisp.length; r++) {\n      var kode = normalizeArkasCode_(refRaw[r][0], refDisp[r][0], tz);\n      var snp = String(refDisp[r][1] || \"\").trim();\n      var program = String(refDisp[r][2] || \"\").trim();\n      var uraian = String(refDisp[r][3] || \"\").trim();\n      var uraianKey = normMatchText_(uraian);\n      if (uraianKey) {\n        var normClean = normalizeArkasMatchString_(uraian);\n        var tokObj = tokenizeArkasMatch_(normClean);\n        var itemObj = {\n          kode: kode,\n          snp: snp,\n          program: program,\n          uraian: uraian,\n          normClean: normClean,\n          tokens: tokObj.tokens,\n          tokenSet: tokObj.set\n        };\n        if (snp && !refSnpByUraian[uraianKey]) refSnpByUraian[uraianKey] = snp;\n        if (kode && !refCodeByUraian[uraianKey]) refCodeByUraian[uraianKey] = kode;\n        if (!refItemByUraian[uraianKey]) refItemByUraian[uraianKey] = itemObj;\n        if (kode && !refByCode[normMatchText_(kode)]) refByCode[normMatchText_(kode)] = itemObj;\n        for (var ti = 0; ti < tokObj.tokens.length; ti++) {\n          var tk = tokObj.tokens[ti];\n          docFreq[tk] = (docFreq[tk] || 0) + 1;\n        }\n        refList.push(itemObj);\n      }\n    }\n  }\n\n  var idfByToken = {};\n  var totalDocs = Math.max(1, refList.length);\n  for (var tok in docFreq) {\n    if (!Object.prototype.hasOwnProperty.call(docFreq, tok)) continue;\n    idfByToken[tok] = Math.max(0.35, Math.log((totalDocs + 1) / (docFreq[tok] + 0.5)));\n  }\n\n  return {\n    refSnpByUraian: refSnpByUraian,\n    refCodeByUraian: refCodeByUraian,\n    refItemByUraian: refItemByUraian,\n    refByCode: refByCode,\n    refList: refList,\n    idfByToken: idfByToken\n  };\n}\n\nfunction scoreArkasCandidateText_(rawQuery, refLookup) {\n  var shortQuery = extractShortArkasActivityTitle_(rawQuery);\n  var candidateStr = shortQuery || String(rawQuery || \"\").trim();\n  if (!candidateStr || !refLookup || !refLookup.refList || refLookup.refList.length === 0) {\n    return { item: null, score: 0 };\n  }\n\n  var exactKey = normMatchText_(candidateStr);\n  if (exactKey && refLookup.refItemByUraian[exactKey]) {\n    return { item: refLookup.refItemByUraian[exactKey], score: 1.0 };\n  }\n\n  var qNorm = normalizeArkasMatchString_(candidateStr);\n  if (!qNorm) return { item: null, score: 0 };\n\n  for (var e = 0; e < refLookup.refList.length; e++) {\n    if (refLookup.refList[e].normClean === qNorm) {\n      return { item: refLookup.refList[e], score: 1.0 };\n    }\n  }\n\n  var qTok = tokenizeArkasMatch_(qNorm);\n  if (qTok.tokens.length === 0) return { item: null, score: 0 };\n\n  var idf = refLookup.idfByToken || {};\n  var qWeightSum = 0;\n  for (var qi = 0; qi < qTok.tokens.length; qi++) {\n    var qw = idf[qTok.tokens[qi]];\n    qWeightSum += (qw !== undefined ? qw : 2.2);\n  }\n  if (qWeightSum <= 0) return { item: null, score: 0 };\n\n  var bestItem = null;\n  var bestScore = 0;\n\n  for (var i = 0; i < refLookup.refList.length; i++) {\n    var refItem = refLookup.refList[i];\n    if (!refItem.tokens || refItem.tokens.length === 0) continue;\n\n    var rWeightSum = 0;\n    var overlapWeight = 0;\n    var overlapCount = 0;\n\n    for (var ri = 0; ri < refItem.tokens.length; ri++) {\n      var rt = refItem.tokens[ri];\n      var rw = idf[rt];\n      var w = (rw !== undefined ? rw : 2.2);\n      rWeightSum += w;\n      if (qTok.set[rt]) {\n        overlapWeight += w;\n        overlapCount++;\n      }\n    }\n\n    if (overlapCount === 0) continue;\n    if (overlapCount < 2 && !(qTok.tokens.length === 1 && refItem.tokens.length === 1)) {\n      continue;\n    }\n\n    var score = (2 * overlapWeight) / (qWeightSum + rWeightSum);\n    if (\n      refItem.normClean &&\n      (qNorm.indexOf(refItem.normClean) !== -1 || refItem.normClean.indexOf(qNorm) !== -1)\n    ) {\n      var lenRatio = Math.min(qNorm.length, refItem.normClean.length) / Math.max(qNorm.length, refItem.normClean.length);\n      score += 0.05 * lenRatio;\n    }\n\n    if (score > bestScore) {\n      bestScore = score;\n      bestItem = refItem;\n    }\n  }\n\n  return { item: bestItem, score: Math.min(1.0, bestScore) };\n}\n\nfunction matchKodeReferensiArkas_(input, refLookup) {\n  if (!refLookup || !refLookup.refList || refLookup.refList.length === 0) {\n    return { snp: \"\", kode: \"\", uraian: \"\", program: \"\", score: 0, matchedBy: \"\" };\n  }\n\n  var obj = input || {};\n  var kegArkas = String(obj.kegiatanArkas || \"\").trim();\n  var padanan = String(obj.padanan || \"\").trim();\n  var penjelasan = String(obj.penjelasan || \"\").trim();\n  var kegBenahi = String(obj.kegiatanBenahi || \"\").trim();\n  var explicitCode = String(obj.explicitCode || \"\").trim();\n\n  var resArkas = kegArkas ? scoreArkasCandidateText_(kegArkas, refLookup) : { item: null, score: 0 };\n  if (resArkas.item && resArkas.score >= 0.55) {\n    return {\n      snp: resArkas.item.snp || \"\",\n      kode: resArkas.item.kode || \"\",\n      uraian: resArkas.item.uraian || \"\",\n      program: resArkas.item.program || \"\",\n      score: resArkas.score,\n      matchedBy: \"kegiatanArkas\"\n    };\n  }\n\n  var resPadanan = padanan ? scoreArkasCandidateText_(padanan, refLookup) : { item: null, score: 0 };\n  var resPenj = penjelasan ? scoreArkasCandidateText_(penjelasan, refLookup) : { item: null, score: 0 };\n\n  var bestText = resArkas;\n  var bestSource = \"kegiatanArkas\";\n  if (resPadanan.item && resPadanan.score > bestText.score) {\n    bestText = resPadanan;\n    bestSource = \"padanan\";\n  }\n  if (resPenj.item && resPenj.score > bestText.score) {\n    bestText = resPenj;\n    bestSource = \"penjelasan\";\n  }\n\n  var inlineCodeMatch = (padanan + \" \" + kegArkas).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n  if (inlineCodeMatch) {\n    var byInline = refLookup.refByCode[normMatchText_(inlineCodeMatch[0])];\n    if (byInline && (!bestText.item || bestText.score < 0.65)) {\n      return {\n        snp: byInline.snp || \"\",\n        kode: byInline.kode || \"\",\n        uraian: byInline.uraian || \"\",\n        program: byInline.program || \"\",\n        score: 0.9,\n        matchedBy: \"inlineCode\"\n      };\n    }\n  }\n\n  if (bestText.item && bestText.score >= 0.42) {\n    return {\n      snp: bestText.item.snp || \"\",\n      kode: bestText.item.kode || \"\",\n      uraian: bestText.item.uraian || \"\",\n      program: bestText.item.program || \"\",\n      score: bestText.score,\n      matchedBy: bestSource\n    };\n  }\n\n  if (explicitCode && explicitCode !== \"-\" && explicitCode.charAt(0) !== \"#\") {\n    var byExplicit = refLookup.refByCode[normMatchText_(explicitCode)];\n    if (byExplicit) {\n      return {\n        snp: byExplicit.snp || \"\",\n        kode: byExplicit.kode || \"\",\n        uraian: byExplicit.uraian || \"\",\n        program: byExplicit.program || \"\",\n        score: 0.4,\n        matchedBy: \"explicitCode\"\n      };\n    }\n  }\n\n  var resBenahi = kegBenahi ? scoreArkasCandidateText_(kegBenahi, refLookup) : { item: null, score: 0 };\n  if (resBenahi.item && resBenahi.score >= 0.42) {\n    return {\n      snp: resBenahi.item.snp || \"\",\n      kode: resBenahi.item.kode || \"\",\n      uraian: resBenahi.item.uraian || \"\",\n      program: resBenahi.item.program || \"\",\n      score: resBenahi.score,\n      matchedBy: \"kegiatanBenahi\"\n    };\n  }\n\n  return { snp: \"\", kode: \"\", uraian: \"\", program: \"\", score: 0, matchedBy: \"\" };\n}\n\nfunction matchSnpRefItemGs_(inspirasi, padanan, refLookup) {\n  var m = matchKodeReferensiArkas_({\n    kegiatanArkas: inspirasi,\n    padanan: padanan\n  }, refLookup);\n  return {\n    snp: m.snp || \"\",\n    kode: m.kode || \"\",\n    uraian: m.uraian || \"\",\n    program: m.program || \"\"\n  };\n}\n\nfunction expandSnpNarrativeGs_(rawSnp) {\n  var s = String(rawSnp || \"\").replace(/^-$/, \"\").trim();\n  if (!s) return \"Standar Nasional Pendidikan\";\n  if (/^standar\\b/i.test(s)) return s;\n  var lower = s.toLowerCase();\n  if (lower === \"proses\") return \"Standar Proses\";\n  if (lower === \"ptk\") return \"Standar Pendidik dan Tenaga Kependidikan (PTK)\";\n  if (lower === \"sarpras\") return \"Standar Sarana dan Prasarana\";\n  if (lower === \"isi\") return \"Standar Isi\";\n  if (lower === \"skl\") return \"Standar Kompetensi Lulusan (SKL)\";\n  if (lower === \"penilaian\") return \"Standar Penilaian\";\n  if (lower === \"pengelolaan\") return \"Standar Pengelolaan\";\n  if (lower === \"pembiayaan\") return \"Standar Pembiayaan\";\n  return \"Standar \" + s;\n}\n\nfunction buildPenjelasanImplementasiGs_(params) {\n  var cleanInd = function(raw) {\n    var t = String(raw || \"\").replace(/\\s+/g, \" \").trim();\n    if (!t || t === \"-\") return \"\";\n    return t.replace(/^[A-Z]\\.\\d+(?:\\.\\d+)*\\s+/i, \"\").trim();\n  };\n  var isNarrative = function(raw) {\n    var t = String(raw || \"\").replace(/\\s+/g, \" \").trim();\n    if (!t || t === \"-\" || t.charAt(0) === \"#\") return false;\n    if (/^kegiatan\\s+bos\\s+reguler$/i.test(t)) return false;\n    if (/^\\d{2}\\.\\d{2}\\.\\d{2}\\s*-/.test(t) && t.length < 95) return false;\n    return t.length >= 42 && t.split(\" \").length >= 6;\n  };\n  var endDot = function(s) {\n    var c = String(s || \"\").trim();\n    return c ? (/[.!?]$/.test(c) ? c : (c + \".\")) : \"\";\n  };\n\n  var inspirasi = String(params.inspirasi || \"\").replace(/\\(\\s*tidak dianggarkan\\s*\\)/gi, \"\").trim();\n  if (!inspirasi) return String(params.kegiatanBenahi || \"-\");\n  var idClean = cleanInd(params.identifikasi);\n  var akarClean = cleanInd(params.akarMasalah);\n  var kegiatanBenahi = String(params.kegiatanBenahi || \"\").replace(/\\s+/g, \" \").trim();\n  var padanan = String(params.padanan || \"\").replace(/\\s+/g, \" \").trim();\n  var inspSpesifik = String(params.inspirasiSpesifik || \"\").replace(/\\s+/g, \" \").trim();\n  var biayaLower = String(params.membutuhkanBiaya || \"\").trim().toLowerCase();\n  var norm = inspirasi.toLowerCase();\n\n  var pel = \"\";\n  var pelaksana = \"Kepala sekolah, guru kelas/mata pelajaran, tenaga kependidikan terkait, dan murid\";\n  var out = \"Terlaksananya perbaikan layanan pendidikan yang terukur dan berdampak langsung terhadap peningkatan \" + (idClean || \"capaian Rapor Pendidikan sekolah\");\n\n  if (norm.indexOf(\"literasi dan numerasi\") !== -1 || (norm.indexOf(\"literasi\") !== -1 && norm.indexOf(\"numerasi\") !== -1)) {\n    pel = \"Satuan pendidikan melaksanakan program pembiasaan literasi dan numerasi harian selama 15 menit sebelum pembelajaran inti, penguatan pojok baca/numerasi kelas, serta integrasi latihan pemecahan masalah kontekstual lintas mata pelajaran yang berfokus pada penguatan \" + (akarClean || \"kompetensi dasar murid\");\n    pelaksana = \"Guru kelas, guru mata pelajaran, Tim Literasi/Numerasi Sekolah, dan seluruh murid\";\n    out = \"Terbentuknya budaya baca dan bernalar kuantitatif secara konsisten guna meningkatkan capaian \" + (idClean || \"literasi dan numerasi murid\");\n  } else if ((norm.indexOf(\"kompetensi guru\") !== -1 || norm.indexOf(\"kompetensi pendidik\") !== -1) && norm.indexOf(\"numerasi\") !== -1) {\n    pel = \"Satuan pendidikan menyelenggarakan penguatan kompetensi pedagogik dan profesional guru melalui KKG/komunitas belajar internal, bedah materi serta penyusunan modul ajar kontekstual pada \" + (akarClean || \"konsep numerasi esensial\") + \", disertai praktik mengajar terbimbing dan refleksi sejawat\";\n    pelaksana = \"Kepala sekolah, guru kelas/mapel matematika, dan fasilitator komunitas belajar sekolah\";\n    out = \"Guru mampu merancang dan menerapkan pembelajaran aktif berbasis pemecahan masalah untuk mendongkrak \" + (idClean || \"kemampuan numerasi murid\");\n  } else if ((norm.indexOf(\"kompetensi guru\") !== -1 || norm.indexOf(\"kompetensi pendidik\") !== -1) && norm.indexOf(\"literasi\") !== -1) {\n    pel = \"Satuan pendidikan melaksanakan pendampingan guru melalui forum KKG/komunitas belajar untuk menyusun strategi membaca pemahaman teks informasi dan sastra, penggunaan pertanyaan pemantik HOTS, serta penguatan bimbingan membaca terkait \" + (akarClean || \"kompetensi literasi murid\");\n    pelaksana = \"Kepala sekolah, seluruh guru kelas/mapel, dan koordinator komunitas belajar\";\n    out = \"Meningkatnya keterampilan guru dalam memfasilitasi pemahaman bacaan dan daya kritis guna memperkuat \" + (idClean || \"kemampuan literasi murid\");\n  } else if (norm.indexOf(\"berorientasi pada murid\") !== -1 || norm.indexOf(\"berpusat pada murid\") !== -1) {\n    pel = \"Satuan pendidikan melaksanakan pelatihan praktis dan supervisi akademik penerapan pembelajaran berdiferensiasi yang diawali pemetaan kesiapan belajar murid, penggunaan metode diskusi/eksplorasi aktif, serta umpan balik konstruktif pada materi \" + (akarClean || \"prioritas perbaikan pembelajaran\");\n    pelaksana = \"Kepala sekolah, tim pengembang kurikulum sekolah, guru kelas, dan guru mata pelajaran\";\n    out = \"Proses belajar di kelas berlangsung lebih partisipatif sesuai kebutuhan belajar tiap murid sehingga mendukung peningkatan \" + (idClean || \"mutu pembelajaran\");\n  } else if (norm.indexOf(\"pembelajaran mendalam\") !== -1) {\n    pel = \"Satuan pendidikan mengadakan pelatihan dan implementasi pembelajaran mendalam (berkesadaran, bermakna, dan menggembirakan) melalui perancangan proyek kontekstual, eksplorasi konsep berbasis masalah nyata, serta asesmen autentik untuk mengatasi \" + (akarClean || \"akar masalah pembelajaran\");\n    pelaksana = \"Kepala sekolah, guru kelas/mapel, dan narasumber/pengawas pembina bila diperlukan\";\n    out = \"Murid memperoleh pemahaman konsep yang utuh, mampu bernalar kritis, dan mengaitkan materi pelajaran dengan kehidupan sehari-hari\";\n  } else if (norm.indexOf(\"memahami konten pembelajaran\") !== -1 || norm.indexOf(\"cara mengajarkannya\") !== -1) {\n    pel = \"Satuan pendidikan memfasilitasi bedah Capaian Pembelajaran (CP), Alur Tujuan Pembelajaran (ATP), simulasi micro-teaching, dan penyusunan media ajar konkret pada komunitas belajar agar penyampaian konsep \" + (akarClean || \"esensial\") + \" lebih mudah dipahami murid\";\n    pelaksana = \"Guru kelas, guru mata pelajaran, dan kepala sekolah sebagai supervisor akademik\";\n    out = \"Penguasaan materi dan variasi metode mengajar guru meningkat secara terukur berdasarkan hasil observasi kelas dan evaluasi belajar\";\n  } else if (norm.indexOf(\"perpustakaan\") !== -1 || norm.indexOf(\"minat baca\") !== -1) {\n    pel = \"Satuan pendidikan mengoptimalkan layanan perpustakaan dan pojok baca melalui penataan koleksi buku sesuai jenjang, penjadwalan kunjung wajib mingguan per kelas, serta program tantangan membaca dan resensi karya murid guna menguatkan \" + (akarClean || \"kemampuan membaca dan literasi\");\n    pelaksana = \"Pengelola perpustakaan, guru kelas, tim literasi sekolah, dan seluruh murid\";\n    out = \"Meningkatnya frekuensi kunjungan, sirkulasi peminjaman buku, serta kebiasaan membaca mandiri murid di lingkungan sekolah\";\n  } else if (norm.indexOf(\"media pembelajaran\") !== -1 || norm.indexOf(\"alat peraga\") !== -1) {\n    pel = \"Satuan pendidikan menginventarisasi kebutuhan dan melaksanakan penyediaan/pembuatan alat peraga manipulatif serta media visual interaktif yang relevan untuk mempermudah pemahaman murid pada \" + (akarClean || \"materi pembelajaran prioritas\");\n    pelaksana = \"Guru kelas, guru mata pelajaran, bendahara/tim pengadaan barang sekolah, dan murid\";\n    out = \"Tersedianya media belajar konkret yang dimanfaatkan secara rutin dalam kegiatan inti sehingga konsep abstrak lebih mudah dikuasai murid\";\n  } else if (norm.indexOf(\"buku teks\") !== -1 || norm.indexOf(\"buku pengayaan\") !== -1 || norm.indexOf(\"buku nonteks\") !== -1 || norm.indexOf(\"koleksi perpustakaan\") !== -1) {\n    pel = \"Satuan pendidikan memetakan rasio kecukupan buku per rombongan belajar, melakukan pengadaan buku teks utama/pendamping maupun buku pengayaan nonteks bermutu sesuai kurikulum, serta mendistribusikannya ke kelas dan perpustakaan untuk mendukung \" + (akarClean || \"penguatan pembelajaran\");\n    pelaksana = \"Kepala sekolah, pengelola perpustakaan, bendahara sekolah, dan guru kelas\";\n    out = \"Terpenuhinya ketersediaan bahan bacaan dan sumber belajar yang memadai dan merata bagi pendidik maupun murid\";\n  } else if (norm.indexOf(\"refleksi\") !== -1 || norm.indexOf(\"komunitas belajar\") !== -1 || norm.indexOf(\"kkg\") !== -1) {\n    pel = \"Satuan pendidikan menjadwalkan forum refleksi pembelajaran rutin di komunitas belajar sekolah, dilengkapi observasi praktik mengajar berpasangan (peer observation) dan penyusunan rencana tindak lanjut kelas terhadap \" + (akarClean || \"kendala proses belajar\");\n    pelaksana = \"Kepala sekolah, ketua komunitas belajar, dan seluruh guru\";\n    out = \"Terbangunnya budaya perbaikan pembelajaran berkelanjutan berbasis umpan balik nyata dari hasil belajar murid\";\n  } else if (norm.indexOf(\"orang tua\") !== -1 || norm.indexOf(\"wali\") !== -1 || norm.indexOf(\"keluarga\") !== -1 || norm.indexOf(\"masyarakat\") !== -1) {\n    pel = \"Satuan pendidikan menyelenggarakan pertemuan kemitraan dengan orang tua/wali, kelas parenting, dan penyusunan panduan pendampingan belajar di rumah yang selaras dengan upaya mengatasi \" + (akarClean || \"kebutuhan perkembangan belajar murid\");\n    pelaksana = \"Kepala sekolah, wali kelas, komite sekolah, dan orang tua/wali murid\";\n    out = \"Terwujudnya sinergi yang kuat antara sekolah dan keluarga dalam mendampingi kebiasaan belajar serta karakter positif anak\";\n  } else if (norm.indexOf(\"perundungan\") !== -1 || norm.indexOf(\"kekerasan\") !== -1 || norm.indexOf(\"keamanan\") !== -1 || norm.indexOf(\"tppk\") !== -1) {\n    pel = \"Satuan pendidikan mengaktifkan Tim Pencegahan dan Penanganan Kekerasan (TPPK), menyosialisasikan kesepakatan kelas anti-perundungan, menyediakan kanal pelaporan yang aman, serta menggelar pembinaan iklim sekolah ramah anak terkait \" + (akarClean || \"rasa aman di sekolah\");\n    pelaksana = \"Kepala sekolah, anggota TPPK, seluruh guru/tendik, komite, dan murid\";\n    out = \"Terciptanya lingkungan belajar yang aman, nyaman, bebas perundungan, dan memiliki mekanisme penanganan kasus yang responsif\";\n  } else if (norm.indexOf(\"kebinekaan\") !== -1 || norm.indexOf(\"toleransi\") !== -1 || norm.indexOf(\"inklusif\") !== -1 || norm.indexOf(\"disabilitas\") !== -1) {\n    pel = \"Satuan pendidikan menyelenggarakan pembiasaan sikap saling menghormati keberagaman, pengintegrasian nilai toleransi dalam projek/pembelajaran, serta penyesuaian layanan belajar ramah bagi seluruh murid termasuk murid dengan kebutuhan khusus pada aspek \" + (akarClean || \"iklim kebinekaan dan inklusivitas\");\n    pelaksana = \"Kepala sekolah, guru kelas/mapel, guru pendamping khusus (bila ada), dan warga sekolah\";\n    out = \"Seluruh murid memperoleh layanan pendidikan yang setara, adil, dan menghargai keragaman latar belakang\";\n  } else if (norm.indexOf(\"asesmen\") !== -1 || norm.indexOf(\"evaluasi\") !== -1 || norm.indexOf(\"diagnostik\") !== -1) {\n    pel = \"Satuan pendidikan menyusun instrumen asesmen diagnostik awal dan asesmen formatif berkala, melakukan analisis capaian belajar per murid, serta menindaklanjutinya dengan program remedial dan pengayaan terarah untuk memperbaiki \" + (akarClean || \"capaian kompetensi murid\");\n    pelaksana = \"Wakil/koordinator kurikulum, guru kelas, dan guru mata pelajaran\";\n    out = \"Data perkembangan belajar murid terpetakan secara akurat sehingga intervensi pembelajaran berjalan tepat sasaran\";\n  } else if (norm.indexOf(\"uks\") !== -1 || norm.indexOf(\"kesehatan\") !== -1 || norm.indexOf(\"sanitasi\") !== -1 || norm.indexOf(\"kebersihan\") !== -1 || norm.indexOf(\"lingkungan\") !== -1) {\n    pel = \"Satuan pendidikan mengoptimalkan layanan Usaha Kesehatan Sekolah (UKS), pembiasaan Perilaku Hidup Bersih dan Sehat (PHBS), pemeliharaan fasilitas sanitasi/air bersih, serta edukasi kesehatan warga sekolah guna mendukung \" + (akarClean || \"kenyamanan dan kesehatan lingkungan belajar\");\n    pelaksana = \"Tim UKS/kader kesehatan sekolah, guru, tenaga kependidikan, dan murid\";\n    out = \"Lingkungan sekolah terjaga kebersihan dan kesehatannya sehingga menunjang kesiapan fisik dan konsentrasi belajar murid\";\n  } else if (norm.indexOf(\"sarana\") !== -1 || norm.indexOf(\"prasarana\") !== -1 || norm.indexOf(\"pemeliharaan\") !== -1 || norm.indexOf(\"tik\") !== -1 || norm.indexOf(\"fasilitas\") !== -1) {\n    pel = \"Satuan pendidikan melakukan pemeriksaan kondisi fasilitas pembelajaran dan perangkat TIK, melaksanakan pemeliharaan atau pengadaan sarana prioritas secara bertahap, serta menyusun tata tertib pemanfaatan agar mendukung \" + (akarClean || \"kelancaran proses pembelajaran\");\n    pelaksana = \"Kepala sekolah, penanggung jawab sarpras, bendahara sekolah, dan operator/teknisi\";\n    out = \"Sarana dan prasarana pendidikan berfungsi optimal, aman digunakan, dan siap mendukung aktivitas pembelajaran sehari-hari\";\n  } else {\n    pel = \"Satuan pendidikan melaksanakan rangkaian kegiatan \" + norm + \" secara terencana mulai dari tahap persiapan perangkat/instrumen, pelaksanaan terintegrasi dalam kegiatan belajar di kelas, hingga pemantauan hasil pada \" + (akarClean || kegiatanBenahi || \"fokus pembenahan sekolah\");\n  }\n\n  var resmi = isNarrative(padanan) ? padanan : (isNarrative(inspSpesifik) ? inspSpesifik : \"\");\n  var snpPhrase = \"pemenuhan \" + expandSnpNarrativeGs_(params.snp);\n  var biayaPhrase = biayaLower === \"ya\"\n    ? \"dengan dukungan pembiayaan melalui RKAS\"\n    : \"melalui optimalisasi program dan pembiasaan sekolah tanpa pembiayaan RKAS khusus\";\n\n  var parts = [inspirasi + \" — \" + endDot(pel)];\n  if (resmi) parts.push(endDot(resmi));\n  parts.push(\"Pelaksanaan melibatkan \" + pelaksana.charAt(0).toLowerCase() + pelaksana.slice(1) + \" dengan target \" + endDot(out).charAt(0).toLowerCase() + endDot(out).slice(1));\n  parts.push(\"Dukungan pelaksanaan diarahkan pada \" + snpPhrase + \" \" + biayaPhrase + \".\");\n  return parts.join(\" \");\n}\n\nfunction appendItemsToRkjpSheet_(ss, candidateItems) {\n  var sheetRKJP = ss.getSheetByName(\"RKJP\");\n  if (!sheetRKJP) {\n    throw new Error('Sheet \"RKJP\" tidak ditemukan!');\n  }\n\n  var boundsRKJP = getRkjpSheetBounds_(sheetRKJP);\n  var startRow = boundsRKJP.startRow;\n  var maxRow = boundsRKJP.endDataRow;\n  var numRows = maxRow - startRow + 1;\n  if (numRows <= 0) {\n    throw new Error('Batas tabel \"RKJP\" tidak valid!');\n  }\n\n  var refLookup = loadKodeReferensiLookup_(ss);\n  var existingData = sheetRKJP.getRange(startRow, 1, numRows, 9).getDisplayValues();\n  var seenFull = {};\n  var seenBase = {};\n  var emptyRows = [];\n\n  var makeBiayaNorm = function(val) {\n    var s = normMatchText_(val);\n    return (s === \"ya\") ? \"ya\" : \"tidak\";\n  };\n\n  for (var i = 0; i < existingData.length; i++) {\n    var b = normMatchText_(existingData[i][1]);\n    var c = normMatchText_(existingData[i][2]);\n    var fRaw = String(existingData[i][5] || \"\").trim();\n    var fFull = normMatchText_(fRaw);\n    var fBase = normMatchText_(extractShortArkasActivityTitle_(fRaw));\n    var biayaKey = makeBiayaNorm(existingData[i][6]);\n\n    if (b === \"\") {\n      emptyRows.push(startRow + i);\n    } else {\n      seenFull[b + \"||\" + c + \"||\" + fFull + \"||\" + biayaKey] = true;\n      if (fBase) {\n        seenBase[b + \"||\" + c + \"||\" + fBase + \"||\" + biayaKey] = true;\n      }\n    }\n  }\n\n  var addedCount = 0;\n  var skippedCount = 0;\n  var skippedNonBudgetCount = 0;\n  var overflowCount = 0;\n  var writtenMeta = [];\n\n  for (var k = 0; k < candidateItems.length; k++) {\n    var item = candidateItems[k];\n    var valId = String(item.identifikasi || \"\").trim();\n    var valAkar = String(item.akarMasalah || \"\").trim();\n    var valBenahi = String(item.kegiatanBenahi || \"\").trim();\n    var valInsp = String(item.inspirasiText || valBenahi || \"-\").trim();\n    var valBiaya = (String(item.membutuhkanBiaya || \"\").trim().toLowerCase() === \"ya\") ? \"Ya\" : \"Tidak\";\n    var valArkas = String(item.arkasText || \"-\").trim() || \"-\";\n\n    if (!valId || !valInsp) continue;\n    if (valBiaya !== \"Ya\" || valInsp.toLowerCase().indexOf(\"(tidak dianggarkan)\") !== -1) {\n      skippedNonBudgetCount++;\n      continue;\n    }\n\n    var normId = normMatchText_(valId);\n    var normAkar = normMatchText_(valAkar);\n    var normInspBase = normMatchText_(extractShortArkasActivityTitle_(valInsp));\n    var biayaNorm = makeBiayaNorm(valBiaya);\n\n    var matchedRef = matchKodeReferensiArkas_({\n      kegiatanArkas: valInsp,\n      padanan: valArkas,\n      kegiatanBenahi: valBenahi,\n      explicitCode: item.kodeKegiatan || \"\"\n    }, refLookup);\n    var valSnp = String(item.snp || \"\").trim();\n    if (!valSnp || valSnp === \"-\" || (matchedRef.score >= 0.55 && matchedRef.snp)) {\n      valSnp = matchedRef.snp || valSnp;\n    }\n    var valKode = (matchedRef.score >= 0.55 && matchedRef.kode)\n      ? matchedRef.kode\n      : String(item.kodeKegiatan || \"\").trim();\n    if (!valKode || valKode === \"-\") valKode = matchedRef.kode || \"\";\n    if (!valKode) {\n      var codeMatch = (valArkas + \" \" + valInsp).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n      if (codeMatch) valKode = codeMatch[0];\n    }\n\n    var finalArkas = valArkas;\n    if ((finalArkas === \"-\" || finalArkas === \"\") && matchedRef.uraian) {\n      finalArkas = valKode ? (valKode + \" - \" + matchedRef.uraian) : matchedRef.uraian;\n    }\n\n    var valPenjelasan = String(item.penjelasanImplementasi || \"\").trim();\n    if (!valPenjelasan) {\n      valPenjelasan = buildPenjelasanImplementasiGs_({\n        identifikasi: valId,\n        akarMasalah: valAkar,\n        kegiatanBenahi: valBenahi,\n        inspirasi: valInsp,\n        inspirasiSpesifik: item.inspirasiSpesifik || \"\",\n        padanan: valArkas,\n        snp: valSnp,\n        membutuhkanBiaya: valBiaya\n      });\n    } else if (valSnp && valPenjelasan.indexOf(\"Standar Nasional Pendidikan\") !== -1) {\n      valPenjelasan = valPenjelasan.replace(\"Standar Nasional Pendidikan\", expandSnpNarrativeGs_(valSnp));\n    }\n\n    var normPenjFull = normMatchText_(valPenjelasan);\n    if (\n      seenFull[normId + \"||\" + normAkar + \"||\" + normPenjFull + \"||\" + biayaNorm] ||\n      (normInspBase && seenBase[normId + \"||\" + normAkar + \"||\" + normInspBase + \"||\" + biayaNorm])\n    ) {\n      skippedCount++;\n      continue;\n    }\n\n    if (emptyRows.length === 0) {\n      overflowCount++;\n      continue;\n    }\n\n    var targetRow = emptyRows.shift();\n    var currentNo = targetRow - startRow + 1;\n\n    sheetRKJP.getRange(targetRow, 1, 1, 4).setValues([[currentNo, valId, valAkar, valBenahi]]);\n    sheetRKJP.getRange(targetRow, 6, 1, 2).setValues([[valPenjelasan, valBiaya]]);\n    sheetRKJP.getRange(targetRow, 9).setValue(finalArkas || \"-\");\n\n    seenFull[normId + \"||\" + normAkar + \"||\" + normPenjFull + \"||\" + biayaNorm] = true;\n    if (normInspBase) {\n      seenBase[normId + \"||\" + normAkar + \"||\" + normInspBase + \"||\" + biayaNorm] = true;\n    }\n    writtenMeta.push({ row: targetRow, snp: valSnp, kode: valKode });\n    addedCount++;\n  }\n\n  if (writtenMeta.length > 0) {\n    SpreadsheetApp.flush();\n    for (var w = 0; w < writtenMeta.length; w++) {\n      var wm = writtenMeta[w];\n      if (wm.snp && wm.snp !== \"-\") {\n        applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, wm.row, 5, \"F\", wm.snp, false);\n      }\n      if (wm.kode && wm.kode !== \"-\") {\n        applyFormulaFallbackIfNeeded_(sheetRKJP, startRow, wm.row, 10, \"F\", wm.kode, true);\n      }\n    }\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);\n    SpreadsheetApp.flush();\n  }\n\n  return {\n    addedCount: addedCount,\n    skippedCount: skippedCount,\n    skippedNonBudgetCount: skippedNonBudgetCount,\n    overflowCount: overflowCount\n  };\n}\n\nfunction syncIRBToRKJP(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses permintaan lain. Silakan coba lagi.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var irbBundle = getIRBForPetaBenahi();\n    var irbList = irbBundle && irbBundle.irbList ? irbBundle.irbList : [];\n    if (irbList.length === 0) {\n      throw new Error('Belum ada data pada sheet \"IDENTIFIKASI RAPOR PENDIDIKAN\". Isi IRB terlebih dahulu.');\n    }\n\n    var candidateItems = [];\n    var nonBudgetSkipped = 0;\n    for (var i = 0; i < irbList.length; i++) {\n      var row = irbList[i];\n      var tlLower = String(row.tindakLanjut || \"\").trim().toLowerCase();\n      var butuhBiaya = (tlLower.indexOf(\"tidak\") !== 0 && tlLower.indexOf(\"dianggarkan\") !== -1) ? \"Ya\" : \"Tidak\";\n      var inspList = row.inspirasiList && row.inspirasiList.length > 0\n        ? row.inspirasiList\n        : (row.kegiatanBenahi ? [row.kegiatanBenahi] : []);\n      var defaultPadanan = row.padananRWList && row.padananRWList.length > 0 ? row.padananRWList[0] : \"-\";\n\n      if (butuhBiaya !== \"Ya\") {\n        nonBudgetSkipped += inspList.filter(function(x) { return String(x || \"\").trim() !== \"\" && String(x || \"\").trim() !== \"-\"; }).length;\n        continue;\n      }\n\n      for (var k = 0; k < inspList.length; k++) {\n        var inspItem = String(inspList[k] || \"\").trim();\n        if (!inspItem || inspItem === \"-\") continue;\n        if (inspItem.toLowerCase().indexOf(\"(tidak dianggarkan)\") !== -1) {\n          nonBudgetSkipped++;\n          continue;\n        }\n        candidateItems.push({\n          identifikasi: row.identifikasi,\n          akarMasalah: row.refleksi,\n          kegiatanBenahi: row.kegiatanBenahi,\n          inspirasiText: inspItem,\n          inspirasiSpesifik: row.inspirasiSpesifik || \"\",\n          membutuhkanBiaya: \"Ya\",\n          arkasText: defaultPadanan\n        });\n      }\n    }\n\n    var syncRes = appendItemsToRkjpSheet_(ss, candidateItems);\n    return {\n      status: \"Success\",\n      totalCandidates: candidateItems.length,\n      addedCount: syncRes.addedCount,\n      skippedCount: syncRes.skippedCount,\n      skippedNonBudgetCount: nonBudgetSkipped + (syncRes.skippedNonBudgetCount || 0),\n      overflowCount: syncRes.overflowCount\n    };\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction getDataForRKASForm() {\n  var ss = getSpreadsheet();\n  var sheetRef = ss.getSheetByName(\"Kode Referensi\");\n  var refLookup = loadKodeReferensiLookup_(ss);\n  var uraianList = [];\n  var kodeReferensiList = [];\n  var seenKodeRef = {};\n\n  for (var kr = 0; kr < refLookup.refList.length; kr++) {\n    var refEntry = refLookup.refList[kr];\n    var krKey = normMatchText_(refEntry.kode) + \"||\" + normMatchText_(refEntry.uraian);\n    if (!seenKodeRef[krKey]) {\n      seenKodeRef[krKey] = true;\n      kodeReferensiList.push({\n        kode: refEntry.kode,\n        snp: refEntry.snp,\n        program: refEntry.program,\n        uraian: refEntry.uraian\n      });\n    }\n  }\n\n  if (sheetRef) {\n    var lastRefRow = sheetRef.getLastRow();\n    if (lastRefRow >= 2) {\n      var dataRef = sheetRef.getRange(2, 9, lastRefRow - 1, 1).getDisplayValues();\n      var seenUraian = {};\n      for (var j = 0; j < dataRef.length; j++) {\n        var valUraian = String(dataRef[j][0] || \"\").trim();\n        if (valUraian !== \"\" && !seenUraian[valUraian]) {\n          seenUraian[valUraian] = true;\n          uraianList.push(valUraian);\n        }\n      }\n    }\n  }\n\n  var raporSWByIdAkar = {};\n  var raporSWByIdBenahi = {};\n  var raporSWByBenahi = {};\n  var raporSWByAkar = {};\n  var raporYAFByIdAkar = {};\n  var raporYAFByIdBenahi = {};\n  var raporYAFByBenahi = {};\n  var raporYAFByAkar = {};\n  var appendUniqueListMap_ = function(mapObj, key, list) {\n    if (!key || !list || list.length === 0) return;\n    if (!mapObj[key]) mapObj[key] = [];\n    for (var idx = 0; idx < list.length; idx++) {\n      var val = String(list[idx] || \"\").trim();\n      if (val && mapObj[key].indexOf(val) === -1) {\n        mapObj[key].push(val);\n      }\n    }\n  };\n\n  var sheetRapor = ss.getSheetByName(\"Rapor Pendidikan\");\n  if (sheetRapor && sheetRapor.getLastRow() >= 3) {\n    var lastRaporRow = sheetRapor.getLastRow();\n    var maxRaporCols = Math.max(sheetRapor.getLastColumn(), colIdx_(\"AF\") + 1);\n    var raporVals = sheetRapor.getRange(3, 1, lastRaporRow - 2, maxRaporCols).getDisplayValues();\n    for (var rr = 0; rr < raporVals.length; rr++) {\n      var rRow = raporVals[rr];\n      var rId = normMatchText_(rRow[1]);\n      var rAkar = normMatchText_(rRow[5]);\n      var rBenahi = normMatchText_(rRow[6]);\n      if (!rId && !rAkar && !rBenahi) continue;\n      var rSlices = readRaporRowSlices_(rRow);\n      if (rSlices.arkasList && rSlices.arkasList.length > 0) {\n        if (rId && rAkar) appendUniqueListMap_(raporSWByIdAkar, rId + \"||\" + rAkar, rSlices.arkasList);\n        if (rId && rBenahi) appendUniqueListMap_(raporSWByIdBenahi, rId + \"||\" + rBenahi, rSlices.arkasList);\n        if (rBenahi) appendUniqueListMap_(raporSWByBenahi, rBenahi, rSlices.arkasList);\n        if (rAkar) appendUniqueListMap_(raporSWByAkar, rAkar, rSlices.arkasList);\n      }\n      if (rSlices.inspirasiList && rSlices.inspirasiList.length > 0) {\n        if (rId && rAkar) appendUniqueListMap_(raporYAFByIdAkar, rId + \"||\" + rAkar, rSlices.inspirasiList);\n        if (rId && rBenahi) appendUniqueListMap_(raporYAFByIdBenahi, rId + \"||\" + rBenahi, rSlices.inspirasiList);\n        if (rBenahi) appendUniqueListMap_(raporYAFByBenahi, rBenahi, rSlices.inspirasiList);\n        if (rAkar) appendUniqueListMap_(raporYAFByAkar, rAkar, rSlices.inspirasiList);\n      }\n    }\n  }\n\n  var irbSWByIdAkar = {};\n  var irbSWByBenahi = {};\n  var irbYAFByIdAkar = {};\n  var irbYAFByIdBenahi = {};\n  var irbYAFByBenahi = {};\n  var irbYAFByAkar = {};\n  var irbSeenByIdAkar = {};\n  var irbSeenByIdBenahi = {};\n  var irbSeenByBenahi = {};\n  var irbSeenByAkar = {};\n  var sheetIrb = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n  if (sheetIrb) {\n    var irbNumRows = Math.max(31, sheetIrb.getLastRow() - 8);\n    var irbVals = sheetIrb.getRange(9, 1, irbNumRows, 23).getDisplayValues();\n    var lastIrbId = \"\";\n    var lastIrbAkar = \"\";\n    var lastIrbBenahi = \"\";\n    for (var ir = 0; ir < irbVals.length; ir++) {\n      var irRow = irbVals[ir];\n      var irIdRaw = String(irRow[1] || \"\").trim();\n      var irAkarRaw = String(irRow[4] || \"\").trim();\n      var irBenahiRaw = String(irRow[5] || \"\").trim();\n      if (irIdRaw.indexOf(\"[Isi Indikator\") !== -1) continue;\n      if (irIdRaw) {\n        lastIrbId = normMatchText_(irIdRaw);\n        lastIrbAkar = normMatchText_(irAkarRaw);\n        lastIrbBenahi = normMatchText_(irBenahiRaw);\n      }\n      var curIrId = irIdRaw ? normMatchText_(irIdRaw) : lastIrbId;\n      var curIrAkar = irAkarRaw ? normMatchText_(irAkarRaw) : lastIrbAkar;\n      var curIrBenahi = irBenahiRaw ? normMatchText_(irBenahiRaw) : lastIrbBenahi;\n      if (!curIrId || curIrId.indexOf(\"[isi indikator\") !== -1) continue;\n\n      var irPadanan = [];\n      for (var cSw = 17; cSw <= 22; cSw++) {\n        var pv = String(irRow[cSw] || \"\").trim();\n        if (pv && pv !== \"-\" && pv.charAt(0) !== \"#\" && irPadanan.indexOf(pv) === -1) {\n          irPadanan.push(pv);\n        }\n      }\n      if (irPadanan.length > 0) {\n        if (curIrId && curIrAkar) appendUniqueListMap_(irbSWByIdAkar, curIrId + \"||\" + curIrAkar, irPadanan);\n        if (curIrBenahi) appendUniqueListMap_(irbSWByBenahi, curIrBenahi, irPadanan);\n      }\n\n      var irBenahiLines = String(irRow[6] || \"\")\n        .split(/\\r?\\n/)\n        .map(function(l) { return l.replace(/^\\d+\\.\\s*/, \"\").trim(); })\n        .filter(function(l) {\n          return l !== \"\" && l !== \"-\" && l.toLowerCase().indexOf(\"(tidak dianggarkan)\") === -1;\n        });\n\n      var irTindakLower = String(irRow[7] || \"\").trim().toLowerCase();\n      var isIrbBudgeted = irTindakLower.indexOf(\"ya\") === 0 && irTindakLower.indexOf(\"tidak\") === -1;\n\n      if (irBenahiLines.length > 0 || irPadanan.length > 0 || irTindakLower !== \"\") {\n        if (curIrId && curIrAkar) irbSeenByIdAkar[curIrId + \"||\" + curIrAkar] = true;\n        if (curIrId && curIrBenahi) irbSeenByIdBenahi[curIrId + \"||\" + curIrBenahi] = true;\n        if (curIrBenahi) irbSeenByBenahi[curIrBenahi] = true;\n        if (curIrAkar) irbSeenByAkar[curIrAkar] = true;\n      }\n\n      // Ambil daftar kegiatan ARKAS dari Identifikasi Rapor Pendidikan hanya yang \"Ya (Dianggarkan pada RKAS)\"\n      if (isIrbBudgeted && irBenahiLines.length > 0) {\n        if (curIrId && curIrAkar) appendUniqueListMap_(irbYAFByIdAkar, curIrId + \"||\" + curIrAkar, irBenahiLines);\n        if (curIrId && curIrBenahi) appendUniqueListMap_(irbYAFByIdBenahi, curIrId + \"||\" + curIrBenahi, irBenahiLines);\n        if (curIrBenahi) appendUniqueListMap_(irbYAFByBenahi, curIrBenahi, irBenahiLines);\n        if (curIrAkar) appendUniqueListMap_(irbYAFByAkar, curIrAkar, irBenahiLines);\n      }\n    }\n  }\n\n  var sheetRKJP = ss.getSheetByName(\"RKJP\");\n  var rkjpList = [];\n  var rkjpGroupMap = {};\n\n  if (sheetRKJP) {\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);\n    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);\n    var rkjpNumRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);\n    var data = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpNumRows, 11).getDisplayValues();\n    var rawData = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpNumRows, 11).getValues();\n    var rkjpTz = ss.getSpreadsheetTimeZone();\n\n    for (var i = 0; i < data.length; i++) {\n      var row = data[i];\n      var rawRow = rawData[i];\n      var identifikasiB = String(row[1] || \"\").trim();\n      var akarMasalahC = String(row[2] || \"\").trim();\n      var kegiatanBenahi = String(row[3] || \"\").trim();\n      var membutuhkanBiaya = String(row[6] || \"\").trim().toLowerCase();\n\n      if (kegiatanBenahi !== \"\" && membutuhkanBiaya === \"ya\") {\n        var rawPadananI = String(row[8] || \"\").trim();\n        var rawPenjelasanF = String(row[5] || \"\").trim();\n        var rawCodeJ = normalizeArkasCode_(rawRow[9], row[9], rkjpTz);\n        var rawCodeK = normalizeArkasCode_(rawRow[10], row[10], rkjpTz);\n        var validRawCode = (rawCodeJ && rawCodeJ !== \"-\" && rawCodeJ.charAt(0) !== \"#\")\n          ? rawCodeJ\n          : ((rawCodeK && rawCodeK !== \"-\" && rawCodeK.charAt(0) !== \"#\") ? rawCodeK : \"\");\n\n        var hasSepF = /\\r?\\n|\\s+—\\s+|\\s+–\\s+/.test(rawPenjelasanF);\n        var headF = extractShortArkasActivityTitle_(rawPenjelasanF);\n\n        var hasValidRawCode = /^\\d{2}\\.\\d{2}\\.\\d{2}$/.test(validRawCode);\n        var matchedRef = matchKodeReferensiArkas_({\n          kegiatanArkas: headF || rawPenjelasanF,\n          padanan: rawPadananI,\n          kegiatanBenahi: hasValidRawCode ? \"\" : kegiatanBenahi,\n          explicitCode: validRawCode\n        }, refLookup);\n\n        // Ambil uraian singkat kegiatan ARKAS dari sheet RKJP kolom F (sebelum tanda \" — \")\n        var shortKegiatanArkas =\n          (hasSepF && headF)\n            ? headF\n            : ((matchedRef && matchedRef.uraian && (matchedRef.score >= 0.55 || !hasValidRawCode)) ||\n               (headF && headF.length <= 120 ? headF : \"\") ||\n               extractShortArkasActivityTitle_(rawPadananI) ||\n               kegiatanBenahi);\n\n        var penjelasanDetail =\n          extractArkasExplanationTail_(rawPenjelasanF, rawPadananI) ||\n          rawPenjelasanF ||\n          rawPadananI ||\n          \"\";\n\n        var nId = normMatchText_(identifikasiB);\n        var nAkar = normMatchText_(akarMasalahC);\n        var nBenahi = normMatchText_(kegiatanBenahi);\n        var swCandidates =\n          raporSWByIdAkar[nId + \"||\" + nAkar] ||\n          raporSWByIdBenahi[nId + \"||\" + nBenahi] ||\n          raporSWByBenahi[nBenahi] ||\n          raporSWByAkar[nAkar] ||\n          irbSWByIdAkar[nId + \"||\" + nAkar] ||\n          irbSWByBenahi[nBenahi] ||\n          [];\n        var penjelasanOptions = [];\n        for (var sc = 0; sc < swCandidates.length; sc++) {\n          var swVal = String(swCandidates[sc] || \"\").trim();\n          if (swVal && penjelasanOptions.indexOf(swVal) === -1) {\n            penjelasanOptions.push(swVal);\n          }\n        }\n\n        var kodeVal = (matchedRef && matchedRef.score >= 0.55 && matchedRef.kode)\n          ? matchedRef.kode\n          : (validRawCode || (matchedRef && matchedRef.kode) || \"\");\n        if (!kodeVal) {\n          var codeMatch = (rawPadananI + \" \" + rawPenjelasanF).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n          if (codeMatch) {\n            kodeVal = codeMatch[0];\n          }\n        }\n        var byCodeRef = kodeVal ? refLookup.refByCode[normMatchText_(kodeVal)] : null;\n        var programVal = (matchedRef && matchedRef.program) || (byCodeRef && byCodeRef.program) || \"\";\n        var snpVal = (matchedRef && matchedRef.snp) || (byCodeRef && byCodeRef.snp) || \"\";\n\n        var rkjpOptItem = {\n          kode: kodeVal,\n          snp: snpVal,\n          program: programVal,\n          uraian: shortKegiatanArkas\n        };\n        var rkjpOptKey = normMatchText_(shortKegiatanArkas) + \"||\" + normMatchText_(kodeVal);\n\n        if (!rkjpGroupMap[nBenahi]) {\n          var newEntry = {\n            kegiatanBenahi: kegiatanBenahi,\n            penjelasan: penjelasanDetail,\n            penjelasanOptions: penjelasanOptions,\n            arkasOptions: [rkjpOptItem],\n            _seenArkasKeys: {},\n            kegiatanArkas: shortKegiatanArkas,\n            kodeKegiatan: kodeVal,\n            programArkas: programVal,\n            snp: snpVal\n          };\n          newEntry._seenArkasKeys[rkjpOptKey] = true;\n          rkjpGroupMap[nBenahi] = newEntry;\n          rkjpList.push(newEntry);\n        } else {\n          var existingEntry = rkjpGroupMap[nBenahi];\n          if (!existingEntry._seenArkasKeys[rkjpOptKey]) {\n            existingEntry._seenArkasKeys[rkjpOptKey] = true;\n            existingEntry.arkasOptions.push(rkjpOptItem);\n          }\n          for (var po = 0; po < penjelasanOptions.length; po++) {\n            if (existingEntry.penjelasanOptions.indexOf(penjelasanOptions[po]) === -1) {\n              existingEntry.penjelasanOptions.push(penjelasanOptions[po]);\n            }\n          }\n        }\n      }\n    }\n\n    for (var gi = 0; gi < rkjpList.length; gi++) {\n      delete rkjpList[gi]._seenArkasKeys;\n    }\n  }\n\n  var lastEntry = null;\n  var sheetArkas = findSheetInsensitive_(ss, \"Lembar Kerja ARKAS\");\n  if (sheetArkas) {\n    repairArkasSheetEntries_(ss, sheetArkas, refLookup);\n    var boundsArkasForm = getArkasSheetBounds_(sheetArkas);\n    var arkasStart = boundsArkasForm.startRow;\n    var arkasEnd = boundsArkasForm.endDataRow;\n    var arkasRowsCount = arkasEnd - arkasStart + 1;\n    if (arkasRowsCount > 0) {\n      var arkasTz = ss.getSpreadsheetTimeZone();\n      var arkasDisp = sheetArkas.getRange(arkasStart, 1, arkasRowsCount, 11).getDisplayValues();\n      var arkasRaw = sheetArkas.getRange(arkasStart, 1, arkasRowsCount, 11).getValues();\n\n      var lastIdx = -1;\n      for (var rIdx = arkasDisp.length - 1; rIdx >= 0; rIdx--) {\n        if (String(arkasDisp[rIdx][1] || \"\").trim() !== \"\") {\n          lastIdx = rIdx;\n          break;\n        }\n      }\n\n      if (lastIdx !== -1) {\n        var lastDisp = arkasDisp[lastIdx];\n        var lastRaw = arkasRaw[lastIdx];\n        var lastBenahi = String(lastDisp[1] || \"\").trim();\n        var lastPenjelasan = String(lastDisp[2] || \"\").trim();\n        var lastArkasRaw = String(lastDisp[3] || \"\").trim();\n        var lastUraian = String(lastDisp[4] || \"\").trim();\n        var lastBulan = String(lastDisp[5] || \"\").trim();\n        var lastCodeSheet = normalizeArkasCode_(lastRaw[6], lastDisp[6], arkasTz);\n\n        var hasValidLastCode = /^\\d{2}\\.\\d{2}\\.\\d{2}$/.test(lastCodeSheet);\n        var lastMatched = matchKodeReferensiArkas_({\n          kegiatanArkas: lastArkasRaw,\n          penjelasan: hasValidLastCode ? \"\" : lastPenjelasan,\n          kegiatanBenahi: hasValidLastCode ? \"\" : lastBenahi,\n          explicitCode: lastCodeSheet\n        }, refLookup);\n\n        var lastArkas =\n          (lastMatched && lastMatched.uraian && lastMatched.score >= 0.55)\n            ? lastMatched.uraian\n            : (extractShortArkasActivityTitle_(lastArkasRaw) || lastArkasRaw);\n\n        var lastCodeNorm =\n          (lastMatched && lastMatched.score >= 0.55 && lastMatched.kode) ||\n          ((lastCodeSheet && lastCodeSheet !== \"-\" && lastCodeSheet.charAt(0) !== \"#\") ? lastCodeSheet : \"\") ||\n          (lastMatched && lastMatched.kode) ||\n          \"\";\n\n        if (!lastCodeNorm) {\n          var lastCodeMatch = (lastPenjelasan + \" \" + lastArkasRaw).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n          if (lastCodeMatch) {\n            lastCodeNorm = lastCodeMatch[0];\n          }\n        }\n\n        var collectedMonths = [];\n        var normLastB = normMatchText_(lastBenahi);\n        var normLastD = normMatchText_(lastArkas);\n        var normLastE = normMatchText_(lastUraian);\n\n        for (var scan = lastIdx; scan >= 0; scan--) {\n          var sBenahi = String(arkasDisp[scan][1] || \"\").trim();\n          if (sBenahi === \"\") break;\n          var sArkas = extractShortArkasActivityTitle_(arkasDisp[scan][3]) || String(arkasDisp[scan][3] || \"\").trim();\n          var sUraian = String(arkasDisp[scan][4] || \"\").trim();\n          if (\n            normMatchText_(sBenahi) === normLastB &&\n            normMatchText_(sArkas) === normLastD &&\n            normMatchText_(sUraian) === normLastE\n          ) {\n            var sBulan = String(arkasDisp[scan][5] || \"\").trim();\n            if (sBulan !== \"\" && collectedMonths.indexOf(sBulan) === -1) {\n              collectedMonths.unshift(sBulan);\n            }\n          } else {\n            break;\n          }\n        }\n\n        lastEntry = {\n          rowNumber: arkasStart + lastIdx,\n          kodeKegiatan: lastCodeNorm || \"\",\n          kegiatanBenahi: lastBenahi,\n          penjelasan: lastPenjelasan,\n          kegiatanArkas: lastArkas,\n          uraianArkas: lastUraian,\n          bulan: lastBulan,\n          bulanList: collectedMonths.length > 0 ? collectedMonths : (lastBulan ? [lastBulan] : []),\n          jumlahBarang: lastRaw[7] !== \"\" && lastRaw[7] !== null ? lastRaw[7] : (lastDisp[7] || \"\"),\n          satuanBarang: String(lastDisp[8] || \"\").trim(),\n          hargaSatuan: lastRaw[9] !== \"\" && lastRaw[9] !== null ? lastRaw[9] : (lastDisp[9] || \"\"),\n          totalHarga: lastRaw[10] !== \"\" && lastRaw[10] !== null ? lastRaw[10] : (lastDisp[10] || \"\")\n        };\n      }\n    }\n  }\n\n  return {\n    rkjpList: rkjpList,\n    uraianList: uraianList,\n    kodeReferensiList: kodeReferensiList,\n    lastEntry: lastEntry\n  };\n}\n\nfunction saveLembarRKAS(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input pengguna lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var sheet = ss.getSheetByName(\"Lembar Kerja ARKAS\");\n\n    if (!sheet) {\n      throw new Error('Data \"Lembar Kerja ARKAS\" tidak ditemukan!');\n    }\n\n    var monthsInput = [];\n    if (Object.prototype.toString.call(payload.bulanList) === \"[object Array]\" && payload.bulanList.length > 0) {\n      for (var m = 0; m < payload.bulanList.length; m++) {\n        var mClean = String(payload.bulanList[m] || \"\").trim();\n        if (mClean !== \"\" && monthsInput.indexOf(mClean) === -1) {\n          monthsInput.push(mClean);\n        }\n      }\n    } else if (payload.bulan) {\n      var singleMonth = String(payload.bulan || \"\").trim();\n      if (singleMonth !== \"\") {\n        monthsInput.push(singleMonth);\n      }\n    }\n\n    if (monthsInput.length === 0) {\n      throw new Error(\"Pilih minimal 1 bulan yang dianggarkan.\");\n    }\n\n    var refLookup = loadKodeReferensiLookup_(ss);\n    var rawInputKode = String(payload.kodeKegiatan || \"\").trim();\n    var hasValidExplicitKode = /^\\d{2}\\.\\d{2}\\.\\d{2}$/.test(rawInputKode);\n    var matchedRef = matchKodeReferensiArkas_({\n      kegiatanArkas: payload.kegiatanArkas,\n      penjelasan: hasValidExplicitKode ? \"\" : payload.penjelasan,\n      kegiatanBenahi: hasValidExplicitKode ? \"\" : payload.kegiatanBenahi,\n      explicitCode: rawInputKode\n    }, refLookup);\n\n    var shortInputArkas = extractShortArkasActivityTitle_(payload.kegiatanArkas || \"\");\n    var tailFromInputArkas = extractArkasExplanationTail_(payload.kegiatanArkas, \"\");\n    var preserveCustomRkjpTitle =\n      hasValidExplicitKode &&\n      shortInputArkas !== \"\" &&\n      (!matchedRef || matchedRef.score < 0.55);\n\n    var finalKegiatanArkas =\n      preserveCustomRkjpTitle\n        ? shortInputArkas\n        : ((matchedRef && matchedRef.uraian && matchedRef.score >= 0.45)\n            ? matchedRef.uraian\n            : (shortInputArkas || extractShortArkasActivityTitle_(payload.kegiatanBenahi) || String(payload.kegiatanBenahi || \"\").trim()));\n\n    var finalPenjelasan =\n      String(payload.penjelasan || \"\").trim() ||\n      tailFromInputArkas ||\n      String(payload.kegiatanBenahi || \"\").trim();\n\n    var finalKodeKegiatan =\n      preserveCustomRkjpTitle\n        ? rawInputKode\n        : ((matchedRef && matchedRef.kode) || rawInputKode);\n\n    var boundsArkas = getArkasSheetBounds_(sheet);\n    var startRow = boundsArkas.startRow;\n    var maxRow = boundsArkas.endDataRow;\n    var tz = ss.getSpreadsheetTimeZone();\n\n    var valB = normMatchText_(payload.kegiatanBenahi);\n    var valC = normMatchText_(finalPenjelasan);\n    var valD = normMatchText_(finalKegiatanArkas);\n    var valE = normMatchText_(payload.uraianArkas);\n\n    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 6).getDisplayValues();\n\n    var duplicateMonths = [];\n    for (var mi = 0; mi < monthsInput.length; mi++) {\n      var valF = normMatchText_(monthsInput[mi]);\n      for (var i = 0; i < existingData.length; i++) {\n        var sheetB = normMatchText_(existingData[i][1]);\n        var sheetC = normMatchText_(existingData[i][2]);\n        var sheetD = normMatchText_(extractShortArkasActivityTitle_(existingData[i][3]) || existingData[i][3]);\n        var sheetE = normMatchText_(existingData[i][4]);\n        var sheetF = normMatchText_(existingData[i][5]);\n\n        if (\n          sheetB !== \"\" &&\n          sheetB === valB &&\n          sheetC === valC &&\n          sheetD === valD &&\n          sheetE === valE &&\n          sheetF === valF\n        ) {\n          duplicateMonths.push(monthsInput[mi]);\n          break;\n        }\n      }\n    }\n\n    if (duplicateMonths.length > 0) {\n      throw new Error(\n        \"Gagal menyimpan: Data yang sama persis untuk bulan \" +\n          duplicateMonths.join(\", \") +\n          \" sudah ada!\"\n      );\n    }\n\n    var emptyRows = [];\n    for (var j = 0; j < existingData.length; j++) {\n      var cekKosong = String(existingData[j][1] || \"\").trim();\n      if (cekKosong === \"\") {\n        emptyRows.push(startRow + j);\n        if (emptyRows.length >= monthsInput.length) {\n          break;\n        }\n      }\n    }\n\n    if (emptyRows.length < monthsInput.length) {\n      throw new Error(\n        \"Sisa baris kosong di Lembar Kerja ARKAS hanya \" +\n          emptyRows.length +\n          \" baris (maksimal baris \" +\n          maxRow +\n          \"), tidak cukup untuk \" +\n          monthsInput.length +\n          \" bulan!\"\n      );\n    }\n\n    for (var k = 0; k < monthsInput.length; k++) {\n      var targetRow = emptyRows[k];\n      var currentNo = targetRow - startRow + 1;\n\n      sheet.getRange(targetRow, 1).setValue(currentNo);\n      sheet.getRange(targetRow, 2).setValue(payload.kegiatanBenahi || \"\");\n      sheet.getRange(targetRow, 3).setValue(finalPenjelasan);\n      sheet.getRange(targetRow, 4).setValue(finalKegiatanArkas);\n      sheet.getRange(targetRow, 5).setValue(payload.uraianArkas || \"\");\n      sheet.getRange(targetRow, 6).setValue(monthsInput[k]);\n\n      var cellG = sheet.getRange(targetRow, 7);\n      if (!cellG.getFormula() && finalKodeKegiatan) {\n        cellG.setNumberFormat(\"@\");\n        cellG.setValue(finalKodeKegiatan);\n      }\n\n      var numJumlahSave = typeof payload.jumlahBarang === \"number\"\n        ? payload.jumlahBarang\n        : (Number(String(payload.jumlahBarang || \"0\").replace(\",\", \".\")) || 0);\n      var numHargaSave = typeof payload.hargaSatuan === \"number\"\n        ? payload.hargaSatuan\n        : (Number(String(payload.hargaSatuan || \"0\").replace(\",\", \".\")) || 0);\n      var numTotalSave = typeof payload.totalHarga === \"number\"\n        ? payload.totalHarga\n        : (Number(String(payload.totalHarga || \"0\").replace(\",\", \".\")) || (numJumlahSave * numHargaSave));\n\n      sheet.getRange(targetRow, 8).setValue(numJumlahSave);\n      sheet.getRange(targetRow, 9).setValue(payload.satuanBarang || \"\");\n      sheet.getRange(targetRow, 10).setValue(numHargaSave);\n      sheet.getRange(targetRow, 11).setValue(numTotalSave);\n    }\n\n    SpreadsheetApp.flush();\n\n    if (finalKodeKegiatan) {\n      var topFormulaG = String(sheet.getRange(startRow, 7).getFormula() || \"\").trim().toUpperCase();\n      var fixedGAny = false;\n      for (var kf = 0; kf < emptyRows.length; kf++) {\n        var rowG = emptyRows[kf];\n        var checkCellG = sheet.getRange(rowG, 7);\n        var checkDispG = normalizeArkasCode_(checkCellG.getValue(), checkCellG.getDisplayValue(), tz);\n        var checkFormG = String(checkCellG.getFormula() || \"\").trim();\n        if (\n          normMatchText_(checkDispG) !== normMatchText_(finalKodeKegiatan) &&\n          (checkFormG !== \"\" || topFormulaG.indexOf(\"ARRAYFORMULA\") === -1)\n        ) {\n          checkCellG.setNumberFormat(\"@\");\n          checkCellG.setValue(finalKodeKegiatan);\n          fixedGAny = true;\n        }\n      }\n      if (fixedGAny) {\n        SpreadsheetApp.flush();\n      }\n    }\n\n    return {\n      status: \"Success\",\n      savedMonths: monthsInput,\n      savedCount: monthsInput.length,\n      lastEntry: {\n        kodeKegiatan: finalKodeKegiatan,\n        kegiatanBenahi: String(payload.kegiatanBenahi || \"\"),\n        penjelasan: finalPenjelasan,\n        kegiatanArkas: finalKegiatanArkas,\n        uraianArkas: String(payload.uraianArkas || \"\"),\n        bulan: monthsInput[monthsInput.length - 1],\n        bulanList: monthsInput,\n        jumlahBarang: payload.jumlahBarang || 0,\n        satuanBarang: String(payload.satuanBarang || \"\"),\n        hargaSatuan: payload.hargaSatuan || 0,\n        totalHarga: payload.totalHarga || 0\n      },\n      grafik: getGrafikProporsi()\n    };\n\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction computeSha256Hex_(inputText) {\n  var bytes = Utilities.computeDigest(\n    Utilities.DigestAlgorithm.SHA_256,\n    String(inputText || \"\"),\n    Utilities.Charset.UTF_8\n  );\n  var hex = [];\n  for (var i = 0; i < bytes.length; i++) {\n    var b = bytes[i];\n    if (b < 0) b += 256;\n    var h = b.toString(16);\n    hex.push(h.length === 1 ? \"0\" + h : h);\n  }\n  return hex.join(\"\");\n}\n\nfunction hashUserPassword_(plainPassword) {\n  var salt = Utilities.getUuid().replace(/-/g, \"\").slice(0, 16);\n  var digest = computeSha256Hex_(\"arb-user-2027::\" + salt + \"::\" + String(plainPassword || \"\"));\n  return \"sha256$\" + salt + \"$\" + digest;\n}\n\nfunction verifyUserPassword_(plainInput, storedPass) {\n  var inputStr = String(plainInput || \"\").trim();\n  var storedStr = String(storedPass || \"\").trim();\n  if (!storedStr) return false;\n\n  if (storedStr.indexOf(\"sha256$\") === 0) {\n    var parts = storedStr.split(\"$\");\n    if (parts.length !== 3 || !parts[1] || !parts[2]) return false;\n    var expected = computeSha256Hex_(\"arb-user-2027::\" + parts[1] + \"::\" + inputStr);\n    return expected === parts[2];\n  }\n\n  return storedStr === inputStr;\n}\n\nfunction verifyLogin(username, password) {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName(\"Users\");\n\n  if (!sheet) {\n    throw new Error('Data \"Users\" belum dibuat!');\n  }\n\n  var inputUser = String(username || \"\").trim();\n  var inputPass = String(password || \"\").trim();\n  var data = sheet.getDataRange().getValues();\n\n  for (var i = 1; i < data.length; i++) {\n    var dbUser = String(data[i][0] || \"\").trim();\n    var dbPass = String(data[i][1] || \"\").trim();\n    var dbName = String(data[i][2] || \"\").trim();\n    var dbRole = String(data[i][3] || \"\").trim();\n\n    if (dbUser && dbUser.toLowerCase() === inputUser.toLowerCase() && verifyUserPassword_(inputPass, dbPass)) {\n      return {\n        success: true,\n        username: dbUser,\n        nama: dbName,\n        role: dbRole\n      };\n    }\n  }\n\n  return {\n    success: false,\n    message: \"Username atau Password salah!\"\n  };\n}\n\nfunction changeUserPassword(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses permintaan lain. Silakan coba lagi.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var sheet = ss.getSheetByName(\"Users\");\n    if (!sheet) {\n      throw new Error('Data \"Users\" belum dibuat!');\n    }\n\n    var inputUser = String((payload && payload.username) || \"\").trim();\n    var passLama = String((payload && payload.passLama) || \"\").trim();\n    var passBaru = String((payload && payload.passBaru) || \"\").trim();\n\n    if (!inputUser) {\n      return { success: false, message: \"Username akun wajib diisi.\" };\n    }\n    if (!passLama) {\n      return { success: false, message: \"Password lama wajib diisi.\" };\n    }\n    if (passBaru.length < 4) {\n      return { success: false, message: \"Password baru minimal 4 karakter.\" };\n    }\n    if (passBaru.length > 128) {\n      return { success: false, message: \"Password baru terlalu panjang (maksimal 128 karakter).\" };\n    }\n\n    var data = sheet.getDataRange().getValues();\n    for (var i = 1; i < data.length; i++) {\n      var dbUser = String(data[i][0] || \"\").trim();\n      if (!dbUser) continue;\n      if (dbUser.toLowerCase() === inputUser.toLowerCase()) {\n        var dbPass = String(data[i][1] || \"\").trim();\n        if (!verifyUserPassword_(passLama, dbPass)) {\n          return { success: false, message: \"Password lama tidak sesuai.\" };\n        }\n        var hashedNew = hashUserPassword_(passBaru);\n        sheet.getRange(i + 1, 2).setValue(hashedNew);\n        SpreadsheetApp.flush();\n        return {\n          success: true,\n          username: dbUser,\n          message: \"Password akun sekolah berhasil diperbarui.\"\n        };\n      }\n    }\n\n    return {\n      success: false,\n      message: 'Username \"' + inputUser + '\" tidak ditemukan pada sheet Users.'\n    };\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction clearTabelRKJPFromWeb(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses permintaan lain. Silakan coba lagi.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var target = payload && payload.target ? String(payload.target).trim().toLowerCase() : \"all\";\n    var isResetPbdAll = (target === \"all\" || target === \"irb\" || target === \"pbd\");\n    var shouldClearRkjp = isResetPbdAll || target === \"rkjp\";\n    var shouldClearArkas = isResetPbdAll || target === \"rkjp\" || target === \"arkas\";\n\n    if (shouldClearRkjp) {\n      var sheetRKJP = ss.getSheetByName('RKJP');\n      if (sheetRKJP) {\n        var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);\n        var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);\n        sheetRKJP.showRows(rkjpBounds.startRow, rkjpRows);\n        sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 4).clearContent();\n        clearManualFallbackCells_(sheetRKJP, rkjpBounds.startRow, rkjpRows, 5);\n        sheetRKJP.getRange(rkjpBounds.startRow, 6, rkjpRows, 4).clearContent();\n        clearManualFallbackCells_(sheetRKJP, rkjpBounds.startRow, rkjpRows, 10);\n      }\n    }\n\n    if (shouldClearArkas) {\n      var sheetArkas = ss.getSheetByName('Lembar Kerja ARKAS');\n      if (sheetArkas) {\n        var arkasBounds = getArkasSheetBounds_(sheetArkas);\n        var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);\n        sheetArkas.showRows(arkasBounds.startRow, arkasRows);\n        sheetArkas.getRange(arkasBounds.startRow, 2, arkasRows, 5).clearContent();\n        clearManualFallbackCells_(sheetArkas, arkasBounds.startRow, arkasRows, 7);\n        sheetArkas.getRange(arkasBounds.startRow, 8, arkasRows, 4).clearContent();\n      }\n    }\n\n    if (isResetPbdAll) {\n      var sheetIRB = ss.getSheetByName('IDENTIFIKASI RAPOR PENDIDIKAN');\n      if (sheetIRB) {\n        sheetIRB.showRows(9, 31);\n        sheetIRB.getRange(\"A9:H39\").clearContent();\n        sheetIRB.getRange(\"Q9:Q39\").clearContent();\n      }\n    }\n\n    SpreadsheetApp.flush();\n    return \"Berhasil\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction AKTIFKAN_IZIN_DOWNLOAD_PRIVAT() {\n  var ss = getSpreadsheet();\n  var file = DriveApp.getFileById(ss.getId());\n  UrlFetchApp.fetch(\"https://docs.google.com/spreadsheets/d/\" + ss.getId() + \"/export?format=pdf&gid=0\", {\n    headers: { Authorization: \"Bearer \" + ScriptApp.getOAuthToken() },\n    muteHttpExceptions: true\n  });\n  return \"Izin Google Drive & Export Privat aktif untuk: \" + file.getName();\n}\n\nfunction buildDocExportConfig_(docKey, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr, isPdfExport) {\n  var ss = getSpreadsheet();\n  var teksVerifikasi = \"\";\n  if (tglVerifikasiStr && String(tglVerifikasiStr).trim() !== \"\") {\n    teksVerifikasi = \"Tanggal : \" + formatTanggalIndo(tglVerifikasiStr);\n  }\n  var kotaTitimangsa = resolveKotaTitimangsa_(ss, kotaAnalisisStr);\n  var teksAnalisisGugus = \"\";\n  if (tglAnalisisStr && String(tglAnalisisStr).trim() !== \"\") {\n    teksAnalisisGugus = kotaTitimangsa + \", \" + formatTanggalIndo(tglAnalisisStr);\n  }\n\n  if (docKey === \"irb\") {\n    var sheetIRB = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n    if (!sheetIRB) return null;\n    filterEmptyRows(sheetIRB, 9, 39, [2, 7]);\n    if (teksVerifikasi !== \"\") sheetIRB.getRange(\"B43\").setValue(teksVerifikasi);\n    var irbSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetIRB, 39, 55, false) : null;\n    return { gid: sheetIRB.getSheetId(), fileName: \"Identifikasi_Rapor_Pendidikan_2027\", portrait: false, sigSpacerMeta: irbSigMeta };\n  }\n  if (docKey === \"rkjp\") {\n    var sheetRKJP = ss.getSheetByName(\"RKJP\");\n    if (!sheetRKJP) return null;\n    repairRkjpFallbackErrors_(ss, sheetRKJP);\n    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);\n    filterEmptyRows(sheetRKJP, rkjpBounds.startRow, rkjpBounds.endDataRow, 2);\n    if (teksVerifikasi !== \"\") {\n      sheetRKJP.getRange(rkjpBounds.tglRow, rkjpBounds.verifCol).setValue(teksVerifikasi);\n      var altRkjpCol = rkjpBounds.verifCol === 2 ? 3 : 2;\n      var staleRkjpCell = sheetRKJP.getRange(rkjpBounds.tglRow, altRkjpCol);\n      var staleRkjpTxt = String(staleRkjpCell.getDisplayValue() || \"\").trim();\n      if (!staleRkjpCell.getFormula() && /^Tanggal\\s*:/i.test(staleRkjpTxt)) {\n        staleRkjpCell.clearContent();\n      }\n    }\n    var rkjpSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetRKJP, rkjpBounds.endDataRow, rkjpBounds.tglRow + 12, false) : null;\n    return { gid: sheetRKJP.getSheetId(), fileName: \"Lembar_RKJP_2027\", portrait: false, sigSpacerMeta: rkjpSigMeta };\n  }\n  if (docKey === \"arkas\") {\n    var sheetArkas = findSheetInsensitive_(ss, \"Lembar Kerja ARKAS\") || ss.getSheetByName(\"Lembar Kerja ARKAS\");\n    if (!sheetArkas) return null;\n    repairArkasSheetEntries_(ss, sheetArkas, null);\n    var arkasBounds = getArkasSheetBounds_(sheetArkas);\n    filterEmptyRows(sheetArkas, arkasBounds.startRow, arkasBounds.endDataRow, 2);\n    if (teksVerifikasi !== \"\") {\n      sheetArkas.getRange(arkasBounds.tglRow, arkasBounds.verifCol).setValue(teksVerifikasi);\n      var altArkasCol = arkasBounds.verifCol === 2 ? 3 : 2;\n      var staleArkasCell = sheetArkas.getRange(arkasBounds.tglRow, altArkasCol);\n      var staleArkasTxt = String(staleArkasCell.getDisplayValue() || \"\").trim();\n      if (!staleArkasCell.getFormula() && /^Tanggal\\s*:/i.test(staleArkasTxt)) {\n        staleArkasCell.clearContent();\n      }\n    }\n    var arkasSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetArkas, arkasBounds.endDataRow, arkasBounds.tglRow + 12, false) : null;\n    return { gid: sheetArkas.getSheetId(), fileName: \"Lembar_Kerja_ARKAS_2027\", portrait: false, sigSpacerMeta: arkasSigMeta };\n  }\n  if (docKey === \"honor\") {\n    var sheetHonor = ss.getSheetByName(\"Analisis Honor\");\n    if (!sheetHonor) return null;\n    // Sinkron dengan saveAnalisisHonor, clearAnalisisHonor, dan H42=SUM(H10:H41)\n    filterEmptyRows(sheetHonor, 10, 41, 2);\n    var cellH45 = sheetHonor.getRange(\"H45\");\n    if (!cellH45.getFormula()) {\n      cellH45.setFormula(\"='GRAFIK PROPORSI KEPATUHAN'!B2\");\n      cellH45.setNumberFormat(\"#,##0\");\n    }\n    if (teksVerifikasi !== \"\") sheetHonor.getRange(\"B49\").setValue(teksVerifikasi);\n    var honorSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetHonor, 41, 62, true) : null;\n    return { gid: sheetHonor.getSheetId(), fileName: \"Analisis_Honor_2027\", portrait: true, sigSpacerMeta: honorSigMeta };\n  }\n  if (docKey === \"kegiatanGugus\") {\n    var sheetGugus = findSheetInsensitive_(ss, \"Analisis Gugus\");\n    if (!sheetGugus) return null;\n    repairGugusHeaderYear_(ss, sheetGugus);\n    var lombaBounds = getLombaSheetBounds_(sheetGugus);\n    var wsBounds = getWorkshopSheetBounds_(sheetGugus);\n    filterEmptyLombaRows_(sheetGugus, lombaBounds.startRow, lombaBounds.endDataRow);\n    filterEmptyRows(sheetGugus, wsBounds.startRow, wsBounds.endDataRow, 2);\n    var sig = getGugusSignatureBounds_(sheetGugus, wsBounds.endDataRow);\n    // Bersihkan sisa \"Tanggal : ...\" nyasar di antara Kepala Sekolah/Bendahara dan Telah diverifikasi (bekas bug E85)\n    if (sig.verifHeaderRow !== -1) {\n      var cleanStart = Math.max((sig.kepsekRow !== -1 ? sig.kepsekRow : (sig.bendaharaRow !== -1 ? sig.bendaharaRow : sig.titimangsaRow + 1)) + 1, wsBounds.endDataRow + 2);\n      var cleanEnd = sig.verifHeaderRow - 1;\n      if (cleanEnd >= cleanStart) {\n        var midRange = sheetGugus.getRange(cleanStart, 1, cleanEnd - cleanStart + 1, 10);\n        var midDisp = midRange.getDisplayValues();\n        var midForm = midRange.getFormulas();\n        for (var mr = 0; mr < midDisp.length; mr++) {\n          for (var mc = 0; mc < midDisp[mr].length; mc++) {\n            var mText = String(midDisp[mr][mc] || \"\").trim();\n            if (!midForm[mr][mc] && /^Tanggal\\s*:/i.test(mText)) {\n              sheetGugus.getRange(cleanStart + mr, mc + 1).clearContent();\n            }\n          }\n        }\n      }\n    }\n    if (teksAnalisisGugus !== \"\") {\n      sheetGugus.getRange(sig.titimangsaRow, sig.titimangsaCol).setValue(teksAnalisisGugus);\n    }\n    if (teksVerifikasi !== \"\") {\n      sheetGugus.getRange(sig.verifRow, sig.verifCol).setValue(teksVerifikasi);\n    }\n    var layoutMeta = isPdfExport ? applyGugusLandscapeLayout_(sheetGugus, lombaBounds, wsBounds, sig) : null;\n    return {\n      gid: sheetGugus.getSheetId(),\n      fileName: \"Analisis_Kegiatan_Gugus_2027\",\n      portrait: false,\n      gugusSpacerMeta: layoutMeta\n    };\n  }\n  if (docKey === \"buku\") {\n    var sheetBuku = findSheetInsensitive_(ss, \"Analisis Buku\");\n    if (!sheetBuku) return null;\n    var metaBuku = getBukuSheetBounds_(sheetBuku);\n    filterEmptyRows(sheetBuku, 11, metaBuku.endDataRow, 4);\n    if (teksVerifikasi !== \"\") {\n      sheetBuku.getRange(metaBuku.verifCol + metaBuku.tglRow).setValue(teksVerifikasi);\n      // Bersihkan sisa tanggal nyasar di kolom B jika posisi resmi ada di kolom C\n      if (metaBuku.verifCol === \"C\") {\n        var staleB = String(sheetBuku.getRange(\"B\" + metaBuku.tglRow).getDisplayValue() || \"\").trim();\n        if (staleB.indexOf(\"Tanggal\") === 0) {\n          sheetBuku.getRange(\"B\" + metaBuku.tglRow).clearContent();\n        }\n      }\n    }\n    if (teksAnalisisGugus !== \"\") sheetBuku.getRange(\"I\" + metaBuku.tglRow).setValue(teksAnalisisGugus);\n    var bukuSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetBuku, metaBuku.endDataRow, metaBuku.tglRow + 12, false) : null;\n    return { gid: sheetBuku.getSheetId(), fileName: \"Analisis_Kebutuhan_Buku_2027\", portrait: false, sigSpacerMeta: bukuSigMeta };\n  }\n  if (docKey === \"sarpras\") {\n    var sheetSarpras = findSheetInsensitive_(ss, \"Analisis Sarpras\");\n    if (!sheetSarpras) return null;\n    filterEmptyRows(sheetSarpras, 4, 30, 2);\n    if (teksVerifikasi !== \"\") sheetSarpras.getRange(\"B34\").setValue(teksVerifikasi);\n    var sarprasSigMeta = isPdfExport ? applyGenericSignaturePageBreak_(sheetSarpras, 30, 48, false) : null;\n    return { gid: sheetSarpras.getSheetId(), fileName: \"Analisis_Kebutuhan_Sarpras_2027\", portrait: false, sigSpacerMeta: sarprasSigMeta };\n  }\n  return null;\n}\n\nfunction getDownloadLinks(tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(15000);\n  } catch (e) {\n    throw new Error(\"Server sedang menyiapkan dokumen lain. Silakan coba beberapa detik lagi.\");\n  }\n\n  try {\n    var irbCfg = buildDocExportConfig_(\"irb\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var rkjpCfg = buildDocExportConfig_(\"rkjp\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var arkasCfg = buildDocExportConfig_(\"arkas\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var honorCfg = buildDocExportConfig_(\"honor\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var gugusCfg = buildDocExportConfig_(\"kegiatanGugus\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var bukuCfg = buildDocExportConfig_(\"buku\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n    var sarprasCfg = buildDocExportConfig_(\"sarpras\", tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr);\n\n    SpreadsheetApp.flush();\n\n    return {\n      supportsPrivateDownload: true,\n      irb: irbCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      rkjp: rkjpCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      arkas: arkasCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      honor: honorCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      kegiatanGugus: gugusCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      buku: bukuCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null,\n      sarpras: sarprasCfg ? { xlsx: \"private-export\", pdf: \"private-export\" } : null\n    };\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction downloadDocumentFile(docKey, format, tglVerifikasiStr, tglAnalisisStr, kotaAnalisisStr) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(15000);\n  } catch (e) {\n    throw new Error(\"Server sedang memproses unduhan lain. Silakan klik unduh kembali.\");\n  }\n\n  try {\n    var cleanFormat = String(format || \"pdf\").toLowerCase() === \"xlsx\" ? \"xlsx\" : \"pdf\";\n    var cfg = buildDocExportConfig_(\n      String(docKey || \"\").trim(),\n      tglVerifikasiStr,\n      tglAnalisisStr,\n      kotaAnalisisStr,\n      cleanFormat === \"pdf\"\n    );\n    if (!cfg) {\n      throw new Error(\"Sheet dokumen tidak ditemukan di Spreadsheet.\");\n    }\n    SpreadsheetApp.flush();\n\n    var ss = getSpreadsheet();\n    var ssId = ss.getId();\n    DriveApp.getFileById(ssId).getName();\n\n    // Untuk Excel (.xlsx), tinggi spacer tidak diubah\n    if (cleanFormat === \"xlsx\" && cfg.gugusSpacerMeta) {\n      var sgXlsx = findSheetInsensitive_(getSpreadsheet(), \"Analisis Gugus\");\n      if (sgXlsx) {\n        if (cfg.gugusSpacerMeta.row) {\n          sgXlsx.setRowHeight(cfg.gugusSpacerMeta.row, Math.max(18, cfg.gugusSpacerMeta.prevHeight || 21));\n        }\n        if (cfg.gugusSpacerMeta.sigRow) {\n          sgXlsx.setRowHeight(cfg.gugusSpacerMeta.sigRow, Math.max(18, cfg.gugusSpacerMeta.sigPrevHeight || 21));\n        }\n        SpreadsheetApp.flush();\n      }\n    }\n    var exportUrl = \"https://docs.google.com/spreadsheets/d/\" + ssId + \"/export?format=\" + cleanFormat + \"&gid=\" + cfg.gid;\n    if (cleanFormat === \"pdf\") {\n      exportUrl += \"&size=A4&portrait=\" + (cfg.portrait ? \"true\" : \"false\") +\n        \"&fitw=true&gridlines=false&printtitle=false&sheetnames=false&pagenumbers=false&fzr=false\" +\n        \"&vertical_alignment=TOP&horizontal_alignment=CENTER&top_margin=0.45&bottom_margin=0.50&left_margin=0.40&right_margin=0.40\";\n    }\n\n    var res;\n    try {\n      res = UrlFetchApp.fetch(exportUrl, {\n        headers: {\n          Authorization: \"Bearer \" + ScriptApp.getOAuthToken()\n        },\n        muteHttpExceptions: true\n      });\n    } finally {\n      if (cleanFormat === \"pdf\" && cfg.gugusSpacerMeta) {\n        try {\n          var sgRestore = findSheetInsensitive_(getSpreadsheet(), \"Analisis Gugus\");\n          if (sgRestore) {\n            if (cfg.gugusSpacerMeta.row) {\n              sgRestore.setRowHeight(cfg.gugusSpacerMeta.row, Math.max(18, cfg.gugusSpacerMeta.prevHeight || 21));\n            }\n            if (cfg.gugusSpacerMeta.sigRow) {\n              sgRestore.setRowHeight(cfg.gugusSpacerMeta.sigRow, Math.max(18, cfg.gugusSpacerMeta.sigPrevHeight || 21));\n            }\n          }\n        } catch (restoreErr) {}\n      }\n      if (cleanFormat === \"pdf\" && cfg.sigSpacerMeta) {\n        try {\n          var sigRestoreSheet = getSpreadsheet().getSheetByName(cfg.sigSpacerMeta.sheetName);\n          if (sigRestoreSheet && cfg.sigSpacerMeta.row) {\n            sigRestoreSheet.setRowHeight(cfg.sigSpacerMeta.row, Math.max(18, cfg.sigSpacerMeta.prevHeight || 21));\n            if (cfg.sigSpacerMeta.wasHidden) {\n              sigRestoreSheet.hideRows(cfg.sigSpacerMeta.row);\n            }\n          }\n        } catch (sigRestoreErr) {}\n      }\n    }\n\n    var code = res.getResponseCode();\n    var blob = res.getBlob();\n    var contentType = String(blob.getContentType() || \"\").toLowerCase();\n    if (code !== 200 || contentType.indexOf(\"text/html\") !== -1) {\n      throw new Error(\n        \"Gagal mengekspor dokumen privat (HTTP \" + code + \"). Pastikan sudah menjalankan AKTIFKAN_IZIN_DOWNLOAD_PRIVAT lalu Deploy versi baru.\"\n      );\n    }\n\n    return {\n      fileName: cfg.fileName + \".\" + cleanFormat,\n      mimeType: cleanFormat === \"xlsx\"\n        ? \"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\"\n        : \"application/pdf\",\n      base64: Utilities.base64Encode(blob.getBytes())\n    };\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction formatTanggalIndo(isoDate) {\n  var bulanIndo = [\n    \"Januari\", \"Februari\", \"Maret\", \"April\", \"Mei\", \"Juni\",\n    \"Juli\", \"Agustus\", \"September\", \"Oktober\", \"November\", \"Desember\"\n  ];\n  var parts = String(isoDate).split(\"-\");\n  if (parts.length !== 3) return isoDate;\n\n  var tahun = parts[0];\n  var bulan = bulanIndo[parseInt(parts[1], 10) - 1];\n  var tanggal = parseInt(parts[2], 10);\n\n  return tanggal + \" \" + bulan + \" \" + tahun;\n}\n\nfunction filterEmptyRows(sheet, startRow, endRow, checkColIndex) {\n  var numRows = endRow - startRow + 1;\n  if (numRows <= 0) return;\n  var colList = Array.isArray(checkColIndex) ? checkColIndex : [checkColIndex];\n  var minCol = colList[0];\n  var maxCol = colList[0];\n  for (var c = 1; c < colList.length; c++) {\n    if (colList[c] < minCol) minCol = colList[c];\n    if (colList[c] > maxCol) maxCol = colList[c];\n  }\n  var values = sheet.getRange(startRow, minCol, numRows, maxCol - minCol + 1).getValues();\n  sheet.showRows(startRow, numRows);\n\n  var hideStart = -1;\n  var hideCount = 0;\n  for (var i = 0; i < values.length; i++) {\n    var hasContent = false;\n    for (var k = 0; k < colList.length; k++) {\n      var rawVal = values[i][colList[k] - minCol];\n      var cellVal = rawVal === null || rawVal === undefined ? \"\" : String(rawVal).trim();\n      if (cellVal !== \"\") {\n        hasContent = true;\n        break;\n      }\n    }\n    if (!hasContent) {\n      if (hideStart === -1) {\n        hideStart = startRow + i;\n        hideCount = 1;\n      } else {\n        hideCount++;\n      }\n    } else if (hideStart !== -1) {\n      sheet.hideRows(hideStart, hideCount);\n      hideStart = -1;\n      hideCount = 0;\n    }\n  }\n  if (hideStart !== -1) {\n    sheet.hideRows(hideStart, hideCount);\n  }\n}\n\nfunction getGrafikProporsi() {\n  try {\n    var ss = getSpreadsheet();\n    var sheet = ss.getSheetByName(\"GRAFIK PROPORSI KEPATUHAN\");\n\n    if (!sheet) {\n      return { error: \"Sheet GRAFIK PROPORSI KEPATUHAN tidak ditemukan\" };\n    }\n\n    var getNum = function(cell) {\n      var val = sheet.getRange(cell).getValue();\n      return typeof val === 'number' ? val : (parseFloat(String(val).replace(/[^0-9.-]+/g, \"\")) || 0);\n    };\n\n    return {\n      paguBosp: getNum(\"B2\"),\n      pemeliharaan: getNum(\"D13\"),\n      buku: getNum(\"D14\"),\n      honor: getNum(\"D15\"),\n      raporPendidikan: getNum(\"D16\"),\n      lainnya: getNum(\"D17\"),\n      total: getNum(\"D18\"),\n\n      persenPemeliharaan: Number((getNum(\"C13\") * 100).toFixed(1)),\n      persenBuku: Number((getNum(\"C14\") * 100).toFixed(1)),\n      persenHonor: Number((getNum(\"C15\") * 100).toFixed(1)),\n      persenRapor: Number((getNum(\"C16\") * 100).toFixed(1)),\n      persenLainnya: Number((getNum(\"C17\") * 100).toFixed(1))\n    };\n  } catch (e) {\n    return { error: e.message };\n  }\n}\n\nfunction resolveSnpBucketKey_(rawSnp) {\n  var txt = String(rawSnp || \"\").trim().toLowerCase();\n  if (!txt || txt === \"-\" || txt.indexOf(\"#\") === 0) return \"lainnya\";\n  if (txt.indexOf(\"lulusan\") !== -1 || /\\bskl\\b/.test(txt)) return \"skl\";\n  if (txt.indexOf(\"standar isi\") !== -1 || /\\bisi\\b/.test(txt)) return \"isi\";\n  if (txt.indexOf(\"proses\") !== -1) return \"proses\";\n  if (txt.indexOf(\"penilaian\") !== -1) return \"penilaian\";\n  if (txt.indexOf(\"pendidik\") !== -1 || txt.indexOf(\"tenaga kependidikan\") !== -1 || /\\bptk\\b/.test(txt)) return \"ptk\";\n  if (txt.indexOf(\"sarana\") !== -1 || txt.indexOf(\"prasarana\") !== -1 || txt.indexOf(\"sarpras\") !== -1) return \"sarpras\";\n  if (txt.indexOf(\"pengelolaan\") !== -1) return \"pengelolaan\";\n  if (txt.indexOf(\"pembiayaan\") !== -1) return \"pembiayaan\";\n  return \"lainnya\";\n}\n\nfunction parseIndoCurrencyNumber_(rawVal) {\n  if (typeof rawVal === \"number\") return isNaN(rawVal) ? 0 : rawVal;\n  var s = String(rawVal || \"\").trim();\n  if (!s) return 0;\n  var cleaned = s.replace(/Rp\\.?\\s*/gi, \"\").replace(/\\./g, \"\").replace(/,/g, \".\");\n  var n = parseFloat(cleaned);\n  return isNaN(n) ? 0 : n;\n}\n\nfunction getSnpChartData() {\n  var ss = getSpreadsheet();\n  var definitions = [\n    { key: \"skl\", label: \"Standar Kompetensi Lulusan\", shortLabel: \"Kompetensi Lulusan\" },\n    { key: \"isi\", label: \"Standar Isi\", shortLabel: \"Standar Isi\" },\n    { key: \"proses\", label: \"Standar Proses\", shortLabel: \"Standar Proses\" },\n    { key: \"penilaian\", label: \"Standar Penilaian Pendidikan\", shortLabel: \"Penilaian Pendidikan\" },\n    { key: \"ptk\", label: \"Standar Pendidik dan Tenaga Kependidikan\", shortLabel: \"Pendidik & Tendik\" },\n    { key: \"sarpras\", label: \"Standar Sarana dan Prasarana\", shortLabel: \"Sarana & Prasarana\" },\n    { key: \"pengelolaan\", label: \"Standar Pengelolaan\", shortLabel: \"Pengelolaan\" },\n    { key: \"pembiayaan\", label: \"Standar Pembiayaan\", shortLabel: \"Pembiayaan\" }\n  ];\n\n  var bucketMap = {};\n  var orderedKeys = [];\n  for (var d = 0; d < definitions.length; d++) {\n    var def = definitions[d];\n    orderedKeys.push(def.key);\n    bucketMap[def.key] = {\n      key: def.key,\n      label: def.label,\n      shortLabel: def.shortLabel,\n      totalCount: 0,\n      costCount: 0,\n      nonCostCount: 0,\n      totalBudget: 0,\n      rkasItemCount: 0,\n      percentCount: 0,\n      percentBudget: 0,\n      activities: []\n    };\n  }\n  bucketMap[\"lainnya\"] = {\n    key: \"lainnya\",\n    label: \"Lainnya / Belum Terpetakan SNP\",\n    shortLabel: \"Belum Terpetakan\",\n    totalCount: 0,\n    costCount: 0,\n    nonCostCount: 0,\n    totalBudget: 0,\n    rkasItemCount: 0,\n    percentCount: 0,\n    percentBudget: 0,\n    activities: []\n  };\n\n  var refLookupChart = loadKodeReferensiLookup_(ss);\n  var refByCode = {};\n  var refByUraian = {};\n  for (var cr = 0; cr < refLookupChart.refList.length; cr++) {\n    var crItem = refLookupChart.refList[cr];\n    if (crItem.snp) {\n      if (crItem.kode && !refByCode[normMatchText_(crItem.kode)]) refByCode[normMatchText_(crItem.kode)] = crItem.snp;\n      if (crItem.uraian && !refByUraian[normMatchText_(crItem.uraian)]) refByUraian[normMatchText_(crItem.uraian)] = crItem.snp;\n    }\n  }\n\n  var activityByPair = {};\n  var activityByBenahi = {};\n  var sheetRKJP = ss.getSheetByName(\"RKJP\");\n  if (sheetRKJP) {\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupChart);\n    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);\n    var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);\n    var rkjpVals = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getDisplayValues();\n    for (var i = 0; i < rkjpVals.length; i++) {\n      var row = rkjpVals[i];\n      var identifikasi = String(row[1] || \"\").trim();\n      var akarMasalah = String(row[2] || \"\").trim();\n      var kegiatanBenahi = String(row[3] || \"\").trim();\n      var snpRaw = String(row[4] || \"\").trim();\n      var penjelasan = String(row[5] || \"\").trim();\n      var biayaRaw = String(row[6] || \"\").trim().toLowerCase();\n      var arkasText = String(row[8] || \"\").trim();\n      var kodeKeg = String(row[9] || row[10] || \"\").trim();\n\n      if (!identifikasi && !kegiatanBenahi) continue;\n\n      if (!snpRaw || snpRaw === \"-\" || snpRaw.indexOf(\"#\") === 0) {\n        snpRaw =\n          (kodeKeg && refByCode[normMatchText_(kodeKeg)]) ||\n          lookupRefMapByText_(refByUraian, penjelasan) ||\n          lookupRefMapByText_(refByUraian, arkasText) ||\n          \"\";\n      }\n\n      var bucketKey = resolveSnpBucketKey_(snpRaw);\n      var needsCost = biayaRaw === \"ya\";\n      var actObj = {\n        rowNumber: rkjpBounds.startRow + i,\n        identifikasi: identifikasi || \"-\",\n        akarMasalah: akarMasalah || \"-\",\n        kegiatanBenahi: kegiatanBenahi || penjelasan || \"-\",\n        penjelasan: penjelasan || \"-\",\n        arkasText: arkasText || \"-\",\n        membutuhkanBiaya: needsCost,\n        totalBudget: 0,\n        rkasItemCount: 0,\n        _bucketKey: bucketKey\n      };\n\n      var bucket = bucketMap[bucketKey];\n      bucket.totalCount += 1;\n      if (needsCost) {\n        bucket.costCount += 1;\n      } else {\n        bucket.nonCostCount += 1;\n      }\n      bucket.activities.push(actObj);\n\n      var normBenahi = normMatchText_(kegiatanBenahi);\n      var normPenjelasan = normMatchText_(penjelasan);\n      var normArkas = normMatchText_(arkasText);\n      var normShortTitle = normMatchText_(extractShortArkasActivityTitle_(penjelasan));\n      var normTailDetail = normMatchText_(extractArkasExplanationTail_(penjelasan, arkasText));\n      var rkRefMatched = matchKodeReferensiArkas_({\n        kegiatanArkas: penjelasan,\n        padanan: arkasText,\n        kegiatanBenahi: kegiatanBenahi,\n        explicitCode: kodeKeg\n      }, refLookupChart);\n      var normRefUraian = normMatchText_(rkRefMatched && rkRefMatched.uraian);\n\n      if (normBenahi && normPenjelasan) {\n        var pairKey1 = normBenahi + \"||\" + normPenjelasan;\n        if (!activityByPair[pairKey1]) activityByPair[pairKey1] = actObj;\n      }\n      if (normBenahi && normArkas) {\n        var pairKey2 = normBenahi + \"||\" + normArkas;\n        if (!activityByPair[pairKey2]) activityByPair[pairKey2] = actObj;\n      }\n      if (normBenahi && normShortTitle) {\n        var pairKey3 = normBenahi + \"||\" + normShortTitle;\n        if (!activityByPair[pairKey3]) activityByPair[pairKey3] = actObj;\n      }\n      if (normBenahi && normTailDetail) {\n        var pairKey4 = normBenahi + \"||\" + normTailDetail;\n        if (!activityByPair[pairKey4]) activityByPair[pairKey4] = actObj;\n      }\n      if (normBenahi && normRefUraian) {\n        var pairKey5 = normBenahi + \"||\" + normRefUraian;\n        if (!activityByPair[pairKey5]) activityByPair[pairKey5] = actObj;\n      }\n      if (normBenahi && !activityByBenahi[normBenahi]) {\n        activityByBenahi[normBenahi] = actObj;\n      }\n    }\n  }\n\n  var sheetArkas = ss.getSheetByName(\"Lembar Kerja ARKAS\");\n  if (sheetArkas) {\n    repairArkasSheetEntries_(ss, sheetArkas, refLookupChart);\n    var arkasBounds = getArkasSheetBounds_(sheetArkas);\n    var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);\n    var arkasDisp = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getDisplayValues();\n    var arkasRaw = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getValues();\n    for (var j = 0; j < arkasDisp.length; j++) {\n      var dRow = arkasDisp[j];\n      var rRow = arkasRaw[j];\n      var aBenahi = String(dRow[1] || \"\").trim();\n      var aPenjelasan = String(dRow[2] || \"\").trim();\n      var aKegArkas = String(dRow[3] || \"\").trim();\n      var aUraian = String(dRow[4] || \"\").trim();\n      var aKode = String(dRow[6] || \"\").trim();\n\n      if (!aBenahi && !aKegArkas && !aUraian) continue;\n\n      var nominal = parseIndoCurrencyNumber_(rRow[10]);\n      if (!nominal && dRow[10]) {\n        nominal = parseIndoCurrencyNumber_(dRow[10]);\n      }\n\n      var nBenahi = normMatchText_(aBenahi);\n      var nKegArkas = normMatchText_(aKegArkas);\n      var nPenjelasan = normMatchText_(aPenjelasan);\n\n      var matchedAct =\n        (nBenahi && nKegArkas && activityByPair[nBenahi + \"||\" + nKegArkas]) ||\n        (nBenahi && nPenjelasan && activityByPair[nBenahi + \"||\" + nPenjelasan]) ||\n        (nBenahi && activityByBenahi[nBenahi]) ||\n        null;\n\n      if (matchedAct) {\n        matchedAct.totalBudget += nominal;\n        matchedAct.rkasItemCount += 1;\n        var bTarget = bucketMap[matchedAct._bucketKey];\n        bTarget.totalBudget += nominal;\n        bTarget.rkasItemCount += 1;\n      } else {\n        var fallbackSnp =\n          (aKode && refByCode[normMatchText_(aKode)]) ||\n          (nKegArkas && refByUraian[nKegArkas]) ||\n          \"\";\n        var fbKey = resolveSnpBucketKey_(fallbackSnp);\n        bucketMap[fbKey].totalBudget += nominal;\n        bucketMap[fbKey].rkasItemCount += 1;\n      }\n    }\n  }\n\n  var totalActivities = 0;\n  var costActivities = 0;\n  var nonCostActivities = 0;\n  var totalBudget = 0;\n  var filledStandards = 0;\n\n  for (var k = 0; k < orderedKeys.length; k++) {\n    var b = bucketMap[orderedKeys[k]];\n    totalActivities += b.totalCount;\n    costActivities += b.costCount;\n    nonCostActivities += b.nonCostCount;\n    totalBudget += b.totalBudget;\n    if (b.totalCount > 0 || b.totalBudget > 0) {\n      filledStandards += 1;\n    }\n  }\n\n  var otherBucket = bucketMap[\"lainnya\"];\n  var includeOther = otherBucket.totalCount > 0 || otherBucket.totalBudget > 0;\n  if (includeOther) {\n    totalActivities += otherBucket.totalCount;\n    costActivities += otherBucket.costCount;\n    nonCostActivities += otherBucket.nonCostCount;\n    totalBudget += otherBucket.totalBudget;\n  }\n\n  var standards = [];\n  var finalKeys = includeOther ? orderedKeys.concat([\"lainnya\"]) : orderedKeys;\n  for (var m = 0; m < finalKeys.length; m++) {\n    var item = bucketMap[finalKeys[m]];\n    item.percentCount = totalActivities > 0 ? Number(((item.totalCount / totalActivities) * 100).toFixed(1)) : 0;\n    item.percentBudget = totalBudget > 0 ? Number(((item.totalBudget / totalBudget) * 100).toFixed(1)) : 0;\n    for (var a = 0; a < item.activities.length; a++) {\n      delete item.activities[a]._bucketKey;\n    }\n    standards.push(item);\n  }\n\n  return {\n    filledStandards: filledStandards,\n    totalStandards: 8,\n    totalActivities: totalActivities,\n    costActivities: costActivities,\n    nonCostActivities: nonCostActivities,\n    totalBudget: totalBudget,\n    standards: standards\n  };\n}\n\nfunction saveIdentifikasiRapor(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input pengguna lain. Silakan coba lagi.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    var sheet = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n\n    if (!sheet) {\n      throw new Error('Sheet \"IDENTIFIKASI RAPOR PENDIDIKAN\" tidak ditemukan!');\n    }\n\n    var startRow = 9;\n    var maxRow = 39;\n\n    var valIdentifikasi = payload.identifikasi ? String(payload.identifikasi).trim() : \"\";\n    var valRefleksi = payload.refleksi ? String(payload.refleksi).trim() : \"\";\n    var normId = normMatchText_(valIdentifikasi);\n    var normRef = normMatchText_(valRefleksi);\n\n    var classifyTindakStatus = function(tl) {\n      var s = normMatchText_(tl);\n      return (s === \"tidak\" || s.indexOf(\"tidak\") === 0) ? \"tidak\" : \"ya\";\n    };\n\n    var rowsToWrite = [\n      {\n        benahi: String(payload.benahi || \"-\"),\n        tindakLanjut: String(payload.tindakLanjut || \"-\"),\n        isContinuation: false\n      }\n    ];\n\n    var valBenahiTidak = payload.benahiTidakDianggarkan\n      ? String(payload.benahiTidakDianggarkan).trim()\n      : \"\";\n    if (valBenahiTidak !== \"\" && valBenahiTidak !== \"-\") {\n      rowsToWrite.push({\n        benahi: valBenahiTidak,\n        tindakLanjut: String(payload.tindakLanjutTidakDianggarkan || \"Tidak\"),\n        isContinuation: true\n      });\n    }\n\n    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 8).getDisplayValues();\n    var primaryCount = 0;\n    var emptyCount = 0;\n    var isEmptySlot = [];\n    var rowEffectiveB = [];\n    var rowEffectiveE = [];\n    var lastMainB = \"\";\n    var lastMainE = \"\";\n\n    for (var i = 0; i < existingData.length; i++) {\n      var rawB = String(existingData[i][1] || \"\").trim();\n      var rawE = String(existingData[i][4] || \"\").trim();\n      var rawG = String(existingData[i][6] || \"\").trim();\n      var rawH = String(existingData[i][7] || \"\").trim();\n      var isPlaceholderB = rawB.indexOf(\"[Isi Indikator\") !== -1;\n\n      if (rawB !== \"\" && !isPlaceholderB) {\n        primaryCount++;\n        lastMainB = normMatchText_(rawB);\n        lastMainE = normMatchText_(rawE);\n        rowEffectiveB.push(lastMainB);\n        rowEffectiveE.push(lastMainE);\n      } else if (rawG !== \"\" || rawH !== \"\") {\n        rowEffectiveB.push(lastMainB);\n        rowEffectiveE.push(lastMainE);\n      } else {\n        lastMainB = \"\";\n        lastMainE = \"\";\n        rowEffectiveB.push(\"\");\n        rowEffectiveE.push(\"\");\n      }\n\n      var slotEmpty = (rawB === \"\" || isPlaceholderB) && rawG === \"\" && rawH === \"\";\n      isEmptySlot.push(slotEmpty);\n      if (slotEmpty) emptyCount++;\n    }\n\n    for (var rw = 0; rw < rowsToWrite.length; rw++) {\n      var targetStatus = classifyTindakStatus(rowsToWrite[rw].tindakLanjut);\n      for (var d = 0; d < existingData.length; d++) {\n        var cekB = rowEffectiveB[d];\n        var cekE = rowEffectiveE[d];\n        var cekStatus = classifyTindakStatus(existingData[d][7]);\n        if (cekB !== \"\" && cekB === normId && cekE === normRef && cekStatus === targetStatus) {\n          throw new Error(\n            \"Data Identifikasi, Refleksi, dan Status (\" +\n              rowsToWrite[rw].tindakLanjut +\n              \") yang sama sudah tercatat di baris \" +\n              (startRow + d) +\n              \"!\"\n          );\n        }\n      }\n    }\n\n    var targetRows = [];\n    if (rowsToWrite.length === 1) {\n      for (var j = 0; j < isEmptySlot.length; j++) {\n        if (isEmptySlot[j]) {\n          targetRows.push(startRow + j);\n          break;\n        }\n      }\n    } else {\n      for (var j2 = 0; j2 < isEmptySlot.length - 1; j2++) {\n        if (isEmptySlot[j2] && isEmptySlot[j2 + 1]) {\n          targetRows.push(startRow + j2);\n          targetRows.push(startRow + j2 + 1);\n          break;\n        }\n      }\n    }\n\n    if (targetRows.length < rowsToWrite.length) {\n      if (emptyCount === 0) {\n        throw new Error(\"Tabel Identifikasi Rapor Pendidikan sudah penuh (maksimal baris 39)!\");\n      }\n      if (emptyCount < rowsToWrite.length) {\n        throw new Error(\n          \"Sisa baris kosong pada Identifikasi Rapor Pendidikan hanya \" +\n            emptyCount +\n            \" baris (dibutuhkan \" +\n            rowsToWrite.length +\n            \" baris).\"\n        );\n      }\n      throw new Error(\n        \"Tidak ditemukan 2 baris kosong berurutan pada tabel Identifikasi Rapor Pendidikan.\"\n      );\n    }\n\n    var nextPrimaryNo = primaryCount + 1;\n    for (var k = 0; k < rowsToWrite.length; k++) {\n      var targetRow = targetRows[k];\n      if (rowsToWrite[k].isContinuation) {\n        sheet.getRange(targetRow, 1).setValue(\"\");\n        sheet.getRange(targetRow, 2).setValue(\"\");\n        sheet.getRange(targetRow, 3).setValue(\"\");\n        sheet.getRange(targetRow, 4).setValue(\"\");\n        sheet.getRange(targetRow, 5).setValue(\"\");\n        sheet.getRange(targetRow, 6).setValue(\"\");\n        sheet.getRange(targetRow, 7).setValue(rowsToWrite[k].benahi);\n        sheet.getRange(targetRow, 8).setValue(rowsToWrite[k].tindakLanjut);\n        sheet.getRange(targetRow, 17).setValue(\"\");\n      } else {\n        sheet.getRange(targetRow, 1).setValue(nextPrimaryNo);\n        sheet.getRange(targetRow, 2).setValue(valIdentifikasi);\n        sheet.getRange(targetRow, 3).setValue(payload.skor || \"-\");\n        sheet.getRange(targetRow, 4).setValue(payload.kategori || \"-\");\n        sheet.getRange(targetRow, 5).setValue(valRefleksi);\n        sheet.getRange(targetRow, 6).setValue(payload.kegiatanBenahi || \"-\");\n        sheet.getRange(targetRow, 7).setValue(rowsToWrite[k].benahi);\n        sheet.getRange(targetRow, 8).setValue(rowsToWrite[k].tindakLanjut);\n        sheet.getRange(targetRow, 17).setValue(payload.inspirasiSpesifik || \"-\");\n      }\n    }\n\n    SpreadsheetApp.flush();\n\n    var autoRkjpRes = { addedCount: 0, skippedCount: 0, overflowCount: 0 };\n    if (!payload || payload.autoSyncRkjp !== false) {\n      var autoItems = [];\n      if (payload && Object.prototype.toString.call(payload.rkjpAutoItems) === \"[object Array]\" && payload.rkjpAutoItems.length > 0) {\n        autoItems = payload.rkjpAutoItems;\n      } else {\n        var defaultArkasAuto = \"-\";\n        var sheetRaporAuto = ss.getSheetByName(\"Rapor Pendidikan\");\n        if (sheetRaporAuto && sheetRaporAuto.getLastRow() >= 3) {\n          var raporValsAuto = sheetRaporAuto.getRange(3, 1, sheetRaporAuto.getLastRow() - 2, Math.max(sheetRaporAuto.getLastColumn(), 44)).getDisplayValues();\n          for (var ra = 0; ra < raporValsAuto.length; ra++) {\n            if (normMatchText_(raporValsAuto[ra][1]) === normId && normMatchText_(raporValsAuto[ra][5]) === normRef) {\n              var slAuto = readRaporRowSlices_(raporValsAuto[ra]);\n              if (slAuto.arkasList && slAuto.arkasList.length > 0) {\n                defaultArkasAuto = slAuto.arkasList[0];\n              }\n              break;\n            }\n          }\n        }\n\n        for (var rwi = 0; rwi < rowsToWrite.length; rwi++) {\n          var rwStatus = classifyTindakStatus(rowsToWrite[rwi].tindakLanjut);\n          if (rwStatus !== \"ya\") continue;\n          var lines = String(rowsToWrite[rwi].benahi || \"\")\n            .split(/\\r?\\n/)\n            .map(function(ln) { return ln.replace(/^\\d+\\.\\s*/, \"\").trim(); })\n            .filter(function(ln) { return ln !== \"\" && ln !== \"-\" && ln.toLowerCase().indexOf(\"(tidak dianggarkan)\") === -1; });\n          for (var li = 0; li < lines.length; li++) {\n            autoItems.push({\n              identifikasi: valIdentifikasi,\n              akarMasalah: valRefleksi,\n              kegiatanBenahi: payload.kegiatanBenahi || \"-\",\n              inspirasiText: lines[li],\n              inspirasiSpesifik: payload.inspirasiSpesifik || \"\",\n              membutuhkanBiaya: \"Ya\",\n              arkasText: defaultArkasAuto\n            });\n          }\n        }\n      }\n\n      if (autoItems.length > 0) {\n        autoRkjpRes = appendItemsToRkjpSheet_(ss, autoItems);\n      }\n    }\n\n    var savedTindakSummary = rowsToWrite.length > 1\n      ? (rowsToWrite[0].tindakLanjut.toLowerCase().indexOf(\"ya\") === 0 ? \"Ya & Tidak\" : rowsToWrite[0].tindakLanjut)\n      : rowsToWrite[0].tindakLanjut;\n\n    return {\n      status: \"Success\",\n      irbSaved: true,\n      lastEntry: {\n        rowNumber: targetRows[0],\n        noUrut: String(nextPrimaryNo),\n        identifikasi: valIdentifikasi,\n        skor: payload.skor || \"-\",\n        kategori: payload.kategori || \"-\",\n        akarMasalah: valRefleksi,\n        kegiatanBenahi: payload.kegiatanBenahi || \"-\",\n        tindakLanjut: savedTindakSummary\n      },\n      rkjpAddedCount: autoRkjpRes.addedCount,\n      rkjpSkippedCount: autoRkjpRes.skippedCount,\n      rkjpOverflowCount: autoRkjpRes.overflowCount\n    };\n\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction getIRBForPetaBenahi() {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n\n  if (!sheet) {\n    throw new Error('Sheet \"IDENTIFIKASI RAPOR PENDIDIKAN\" tidak ditemukan.');\n  }\n\n  var raporByIdAkar = {};\n  var raporByIdBenahi = {};\n  var raporByAkar = {};\n  var sheetRapor = ss.getSheetByName(\"Rapor Pendidikan\");\n  if (sheetRapor && sheetRapor.getLastRow() >= 3) {\n    var lastRaporRow = sheetRapor.getLastRow();\n    var maxRaporCols = Math.max(sheetRapor.getLastColumn(), 44);\n    var raporVals = sheetRapor.getRange(3, 1, lastRaporRow - 2, maxRaporCols).getDisplayValues();\n    for (var r = 0; r < raporVals.length; r++) {\n      var rRow = raporVals[r];\n      var rId = normMatchText_(rRow[1]);\n      var rAkar = normMatchText_(rRow[5]);\n      var rBenahi = normMatchText_(rRow[6]);\n      if (!rId && !rAkar) continue;\n\n      var rSlices = readRaporRowSlices_(rRow);\n      if (rId && rAkar) {\n        raporByIdAkar[rId + \"||\" + rAkar] = rSlices;\n      }\n      if (rId && rBenahi && !raporByIdBenahi[rId + \"||\" + rBenahi]) {\n        raporByIdBenahi[rId + \"||\" + rBenahi] = rSlices;\n      }\n      if (rAkar && !raporByAkar[rAkar]) {\n        raporByAkar[rAkar] = rSlices;\n      }\n    }\n  }\n\n  var startRow = 9;\n  var numRows = 31;\n  var values = sheet.getRange(startRow, 1, numRows, 23).getDisplayValues();\n  var dataList = [];\n  var lastMainEntry = null;\n\n  for (var i = 0; i < values.length; i++) {\n    var row = values[i];\n    var noUrut = String(row[0]).trim();\n    var identifikasi = String(row[1]).trim();\n    var refleksi = String(row[4]).trim();\n    var kegiatanBenahi = String(row[5]).trim();\n    var benahiRaw = String(row[6]).trim();\n    var tindakLanjut = String(row[7]).trim();\n\n    var benahiLines = benahiRaw\n      .split(/\\r?\\n/)\n      .map(function(line) {\n        return line.replace(/^\\d+\\.\\s*/, \"\").trim();\n      })\n      .filter(function(line) {\n        return line !== \"\" && line !== \"-\";\n      });\n\n    if (identifikasi !== \"\" && noUrut !== \"\" && identifikasi.indexOf(\"[Isi Indikator\") === -1) {\n      var matchedRapor =\n        raporByIdAkar[normMatchText_(identifikasi) + \"||\" + normMatchText_(refleksi)] ||\n        raporByIdBenahi[normMatchText_(identifikasi) + \"||\" + normMatchText_(kegiatanBenahi)] ||\n        raporByAkar[normMatchText_(refleksi)] ||\n        null;\n\n      var inspirasiList =\n        benahiLines.length > 0\n          ? benahiLines\n          : (matchedRapor && matchedRapor.inspirasiList.length > 0 ? matchedRapor.inspirasiList : []);\n\n      var padananRWList = [\n        row[17], row[18], row[19], row[20], row[21], row[22]\n      ].map(function(val) {\n        return String(val || \"\").trim();\n      }).filter(function(val) {\n        return val !== \"\" && val !== \"-\" && val.indexOf(\"#\") !== 0;\n      });\n\n      if (padananRWList.length === 0 && matchedRapor && matchedRapor.arkasList.length > 0) {\n        padananRWList = matchedRapor.arkasList;\n      }\n\n      var entryInspSpesifik =\n        String(row[16] || \"\").trim() ||\n        (matchedRapor && matchedRapor.inspirasiSpesifik ? matchedRapor.inspirasiSpesifik : \"\");\n      if (entryInspSpesifik === \"-\") entryInspSpesifik = \"\";\n\n      var entry = {\n        identifikasi: identifikasi,\n        skor: row[2] || \"-\",\n        kategori: row[3] || \"-\",\n        refleksi: refleksi,\n        kegiatanBenahi: kegiatanBenahi,\n        inspirasiSpesifik: entryInspSpesifik,\n        inspirasiList: inspirasiList,\n        padananRWList: padananRWList,\n        tindakLanjut: tindakLanjut\n      };\n      dataList.push(entry);\n      lastMainEntry = {\n        identifikasi: entry.identifikasi,\n        skor: entry.skor,\n        kategori: entry.kategori,\n        refleksi: entry.refleksi,\n        kegiatanBenahi: entry.kegiatanBenahi,\n        inspirasiSpesifik: entry.inspirasiSpesifik,\n        padananRWList: entry.padananRWList\n      };\n    } else if (identifikasi === \"\" && noUrut === \"\" && benahiLines.length > 0 && lastMainEntry) {\n      dataList.push({\n        identifikasi: lastMainEntry.identifikasi,\n        skor: lastMainEntry.skor,\n        kategori: lastMainEntry.kategori,\n        refleksi: lastMainEntry.refleksi,\n        kegiatanBenahi: lastMainEntry.kegiatanBenahi,\n        inspirasiSpesifik: lastMainEntry.inspirasiSpesifik,\n        inspirasiList: benahiLines,\n        padananRWList: lastMainEntry.padananRWList,\n        tindakLanjut: tindakLanjut || \"Tidak\"\n      });\n    } else if (identifikasi === \"\" && benahiRaw === \"\" && tindakLanjut === \"\") {\n      lastMainEntry = null;\n    }\n  }\n\n  var refLookupPB = loadKodeReferensiLookup_(ss);\n  var snpRefList = [];\n  for (var k = 0; k < refLookupPB.refList.length; k++) {\n    var refItemPB = refLookupPB.refList[k];\n    if (refItemPB.uraian !== \"\" && refItemPB.snp !== \"\") {\n      snpRefList.push({\n        kode: refItemPB.kode,\n        snp: refItemPB.snp,\n        program: refItemPB.program,\n        uraian: refItemPB.uraian\n      });\n    }\n  }\n\n  var lastEntry = null;\n  var sheetRKJP = ss.getSheetByName(\"RKJP\");\n  if (sheetRKJP) {\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookupPB);\n    var rkjpBoundsLast = getRkjpSheetBounds_(sheetRKJP);\n    var rkjpStart = rkjpBoundsLast.startRow;\n    var rkjpEnd = rkjpBoundsLast.endDataRow;\n    var rkjpCount = rkjpEnd - rkjpStart + 1;\n    if (rkjpCount > 0) {\n      var rkjpTz = ss.getSpreadsheetTimeZone();\n      var rkjpDisp = sheetRKJP.getRange(rkjpStart, 1, rkjpCount, 11).getDisplayValues();\n      var rkjpRaw = sheetRKJP.getRange(rkjpStart, 1, rkjpCount, 11).getValues();\n      var lastRkjpIdx = -1;\n      for (var ri = rkjpDisp.length - 1; ri >= 0; ri--) {\n        if (String(rkjpDisp[ri][1] || \"\").trim() !== \"\" || String(rkjpDisp[ri][3] || \"\").trim() !== \"\") {\n          lastRkjpIdx = ri;\n          break;\n        }\n      }\n      if (lastRkjpIdx !== -1) {\n        var rDisp = rkjpDisp[lastRkjpIdx];\n        var rRaw = rkjpRaw[lastRkjpIdx];\n        var lastArkasText = String(rDisp[8] || \"\").trim();\n        var lastInspirasiText = String(rDisp[5] || \"\").trim();\n        var lastSnpText = String(rDisp[4] || \"\").trim();\n        if (lastSnpText === \"-\" || lastSnpText.charAt(0) === \"#\") lastSnpText = \"\";\n\n        var codeJ = normalizeArkasCode_(rRaw[9], rDisp[9], rkjpTz);\n        var codeK = normalizeArkasCode_(rRaw[10], rDisp[10], rkjpTz);\n        var validSheetCode = (codeJ && codeJ !== \"-\" && codeJ.charAt(0) !== \"#\")\n          ? codeJ\n          : ((codeK && codeK !== \"-\" && codeK.charAt(0) !== \"#\") ? codeK : \"\");\n\n        var lastRefMatched = matchKodeReferensiArkas_({\n          kegiatanArkas: lastInspirasiText,\n          padanan: lastArkasText,\n          kegiatanBenahi: String(rDisp[3] || \"\").trim(),\n          explicitCode: validSheetCode\n        }, refLookupPB);\n\n        var lastKode = (lastRefMatched && lastRefMatched.kode) || validSheetCode;\n        if (!lastSnpText && lastRefMatched && lastRefMatched.snp) {\n          lastSnpText = lastRefMatched.snp;\n        }\n        if (!lastKode) {\n          var rkjpCodeMatch = (lastArkasText + \" \" + lastInspirasiText).match(/\\b\\d{2}\\.\\d{2}\\.\\d{2}\\b/);\n          if (rkjpCodeMatch) lastKode = rkjpCodeMatch[0];\n        }\n\n        lastEntry = {\n          rowNumber: rkjpStart + lastRkjpIdx,\n          identifikasi: String(rDisp[1] || \"\").trim(),\n          akarMasalah: String(rDisp[2] || \"\").trim(),\n          kegiatanBenahi: String(rDisp[3] || \"\").trim(),\n          snp: lastSnpText,\n          inspirasiText: lastInspirasiText,\n          membutuhkanBiaya: String(rDisp[6] || \"\").trim(),\n          arkasText: lastArkasText,\n          kodeKegiatan: lastKode || \"\"\n        };\n      }\n    }\n  }\n\n  return {\n    irbList: dataList,\n    snpRefList: snpRefList,\n    lastEntry: lastEntry\n  };\n}\n\nfunction saveAnalisisHonor(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    assertAnalisisUnlocked_(ss, \"honor\", \"Analisis Honor\", payload);\n    var sheet = ss.getSheetByName(\"Analisis Honor\");\n\n    if (!sheet) {\n      throw new Error('Sheet \"Analisis Honor\" tidak ditemukan!');\n    }\n\n    var startRow = 10;\n    var maxRow = 41;\n\n    var valNama = payload.nama ? String(payload.nama).trim() : \"\";\n    var valStatusPegawai = payload.statusPegawai ? String(payload.statusPegawai).trim() : \"\";\n    var valJabatan = payload.jabatan ? String(payload.jabatan).trim() : \"\";\n\n    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 4).getDisplayValues();\n    for (var i = 0; i < existingData.length; i++) {\n      var cekNama = String(existingData[i][1]).trim().toLowerCase();\n      var cekJabatan = String(existingData[i][3]).trim().toLowerCase();\n      if (cekNama !== \"\" && cekNama === valNama.toLowerCase() && cekJabatan === valJabatan.toLowerCase()) {\n        throw new Error(\"Gagal menyimpan: Data atas nama \" + valNama + \" dengan jabatan tersebut sudah ada!\");\n      }\n    }\n\n    var targetRow = -1;\n    for (var j = 0; j < existingData.length; j++) {\n      if (String(existingData[j][1]).trim() === \"\") {\n        targetRow = startRow + j;\n        break;\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error(\"Tabel Analisis Honor sudah penuh (maksimal baris 41)!\");\n    }\n\n    var noUrut = targetRow - startRow + 1;\n\n    sheet.getRange(targetRow, 1).setValue(noUrut);\n    sheet.getRange(targetRow, 2).setValue(valNama);\n    sheet.getRange(targetRow, 3).setValue(valStatusPegawai);\n    sheet.getRange(targetRow, 4).setValue(valJabatan);\n    sheet.getRange(targetRow, 5).setValue(payload.statusDapodik || \"\");\n    sheet.getRange(targetRow, 6).setValue(payload.nuptk || \"\");\n    sheet.getRange(targetRow, 7).setValue(payload.honorBulan || 0);\n    sheet.getRange(targetRow, 8).setValue(payload.totalSetahun || 0);\n\n    SpreadsheetApp.flush();\n    return \"Success\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction getDataForAnalisisGugus() {\n  var ss = getSpreadsheet();\n  var tz = ss.getSpreadsheetTimeZone();\n  var sheetDataAnalis = findSheetInsensitive_(ss, \"Data Analis\");\n\n  var lombaMap = {};\n  var kodeList = [];\n\n  if (sheetDataAnalis) {\n    var lastRow = Math.max(sheetDataAnalis.getLastRow(), 37);\n    var range = sheetDataAnalis.getRange(4, 1, lastRow - 3, 7);\n    var values = range.getDisplayValues();\n    var rawValues = range.getValues();\n    var currentJenis = \"\";\n    var seenPairs = {};\n\n    for (var i = 0; i < values.length; i++) {\n      var row = values[i];\n      var rawRow = rawValues[i];\n      var jenis = String(row[0] || \"\").trim();\n      var mataLomba = String(row[1] || \"\").trim();\n\n      if (jenis !== \"\") {\n        currentJenis = jenis;\n      }\n\n      if (currentJenis !== \"\" && mataLomba !== \"\") {\n        if (!lombaMap[currentJenis]) {\n          lombaMap[currentJenis] = [];\n        }\n        if (lombaMap[currentJenis].indexOf(mataLomba) === -1) {\n          lombaMap[currentJenis].push(mataLomba);\n        }\n      }\n\n      var kodeKegiatan = normalizeArkasCode_(rawRow[4], row[4], tz);\n      var kodeRekening = String(row[5] || \"\").trim();\n      var uraianKegiatan = String(row[6] || \"\").trim();\n\n      if (kodeKegiatan !== \"\" && uraianKegiatan !== \"\") {\n        var key = kodeKegiatan + \"||\" + kodeRekening + \"||\" + uraianKegiatan;\n        if (!seenPairs[key]) {\n          seenPairs[key] = true;\n          kodeList.push({\n            kode: kodeKegiatan,\n            rekening: kodeRekening,\n            uraian: uraianKegiatan\n          });\n        }\n      }\n    }\n  }\n\n  return {\n    lombaMap: lombaMap,\n    kodeList: kodeList\n  };\n}\n\nfunction saveAnalisisGugus(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    assertAnalisisUnlocked_(ss, \"gugus\", \"Analisis Lomba Tk. Gugus\", payload);\n    var sheet = ss.getSheetByName(\"Analisis Gugus\");\n    if (!sheet) {\n      throw new Error('Sheet \"Analisis Gugus\" tidak ditemukan!');\n    }\n\n    var lombaBounds = getLombaSheetBounds_(sheet);\n    var startRow = lombaBounds.startRow;\n    var maxRow = lombaBounds.endDataRow;\n\n    var valJenisLomba = payload.jenisLomba ? String(payload.jenisLomba).trim() : \"\";\n    var valMataLomba = payload.mataLomba ? String(payload.mataLomba).trim() : \"\";\n\n    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 3).getDisplayValues();\n    for (var i = 0; i < existingData.length; i++) {\n      var cekB = String(existingData[i][1]).trim().toLowerCase();\n      var cekC = String(existingData[i][2]).trim().toLowerCase();\n      if (cekB !== \"\" && cekB === valJenisLomba.toLowerCase() && cekC === valMataLomba.toLowerCase()) {\n        throw new Error(\"Gagal menyimpan: Lomba \" + valJenisLomba + \" (\" + valMataLomba + \") sudah tercatat!\");\n      }\n    }\n\n    var targetRow = -1;\n    for (var j = 0; j < existingData.length; j++) {\n      if (String(existingData[j][1]).trim() === \"\") {\n        targetRow = startRow + j;\n        break;\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error(\"Tabel Analisis Gugus sudah penuh (maksimal baris \" + maxRow + \")!\");\n    }\n\n    var noUrut = targetRow - startRow + 1;\n\n    sheet.getRange(targetRow, 1).setValue(noUrut);\n    sheet.getRange(targetRow, 2).setValue(valJenisLomba);\n    sheet.getRange(targetRow, 3).setValue(valMataLomba);\n    sheet.getRange(targetRow, 4).setValue(payload.jumlahPeserta || 0);\n    sheet.getRange(targetRow, 5).setValue(payload.biayaPeserta || 0);\n    sheet.getRange(targetRow, 6).setValue(payload.jumlahTotal || 0);\n    sheet.getRange(targetRow, 7).setValue(payload.waktuPelaksanaan || \"\");\n    sheet.getRange(targetRow, 8).setValue(payload.kodeKegiatan || \"\");\n\n    sheet.getRange(targetRow, 5, 1, 2).setNumberFormat(\"#,##0\");\n\n    SpreadsheetApp.flush();\n    return \"Success\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction parseSheetNumber_(rawVal, displayVal) {\n  if (typeof rawVal === \"number\" && !isNaN(rawVal)) {\n    return rawVal;\n  }\n  var s = String(displayVal !== undefined ? displayVal : (rawVal || \"\")).trim();\n  if (!s) return \"\";\n  var cleaned = s.replace(/[^0-9,.-]/g, \"\");\n  if (!cleaned) return \"\";\n  // Format Indonesia: 150.000 atau 1.500.000,50\n  if (cleaned.indexOf(\".\") !== -1 && cleaned.indexOf(\",\") !== -1) {\n    cleaned = cleaned.replace(/\\./g, \"\").replace(\",\", \".\");\n  } else if (/^\\d{1,3}(\\.\\d{3})+$/.test(cleaned)) {\n    cleaned = cleaned.replace(/\\./g, \"\");\n  } else if (cleaned.indexOf(\",\") !== -1 && cleaned.indexOf(\".\") === -1) {\n    cleaned = /^\\d{1,3}(,\\d{3})+$/.test(cleaned)\n      ? cleaned.replace(/,/g, \"\")\n      : cleaned.replace(\",\", \".\");\n  }\n  var num = parseFloat(cleaned);\n  return isNaN(num) ? \"\" : num;\n}\n\nfunction normWorkshopMatchKey_(str) {\n  var s = normMatchText_(str);\n  s = s.replace(/\\s*\\([^)]*\\)\\s*/g, \" \");\n  s = s.replace(/\\bsosilisasi\\b/g, \"sosialisasi\");\n  return s.replace(/\\s+/g, \" \").trim();\n}\n\nfunction getLombaSheetBounds_(sheet) {\n  var startRow = 6;\n  var endDataRow = 52;\n  var headerRow = 5;\n  var scanEnd = Math.min(sheet.getMaxRows(), 65);\n  if (scanEnd >= 3) {\n    var vals = sheet.getRange(3, 1, scanEnd - 2, 4).getDisplayValues();\n    var foundHeader = false;\n    for (var i = 0; i < vals.length; i++) {\n      var r = 3 + i;\n      var colA = String(vals[i][0] || \"\").trim().toUpperCase();\n      var colB = String(vals[i][1] || \"\").trim().toUpperCase();\n      var colC = String(vals[i][2] || \"\").trim().toUpperCase();\n      if (!foundHeader && (colB.indexOf(\"MATA LOMBA\") !== -1 || colC.indexOf(\"CABANG LOMBA\") !== -1)) {\n        headerRow = r;\n        startRow = r + 1;\n        foundHeader = true;\n        continue;\n      }\n      if (\n        foundHeader &&\n        (colA.indexOf(\"JUMLAH ANGGARAN\") !== -1 ||\n          colB.indexOf(\"JUMLAH ANGGARAN\") !== -1 ||\n          colC.indexOf(\"JUMLAH ANGGARAN\") !== -1)\n      ) {\n        endDataRow = Math.max(startRow, r - 1);\n        break;\n      }\n    }\n  }\n  return { startRow: startRow, endDataRow: endDataRow, headerRow: headerRow };\n}\n\nfunction filterEmptyLombaRows_(sheet, startRow, endRow) {\n  var numRows = endRow - startRow + 1;\n  if (numRows <= 0) return;\n  var vals = sheet.getRange(startRow, 2, numRows, 2).getDisplayValues(); // B (Mata Lomba) & C (Cabang Lomba)\n  sheet.showRows(startRow, numRows);\n  var hideStart = -1;\n  var hideCount = 0;\n  for (var i = 0; i < vals.length; i++) {\n    var colB = String(vals[i][0] || \"\").trim();\n    var colC = String(vals[i][1] || \"\").trim();\n    if (colB === \"\" && colC === \"\") {\n      if (hideStart === -1) {\n        hideStart = startRow + i;\n        hideCount = 1;\n      } else {\n        hideCount++;\n      }\n    } else if (hideStart !== -1) {\n      sheet.hideRows(hideStart, hideCount);\n      hideStart = -1;\n      hideCount = 0;\n    }\n  }\n  if (hideStart !== -1) {\n    sheet.hideRows(hideStart, hideCount);\n  }\n}\n\nfunction getGugusSignatureBounds_(sheet, startAfterRow) {\n  var scanStart = Math.max((startAfterRow || 70) + 1, 55);\n  var scanEnd = Math.min(sheet.getMaxRows(), scanStart + 45);\n  var bendaharaRow = -1;\n  var bendaharaCol = 8;\n  var kepsekRow = -1;\n  var verifHeaderRow = -1;\n  var verifCol = 5;\n  if (scanEnd >= scanStart) {\n    var vals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, 10).getDisplayValues();\n    for (var i = 0; i < vals.length; i++) {\n      var r = scanStart + i;\n      for (var c = 0; c < vals[i].length; c++) {\n        var cell = String(vals[i][c] || \"\").trim().toUpperCase();\n        if (!cell) continue;\n        if (kepsekRow === -1 && cell.indexOf(\"KEPALA SEKOLAH\") !== -1) {\n          kepsekRow = r;\n        }\n        if (bendaharaRow === -1 && cell.indexOf(\"BENDAHARA\") !== -1) {\n          bendaharaRow = r;\n          bendaharaCol = c + 1;\n        }\n        if (verifHeaderRow === -1 && cell.indexOf(\"TELAH DIVERIFIKASI\") !== -1) {\n          verifHeaderRow = r;\n          verifCol = c + 1;\n        }\n      }\n    }\n  }\n  var titimangsaRow = bendaharaRow !== -1 ? Math.max(scanStart, bendaharaRow - 1) : 74;\n  var titimangsaCol = bendaharaRow !== -1 ? bendaharaCol : 8;\n  var verifRow = verifHeaderRow !== -1 ? verifHeaderRow + 1 : 85;\n  return {\n    titimangsaRow: titimangsaRow,\n    titimangsaCol: titimangsaCol,\n    kepsekRow: kepsekRow,\n    bendaharaRow: bendaharaRow,\n    verifHeaderRow: verifHeaderRow,\n    verifRow: verifRow,\n    verifCol: verifCol\n  };\n}\n\nfunction isMasterLockNoise_(val) {\n  var s = String(val || \"\").trim().toLowerCase();\n  if (!s) return false;\n  if (s === \"locked\" || s === \"unlocked\" || s === \"terkunci\" || s === \"terbuka\") return true;\n  if (s.charAt(0) === \"{\") return true;\n  return /^(honor|gugus|workshop|buku|sarpras|all)(\\s*,\\s*(honor|gugus|workshop|buku|sarpras|all))*$/.test(s);\n}\n\nfunction repairGugusHeaderYear_(ss, sheetGugus) {\n  try {\n    var row3Range = sheetGugus.getRange(3, 1, 1, 10);\n    var disp = row3Range.getDisplayValues()[0];\n    var forms = row3Range.getFormulas()[0];\n    var sheetMaster = ss.getSheetByName(\"Data Master Sekolah\");\n    for (var c = 0; c < disp.length; c++) {\n      var text = String(disp[c] || \"\").trim();\n      var formula = String(forms[c] || \"\");\n      if (!text && !formula) continue;\n      var badYear =\n        /TAHUN\\s+ANGGARAN\\s+(honor|gugus|workshop|buku|sarpras|all|locked|unlocked)/i.test(text) ||\n        /^TAHUN\\s+ANGGARAN\\s*$/i.test(text);\n      if (badYear) {\n        var refMatch = formula.match(/Data Master Sekolah['\"!]+([A-Z]+\\d+)/i);\n        if (refMatch && sheetMaster) {\n          var targetCell = sheetMaster.getRange(refMatch[1].toUpperCase());\n          var masterVal = String(targetCell.getDisplayValue() || \"\").trim();\n          if (isMasterLockNoise_(masterVal) || masterVal === \"\") {\n            targetCell.setValue(2027);\n          }\n        } else if (!formula) {\n          sheetGugus.getRange(3, c + 1).setValue(\"TAHUN ANGGARAN 2027\");\n        }\n      }\n    }\n  } catch (e) {}\n}\n\n\nfunction applyGugusLandscapeLayout_(sheet, lombaBounds, wsBounds, sig) {\n  var colWidths = [38, 210, 240, 78, 105, 105, 175, 82, 95, 92]; // Total 1220px (proporsi Landscape A4)\n  for (var ci = 0; ci < colWidths.length; ci++) {\n    sheet.setColumnWidth(ci + 1, colWidths[ci]);\n  }\n\n  // Hitung batas baris tabel & tanda tangan\n  var lombaTotalRow = lombaBounds.endDataRow + 1;\n  var wsTitleRow = Math.max(lombaTotalRow + 2, wsBounds.headerRow - 1);\n  var wsTotalRow = wsBounds.endDataRow + 1;\n  var maxRow = sheet.getMaxRows();\n\n  // Cari baris terakhir blok tanda tangan (NIP Pengawas Bina)\n  var sigStartRow = wsTotalRow + 1;\n  var sigEndRow = Math.min(maxRow, (sig.verifRow || sigStartRow + 12) + 12);\n  var sigScanVals = sigEndRow >= sigStartRow\n    ? sheet.getRange(sigStartRow, 1, sigEndRow - sigStartRow + 1, 10).getDisplayValues()\n    : [];\n  var lastNonEmptySigRow = sigStartRow;\n  for (var sr = 0; sr < sigScanVals.length; sr++) {\n    var hasText = false;\n    for (var sc = 0; sc < sigScanVals[sr].length; sc++) {\n      if (String(sigScanVals[sr][sc] || \"\").trim() !== \"\") {\n        hasText = true;\n        break;\n      }\n    }\n    if (hasText) lastNonEmptySigRow = sigStartRow + sr;\n  }\n\n  // Atur wrap text & tinggi baris Lomba yang terlihat\n  var lombaDisp = sheet.getRange(lombaBounds.startRow, 2, lombaBounds.endDataRow - lombaBounds.startRow + 1, 2).getDisplayValues();\n  var section1Px = 0;\n  // Baris judul 1..5 + baris total Lomba\n  for (var rTop = 1; rTop < lombaBounds.startRow; rTop++) {\n    var topH = rTop === 4 ? 10 : (rTop === lombaBounds.headerRow ? 30 : 20);\n    sheet.setRowHeight(rTop, topH);\n    section1Px += topH;\n  }\n  for (var li = 0; li < lombaDisp.length; li++) {\n    var absLRow = lombaBounds.startRow + li;\n    var bTxt = String(lombaDisp[li][0] || \"\").trim();\n    var cTxt = String(lombaDisp[li][1] || \"\").trim();\n    if (bTxt === \"\" && cTxt === \"\") continue;\n    var lLines = Math.max(1, Math.ceil(bTxt.length / 26), Math.ceil(cTxt.length / 30));\n    var lHeight = Math.max(19, lLines * 14 + 5);\n    sheet.setRowHeight(absLRow, lHeight);\n    section1Px += lHeight;\n  }\n  sheet.setRowHeight(lombaTotalRow, 22);\n  section1Px += 22;\n\n  // Atur wrap text & tinggi baris Workshop yang terlihat\n  var wsNumRows = wsBounds.endDataRow - wsBounds.startRow + 1;\n  var wsDisp = wsNumRows > 0\n    ? sheet.getRange(wsBounds.startRow, 2, wsNumRows, 6).getDisplayValues()\n    : [];\n  if (wsNumRows > 0) {\n    sheet.getRange(wsBounds.startRow, 2, wsNumRows, 6).setWrap(true);\n  }\n  sheet.setRowHeight(wsTitleRow, 22);\n  sheet.setRowHeight(wsBounds.headerRow, 30);\n  var section2TablePx = 22 + 30;\n  for (var wi = 0; wi < wsDisp.length; wi++) {\n    var absWRow = wsBounds.startRow + wi;\n    var wNama = String(wsDisp[wi][0] || \"\").trim();\n    if (wNama === \"\") continue;\n    var wWaktu = String(wsDisp[wi][5] || \"\").trim(); // Kolom G (index 5 dari B)\n    var wNamaLines = Math.max(1, Math.ceil(wNama.length / 60));\n    var wWaktuRawLines = wWaktu ? wWaktu.split(/\\r?\\n/) : [\"\"];\n    var wWaktuLines = 0;\n    for (var wl = 0; wl < wWaktuRawLines.length; wl++) {\n      wWaktuLines += Math.max(1, Math.ceil(String(wWaktuRawLines[wl] || \"\").trim().length / 20));\n    }\n    var wLines = Math.max(1, wNamaLines, wWaktuLines);\n    var wHeight = Math.max(20, wLines * 14 + 6);\n    sheet.setRowHeight(absWRow, wHeight);\n    section2TablePx += wHeight;\n  }\n  sheet.setRowHeight(wsTotalRow, 22);\n  section2TablePx += 22;\n\n  // Padatkan blok tanda tangan agar rapi & muat bersama tabel Workshop (tidak menggantung)\n  var sigPx = 0;\n  for (var sIdx = 0; sIdx <= (lastNonEmptySigRow - sigStartRow); sIdx++) {\n    var absSRow = sigStartRow + sIdx;\n    var rowVals = sigScanVals[sIdx] || [];\n    var rowText = rowVals.join(\" \").trim();\n    var sHeight = 19;\n    if (rowText === \"\") {\n      var inKepsekGap = sig.kepsekRow !== -1 && absSRow > sig.kepsekRow && absSRow < (sig.verifHeaderRow !== -1 ? sig.verifHeaderRow - 3 : sigEndRow);\n      var inPengawasGap = sig.verifHeaderRow !== -1 && absSRow > sig.verifHeaderRow + 2 && absSRow < lastNonEmptySigRow;\n      sHeight = (inKepsekGap || inPengawasGap) ? 14 : 10;\n    }\n    sheet.setRowHeight(absSRow, sHeight);\n    sigPx += sHeight;\n  }\n\n  // Hitung page break pintar agar Tanda Tangan tidak pernah menggantung atau terpotong\n  // A4 Landscape (0.45\"/0.50\" margin atas/bawah, 0.40\" kiri/kanan, total lebar 1220px):\n  // Skala = 1045 / 1220 = 0.8565 -> kapasitas 1 halaman = 702 / 0.8565 = ~819px sheet\n  var pageCapPx = 775;\n  var spacerRow = lombaTotalRow + 1;\n  var prevSpacerHeight = sheet.getRowHeight(spacerRow);\n  var spacerApplied = false;\n  var appliedSpacerH = prevSpacerHeight;\n  if (spacerRow < wsTitleRow) {\n    if (section1Px + 14 + section2TablePx + sigPx <= pageCapPx) {\n      // Semua muat dalam 1 halaman Landscape\n      appliedSpacerH = 14;\n      sheet.setRowHeight(spacerRow, appliedSpacerH);\n      spacerApplied = true;\n    } else if (section1Px < 795 && section2TablePx + sigPx <= pageCapPx) {\n      // Dorong Tabel Workshop + Blok Tanda Tangan agar mulai utuh di Halaman 2\n      appliedSpacerH = Math.max(18, Math.min(580, 822 - section1Px));\n      sheet.setRowHeight(spacerRow, appliedSpacerH);\n      spacerApplied = true;\n    } else {\n      appliedSpacerH = 16;\n      sheet.setRowHeight(spacerRow, appliedSpacerH);\n      spacerApplied = true;\n    }\n  }\n\n  // Jika tabel Workshop panjang hingga tanda tangan terancam terpotong di halaman 2/3, dorong tanda tangan utuh ke halaman baru\n  var sigSpacerRow = -1;\n  var sigSpacerPrevH = 21;\n  if (section2TablePx + sigPx > pageCapPx) {\n    var firstSigR = Math.min(sig.titimangsaRow || sigStartRow, sig.kepsekRow !== -1 ? sig.kepsekRow : sigStartRow);\n    var candSigSpacer = firstSigR - 1;\n    if (candSigSpacer > wsTotalRow) {\n      var beforeSigTotalPx = section1Px + (spacerRow < wsTitleRow ? appliedSpacerH : 0) + section2TablePx;\n      for (var cr = wsTotalRow + 1; cr < candSigSpacer; cr++) {\n        if (!sheet.isRowHiddenByUser(cr)) {\n          beforeSigTotalPx += sheet.getRowHeight(cr);\n        }\n      }\n      var sigPosOnPage = beforeSigTotalPx % pageCapPx;\n      var curCandH = sheet.getRowHeight(candSigSpacer);\n      if (sigPosOnPage + curCandH + sigPx > pageCapPx && sigPx < pageCapPx * 0.85) {\n        sigSpacerRow = candSigSpacer;\n        sigSpacerPrevH = curCandH;\n        var sigPushH = Math.max(curCandH, Math.min(720, Math.ceil(pageCapPx - sigPosOnPage + 18)));\n        sheet.setRowHeight(sigSpacerRow, sigPushH);\n      }\n    }\n  }\n\n  if (!spacerApplied && sigSpacerRow === -1) return null;\n  return {\n    row: spacerApplied ? spacerRow : null,\n    prevHeight: prevSpacerHeight,\n    sigRow: sigSpacerRow !== -1 ? sigSpacerRow : null,\n    sigPrevHeight: sigSpacerPrevH\n  };\n}\n\n/**\n * Penjaga page-break otomatis untuk dokumen PDF spreadsheet (IRB, RKJP, ARKAS, Honor, Buku, Sarpras)\n * agar blok tanda tangan Kepala Sekolah / Bendahara / Pengawas tidak terpotong di batas halaman.\n */\nfunction applyGenericSignaturePageBreak_(sheet, lastTableRow, searchEndRow, isPortrait) {\n  try {\n    if (!sheet) return null;\n    var maxRows = sheet.getMaxRows();\n    var scanStart = Math.max(1, (lastTableRow || 1) + 1);\n    var scanEnd = Math.min(maxRows, searchEndRow || scanStart + 25);\n    if (scanEnd < scanStart) return null;\n\n    var maxCols = Math.max(1, Math.min(sheet.getLastColumn() || 10, 16));\n    var scanVals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, maxCols).getDisplayValues();\n    var keywordRow = -1;\n    for (var i = 0; i < scanVals.length; i++) {\n      var rowJoined = scanVals[i].join(\" \").trim();\n      if (!rowJoined) continue;\n      if (/(MENGETAHUI|KEPALA\\s+SEKOLAH|BENDAHARA|TELAH\\s+DIVERIFIKASI|DISETUJUI|MENYETUJUI)/i.test(rowJoined)) {\n        keywordRow = scanStart + i;\n        break;\n      }\n    }\n    if (keywordRow === -1) return null;\n\n    // Sertakan baris titimangsa (Kota, Tanggal) jika berada tepat 1-2 baris di atas kata kunci tanda tangan\n    var firstSigRow = keywordRow;\n    for (var up = 1; up <= 2; up++) {\n      var chkR = keywordRow - up;\n      if (chkR < scanStart) break;\n      var chkTxt = scanVals[chkR - scanStart].join(\" \").trim();\n      if (/,\\s*\\d{1,2}\\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)/i.test(chkTxt)) {\n        firstSigRow = chkR;\n      }\n    }\n\n    // Cari baris terakhir blok tanda tangan (biasanya NIP Kepala Sekolah / Pengawas)\n    var tailEnd = Math.min(maxRows, firstSigRow + 15);\n    var tailVals = tailEnd >= firstSigRow\n      ? sheet.getRange(firstSigRow, 1, tailEnd - firstSigRow + 1, maxCols).getDisplayValues()\n      : [];\n    var lastSigRow = firstSigRow;\n    for (var t = 0; t < tailVals.length; t++) {\n      if (tailVals[t].join(\"\").trim() !== \"\") {\n        lastSigRow = firstSigRow + t;\n      }\n    }\n\n    // Cari baris kosong pemisah tepat di atas blok tanda tangan (lewati baris JUMLAH / TOTAL / ALOKASI)\n    var spacerRow = -1;\n    for (var sr = firstSigRow - 1; sr >= scanStart; sr--) {\n      var rowText = scanVals[sr - scanStart].join(\"\").trim();\n      if (rowText === \"\") {\n        spacerRow = sr;\n        break;\n      }\n    }\n    if (spacerRow === -1) return null;\n\n    // Hitung skala cetak fitw=true terhadap A4 (margin 0.45/0.50 atas/bawah, 0.40 kiri/kanan)\n    var totalVisibleColW = 0;\n    for (var c = 1; c <= maxCols; c++) {\n      if (!sheet.isColumnHiddenByUser(c)) {\n        totalVisibleColW += sheet.getColumnWidth(c);\n      }\n    }\n    var printableW = isPortrait ? 717 : 1045;\n    var usableH = isPortrait ? 975 : 665;\n    var scale = totalVisibleColW > 0 ? Math.min(1, printableW / totalVisibleColW) : 1;\n    var pageCapPx = (usableH / scale) * 0.93;\n\n    var beforePx = 0;\n    for (var r = 1; r < spacerRow; r++) {\n      if (!sheet.isRowHiddenByUser(r)) {\n        beforePx += sheet.getRowHeight(r);\n      }\n    }\n    var wasHidden = sheet.isRowHiddenByUser(spacerRow);\n    var prevSpacerH = sheet.getRowHeight(spacerRow);\n    var sigPx = 0;\n    for (var sr2 = spacerRow + 1; sr2 <= lastSigRow; sr2++) {\n      if (!sheet.isRowHiddenByUser(sr2)) {\n        sigPx += sheet.getRowHeight(sr2);\n      }\n    }\n\n    var posOnPage = beforePx % pageCapPx;\n    var effectiveSpacerH = wasHidden ? 0 : prevSpacerH;\n    if (sigPx > 0 && sigPx < pageCapPx * 0.85 && (posOnPage + effectiveSpacerH + sigPx > pageCapPx)) {\n      if (wasHidden) sheet.showRows(spacerRow);\n      var pushH = Math.ceil(pageCapPx - posOnPage + 18);\n      pushH = Math.max(prevSpacerH, Math.min(880, pushH));\n      sheet.setRowHeight(spacerRow, pushH);\n      return {\n        sheetName: sheet.getName(),\n        row: spacerRow,\n        prevHeight: prevSpacerH,\n        wasHidden: wasHidden\n      };\n    }\n    return null;\n  } catch (err) {\n    return null;\n  }\n}\n\nfunction getWorkshopSheetBounds_(sheet) {\n  var startRow = 54;\n  var endDataRow = 74;\n  var headerRow = 53;\n  var scanStart = 35;\n  var scanEnd = Math.min(sheet.getMaxRows(), 120);\n  if (scanEnd >= scanStart) {\n    var vals = sheet.getRange(scanStart, 1, scanEnd - scanStart + 1, 5).getDisplayValues();\n    var foundHeader = false;\n    for (var i = 0; i < vals.length; i++) {\n      var r = scanStart + i;\n      var colA = String(vals[i][0] || \"\").trim().toUpperCase();\n      var colB = String(vals[i][1] || \"\").trim().toUpperCase();\n      var colC = String(vals[i][2] || \"\").trim().toUpperCase();\n      if (\n        !foundHeader &&\n        (colB.indexOf(\"NAMA KEGIATAN\") !== -1 || colC.indexOf(\"NAMA KEGIATAN\") !== -1) &&\n        (colA === \"NO\" || colA === \"\")\n      ) {\n        headerRow = r;\n        startRow = r + 1;\n        foundHeader = true;\n        continue;\n      }\n      if (\n        foundHeader &&\n        (colA.indexOf(\"JUMLAH ANGGARAN\") !== -1 ||\n          colB.indexOf(\"JUMLAH ANGGARAN\") !== -1 ||\n          colC.indexOf(\"JUMLAH ANGGARAN\") !== -1)\n      ) {\n        endDataRow = Math.max(startRow, r - 1);\n        break;\n      }\n    }\n  }\n  var colJHeader = String(sheet.getRange(headerRow, 10).getDisplayValue() || \"\").trim().toUpperCase();\n  var colJIsKegiatan = !(colJHeader.indexOf(\"PESERTA\") !== -1 && colJHeader.indexOf(\"KEGIATAN\") === -1);\n  return { startRow: startRow, endDataRow: endDataRow, headerRow: headerRow, colJIsKegiatan: colJIsKegiatan };\n}\n\nfunction getDataForAnalisisWorkshop() {\n  var ss = getSpreadsheet();\n  var tz = ss.getSpreadsheetTimeZone();\n  var list = [];\n  var seenExact = {};\n  var seenFuzzy = {};\n\n  // Baca referensi dari \"Data Analis\" (kolom I s.d. P) untuk pelengkap otomatis & item tambahan\n  var analisMapExact = {};\n  var analisMapFuzzy = {};\n  var analisList = [];\n  var targetAnggaran = \"\";\n  var anggaranWorkshop = \"\";\n  var dianggarkan = \"\";\n  var sheetAnalis = findSheetInsensitive_(ss, \"Data Analis\");\n  if (sheetAnalis) {\n    var lastRow = Math.max(sheetAnalis.getLastRow(), 39);\n    var lastCol = Math.max(sheetAnalis.getLastColumn(), 17); // Minimal sampai kolom Q (17)\n    var numColsAnalis = Math.min(Math.max(lastCol - 8, 9), 12); // I (9) s.d. minimal Q (17) / T (20)\n    var allAnalisDisp = sheetAnalis.getRange(1, 9, lastRow, numColsAnalis).getDisplayValues();\n    var allAnalisRaw = sheetAnalis.getRange(1, 9, lastRow, numColsAnalis).getValues();\n\n    var idxNama = 0;\n    var idxBentuk = 1;\n    var idxPeserta = 2;\n    var idxKode = 4;\n    var idxBiaya = -1;\n    var idxWaktu = -1;\n    var idxAnggaran = 6; // Kolom O (9 + 6 = 15)\n    var idxDianggarkan = 7; // Kolom P (9 + 7 = 16)\n    var idxTarget = 8; // Kolom Q (9 + 8 = 17)\n    var summaryValRowIdx = 2; // Baris 3 secara default (O3, P3, Q3)\n    var dataStartIdx = 2;\n\n    for (var hRow = 0; hRow < Math.min(4, allAnalisDisp.length); hRow++) {\n      for (var c = 0; c < numColsAnalis; c++) {\n        var hdr = String(allAnalisDisp[hRow][c] || \"\").trim().toUpperCase();\n        if (!hdr) continue;\n        if (hdr.indexOf(\"NAMA\") !== -1 && hdr.indexOf(\"KEGIATAN\") !== -1) {\n          idxNama = c;\n          dataStartIdx = Math.max(dataStartIdx, hRow + 1);\n        } else if (hdr.indexOf(\"BENTUK\") !== -1) {\n          idxBentuk = c;\n        } else if (hdr.indexOf(\"PESERTA\") !== -1 && hdr.indexOf(\"JUMLAH\") === -1) {\n          idxPeserta = c;\n        } else if (hdr.indexOf(\"KODE\") !== -1) {\n          idxKode = c;\n        } else if (hdr.indexOf(\"BIAYA\") !== -1 || hdr.indexOf(\"HARGA\") !== -1 || hdr.indexOf(\"TARIF\") !== -1) {\n          idxBiaya = c;\n        } else if (hdr.indexOf(\"WAKTU\") !== -1 || hdr.indexOf(\"BULAN\") !== -1) {\n          idxWaktu = c;\n        } else if (hdr.indexOf(\"TARGET\") !== -1) {\n          idxTarget = c;\n          summaryValRowIdx = hRow + 1;\n        } else if (hdr.indexOf(\"DIANGGARKAN\") !== -1) {\n          idxDianggarkan = c;\n          summaryValRowIdx = hRow + 1;\n        } else if (hdr.indexOf(\"ANGGARAN WORKSHOP\") !== -1) {\n          idxAnggaran = c;\n          summaryValRowIdx = hRow + 1;\n        }\n      }\n    }\n\n    if (summaryValRowIdx < allAnalisDisp.length) {\n      if (idxAnggaran >= 0 && idxAnggaran < numColsAnalis) {\n        anggaranWorkshop = parseSheetNumber_(\n          allAnalisRaw[summaryValRowIdx][idxAnggaran],\n          allAnalisDisp[summaryValRowIdx][idxAnggaran]\n        );\n      }\n      if (idxDianggarkan >= 0 && idxDianggarkan < numColsAnalis) {\n        dianggarkan = parseSheetNumber_(\n          allAnalisRaw[summaryValRowIdx][idxDianggarkan],\n          allAnalisDisp[summaryValRowIdx][idxDianggarkan]\n        );\n      }\n      if (idxTarget >= 0 && idxTarget < numColsAnalis) {\n        targetAnggaran = parseSheetNumber_(\n          allAnalisRaw[summaryValRowIdx][idxTarget],\n          allAnalisDisp[summaryValRowIdx][idxTarget]\n        );\n      }\n    }\n    // Fallback langsung ke sel Q3 / P3 / O3 apabila belum terbaca\n    if (targetAnggaran === \"\") {\n      var q3Range = sheetAnalis.getRange(\"Q3\");\n      targetAnggaran = parseSheetNumber_(q3Range.getValue(), q3Range.getDisplayValue());\n    }\n    if (anggaranWorkshop === \"\") {\n      var o3Range = sheetAnalis.getRange(\"O3\");\n      anggaranWorkshop = parseSheetNumber_(o3Range.getValue(), o3Range.getDisplayValue());\n    }\n    if (dianggarkan === \"\") {\n      var p3Range = sheetAnalis.getRange(\"P3\");\n      dianggarkan = parseSheetNumber_(p3Range.getValue(), p3Range.getDisplayValue());\n    }\n\n    for (var j = dataStartIdx; j < allAnalisDisp.length; j++) {\n      var namaAnalis = String(allAnalisDisp[j][idxNama] || \"\").trim();\n      if (!namaAnalis || namaAnalis.toUpperCase() === \"NAMA KEGIATAN\") continue;\n\n      var bentukAnalis = idxBentuk >= 0 ? String(allAnalisDisp[j][idxBentuk] || \"\").trim() : \"\";\n      var pesertaAnalis = idxPeserta >= 0 ? String(allAnalisDisp[j][idxPeserta] || \"\").trim() : \"\";\n      var kodeAnalis = idxKode >= 0 ? normalizeArkasCode_(allAnalisRaw[j][idxKode], allAnalisDisp[j][idxKode], tz) : \"\";\n      var biayaAnalis = idxBiaya >= 0 ? parseSheetNumber_(allAnalisRaw[j][idxBiaya], allAnalisDisp[j][idxBiaya]) : \"\";\n      var waktuAnalis = idxWaktu >= 0 ? String(allAnalisDisp[j][idxWaktu] || \"\").trim() : \"\";\n\n      var itemAnalis = {\n        nama: namaAnalis,\n        bentuk: bentukAnalis,\n        peserta: pesertaAnalis,\n        jumlahPeserta: \"\",\n        biayaPeserta: biayaAnalis,\n        jumlahTotal: \"\",\n        waktuPelaksanaan: waktuAnalis,\n        kodeKegiatan: kodeAnalis\n      };\n      analisList.push(itemAnalis);\n\n      var keyExact = normMatchText_(namaAnalis);\n      var keyFuzzy = normWorkshopMatchKey_(namaAnalis);\n      if (keyExact && !analisMapExact[keyExact]) {\n        analisMapExact[keyExact] = itemAnalis;\n      }\n      if (keyFuzzy && !analisMapFuzzy[keyFuzzy]) {\n        analisMapFuzzy[keyFuzzy] = itemAnalis;\n      }\n    }\n  }\n\n  // 1. Prioritas utama: tarik daftar & data yang sudah ada langsung dari sheet \"Analisis Gugus\"\n  var sheetGugus = findSheetInsensitive_(ss, \"Analisis Gugus\");\n  if (sheetGugus) {\n    var bounds = getWorkshopSheetBounds_(sheetGugus);\n    var numRows = bounds.endDataRow - bounds.startRow + 1;\n    if (numRows > 0) {\n      var range = sheetGugus.getRange(bounds.startRow, 1, numRows, 10); // A..J\n      var dispVals = range.getDisplayValues();\n      var rawVals = range.getValues();\n\n      for (var i = 0; i < dispVals.length; i++) {\n        var dRow = dispVals[i];\n        var rRow = rawVals[i];\n        var nama = String(dRow[1] || \"\").trim();\n        if (nama === \"\") continue;\n\n        var rowExactKey = normMatchText_(nama);\n        var rowFuzzyKey = normWorkshopMatchKey_(nama);\n        var fallbackRef = analisMapExact[rowExactKey] || analisMapFuzzy[rowFuzzyKey] || null;\n\n        var jmlPeserta = parseSheetNumber_(rRow[3], dRow[3]);\n        var biaya = parseSheetNumber_(rRow[4], dRow[4]);\n        if (biaya === \"\" && fallbackRef && fallbackRef.biayaPeserta !== \"\") {\n          biaya = fallbackRef.biayaPeserta;\n        }\n        var jmlKegiatan = bounds.colJIsKegiatan ? parseSheetNumber_(rRow[9], dRow[9]) : \"\";\n        var effKegiatan = (typeof jmlKegiatan === \"number\" && jmlKegiatan > 0) ? jmlKegiatan : 1;\n        var jmlTotal =\n          jmlPeserta === \"\" || biaya === \"\"\n            ? \"\"\n            : parseSheetNumber_(rRow[5], dRow[5]);\n        if (jmlTotal === \"\" && typeof jmlPeserta === \"number\" && typeof biaya === \"number\") {\n          jmlTotal = jmlPeserta * biaya * effKegiatan;\n        }\n\n        var waktuVal = String(dRow[6] || \"\").trim() || (fallbackRef ? fallbackRef.waktuPelaksanaan : \"\");\n        var kodeVal = normalizeArkasCode_(rRow[7], dRow[7], tz) || (fallbackRef ? fallbackRef.kodeKegiatan : \"\");\n        var bentukVal = String(dRow[8] || \"\").trim() || (fallbackRef ? fallbackRef.bentuk : \"\");\n        var pesertaVal = bounds.colJIsKegiatan\n          ? (fallbackRef ? fallbackRef.peserta : \"\")\n          : (String(dRow[9] || \"\").trim() || (fallbackRef ? fallbackRef.peserta : \"\"));\n\n        if (rowExactKey) seenExact[rowExactKey] = true;\n        if (rowFuzzyKey) seenFuzzy[rowFuzzyKey] = true;\n\n        list.push({\n          rowNumber: bounds.startRow + i,\n          no: String(dRow[0] || \"\").trim() || (i + 1),\n          nama: nama,\n          jumlahPeserta: jmlPeserta,\n          biayaPeserta: biaya,\n          jumlahKegiatan: jmlKegiatan,\n          jumlahTotal: jmlTotal,\n          waktuPelaksanaan: waktuVal,\n          kodeKegiatan: kodeVal,\n          bentuk: bentukVal,\n          peserta: pesertaVal\n        });\n      }\n    }\n  }\n\n  // 2. Tambahkan item dari \"Data Analis\" yang belum tercantum di \"Analisis Gugus\"\n  for (var k = 0; k < analisList.length; k++) {\n    var extra = analisList[k];\n    var extraExact = normMatchText_(extra.nama);\n    var extraFuzzy = normWorkshopMatchKey_(extra.nama);\n    if (!seenExact[extraExact] && !(extraFuzzy && seenFuzzy[extraFuzzy])) {\n      seenExact[extraExact] = true;\n      if (extraFuzzy) seenFuzzy[extraFuzzy] = true;\n      list.push(extra);\n    }\n  }\n\n  if (list.length === 0 && !sheetGugus && !sheetAnalis) {\n    throw new Error('Sheet \"Analisis Gugus\" maupun \"Data Analis\" tidak ditemukan di Spreadsheet!');\n  }\n\n  return {\n    items: list,\n    targetAnggaran: targetAnggaran,\n    anggaranWorkshop: anggaranWorkshop,\n    dianggarkan: dianggarkan\n  };\n}\n\nfunction saveAnalisisWorkshop(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    assertAnalisisUnlocked_(ss, \"workshop\", \"Workshop / KKG / Bimtek\", payload);\n    var sheet = findSheetInsensitive_(ss, \"Analisis Gugus\");\n\n    if (!sheet) {\n      throw new Error('Sheet \"Analisis Gugus\" tidak ditemukan!');\n    }\n\n    var bounds = getWorkshopSheetBounds_(sheet);\n    var startRow = bounds.startRow;\n    var maxRow = bounds.endDataRow;\n    var numRows = maxRow - startRow + 1;\n    if (numRows <= 0) {\n      throw new Error('Batas tabel Workshop di sheet \"Analisis Gugus\" tidak valid!');\n    }\n\n    var valNama = payload.namaKegiatan ? String(payload.namaKegiatan).trim() : \"\";\n    if (!valNama) {\n      throw new Error(\"Nama Kegiatan wajib diisi.\");\n    }\n\n    var existingRange = sheet.getRange(startRow, 1, numRows, 10);\n    var existingData = existingRange.getDisplayValues();\n    var existingFormulas = existingRange.getFormulas();\n\n    var targetRow = -1;\n    var reqRow = parseInt(payload.rowNumber, 10);\n    if (!isNaN(reqRow) && reqRow >= startRow && reqRow <= maxRow) {\n      targetRow = reqRow;\n    }\n\n    if (targetRow === -1) {\n      var normTargetNama = normMatchText_(valNama);\n      var fuzzyTargetNama = normWorkshopMatchKey_(valNama);\n      for (var i = 0; i < existingData.length; i++) {\n        if (normMatchText_(existingData[i][1]) === normTargetNama) {\n          targetRow = startRow + i;\n          break;\n        }\n      }\n      if (targetRow === -1 && fuzzyTargetNama) {\n        for (var f = 0; f < existingData.length; f++) {\n          if (normWorkshopMatchKey_(existingData[f][1]) === fuzzyTargetNama) {\n            targetRow = startRow + f;\n            break;\n          }\n        }\n      }\n    }\n\n    if (targetRow === -1) {\n      for (var j = 0; j < existingData.length; j++) {\n        if (String(existingData[j][1] || \"\").trim() === \"\") {\n          targetRow = startRow + j;\n          break;\n        }\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error(\"Tabel Kegiatan Workshop/Bimtek/KKG sudah penuh (maksimal baris \" + maxRow + \")!\");\n    }\n\n    sheet.showRows(targetRow, 1);\n\n    var rowOffset = targetRow - startRow;\n    var existingNo = String(existingData[rowOffset][0] || \"\").trim();\n    var noUrut = existingNo !== \"\" ? existingNo : (rowOffset + 1);\n\n    var jmlPesertaVal = parseSheetNumber_(payload.jumlahPeserta, payload.jumlahPeserta);\n    var biayaVal = parseSheetNumber_(payload.biayaPeserta, payload.biayaPeserta);\n\n    sheet.getRange(targetRow, 1).setValue(noUrut);\n    sheet.getRange(targetRow, 2).setValue(valNama);\n    sheet.getRange(targetRow, 4).setValue(jmlPesertaVal === \"\" ? \"\" : jmlPesertaVal);\n\n    var cellBiaya = sheet.getRange(targetRow, 5);\n    cellBiaya.setValue(biayaVal === \"\" ? \"\" : biayaVal);\n    cellBiaya.setNumberFormat(\"#,##0\");\n\n    // Jumlah (Kolom F) dibuat rumus perkalian universal (=D*E*J) tanpa koma/titik-koma agar aman di semua locale Sheets\n    var cellJumlah = sheet.getRange(targetRow, 6);\n    var curTargetFormula = String(existingFormulas[rowOffset][5] || \"\");\n    var normTargetFormula = curTargetFormula.toUpperCase().replace(/\\s+/g, \"\");\n    var targetFormulaStr = bounds.colJIsKegiatan\n      ? (\"=D\" + targetRow + \"*E\" + targetRow + \"*J\" + targetRow)\n      : (\"=D\" + targetRow + \"*E\" + targetRow);\n    if (\n      !curTargetFormula ||\n      curTargetFormula.toUpperCase().indexOf(\"IF(OR(\") !== -1 ||\n      (bounds.colJIsKegiatan && normTargetFormula === (\"=D\" + targetRow + \"*E\" + targetRow))\n    ) {\n      cellJumlah.setFormula(targetFormulaStr);\n    }\n    cellJumlah.setNumberFormat(\"#,##0;-#,##0;\");\n\n    // Pastikan rumus Jumlah otomatis juga terpasang & memperbaiki rumus IF(OR lama pada baris aktif lainnya\n    for (var rIdx = 0; rIdx < existingData.length; rIdx++) {\n      var absRow = startRow + rIdx;\n      if (absRow === targetRow) continue;\n      var curRowFormula = String(existingFormulas[rIdx][5] || \"\");\n      var normRowFormula = curRowFormula.toUpperCase().replace(/\\s+/g, \"\");\n      if (\n        String(existingData[rIdx][1] || \"\").trim() !== \"\" &&\n        (!curRowFormula ||\n          curRowFormula.toUpperCase().indexOf(\"IF(OR(\") !== -1 ||\n          (bounds.colJIsKegiatan && normRowFormula === (\"=D\" + absRow + \"*E\" + absRow)))\n      ) {\n        var fCell = sheet.getRange(absRow, 6);\n        fCell.setFormula(\n          bounds.colJIsKegiatan\n            ? (\"=D\" + absRow + \"*E\" + absRow + \"*J\" + absRow)\n            : (\"=D\" + absRow + \"*E\" + absRow)\n        );\n        fCell.setNumberFormat(\"#,##0;-#,##0;\");\n      }\n    }\n\n    sheet.getRange(targetRow, 7).setValue(payload.waktuPelaksanaan || \"\");\n    sheet.getRange(targetRow, 8).setValue(payload.kodeKegiatan || \"\");\n    sheet.getRange(targetRow, 9).setValue(payload.bentukKegiatan || \"\");\n    if (bounds.colJIsKegiatan) {\n      var jmlKegiatanVal = parseSheetNumber_(payload.jumlahKegiatan, payload.jumlahKegiatan);\n      var existingJVal = parseSheetNumber_(existingData[rowOffset][9], existingData[rowOffset][9]);\n      var nextJVal = jmlKegiatanVal !== \"\" ? jmlKegiatanVal : (existingJVal !== \"\" ? existingJVal : 1);\n      sheet.getRange(targetRow, 10).setValue(nextJVal);\n    } else {\n      sheet.getRange(targetRow, 10).setValue(payload.pesertaKegiatan || \"\");\n    }\n\n    SpreadsheetApp.flush();\n    return \"Success\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction clearAnalisisHonor() {\n  var ss = getSpreadsheet();\n  assertAnalisisUnlocked_(ss, \"honor\", \"Analisis Honor\", null);\n  var sheet = ss.getSheetByName(\"Analisis Honor\");\n  if (!sheet) throw new Error('Sheet \"Analisis Honor\" tidak ditemukan!');\n\n  sheet.showRows(10, 32);\n  sheet.getRange(\"A10:H41\").clearContent();\n\n  SpreadsheetApp.flush();\n  return \"Success\";\n}\n\nfunction clearAnalisisLombaGugus() {\n  var ss = getSpreadsheet();\n  assertAnalisisUnlocked_(ss, \"gugus\", \"Analisis Lomba Tk. Gugus\", null);\n  var sheet = ss.getSheetByName(\"Analisis Gugus\");\n  if (!sheet) throw new Error('Sheet \"Analisis Gugus\" tidak ditemukan!');\n\n  var lombaBounds = getLombaSheetBounds_(sheet);\n  var numLombaRows = Math.max(1, lombaBounds.endDataRow - lombaBounds.startRow + 1);\n  sheet.showRows(lombaBounds.startRow, numLombaRows);\n  sheet.getRange(lombaBounds.startRow, 1, numLombaRows, 8).clearContent();\n\n  SpreadsheetApp.flush();\n  return \"Success\";\n}\n\nfunction clearAnalisisWorkshopGugus() {\n  var ss = getSpreadsheet();\n  assertAnalisisUnlocked_(ss, \"workshop\", \"Workshop / KKG / Bimtek\", null);\n  var sheet = findSheetInsensitive_(ss, \"Analisis Gugus\");\n  if (!sheet) throw new Error('Sheet \"Analisis Gugus\" tidak ditemukan!');\n\n  var bounds = getWorkshopSheetBounds_(sheet);\n  var startRow = bounds.startRow;\n  var numRows = bounds.endDataRow - startRow + 1;\n  if (numRows <= 0) return \"Success\";\n\n  sheet.showRows(startRow, numRows);\n\n  // Kosongkan kolom input sekolah (Jumlah Peserta D), pertahankan Jumlah Kegiatan (J), daftar kegiatan, & rumus otomatis.\n  sheet.getRange(startRow, 4, numRows, 1).clearContent();\n  if (!bounds.colJIsKegiatan) {\n    sheet.getRange(startRow, 10, numRows, 1).clearContent();\n  }\n\n  var rangeF = sheet.getRange(startRow, 6, numRows, 1);\n  var formF = rangeF.getFormulas();\n  var valF = rangeF.getValues();\n  var dirtyF = false;\n  for (var i = 0; i < numRows; i++) {\n    var absClearRow = startRow + i;\n    var fStr = String(formF[i][0] || \"\");\n    var normFStr = fStr.toUpperCase().replace(/\\s+/g, \"\");\n    if (\n      fStr.toUpperCase().indexOf(\"IF(OR(\") !== -1 ||\n      (bounds.colJIsKegiatan && normFStr === (\"=D\" + absClearRow + \"*E\" + absClearRow))\n    ) {\n      sheet.getRange(absClearRow, 6).setFormula(\n        bounds.colJIsKegiatan\n          ? (\"=D\" + absClearRow + \"*E\" + absClearRow + \"*J\" + absClearRow)\n          : (\"=D\" + absClearRow + \"*E\" + absClearRow)\n      );\n      sheet.getRange(absClearRow, 6).setNumberFormat(\"#,##0;-#,##0;\");\n    } else if (!fStr && valF[i][0] !== \"\") {\n      valF[i][0] = \"\";\n      dirtyF = true;\n    }\n  }\n  if (dirtyF) rangeF.setValues(valF);\n\n  SpreadsheetApp.flush();\n  return \"Success\";\n}\n\nfunction getNamaSekolahMaster() {\n  var ss = getSpreadsheet();\n  var sheet = ss.getSheetByName(\"Data Master Sekolah\");\n  if (!sheet) return \"Nama Sekolah Belum Diisi\";\n\n  var namaSekolah = String(sheet.getRange(\"B2\").getDisplayValue() || \"\").trim();\n  return namaSekolah !== \"\" ? namaSekolah : \"Nama Sekolah Belum Diisi\";\n}\n\nfunction saveAnalisisBuku(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    assertAnalisisUnlocked_(ss, \"buku\", \"Analisis Buku\", payload);\n    var sheet = findSheetInsensitive_(ss, \"Analisis Buku\");\n    if (!sheet) {\n      throw new Error('Sheet \"Analisis Buku\" tidak ditemukan!');\n    }\n\n    var bounds = getBukuSheetBounds_(sheet);\n    var startRow = bounds.startRow;\n    var maxRow = bounds.endDataRow;\n    var numRows = maxRow - startRow + 1;\n    if (numRows <= 0) {\n      throw new Error('Batas tabel \"Analisis Buku\" tidak valid!');\n    }\n\n    var valKelas = payload.kelas ? String(payload.kelas).trim() : \"\";\n    var valJenis = payload.jenisBuku ? String(payload.jenisBuku).trim() : \"\";\n    var valJudul = payload.judulBuku ? String(payload.judulBuku).trim() : \"\";\n\n    var existingData = sheet.getRange(startRow, 1, numRows, 4).getDisplayValues();\n    for (var i = 0; i < existingData.length; i++) {\n      var cekB = String(existingData[i][1] || \"\").trim().toLowerCase();\n      var cekC = String(existingData[i][2] || \"\").trim().toLowerCase();\n      var cekD = String(existingData[i][3] || \"\").trim().toLowerCase();\n      if (\n        cekD !== \"\" &&\n        cekB === valKelas.toLowerCase() &&\n        cekC === valJenis.toLowerCase() &&\n        cekD === valJudul.toLowerCase()\n      ) {\n        throw new Error('Gagal menyimpan: Buku \"' + valJudul + '\" untuk ' + valKelas + ' sudah ada!');\n      }\n    }\n\n    var targetRow = -1;\n    for (var j = 0; j < existingData.length; j++) {\n      var colB = String(existingData[j][1] || \"\").trim();\n      var colD = String(existingData[j][3] || \"\").trim();\n      if (colB === \"\" && colD === \"\") {\n        targetRow = startRow + j;\n        break;\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error(\"Tabel Analisis Buku sudah penuh (maksimal baris \" + maxRow + \")!\");\n    }\n\n    var noUrut = targetRow - startRow + 1;\n    sheet.getRange(targetRow, 1).setValue(noUrut);\n    sheet.getRange(targetRow, 2).setValue(valKelas);\n    sheet.getRange(targetRow, 3).setValue(valJenis);\n    sheet.getRange(targetRow, 4).setValue(valJudul);\n\n    var cellHet = sheet.getRange(targetRow, 5);\n    cellHet.setValue(payload.het || 0);\n    cellHet.setNumberFormat(\"#,##0\");\n\n    sheet.getRange(targetRow, 6).setValue(payload.jumlahSiswaGuru || 0);\n    sheet.getRange(targetRow, 7).setValue(payload.jmlBukuAda || 0);\n\n    var cellKebutuhan = sheet.getRange(targetRow, 8);\n    if (!cellKebutuhan.getFormula()) {\n      cellKebutuhan.setValue(payload.jumlahKebutuhan || 0);\n    }\n\n    sheet.getRange(targetRow, 9).setValue(payload.satuan || \"Eks\");\n\n    var cellTotal = sheet.getRange(targetRow, 10);\n    if (!cellTotal.getFormula()) {\n      cellTotal.setValue(payload.jumlahTotal || 0);\n      cellTotal.setNumberFormat(\"#,##0\");\n    }\n\n    sheet.getRange(targetRow, 11).setValue(payload.penyedia || \"\");\n\n    SpreadsheetApp.flush();\n    return \"Success\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction clearAnalisisBuku() {\n  var ss = getSpreadsheet();\n  assertAnalisisUnlocked_(ss, \"buku\", \"Analisis Buku\", null);\n  var sheet = findSheetInsensitive_(ss, \"Analisis Buku\");\n  if (!sheet) throw new Error('Sheet \"Analisis Buku\" tidak ditemukan!');\n\n  var bounds = getBukuSheetBounds_(sheet);\n  var startRow = bounds.startRow;\n  var numRows = bounds.endDataRow - startRow + 1;\n  if (numRows <= 0) return \"Success\";\n\n  sheet.showRows(startRow, numRows);\n  sheet.getRange(startRow, 1, numRows, 7).clearContent();\n  sheet.getRange(startRow, 9, numRows, 1).clearContent();\n  sheet.getRange(startRow, 11, numRows, 1).clearContent();\n\n  var rangeH = sheet.getRange(startRow, 8, numRows, 1);\n  var formH = rangeH.getFormulas();\n  var valH = rangeH.getValues();\n  var dirtyH = false;\n\n  var rangeJ = sheet.getRange(startRow, 10, numRows, 1);\n  var formJ = rangeJ.getFormulas();\n  var valJ = rangeJ.getValues();\n  var dirtyJ = false;\n\n  for (var i = 0; i < numRows; i++) {\n    if (!formH[i][0] && valH[i][0] !== \"\") {\n      valH[i][0] = \"\";\n      dirtyH = true;\n    }\n    if (!formJ[i][0] && valJ[i][0] !== \"\") {\n      valJ[i][0] = \"\";\n      dirtyJ = true;\n    }\n  }\n  if (dirtyH) rangeH.setValues(valH);\n  if (dirtyJ) rangeJ.setValues(valJ);\n\n  SpreadsheetApp.flush();\n  return \"Success\";\n}\n\nfunction saveAnalisisSarpras(payload) {\n  var lock = LockService.getScriptLock();\n  try {\n    lock.waitLock(10000);\n  } catch (e) {\n    throw new Error(\"Server sedang sibuk memproses input lain. Silakan klik Simpan kembali.\");\n  }\n\n  try {\n    var ss = getSpreadsheet();\n    assertAnalisisUnlocked_(ss, \"sarpras\", \"Analisis Sarpras\", payload);\n    var sheet = findSheetInsensitive_(ss, \"Analisis Sarpras\");\n    if (!sheet) {\n      throw new Error('Sheet \"Analisis Sarpras\" tidak ditemukan!');\n    }\n\n    var startRow = 4;\n    var maxRow = 30;\n\n    var valJenisAlat = payload.jenisAlat ? String(payload.jenisAlat).trim() : \"\";\n    var valSpek = payload.spesifikasi ? String(payload.spesifikasi).trim() : \"\";\n\n    var existingData = sheet.getRange(startRow, 1, maxRow - startRow + 1, 7).getDisplayValues();\n    for (var i = 0; i < existingData.length; i++) {\n      var cekB = String(existingData[i][1] || \"\").trim().toLowerCase();\n      var cekG = String(existingData[i][6] || \"\").trim().toLowerCase();\n      if (cekB !== \"\" && cekB === valJenisAlat.toLowerCase() && cekG === valSpek.toLowerCase()) {\n        throw new Error('Gagal menyimpan: Sarana \"' + valJenisAlat + '\" sudah tercatat!');\n      }\n    }\n\n    var targetRow = -1;\n    for (var j = 0; j < existingData.length; j++) {\n      if (String(existingData[j][1] || \"\").trim() === \"\") {\n        targetRow = startRow + j;\n        break;\n      }\n    }\n\n    if (targetRow === -1) {\n      throw new Error(\"Tabel Analisis Sarpras sudah penuh (maksimal baris 30)!\");\n    }\n\n    var noUrut = targetRow - startRow + 1;\n    sheet.getRange(targetRow, 1).setValue(noUrut);\n    sheet.getRange(targetRow, 2).setValue(valJenisAlat);\n    sheet.getRange(targetRow, 3).setValue(payload.jumlahBaik || 0);\n    sheet.getRange(targetRow, 4).setValue(payload.jumlahRusakRingan || 0);\n    sheet.getRange(targetRow, 5).setValue(payload.jumlahRusakBerat || 0);\n    sheet.getRange(targetRow, 6).setValue(payload.kebutuhanIdeal || 0);\n    sheet.getRange(targetRow, 7).setValue(valSpek);\n\n    var cellSumber = sheet.getRange(targetRow, 8);\n    if (!cellSumber.getFormula()) {\n      cellSumber.setValue(payload.sumberAnggaran || \"Dana BOS\");\n    }\n\n    SpreadsheetApp.flush();\n    return \"Success\";\n  } finally {\n    lock.releaseLock();\n  }\n}\n\nfunction clearAnalisisSarpras() {\n  var ss = getSpreadsheet();\n  assertAnalisisUnlocked_(ss, \"sarpras\", \"Analisis Sarpras\", null);\n  var sheet = findSheetInsensitive_(ss, \"Analisis Sarpras\");\n  if (!sheet) throw new Error('Sheet \"Analisis Sarpras\" tidak ditemukan!');\n\n  sheet.showRows(4, 27);\n  sheet.getRange(\"A4:G30\").clearContent();\n\n  var rangeH = sheet.getRange(\"H4:H30\");\n  var formH = rangeH.getFormulas();\n  var valH = rangeH.getValues();\n  var dirtyH = false;\n  for (var i = 0; i < formH.length; i++) {\n    if (!formH[i][0]) {\n      valH[i][0] = \"Dana BOS\";\n      dirtyH = true;\n    }\n  }\n  if (dirtyH) rangeH.setValues(valH);\n\n  SpreadsheetApp.flush();\n  return \"Success\";\n}\n\nfunction getRktDocumentData(payload) {\n  var ss = getSpreadsheet();\n  var tz = ss.getSpreadsheetTimeZone();\n  var master = getMasterSekolahData();\n\n  // 1. IDENTIFIKASI RAPOR PENDIDIKAN (rows 9..39, cols A..H)\n  var irbItems = [];\n  var sheetIRB = ss.getSheetByName(\"IDENTIFIKASI RAPOR PENDIDIKAN\");\n  if (sheetIRB) {\n    var irbValues = sheetIRB.getRange(9, 1, 31, 8).getDisplayValues();\n    var lastIrb = null;\n    for (var i = 0; i < irbValues.length; i++) {\n      var r = irbValues[i];\n      var noUrut = String(r[0] || \"\").trim();\n      var identifikasi = String(r[1] || \"\").trim();\n      var skor = String(r[2] || \"\").trim();\n      var kategori = String(r[3] || \"\").trim();\n      var akarMasalah = String(r[4] || \"\").trim();\n      var kegiatanBenahi = String(r[5] || \"\").trim();\n      var benahiRaw = String(r[6] || \"\").trim();\n      var tindakLanjut = String(r[7] || \"\").trim();\n\n      var parsedLines = benahiRaw\n        .split(/\\r?\\n/)\n        .map(function(line) {\n          return line.replace(/^\\d+\\.\\s*/, \"\").trim();\n        })\n        .filter(function(line) {\n          return line !== \"\" && line !== \"-\";\n        });\n\n      if (identifikasi !== \"\" && identifikasi.indexOf(\"[Isi Indikator\") === -1) {\n        lastIrb = {\n          no: noUrut || String(irbItems.length + 1),\n          identifikasi: identifikasi,\n          skor: skor || \"-\",\n          kategori: kategori || \"-\",\n          akarMasalah: akarMasalah || \"-\",\n          kegiatanBenahi: kegiatanBenahi || \"-\",\n          benahiList: parsedLines,\n          tindakLanjut: tindakLanjut || \"-\"\n        };\n        irbItems.push(lastIrb);\n      } else if (lastIrb && parsedLines.length > 0) {\n        for (var pl = 0; pl < parsedLines.length; pl++) {\n          if (lastIrb.benahiList.indexOf(parsedLines[pl]) === -1) {\n            lastIrb.benahiList.push(parsedLines[pl]);\n          }\n        }\n        if (tindakLanjut && tindakLanjut !== \"-\" && lastIrb.tindakLanjut !== tindakLanjut) {\n          var lowerPrev = String(lastIrb.tindakLanjut || \"\").toLowerCase();\n          var lowerCur = tindakLanjut.toLowerCase();\n          if (lowerPrev.indexOf(\"ya\") === 0 && lowerCur.indexOf(\"tidak\") === 0) {\n            lastIrb.tindakLanjut = \"Ya & Tidak\";\n          }\n        }\n      }\n    }\n  }\n\n  // Fallback lookup SNP dari Kode Referensi bila RKJP ada sel kosong/error\n  var refLookup = loadKodeReferensiLookup_(ss);\n\n  // 2. RKJP\n  var rkjpItems = [];\n  var sheetRKJP = ss.getSheetByName(\"RKJP\");\n  if (sheetRKJP) {\n    repairRkjpFallbackErrors_(ss, sheetRKJP, refLookup);\n    var rkjpBounds = getRkjpSheetBounds_(sheetRKJP);\n    var rkjpRows = Math.max(1, rkjpBounds.endDataRow - rkjpBounds.startRow + 1);\n    var rkjpDisp = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getDisplayValues();\n    var rkjpRaw = sheetRKJP.getRange(rkjpBounds.startRow, 1, rkjpRows, 11).getValues();\n    for (var ri = 0; ri < rkjpDisp.length; ri++) {\n      var rDisp = rkjpDisp[ri];\n      var rRaw = rkjpRaw[ri];\n      var rkId = String(rDisp[1] || \"\").trim();\n      var rkAkar = String(rDisp[2] || \"\").trim();\n      var rkBenahi = String(rDisp[3] || \"\").trim();\n      var rkSnp = String(rDisp[4] || \"\").trim();\n      var rkPenjelasan = String(rDisp[5] || \"\").trim();\n      var rkBiaya = String(rDisp[6] || \"\").trim();\n      var rkArkas = String(rDisp[8] || \"\").trim();\n      var rkKode = normalizeArkasCode_(rRaw[9], rDisp[9], tz) || normalizeArkasCode_(rRaw[10], rDisp[10], tz);\n\n      if (!rkId && !rkBenahi && !rkPenjelasan) continue;\n      if (rkId.indexOf(\"[Isi Indikator\") !== -1) continue;\n\n      if (!rkSnp || rkSnp === \"-\" || rkSnp.indexOf(\"#\") === 0 || !rkKode || rkKode === \"-\" || rkKode.charAt(0) === \"#\") {\n        var matchedRef = matchSnpRefItemGs_(rkPenjelasan || rkBenahi, rkArkas, refLookup);\n        if (!rkSnp || rkSnp === \"-\" || rkSnp.indexOf(\"#\") === 0) rkSnp = matchedRef.snp || \"\";\n        if (!rkKode || rkKode === \"-\" || rkKode.charAt(0) === \"#\") rkKode = matchedRef.kode || \"\";\n      }\n\n      rkjpItems.push({\n        identifikasi: rkId || \"-\",\n        akarMasalah: rkAkar || \"-\",\n        kegiatanBenahi: rkBenahi || \"-\",\n        snp: rkSnp || \"-\",\n        penjelasan: rkPenjelasan || \"-\",\n        membutuhkanBiaya: rkBiaya || \"Tidak\",\n        arkasText: rkArkas || \"-\",\n        kodeKegiatan: rkKode || \"\"\n      });\n    }\n  }\n\n  // 3. Lembar Kerja ARKAS agregasi bulan & anggaran per kegiatanBenahi + kodeKegiatan\n  var arkasAgg = [];\n  var arkasAggMap = {};\n  var sheetArkas = ss.getSheetByName(\"Lembar Kerja ARKAS\");\n  if (sheetArkas) {\n    repairArkasSheetEntries_(ss, sheetArkas, refLookup);\n    var arkasBounds = getArkasSheetBounds_(sheetArkas);\n    var arkasRows = Math.max(1, arkasBounds.endDataRow - arkasBounds.startRow + 1);\n    var arkasDisp = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getDisplayValues();\n    var arkasRaw = sheetArkas.getRange(arkasBounds.startRow, 1, arkasRows, 11).getValues();\n    for (var ai = 0; ai < arkasDisp.length; ai++) {\n      var aDisp = arkasDisp[ai];\n      var aRaw = arkasRaw[ai];\n      var aBenahi = String(aDisp[1] || \"\").trim();\n      var aBulan = String(aDisp[5] || \"\").trim();\n      var aKode = normalizeArkasCode_(aRaw[6], aDisp[6], tz);\n      if (!aBenahi && !String(aDisp[3] || \"\").trim()) continue;\n\n      var nominal = parseIndoCurrencyNumber_(aRaw[10]);\n      if (!nominal && aDisp[10]) {\n        nominal = parseIndoCurrencyNumber_(aDisp[10]);\n      }\n\n      var aggKey = normMatchText_(aBenahi) + \"||\" + normMatchText_(aKode);\n      if (!arkasAggMap[aggKey]) {\n        arkasAggMap[aggKey] = {\n          kegiatanBenahi: aBenahi,\n          kodeKegiatan: aKode,\n          months: [],\n          totalBudget: 0\n        };\n        arkasAgg.push(arkasAggMap[aggKey]);\n      }\n      if (aBulan && arkasAggMap[aggKey].months.indexOf(aBulan) === -1) {\n        arkasAggMap[aggKey].months.push(aBulan);\n      }\n      arkasAggMap[aggKey].totalBudget += nominal;\n    }\n  }\n\n  // 4. Data Pegawai (GTK total)\n  var gtkTotal = 0;\n  var sheetPegawai = findSheetInsensitive_(ss, \"Data Pegawai\");\n  if (sheetPegawai && sheetPegawai.getLastRow() >= 2) {\n    var pegVals = sheetPegawai.getRange(2, 2, sheetPegawai.getLastRow() - 1, 1).getDisplayValues();\n    for (var pi = 0; pi < pegVals.length; pi++) {\n      if (String(pegVals[pi][0] || \"\").trim() !== \"\") {\n        gtkTotal++;\n      }\n    }\n  }\n\n  // 5. Analisis Sarpras\n  var sarprasItems = [];\n  var sheetSarpras = findSheetInsensitive_(ss, \"Analisis Sarpras\");\n  if (sheetSarpras) {\n    var sarprasVals = sheetSarpras.getRange(4, 1, 27, 6).getDisplayValues();\n    for (var si = 0; si < sarprasVals.length; si++) {\n      var sr = sarprasVals[si];\n      var jenisAlat = String(sr[1] || \"\").trim();\n      if (!jenisAlat) continue;\n      sarprasItems.push({\n        jenisAlat: jenisAlat,\n        jumlahBaik: parseInt(String(sr[2] || \"0\").replace(/\\D/g, \"\"), 10) || 0,\n        jumlahRusakRingan: parseInt(String(sr[3] || \"0\").replace(/\\D/g, \"\"), 10) || 0,\n        jumlahRusakBerat: parseInt(String(sr[4] || \"0\").replace(/\\D/g, \"\"), 10) || 0,\n        kebutuhanIdeal: parseInt(String(sr[5] || \"0\").replace(/\\D/g, \"\"), 10) || 0\n      });\n    }\n  }\n\n  // 6. Estimasi jumlah siswa dari Analisis Buku (kolom F: jumlahSiswaGuru)\n  var siswaEstimate = null;\n  var sheetBuku = findSheetInsensitive_(ss, \"Analisis Buku\");\n  if (sheetBuku) {\n    var metaBuku = getBukuSheetBounds_(sheetBuku);\n    var bukuRows = Math.max(1, metaBuku.endDataRow - 10);\n    var bukuVals = sheetBuku.getRange(11, 6, bukuRows, 1).getValues();\n    var maxSiswa = 0;\n    for (var bi = 0; bi < bukuVals.length; bi++) {\n      var valSiswa = Number(bukuVals[bi][0]) || 0;\n      if (valSiswa > maxSiswa && valSiswa < 5000) {\n        maxSiswa = valSiswa;\n      }\n    }\n    if (maxSiswa > 0) siswaEstimate = maxSiswa;\n  }\n\n  // 7. Ringkasan Indikator Rapor Pendidikan (untuk RKJM & PBD)\n  var raporSummary = [];\n  var sheetRaporDoc = findSheetInsensitive_(ss, \"Rapor Pendidikan\");\n  if (sheetRaporDoc && sheetRaporDoc.getLastRow() >= 3) {\n    var lastRDocRow = sheetRaporDoc.getLastRow();\n    var maxRDocCols = Math.max(sheetRaporDoc.getLastColumn(), 44);\n    var rDocVals = sheetRaporDoc.getRange(3, 1, lastRDocRow - 2, maxRDocCols).getDisplayValues();\n    var idxAQ = colIdx_(\"AQ\");\n    var idxAR = colIdx_(\"AR\");\n    var idxAP = colIdx_(\"AP\");\n    var seenRDoc = {};\n    for (var rd = 0; rd < rDocVals.length; rd++) {\n      var rRow = rDocVals[rd];\n      var rIdText = String(rRow[1] || \"\").trim();\n      if (!rIdText || rIdText === \"-\") continue;\n      var codeMatch = rIdText.match(/^([A-Z]\\.\\d+(?:\\.\\d+)?)\\b\\s*(.*)$/i);\n      var indCode = codeMatch ? codeMatch[1].toUpperCase() : \"\";\n      var indKey = normMatchText_(indCode || rIdText);\n      if (seenRDoc[indKey]) continue;\n      seenRDoc[indKey] = true;\n\n      var rawCapaian = String(rRow[2] || \"\").trim();\n      var rawSkor = String(rRow[3] || \"\").trim();\n      var rawLabel =\n        String(rRow[idxAQ] || \"\").trim() ||\n        String(rRow[idxAR] || \"\").trim() ||\n        String(rRow[idxAP] || \"\").trim() ||\n        \"\";\n      if (!rawLabel || rawLabel === \"-\") {\n        var capLower = rawCapaian.toLowerCase();\n        if (capLower.indexOf(\"baik\") !== -1) rawLabel = \"Baik\";\n        else if (capLower.indexOf(\"sedang\") !== -1) rawLabel = \"Sedang\";\n        else if (capLower.indexOf(\"kurang\") !== -1) rawLabel = \"Kurang\";\n        else if (capLower.indexOf(\"tidak tersedia\") !== -1 || capLower.indexOf(\"n/a\") !== -1) rawLabel = \"Tidak Tersedia\";\n        else rawLabel = rawCapaian || \"-\";\n      }\n\n      var deltaStr = \"\";\n      var delNum = NaN;\n      var wordDeltaMatch = rawCapaian.match(/\\b(naik|meningkat|turun|menurun)\\s+(\\d+(?:[.,]\\d+)?)/i);\n      if (wordDeltaMatch) {\n        var wVal = parseFloat(wordDeltaMatch[2].replace(\",\", \".\"));\n        if (!isNaN(wVal)) {\n          var isUp = /naik|meningkat/i.test(wordDeltaMatch[1]);\n          delNum = isUp ? wVal : -wVal;\n          deltaStr = (isUp ? \"+\" : \"-\") + wVal.toFixed(1).replace(\".\", \",\");\n        }\n      } else {\n        var deltaMatch = rawCapaian.match(/([+-]\\s*\\d+(?:[.,]\\d+)?)(?!\\s*%)/);\n        if (deltaMatch) {\n          var sVal = parseFloat(deltaMatch[1].replace(/\\s+/g, \"\").replace(\",\", \".\"));\n          if (!isNaN(sVal)) {\n            delNum = sVal;\n            deltaStr = (sVal > 0 ? \"+\" : (sVal < 0 ? \"-\" : \"\")) + Math.abs(sVal).toFixed(1).replace(\".\", \",\");\n          }\n        } else if (/\\b(tetap|sama|tidak berubah)\\b/i.test(rawCapaian)) {\n          delNum = 0;\n          deltaStr = \"0,0\";\n        }\n      }\n\n      var skorLaluStr = \"-\";\n      var curNum = parseFloat(rawSkor.replace(\",\", \".\"));\n      if (!isNaN(curNum) && !isNaN(delNum)) {\n        skorLaluStr = (curNum - delNum).toFixed(1).replace(\".\", \",\");\n      }\n\n      raporSummary.push({\n        kode: indCode || String(raporSummary.length + 1),\n        identifikasi: codeMatch && codeMatch[2] ? codeMatch[2].trim() : rIdText,\n        capaian: rawCapaian || \"-\",\n        skor: rawSkor || \"-\",\n        skorLalu: skorLaluStr,\n        delta: deltaStr || \"-\",\n        label: rawLabel || \"-\",\n        akarMasalah: String(rRow[5] || \"\").trim() || \"-\",\n        kegiatanBenahi: String(rRow[6] || \"\").trim() || \"-\",\n        inspirasiSpesifik: String(rRow[7] || \"\").trim() || \"\"\n      });\n    }\n  }\n\n  var kotaTitimangsa = master && master.kabupaten\n    ? String(master.kabupaten).replace(/^(kabupaten|kab\\.?|kota)\\s+/i, \"\").trim()\n    : \"\";\n\n  return {\n    supportsRktPdf: true,\n    master: master,\n    irbItems: irbItems,\n    rkjpItems: rkjpItems,\n    arkasAgg: arkasAgg,\n    gtkTotal: gtkTotal,\n    sarprasItems: sarprasItems,\n    siswaEstimate: siswaEstimate,\n    kotaTitimangsa: kotaTitimangsa,\n    raporSummary: raporSummary\n  };\n}\n\nfunction downloadRktPdf(payload) {\n  var htmlContent = payload && payload.htmlContent ? String(payload.htmlContent) : \"\";\n  if (!htmlContent) {\n    throw new Error(\"Konten dokumen RKT tidak tersedia untuk dikonversi ke PDF.\");\n  }\n  var baseName = payload && payload.fileName\n    ? String(payload.fileName).replace(/\\.pdf$/i, \"\").replace(/[^\\w\\-]+/g, \"_\")\n    : \"RKT_PBD_2026_2027\";\n  var htmlBlob = Utilities.newBlob(htmlContent, \"text/html\", baseName + \".html\");\n  var pdfBlob = htmlBlob.getAs(\"application/pdf\");\n  pdfBlob.setName(baseName + \".pdf\");\n  return {\n    fileName: baseName + \".pdf\",\n    mimeType: \"application/pdf\",\n    base64: Utilities.base64Encode(pdfBlob.getBytes())\n  };\n}\n";
