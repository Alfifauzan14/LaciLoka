import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../database', async () => {
  return await import('../database.web');
});

import type { CreateTransactionInput, ProductInput } from '../../types/models';
import { getDb, resetDatabaseInstance } from '../database';
import { initDatabase, resetMigrationState } from '../migrations';
import { createProduct, getProductById } from './productRepo';
import {
  createTransaction,
  getTransactionDetail,
  settleOpenTransaction,
  voidTransaction,
} from './transactionRepo';

function baseProduct(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    category_id: null,
    name: 'Produk Uji',
    barcode: null,
    image_path: null,
    unit_type: 'pcs',
    cost_price: 5000,
    sell_price: 8000,
    track_stock: 1,
    stock_qty: 10,
    min_stock: 2,
    has_variants: 0,
    ...overrides,
  };
}

function baseTx(overrides: Partial<CreateTransactionInput> = {}): CreateTransactionInput {
  return {
    customer_id: null,
    table_no: null,
    items: [],
    subtotal: 0,
    discount_type: 'NONE',
    discount_value: 0,
    discount_amount: 0,
    tax_rate: 0,
    tax_amount: 0,
    total_amount: 0,
    total_cost: 0,
    profit_amount: 0,
    payment_method: 'CASH',
    payment_note: null,
    paid_amount: 0,
    change_amount: 0,
    status: 'PAID',
    ...overrides,
  };
}

describe('transactionRepo money and stock invariants', () => {
  beforeEach(() => {
    resetDatabaseInstance();
    resetMigrationState();
    initDatabase();
    getDb().runSync("UPDATE store_settings SET license_status = 'ACTIVE' WHERE id = 1");
  });

  it('deducts stock on PAID transaction, computes profit, and restores stock on VOID', () => {
    const product = createProduct(
      baseProduct({
        name: 'Beras 5kg',
        cost_price: 60000,
        sell_price: 72000,
        stock_qty: 10,
      })
    );

    const tx = createTransaction(
      baseTx({
        subtotal: 144000,
        total_amount: 144000,
        total_cost: 120000,
        profit_amount: 24000,
        paid_amount: 150000,
        change_amount: 6000,
        items: [
          {
            product_id: product.id,
            variant_id: null,
            product_name: 'Beras 5kg',
            variant_name: null,
            unit_type: 'pcs',
            qty: 2,
            unit_cost: 60000,
            unit_price: 72000,
            subtotal: 144000,
            total_cost: 120000,
          },
        ],
      }),
      true
    );

    expect(tx.profit_amount).toBe(24000);
    expect(tx.change_amount).toBe(6000);
    expect(getProductById(product.id)?.stock_qty).toBe(8);

    voidTransaction(tx.id, true);
    expect(getTransactionDetail(tx.id)?.status).toBe('VOID');
    expect(getProductById(product.id)?.stock_qty).toBe(10);
  });

  it('settles OPEN bill to PAID without double-deducting stock', () => {
    const product = createProduct(
      baseProduct({
        name: 'Kopi Susu',
        unit_type: 'gelas',
        cost_price: 7000,
        sell_price: 15000,
        stock_qty: 5,
      })
    );

    const openTx = createTransaction(
      baseTx({
        table_no: 'Meja 3',
        subtotal: 30000,
        total_amount: 30000,
        total_cost: 14000,
        profit_amount: 16000,
        status: 'OPEN',
        items: [
          {
            product_id: product.id,
            variant_id: null,
            product_name: 'Kopi Susu',
            variant_name: null,
            unit_type: 'gelas',
            qty: 2,
            unit_cost: 7000,
            unit_price: 15000,
            subtotal: 30000,
            total_cost: 14000,
          },
        ],
      }),
      true
    );

    expect(openTx.status).toBe('OPEN');
    expect(getProductById(product.id)?.stock_qty).toBe(3);

    const settled = settleOpenTransaction(openTx.id, {
      payment_method: 'QRIS',
      payment_note: 'QRIS lunas',
      paid_amount: 30000,
      change_amount: 0,
    });

    expect(settled.status).toBe('PAID');
    expect(settled.payment_method).toBe('QRIS');
    expect(getProductById(product.id)?.stock_qty).toBe(3);
  });

  it('blocks the 11th non-void transaction in TRIAL mode', () => {
    getDb().runSync("UPDATE store_settings SET license_status = 'TRIAL' WHERE id = 1");
    const product = createProduct(
      baseProduct({
        name: 'Teh Botol',
        cost_price: 3000,
        sell_price: 5000,
        stock_qty: 50,
      })
    );

    const makeInput = () =>
      baseTx({
        subtotal: 5000,
        total_amount: 5000,
        total_cost: 3000,
        profit_amount: 2000,
        paid_amount: 5000,
        items: [
          {
            product_id: product.id,
            variant_id: null,
            product_name: 'Teh Botol',
            variant_name: null,
            unit_type: 'pcs',
            qty: 1,
            unit_cost: 3000,
            unit_price: 5000,
            subtotal: 5000,
            total_cost: 3000,
          },
        ],
      });

    for (let i = 0; i < 10; i++) {
      createTransaction(makeInput(), true);
    }

    expect(() => createTransaction(makeInput(), true)).toThrow(/Batas 10 transaksi trial/);
  });
});
