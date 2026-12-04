import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Button } from '../../components/common';
import { APP_NAME, APP_TAGLINE } from '../../constants/config';
import { colors, spacing, typography } from '../../constants/theme';
import { initDatabase } from '../../db/migrations';
import { getTransactionCount } from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { getOrCreateDeviceId, isTrialExpired } from '../../services/licenseService';
import { useSettingsStore } from '../../store/useSettingsStore';
import { lockToPortrait } from '../../utils/orientation';

const logoPrimary = require('../../assets/brand/logo_primary.webp');
const lokaWelcome = require('../../assets/brand/loka_welcome.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export function SplashScreen({ navigation }: Props) {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const bootstrap = useCallback(async () => {
    setErrorMessage(null);
    try {
      lockToPortrait();
      const startTime = Date.now();

      initDatabase();
      getOrCreateDeviceId();
      loadSettings();

      const settings = useSettingsStore.getState().settings;
      const txCount = getTransactionCount();
      const trialExpired = settings ? isTrialExpired(settings, txCount) : false;

      const elapsed = Date.now() - startTime;
      if (elapsed < 500) {
        await new Promise((resolve) => setTimeout(resolve, 500 - elapsed));
      }

      if (trialExpired) {
        navigation.replace('LicenseActivation');
        return;
      }

      if (settings && settings.pin_enabled === 1 && settings.pin_hash) {
        navigation.replace('PinLock');
        return;
      }

      navigation.replace('MainTabs');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyiapkan database lokal.';
      setErrorMessage(msg);
    }
  }, [loadSettings, navigation]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <SafeAreaView style={styles.container} testID="splash-screen">
      <StatusBar style="light" />
      <View style={styles.centerContent}>
        <Image
          source={logoPrimary}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Logo LaciLoka"
          testID="brand-logo"
        />
        <Text style={styles.title} testID="app-title">
          {APP_NAME}
        </Text>
        <Text style={styles.tagline} testID="app-tagline">
          {APP_TAGLINE}
        </Text>
        <Image
          source={lokaWelcome}
          style={styles.mascot}
          resizeMode="contain"
          accessibilityLabel="Maskot Loka"
          testID="mascot-welcome"
        />
      </View>

      <View style={styles.footer}>
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Button
              title="Coba Lagi"
              onPress={() => void bootstrap()}
              variant="accent"
              style={styles.retryButton}
            />
          </View>
        ) : (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={styles.loadingText}>Menyiapkan kasir offline...</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.obsidian,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 132,
    height: 132,
    marginBottom: spacing.md,
  },
  title: {
    ...typography.display,
    color: colors.card,
    marginBottom: spacing.xs,
  },
  tagline: {
    ...typography.body,
    color: colors.textMutedOnDark,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  mascot: {
    width: 168,
    height: 168,
  },
  footer: {
    paddingBottom: spacing.xxl,
    alignItems: 'center',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.caption,
    color: colors.textMutedOnDark,
  },
  errorBox: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerLight,
    textAlign: 'center',
  },
  retryButton: {
    minWidth: 160,
  },
});
