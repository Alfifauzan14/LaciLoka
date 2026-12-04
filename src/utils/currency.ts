// All currency amounts are stored and returned as integer Rupiah to avoid float drift.

export function formatRupiah(amount: number, withPrefix = true): string {
  const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
  const isNegative = rounded < 0;
  const absDigits = Math.abs(rounded).toString();
  const formattedDigits = absDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const prefix = withPrefix ? 'Rp ' : '';
  return isNegative ? `-${prefix}${formattedDigits}` : `${prefix}${formattedDigits}`;
}

export function calculateItemSubtotal(qty: number, unitPrice: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(unitPrice) || qty <= 0 || unitPrice <= 0) {
    return 0;
  }
  return Math.round(qty * unitPrice);
}

export function calculateItemCost(qty: number, unitCost: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(unitCost) || qty <= 0 || unitCost <= 0) {
    return 0;
  }
  return Math.round(qty * unitCost);
}

export function calculatePercentDiscount(subtotal: number, percent: number): number {
  if (!Number.isFinite(subtotal) || !Number.isFinite(percent) || subtotal <= 0 || percent <= 0) {
    return 0;
  }
  const clampedPercent = Math.min(100, Math.max(0, percent));
  return Math.min(Math.round(subtotal), Math.round((subtotal * clampedPercent) / 100));
}

export function calculateFixedDiscount(subtotal: number, discountAmount: number): number {
  if (!Number.isFinite(subtotal) || !Number.isFinite(discountAmount) || subtotal <= 0 || discountAmount <= 0) {
    return 0;
  }
  return Math.min(Math.round(subtotal), Math.round(discountAmount));
}

export function calculatePpn(taxableAmount: number, ppnRate: number): number {
  if (!Number.isFinite(taxableAmount) || !Number.isFinite(ppnRate) || taxableAmount <= 0 || ppnRate <= 0) {
    return 0;
  }
  return Math.round((taxableAmount * ppnRate) / 100);
}

export function calculateChange(paidAmount: number, totalAmount: number): number {
  if (!Number.isFinite(paidAmount) || !Number.isFinite(totalAmount)) {
    return 0;
  }
  return Math.max(0, Math.round(paidAmount) - Math.round(totalAmount));
}
