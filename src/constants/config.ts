export const APP_NAME = 'LaciLoka';
export const APP_TAGLINE = 'Kasir Rapi, Laba Pasti, 100% Offline.';
export const ANDROID_PACKAGE = 'com.laciloka.pos';

export const TRIAL_TX_LIMIT = 10;
export const DB_NAME = 'laciloka.db';
export const SCHEMA_VERSION = 2;

export const PIN_LENGTH = 6;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 30_000;

// Receipt number format: LL-YYYYMMDD-XXX
export const RECEIPT_PREFIX = 'LL';

export interface FeatureFlags {
  trackStock: boolean;
  enableCustomers: boolean;
  enableWeightUnits: boolean;
  enableRestoMode: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  trackStock: true,
  enableCustomers: true,
  enableWeightUnits: true,
  enableRestoMode: false,
};

export const PAPER_CHAR_WIDTH = {
  58: 32,
  80: 48,
} as const;

export const LOGO_THERMAL_WIDTH = {
  58: 384,
  80: 576,
} as const;
