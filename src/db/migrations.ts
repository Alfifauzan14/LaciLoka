import { Platform } from 'react-native';
import { getDb, type DbAdapter } from './database';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS store_settings (
    id                  INTEGER PRIMARY KEY CHECK (id = 1),
    store_name          TEXT    NOT NULL DEFAULT 'Toko Saya',
    address             TEXT    NOT NULL DEFAULT '',
    phone               TEXT    NOT NULL DEFAULT '',
    logo_path           TEXT    DEFAULT NULL,
    footer_note         TEXT    NOT NULL DEFAULT 'Terima kasih sudah berbelanja!',
    printer_mac         TEXT    DEFAULT NULL,
    printer_name        TEXT    DEFAULT NULL,
    paper_size          INTEGER NOT NULL DEFAULT 58 CHECK (paper_size IN (58, 80)),
    ppn_enabled         INTEGER NOT NULL DEFAULT 0 CHECK (ppn_enabled IN (0, 1)),
    ppn_rate            REAL    NOT NULL DEFAULT 11.0 CHECK (ppn_rate >= 0 AND ppn_rate <= 100),
    pin_enabled         INTEGER NOT NULL DEFAULT 0 CHECK (pin_enabled IN (0, 1)),
    pin_hash            TEXT    DEFAULT NULL,
    pin_recovery_hash   TEXT    DEFAULT NULL,
    pin_failed_attempts INTEGER NOT NULL DEFAULT 0,
    pin_locked_until    INTEGER NOT NULL DEFAULT 0,
    feature_flags_json  TEXT    NOT NULL DEFAULT '{"trackStock":true,"enableCustomers":true,"enableWeightUnits":true,"enableRestoMode":false}',
    device_id           TEXT    DEFAULT NULL,
    license_key         TEXT    DEFAULT NULL,
    license_status      TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (license_status IN ('TRIAL', 'ACTIVE')),
    updated_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS categories (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT    NOT NULL UNIQUE,
    sort_order          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS products (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id         INTEGER DEFAULT NULL,
    name                TEXT    NOT NULL,
    barcode             TEXT    DEFAULT NULL,
    image_path          TEXT    DEFAULT NULL,
    unit_type           TEXT    NOT NULL DEFAULT 'pcs',
    unit_pack_qty       REAL    NOT NULL DEFAULT 1 CHECK (unit_pack_qty > 0),
    cost_price          INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
    sell_price          INTEGER NOT NULL DEFAULT 0 CHECK (sell_price >= 0),
    track_stock         INTEGER NOT NULL DEFAULT 0 CHECK (track_stock IN (0, 1)),
    stock_qty           REAL    NOT NULL DEFAULT 0,
    min_stock           REAL    NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
    has_variants        INTEGER NOT NULL DEFAULT 0 CHECK (has_variants IN (0, 1)),
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_products_category        ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode         ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_active          ON products(is_active, name);
CREATE INDEX IF NOT EXISTS idx_products_active_category ON products(is_active, category_id);

CREATE TABLE IF NOT EXISTS product_variants (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id          INTEGER NOT NULL,
    variant_name        TEXT    NOT NULL,
    barcode             TEXT    DEFAULT NULL,
    cost_price          INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
    sell_price          INTEGER NOT NULL DEFAULT 0 CHECK (sell_price >= 0),
    stock_qty           REAL    NOT NULL DEFAULT 0,
    is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_variants_product        ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_product_active ON product_variants(product_id, is_active);
CREATE INDEX IF NOT EXISTS idx_variants_barcode        ON product_variants(barcode);

CREATE TABLE IF NOT EXISTS customers (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT    NOT NULL,
    phone               TEXT    DEFAULT NULL,
    notes               TEXT    DEFAULT NULL,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_customers_name  ON customers(name);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

CREATE TABLE IF NOT EXISTS transactions (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_no          TEXT    NOT NULL UNIQUE,
    customer_id         INTEGER DEFAULT NULL,
    table_no            TEXT    DEFAULT NULL,
    subtotal            INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
    discount_type       TEXT    NOT NULL DEFAULT 'NONE' CHECK (discount_type IN ('NONE', 'FIXED', 'PERCENT')),
    discount_value      REAL    NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
    discount_amount     INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    tax_rate            REAL    NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
    tax_amount          INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount        INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    total_cost          INTEGER NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    profit_amount       INTEGER NOT NULL DEFAULT 0,
    payment_method      TEXT    NOT NULL DEFAULT 'CASH' CHECK (payment_method IN ('CASH', 'QRIS', 'TRANSFER')),
    payment_note        TEXT    DEFAULT NULL,
    paid_amount         INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    change_amount       INTEGER NOT NULL DEFAULT 0 CHECK (change_amount >= 0),
    status              TEXT    NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'OPEN', 'VOID')),
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date   ON transactions(created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status, created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_cust   ON transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_method ON transactions(payment_method);

CREATE TABLE IF NOT EXISTS transaction_items (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id      INTEGER NOT NULL,
    product_id          INTEGER DEFAULT NULL,
    variant_id          INTEGER DEFAULT NULL,
    product_name        TEXT    NOT NULL,
    variant_name        TEXT    DEFAULT NULL,
    unit_type           TEXT    NOT NULL DEFAULT 'pcs',
    qty                 REAL    NOT NULL CHECK (qty > 0),
    unit_cost           INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
    unit_price          INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    subtotal            INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
    total_cost          INTEGER NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id)     REFERENCES products(id)     ON DELETE SET NULL,
    FOREIGN KEY (variant_id)     REFERENCES product_variants(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_items_tx      ON transaction_items(transaction_id);
CREATE INDEX IF NOT EXISTS idx_tx_items_product ON transaction_items(product_id);

INSERT OR IGNORE INTO store_settings (id, store_name, footer_note, paper_size, ppn_enabled, ppn_rate, pin_enabled, license_status)
VALUES (1, 'Toko LaciLoka', 'Terima kasih sudah berbelanja!', 58, 0, 11.0, 0, 'ACTIVE');

UPDATE store_settings SET license_status = 'ACTIVE' WHERE id = 1 AND license_status != 'ACTIVE';

INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Umum', 1);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Makanan', 2);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Minuman', 3);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Sembako', 4);
`;

function tryAddColumn(db: DbAdapter, table: string, columnDef: string): void {
  try {
    db.execSync(`ALTER TABLE ${table} ADD COLUMN ${columnDef};`);
  } catch {
    // Column already exists
  }
}

function migrateNativeProductsUnitConstraint(db: DbAdapter): void {
  if (Platform.OS === 'web') return;
  try {
    const row = db.getFirstSync<{ sql: string | null }>(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'"
    );
    const tableSql = row?.sql ?? '';
    // Only rebuild if upgrading from v1.0 schema that locked unit_type to 4 values.
    if (!tableSql.includes("unit_type IN ('pcs'")) {
      return;
    }

    db.execSync('PRAGMA foreign_keys = OFF;');
    try {
      db.withTransactionSync(() => {
        db.execSync(`
          CREATE TABLE products_v2 (
            id                  INTEGER PRIMARY KEY AUTOINCREMENT,
            category_id         INTEGER DEFAULT NULL,
            name                TEXT    NOT NULL,
            barcode             TEXT    DEFAULT NULL,
            image_path          TEXT    DEFAULT NULL,
            unit_type           TEXT    NOT NULL DEFAULT 'pcs',
            unit_pack_qty       REAL    NOT NULL DEFAULT 1 CHECK (unit_pack_qty > 0),
            cost_price          INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
            sell_price          INTEGER NOT NULL DEFAULT 0 CHECK (sell_price >= 0),
            track_stock         INTEGER NOT NULL DEFAULT 0 CHECK (track_stock IN (0, 1)),
            stock_qty           REAL    NOT NULL DEFAULT 0,
            min_stock           REAL    NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
            has_variants        INTEGER NOT NULL DEFAULT 0 CHECK (has_variants IN (0, 1)),
            is_active           INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
            updated_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
            FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
          );
          INSERT INTO products_v2 (
            id, category_id, name, barcode, image_path, unit_type, unit_pack_qty,
            cost_price, sell_price, track_stock, stock_qty, min_stock,
            has_variants, is_active, created_at, updated_at
          )
          SELECT
            id, category_id, name, barcode, image_path, unit_type, 1,
            cost_price, sell_price, track_stock, stock_qty, min_stock,
            has_variants, is_active, created_at, updated_at
          FROM products;
          DROP TABLE products;
          ALTER TABLE products_v2 RENAME TO products;
          CREATE INDEX IF NOT EXISTS idx_products_category        ON products(category_id);
          CREATE INDEX IF NOT EXISTS idx_products_barcode         ON products(barcode);
          CREATE INDEX IF NOT EXISTS idx_products_active          ON products(is_active, name);
          CREATE INDEX IF NOT EXISTS idx_products_active_category ON products(is_active, category_id);
        `);
      });
    } finally {
      db.execSync('PRAGMA foreign_keys = ON;');
    }
  } catch {
    // Keep existing table intact if inspection fails
  }
}

function runIncrementalMigrations(db: DbAdapter): void {
  tryAddColumn(db, 'store_settings', 'pin_recovery_hash TEXT DEFAULT NULL');
  tryAddColumn(db, 'store_settings', 'pin_failed_attempts INTEGER NOT NULL DEFAULT 0');
  tryAddColumn(db, 'store_settings', 'pin_locked_until INTEGER NOT NULL DEFAULT 0');
  tryAddColumn(db, 'products', 'unit_pack_qty REAL NOT NULL DEFAULT 1');
  migrateNativeProductsUnitConstraint(db);
}

let initialized = false;

// Idempotent per app lifecycle; mirrors schema.sql.
export function initDatabase(): void {
  if (initialized) return;

  const db = getDb();
  db.execSync(SCHEMA_SQL);
  runIncrementalMigrations(db);
  initialized = true;
}

export function resetMigrationState(): void {
  initialized = false;
}
