import { beforeEach, describe, expect, it } from 'vitest';
import type { Product, ProductVariant } from '../types/models';
import { buildCartItemKey, useCartStore } from './useCartStore';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    category_id: 1,
    name: 'Minyak Goreng 1L',
    barcode: '8990001112223',
    image_path: null,
    unit_type: 'pcs',
    has_variants: 0,
    cost_price: 14000,
    sell_price: 18000,
    stock_qty: 5,
    min_stock: 2,
    track_stock: 1,
    is_active: 1,
    created_at: '2026-01-01 00:00:00',
    updated_at: '2026-01-01 00:00:00',
    ...overrides,
  };
}

function makeVariant(overrides: Partial<ProductVariant> = {}): ProductVariant {
  return {
    id: 10,
    product_id: 1,
    variant_name: 'Refill 2L',
    barcode: '8990001112224',
    cost_price: 27000,
    sell_price: 34000,
    stock_qty: 3,
    is_active: 1,
    created_at: '2026-01-01 00:00:00',
    ...overrides,
  };
}

describe('useCartStore', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it('adds items, increments quantity on repeat scan, and enforces available stock', () => {
    const product = makeProduct({ stock_qty: 2 });
    const store = useCartStore.getState();

    expect(store.addItem(product, undefined, 1, true)).toEqual({ ok: true });
    expect(useCartStore.getState().addItem(product, undefined, 1, true)).toEqual({ ok: true });
    expect(useCartStore.getState().items[0].qty).toBe(2);

    const overflow = useCartStore.getState().addItem(product, undefined, 1, true);
    expect(overflow.ok).toBe(false);
    expect(useCartStore.getState().items[0].qty).toBe(2);
  });

  it('rejects out-of-stock product when tracking stock, allows when tracking disabled', () => {
    const emptyProduct = makeProduct({ stock_qty: 0 });
    expect(useCartStore.getState().addItem(emptyProduct, undefined, 1, true).ok).toBe(false);
    expect(useCartStore.getState().addItem(emptyProduct, undefined, 1, false).ok).toBe(true);
  });

  it('clamps updateQty to available stock and removes item when qty <= 0', () => {
    const product = makeProduct({ stock_qty: 4 });
    useCartStore.getState().addItem(product, undefined, 1, true);
    const key = buildCartItemKey(product.id, null);

    useCartStore.getState().updateQty(key, 10, true);
    expect(useCartStore.getState().items[0].qty).toBe(4);

    useCartStore.getState().updateQty(key, 0, true);
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it('computes subtotal, PPN, total cost, and profit accurately with variants', () => {
    const product = makeProduct({ has_variants: 1 });
    const variant = makeVariant({ cost_price: 27000, sell_price: 34000, stock_qty: 5 });

    useCartStore.getState().addItem(product, variant, 2, true);
    const totalsNoTax = useCartStore.getState().getTotals(false, 11);
    expect(totalsNoTax).toEqual({
      subtotal: 68000,
      taxAmount: 0,
      totalAmount: 68000,
      totalCost: 54000,
      profitAmount: 14000,
    });

    const totalsWithTax = useCartStore.getState().getTotals(true, 11);
    expect(totalsWithTax).toEqual({
      subtotal: 68000,
      taxAmount: 7480,
      totalAmount: 75480,
      totalCost: 54000,
      profitAmount: 14000,
    });
  });
});
