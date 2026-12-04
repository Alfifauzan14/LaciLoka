import { create } from 'zustand';
import type {
  CartItem,
  Customer,
  DiscountType,
  Product,
  ProductVariant,
} from '../types/models';
import {
  calculateFixedDiscount,
  calculateItemCost,
  calculateItemSubtotal,
  calculatePercentDiscount,
  calculatePpn,
} from '../utils/currency';

export interface CartTotals {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  totalCost: number;
  profitAmount: number;
}

export interface AddCartItemResult {
  ok: boolean;
  error?: string;
}

interface CartState {
  items: CartItem[];
  discountType: DiscountType;
  discountValue: number;
  selectedCustomer: Customer | null;
  tableNo: string;
  addItem: (
    product: Product,
    variant?: ProductVariant,
    qty?: number,
    shouldTrackStock?: boolean
  ) => AddCartItemResult;
  updateQty: (key: string, qty: number, shouldTrackStock?: boolean) => void;
  removeItem: (key: string) => void;
  removeProductItems: (productId: number) => void;
  syncProductInCart: (product: Product, variants?: ProductVariant[]) => void;
  setDiscount: (type: DiscountType, value: number) => void;
  setCustomer: (customer: Customer | null) => void;
  setTableNo: (tableNo: string) => void;
  clearCart: () => void;
  getTotals: (ppnEnabled: boolean, ppnRate: number) => CartTotals;
}

function normalizeQty(qty: number): number {
  if (!Number.isFinite(qty)) return 0;
  return Math.round(qty * 1000) / 1000;
}

export function buildCartItemKey(productId: number, variantId: number | null): string {
  return `${productId}:${variantId ?? 'base'}`;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  discountType: 'NONE',
  discountValue: 0,
  selectedCustomer: null,
  tableNo: '',

  addItem: (product, variant, qty = 1, shouldTrackStock = true) => {
    const safeQty = normalizeQty(qty);
    if (safeQty <= 0) {
      return { ok: false, error: 'Jumlah item harus lebih dari 0.' };
    }

    const variantId = variant ? variant.id : null;
    const key = buildCartItemKey(product.id, variantId);
    const unitCost = variant ? variant.cost_price : product.cost_price;
    const unitPrice = variant ? variant.sell_price : product.sell_price;
    const availableStock = variant ? variant.stock_qty : product.stock_qty;
    const trackStock: 0 | 1 = shouldTrackStock && product.track_stock === 1 ? 1 : 0;

    const existing = get().items.find((i) => i.key === key);
    const nextQty = normalizeQty((existing?.qty ?? 0) + safeQty);

    if (trackStock === 1) {
      if (availableStock <= 0) {
        return { ok: false, error: 'Stok produk habis.' };
      }
      if (nextQty > availableStock) {
        return {
          ok: false,
          error: `Stok tidak mencukupi (tersisa ${availableStock} ${product.unit_type}).`,
        };
      }
    }

    set((state) => {
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.key === key
              ? { ...i, qty: nextQty, track_stock: trackStock, available_stock: availableStock }
              : i
          ),
        };
      }
      const newItem: CartItem = {
        key,
        product_id: product.id,
        variant_id: variantId,
        product_name: product.name,
        variant_name: variant ? variant.variant_name : null,
        unit_type: product.unit_type,
        qty: safeQty,
        unit_cost: unitCost,
        unit_price: unitPrice,
        track_stock: trackStock,
        available_stock: availableStock,
      };
      return { items: [...state.items, newItem] };
    });

    return { ok: true };
  },

  updateQty: (key, qty, shouldTrackStock = true) => {
    const safeQty = normalizeQty(qty);
    set((state) => {
      if (safeQty <= 0) {
        return { items: state.items.filter((i) => i.key !== key) };
      }
      return {
        items: state.items
          .map((i) => {
            if (i.key !== key) return i;
            const enforceStock = shouldTrackStock && i.track_stock === 1;
            const clampedQty = enforceStock
              ? Math.min(safeQty, Math.max(0, i.available_stock))
              : safeQty;
            return { ...i, qty: normalizeQty(clampedQty) };
          })
          .filter((i) => i.qty > 0),
      };
    });
  },

  removeItem: (key) => {
    set((state) => ({
      items: state.items.filter((i) => i.key !== key),
    }));
  },

  removeProductItems: (productId) => {
    set((state) => ({
      items: state.items.filter((i) => i.product_id !== productId),
    }));
  },

  syncProductInCart: (product, variants) => {
    set((state) => {
      const hasMatching = state.items.some((i) => i.product_id === product.id);
      if (!hasMatching) return state;

      if (product.is_active !== 1) {
        return {
          items: state.items.filter((i) => i.product_id !== product.id),
        };
      }

      const activeVariants = (variants ?? product.variants ?? []).filter(
        (v) => v.is_active === 1
      );
      const variantMap = new Map<number, ProductVariant>();
      for (const v of activeVariants) {
        variantMap.set(v.id, v);
      }

      const nextItems: CartItem[] = [];
      for (const item of state.items) {
        if (item.product_id !== product.id) {
          nextItems.push(item);
          continue;
        }

        if (product.has_variants === 1) {
          if (item.variant_id === null) continue;
          const matchedVariant = variantMap.get(item.variant_id);
          if (!matchedVariant) continue;

          const availableStock = matchedVariant.stock_qty;
          const clampedQty =
            product.track_stock === 1
              ? normalizeQty(Math.min(item.qty, Math.max(0, availableStock)))
              : normalizeQty(item.qty);
          if (clampedQty <= 0) continue;

          nextItems.push({
            ...item,
            product_name: product.name,
            variant_name: matchedVariant.variant_name,
            unit_type: product.unit_type,
            unit_price: matchedVariant.sell_price,
            unit_cost: matchedVariant.cost_price,
            available_stock: availableStock,
            track_stock: product.track_stock,
            qty: clampedQty,
          });
        } else {
          if (item.variant_id !== null) continue;

          const availableStock = product.stock_qty;
          const clampedQty =
            product.track_stock === 1
              ? normalizeQty(Math.min(item.qty, Math.max(0, availableStock)))
              : normalizeQty(item.qty);
          if (clampedQty <= 0) continue;

          nextItems.push({
            ...item,
            product_name: product.name,
            variant_name: null,
            unit_type: product.unit_type,
            unit_price: product.sell_price,
            unit_cost: product.cost_price,
            available_stock: availableStock,
            track_stock: product.track_stock,
            qty: clampedQty,
          });
        }
      }

      return { items: nextItems };
    });
  },

  setDiscount: (discountType, discountValue) => {
    if (discountType === 'NONE' || !Number.isFinite(discountValue) || discountValue <= 0) {
      set({ discountType: 'NONE', discountValue: 0 });
      return;
    }
    const normalizedValue =
      discountType === 'PERCENT'
        ? Math.round(Math.min(100, Math.max(0, discountValue)) * 100) / 100
        : Math.round(Math.max(0, discountValue));
    set({
      discountType,
      discountValue: normalizedValue,
    });
  },

  setCustomer: (selectedCustomer) => {
    set({ selectedCustomer });
  },

  setTableNo: (tableNo) => {
    set({ tableNo });
  },

  clearCart: () => {
    set({
      items: [],
      discountType: 'NONE',
      discountValue: 0,
      selectedCustomer: null,
      tableNo: '',
    });
  },

  getTotals: (ppnEnabled, ppnRate) => {
    const { items, discountType, discountValue } = get();
    const subtotal = items.reduce(
      (sum, item) => sum + calculateItemSubtotal(item.qty, item.unit_price),
      0
    );
    const totalCost = items.reduce(
      (sum, item) => sum + calculateItemCost(item.qty, item.unit_cost),
      0
    );

    let discountAmount = 0;
    if (discountType === 'PERCENT') {
      discountAmount = calculatePercentDiscount(subtotal, discountValue);
    } else if (discountType === 'FIXED') {
      discountAmount = calculateFixedDiscount(subtotal, discountValue);
    }

    const afterDiscount = Math.max(0, subtotal - discountAmount);
    const taxAmount = ppnEnabled ? calculatePpn(afterDiscount, ppnRate) : 0;
    const totalAmount = afterDiscount + taxAmount;
    const profitAmount = afterDiscount - totalCost;

    return {
      subtotal,
      discountAmount,
      taxAmount,
      totalAmount,
      totalCost,
      profitAmount,
    };
  },
}));
