import type { Customer, CustomerWithStats } from '../../types/models';
import { getSqliteLocalTimestamp } from '../../utils/date';
import { getDb } from '../database';

export interface CustomerInput {
  name: string;
  phone?: string | null;
  notes?: string | null;
}

interface CustomerAggRow {
  customer_id: number;
  tx_count: number;
  total_spent: number | null;
  last_tx_at: string | null;
}

export function getCustomers(search?: string): CustomerWithStats[] {
  const db = getDb();
  let customers: Customer[];

  if (search && search.trim().length > 0) {
    const q = `%${search.trim()}%`;
    customers = db.getAllSync<Customer>(
      `SELECT * FROM customers
       WHERE name LIKE ? OR phone LIKE ?
       ORDER BY name ASC`,
      [q, q]
    );
  } else {
    customers = db.getAllSync<Customer>('SELECT * FROM customers ORDER BY name ASC');
  }

  const statsRows = db.getAllSync<CustomerAggRow>(
    `SELECT
       customer_id,
       COUNT(*) AS tx_count,
       COALESCE(SUM(total_amount), 0) AS total_spent,
       MAX(created_at) AS last_tx_at
     FROM transactions
     WHERE status = 'PAID' AND customer_id IS NOT NULL
     GROUP BY customer_id`
  );

  const statsMap = new Map<number, CustomerAggRow>();
  for (const row of statsRows) {
    statsMap.set(row.customer_id, row);
  }

  return customers.map((customer) => {
    const stat = statsMap.get(customer.id);
    return {
      ...customer,
      tx_count: stat?.tx_count ?? 0,
      total_spent: stat?.total_spent ?? 0,
      last_tx_at: stat?.last_tx_at ?? null,
    };
  });
}

export function getCustomerById(id: number): CustomerWithStats | null {
  const db = getDb();
  const customer = db.getFirstSync<Customer>('SELECT * FROM customers WHERE id = ?', [id]);
  if (!customer) return null;

  const stat = db.getFirstSync<Omit<CustomerAggRow, 'customer_id'>>(
    `SELECT
       COUNT(*) AS tx_count,
       COALESCE(SUM(total_amount), 0) AS total_spent,
       MAX(created_at) AS last_tx_at
     FROM transactions
     WHERE customer_id = ? AND status = 'PAID'`,
    [id]
  );

  return {
    ...customer,
    tx_count: stat?.tx_count ?? 0,
    total_spent: stat?.total_spent ?? 0,
    last_tx_at: stat?.last_tx_at ?? null,
  };
}

export function normalizePhoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function assertCustomerValid(input: CustomerInput, excludeCustomerId?: number): void {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Nama pelanggan wajib diisi.');
  }

  const phoneKey = normalizePhoneKey(input.phone);
  if (!phoneKey) return;

  const db = getDb();
  const customers = db.getAllSync<Customer>('SELECT * FROM customers');
  for (const customer of customers) {
    if (excludeCustomerId !== undefined && customer.id === excludeCustomerId) {
      continue;
    }
    if (normalizePhoneKey(customer.phone) === phoneKey) {
      throw new Error('Nomor HP/WA ini sudah terdaftar pada pelanggan lain.');
    }
  }
}

export function createCustomer(input: CustomerInput): Customer {
  assertCustomerValid(input);

  const db = getDb();
  const now = getSqliteLocalTimestamp();
  const res = db.runSync(
    `INSERT INTO customers (name, phone, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [input.name.trim(), input.phone?.trim() || null, input.notes?.trim() || null, now, now]
  );

  const created = db.getFirstSync<Customer>('SELECT * FROM customers WHERE id = ?', [
    res.lastInsertRowId,
  ]);
  if (!created) {
    throw new Error('Gagal menyimpan pelanggan.');
  }
  return created;
}

export function updateCustomer(id: number, input: CustomerInput): void {
  assertCustomerValid(input, id);

  const db = getDb();
  db.runSync(
    `UPDATE customers SET name = ?, phone = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.name.trim(),
      input.phone?.trim() || null,
      input.notes?.trim() || null,
      getSqliteLocalTimestamp(),
      id,
    ]
  );
}

export function deleteCustomer(id: number): void {
  const db = getDb();
  db.runSync('DELETE FROM customers WHERE id = ?', [id]);
}
