import * as XLSX from 'xlsx';
import { LibrarySchool, LibrarySuperuserConfig } from '../types';
import {
  DEFAULT_LIBRARY_GAS_URL,
  fetchLibraryData,
  getLibraryGasConfig,
  saveLibraryGasConfig,
} from './libraryGasApi';

const LIBRARY_SA_KEYS = {
  SCHOOLS: 'library_superadmin_schools_v2',
  CONFIG: 'library_superadmin_config_v2',
  PASSWORD: 'library_superadmin_password_v1',
};

const LEGACY_LIBRARY_SHEET_ID = '1aEn8mcejpJoTE09jDiu2qCD318d3zMmDyQew6kanNlM';

const PORTAL_BOSMART_SUPERUSER_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1NMtuYXSYpu_hj1h2UhlS0eZLF6MwmXNxmViBKta0RXw/edit';

const PORTAL_BOSMART_SHEET_ID = '1NMtuYXSYpu_hj1h2UhlS0eZLF6MwmXNxmViBKta0RXw';

const DEFAULT_LIBRARY_SHEET_TAB = 'LINK CENDEKIA';

const DEFAULT_LIBRARY_SA_CONFIG: LibrarySuperuserConfig = {
  masterGasUrl: '',
  portalSpreadsheetUrl: PORTAL_BOSMART_SUPERUSER_SHEET_URL,
  portalSheetTab: DEFAULT_LIBRARY_SHEET_TAB,
  adminUsername: 'superadmin',
  namaPengelola: 'Koordinator Cendekia Library',
  wilayahKerja: 'Dinas Pendidikan · Perpustakaan Digital Sekolah',
  maxSchools: 50,
};

export function getLibrarySuperuserConfig(): LibrarySuperuserConfig {
  try {
    const raw = localStorage.getItem(LIBRARY_SA_KEYS.CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LibrarySuperuserConfig>;
      const rawUrl = (parsed.portalSpreadsheetUrl ?? '').trim();
      const rawTab = (parsed.portalSheetTab ?? '').trim();

      const isLegacySheet = rawUrl.includes(LEGACY_LIBRARY_SHEET_ID);
      const isBosmartDefault =
        !rawUrl || isLegacySheet || rawUrl.includes(PORTAL_BOSMART_SHEET_ID);

      const resolvedUrl =
        !rawUrl || isLegacySheet ? PORTAL_BOSMART_SUPERUSER_SHEET_URL : rawUrl;
      const resolvedTab =
        isLegacySheet ||
        (isBosmartDefault && (!rawTab || rawTab.toLowerCase() === 'schools'))
          ? DEFAULT_LIBRARY_SHEET_TAB
          : rawTab || DEFAULT_LIBRARY_SHEET_TAB;

      return {
        masterGasUrl: parsed.masterGasUrl ?? '',
        portalSpreadsheetUrl: resolvedUrl,
        portalSheetTab: resolvedTab,
        adminUsername: parsed.adminUsername || DEFAULT_LIBRARY_SA_CONFIG.adminUsername,
        namaPengelola: parsed.namaPengelola || DEFAULT_LIBRARY_SA_CONFIG.namaPengelola,
        wilayahKerja: parsed.wilayahKerja || DEFAULT_LIBRARY_SA_CONFIG.wilayahKerja,
        maxSchools: parsed.maxSchools || 50,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_LIBRARY_SA_CONFIG };
}

export function saveLibrarySuperuserConfig(config: LibrarySuperuserConfig): void {
  try {
    localStorage.setItem(LIBRARY_SA_KEYS.CONFIG, JSON.stringify(config));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('library-config-updated'));
    }
  } catch {
    // ignore
  }
}

export function isLibraryUsingDefaultSuperuserPassword(): boolean {
  try {
    return !localStorage.getItem(LIBRARY_SA_KEYS.PASSWORD);
  } catch {
    return true;
  }
}

function buildInitialLibrarySchools(): LibrarySchool[] {
  return [
    {
      id: 'SDN 2 Cisomang',
      namaSekolah: 'SD Negeri 2 Cisomang',
      wilayah: 'Jawa barat',
      tipe: 'SD',
      gasApiUrl: DEFAULT_LIBRARY_GAS_URL,
      status: 'active',
      connectionState: 'untested',
    },
  ];
}

export function isLibrarySchoolLocked(schoolId: string): boolean {
  const key = String(schoolId || '').trim().toUpperCase();
  if (!key) return false;
  return getManagedLibrarySchools().some(
    (s) =>
      (s.id.trim().toUpperCase() === key || s.namaSekolah.trim().toUpperCase() === key) &&
      s.status === 'locked'
  );
}

export function getManagedLibrarySchools(): LibrarySchool[] {
  try {
    const raw = localStorage.getItem(LIBRARY_SA_KEYS.SCHOOLS);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as LibrarySchool[];
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  const seeded = buildInitialLibrarySchools();
  try {
    localStorage.setItem(LIBRARY_SA_KEYS.SCHOOLS, JSON.stringify(seeded));
  } catch {
    // ignore
  }
  return seeded;
}

export function saveManagedLibrarySchools(schools: LibrarySchool[]): void {
  try {
    localStorage.setItem(LIBRARY_SA_KEYS.SCHOOLS, JSON.stringify(schools));
    window.dispatchEvent(new Event('library-schools-updated'));
  } catch {
    // ignore
  }
}

export function activateLibrarySchoolContext(
  school: LibrarySchool,
  isDemo = false
): void {
  const prev = getLibraryGasConfig();
  saveLibraryGasConfig({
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

function extractSpreadsheetGid(inputUrl: string): string {
  const match = inputUrl.match(/[?#&]gid=([0-9]+)/);
  return match && match[1] ? match[1] : '';
}

function isCisomangTwo(text: string): boolean {
  const lower = text.toLowerCase().replace(/\s+/g, ' ');
  return lower.includes('cisomang') && lower.includes('2');
}

function isPrimaryDefaultSchool(id: string, namaSekolah: string): boolean {
  const upperId = id.trim().toUpperCase();
  const upperNama = namaSekolah.trim().toUpperCase();
  return (
    upperId === 'SEKOLAH-01' ||
    upperNama === 'SEKOLAH-01' ||
    isCisomangTwo(id) ||
    isCisomangTwo(namaSekolah)
  );
}

function mapPortalRows(
  rows: Record<string, unknown>[],
  includeGasUrlsFromPortal: boolean
): LibrarySchool[] {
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

  const parsed: LibrarySchool[] = [];
  rows.forEach((row, index) => {
    const rawId = pick(row, ['ID Sekolah', 'ID_SEKOLAH', 'KODE', 'ID']);
    const rawNama = pick(row, ['Nama Sekolah', 'NAMA_SEKOLAH', 'NAMA SEKOLAH']);
    const rawUrl = pick(row, ['URL', 'URL WEB', 'WEBSITE']);
    const explicitGasUrl = pick(row, [
      'URL GAS',
      'URL_GAS_EXEC',
      'URL_GAS',
      'GAS_URL',
      'URL LIBRARY',
      'API_URL',
      'ENDPOINT',
    ]);
    const wilayah = pick(row, ['Wilayah', 'WILAYAH']);
    const tipe = pick(row, ['Tipe', 'TIPE', 'JENJANG']);
    const npsn = pick(row, ['NPSN']);
    const rawStatus = pick(row, ['STATUS', 'STATUS_AKSES']).toLowerCase();

    if (!rawId && !rawNama && !rawUrl && !explicitGasUrl) return;

    const id = rawId || rawNama || `SEKOLAH-${String(index + 1).padStart(2, '0')}`;
    const namaSekolah = rawNama || id;

    let gasApiUrl = includeGasUrlsFromPortal ? explicitGasUrl : '';
    let webUrl = '';

    if (rawUrl) {
      if (isAppsScriptExecUrl(rawUrl) || rawUrl.toLowerCase().includes('script.google.com')) {
        if (includeGasUrlsFromPortal) {
          gasApiUrl = gasApiUrl || rawUrl;
        }
      } else {
        webUrl = rawUrl;
      }
    }

    if (!gasApiUrl && isPrimaryDefaultSchool(id, namaSekolah)) {
      gasApiUrl = DEFAULT_LIBRARY_GAS_URL;
    }

    parsed.push({
      id,
      namaSekolah,
      wilayah,
      tipe,
      npsn: npsn || undefined,
      gasApiUrl,
      webUrl,
      status: rawStatus === 'locked' || rawStatus === 'terkunci' ? 'locked' : 'active',
      connectionState: gasApiUrl.startsWith('http') ? 'untested' : 'local',
    });
  });

  return parsed;
}

export async function pullLibrarySchoolsFromPortalCsv(
  spreadsheetUrlOrId: string,
  sheetName = DEFAULT_LIBRARY_SHEET_TAB
): Promise<{
  success: boolean;
  schools?: LibrarySchool[];
  usedDedicatedTab?: boolean;
  missingTab?: boolean;
  emptyTab?: boolean;
  message: string;
}> {
  const sheetId = extractSpreadsheetId(spreadsheetUrlOrId);
  if (!sheetId) {
    return {
      success: false,
      message: 'Link Google Spreadsheet Portal Bosmart tidak valid.',
    };
  }

  const fetchCsvUrl = async (url: string) => {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.trim().startsWith('<')) {
      throw new Error(
        'Database bersifat Privat. Aktifkan "Siapa saja yang memiliki link -> Pelihat" di menu Bagikan Google Sheets, atau pasang Master GAS (/exec).'
      );
    }
    return text;
  };

  try {
    const targetTab = sheetName.trim() || DEFAULT_LIBRARY_SHEET_TAB;
    const isPortalBosmart = sheetId === PORTAL_BOSMART_SHEET_ID;
    const explicitGid = extractSpreadsheetGid(spreadsheetUrlOrId);

    const sheetCsvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
      targetTab
    )}&_t=${Date.now()}`;

    let csvToParse = '';
    let includeGasUrlsFromPortal = !isPortalBosmart || targetTab.toLowerCase() !== 'schools';

    if (isPortalBosmart && targetTab.toLowerCase() !== 'schools') {
      const [targetCsv, schoolsTabCsv] = await Promise.all([
        fetchCsvUrl(sheetCsvUrl),
        fetchCsvUrl(
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=Schools&_t=${Date.now()}`
        ).catch(() => ''),
      ]);

      // Google Sheets gviz returns the first sheet ("Schools") silently if targetTab does not exist yet
      if (schoolsTabCsv && targetCsv === schoolsTabCsv) {
        return {
          success: false,
          missingTab: true,
          message: `Tab "${targetTab}" belum ada di Google Sheets Portal Bosmart. Buat tab "${targetTab}" atau salin & deploy ulang Kode Master GAS terbaru (otomatis membuat tab ${targetTab}).`,
        };
      }
      includeGasUrlsFromPortal = true;
      csvToParse = targetCsv;
    } else {
      csvToParse = await fetchCsvUrl(sheetCsvUrl);
      if (explicitGid && !/Nama\s*Sekolah/i.test(csvToParse.split('\n')[0] || '')) {
        const gidCsv = await fetchCsvUrl(
          `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
            explicitGid
          )}&_t=${Date.now()}`
        ).catch(() => '');
        if (gidCsv && /Nama\s*Sekolah/i.test(gidCsv.split('\n')[0] || '')) {
          csvToParse = gidCsv;
        }
      }
    }

    const wb = XLSX.read(csvToParse, { type: 'string' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    const schools = mapPortalRows(rows, includeGasUrlsFromPortal);

    if (schools.length === 0) {
      return {
        success: false,
        emptyTab: true,
        usedDedicatedTab: includeGasUrlsFromPortal,
        message: `Tab "${targetTab}" terbaca tetapi belum ada baris sekolah.`,
      };
    }

    return {
      success: true,
      schools,
      usedDedicatedTab: includeGasUrlsFromPortal,
      message: `Berhasil menarik ${schools.length} sekolah dari tab "${targetTab}".`,
    };
  } catch (err) {
    return {
      success: false,
      message: `Gagal menarik data tab ${sheetName} (${
        err instanceof Error ? err.message : 'Jaringan'
      }).`,
    };
  }
}

export function mergeLibraryPortalSchools(
  existingSchools: LibrarySchool[],
  incomingSchools: LibrarySchool[],
  maxSchools = 50,
  options: { authoritativePortal?: boolean; overwriteGasUrl?: boolean } = {}
): LibrarySchool[] {
  const authoritative = options.authoritativePortal ?? false;
  const overwriteGasUrl = options.overwriteGasUrl ?? true;
  const existingById = new Map<string, LibrarySchool>();
  existingSchools.forEach((s) => existingById.set(s.id.toUpperCase(), s));

  const mergeOne = (imp: LibrarySchool, existing?: LibrarySchool): LibrarySchool => {
    if (!existing) return imp;

    const prevUrl = (existing.gasApiUrl || '').trim();
    const resolvedGasUrl = overwriteGasUrl
      ? (imp.gasApiUrl || '').trim() ||
        (isPrimaryDefaultSchool(imp.id, imp.namaSekolah)
          ? prevUrl || DEFAULT_LIBRARY_GAS_URL
          : '')
      : (imp.gasApiUrl || prevUrl).trim();
    const urlChanged = prevUrl !== resolvedGasUrl;

    return {
      ...existing,
      id: imp.id,
      namaSekolah: imp.namaSekolah || existing.namaSekolah,
      wilayah: imp.wilayah || (authoritative ? '' : existing.wilayah),
      tipe: imp.tipe || (authoritative ? '' : existing.tipe),
      npsn: imp.npsn || (authoritative ? '' : existing.npsn),
      webUrl: imp.webUrl || (authoritative ? '' : existing.webUrl),
      gasApiUrl: resolvedGasUrl,
      status: imp.status || existing.status,
      stats: urlChanged ? undefined : existing.stats,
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

  const map = new Map<string, LibrarySchool>();
  existingSchools.forEach((s) => map.set(s.id.toUpperCase(), s));
  incomingSchools.forEach((imp) => {
    const key = imp.id.toUpperCase();
    const existing = map.get(key);
    if (existing) map.set(key, mergeOne(imp, existing));
    else if (map.size < maxSchools) map.set(key, imp);
  });

  return Array.from(map.values()).slice(0, maxSchools);
}

export async function pullLibraryPortalSettingsFromCsv(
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
    const cur = getLibrarySuperuserConfig();
    let changed = false;
    const nextCfg: LibrarySuperuserConfig = { ...cur };

    if (masterGasUrl && masterGasUrl.startsWith('http') && !cur.masterGasUrl?.trim()) {
      nextCfg.masterGasUrl = masterGasUrl;
      changed = true;
    }
    if (map['admin_username'] && cur.adminUsername === DEFAULT_LIBRARY_SA_CONFIG.adminUsername) {
      nextCfg.adminUsername = map['admin_username'];
      changed = true;
    }
    if (map['nama_pengelola'] && cur.namaPengelola === DEFAULT_LIBRARY_SA_CONFIG.namaPengelola) {
      nextCfg.namaPengelola = map['nama_pengelola'];
      changed = true;
    }
    if (map['wilayah_kerja'] && cur.wilayahKerja === DEFAULT_LIBRARY_SA_CONFIG.wilayahKerja) {
      nextCfg.wilayahKerja = map['wilayah_kerja'];
      changed = true;
    }
    if (changed) {
      saveLibrarySuperuserConfig(nextCfg);
    }

    return { masterGasUrl: nextCfg.masterGasUrl };
  } catch {
    return null;
  }
}

export async function pushLibraryPortalConfigToMaster(
  configOverride?: Partial<LibrarySuperuserConfig>
): Promise<boolean> {
  const cfg = { ...getLibrarySuperuserConfig(), ...configOverride };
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

export async function syncLibraryFromPortalSpreadsheet(
  spreadsheetUrl?: string,
  maxSchools = 50,
  sheetTab?: string
): Promise<{ success: boolean; schools?: LibrarySchool[]; message: string }> {
  let cfg = getLibrarySuperuserConfig();
  const target = (spreadsheetUrl || cfg.portalSpreadsheetUrl || '').trim();
  const targetTab = (sheetTab || cfg.portalSheetTab || DEFAULT_LIBRARY_SHEET_TAB).trim();

  if (target && !cfg.masterGasUrl?.trim()) {
    await pullLibraryPortalSettingsFromCsv(target);
    cfg = getLibrarySuperuserConfig();
  }

  // Jika Master GAS aktif dan tab target adalah LINK CENDEKIA, baca langsung via Master GAS
  if (
    cfg.masterGasUrl &&
    cfg.masterGasUrl.trim().startsWith('http') &&
    targetTab.toUpperCase() === DEFAULT_LIBRARY_SHEET_TAB
  ) {
    try {
      const rows = await callMasterEndpoint<Record<string, unknown>[]>(
        cfg.masterGasUrl,
        'getCendekiaSchools',
        {}
      );
      if (Array.isArray(rows)) {
        if (rows.length === 0) {
          saveManagedLibrarySchools([]);
          return {
            success: true,
            schools: [],
            message: `Tab ${DEFAULT_LIBRARY_SHEET_TAB} terhubung, namun belum ada data sekolah (0 sekolah).`,
          };
        }
        const schools = mapPortalRows(rows, true);
        if (schools.length > 0) {
          const merged = mergeLibraryPortalSchools(
            getManagedLibrarySchools(),
            schools,
            maxSchools,
            {
              authoritativePortal: true,
              overwriteGasUrl: true,
            }
          );
          saveManagedLibrarySchools(merged);
          return {
            success: true,
            schools: merged,
            message: `Berhasil menyinkronkan ${schools.length} sekolah langsung dari tab ${DEFAULT_LIBRARY_SHEET_TAB} Portal Bosmart.`,
          };
        }
      }
    } catch {
      // Fallback ke CSV bila Master GAS belum diperbarui untuk getCendekiaSchools
    }
  }

  if (!target) {
    return { success: false, message: 'Link Google Sheets Portal Bosmart belum diisi.' };
  }

  const res = await pullLibrarySchoolsFromPortalCsv(target, targetTab);
  if (!res.success || !res.schools) {
    if (res.emptyTab && targetTab.toUpperCase() !== 'SCHOOLS') {
      saveManagedLibrarySchools([]);
      return {
        success: true,
        schools: [],
        message: res.message,
      };
    }
    return res;
  }

  const merged = mergeLibraryPortalSchools(getManagedLibrarySchools(), res.schools, maxSchools, {
    authoritativePortal: true,
    overwriteGasUrl: Boolean(res.usedDedicatedTab),
  });
  saveManagedLibrarySchools(merged);
  return {
    success: true,
    schools: merged,
    message: res.message,
  };
}

export async function setRemoteLibrarySchoolStatus(
  schoolIdTarget: string,
  status: 'active' | 'locked'
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getLibrarySuperuserConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'setCendekiaSchoolStatus', {
      schoolIdTarget,
      status,
    });
    return {
      syncedRemote: true,
      message: 'Status akses tersinkron global ke tab LINK CENDEKIA Portal Bosmart.',
    };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyinkronkan status ke Portal Bosmart (periksa update Kode Master GAS).',
    };
  }
}

export async function saveRemoteLibrarySchoolRow(
  school: LibrarySchool,
  previousId?: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getLibrarySuperuserConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'updateCendekiaSchoolInPortal', {
      school,
      previousId: previousId || school.id,
      masterGasUrl: cfg.masterGasUrl.trim(),
    });
    return { syncedRemote: true };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan baris ke tab LINK CENDEKIA Portal Bosmart.',
    };
  }
}

export async function deleteRemoteLibrarySchoolRow(
  schoolId: string
): Promise<{ syncedRemote: boolean; message?: string }> {
  const cfg = getLibrarySuperuserConfig();
  if (!cfg.masterGasUrl || !cfg.masterGasUrl.trim().startsWith('http')) {
    return { syncedRemote: false };
  }
  try {
    await callMasterEndpoint(cfg.masterGasUrl, 'deleteCendekiaSchoolInPortal', {
      schoolId,
    });
    return { syncedRemote: true };
  } catch (err) {
    return {
      syncedRemote: false,
      message:
        err instanceof Error
          ? err.message
          : 'Gagal menghapus sekolah di tab LINK CENDEKIA Portal Bosmart.',
    };
  }
}

export async function syncSingleLibrarySchool(
  school: LibrarySchool,
  signal?: AbortSignal
): Promise<LibrarySchool> {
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
    const data = await fetchLibraryData({
      gasApiUrl: cleanUrl,
      forceDemo: false,
      timeoutMs: 12000,
      signal,
    });
    return {
      ...school,
      stats: data.stats,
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
      lastError:
        err instanceof Error ? err.message : 'Gagal menghubungi server perpustakaan.',
      lastSyncedAt: new Date().toISOString(),
    };
  }
}

export async function syncAllLibrarySchools(
  schools: LibrarySchool[],
  onProgress?: (completed: number, total: number, updatedList: LibrarySchool[]) => void,
  options: { concurrency?: number; signal?: AbortSignal } = {}
): Promise<LibrarySchool[]> {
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
        const updated = await syncSingleLibrarySchool(schools[idx], options.signal);
        if (options.signal?.aborted) return;
        results[idx] = updated;
        completed += 1;
        if (completed % 5 === 0 || completed === schools.length) {
          saveManagedLibrarySchools(results);
        }
        onProgress?.(completed, schools.length, [...results]);
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  }

  saveManagedLibrarySchools(results);
  return results;
}

async function pullSuperuserCredsFromPortalCsv(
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

export async function verifikasiLibrarySuperuser(
  username: string,
  password: string
): Promise<boolean> {
  let cfg = getLibrarySuperuserConfig();
  const portalUrl = (cfg.portalSpreadsheetUrl || PORTAL_BOSMART_SUPERUSER_SHEET_URL).trim();

  if (portalUrl && !cfg.masterGasUrl?.trim()) {
    await pullLibraryPortalSettingsFromCsv(portalUrl);
    cfg = getLibrarySuperuserConfig();
  }

  const cleanUser = username.trim().toLowerCase();

  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const res = await callMasterEndpoint<{ valid?: boolean; username?: string } | boolean>(
        cfg.masterGasUrl,
        'verifySuperAdmin',
        { username: username.trim(), password }
      );
      if (typeof res === 'boolean') return res;
      if (res && typeof res === 'object' && 'valid' in res) {
        if (res.valid) {
          saveLibrarySuperuserConfig({
            ...cfg,
            adminUsername: res.username || username.trim() || cfg.adminUsername,
          });
        }
        return Boolean(res.valid);
      }
      return false;
    } catch {
      // fallback to CSV
    }
  }

  const portalCreds = await pullSuperuserCredsFromPortalCsv(portalUrl);
  if (portalCreds && portalCreds.length > 0) {
    const matched = portalCreds.find(
      (c) => c.username.toLowerCase() === cleanUser && c.password === password
    );
    if (matched) {
      saveLibrarySuperuserConfig({ ...cfg, adminUsername: matched.username });
      return true;
    }
    return false;
  }

  const storedPass = localStorage.getItem(LIBRARY_SA_KEYS.PASSWORD) || 'bosmart2026';
  return cleanUser === cfg.adminUsername.trim().toLowerCase() && password === storedPass;
}

export async function gantiLibrarySuperuserPassword(
  passLama: string,
  passBaru: string,
  username?: string
): Promise<{ success: boolean; message: string }> {
  if (passBaru.trim().length < 4) {
    return { success: false, message: 'Password baru minimal 4 karakter.' };
  }

  let cfg = getLibrarySuperuserConfig();
  const portalUrl = (cfg.portalSpreadsheetUrl || PORTAL_BOSMART_SUPERUSER_SHEET_URL).trim();
  if (portalUrl && !cfg.masterGasUrl?.trim()) {
    await pullLibraryPortalSettingsFromCsv(portalUrl);
    cfg = getLibrarySuperuserConfig();
  }

  if (cfg.masterGasUrl && cfg.masterGasUrl.trim().startsWith('http')) {
    try {
      const res = await callMasterEndpoint<{ success?: boolean; message?: string }>(
        cfg.masterGasUrl,
        'changeSuperAdminPassword',
        { passLama, passBaru, username: username || cfg.adminUsername }
      );
      if (res && typeof res === 'object' && 'message' in res) {
        localStorage.setItem(LIBRARY_SA_KEYS.PASSWORD, passBaru);
        return { success: true, message: res.message || 'Password Superuser diperbarui.' };
      }
      return { success: true, message: 'Password Superuser diperbarui.' };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Password lama tidak sesuai.',
      };
    }
  }

  const portalCreds = await pullSuperuserCredsFromPortalCsv(portalUrl);
  if (portalCreds && portalCreds.length > 0) {
    return {
      success: false,
      message:
        'Password dikontrol Database Portal Bosmart. Edit langsung di Database Portal Bosmart, atau pasang URL Master Apps Script (/exec).',
    };
  }

  const currentPass = localStorage.getItem(LIBRARY_SA_KEYS.PASSWORD) || 'bosmart2026';
  if (passLama !== currentPass) {
    return { success: false, message: 'Password lama tidak sesuai.' };
  }
  localStorage.setItem(LIBRARY_SA_KEYS.PASSWORD, passBaru);
  return { success: true, message: 'Password Superuser berhasil diperbarui.' };
}

export async function testLibraryMasterGas(
  masterUrl?: string
): Promise<{ success: boolean; message: string }> {
  const url = (masterUrl || getLibrarySuperuserConfig().masterGasUrl || '').trim();
  if (!url.startsWith('http')) {
    return { success: false, message: 'URL Master Apps Script harus diawali https://...' };
  }
  if (url.endsWith('/dev')) {
    return { success: false, message: 'Gunakan URL Web App berakhiran /exec, bukan /dev.' };
  }
  try {
    await callMasterEndpoint(url, 'ping', { masterGasUrl: url });
    void pushLibraryPortalConfigToMaster({ masterGasUrl: url });
    return {
      success: true,
      message:
        'Master Apps Script Portal Bosmart terhubung! Sinkronisasi LINK CENDEKIA & password 2-arah aktif.',
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi Master Apps Script.',
    };
  }
}

export function exportLibrarySchoolsSummaryXlsx(schools: LibrarySchool[]): void {
  const rows = schools.map((s, idx) => ({
    No: idx + 1,
    'ID Sekolah': s.id,
    NPSN: s.npsn || '-',
    'Nama Sekolah': s.namaSekolah,
    Wilayah: s.wilayah || '-',
    Tipe: s.tipe || 'SD',
    'Total Judul Buku': s.stats?.totalBooks ?? 0,
    'Total Eksemplar': s.stats?.totalStock ?? s.stats?.totalBooks ?? 0,
    'Stok Tersedia (Eks)': s.stats?.availableStock ?? s.stats?.availableBooks ?? 0,
    'Sedang Dipinjam (Eks)': s.stats?.borrowedStock ?? s.stats?.borrowedBooks ?? 0,
    'Anggota Terdaftar': s.stats?.totalMembers ?? 0,
    'Status Akses': s.status === 'locked' ? 'Terkunci' : 'Aktif',
    'Status Koneksi': s.connectionState || 'untested',
    'URL Database (/exec)': s.gasApiUrl || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Perpustakaan');
  XLSX.writeFile(
    wb,
    `Rekap_Cendekia_Library_${schools.length}_Sekolah_${new Date()
      .toISOString()
      .slice(0, 10)}.xlsx`
  );
}
