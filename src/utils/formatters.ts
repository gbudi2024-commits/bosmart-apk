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

export function parseDateFlexible(tanggal: string | number | undefined | null): Date | null {
  if (tanggal === undefined || tanggal === null || tanggal === '') return null;
  if (typeof tanggal === 'number' || (!isNaN(Number(tanggal)) && Number(tanggal) > 40000 && Number(tanggal) < 65000)) {
    const utcDays = Math.floor(Number(tanggal) - 25569);
    const utcValue = utcDays * 86400;
    const d = new Date(utcValue * 1000);
    return isNaN(d.getTime()) ? null : d;
  }

  const str = String(tanggal).trim();
  // Handle DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day);
    return isNaN(d.getTime()) ? null : d;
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
