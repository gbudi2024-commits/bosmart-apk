import { SnpRefItem } from '../types';

const ARKAS_MATCH_STOPWORDS = new Set([
  'dan',
  'di',
  'ke',
  'dari',
  'yang',
  'untuk',
  'pada',
  'dalam',
  'dengan',
  'serta',
  'atau',
  'oleh',
  'agar',
  'guna',
  'bagi',
  'secara',
  'telah',
  'melalui',
  'terhadap',
  'tentang',
  'sebagai',
  'terkait',
  'lainnya',
]);

export function extractShortArkasActivityTitle(rawText?: string): string {
  const raw = String(rawText || '').trim();
  if (!raw || raw === '-') return '';
  const mBreak = raw.match(/\r?\n|\s+—\s+|\s+–\s+/);
  const headRaw = mBreak && mBreak.index !== undefined ? raw.slice(0, mBreak.index) : raw;
  return headRaw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\(\s*tidak dianggarkan\s*\)/gi, '')
    .trim()
    .replace(/^\d{2}\.\d{2}\.\d{2}\s*[-–—]\s*/, '')
    .trim()
    .replace(/\(\s*Standar\s+[^)]+\)\s*$/i, '')
    .trim();
}

export function extractArkasExplanationTail(rawText?: string, fallbackText?: string): string {
  const raw = String(rawText || '').trim();
  const mBreak = raw.match(/\r?\n|\s+—\s+|\s+–\s+/);
  if (mBreak && mBreak.index !== undefined) {
    const tail = raw.slice(mBreak.index + mBreak[0].length).replace(/\s+/g, ' ').trim();
    if (tail && tail !== '-') return tail;
  }
  const fb = String(fallbackText || '').replace(/\s+/g, ' ').trim();
  if (fb && fb !== '-' && !fb.startsWith('#')) return fb;
  if (raw && raw !== '-') return raw.replace(/\s+/g, ' ').trim();
  return '';
}

export function normalizeArkasMatchString(str?: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/\(\s*tidak dianggarkan\s*\)/g, ' ')
    .replace(/^\s*\d{2}\.\d{2}\.\d{2}\s*[-–—]\s*/g, ' ')
    .replace(/\(\s*standar\s+[^)]+\)/g, ' ')
    .replace(/\bpeserta\s+didik\b/g, 'murid')
    .replace(/\borang\s+tua\b/g, 'orangtua')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeArkasMatch(normStr: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  normStr.split(' ').forEach((tok) => {
    if (!tok || tok.length < 2 || ARKAS_MATCH_STOPWORDS.has(tok) || seen.has(tok)) return;
    seen.add(tok);
    out.push(tok);
  });
  return out;
}

export function matchRefItemScored(
  queryText: string,
  snpRefList: SnpRefItem[],
  minScore = 0.42
): { item: SnpRefItem | null; score: number } {
  if (!queryText || !snpRefList || snpRefList.length === 0) {
    return { item: null, score: 0 };
  }
  const shortText = extractShortArkasActivityTitle(queryText) || String(queryText).trim();
  const qNorm = normalizeArkasMatchString(shortText);
  if (!qNorm) return { item: null, score: 0 };

  const exact = snpRefList.find((item) => normalizeArkasMatchString(item.uraian) === qNorm);
  if (exact) return { item: exact, score: 1 };

  const qTokens = tokenizeArkasMatch(qNorm);
  if (qTokens.length === 0) return { item: null, score: 0 };
  const qSet = new Set(qTokens);

  const docFreq = new Map<string, number>();
  const refMeta = snpRefList.map((item) => {
    const rNorm = normalizeArkasMatchString(item.uraian);
    const rTokens = tokenizeArkasMatch(rNorm);
    rTokens.forEach((t) => docFreq.set(t, (docFreq.get(t) || 0) + 1));
    return { item, rNorm, rTokens };
  });

  const totalDocs = Math.max(1, snpRefList.length);
  const weightOf = (tok: string) => {
    const df = docFreq.get(tok);
    if (!df) return 2.2;
    return Math.max(0.35, Math.log((totalDocs + 1) / (df + 0.5)));
  };

  const qWeightSum = qTokens.reduce((sum, t) => sum + weightOf(t), 0);
  if (qWeightSum <= 0) return { item: null, score: 0 };

  let bestItem: SnpRefItem | null = null;
  let bestScore = 0;

  refMeta.forEach(({ item, rNorm, rTokens }) => {
    if (rTokens.length === 0) return;
    let rWeightSum = 0;
    let overlapWeight = 0;
    let overlapCount = 0;

    rTokens.forEach((rt) => {
      const w = weightOf(rt);
      rWeightSum += w;
      if (qSet.has(rt)) {
        overlapWeight += w;
        overlapCount += 1;
      }
    });

    if (overlapCount === 0) return;
    if (overlapCount < 2 && !(qTokens.length === 1 && rTokens.length === 1)) return;

    let score = (2 * overlapWeight) / (qWeightSum + rWeightSum);
    if (rNorm && (qNorm.includes(rNorm) || rNorm.includes(qNorm))) {
      const ratio = Math.min(qNorm.length, rNorm.length) / Math.max(qNorm.length, rNorm.length);
      score += 0.05 * ratio;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  });

  const clamped = Math.min(1, bestScore);
  return bestItem && clamped >= minScore
    ? { item: bestItem, score: clamped }
    : { item: null, score: clamped };
}
