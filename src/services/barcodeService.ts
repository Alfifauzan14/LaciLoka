import { getProductByBarcode } from '../db/repositories/productRepo';

// Strips CR/LF/TAB and ASCII control chars appended by USB/Bluetooth HID barcode scanners.
export function normalizeBarcode(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += raw[i];
    }
  }
  return out.trim();
}

export function isValidBarcode(code: string): boolean {
  const normalized = normalizeBarcode(code);
  return normalized.length >= 2 && normalized.length <= 64;
}

export function lookupBarcode(raw: string) {
  const normalized = normalizeBarcode(raw);
  if (!normalized) return null;
  return getProductByBarcode(normalized);
}

export interface HidScannerHandlers {
  handleTextChange: (text: string) => void;
  handleSubmit: () => void;
}

// Handlers for a non-intrusive HID barcode TextInput (showSoftInputOnFocus=false).
export function createHidScannerHandler(
  onScan: (barcode: string) => void,
  setBuffer: (val: string) => void,
  getBuffer: () => string
): HidScannerHandlers {
  return {
    handleTextChange: (text: string) => {
      if (text.includes('\n') || text.includes('\r')) {
        const cleaned = normalizeBarcode(text);
        setBuffer('');
        if (isValidBarcode(cleaned)) {
          onScan(cleaned);
        }
        return;
      }
      setBuffer(text);
    },
    handleSubmit: () => {
      const cleaned = normalizeBarcode(getBuffer());
      setBuffer('');
      if (isValidBarcode(cleaned)) {
        onScan(cleaned);
      }
    },
  };
}
