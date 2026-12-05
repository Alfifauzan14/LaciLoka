import type { Category, Product, ProductInput, ProductVariant } from '../../types/models';
import { getSqliteLocalTimestamp } from '../../utils/date';
import { getDb } from '../database';

export interface ProductQueryOptions {
  categoryId?: number | null;
  search?: string;
  lowStockOnly?: boolean;
  includeInactive?: boolean;
}

export interface ProductWithSummary extends Product {
  variant_count: number;
  min_variant_price: number | null;
  max_variant_price: number | null;
  total_variant_stock: number;
  min_variant_stock: number | null;
}

const DUPLICATE_BARCODE_ERROR = 'Kode barcode sudah digunakan produk lain.';

function normalizePackQty(raw: number | null | undefined): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 1000) / 1000 : 1;
}

export function findActiveProductByName(
  name: string,
  excludeProductId?: number
): Product | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;

  const db = getDb();
  const activeProducts = db.getAllSync<Product>('SELECT * FROM products WHERE is_active = 1');
  for (const product of activeProducts) {
    if (excludeProductId !== undefined && product.id === excludeProductId) {
      continue;
    }
    if (product.name.trim().toLowerCase() === needle) {
      return {
        ...product,
        unit_pack_qty: normalizePackQty(product.unit_pack_qty),
      };
    }
  }
  return null;
}

function assertProductValid(input: ProductInput, excludeProductId?: number): void {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Nama produk wajib diisi.');
  }

  const duplicateProduct = findActiveProductByName(trimmedName, excludeProductId);
  if (duplicateProduct) {
    throw new Error(
      `Produk "${duplicateProduct.name}" sudah ada. Gunakan nama lain atau tambahkan sebagai varian.`
    );
  }

  if (input.has_variants === 1 && input.variants) {
    const seenVariantNames = new Set<string>();
    for (const variant of input.variants) {
      if ((variant.is_active ?? 1) !== 1) continue;
      const trimmedVariant = variant.variant_name.trim();
      if (!trimmedVariant) {
        throw new Error('Nama varian wajib diisi.');
      }
      const key = trimmedVariant.toLowerCase();
      if (seenVariantNames.has(key)) {
        throw new Error(`Nama varian "${trimmedVariant}" duplikat di produk ini.`);
      }
      seenVariantNames.add(key);
    }
  }
}

function roundStock(qty: number): number {
  return Math.round(qty * 1000) / 1000;
}

function getVariantsForProduct(productId: number, includeInactive = false): ProductVariant[] {
  const db = getDb();
  const sql = includeInactive
    ? 'SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC'
    : 'SELECT * FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY id ASC';
  return db.getAllSync<ProductVariant>(sql, [productId]);
}

function attachSummary(product: Product): ProductWithSummary {
  const unitPackQty = normalizePackQty(product.unit_pack_qty);
  if (product.has_variants === 1) {
    const variants = getVariantsForProduct(product.id, false);
    const prices = variants.map((v) => v.sell_price);
    const stocks = variants.map((v) => v.stock_qty);
    return {
      ...product,
      unit_pack_qty: unitPackQty,
      variants,
      variant_count: variants.length,
      min_variant_price: prices.length > 0 ? Math.min(...prices) : null,
      max_variant_price: prices.length > 0 ? Math.max(...prices) : null,
      total_variant_stock: roundStock(stocks.reduce((sum, s) => sum + s, 0)),
      min_variant_stock: stocks.length > 0 ? Math.min(...stocks) : null,
    };
  }

  return {
    ...product,
    unit_pack_qty: unitPackQty,
    variant_count: 0,
    min_variant_price: null,
    max_variant_price: null,
    total_variant_stock: roundStock(product.stock_qty),
    min_variant_stock: null,
  };
}

function assertBarcodesUnique(input: ProductInput, excludeProductId?: number): void {
  const db = getDb();
  const seen = new Set<string>();
  const seenVariantBarcodes = new Set<string>();
  const barcodesToCheck: string[] = [];

  const mainBarcode = input.barcode?.trim() || '';
  if (mainBarcode) {
    seen.add(mainBarcode);
    barcodesToCheck.push(mainBarcode);
  }

  if (input.has_variants === 1 && input.variants) {
    for (const variant of input.variants) {
      if ((variant.is_active ?? 1) !== 1) continue;
      const vBarcode = variant.barcode?.trim() || '';
      if (!vBarcode) continue;
      if (seenVariantBarcodes.has(vBarcode)) {
        throw new Error(`Barcode "${vBarcode}" duplikat antar varian.`);
      }
      if (seen.has(vBarcode)) {
        throw new Error(`Barcode "${vBarcode}" duplikat antar varian.`);
      }
      seenVariantBarcodes.add(vBarcode);
      seen.add(vBarcode);
      barcodesToCheck.push(vBarcode);
    }
  }

  for (const code of barcodesToCheck) {
    const matchingProducts = db.getAllSync<{ id: number }>(
      'SELECT id FROM products WHERE is_active = 1 AND barcode = ?',
      [code]
    );
    for (const mp of matchingProducts) {
      if (excludeProductId === undefined || mp.id !== excludeProductId) {
        throw new Error(DUPLICATE_BARCODE_ERROR);
      }
    }

    const matchingVariants = db.getAllSync<{ id: number; product_id: number }>(
      'SELECT id, product_id FROM product_variants WHERE is_active = 1 AND barcode = ?',
      [code]
    );
    for (const mv of matchingVariants) {
      if (excludeProductId !== undefined && mv.product_id === excludeProductId) {
        continue;
      }
      const parent = db.getFirstSync<{ is_active: number }>(
        'SELECT is_active FROM products WHERE id = ?',
        [mv.product_id]
      );
      if (parent && parent.is_active === 1) {
        throw new Error(DUPLICATE_BARCODE_ERROR);
      }
    }
  }
}

export function getCategories(): Category[] {
  const db = getDb();
  return db.getAllSync<Category>('SELECT * FROM categories ORDER BY sort_order ASC, name ASC');
}

export function createCategory(name: string): Category {
  const db = getDb();
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Nama kategori wajib diisi.');
  }

  const needle = trimmed.toLowerCase();
  const existing = db
    .getAllSync<Category>('SELECT * FROM categories')
    .find((c) => c.name.trim().toLowerCase() === needle);
  if (existing) {
    throw new Error(`Kategori "${existing.name}" sudah ada.`);
  }

  const maxRow = db.getFirstSync<{ max_order: number | null }>(
    'SELECT MAX(sort_order) AS max_order FROM categories'
  );
  const nextOrder = (maxRow?.max_order ?? 0) + 1;
  const res = db.runSync(
    'INSERT INTO categories (name, sort_order, created_at) VALUES (?, ?, ?)',
    [trimmed, nextOrder, getSqliteLocalTimestamp()]
  );
  const created = db.getFirstSync<Category>('SELECT * FROM categories WHERE id = ?', [
    res.lastInsertRowId,
  ]);
  if (!created) {
    throw new Error('Gagal membuat kategori.');
  }
  return created;
}

export function updateCategory(id: number, name: string): void {
  const db = getDb();
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Nama kategori wajib diisi.');
  }
  const needle = trimmed.toLowerCase();
  const existing = db
    .getAllSync<Category>('SELECT * FROM categories')
    .find((c) => c.id !== id && c.name.trim().toLowerCase() === needle);
  if (existing) {
    throw new Error(`Kategori "${existing.name}" sudah ada.`);
  }
  db.runSync('UPDATE categories SET name = ? WHERE id = ?', [trimmed, id]);
}

export function deleteCategory(id: number): void {
  const db = getDb();
  db.runSync('DELETE FROM categories WHERE id = ?', [id]);
}

export function getProducts(opts: ProductQueryOptions = {}): ProductWithSummary[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number | null)[] = [];

  if (!opts.includeInactive) {
    conditions.push('p.is_active = 1');
  }
  if (opts.categoryId !== undefined && opts.categoryId !== null) {
    conditions.push('p.category_id = ?');
    params.push(opts.categoryId);
  }
  if (opts.lowStockOnly) {
    conditions.push('p.track_stock = 1');
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.getAllSync<Product>(
    `SELECT p.*, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     ${whereSql}
     ORDER BY p.name ASC`,
    params
  );

  let enriched = rows.map(attachSummary);

  if (opts.lowStockOnly) {
    enriched = enriched.filter((p) => {
      if (p.track_stock !== 1) return false;
      if (p.has_variants === 1) {
        const activeVariants = p.variants ?? [];
        return activeVariants.some((v) => v.stock_qty <= p.min_stock);
      }
      return p.stock_qty <= p.min_stock;
    });
  }

  if (opts.search && opts.search.trim().length > 0) {
    const needle = opts.search.trim().toLowerCase();
    enriched = enriched.filter((p) => {
      if (p.name.toLowerCase().includes(needle)) return true;
      if (p.barcode && p.barcode.toLowerCase().includes(needle)) return true;
      if (
        p.variants &&
        p.variants.some((v) => v.barcode && v.barcode.toLowerCase().includes(needle))
      ) {
        return true;
      }
      return false;
    });
  }

  return enriched;
}

export function getProductById(id: number): ProductWithSummary | null {
  const db = getDb();
  const product = db.getFirstSync<Product>(
    `SELECT p.*, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     WHERE p.id = ?`,
    [id]
  );
  if (!product) return null;

  return attachSummary(product);
}

export function getProductByBarcode(
  barcode: string
): { product: ProductWithSummary; variant?: ProductVariant } | null {
  const clean = barcode.trim();
  if (!clean) return null;

  const db = getDb();

  // Match variant barcode first, then fall back to product barcode.
  const variant = db.getFirstSync<ProductVariant>(
    'SELECT * FROM product_variants WHERE barcode = ? AND is_active = 1 LIMIT 1',
    [clean]
  );
  if (variant) {
    const parent = db.getFirstSync<Product>(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = ? AND p.is_active = 1
       LIMIT 1`,
      [variant.product_id]
    );
    if (parent) {
      return {
        product: attachSummary(parent),
        variant,
      };
    }
  }

  const product = db.getFirstSync<Product>(
    `SELECT p.*, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     WHERE p.barcode = ? AND p.is_active = 1
     LIMIT 1`,
    [clean]
  );
  if (!product) return null;

  return { product: attachSummary(product) };
}

export function createProduct(input: ProductInput): ProductWithSummary {
  assertProductValid(input);
  assertBarcodesUnique(input);

  const db = getDb();
  const now = getSqliteLocalTimestamp();
  const unitPackQty = normalizePackQty(input.unit_pack_qty);
  let newId = 0;

  db.withTransactionSync(() => {
    const res = db.runSync(
      `INSERT INTO products (
         category_id, name, barcode, image_path, unit_type, unit_pack_qty,
         cost_price, sell_price, track_stock, stock_qty, min_stock,
         has_variants, is_active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        input.category_id ?? null,
        input.name.trim(),
        input.barcode?.trim() || null,
        input.image_path ?? null,
        input.unit_type,
        unitPackQty,
        Math.round(input.cost_price),
        Math.round(input.sell_price),
        input.track_stock,
        input.stock_qty,
        input.min_stock,
        input.has_variants,
        now,
        now,
      ]
    );
    newId = res.lastInsertRowId;

    if (input.has_variants === 1 && input.variants && input.variants.length > 0) {
      for (const variant of input.variants) {
        db.runSync(
          `INSERT INTO product_variants (
             product_id, variant_name, barcode, cost_price, sell_price, stock_qty, is_active, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newId,
            variant.variant_name.trim(),
            variant.barcode?.trim() || null,
            Math.round(variant.cost_price),
            Math.round(variant.sell_price),
            variant.stock_qty,
            variant.is_active ?? 1,
            now,
          ]
        );
      }
    }
  });

  const created = getProductById(newId);
  if (!created) {
    throw new Error('Gagal menyimpan produk.');
  }
  return created;
}

export function updateProduct(id: number, input: ProductInput): ProductWithSummary {
  assertProductValid(input, id);
  assertBarcodesUnique(input, id);

  const db = getDb();
  const now = getSqliteLocalTimestamp();
  const unitPackQty = normalizePackQty(input.unit_pack_qty);

  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE products SET
         category_id = ?, name = ?, barcode = ?, image_path = ?, unit_type = ?, unit_pack_qty = ?,
         cost_price = ?, sell_price = ?, track_stock = ?, stock_qty = ?, min_stock = ?,
         has_variants = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.category_id ?? null,
        input.name.trim(),
        input.barcode?.trim() || null,
        input.image_path ?? null,
        input.unit_type,
        unitPackQty,
        Math.round(input.cost_price),
        Math.round(input.sell_price),
        input.track_stock,
        input.stock_qty,
        input.min_stock,
        input.has_variants,
        now,
        id,
      ]
    );

    if (input.has_variants === 0) {
      db.runSync('UPDATE product_variants SET is_active = 0 WHERE product_id = ?', [id]);
      return;
    }

    const incoming = input.variants ?? [];
    const existing = getVariantsForProduct(id, true);
    const keptIds = new Set(
      incoming.map((v) => v.id).filter((vid): vid is number => vid !== undefined)
    );

    for (const oldVariant of existing) {
      if (!keptIds.has(oldVariant.id)) {
        db.runSync('UPDATE product_variants SET is_active = 0 WHERE id = ?', [oldVariant.id]);
      }
    }

    for (const variant of incoming) {
      if (variant.id !== undefined) {
        db.runSync(
          `UPDATE product_variants SET
             variant_name = ?, barcode = ?, cost_price = ?, sell_price = ?, stock_qty = ?, is_active = ?
           WHERE id = ? AND product_id = ?`,
          [
            variant.variant_name.trim(),
            variant.barcode?.trim() || null,
            Math.round(variant.cost_price),
            Math.round(variant.sell_price),
            variant.stock_qty,
            variant.is_active ?? 1,
            variant.id,
            id,
          ]
        );
      } else {
        db.runSync(
          `INSERT INTO product_variants (
             product_id, variant_name, barcode, cost_price, sell_price, stock_qty, is_active, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            variant.variant_name.trim(),
            variant.barcode?.trim() || null,
            Math.round(variant.cost_price),
            Math.round(variant.sell_price),
            variant.stock_qty,
            variant.is_active ?? 1,
            now,
          ]
        );
      }
    }
  });

  const updated = getProductById(id);
  if (!updated) {
    throw new Error('Produk tidak ditemukan.');
  }
  return updated;
}

export function deleteProduct(id: number): void {
  const db = getDb();
  db.runSync('UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?', [
    getSqliteLocalTimestamp(),
    id,
  ]);
}
