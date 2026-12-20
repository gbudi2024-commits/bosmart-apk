const HASH_PREFIX_SHA256 = 'sha256$';
const HASH_PREFIX_FALLBACK = 'h1$';

function fallbackDigestHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let h3 = 0x9e3779b9 ^ (input.length * 31);
  let h4 = 0x85ebca6b ^ (input.length * 17);

  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ (ch + i), 2246822507);
    h4 = Math.imul(h4 ^ (ch ^ 0xa5), 3266489909);
  }

  const mix = (a: number, b: number) =>
    Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);

  const p1 = (mix(h1, h2) >>> 0).toString(16).padStart(8, '0');
  const p2 = (mix(h2, h3) >>> 0).toString(16).padStart(8, '0');
  const p3 = (mix(h3, h4) >>> 0).toString(16).padStart(8, '0');
  const p4 = (mix(h4, h1) >>> 0).toString(16).padStart(8, '0');
  return `${p1}${p2}${p3}${p4}`;
}

function generateRandomSaltHex(bytes = 8): string {
  try {
    if (globalThis.crypto?.getRandomValues) {
      const arr = new Uint8Array(bytes);
      globalThis.crypto.getRandomValues(arr);
      return Array.from(arr)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below
  }
  let out = '';
  for (let i = 0; i < bytes; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return out;
}

export function isHashedPassword(value?: string): boolean {
  if (!value) return false;
  return value.startsWith(HASH_PREFIX_SHA256) || value.startsWith(HASH_PREFIX_FALLBACK);
}

export async function hashPasswordWithSalt(password: string, contextTag: string): Promise<string> {
  const normalizedContext = contextTag.trim().toLowerCase() || 'default';
  const randomSalt = generateRandomSaltHex(8);
  const material = `gmf-pbd-2027::${normalizedContext}::${randomSalt}::${password}`;

  try {
    if (globalThis.crypto?.subtle) {
      const encoded = new TextEncoder().encode(material);
      const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(buffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `${HASH_PREFIX_SHA256}${randomSalt}$${hex}`;
    }
  } catch {
    // Fallback below when subtle crypto is unavailable (e.g. file:// or non-secure context)
  }

  return `${HASH_PREFIX_FALLBACK}${randomSalt}$${fallbackDigestHex(material)}`;
}

export async function verifyPasswordWithHash(
  password: string,
  contextTag: string,
  storedValue: string
): Promise<boolean> {
  if (!storedValue) return false;
  if (!isHashedPassword(storedValue)) {
    return password === storedValue;
  }

  const normalizedContext = contextTag.trim().toLowerCase() || 'default';
  const parts = storedValue.split('$');
  const hasEmbeddedSalt = parts.length === 3 && parts[1].length > 0;
  const embeddedSalt = hasEmbeddedSalt ? parts[1] : '';
  const targetPrefix = `${parts[0]}$`;

  const material = hasEmbeddedSalt
    ? `gmf-pbd-2027::${normalizedContext}::${embeddedSalt}::${password}`
    : `gmf-pbd-2027::${normalizedContext}::${password}`;

  if (targetPrefix === HASH_PREFIX_SHA256) {
    try {
      if (globalThis.crypto?.subtle) {
        const encoded = new TextEncoder().encode(material);
        const buffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
        const hex = Array.from(new Uint8Array(buffer))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const expected = hasEmbeddedSalt
          ? `${HASH_PREFIX_SHA256}${embeddedSalt}$${hex}`
          : `${HASH_PREFIX_SHA256}${hex}`;
        return expected === storedValue;
      }
    } catch {
      return false;
    }
    return false;
  }

  const expectedFallback = hasEmbeddedSalt
    ? `${HASH_PREFIX_FALLBACK}${embeddedSalt}$${fallbackDigestHex(material)}`
    : `${HASH_PREFIX_FALLBACK}${fallbackDigestHex(material)}`;
  return expectedFallback === storedValue;
}
