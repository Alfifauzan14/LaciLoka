import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Button } from '../../components/common';
import { APP_NAME, APP_TAGLINE } from '../../constants/config';
import { colors, radius, spacing, typography } from '../../constants/theme';
import { initDatabase } from '../../db/migrations';
import { getTransactionCount } from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { getOrCreateDeviceId, isTrialExpired } from '../../services/licenseService';
import { useSettingsStore } from '../../store/useSettingsStore';
import { lockToPortrait } from '../../utils/orientation';

const logoPrimary = require('../../assets/brand/logo_primary.webp');
const lokaWelcome = require('../../assets/brand/loka_welcome.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

const PROGRESS_TRACK_WIDTH = 216;
const MIN_SPLASH_DURATION_MS = 920;

export function SplashScreen({ navigation }: Props) {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandScale = useRef(new Animated.Value(0.92)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyTranslateY = useRef(new Animated.Value(10)).current;
  const progressValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runEntranceAnimation = useCallback(() => {
    screenOpacity.setValue(1);
    brandOpacity.setValue(0);
    brandScale.setValue(0.92);
    copyOpacity.setValue(0);
    copyTranslateY.setValue(10);
    progressValue.setValue(0);

    // Step 1: Logo & mascot fade + subtle scale (420ms)
    Animated.parallel([
      Animated.timing(brandOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(brandScale, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      // Step 2: Brand title & tagline slide up + fade in (120ms stagger)
      Animated.sequence([
        Animated.delay(120),
        Animated.parallel([
          Animated.timing(copyOpacity, {
            toValue: 1,
            duration: 340,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(copyTranslateY, {
            toValue: 0,
            duration: 340,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Step 3a: Initial deterministic progress while database boots
      Animated.timing(progressValue, {
        toValue: 0.68,
        duration: 520,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [brandOpacity, brandScale, copyOpacity, copyTranslateY, progressValue, screenOpacity]);

  const animateTo = useCallback(
    (anim: Animated.Value, toValue: number, duration: number) =>
      new Promise<void>((resolve) => {
        Animated.timing(anim, {
          toValue,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(() => resolve());
      }),
    []
  );

  const bootstrap = useCallback(async () => {
    setErrorMessage(null);
    runEntranceAnimation();

    try {
      lockToPortrait();
      const startTime = Date.now();

      initDatabase();
      getOrCreateDeviceId();
      loadSettings();

      const settings = useSettingsStore.getState().settings;
      const txCount = getTransactionCount();
      const trialExpired = settings ? isTrialExpired(settings, txCount) : false;

      const targetRoute: 'LicenseActivation' | 'PinLock' | 'MainTabs' = trialExpired
        ? 'LicenseActivation'
        : settings && settings.pin_enabled === 1 && settings.pin_hash
          ? 'PinLock'
          : 'MainTabs';

      const elapsed = Date.now() - startTime;
      const remainingBeforeComplete = Math.max(220, MIN_SPLASH_DURATION_MS - 180 - elapsed);

      // Step 3b: Finish deterministic loading bar to 100%
      await animateTo(progressValue, 1, remainingBeforeComplete);
      if (!mountedRef.current) return;

      // Gentle fade-out transition into next screen
      await animateTo(screenOpacity, 0, 170);
      if (!mountedRef.current) return;

      navigation.replace(targetRoute);
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Gagal menyiapkan database lokal.';
      setErrorMessage(msg);
    }
  }, [animateTo, loadSettings, navigation, progressValue, runEntranceAnimation, screenOpacity]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const progressTranslateX = progressValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-PROGRESS_TRACK_WIDTH, 0],
  });

  return (
    <SafeAreaView style={styles.safeArea} testID="splash-screen">
      <StatusBar style="dark" />
      <View style={styles.topAccentBar} />

      <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
        <View style={styles.centerContent}>
          <Animated.View
            style={[
              styles.brandGroup,
              {
                opacity: brandOpacity,
                transform: [{ scale: brandScale }],
              },
            ]}
          >
            <View style={styles.logoFrame}>
              <Image
                source={logoPrimary}
                style={styles.logo}
                resizeMode="contain"
                accessibilityLabel="Logo LaciLoka"
                testID="brand-logo"
              />
            </View>
          </Animated.View>

          <Animated.View
            style={[
              styles.copyGroup,
              {
                opacity: copyOpacity,
                transform: [{ translateY: copyTranslateY }],
              },
            ]}
          >
            <Text style={styles.title} testID="app-title">
              {APP_NAME}
            </Text>
            <Text style={styles.tagline} testID="app-tagline">
              {APP_TAGLINE}
            </Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.mascotWrap,
              {
                opacity: brandOpacity,
                transform: [{ scale: brandScale }],
              },
            ]}
          >
            <Image
              source={lokaWelcome}
              style={styles.mascot}
              resizeMode="contain"
              accessibilityLabel="Maskot Loka"
              testID="mascot-welcome"
            />
          </Animated.View>
        </View>

        <View style={styles.footer}>
          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <Button
                title="Coba Lagi"
                onPress={() => void bootstrap()}
                variant="primary"
                style={styles.retryButton}
              />
            </View>
          ) : (
            <View style={styles.progressSection}>
              <View style={styles.progressTrack} testID="splash-progress-bar">
                <Animated.View
                  style={[
                    styles.progressFill,
                    { transform: [{ translateX: progressTranslateX }] },
                  ]}
                />
              </View>
              <Text style={styles.loadingText}>Menyiapkan kasir offline...</Text>
            </View>
          )}
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  topAccentBar: {
    height: 4,
    width: '100%',
    backgroundColor: colors.primary,
  },
  container: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandGroup: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  logoFrame: {
    width: 112,
    height: 112,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  logo: {
    width: 82,
    height: 82,
  },
  copyGroup: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.display,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  mascotWrap: {
    width: 164,
    height: 164,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  mascot: {
    width: 140,
    height: 140,
  },
  footer: {
    paddingBottom: spacing.xxl,
    alignItems: 'center',
  },
  progressSection: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  progressTrack: {
    width: PROGRESS_TRACK_WIDTH,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    width: PROGRESS_TRACK_WIDTH,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  loadingText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorBox: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerText,
    textAlign: 'center',
  },
  retryButton: {
    minWidth: 160,
  },
});
