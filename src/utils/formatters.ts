export const BULAN_INDO = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const HARI_INDO = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function fmt(num: number | string | undefined | null): string {
  const n = Number(num);
  if (isNaN(n)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);
}

export function angkaKeTerbilang(n: number): string {
  const rounded = Math.floor(Math.abs(n));
  if (rounded === 0) return 'Nol';
  const bilangan = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  const helper = (val: number): string => {
    if (val < 12) return bilangan[val];
    if (val < 20) return helper(val - 10) + ' Belas';
    if (val < 100) return helper(Math.floor(val / 10)) + ' Puluh ' + helper(val % 10);
    if (val < 200) return 'Seratus ' + helper(val - 100);
    if (val < 1000) return helper(Math.floor(val / 100)) + ' Ratus ' + helper(val % 100);
    if (val < 2000) return 'Seribu ' + helper(val - 1000);
    if (val < 1000000) return helper(Math.floor(val / 1000)) + ' Ribu ' + helper(val % 1000);
    if (val < 1000000000) return helper(Math.floor(val / 1000000)) + ' Juta ' + helper(val % 1000000);
    if (val < 1000000000000)
      return helper(Math.floor(val / 1000000000)) + ' Miliar ' + helper(val % 1000000000);
    return '';
  };
  return helper(rounded).replace(/\s+/g, ' ').trim();
}

export function formatTerbilang(nominal: number): string {
  if (!nominal || nominal === 0) return 'Nol Rupiah';
  return `${angkaKeTerbilang(nominal)} Rupiah`;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 0,
  januari: 0,
  january: 0,
  feb: 1,
  februari: 1,
  february: 1,
  peb: 1,
  pebruari: 1,
  mar: 2,
  maret: 2,
  march: 2,
  apr: 3,
  april: 3,
  mei: 4,
  may: 4,
  jun: 5,
  juni: 5,
  june: 5,
  jul: 6,
  juli: 6,
  july: 6,
  agu: 7,
  agt: 7,
  agustus: 7,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  okt: 9,
  oktober: 9,
  oct: 9,
  october: 9,
  nov: 10,
  nop: 10,
  november: 10,
  nopember: 10,
  des: 11,
  desember: 11,
  dec: 11,
  december: 11,
};

function makeSafeLocalDate(year: number, monthIdx: number, day: number): Date | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  const fullYear = year < 100 ? (year >= 70 ? 1900 + year : 2000 + year) : year;
  if (fullYear < 1900 || fullYear > 2100) return null;
  const d = new Date(fullYear, monthIdx, day);
  if (
    isNaN(d.getTime()) ||
    d.getFullYear() !== fullYear ||
    d.getMonth() !== monthIdx ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function parseDateFlexible(tanggal: string | number | undefined | null): Date | null {
  if (tanggal === undefined || tanggal === null || tanggal === '') return null;
  if (
    typeof tanggal === 'number' ||
    (!isNaN(Number(tanggal)) && Number(tanggal) > 40000 && Number(tanggal) < 65000)
  ) {
    const utcDays = Math.floor(Number(tanggal) - 25569);
    const utcDate = new Date(utcDays * 86400 * 1000);
    if (isNaN(utcDate.getTime())) return null;
    return makeSafeLocalDate(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate()
    );
  }

  let str = String(tanggal)
    .replace(/[\u00A0\s]+/g, ' ')
    .trim();
  if (!str) return null;

  // Strip optional Indonesian/English weekday prefix (e.g. "Senin, 15 Mei 2026")
  str = str.replace(
    /^(?:senin|selasa|rabu|kamis|jum['’]?at|sabtu|minggu|ahad|monday|tuesday|wednesday|thursday|friday|saturday|sunday|sen|sel|rab|kam|jum|sab|min|mon|tue|wed|thu|fri|sat|sun)[,.\s]+/i,
    ''
  );

  // Handle ISO date: YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD
  const ymdMatch = str.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    if (/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
      const instant = new Date(str);
      if (!isNaN(instant.getTime())) return instant;
    }
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    return makeSafeLocalDate(year, month, day);
  }

  // Handle DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (also 2-digit year)
  const dmyMatch = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:\s.*)?$/);
  if (dmyMatch) {
    let part1 = parseInt(dmyMatch[1], 10);
    let part2 = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    if (part2 > 12 && part1 <= 12) {
      const tmp = part1;
      part1 = part2;
      part2 = tmp;
    }
    return makeSafeLocalDate(year, part2 - 1, part1);
  }

  // Handle "15 Mei 2026", "15-Agt-2026", "02 Des 26", etc.
  const dMonthYMatch = str.match(/^(\d{1,2})[\s./,-]+([a-zA-Z]+)\.?[\s./,-]+(\d{2,4})(?:\s.*)?$/);
  if (dMonthYMatch) {
    const day = parseInt(dMonthYMatch[1], 10);
    const monthKey = dMonthYMatch[2].toLowerCase();
    const year = parseInt(dMonthYMatch[3], 10);
    const monthIdx = MONTH_NAME_MAP[monthKey];
    if (monthIdx !== undefined) {
      return makeSafeLocalDate(year, monthIdx, day);
    }
  }

  // Handle "Mei 15, 2026", "Desember 02 2026", etc.
  const monthDYMatch = str.match(/^([a-zA-Z]+)\.?[\s./,-]+(\d{1,2})[\s./,-]+(\d{2,4})(?:\s.*)?$/);
  if (monthDYMatch) {
    const monthKey = monthDYMatch[1].toLowerCase();
    const day = parseInt(monthDYMatch[2], 10);
    const year = parseInt(monthDYMatch[3], 10);
    const monthIdx = MONTH_NAME_MAP[monthKey];
    if (monthIdx !== undefined) {
      return makeSafeLocalDate(year, monthIdx, day);
    }
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

export function toIsoDateInput(tanggal: string | number | undefined | null): string {
  const d = parseDateFlexible(tanggal);
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatTanggalIndo(tanggal: string | number | Date | undefined | null): string {
  if (!tanggal) return '-';
  if (tanggal instanceof Date) {
    if (isNaN(tanggal.getTime())) return '-';
    return `${String(tanggal.getDate()).padStart(2, '0')} ${BULAN_INDO[tanggal.getMonth()]} ${tanggal.getFullYear()}`;
  }
  const d = parseDateFlexible(tanggal);
  if (!d) return String(tanggal);
  return `${String(d.getDate()).padStart(2, '0')} ${BULAN_INDO[d.getMonth()]} ${d.getFullYear()}`;
}

export function getMonthKey(tanggal: string | number | undefined | null): string {
  const d = parseDateFlexible(tanggal);
  if (!d) return '';
  return String(d.getMonth() + 1).padStart(2, '0');
}

export function parseExcelNumber(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let str = String(val).replace(/[^0-9,.-]/g, '').trim();
  if (!str) return 0;
  if (str.includes('.') && !str.includes(',')) {
    if (str.split('.').pop()?.length === 3) {
      str = str.replace(/\./g, '');
    }
  } else if (str.includes(',') && str.includes('.')) {
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (str.includes(',')) {
    str = str.replace(',', '.');
  }
  const parsed = parseFloat(str);
  return isNaN(parsed) ? 0 : parsed;
}
