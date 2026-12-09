import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AppEntranceView } from './src/components/common/AppEntranceView';
import { FeedbackHost } from './src/components/common/FeedbackHost';
import { colors, fontFamilies } from './src/constants/theme';
import { initDatabase } from './src/db/migrations';
import { RootNavigator } from './src/navigation/RootNavigator';
import { useSettingsStore } from './src/store/useSettingsStore';
import { lockToPortrait } from './src/utils/orientation';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [initialRoute, setInitialRoute] = useState<'PinLock' | 'MainTabs'>('MainTabs');

  const initApp = useCallback(() => {
    setDbError(null);
    try {
      lockToPortrait();
      initDatabase();
      useSettingsStore.getState().loadSettings();
      const settings = useSettingsStore.getState().settings;
      const startLocked = Boolean(settings && settings.pin_enabled === 1 && settings.pin_hash);
      setInitialRoute(startLocked ? 'PinLock' : 'MainTabs');
      setDbReady(true);
    } catch (err) {
      setDbError(
        err instanceof Error ? err.message : 'Gagal membuka penyimpanan data perangkat.'
      );
    }
  }, []);

  useEffect(() => {
    initApp();
  }, [initApp]);

  if (dbError) {
    return (
      <View style={styles.errorContainer}>
        <StatusBar style="dark" />
        <Text style={styles.errorTitle}>Gagal memuat data</Text>
        <Text style={styles.errorSubtitle}>{dbError}</Text>
        <Pressable accessibilityRole="button" onPress={initApp} style={styles.retryButton}>
          <Text style={styles.retryButtonText}>Coba lagi</Text>
        </Pressable>
      </View>
    );
  }

  const appReady = (fontsLoaded || Boolean(fontError)) && dbReady;

  if (!appReady) {
    return (
      <View style={styles.rootContainer}>
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AppEntranceView>
        <RootNavigator initialRouteName={initialRoute} />
      </AppEntranceView>
      <FeedbackHost />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 24,
  },
  errorTitle: {
    fontSize: 22,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  errorSubtitle: {
    fontSize: 14,
    fontFamily: fontFamilies.medium,
    fontWeight: '500',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  retryButtonText: {
    fontSize: 14,
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    color: colors.card,
  },
});
