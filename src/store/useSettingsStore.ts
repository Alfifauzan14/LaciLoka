import { create } from 'zustand';
import { DEFAULT_FEATURE_FLAGS } from '../constants/config';
import {
  getSettings,
  parseFeatureFlags,
  updateFeatureFlags as repoUpdateFeatureFlags,
  updateSettings as repoUpdateSettings,
} from '../db/repositories/settingsRepo';
import type { FeatureFlags, StoreSettings } from '../types/models';

export type SettingsPatch = Partial<Omit<StoreSettings, 'id' | 'updated_at'>>;

interface SettingsState {
  settings: StoreSettings | null;
  featureFlags: FeatureFlags;
  isLoaded: boolean;
  loadSettings: () => void;
  updateSettings: (patch: SettingsPatch) => void;
  updateFeatureFlags: (patch: Partial<FeatureFlags>) => void;
  refreshSettings: () => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: null,
  featureFlags: { ...DEFAULT_FEATURE_FLAGS },
  isLoaded: false,

  loadSettings: () => {
    const settings = getSettings();
    const featureFlags = parseFeatureFlags(settings.feature_flags_json);
    set({ settings, featureFlags, isLoaded: true });
  },

  updateSettings: (patch) => {
    const updated = repoUpdateSettings(patch);
    const featureFlags = parseFeatureFlags(updated.feature_flags_json);
    set({ settings: updated, featureFlags, isLoaded: true });
  },

  updateFeatureFlags: (patch) => {
    const nextFlags: FeatureFlags = {
      ...get().featureFlags,
      ...patch,
    };
    const updated = repoUpdateFeatureFlags(nextFlags);
    set({ settings: updated, featureFlags: nextFlags, isLoaded: true });
  },

  refreshSettings: () => {
    get().loadSettings();
  },
}));
