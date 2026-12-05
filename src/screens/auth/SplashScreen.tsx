import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Button } from '../../components/common';
import { APP_NAME, APP_TAGLINE } from '../../constants/config';
import { colors, fontFamilies, radius, spacing, typography } from '../../constants/theme';
import { initDatabase } from '../../db/migrations';
import { getTransactionCount } from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { getOrCreateDeviceId, isTrialExpired } from '../../services/licenseService';
import { useSettingsStore } from '../../store/useSettingsStore';
import { lockToPortrait } from '../../utils/orientation';

const logoIcon = require('../../assets/brand/logo_icon.webp');
const lokaWelcome = require('../../assets/brand/loka_welcome.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

const PROGRESS_TRACK_WIDTH = 216;
const MIN_SPLASH_DURATION_MS = 1100;

/**
 * Animasi masuk dipakai untuk tiga hal saja:
 * 1. Menutup jeda boot database lokal supaya tidak ada layar kosong.
 * 2. Menegaskan identitas brand di frame pertama (logo -> nama -> maskot).
 * 3. Mengarahkan mata ke progress bar yang menandakan aplikasi siap.
 * Semua nilai memakai native driver agar tetap 60fps di HP kelas bawah.
 */
export function SplashScreen({ navigation }: Props) {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.82)).current;
  const logoTranslateY = useRef(new Animated.Value(14)).current;
  const haloScale = useRef(new Animated.Value(0.7)).current;
  const haloOpacity = useRef(new Animated.Value(0)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyTranslateY = useRef(new Animated.Value(12)).current;
  const mascotOpacity = useRef(new Animated.Value(0)).current;
  const mascotTranslateY = useRef(new Animated.Value(18)).current;
  const progressValue = useRef(new Animated.Value(0)).current;
  const progressOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runEntranceAnimation = useCallback(() => {
    screenOpacity.setValue(1);
    logoOpacity.setValue(0);
    logoScale.setValue(0.82);
    logoTranslateY.setValue(14);
    haloScale.setValue(0.7);
    haloOpacity.setValue(0);
    copyOpacity.setValue(0);
    copyTranslateY.setValue(12);
    mascotOpacity.setValue(0);
    mascotTranslateY.setValue(18);
    progressValue.setValue(0);
    progressOpacity.setValue(0);

    const smooth = Easing.bezier(0.22, 1, 0.36, 1);

    Animated.parallel([
      // Logo: muncul dengan sedikit membesar dan naik, terasa "diletakkan" bukan "dipop".
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 460,
          easing: smooth,
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 620,
          easing: smooth,
          useNativeDriver: true,
        }),
        Animated.timing(logoTranslateY, {
          toValue: 0,
          duration: 620,
          easing: smooth,
          useNativeDriver: true,
        }),
      ]),
      // Halo lembut di belakang logo: memperjelas fokus tanpa glow berlebihan.
      Animated.sequence([
        Animated.delay(60),
        Animated.parallel([
          Animated.timing(haloOpacity, {
            toValue: 1,
            duration: 520,
            easing: smooth,
            useNativeDriver: true,
          }),
          Animated.timing(haloScale, {
            toValue: 1,
            duration: 760,
            easing: smooth,
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Nama + tagline menyusul 140ms agar urutan baca terasa sengaja.
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.timing(copyOpacity, {
            toValue: 1,
            duration: 420,
            easing: smooth,
            useNativeDriver: true,
          }),
          Animated.timing(copyTranslateY, {
            toValue: 0,
            duration: 420,
            easing: smooth,
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Maskot masuk terakhir supaya terasa sebagai sapaan, bukan hiasan.
      Animated.sequence([
        Animated.delay(260),
        Animated.parallel([
          Animated.timing(mascotOpacity, {
            toValue: 1,
            duration: 460,
            easing: smooth,
            useNativeDriver: true,
          }),
          Animated.timing(mascotTranslateY, {
            toValue: 0,
            duration: 520,
            easing: smooth,
            useNativeDriver: true,
          }),
        ]),
      ]),
      // Progress: indikator deterministik selama database disiapkan.
      Animated.sequence([
        Animated.delay(320),
        Animated.timing(progressOpacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Bar progres sengaja TIDAK ikut di dalam grup parallel di atas.
    // bootstrap() langsung menjalankan animasi baru pada progressValue, dan
    // Animated.parallel berhenti bersama (stopTogether) sehingga seluruh animasi
    // masuk logo/teks/maskot akan ikut terbunuh dan layar tampak kosong.
    Animated.timing(progressValue, {
      toValue: 0.68,
      duration: 620,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [
    copyOpacity,
    copyTranslateY,
    haloOpacity,
    haloScale,
    logoOpacity,
    logoScale,
    logoTranslateY,
    mascotOpacity,
    mascotTranslateY,
    progressOpacity,
    progressValue,
    screenOpacity,
  ]);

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
      const remainingBeforeComplete = Math.max(260, MIN_SPLASH_DURATION_MS - 200 - elapsed);

      await animateTo(progressValue, 1, remainingBeforeComplete);
      if (!mountedRef.current) return;

      // Fade-out singkat agar perpindahan ke layar berikutnya tidak terasa menghentak.
      await animateTo(screenOpacity, 0, 200);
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

      <Animated.View style={[styles.container, { opacity: screenOpacity }]}>
        <View style={styles.centerContent}>
          <View style={styles.logoStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.halo,
                {
                  opacity: haloOpacity,
                  transform: [{ scale: haloScale }],
                },
              ]}
            />

            <Animated.View
              style={[
                styles.brandGroup,
                {
                  opacity: logoOpacity,
                  transform: [{ translateY: logoTranslateY }, { scale: logoScale }],
                },
              ]}
            >
              <Image
                source={logoIcon}
                style={styles.logo}
                resizeMode="contain"
                accessibilityLabel="Logo LaciLoka"
                testID="brand-logo"
              />
            </Animated.View>
          </View>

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
                opacity: mascotOpacity,
                transform: [{ translateY: mascotTranslateY }],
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
            <Animated.View style={[styles.progressSection, { opacity: progressOpacity }]}>
              <View style={styles.progressTrack} testID="splash-progress-bar">
                <Animated.View
                  style={[
                    styles.progressFill,
                    { transform: [{ translateX: progressTranslateX }] },
                  ]}
                />
              </View>
              <Text style={styles.loadingText}>Menyiapkan kasir offline...</Text>
            </Animated.View>
          )}
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

const LOGO_SIZE = 148;
const HALO_SIZE = LOGO_SIZE + 48;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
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
  logoStage: {
    width: HALO_SIZE,
    height: HALO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: HALO_SIZE,
    height: HALO_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  brandGroup: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
  copyGroup: {
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.xs,
  },
  title: {
    ...typography.display,
    fontSize: 30,
    lineHeight: 38,
    color: colors.textPrimary,
    letterSpacing: 0.2,
  },
  tagline: {
    fontFamily: fontFamilies.medium,
    fontWeight: '500',
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  mascotWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascot: {
    width: 150,
    height: 150,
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
