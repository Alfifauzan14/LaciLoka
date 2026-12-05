export function sanitizeIntegerInput(value: string, maxLength = 12): string {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return maxLength > 0 ? normalized.slice(0, maxLength) : normalized;
}

/**
 * Formats an integer numeric string with Indonesian thousand-separator dots (e.g. "15000" -> "15.000").
 */
export function formatIntegerWithDots(value: string | number): string {
  const raw = typeof value === 'number'
    ? (Number.isFinite(value) ? String(Math.max(0, Math.round(value))) : '')
    : sanitizeIntegerInput(value, 15);
  if (!raw) return '';
  return raw.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Sanitizes live currency/number text input and returns it formatted with thousand-separator dots.
 */
export function sanitizeFormattedIntegerInput(value: string, maxDigits = 12): string {
  const digits = sanitizeIntegerInput(value, maxDigits);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Parses a dot-formatted or plain integer string into a safe non-negative integer.
 */
export function parseFormattedInteger(value: string): number {
  const digits = sanitizeIntegerInput(value, 15);
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

export function sanitizeDecimalInput(
  value: string,
  maxDecimals = 3,
  maxLength = 12
): string {
  const cleaned = value.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return '';

  const firstDotIdx = cleaned.indexOf('.');
  if (firstDotIdx === -1) {
    const intOnly = cleaned.replace(/^0+(?=\d)/, '');
    return maxLength > 0 ? intOnly.slice(0, maxLength) : intOnly;
  }

  const rawInt = cleaned.slice(0, firstDotIdx);
  const rawFrac = cleaned.slice(firstDotIdx + 1).replace(/\./g, '');
  const intPart = rawInt === '' ? '0' : rawInt.replace(/^0+(?=\d)/, '');

  if (maxDecimals <= 0) {
    return maxLength > 0 ? intPart.slice(0, maxLength) : intPart;
  }

  const fracPart = rawFrac.slice(0, maxDecimals);
  const combined = `${intPart}.${fracPart}`;
  return maxLength > 0 ? combined.slice(0, maxLength) : combined;
}

export function sanitizePhoneInput(value: string, maxLength = 16): string {
  const hasLeadingPlus = value.trimStart().startsWith('+');
  const digits = value.replace(/[^0-9]/g, '');
  const combined = hasLeadingPlus ? `+${digits}` : digits;
  return maxLength > 0 ? combined.slice(0, maxLength) : combined;
}

export function sanitizePinInput(value: string, maxLength = 6): string {
  const digits = value.replace(/[^0-9]/g, '');
  return maxLength > 0 ? digits.slice(0, maxLength) : digits;
}

export function sanitizeRecoveryCodeInput(value: string): string {
  const alnum = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (alnum.length <= 4) return alnum;
  return `${alnum.slice(0, 4)}-${alnum.slice(4)}`;
}

export function sanitizeDateInput(value: string): string {
  return value.replace(/[^0-9-]/g, '').slice(0, 10);
}
