import { describe, expect, it } from 'vitest';
import {
  calculateChange,
  calculateFixedDiscount,
  calculateItemCost,
  calculateItemSubtotal,
  calculatePercentDiscount,
  calculatePpn,
  formatRupiah,
} from './currency';

describe('currency calculations', () => {
  it('formats Rupiah with thousand separators and handles negatives/non-finite', () => {
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(15000)).toBe('Rp 15.000');
    expect(formatRupiah(1250000, false)).toBe('1.250.000');
    expect(formatRupiah(-5000)).toBe('-Rp 5.000');
    expect(formatRupiah(Number.NaN)).toBe('Rp 0');
  });

  it('calculates item subtotal and cost with integer rounding for fractional qty', () => {
    expect(calculateItemSubtotal(3, 12500)).toBe(37500);
    expect(calculateItemSubtotal(0.5, 35000)).toBe(17500);
    expect(calculateItemSubtotal(0.333, 10000)).toBe(3330);
    expect(calculateItemSubtotal(0, 10000)).toBe(0);
    expect(calculateItemSubtotal(-2, 10000)).toBe(0);

    expect(calculateItemCost(2.5, 8000)).toBe(20000);
    expect(calculateItemCost(1, -500)).toBe(0);
  });

  it('clamps percent and fixed discounts safely within subtotal', () => {
    expect(calculatePercentDiscount(100000, 15)).toBe(15000);
    expect(calculatePercentDiscount(100000, 150)).toBe(100000);
    expect(calculatePercentDiscount(100000, -10)).toBe(0);

    expect(calculateFixedDiscount(50000, 12000)).toBe(12000);
    expect(calculateFixedDiscount(50000, 80000)).toBe(50000);
    expect(calculateFixedDiscount(50000, -1000)).toBe(0);
  });

  it('calculates PPN and change without negative drift', () => {
    expect(calculatePpn(100000, 11)).toBe(11000);
    expect(calculatePpn(33333, 11)).toBe(3667);
    expect(calculatePpn(100000, 0)).toBe(0);

    expect(calculateChange(50000, 37500)).toBe(12500);
    expect(calculateChange(30000, 37500)).toBe(0);
    expect(calculateChange(Number.NaN, 10000)).toBe(0);
  });
});
