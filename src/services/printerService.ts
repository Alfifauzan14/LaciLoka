import { Image, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { LOGO_THERMAL_WIDTH, PAPER_CHAR_WIDTH } from '../constants/config';
import type { PaymentMethod, StoreSettings, TransactionDetail } from '../types/models';
import { formatRupiah } from '../utils/currency';
import { formatReceiptDateTime } from '../utils/date';

export interface BluetoothDeviceInfo {
  device_name: string;
  inner_mac_address: string;
}

interface BlePrinterModule {
  init: () => Promise<void>;
  getDeviceList: () => Promise<BluetoothDeviceInfo[]>;
  connectPrinter: (inner_mac_address: string) => Promise<BluetoothDeviceInfo>;
  closeConn: () => Promise<void>;
  printBill: (
    text: string,
    opts?: { beep?: boolean; cut?: boolean; tailingLine?: boolean; encoding?: string }
  ) => void;
  printText: (
    text: string,
    opts?: { beep?: boolean; cut?: boolean; tailingLine?: boolean; encoding?: string }
  ) => void;
  printImageBase64?: (
    base64: string,
    opts?: { imageWidth?: number; imageHeight?: number }
  ) => void;
}

interface NativeBlePrinterModule {
  printRawData?: (base64Data: string, errorCallback: (error: unknown) => void) => void;
}

interface NativeFilteredDevice {
  device_name: string;
  inner_mac_address: string;
  major_class?: number;
}

interface NativeValidatedPrinter {
  valid: boolean;
  device_name: string;
  inner_mac_address: string;
  major_class?: number;
}

interface NativeBluetoothPrinterFilterModule {
  getPrinterDevices: () => Promise<NativeFilteredDevice[]>;
  validatePrinterDevice: (macAddress: string) => Promise<NativeValidatedPrinter>;
}

const AUDIO_BLOCKLIST_KEYWORDS = [
  'tws',
  'airpods',
  'airpod',
  'earpod',
  'buds',
  'earbuds',
  'headset',
  'headphone',
  'earphone',
  'speaker',
  'jbl',
  'sony wh',
  'sony wf',
  'bose',
  'mi band',
  'miband',
  'watch',
  'audio',
  'soundbar',
  'lenovo lp',
  'baseus',
  'anker',
  'soundcore',
  'qcy',
  'haylou',
  'redmi buds',
  'galaxy buds',
  'encok',
];

const AUDIO_SHORT_WORD_REGEX = /\b(car|band|pod)s?\b/i;

const PRINTER_ALLOWLIST_KEYWORDS = [
  'printer',
  'rpp',
  'mpt',
  'pos',
  'thermal',
  'epson',
  'xprinter',
  'panda',
  'eppos',
  'vsc',
  'kassen',
  'blueprint',
  'zywell',
  'gprinter',
  'bixolon',
  'star',
  'sunmi',
  'pt-',
  'tp-',
  'mt-',
  'bt-',
  '58mm',
  '80mm',
  'innerprinter',
  'bluebamboo',
  'rongta',
  'hoin',
  'zj-',
  'goojprt',
  'peripage',
  'phomemo',
  'niimbot',
  'munbyn',
];

function getNativeBluetoothFilter(): NativeBluetoothPrinterFilterModule | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules.LaciLokaBluetoothPrinter as
    | Partial<NativeBluetoothPrinterFilterModule>
    | undefined;
  if (
    mod &&
    typeof mod.getPrinterDevices === 'function' &&
    typeof mod.validatePrinterDevice === 'function'
  ) {
    return mod as NativeBluetoothPrinterFilterModule;
  }
  return null;
}

function isLikelyThermalPrinterName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower) return false;
  if (AUDIO_BLOCKLIST_KEYWORDS.some((kw) => lower.includes(kw))) {
    return false;
  }
  if (AUDIO_SHORT_WORD_REGEX.test(lower)) {
    return false;
  }
  return PRINTER_ALLOWLIST_KEYWORDS.some((kw) => lower.includes(kw));
}

async function validatePrinterBeforeConnect(
  ble: BlePrinterModule,
  macAddress: string
): Promise<void> {
  if (Platform.OS !== 'android') return;

  // Release any existing single-channel RFCOMM socket before probing the printer
  try {
    await ble.closeConn();
  } catch {
    // Ignore if no connection was open
  }

  const nativeFilter = getNativeBluetoothFilter();
  if (nativeFilter) {
    await nativeFilter.validatePrinterDevice(macAddress);
  }
}

function getBlePrinter(): BlePrinterModule {
  if (Platform.OS === 'web') {
    throw new Error('Printer Bluetooth hanya tersedia di perangkat Android.');
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('react-native-thermal-receipt-printer-image-qr') as {
    BLEPrinter?: BlePrinterModule;
  };
  if (!mod?.BLEPrinter) {
    throw new Error('Modul printer Bluetooth tidak tersedia di perangkat ini.');
  }
  return mod.BLEPrinter;
}

export async function requestBluetoothPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const apiLevel = typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10) || 0;

    const permissionsToRequest =
      apiLevel >= 31
        ? [
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          ]
        : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

    const validPermissions = permissionsToRequest.filter(Boolean);
    if (validPermissions.length === 0) return true;

    const results = await PermissionsAndroid.requestMultiple(validPermissions);
    return validPermissions.every(
      (perm) => results[perm] === PermissionsAndroid.RESULTS.GRANTED
    );
  } catch {
    return false;
  }
}

function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'Tunai';
    case 'QRIS':
      return 'QRIS';
    case 'TRANSFER':
      return 'Transfer Bank';
  }
}

function padRight(text: string, width: number): string {
  if (text.length >= width) return text.slice(0, width);
  return text + ' '.repeat(width - text.length);
}

function wrapText(text: string, width: number): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  if (cleaned.length <= width) return [cleaned];

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += width) {
        lines.push(word.slice(i, i + width));
      }
      continue;
    }

    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines;
}

function centerWrappedLines(text: string, width: number): string[] {
  return wrapText(text, width).map((line) => {
    if (line.length >= width) return line;
    const leftPad = Math.floor((width - line.length) / 2);
    return ' '.repeat(leftPad) + line;
  });
}

function twoColumns(left: string, right: string, width: number): string {
  const space = width - left.length - right.length;
  if (space >= 1) {
    return `${left}${' '.repeat(space)}${right}`;
  }
  const maxLeft = Math.max(4, width - right.length - 1);
  return `${padRight(left, maxLeft)} ${right}`;
}

export function getCharWidth(paperSize: 58 | 80): number {
  return PAPER_CHAR_WIDTH[paperSize] ?? PAPER_CHAR_WIDTH[58];
}

export function getLogoThermalWidth(paperSize: 58 | 80): number {
  return LOGO_THERMAL_WIDTH[paperSize] ?? LOGO_THERMAL_WIDTH[58];
}

export function formatThermalReceiptText(tx: TransactionDetail, settings: StoreSettings): string {
  const width = getCharWidth(settings.paper_size);
  const divider = '-'.repeat(width);
  const lines: string[] = [];

  for (const nameLine of wrapText(settings.store_name.toUpperCase(), width)) {
    lines.push(`<CB>${nameLine}</CB>`);
  }
  if (settings.address) {
    lines.push(...centerWrappedLines(settings.address, width));
  }
  if (settings.phone) {
    lines.push(...centerWrappedLines(`Telp: ${settings.phone}`, width));
  }
  lines.push(divider);

  lines.push(twoColumns('No:', tx.receipt_no, width));
  lines.push(twoColumns('Tgl:', formatReceiptDateTime(tx.created_at), width));
  if (tx.customer_name) {
    lines.push(twoColumns('Pelanggan:', tx.customer_name, width));
  }
  if (tx.table_no) {
    lines.push(twoColumns('Meja:', tx.table_no, width));
  }
  lines.push(divider);

  for (const item of tx.items) {
    const title = item.variant_name
      ? `${item.product_name} (${item.variant_name})`
      : item.product_name;
    lines.push(...wrapText(title, width));
    const qtyLabel = `${item.qty} ${item.unit_type} x ${formatRupiah(item.unit_price, false)}`;
    const subtotalLabel = formatRupiah(item.subtotal, false);
    lines.push(twoColumns(`  ${qtyLabel}`, subtotalLabel, width));
  }

  lines.push(divider);
  lines.push(twoColumns('Subtotal', formatRupiah(tx.subtotal), width));
  if (tx.tax_amount > 0) {
    lines.push(twoColumns(`PPN (${tx.tax_rate}%)`, formatRupiah(tx.tax_amount), width));
  }
  lines.push(`<B>${twoColumns('TOTAL', formatRupiah(tx.total_amount), width)}</B>`);
  lines.push(divider);

  const paymentLabel = getPaymentMethodLabel(tx.payment_method);
  lines.push(twoColumns(`Bayar (${paymentLabel})`, formatRupiah(tx.paid_amount), width));
  if (tx.payment_method === 'CASH') {
    lines.push(twoColumns('Kembalian', formatRupiah(tx.change_amount), width));
  }
  if (tx.payment_note) {
    lines.push(...wrapText(`Catatan: ${tx.payment_note}`, width));
  }
  lines.push(divider);

  if (settings.footer_note) {
    lines.push(...centerWrappedLines(settings.footer_note, width));
  }
  lines.push('');

  return lines.join('\n');
}

function getImageDimensions(uri: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const normalizedUri = uri.startsWith('file://') || uri.startsWith('content://') || uri.startsWith('http')
      ? uri
      : `file://${uri}`;
    Image.getSize(
      normalizedUri,
      (width, height) => {
        if (width > 0 && height > 0) {
          resolve({ width, height });
        } else {
          resolve(null);
        }
      },
      () => resolve(null)
    );
  });
}

async function tryPrintStoreLogo(ble: BlePrinterModule, settings: StoreSettings): Promise<void> {
  if (!settings.logo_path || !ble.printImageBase64) return;
  try {
    const cleanPath = settings.logo_path.replace(/^file:\/\//, '');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const RNFS = require('react-native-fs') as {
      exists: (path: string) => Promise<boolean>;
      readFile: (path: string, encoding: string) => Promise<string>;
    };
    if (await RNFS.exists(cleanPath)) {
      const targetWidth = getLogoThermalWidth(settings.paper_size);
      const dims = await getImageDimensions(settings.logo_path);
      const imageHeight =
        dims && dims.width > 0
          ? Math.max(24, Math.round((dims.height / dims.width) * targetWidth))
          : targetWidth;
      const base64 = await RNFS.readFile(cleanPath, 'base64');
      ble.printImageBase64(base64, {
        imageWidth: targetWidth,
        imageHeight,
      });
    }
  } catch {
    // Logo printing failure must never block receipt text printing
  }
}

async function printBillSafely(
  ble: BlePrinterModule,
  text: string,
  opts: { beep?: boolean; cut?: boolean; tailingLine?: boolean; encoding?: string }
): Promise<void> {
  const nativeBle = NativeModules.RNBLEPrinter as NativeBlePrinterModule | undefined;
  if (Platform.OS === 'android' && nativeBle?.printRawData) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const epToolkit = require('react-native-thermal-receipt-printer-image-qr/dist/utils/EPToolkit') as {
        exchange_text?: (
          content: string,
          options: { beep?: boolean; cut?: boolean; tailingLine?: boolean; encoding?: string }
        ) => { toString: (encoding: 'base64') => string };
      };
      if (typeof epToolkit?.exchange_text === 'function') {
        const encoded = epToolkit
          .exchange_text(text, {
            beep: opts.beep ?? false,
            cut: opts.cut ?? true,
            tailingLine: opts.tailingLine ?? true,
            encoding: opts.encoding ?? 'UTF8',
          })
          .toString('base64');

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve();
            }
          }, 500);

          try {
            nativeBle.printRawData?.(encoded, (err: unknown) => {
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(
                  err instanceof Error
                    ? err
                    : new Error(typeof err === 'string' && err ? err : 'Gagal mengirim data ke printer.')
                );
              }
            });
          } catch (syncErr) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              reject(syncErr instanceof Error ? syncErr : new Error('Gagal mengirim data ke printer.'));
            }
          }
        });
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('printer')) {
        throw err;
      }
      // Fall back to BLEPrinter.printBill if internal EPToolkit path differs
    }
  }

  ble.printBill(text, opts);
}

export async function connectPrinter(macAddress: string): Promise<BluetoothDeviceInfo> {
  if (Platform.OS === 'web') {
    throw new Error('Printer Bluetooth hanya tersedia di perangkat Android.');
  }
  const hasPermission = await requestBluetoothPermissions();
  if (!hasPermission) {
    throw new Error('Izin Bluetooth dan lokasi diperlukan untuk menghubungkan printer thermal.');
  }
  const ble = getBlePrinter();
  await validatePrinterBeforeConnect(ble, macAddress);
  await ble.init();
  const connected = await ble.connectPrinter(macAddress);
  if (!connected) {
    throw new Error('Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.');
  }
  return connected;
}

export async function scanBluetoothPrinters(): Promise<BluetoothDeviceInfo[]> {
  if (Platform.OS === 'web') {
    return [];
  }
  const hasPermission = await requestBluetoothPermissions();
  if (!hasPermission) {
    throw new Error(
      'Izin Bluetooth dan lokasi ditolak. Aktifkan izin di Pengaturan Android untuk memindai printer.'
    );
  }

  const nativeFilter = getNativeBluetoothFilter();
  if (nativeFilter) {
    try {
      const filtered = await nativeFilter.getPrinterDevices();
      return filtered.map((d) => ({
        device_name: d.device_name || 'Printer Thermal',
        inner_mac_address: d.inner_mac_address,
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg) {
        throw new Error(msg);
      }
      throw new Error(
        'Gagal memindai perangkat Bluetooth. Pastikan Bluetooth aktif dan izin lokasi diberikan.'
      );
    }
  }

  try {
    const ble = getBlePrinter();
    await ble.init();
    const list = await ble.getDeviceList();
    return list
      .filter((d) => isLikelyThermalPrinterName(d.device_name || ''))
      .map((d) => ({
        device_name: d.device_name || 'Printer Thermal',
        inner_mac_address: d.inner_mac_address,
      }));
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err ?? '');
    if (rawMsg.toLowerCase().includes('no device found')) {
      return [];
    }
    throw new Error(
      'Gagal memindai perangkat Bluetooth. Pastikan Bluetooth aktif dan izin lokasi diberikan.'
    );
  }
}

export const scanPrinters = scanBluetoothPrinters;

export async function testPrint(
  settings: StoreSettings
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Cetak Bluetooth hanya tersedia di perangkat Android.' };
  }
  if (!settings.printer_mac) {
    return {
      ok: false,
      message: 'Printer belum dipilih. Silakan pilih printer di Pengaturan Printer.',
    };
  }

  const hasPermission = await requestBluetoothPermissions();
  if (!hasPermission) {
    return {
      ok: false,
      message: 'Izin Bluetooth dan lokasi diperlukan untuk mencetak struk.',
    };
  }

  try {
    const ble = getBlePrinter();
    await validatePrinterBeforeConnect(ble, settings.printer_mac);
    await ble.init();
    await ble.connectPrinter(settings.printer_mac);

    const width = getCharWidth(settings.paper_size);
    const divider = '='.repeat(width);
    const sample = [
      ...wrapText(settings.store_name.toUpperCase(), width).map((l) => `<CB>${l}</CB>`),
      ...centerWrappedLines(`TES CETAK ${settings.paper_size}MM (${width} CHAR)`, width),
      divider,
      twoColumns('Koneksi Bluetooth:', 'OK', width),
      twoColumns('Logo Thermal:', `${getLogoThermalWidth(settings.paper_size)}px`, width),
      divider,
      ...centerWrappedLines('LaciLoka POS Offline', width),
      '',
    ].join('\n');

    await printBillSafely(ble, sample, { beep: false, cut: true, tailingLine: true });
    return { ok: true, message: 'Tes cetak berhasil dikirim ke printer.' };
  } catch (err) {
    const detail = err instanceof Error ? err.message : '';
    const isFriendlyIndonesian =
      detail.includes('bukan printer thermal') ||
      detail.includes('tidak merespons') ||
      detail.includes('Bluetooth belum aktif') ||
      detail.includes('tidak ditemukan');
    return {
      ok: false,
      message: isFriendlyIndonesian
        ? detail
        : 'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.',
    };
  }
}

export async function printReceipt(
  tx: TransactionDetail,
  settings: StoreSettings
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Cetak Bluetooth hanya tersedia di perangkat Android.' };
  }
  if (!settings.printer_mac) {
    return {
      ok: false,
      message: 'Printer belum dipilih. Silakan atur printer di Pengaturan Printer.',
    };
  }

  const hasPermission = await requestBluetoothPermissions();
  if (!hasPermission) {
    return {
      ok: false,
      message: 'Izin Bluetooth dan lokasi diperlukan untuk mencetak struk.',
    };
  }

  try {
    const ble = getBlePrinter();
    await validatePrinterBeforeConnect(ble, settings.printer_mac);
    await ble.init();
    await ble.connectPrinter(settings.printer_mac);

    await tryPrintStoreLogo(ble, settings);
    const receiptBody = formatThermalReceiptText(tx, settings);
    await printBillSafely(ble, receiptBody, { beep: false, cut: true, tailingLine: true });
    return { ok: true, message: 'Struk berhasil dicetak.' };
  } catch (err) {
    const detail = err instanceof Error ? err.message : '';
    const isFriendlyIndonesian =
      detail.includes('bukan printer thermal') ||
      detail.includes('tidak merespons') ||
      detail.includes('Bluetooth belum aktif') ||
      detail.includes('tidak ditemukan');
    return {
      ok: false,
      message: isFriendlyIndonesian
        ? detail
        : 'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.',
    };
  }
}
