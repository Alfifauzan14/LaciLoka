import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Button } from '../../components/common';
import { colors, radius, spacing, tabularNumsStyle, typography } from '../../constants/theme';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { verifyPinCode } from '../../services/licenseService';
import { useSettingsStore } from '../../store/useSettingsStore';

const logoWhite = require('../../assets/brand/logo_white.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'PinLock'>;

const MAX_PIN_LENGTH = 6;
const MIN_PIN_LENGTH = 4;

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLEAR', '0', 'BACK'],
] as const;

export function PinLockScreen({ navigation, route }: Props) {
  const returnBack = route.params?.returnBack ?? false;
  const settings = useSettingsStore((s) => s.settings);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pinRef = useRef('');
  const verifySeqRef = useRef(0);
  const unlockedRef = useRef(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const unlockAndProceed = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    if (returnBack && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.replace('MainTabs');
  }, [navigation, returnBack]);

  const verifyCandidate = useCallback(
    async (candidatePin: string, seq: number, showErrorOnFail: boolean) => {
      if (unlockedRef.current) return;
      if (showErrorOnFail) setIsSubmitting(true);
      try {
        const valid = await verifyPinCode(candidatePin, settings?.pin_hash ?? null);
        if (unlockedRef.current) return;

        if (valid) {
          unlockAndProceed();
          return;
        }

        if (
          showErrorOnFail &&
          seq === verifySeqRef.current &&
          pinRef.current === candidatePin
        ) {
          setErrorMsg('PIN salah. Periksa kembali PIN Anda.');
          pinRef.current = '';
          setPin('');
        }
      } finally {
        if (showErrorOnFail) setIsSubmitting(false);
      }
    },
    [settings?.pin_hash, unlockAndProceed]
  );

  const handleDigitPress = (digit: string) => {
    if (unlockedRef.current || pinRef.current.length >= MAX_PIN_LENGTH) return;
    setErrorMsg(null);

    const nextPin = pinRef.current + digit;
    pinRef.current = nextPin;
    setPin(nextPin);

    if (nextPin.length >= MIN_PIN_LENGTH) {
      const seq = ++verifySeqRef.current;
      void verifyCandidate(nextPin, seq, nextPin.length === MAX_PIN_LENGTH);
    }
  };

  const handleBackspace = () => {
    if (unlockedRef.current || pinRef.current.length === 0) return;
    verifySeqRef.current += 1;
    setErrorMsg(null);
    const nextPin = pinRef.current.slice(0, -1);
    pinRef.current = nextPin;
    setPin(nextPin);
  };

  const handleClear = () => {
    if (unlockedRef.current) return;
    verifySeqRef.current += 1;
    setErrorMsg(null);
    pinRef.current = '';
    setPin('');
  };

  const handleManualSubmit = () => {
    if (unlockedRef.current) return;
    const currentPin = pinRef.current;
    if (currentPin.length < MIN_PIN_LENGTH) {
      setErrorMsg('Masukkan minimal 4 digit PIN.');
      return;
    }
    const seq = ++verifySeqRef.current;
    void verifyCandidate(currentPin, seq, true);
  };

  return (
    <SafeAreaView style={styles.container} testID="pin-lock-screen">
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image
          source={logoWhite}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Logo LaciLoka"
        />
        <Text style={styles.storeName}>{settings?.store_name ?? 'LaciLoka'}</Text>
        <Text style={styles.prompt}>Masukkan PIN Keamanan</Text>
      </View>

      <View style={styles.dotsSection}>
        <View style={styles.dotsRow}>
          {Array.from({ length: MAX_PIN_LENGTH }).map((_, index) => {
            const filled = index < pin.length;
            return (
              <View
                key={index}
                style={[
                  styles.dot,
                  filled && styles.dotFilled,
                  errorMsg ? styles.dotError : null,
                ]}
              />
            );
          })}
        </View>
        {errorMsg ? (
          <Text style={styles.errorText} testID="pin-error-text">
            {errorMsg}
          </Text>
        ) : (
          <Text style={styles.hintText}>Gunakan PIN 4 sampai 6 digit</Text>
        )}
      </View>

      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keypadRow}>
            {row.map((key) => {
              if (key === 'CLEAR') {
                return (
                  <Pressable
                    key={key}
                    onPress={handleClear}
                    accessibilityRole="button"
                    accessibilityLabel="Hapus semua PIN"
                    style={({ pressed }) => [
                      styles.keyButton,
                      styles.keyAction,
                      pressed && styles.keyPressed,
                    ]}
                  >
                    <Text style={styles.keyActionText}>Hapus</Text>
                  </Pressable>
                );
              }
              if (key === 'BACK') {
                return (
                  <Pressable
                    key={key}
                    onPress={handleBackspace}
                    accessibilityRole="button"
                    accessibilityLabel="Hapus satu digit"
                    style={({ pressed }) => [
                      styles.keyButton,
                      styles.keyAction,
                      pressed && styles.keyPressed,
                    ]}
                  >
                    <Ionicons name="backspace-outline" size={24} color={colors.card} />
                  </Pressable>
                );
              }
              return (
                <Pressable
                  key={key}
                  onPress={() => handleDigitPress(key)}
                  testID={`pin-key-${key}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Angka ${key}`}
                  style={({ pressed }) => [
                    styles.keyButton,
                    pressed && styles.keyPressed,
                  ]}
                >
                  <Text style={styles.keyDigit}>{key}</Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Button
          title="Buka"
          onPress={handleManualSubmit}
          variant="accent"
          disabled={pin.length < MIN_PIN_LENGTH}
          loading={isSubmitting}
          fullWidth
          testID="pin-submit-btn"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.obsidian,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    marginTop: spacing.md,
  },
  logo: {
    width: 72,
    height: 72,
    marginBottom: spacing.sm,
  },
  storeName: {
    ...typography.h1,
    color: colors.card,
  },
  prompt: {
    ...typography.body,
    color: colors.textMutedOnDark,
    marginTop: spacing.xs,
  },
  dotsSection: {
    alignItems: 'center',
    gap: spacing.md,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.textMutedOnDark,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  dotError: {
    borderColor: colors.dangerLight,
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerLight,
    textAlign: 'center',
  },
  hintText: {
    ...typography.caption,
    color: colors.textMutedOnDark,
    textAlign: 'center',
  },
  keypad: {
    gap: spacing.md,
    alignItems: 'center',
  },
  keypadRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
  },
  keyButton: {
    width: 80,
    height: 60,
    minWidth: 56,
    minHeight: 56,
    borderRadius: radius.md,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyAction: {
    backgroundColor: colors.textPrimary,
  },
  keyPressed: {
    backgroundColor: colors.primary,
  },
  keyDigit: {
    ...typography.display,
    ...tabularNumsStyle,
    color: colors.card,
  },
  keyActionText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  footer: {
    paddingBottom: spacing.md,
  },
});
