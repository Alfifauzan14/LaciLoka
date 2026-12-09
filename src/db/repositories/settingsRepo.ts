import { DEFAULT_FEATURE_FLAGS } from '../../constants/config';
import type { FeatureFlags, StoreSettings } from '../../types/models';
import { getSqliteLocalTimestamp } from '../../utils/date';
import { getDb } from '../database';

export type UpdateSettingsPatch = Partial<Omit<StoreSettings, 'id' | 'updated_at'>>;

const ALLOWED_SETTINGS_COLUMNS = new Set<string>([
  'store_name',
  'address',
  'phone',
  'logo_path',
  'footer_note',
  'printer_mac',
  'printer_name',
  'paper_size',
  'ppn_enabled',
  'ppn_rate',
  'pin_enabled',
  'pin_hash',
  'pin_recovery_hash',
  'pin_failed_attempts',
  'pin_locked_until',
  'feature_flags_json',
  'device_id',
  'license_key',
  'license_status',
]);

export function parseFeatureFlags(json: string | null | undefined): FeatureFlags {
  if (!json) return { ...DEFAULT_FEATURE_FLAGS };
  try {
    const parsed = JSON.parse(json) as Partial<FeatureFlags>;
    return {
      trackStock: parsed.trackStock ?? DEFAULT_FEATURE_FLAGS.trackStock,
      enableCustomers: parsed.enableCustomers ?? DEFAULT_FEATURE_FLAGS.enableCustomers,
      enableWeightUnits: parsed.enableWeightUnits ?? DEFAULT_FEATURE_FLAGS.enableWeightUnits,
      enableRestoMode: parsed.enableRestoMode ?? DEFAULT_FEATURE_FLAGS.enableRestoMode,
    };
  } catch {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

export function getSettings(): StoreSettings {
  const db = getDb();
  const row = db.getFirstSync<StoreSettings>('SELECT * FROM store_settings WHERE id = 1');
  if (row) return row;

  const now = getSqliteLocalTimestamp();
  db.runSync(
    `INSERT OR IGNORE INTO store_settings (id, store_name, footer_note, paper_size, ppn_enabled, ppn_rate, pin_enabled, updated_at)
     VALUES (1, 'Toko LaciLoka', 'Terima kasih sudah berbelanja!', 58, 0, 11.0, 0, ?)`,
    [now]
  );

  const created = db.getFirstSync<StoreSettings>('SELECT * FROM store_settings WHERE id = 1');
  if (!created) {
    throw new Error('Gagal memuat pengaturan toko dari database.');
  }
  return created;
}

export function updateSettings(patch: UpdateSettingsPatch): StoreSettings {
  const db = getDb();
  const entries = Object.entries(patch).filter(
    ([key, value]) => value !== undefined && ALLOWED_SETTINGS_COLUMNS.has(key)
  );
  if (entries.length === 0) return getSettings();

  const setClauses = entries.map(([key]) => `${key} = ?`);
  setClauses.push('updated_at = ?');
  const params = entries.map(([, value]) => (value === undefined ? null : value));
  params.push(getSqliteLocalTimestamp());

  db.runSync(`UPDATE store_settings SET ${setClauses.join(', ')} WHERE id = 1`, params);
  return getSettings();
}

export function updateFeatureFlags(flags: FeatureFlags): StoreSettings {
  const db = getDb();
  db.runSync(
    'UPDATE store_settings SET feature_flags_json = ?, updated_at = ? WHERE id = 1',
    [JSON.stringify(flags), getSqliteLocalTimestamp()]
  );
  return getSettings();
}
