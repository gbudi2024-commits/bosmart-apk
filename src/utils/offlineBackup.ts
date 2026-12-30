const OFFLINE_CRED_KEY = 'gmf_offline_cred_cache_v1';

const APP_STORAGE_PREFIXES = [
  'bosmart_',
  'kwitansi_',
  'arb_',
  'cendekia_',
  'library_',
  'gmf_',
];

function hashSecret(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface OfflineCachedUser {
  app: 'bosmart' | 'arb' | 'library';
  schoolId: string;
  username: string;
  nama: string;
  role: string;
  hash: string;
  savedAt: string;
}

export function saveOfflineCredentialCache(params: {
  app: 'bosmart' | 'arb' | 'library';
  schoolId: string;
  username: string;
  password: string;
  nama?: string;
  role?: string;
}): void {
  try {
    const key = `${params.app}:${params.schoolId}:${params.username.trim().toLowerCase()}`;
    const raw = localStorage.getItem(OFFLINE_CRED_KEY);
    const map: Record<string, OfflineCachedUser> = raw ? JSON.parse(raw) : {};
    map[key] = {
      app: params.app,
      schoolId: params.schoolId,
      username: params.username.trim(),
      nama: params.nama || params.username.trim(),
      role: params.role || 'Operator',
      hash: hashSecret(`${key}:${params.password}`),
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(OFFLINE_CRED_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function verifyOfflineCredentialCache(params: {
  app: 'bosmart' | 'arb' | 'library';
  schoolId: string;
  username: string;
  password: string;
}): OfflineCachedUser | null {
  try {
    const key = `${params.app}:${params.schoolId}:${params.username.trim().toLowerCase()}`;
    const raw = localStorage.getItem(OFFLINE_CRED_KEY);
    if (!raw) return null;
    const map: Record<string, OfflineCachedUser> = JSON.parse(raw);
    const entry = map[key];
    if (!entry) return null;
    const expected = hashSecret(`${key}:${params.password}`);
    return entry.hash === expected ? entry : null;
  } catch {
    return null;
  }
}

export function clearOfflineCredentialCache(
  app: 'bosmart' | 'arb' | 'library',
  schoolId: string
): void {
  try {
    const raw = localStorage.getItem(OFFLINE_CRED_KEY);
    if (!raw) return;
    const map: Record<string, OfflineCachedUser> = JSON.parse(raw);
    const prefix = `${app}:${schoolId}:`;
    let changed = false;
    for (const k of Object.keys(map)) {
      if (k.startsWith(prefix)) {
        delete map[k];
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(OFFLINE_CRED_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage errors
  }
}

export function exportAllOfflineDataJson(): { count: number; filename: string } {
  const snapshot: Record<string, string> = {};
  let count = 0;

  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (APP_STORAGE_PREFIXES.some((p) => k.startsWith(p))) {
      const val = localStorage.getItem(k);
      if (val !== null) {
        snapshot[k] = val;
        count += 1;
      }
    }
  }

  const payload = {
    appSuite: 'Give Me Five - Portal Sekolah Offline',
    exportedAt: new Date().toISOString(),
    keyCount: count,
    data: snapshot,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const filename = `Backup_Offline_GMF_${new Date().toISOString().slice(0, 10)}.json`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return { count, filename };
}

export async function importOfflineDataJson(
  file: File
): Promise<{ restoredKeys: number; exportedAt?: string }> {
  const text = await file.text();
  const parsed = JSON.parse(text) as {
    exportedAt?: string;
    data?: Record<string, string>;
  };

  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Format file backup JSON tidak valid.');
  }

  let restoredKeys = 0;
  Object.entries(parsed.data).forEach(([k, v]) => {
    if (APP_STORAGE_PREFIXES.some((p) => k.startsWith(p)) && typeof v === 'string') {
      localStorage.setItem(k, v);
      restoredKeys += 1;
    }
  });

  if (restoredKeys === 0) {
    throw new Error('Tidak ditemukan data aplikasi sekolah di dalam file backup ini.');
  }

  return { restoredKeys, exportedAt: parsed.exportedAt };
}
