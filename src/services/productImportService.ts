import { Platform } from 'react-native';
import * as XLSX from 'xlsx';
import { UNIT_DEFINITIONS } from '../constants/units';
import { getDb } from '../db/database';
import type { UnitType } from '../types/models';
import { getSqliteLocalTimestamp } from '../utils/date';
import { normalizeBarcode } from './barcodeService';

export interface ParsedImportRow {
  rowNumber: number;
  name: string;
  categoryName: string | null;
  unitType: UnitType;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  minStock: number;
  barcode: string | null;
}

export interface ImportRowError {
  rowNumber: number;
  name: string;
  reason: string;
}

export interface ImportPreviewResult {
  fileName: string;
  totalRows: number;
  validRows: ParsedImportRow[];
  errorRows: ImportRowError[];
  newCategories: string[];
}

export interface ImportCommitResult {
  importedCount: number;
  createdCategories: number;
}

export interface PickedImportFile {
  name: string;
  bytes: Uint8Array;
}

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_ROWS = 5000;

const VALID_UNIT_SET = new Set<string>(UNIT_DEFINITIONS.map((u) => u.value));

const TEMPLATE_HEADERS = [
  'nama',
  'kategori',
  'satuan',
  'harga_beli',
  'harga_jual',
  'stok',
  'stok_minimal',
  'barcode',
];

const TEMPLATE_EXAMPLES = [
  ['Minyak Goreng 1L', 'Sembako', 'pcs', 14500, 18000, 24, 5, '8991002101011'],
  ['Gula Pasir 1kg', 'Sembako', 'kg', 15000, 17500, 15, 3, '8991002101028'],
];

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getField(record: Record<string, unknown>, aliases: string[]): string {
  for (const key of aliases) {
    const val = record[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseIndonesianNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/^rp\s*/i, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  // Handle thousand separators like "18.000" or "18,000" vs decimal "1.5" / "1,5".
  let normalized = cleaned;
  if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  } else if (/^\d{1,3}(,\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    normalized = cleaned.replace(',', '.');
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function normalizeUnit(raw: string): UnitType {
  const lower = raw.trim().toLowerCase();
  if (VALID_UNIT_SET.has(lower)) {
    return lower as UnitType;
  }
  const aliasMap: Record<string, UnitType> = {
    buah: 'pcs',
    biji: 'pcs',
    bks: 'bungkus',
    btl: 'botol',
    gr: 'gram',
    g: 'gram',
    ltr: 'liter',
    l: 'liter',
    dus: 'box',
    kardus: 'box',
  };
  return aliasMap[lower] ?? 'pcs';
}

export function generateProductImportTemplateXlsx(): Uint8Array {
  const sheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_EXAMPLES]);
  sheet['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 8 },
    { wch: 12 },
    { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, 'Produk');
  const raw = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | Uint8Array;
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw);
}

export function generateProductImportTemplateCsv(): string {
  const lines = [
    TEMPLATE_HEADERS.join(','),
    ...TEMPLATE_EXAMPLES.map((row) =>
      row
        .map((cell) => {
          const text = String(cell);
          return text.includes(',') || text.includes('"')
            ? `"${text.replace(/"/g, '""')}"`
            : text;
        })
        .join(',')
    ),
  ];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    result += chars[(triple >> 18) & 63];
    result += chars[(triple >> 12) & 63];
    result += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    result += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return result;
}

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(128);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((clean.length * 3) / 4 - pad);
  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (lookup[clean.charCodeAt(i)] << 18) |
      (lookup[clean.charCodeAt(i + 1)] << 12) |
      (lookup[clean.charCodeAt(i + 2)] << 6) |
      lookup[clean.charCodeAt(i + 3)];
    out[outIdx++] = (n >> 16) & 255;
    if (outIdx < out.length) out[outIdx++] = (n >> 8) & 255;
    if (outIdx < out.length) out[outIdx++] = n & 255;
  }
  return out;
}

export function parseProductImportBytes(
  bytes: Uint8Array,
  fileName: string
): ImportPreviewResult {
  if (bytes.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran file terlalu besar. Maksimal 10 MB.');
  }

  // Bound parsed rows to prevent OOM from sparse/crafted spreadsheets on low-RAM devices
  const workbook = XLSX.read(bytes, { type: 'array', sheetRows: MAX_IMPORT_ROWS + 2 });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { fileName, totalRows: 0, validRows: [], errorRows: [], newCategories: [] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Jumlah baris melebihi batas maksimal (${MAX_IMPORT_ROWS} baris per impor).`);
  }

  const db = getDb();
  const existingBarcodes = new Set<string>();
  const productBarcodes = db.getAllSync<{ barcode: string | null }>(
    'SELECT barcode FROM products WHERE is_active = 1 AND barcode IS NOT NULL'
  );
  for (const row of productBarcodes) {
    if (row.barcode) existingBarcodes.add(row.barcode.trim().toLowerCase());
  }
  const variantBarcodes = db.getAllSync<{ barcode: string | null }>(
    'SELECT barcode FROM product_variants WHERE is_active = 1 AND barcode IS NOT NULL'
  );
  for (const row of variantBarcodes) {
    if (row.barcode) existingBarcodes.add(row.barcode.trim().toLowerCase());
  }

  const existingCategoryNames = new Set<string>(
    db
      .getAllSync<{ name: string }>('SELECT name FROM categories')
      .map((c) => c.name.trim().toLowerCase())
  );

  const seenFileBarcodes = new Set<string>();
  const newCategoryMap = new Map<string, string>();
  const validRows: ParsedImportRow[] = [];
  const errorRows: ImportRowError[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rowNumber = i + 2; // Row 1 is header
    const normalizedRecord: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawRows[i])) {
      normalizedRecord[normalizeHeaderKey(k)] = v;
    }

    const name = getField(normalizedRecord, ['nama', 'nama_produk', 'produk', 'name', 'product']);
    const categoryRaw = getField(normalizedRecord, ['kategori', 'category']);
    const unitRaw = getField(normalizedRecord, ['satuan', 'unit', 'unit_type']);
    const costRaw = getField(normalizedRecord, ['harga_beli', 'modal', 'hpp', 'cost_price', 'cost']);
    const sellRaw = getField(normalizedRecord, ['harga_jual', 'harga', 'sell_price', 'price']);
    const stockRaw = getField(normalizedRecord, ['stok', 'stock', 'stock_qty', 'qty']);
    const minStockRaw = getField(normalizedRecord, ['stok_minimal', 'min_stok', 'min_stock', 'min_stock_alert']);
    const barcodeRaw = getField(normalizedRecord, ['barcode', 'kode_barcode', 'ean']);

    // Skip completely blank trailing rows.
    if (!name && !sellRaw && !costRaw && !barcodeRaw && !categoryRaw) {
      continue;
    }

    if (!name) {
      errorRows.push({ rowNumber, name: '(Tanpa nama)', reason: 'Nama produk wajib diisi.' });
      continue;
    }

    const parsedSell = sellRaw ? parseIndonesianNumber(sellRaw) : null;
    if (parsedSell === null || parsedSell < 0) {
      errorRows.push({ rowNumber, name, reason: 'Harga jual wajib berupa angka valid (>= 0).' });
      continue;
    }

    const parsedCost = costRaw ? parseIndonesianNumber(costRaw) : 0;
    if (parsedCost === null || parsedCost < 0) {
      errorRows.push({ rowNumber, name, reason: 'Harga beli harus berupa angka valid (>= 0).' });
      continue;
    }

    const parsedStock = stockRaw ? parseIndonesianNumber(stockRaw) : 0;
    if (parsedStock === null || parsedStock < 0) {
      errorRows.push({ rowNumber, name, reason: 'Stok harus berupa angka valid (>= 0).' });
      continue;
    }

    const parsedMinStock = minStockRaw ? parseIndonesianNumber(minStockRaw) : 5;
    if (parsedMinStock === null || parsedMinStock < 0) {
      errorRows.push({ rowNumber, name, reason: 'Stok minimal harus berupa angka valid (>= 0).' });
      continue;
    }

    const barcode = barcodeRaw ? normalizeBarcode(barcodeRaw) : null;
    if (barcode) {
      const barcodeKey = barcode.toLowerCase();
      if (existingBarcodes.has(barcodeKey)) {
        errorRows.push({
          rowNumber,
          name,
          reason: `Barcode "${barcode}" sudah terdaftar di produk lain.`,
        });
        continue;
      }
      if (seenFileBarcodes.has(barcodeKey)) {
        errorRows.push({
          rowNumber,
          name,
          reason: `Barcode "${barcode}" duplikat di dalam file.`,
        });
        continue;
      }
      seenFileBarcodes.add(barcodeKey);
    }

    const categoryName = categoryRaw ? categoryRaw.trim() : null;
    if (categoryName) {
      const catKey = categoryName.toLowerCase();
      if (!existingCategoryNames.has(catKey) && !newCategoryMap.has(catKey)) {
        newCategoryMap.set(catKey, categoryName);
      }
    }

    validRows.push({
      rowNumber,
      name,
      categoryName,
      unitType: normalizeUnit(unitRaw),
      costPrice: Math.round(parsedCost),
      sellPrice: Math.round(parsedSell),
      stockQty: Math.round(parsedStock * 1000) / 1000,
      minStock: Math.round(parsedMinStock * 1000) / 1000,
      barcode: barcode || null,
    });
  }

  return {
    fileName,
    totalRows: validRows.length + errorRows.length,
    validRows,
    errorRows,
    newCategories: Array.from(newCategoryMap.values()),
  };
}

export function commitProductImport(validRows: ParsedImportRow[]): ImportCommitResult {
  if (validRows.length === 0) {
    return { importedCount: 0, createdCategories: 0 };
  }

  const db = getDb();
  const now = getSqliteLocalTimestamp();
  let createdCategories = 0;

  db.withTransactionSync(() => {
    const categoryIdMap = new Map<string, number>();
    const existingCats = db.getAllSync<{ id: number; name: string }>(
      'SELECT id, name FROM categories'
    );
    for (const c of existingCats) {
      categoryIdMap.set(c.name.trim().toLowerCase(), c.id);
    }

    let nextSortOrder = existingCats.length;

    for (const row of validRows) {
      let categoryId: number | null = null;
      if (row.categoryName) {
        const key = row.categoryName.trim().toLowerCase();
        const found = categoryIdMap.get(key);
        if (found !== undefined) {
          categoryId = found;
        } else {
          nextSortOrder += 1;
          const catRes = db.runSync(
            'INSERT INTO categories (name, sort_order, created_at) VALUES (?, ?, ?)',
            [row.categoryName.trim(), nextSortOrder, now]
          );
          categoryId = catRes.lastInsertRowId;
          categoryIdMap.set(key, categoryId);
          createdCategories += 1;
        }
      }

      db.runSync(
        `INSERT INTO products (
           category_id, name, barcode, image_path, unit_type, unit_pack_qty,
           cost_price, sell_price, track_stock, stock_qty,
           min_stock, has_variants, is_active, created_at, updated_at
         ) VALUES (?, ?, ?, NULL, ?, 1, ?, ?, 1, ?, ?, 0, 1, ?, ?)`,
        [
          categoryId,
          row.name,
          row.barcode,
          row.unitType,
          row.costPrice,
          row.sellPrice,
          row.stockQty,
          row.minStock,
          now,
          now,
        ]
      );
    }
  });

  return { importedCount: validRows.length, createdCategories };
}

export async function exportProductImportTemplate(format: 'xlsx' | 'csv'): Promise<void> {
  const fileName =
    format === 'xlsx' ? 'Template_Produk_LaciLoka.xlsx' : 'Template_Produk_LaciLoka.csv';

  if (Platform.OS === 'web') {
    const blob =
      format === 'xlsx'
        ? new Blob([generateProductImportTemplateXlsx().buffer as ArrayBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          })
        : new Blob([generateProductImportTemplateCsv()], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return;
  }

  const FileSystem = require('expo-file-system/legacy') as {
    cacheDirectory: string | null;
    documentDirectory: string | null;
    writeAsStringAsync: (
      uri: string,
      content: string,
      options?: { encoding?: string }
    ) => Promise<void>;
  };
  const Sharing = require('expo-sharing') as {
    isAvailableAsync: () => Promise<boolean>;
    shareAsync: (uri: string, options?: { mimeType?: string; dialogTitle?: string }) => Promise<void>;
  };

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
  const targetUri = `${baseDir}${fileName}`;

  if (format === 'xlsx') {
    const b64 = bytesToBase64(generateProductImportTemplateXlsx());
    await FileSystem.writeAsStringAsync(targetUri, b64, { encoding: 'base64' });
  } else {
    await FileSystem.writeAsStringAsync(targetUri, generateProductImportTemplateCsv(), {
      encoding: 'utf8',
    });
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(targetUri, {
      mimeType:
        format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : 'text/csv',
      dialogTitle: `Simpan ${fileName}`,
    });
  }
}

export async function pickProductImportFile(): Promise<PickedImportFile | null> {
  if (Platform.OS === 'web') {
    return await new Promise<PickedImportFile | null>((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        if (file.size > MAX_IMPORT_FILE_BYTES) {
          reject(new Error('Ukuran file terlalu besar. Maksimal 10 MB.'));
          return;
        }
        const buf = await file.arrayBuffer();
        resolve({ name: file.name, bytes: new Uint8Array(buf) });
      };
      input.oncancel = () => resolve(null);
      input.click();
    });
  }

  const DocumentPicker = require('expo-document-picker') as {
    getDocumentAsync: (opts?: {
      type?: string | string[];
      copyToCacheDirectory?: boolean;
    }) => Promise<{
      canceled: boolean;
      assets?: Array<{ uri: string; name?: string; size?: number }>;
    }>;
  };
  const FileSystem = require('expo-file-system/legacy') as {
    readAsStringAsync: (uri: string, options?: { encoding?: string }) => Promise<string>;
    getInfoAsync?: (uri: string) => Promise<{ exists: boolean; size?: number }>;
  };

  const picked = await DocumentPicker.getDocumentAsync({
    type: [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'text/csv',
      'text/comma-separated-values',
      '*/*',
    ],
    copyToCacheDirectory: true,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return null;
  }

  const asset = picked.assets[0];
  let fileSize = typeof asset.size === 'number' ? asset.size : undefined;
  if (fileSize === undefined && FileSystem.getInfoAsync) {
    try {
      const info = await FileSystem.getInfoAsync(asset.uri);
      if (info.exists && typeof info.size === 'number') {
        fileSize = info.size;
      }
    } catch {
      // Fallback to post-read byteLength validation
    }
  }
  if (fileSize !== undefined && fileSize > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran file terlalu besar. Maksimal 10 MB.');
  }

  const base64Content = await FileSystem.readAsStringAsync(asset.uri, { encoding: 'base64' });
  const bytes = base64ToBytes(base64Content);
  if (bytes.byteLength > MAX_IMPORT_FILE_BYTES) {
    throw new Error('Ukuran file terlalu besar. Maksimal 10 MB.');
  }
  return {
    name: asset.name ?? 'produk.xlsx',
    bytes,
  };
}
