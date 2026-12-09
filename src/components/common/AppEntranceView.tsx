import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { APP_NAME, APP_TAGLINE } from '../../constants/config';
import { colors, fontFamilies } from '../../constants/theme';

export interface AppEntranceViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SPLASH_LOGO = require('../../assets/brand/logo_icon.webp') as ImageSourcePropType;

function isWebReducedMotion(): boolean {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function'
  ) {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AppEntranceView({ children, style }: AppEntranceViewProps) {
  const [overlayVisible, setOverlayVisible] = useState(() => !isWebReducedMotion());
  const [logoReady, setLogoReady] = useState(false);
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.9)).current;

  // Safety ceiling so entrance never stalls even if onLoadEnd is skipped on a platform.
  useEffect(() => {
    if (!overlayVisible || logoReady) return;
    const fallbackTimer = setTimeout(() => {
      setLogoReady(true);
    }, 350);
    return () => clearTimeout(fallbackTimer);
  }, [logoReady, overlayVisible]);

  useEffect(() => {
    if (!overlayVisible || !logoReady) {
      return;
    }

    let mounted = true;

    const entranceAnimation = Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(logoScale, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.delay(140),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);

    entranceAnimation.start(({ finished }) => {
      if (mounted && finished) {
        setOverlayVisible(false);
      }
    });

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted && enabled) {
          entranceAnimation.stop();
          setOverlayVisible(false);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
      entranceAnimation.stop();
    };
  }, [logoOpacity, logoReady, logoScale, overlayOpacity, overlayVisible]);

  return (
    <View style={[styles.fill, style]}>
      {children}
      {overlayVisible ? (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID="app-entrance-overlay"
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            { opacity: overlayOpacity },
          ]}
        >
          <Animated.View
            style={[
              styles.brandGroup,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <Image
              source={SPLASH_LOGO}
              fadeDuration={0}
              onLoadEnd={() => setLogoReady(true)}
              style={styles.logoImage}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              testID="brand-logo"
            />
            <Text style={styles.title}>{APP_NAME}</Text>
            <Text style={styles.subtitle}>{APP_TAGLINE}</Text>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  overlay: {
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  brandGroup: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoImage: {
    width: 88,
    height: 88,
    borderRadius: 24,
    marginBottom: 8,
  },
  title: {
    fontSize: 26,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: fontFamilies.medium,
    fontWeight: '500',
    color: colors.textSecondary,
  },
});
