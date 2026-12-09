import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { Button } from '../../components/common';
import { APP_NAME, APP_TAGLINE } from '../../constants/config';
import { colors, fontFamilies, radius, spacing, typography } from '../../constants/theme';
import { initDatabase } from '../../db/migrations';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { useSettingsStore } from '../../store/useSettingsStore';
import { lockToPortrait } from '../../utils/orientation';

const logoIcon = require('../../assets/brand/logo_icon.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

const PROGRESS_TRACK_WIDTH = 216;
const MIN_SPLASH_DURATION_MS = 1100;

export function SplashScreen({ navigation }: Props) {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0.2)).current;
  const logoScale = useRef(new Animated.Value(0.88)).current;
  const logoTranslateY = useRef(new Animated.Value(8)).current;
  const haloScale = useRef(new Animated.Value(0.8)).current;
  const haloOpacity = useRef(new Animated.Value(0)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyTranslateY = useRef(new Animated.Value(10)).current;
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
    logoOpacity.setValue(0.2);
    logoScale.setValue(0.88);
    logoTranslateY.setValue(8);
    haloScale.setValue(0.8);
    haloOpacity.setValue(0);
    copyOpacity.setValue(0);
    copyTranslateY.setValue(10);
    progressValue.setValue(0);
    progressOpacity.setValue(0);

    const smooth = Easing.bezier(0.22, 1, 0.36, 1);

    Animated.parallel([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 420,
          easing: smooth,
          useNativeDriver: true,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 560,
          easing: smooth,
          useNativeDriver: true,
        }),
        Animated.timing(logoTranslateY, {
          toValue: 0,
          duration: 560,
          easing: smooth,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(40),
        Animated.parallel([
          Animated.timing(haloOpacity, {
            toValue: 1,
            duration: 480,
            easing: smooth,
            useNativeDriver: true,
          }),
          Animated.timing(haloScale, {
            toValue: 1,
            duration: 680,
            easing: smooth,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(120),
        Animated.parallel([
          Animated.timing(copyOpacity, {
            toValue: 1,
            duration: 400,
            easing: smooth,
            useNativeDriver: true,
          }),
          Animated.timing(copyTranslateY, {
            toValue: 0,
            duration: 400,
            easing: smooth,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(220),
        Animated.timing(progressOpacity, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Keep progressValue outside Animated.parallel so bootstrap() overriding it
    // does not trigger stopTogether and cancel the entrance animations.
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
      loadSettings();

      const settings = useSettingsStore.getState().settings;
      const targetRoute: 'PinLock' | 'MainTabs' =
        settings && settings.pin_enabled === 1 && settings.pin_hash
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
    marginTop: spacing.lg,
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
