export type UnitType =
  | 'pcs'
  | 'porsi'
  | 'bungkus'
  | 'sachet'
  | 'botol'
  | 'kaleng'
  | 'cup'
  | 'gelas'
  | 'potong'
  | 'lembar'
  | 'pasang'
  | 'set'
  | 'ikat'
  | 'renceng'
  | 'pak'
  | 'lusin'
  | 'kodi'
  | 'gross'
  | 'dus'
  | 'karton'
  | 'box'
  | 'slop'
  | 'bal'
  | 'karung'
  | 'tray'
  | 'roll'
  | 'strip'
  | 'tablet'
  | 'kapsul'
  | 'tube'
  | 'kg'
  | 'gram'
  | 'ons'
  | 'liter'
  | 'ml'
  | 'meter';
export type DiscountType = 'NONE' | 'FIXED' | 'PERCENT';
export type PaymentMethod = 'CASH' | 'QRIS' | 'TRANSFER';
export type TransactionStatus = 'PAID' | 'OPEN' | 'VOID';
export type LicenseStatus = 'TRIAL' | 'ACTIVE';

export interface FeatureFlags {
  trackStock: boolean;
  enableCustomers: boolean;
  enableWeightUnits: boolean;
  enableRestoMode: boolean;
}

export interface StoreSettings {
  id: 1;
  store_name: string;
  address: string;
  phone: string;
  logo_path: string | null;
  footer_note: string;
  printer_mac: string | null;
  printer_name: string | null;
  paper_size: 58 | 80;
  ppn_enabled: 0 | 1;
  ppn_rate: number;
  pin_enabled: 0 | 1;
  pin_hash: string | null;
  pin_recovery_hash?: string | null;
  pin_failed_attempts?: number;
  pin_locked_until?: number;
  feature_flags_json: string;
  device_id: string | null;
  license_key: string | null;
  license_status: LicenseStatus;
  updated_at: string;
}

export interface Category {
  id: number;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  variant_name: string;
  barcode: string | null;
  cost_price: number;
  sell_price: number;
  stock_qty: number;
  is_active: 0 | 1;
  created_at: string;
}

export interface Product {
  id: number;
  category_id: number | null;
  category_name?: string | null;
  name: string;
  barcode: string | null;
  image_path: string | null;
  unit_type: UnitType;
  unit_pack_qty?: number;
  cost_price: number;
  sell_price: number;
  track_stock: 0 | 1;
  stock_qty: number;
  min_stock: number;
  has_variants: 0 | 1;
  is_active: 0 | 1;
  created_at: string;
  updated_at: string;
  variants?: ProductVariant[];
}

export interface ProductInput {
  category_id: number | null;
  name: string;
  barcode: string | null;
  image_path: string | null;
  unit_type: UnitType;
  unit_pack_qty?: number;
  cost_price: number;
  sell_price: number;
  track_stock: 0 | 1;
  stock_qty: number;
  min_stock: number;
  has_variants: 0 | 1;
  variants?: Array<{
    id?: number;
    variant_name: string;
    barcode: string | null;
    cost_price: number;
    sell_price: number;
    stock_qty: number;
    is_active?: 0 | 1;
  }>;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerWithStats extends Customer {
  tx_count: number;
  total_spent: number;
  last_tx_at: string | null;
}

export interface Transaction {
  id: number;
  receipt_no: string;
  customer_id: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  table_no: string | null;
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  total_cost: number;
  profit_amount: number;
  payment_method: PaymentMethod;
  payment_note: string | null;
  paid_amount: number;
  change_amount: number;
  status: TransactionStatus;
  created_at: string;
}

export interface TransactionItem {
  id: number;
  transaction_id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  variant_name: string | null;
  unit_type: UnitType;
  qty: number;
  unit_cost: number;
  unit_price: number;
  subtotal: number;
  total_cost: number;
}

export interface TransactionDetail extends Transaction {
  items: TransactionItem[];
}

export interface CartItem {
  key: string; // `${product_id}:${variant_id ?? 'base'}`
  product_id: number;
  variant_id: number | null;
  product_name: string;
  variant_name: string | null;
  unit_type: UnitType;
  qty: number;
  unit_cost: number;
  unit_price: number;
  track_stock: 0 | 1;
  available_stock: number;
}

export interface CreateTransactionInput {
  customer_id: number | null;
  table_no: string | null;
  items: Array<{
    product_id: number;
    variant_id: number | null;
    product_name: string;
    variant_name: string | null;
    unit_type: UnitType;
    qty: number;
    unit_cost: number;
    unit_price: number;
    subtotal: number;
    total_cost: number;
  }>;
  subtotal: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  total_cost: number;
  profit_amount: number;
  payment_method: PaymentMethod;
  payment_note: string | null;
  paid_amount: number;
  change_amount: number;
  status?: TransactionStatus;
}

export interface DashboardMetrics {
  todayRevenue: number;
  todayProfit: number;
  todayTxCount: number;
  lowStockCount: number;
}

export interface DailySalesPoint {
  date: string;
  label: string;
  revenue: number;
  profit: number;
  txCount: number;
}

export interface ReportSummary {
  revenue: number;
  totalCost: number;
  profit: number;
  totalDiscount: number;
  totalTax: number;
  txCount: number;
  cashTotal: number;
  qrisTotal: number;
  transferTotal: number;
}

export interface TopProductStat {
  product_id: number | null;
  product_name: string;
  total_qty: number;
  total_revenue: number;
  total_profit: number;
}

export interface BusyHourStat {
  hour: number;
  label: string;
  tx_count: number;
  revenue: number;
}

export interface TopCustomerStat {
  customer_id: number;
  customer_name: string;
  customer_phone: string | null;
  tx_count: number;
  total_spent: number;
}
