-- ============================================================================
-- LaciLoka POS Offline — Master SQLite Database Schema (v1.0)
-- Database File : laciloka.db
-- Target Engine : SQLite 3 (react-native-quick-sqlite / expo-sqlite)
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ----------------------------------------------------------------------------
-- 1. STORE SETTINGS (Singleton Row: id = 1)
-- Menyimpan profil toko, printer, PPN, PIN, toggle fitur modular, & lisensi
-- ----------------------------------------------------------------------------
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
    feature_flags_json  TEXT    NOT NULL DEFAULT '{"trackStock":true,"enableCustomers":true,"enableWeightUnits":true,"enableRestoMode":false}',
    device_id           TEXT    DEFAULT NULL,
    license_key         TEXT    DEFAULT NULL,
    license_status      TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (license_status IN ('TRIAL', 'ACTIVE')),
    updated_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ----------------------------------------------------------------------------
-- 2. CATEGORIES
-- Kategori produk untuk filter horizontal di layar Kasir & Produk
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    name                TEXT    NOT NULL UNIQUE,
    sort_order          INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ----------------------------------------------------------------------------
-- 3. PRODUCTS
-- Data induk produk (mendukung satuan pcs/porsi, kg, liter, HPP, stok, & varian)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id         INTEGER DEFAULT NULL,
    name                TEXT    NOT NULL,
    barcode             TEXT    DEFAULT NULL,
    image_path          TEXT    DEFAULT NULL,
    unit_type           TEXT    NOT NULL DEFAULT 'pcs' CHECK (unit_type IN ('pcs', 'porsi', 'kg', 'liter')),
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

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode  ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_active   ON products(is_active, name);

-- ----------------------------------------------------------------------------
-- 4. PRODUCT VARIANTS
-- Varian ukuran/warna/rasa dengan harga, HPP, stok, & barcode independen
-- ----------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_variants_barcode ON product_variants(barcode);

-- ----------------------------------------------------------------------------
-- 5. CUSTOMERS
-- Data pelanggan & nomor WhatsApp untuk riwayat belanja & kirim struk WA
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 6. TRANSACTIONS
-- Header transaksi penjualan, diskon, PPN, HPP, laba otomatis, & metode bayar
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 7. TRANSACTION ITEMS
-- Snapshot item terjual (harga jual & HPP dikunci saat transaksi terjadi)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 8. INITIAL SEED DATA (Dijalankan sekali saat instalasi pertama)
-- ----------------------------------------------------------------------------
INSERT OR IGNORE INTO store_settings (id, store_name, footer_note, paper_size, ppn_enabled, ppn_rate, pin_enabled)
VALUES (1, 'Toko LaciLoka', 'Terima kasih sudah berbelanja!', 58, 0, 11.0, 0);

INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Umum', 1);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Makanan', 2);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Minuman', 3);
INSERT OR IGNORE INTO categories (name, sort_order) VALUES ('Sembako', 4);