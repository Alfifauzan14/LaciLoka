const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

const MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function parseDateInput(input: Date | string): Date {
  if (input instanceof Date) {
    return input;
  }
  // Replace SQLite space separator with "T" so Date parses as local time consistently
  const normalized = input.includes('T') ? input : input.replace(' ', 'T');
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function formatDateId(input: Date | string): string {
  const d = parseDateInput(input);
  return `${pad2(d.getDate())} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateLongId(input: Date | string): string {
  const d = parseDateInput(input);
  return `${pad2(d.getDate())} ${MONTHS_FULL_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatReceiptDateTime(input: Date | string): string {
  const d = parseDateInput(input);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateTimeWib(input: Date | string): string {
  const d = parseDateInput(input);
  return `${formatDateId(d)}, ${pad2(d.getHours())}:${pad2(d.getMinutes())} WIB`;
}

// Local YYYYMMDD date key used in LL-YYYYMMDD-XXX receipt numbers
export function getDateKeyYyyymmdd(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

export function getSqliteLocalTimestamp(date: Date = new Date()): string {
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
  );
}
