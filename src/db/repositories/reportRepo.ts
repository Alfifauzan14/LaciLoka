import type {
  BusyHourStat,
  DailySalesPoint,
  DashboardMetrics,
  ReportSummary,
  TopCustomerStat,
  TopProductStat,
  UnitType,
} from '../../types/models';
import { getSqliteLocalTimestamp } from '../../utils/date';
import { getDb } from '../database';

export interface TopProductStatWithUnit extends TopProductStat {
  unit_type: UnitType;
}

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
] as const;

function toDateStr(date: Date): string {
  return getSqliteLocalTimestamp(date).slice(0, 10);
}

function getDateRangeBounds(startDate: string, endDate: string): [string, string] {
  return [`${startDate} 00:00:00`, `${endDate} 23:59:59`];
}

function formatShortDateLabel(dateStr: string): string {
  return `${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}`;
}

function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

// Counts each variant product once if any active variant is at or below min_stock.
export function getLowStockCount(): number {
  const db = getDb();

  const nonVariantLow = db.getFirstSync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt
     FROM products
     WHERE is_active = 1 AND track_stock = 1 AND has_variants = 0 AND stock_qty <= min_stock`
  );

  const variantRows = db.getAllSync<{
    product_id: number;
    min_stock: number;
    variant_stock: number | null;
    variant_active: number | null;
  }>(
    `SELECT
       p.id AS product_id,
       p.min_stock AS min_stock,
       pv.stock_qty AS variant_stock,
       pv.is_active AS variant_active
     FROM products p
     LEFT JOIN product_variants pv ON p.id = pv.product_id
     WHERE p.is_active = 1 AND p.track_stock = 1 AND p.has_variants = 1`
  );

  const lowVariantProductIds = new Set<number>();
  for (const row of variantRows) {
    if (
      row.variant_active === 1 &&
      row.variant_stock !== null &&
      row.variant_stock <= row.min_stock
    ) {
      lowVariantProductIds.add(row.product_id);
    }
  }

  return (nonVariantLow?.cnt ?? 0) + lowVariantProductIds.size;
}

export function getDashboardMetrics(): DashboardMetrics {
  const db = getDb();
  const today = toDateStr(new Date());
  const [start, end] = getDateRangeBounds(today, today);

  const txStats = db.getFirstSync<{
    revenue: number | null;
    profit: number | null;
    tx_count: number;
  }>(
    `SELECT
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(profit_amount), 0) AS profit,
       COUNT(*) AS tx_count
     FROM transactions
     WHERE status = 'PAID' AND created_at >= ? AND created_at <= ?`,
    [start, end]
  );

  return {
    todayRevenue: txStats?.revenue ?? 0,
    todayProfit: txStats?.profit ?? 0,
    todayTxCount: txStats?.tx_count ?? 0,
    lowStockCount: getLowStockCount(),
  };
}

export function getDailySalesTrend(
  days = 7,
  startDate?: string,
  endDate?: string
): DailySalesPoint[] {
  const db = getDb();
  const resolvedEnd = endDate ? parseDateStr(endDate) : new Date();
  const resolvedStart = startDate
    ? parseDateStr(startDate)
    : (() => {
        const d = new Date(resolvedEnd);
        d.setDate(resolvedEnd.getDate() - (days - 1));
        return d;
      })();

  const startStr = toDateStr(resolvedStart);
  const endStr = toDateStr(resolvedEnd);
  const [startBound, endBound] = getDateRangeBounds(startStr, endStr);

  const rows = db.getAllSync<{
    date: string;
    revenue: number | null;
    profit: number | null;
    tx_count: number;
  }>(
    `SELECT
       substr(created_at, 1, 10) AS date,
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(profit_amount), 0) AS profit,
       COUNT(*) AS tx_count
     FROM transactions
     WHERE status = 'PAID' AND created_at >= ? AND created_at <= ?
     GROUP BY substr(created_at, 1, 10)
     ORDER BY date ASC`,
    [startBound, endBound]
  );

  const map = new Map(rows.map((r) => [r.date, r]));
  const result: DailySalesPoint[] = [];
  const cursor = new Date(resolvedStart);

  while (toDateStr(cursor) <= endStr) {
    const key = toDateStr(cursor);
    const existing = map.get(key);
    result.push({
      date: key,
      label: formatShortDateLabel(key),
      revenue: existing?.revenue ?? 0,
      profit: existing?.profit ?? 0,
      txCount: existing?.tx_count ?? 0,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return result;
}

// Daily buckets up to 45 days; monthly buckets (YYYY-MM) for wider ranges.
export function getSalesTrend(startDate: string, endDate: string): DailySalesPoint[] {
  const normalizedStart = startDate <= endDate ? startDate : endDate;
  const normalizedEnd = startDate <= endDate ? endDate : startDate;

  const startObj = parseDateStr(normalizedStart);
  const endObj = parseDateStr(normalizedEnd);
  const diffDays =
    Math.round((endObj.getTime() - startObj.getTime()) / (24 * 60 * 60 * 1000)) + 1;

  if (diffDays <= 45) {
    return getDailySalesTrend(Math.max(1, diffDays), normalizedStart, normalizedEnd);
  }

  const db = getDb();
  const [startBound, endBound] = getDateRangeBounds(normalizedStart, normalizedEnd);

  const rows = db.getAllSync<{
    month_key: string;
    revenue: number | null;
    profit: number | null;
    tx_count: number;
  }>(
    `SELECT
       substr(created_at, 1, 7) AS month_key,
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(profit_amount), 0) AS profit,
       COUNT(*) AS tx_count
     FROM transactions
     WHERE status = 'PAID' AND created_at >= ? AND created_at <= ?
     GROUP BY substr(created_at, 1, 7)
     ORDER BY month_key ASC`,
    [startBound, endBound]
  );

  const map = new Map(rows.map((r) => [r.month_key, r]));
  const spansMultipleYears = startObj.getFullYear() !== endObj.getFullYear();
  const result: DailySalesPoint[] = [];

  const cursor = new Date(startObj.getFullYear(), startObj.getMonth(), 1);
  const endMonthLimit = new Date(endObj.getFullYear(), endObj.getMonth(), 1);

  while (cursor <= endMonthLimit) {
    const year = cursor.getFullYear();
    const monthIndex = cursor.getMonth();
    const monthStr = String(monthIndex + 1).padStart(2, '0');
    const key = `${year}-${monthStr}`;
    const existing = map.get(key);
    const shortMonth = MONTHS_SHORT_ID[monthIndex];
    const label = spansMultipleYears
      ? `${shortMonth} ${String(year).slice(-2)}`
      : shortMonth;

    result.push({
      date: key,
      label,
      revenue: existing?.revenue ?? 0,
      profit: existing?.profit ?? 0,
      txCount: existing?.tx_count ?? 0,
    });

    cursor.setMonth(cursor.getMonth() + 1);
  }

  return result;
}

export function getReportSummary(startDate: string, endDate: string): ReportSummary {
  const db = getDb();
  const [startBound, endBound] = getDateRangeBounds(startDate, endDate);

  const row = db.getFirstSync<{
    revenue: number | null;
    total_cost: number | null;
    profit: number | null;
    total_discount: number | null;
    total_tax: number | null;
    tx_count: number;
    cash_total: number | null;
    qris_total: number | null;
    transfer_total: number | null;
  }>(
    `SELECT
       COALESCE(SUM(total_amount), 0) AS revenue,
       COALESCE(SUM(total_cost), 0) AS total_cost,
       COALESCE(SUM(profit_amount), 0) AS profit,
       COALESCE(SUM(discount_amount), 0) AS total_discount,
       COALESCE(SUM(tax_amount), 0) AS total_tax,
       COUNT(*) AS tx_count,
       COALESCE(SUM(CASE WHEN payment_method = 'CASH' THEN total_amount ELSE 0 END), 0) AS cash_total,
       COALESCE(SUM(CASE WHEN payment_method = 'QRIS' THEN total_amount ELSE 0 END), 0) AS qris_total,
       COALESCE(SUM(CASE WHEN payment_method = 'TRANSFER' THEN total_amount ELSE 0 END), 0) AS transfer_total
     FROM transactions
     WHERE status = 'PAID' AND created_at >= ? AND created_at <= ?`,
    [startBound, endBound]
  );

  return {
    revenue: row?.revenue ?? 0,
    totalCost: row?.total_cost ?? 0,
    profit: row?.profit ?? 0,
    totalDiscount: row?.total_discount ?? 0,
    totalTax: row?.total_tax ?? 0,
    txCount: row?.tx_count ?? 0,
    cashTotal: row?.cash_total ?? 0,
    qrisTotal: row?.qris_total ?? 0,
    transferTotal: row?.transfer_total ?? 0,
  };
}

export function getTopProducts(
  startDate: string,
  endDate: string,
  limit = 10
): TopProductStatWithUnit[] {
  const db = getDb();
  const [startBound, endBound] = getDateRangeBounds(startDate, endDate);

  const rows = db.getAllSync<{
    product_id: number | null;
    product_name: string;
    unit_type: UnitType | null;
    total_qty: number;
    total_revenue: number;
    total_cost: number;
  }>(
    `SELECT
       ti.product_id AS product_id,
       ti.product_name AS product_name,
       ti.unit_type AS unit_type,
       COALESCE(SUM(ti.qty), 0) AS total_qty,
       COALESCE(SUM(ti.subtotal), 0) AS total_revenue,
       COALESCE(SUM(ti.total_cost), 0) AS total_cost
     FROM transaction_items ti
     LEFT JOIN transactions t ON ti.transaction_id = t.id
     WHERE t.status = 'PAID' AND t.created_at >= ? AND t.created_at <= ?
     GROUP BY ti.product_id, ti.product_name, ti.unit_type
     ORDER BY total_revenue DESC
     LIMIT ?`,
    [startBound, endBound, limit]
  );

  return rows.map((row) => ({
    product_id: row.product_id,
    product_name: row.product_name,
    unit_type: row.unit_type ?? 'pcs',
    total_qty: row.total_qty,
    total_revenue: row.total_revenue,
    total_profit: row.total_revenue - row.total_cost,
  }));
}

export function getBusyHours(startDate: string, endDate: string): BusyHourStat[] {
  const db = getDb();
  const [startBound, endBound] = getDateRangeBounds(startDate, endDate);

  const rows = db.getAllSync<{
    hour: number;
    tx_count: number;
    revenue: number;
  }>(
    `SELECT
       CAST(strftime('%H', created_at) AS INTEGER) AS hour,
       COUNT(*) AS tx_count,
       COALESCE(SUM(total_amount), 0) AS revenue
     FROM transactions
     WHERE status = 'PAID' AND created_at >= ? AND created_at <= ?
     GROUP BY strftime('%H', created_at)
     ORDER BY hour ASC`,
    [startBound, endBound]
  );

  return rows.map((row) => ({
    hour: row.hour,
    label: `${String(row.hour).padStart(2, '0')}:00`,
    tx_count: row.tx_count,
    revenue: row.revenue,
  }));
}

export function getTopCustomers(
  startDate: string,
  endDate: string,
  limit = 10
): TopCustomerStat[] {
  const db = getDb();
  const [startBound, endBound] = getDateRangeBounds(startDate, endDate);

  return db.getAllSync<TopCustomerStat>(
    `SELECT
       t.customer_id AS customer_id,
       c.name AS customer_name,
       c.phone AS customer_phone,
       COUNT(*) AS tx_count,
       COALESCE(SUM(t.total_amount), 0) AS total_spent
     FROM transactions t
     LEFT JOIN customers c ON t.customer_id = c.id
     WHERE t.status = 'PAID'
       AND t.customer_id IS NOT NULL
       AND t.created_at >= ?
       AND t.created_at <= ?
     GROUP BY t.customer_id, c.name, c.phone
     ORDER BY total_spent DESC
     LIMIT ?`,
    [startBound, endBound, limit]
  );
}
