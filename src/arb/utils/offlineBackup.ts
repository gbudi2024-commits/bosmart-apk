const OFFLINE_CRED_KEY = 'gmf_offline_cred_cache_v1';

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
