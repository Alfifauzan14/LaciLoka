export function sanitizeIntegerInput(value: string, maxLength = 12): string {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return maxLength > 0 ? normalized.slice(0, maxLength) : normalized;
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

export function sanitizeDateInput(value: string): string {
  return value.replace(/[^0-9-]/g, '').slice(0, 10);
}
