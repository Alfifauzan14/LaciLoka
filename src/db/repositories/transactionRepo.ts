import { DEFAULT_FEATURE_FLAGS, RECEIPT_PREFIX, TRIAL_TX_LIMIT } from '../../constants/config';
import type {
  CreateTransactionInput,
  PaymentMethod,
  Transaction,
  TransactionDetail,
  TransactionItem,
  TransactionStatus,
} from '../../types/models';
import { getDateKeyYyyymmdd, getSqliteLocalTimestamp } from '../../utils/date';
import { getDb } from '../database';

export type TransactionWithItems = TransactionDetail;

export interface TransactionQueryOptions {
  startDate?: string;
  endDate?: string;
  search?: string;
  status?: TransactionStatus;
  customerId?: number;
  limit?: number;
}

export interface SettleOpenTransactionInput {
  payment_method: PaymentMethod;
  payment_note: string | null;
  paid_amount: number;
  change_amount: number;
}

export interface TrialLimitStatus {
  isTrial: boolean;
  usedCount: number;
  limit: number;
  limitReached: boolean;
}

function roundStockQty(qty: number): number {
  if (!Number.isFinite(qty)) return 0;
  return Math.round(qty * 1000) / 1000;
}

function resolveGlobalTrackStock(explicitFlag?: boolean): boolean {
  if (typeof explicitFlag === 'boolean') return explicitFlag;
  const db = getDb();
  const row = db.getFirstSync<{ feature_flags_json: string | null }>(
    'SELECT feature_flags_json FROM store_settings WHERE id = 1'
  );
  if (!row?.feature_flags_json) return DEFAULT_FEATURE_FLAGS.trackStock;
  try {
    const parsed = JSON.parse(row.feature_flags_json) as { trackStock?: unknown };
    return typeof parsed.trackStock === 'boolean'
      ? parsed.trackStock
      : DEFAULT_FEATURE_FLAGS.trackStock;
  } catch {
    return DEFAULT_FEATURE_FLAGS.trackStock;
  }
}

export function getTrialLimitStatus(): TrialLimitStatus {
  const db = getDb();
  const settingsRow = db.getFirstSync<{ license_status: string | null }>(
    'SELECT license_status FROM store_settings WHERE id = 1'
  );
  const isTrial = (settingsRow?.license_status ?? 'ACTIVE') === 'TRIAL';
  const usedCount = getTransactionCount();
  return {
    isTrial,
    usedCount,
    limit: TRIAL_TX_LIMIT,
    limitReached: isTrial && usedCount >= TRIAL_TX_LIMIT,
  };
}

export function generateReceiptNo(): string {
  const db = getDb();
  const dateKey = getDateKeyYyyymmdd(new Date());
  const prefix = `${RECEIPT_PREFIX}-${dateKey}-`;

  // Take the highest sequence among all of today's receipts, never just the last row,
  // so voided/settled/restored rows can never produce a duplicate number.
  const rows = db.getAllSync<{ receipt_no: string }>(
    'SELECT receipt_no FROM transactions WHERE receipt_no LIKE ?',
    [`${prefix}%`]
  );

  let maxSeq = 0;
  for (const row of rows) {
    if (!row.receipt_no.startsWith(prefix)) continue;
    const parsed = parseInt(row.receipt_no.slice(prefix.length), 10);
    if (!Number.isNaN(parsed) && parsed > maxSeq) maxSeq = parsed;
  }

  let nextSeq = maxSeq + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
  while (
    db.getFirstSync<{ id: number }>('SELECT id FROM transactions WHERE receipt_no = ?', [candidate])
  ) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
  }
  return candidate;
}

export function createTransaction(
  input: CreateTransactionInput,
  shouldTrackStock?: boolean
): TransactionDetail {
  if (input.items.length === 0) {
    throw new Error('Keranjang belanja kosong.');
  }

  const db = getDb();
  const now = getSqliteLocalTimestamp();
  const status: TransactionStatus = input.status ?? 'PAID';
  const trackStockEnabled = resolveGlobalTrackStock(shouldTrackStock);
  const paidAmount = status === 'OPEN' ? 0 : Math.round(input.paid_amount);
  const changeAmount = status === 'OPEN' ? 0 : Math.round(input.change_amount);
  let newTxId = 0;

  db.withTransactionSync(() => {
    const settingsRow = db.getFirstSync<{ license_status: string | null }>(
      'SELECT license_status FROM store_settings WHERE id = 1'
    );
    if ((settingsRow?.license_status ?? 'ACTIVE') === 'TRIAL') {
      const countRow = db.getFirstSync<{ cnt: number }>(
        "SELECT COUNT(*) AS cnt FROM transactions WHERE status != 'VOID'"
      );
      if ((countRow?.cnt ?? 0) >= TRIAL_TX_LIMIT) {
        throw new Error(
          'Batas 10 transaksi trial telah tercapai. Aktifkan lisensi di Pengaturan untuk melanjutkan.'
        );
      }
    }

    const receiptNo = generateReceiptNo();
    const subtotal = Math.round(input.subtotal);
    const totalCost = Math.round(input.total_cost);
    const discountType = 'NONE';
    const discountValue = 0;
    const discountAmount = 0;
    const profitAmount = subtotal - totalCost;

    const txRes = db.runSync(
      `INSERT INTO transactions (
         receipt_no, customer_id, table_no, subtotal,
         discount_type, discount_value, discount_amount,
         tax_rate, tax_amount, total_amount, total_cost, profit_amount,
         payment_method, payment_note, paid_amount, change_amount, status, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptNo,
        input.customer_id ?? null,
        input.table_no?.trim() || null,
        subtotal,
        discountType,
        discountValue,
        discountAmount,
        input.tax_rate,
        Math.round(input.tax_amount),
        Math.round(input.total_amount),
        totalCost,
        profitAmount,
        input.payment_method,
        input.payment_note?.trim() || null,
        paidAmount,
        changeAmount,
        status,
        now,
      ]
    );

    newTxId = txRes.lastInsertRowId;

    for (const item of input.items) {
      db.runSync(
        `INSERT INTO transaction_items (
           transaction_id, product_id, variant_id, product_name, variant_name,
           unit_type, qty, unit_cost, unit_price, subtotal, total_cost
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newTxId,
          item.product_id,
          item.variant_id ?? null,
          item.product_name,
          item.variant_name ?? null,
          item.unit_type,
          item.qty,
          Math.round(item.unit_cost),
          Math.round(item.unit_price),
          Math.round(item.subtotal),
          Math.round(item.total_cost),
        ]
      );

      if (status !== 'VOID' && trackStockEnabled) {
        const productRow = db.getFirstSync<{ track_stock: 0 | 1; stock_qty: number }>(
          'SELECT track_stock, stock_qty FROM products WHERE id = ?',
          [item.product_id]
        );
        if (productRow && productRow.track_stock === 1) {
          if (item.variant_id !== null) {
            const variantRow = db.getFirstSync<{ stock_qty: number }>(
              'SELECT stock_qty FROM product_variants WHERE id = ?',
              [item.variant_id]
            );
            if (variantRow) {
              const nextStock = Math.max(0, roundStockQty(variantRow.stock_qty - item.qty));
              db.runSync(
                'UPDATE product_variants SET stock_qty = ? WHERE id = ?',
                [nextStock, item.variant_id]
              );
            }
          } else {
            const nextStock = Math.max(0, roundStockQty(productRow.stock_qty - item.qty));
            db.runSync(
              'UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?',
              [nextStock, now, item.product_id]
            );
          }
        }
      }
    }
  });

  const detail = getTransactionDetail(newTxId);
  if (!detail) {
    throw new Error('Gagal membaca detail transaksi yang baru disimpan.');
  }
  return detail;
}

export function getOpenTransactions(): TransactionWithItems[] {
  const openTxs = getTransactions({ status: 'OPEN' });
  const db = getDb();
  return openTxs.map((tx) => {
    const items = db.getAllSync<TransactionItem>(
      'SELECT * FROM transaction_items WHERE transaction_id = ? ORDER BY id ASC',
      [tx.id]
    );
    return { ...tx, items };
  });
}

export function settleOpenTransaction(
  transactionId: number,
  payment: SettleOpenTransactionInput
): TransactionWithItems {
  const db = getDb();

  db.withTransactionSync(() => {
    const tx = db.getFirstSync<Transaction>('SELECT * FROM transactions WHERE id = ?', [
      transactionId,
    ]);
    if (!tx) {
      throw new Error('Tagihan tidak ditemukan.');
    }
    if (tx.status !== 'OPEN') {
      throw new Error('Tagihan ini sudah dibayar atau dibatalkan.');
    }

    db.runSync(
      `UPDATE transactions
       SET status = 'PAID',
           payment_method = ?,
           payment_note = ?,
           paid_amount = ?,
           change_amount = ?
       WHERE id = ?`,
      [
        payment.payment_method,
        payment.payment_note?.trim() || null,
        Math.round(payment.paid_amount),
        Math.round(payment.change_amount),
        transactionId,
      ]
    );
  });

  const detail = getTransactionDetail(transactionId);
  if (!detail) {
    throw new Error('Gagal membaca detail tagihan setelah pembayaran.');
  }
  return detail;
}

export function voidTransaction(id: number, shouldTrackStock?: boolean): void {
  const db = getDb();
  const now = getSqliteLocalTimestamp();
  const trackStockEnabled = resolveGlobalTrackStock(shouldTrackStock);

  db.withTransactionSync(() => {
    const tx = db.getFirstSync<Transaction>('SELECT * FROM transactions WHERE id = ?', [id]);
    if (!tx) {
      throw new Error('Transaksi tidak ditemukan.');
    }
    if (tx.status === 'VOID') {
      return;
    }

    db.runSync("UPDATE transactions SET status = 'VOID' WHERE id = ?", [id]);

    if (!trackStockEnabled) {
      return;
    }

    const items = db.getAllSync<TransactionItem>(
      'SELECT * FROM transaction_items WHERE transaction_id = ?',
      [id]
    );

    for (const item of items) {
      if (item.product_id === null) continue;
      const productRow = db.getFirstSync<{ track_stock: 0 | 1; stock_qty: number }>(
        'SELECT track_stock, stock_qty FROM products WHERE id = ?',
        [item.product_id]
      );
      if (productRow && productRow.track_stock === 1) {
        if (item.variant_id !== null) {
          const variantRow = db.getFirstSync<{ stock_qty: number }>(
            'SELECT stock_qty FROM product_variants WHERE id = ?',
            [item.variant_id]
          );
          if (variantRow) {
            const nextStock = roundStockQty(variantRow.stock_qty + item.qty);
            db.runSync(
              'UPDATE product_variants SET stock_qty = ? WHERE id = ?',
              [nextStock, item.variant_id]
            );
          }
        } else {
          const nextStock = roundStockQty(productRow.stock_qty + item.qty);
          db.runSync(
            'UPDATE products SET stock_qty = ?, updated_at = ? WHERE id = ?',
            [nextStock, now, item.product_id]
          );
        }
      }
    }
  });
}

export function getTransactions(opts: TransactionQueryOptions = {}): Transaction[] {
  const db = getDb();
  const conditions: string[] = [];
  const params: (string | number | null)[] = [];

  if (opts.status) {
    conditions.push('t.status = ?');
    params.push(opts.status);
  }
  if (opts.customerId !== undefined) {
    conditions.push('t.customer_id = ?');
    params.push(opts.customerId);
  }
  if (opts.startDate) {
    conditions.push('t.created_at >= ?');
    params.push(`${opts.startDate} 00:00:00`);
  }
  if (opts.endDate) {
    conditions.push('t.created_at <= ?');
    params.push(`${opts.endDate} 23:59:59`);
  }
  if (opts.search && opts.search.trim().length > 0) {
    const q = `%${opts.search.trim()}%`;
    conditions.push('(t.receipt_no LIKE ? OR c.name LIKE ?)');
    params.push(q, q);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limitSql = opts.limit !== undefined ? 'LIMIT ?' : '';
  if (opts.limit !== undefined) {
    params.push(opts.limit);
  }

  return db.getAllSync<Transaction>(
    `SELECT t.*, c.name AS customer_name, c.phone AS customer_phone
     FROM transactions t
     LEFT JOIN customers c ON t.customer_id = c.id
     ${whereSql}
     ORDER BY t.created_at DESC, t.id DESC
     ${limitSql}`,
    params
  );
}

export function getTransactionDetail(id: number): TransactionDetail | null {
  const db = getDb();
  const tx = db.getFirstSync<Transaction>(
    `SELECT t.*, c.name AS customer_name, c.phone AS customer_phone
     FROM transactions t
     LEFT JOIN customers c ON t.customer_id = c.id
     WHERE t.id = ?`,
    [id]
  );
  if (!tx) return null;

  const items = db.getAllSync<TransactionItem>(
    'SELECT * FROM transaction_items WHERE transaction_id = ? ORDER BY id ASC',
    [id]
  );

  return {
    ...tx,
    items,
  };
}

export function getTransactionCount(): number {
  const db = getDb();
  const row = db.getFirstSync<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM transactions WHERE status != 'VOID'"
  );
  return row?.cnt ?? 0;
}
