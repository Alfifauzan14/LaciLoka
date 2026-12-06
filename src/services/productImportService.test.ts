import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../db/database', async () => {
  return await import('../db/database.web');
});

import { resetDatabaseInstance } from '../db/database';
import { initDatabase, resetMigrationState } from '../db/migrations';
import { createProduct, getCategories, getProducts } from '../db/repositories/productRepo';
import {
  commitProductImport,
  generateProductImportTemplateCsv,
  generateProductImportTemplateXlsx,
  parseProductImportBytes,
} from './productImportService';

describe('productImportService (.xlsx & .csv)', () => {
  beforeEach(() => {
    resetDatabaseInstance();
    resetMigrationState();
    initDatabase();
  });

  it('parses generated .xlsx template and commits products + new categories atomically', () => {
    const xlsxBytes = generateProductImportTemplateXlsx();
    const preview = parseProductImportBytes(xlsxBytes, 'Template_Produk_LaciLoka.xlsx');

    expect(preview.errorRows).toHaveLength(0);
    expect(preview.validRows).toHaveLength(2);
    expect(preview.validRows[0].name).toBe('Minyak Goreng 1L');
    expect(preview.validRows[0].sellPrice).toBe(18000);
    expect(preview.validRows[1].unitType).toBe('kg');

    const result = commitProductImport(preview.validRows);
    expect(result.importedCount).toBe(2);

    const allProducts = getProducts();
    expect(allProducts.some((p) => p.name === 'Minyak Goreng 1L')).toBe(true);
    expect(allProducts.some((p) => p.name === 'Gula Pasir 1kg')).toBe(true);
    expect(getCategories().some((c) => c.name === 'Sembako')).toBe(true);
  });

  it('parses generated .csv template cleanly', () => {
    const csv = generateProductImportTemplateCsv();
    const bytes = new TextEncoder().encode(csv);
    const preview = parseProductImportBytes(bytes, 'template.csv');

    expect(preview.errorRows).toHaveLength(0);
    expect(preview.validRows).toHaveLength(2);
    expect(preview.validRows[0].barcode).toBe('8991002101011');
  });

  it('flags missing names, invalid prices, and duplicate barcodes without aborting valid rows', () => {
    createProduct({
      category_id: null,
      name: 'Produk Lama',
      barcode: '8990000000001',
      image_path: null,
      unit_type: 'pcs',
      cost_price: 5000,
      sell_price: 7000,
      stock_qty: 10,
      min_stock: 2,
      track_stock: 1,
      has_variants: 0,
    });

    const csv = [
      'nama,kategori,satuan,harga_beli,harga_jual,stok,barcode',
      'Kopi Sachet,Minuman,sachet,1500,2500,50,8990000000002',
      ',Minuman,pcs,1000,2000,10,',
      'Barang Error Harga,Umum,pcs,1000,bukan-angka,5,',
      'Barcode Bentrok DB,Umum,pcs,1000,3000,5,8990000000001',
      'Barcode Duplikat File,Minuman,pcs,1000,3000,5,8990000000002',
    ].join('\n');

    const preview = parseProductImportBytes(new TextEncoder().encode(csv), 'uji.csv');
    expect(preview.validRows).toHaveLength(1);
    expect(preview.validRows[0].name).toBe('Kopi Sachet');
    expect(preview.errorRows).toHaveLength(4);
    expect(preview.errorRows.map((e) => e.rowNumber)).toEqual([3, 4, 5, 6]);
  });
});
