import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Button, Input, Modal } from '../../components/common';
import {
  PIN_LENGTH,
  PIN_LOCKOUT_MS,
  PIN_MAX_FAILED_ATTEMPTS,
} from '../../constants/config';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import {
  generateRecoveryCode,
  hashPin,
  hashRecoveryCode,
  isValidSixDigitPin,
  normalizeRecoveryCode,
  verifyPinCode,
  verifyRecoveryCode,
} from '../../services/pinService';
import { showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { sanitizePinInput, sanitizeRecoveryCodeInput } from '../../utils/inputSanitizer';

type Props = NativeStackScreenProps<RootStackParamList, 'PinLock'>;
type RecoveryStep = 'verify' | 'reset' | 'done';

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['CLEAR', '0', 'BACK'],
] as const;

export function PinLockScreen({ navigation, route }: Props) {
  const returnBack = route.params?.returnBack ?? false;
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [remainingLockSeconds, setRemainingLockSeconds] = useState(0);

  // Offline recovery modal states
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState<RecoveryStep>('verify');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [freshRecoveryCode, setFreshRecoveryCode] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);

  const pinRef = useRef('');
  const verifySeqRef = useRef(0);
  const unlockedRef = useRef(false);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const syncLockoutCountdown = useCallback(() => {
    const lockedUntil = useSettingsStore.getState().settings?.pin_locked_until ?? 0;
    const diffMs = lockedUntil - Date.now();
    if (diffMs > 0) {
      setRemainingLockSeconds(Math.ceil(diffMs / 1000));
    } else {
      setRemainingLockSeconds(0);
    }
  }, []);

  useEffect(() => {
    syncLockoutCountdown();
    const timer = setInterval(syncLockoutCountdown, 1000);
    return () => clearInterval(timer);
  }, [settings?.pin_locked_until, syncLockoutCountdown]);

  const isLockedOut = remainingLockSeconds > 0;

  const triggerDotsShake = useCallback(() => {
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);

  const recordFailedAttempt = useCallback((): { locked: boolean; remainingAttempts: number } => {
    const latest = useSettingsStore.getState().settings;
    const nextAttempts = (latest?.pin_failed_attempts ?? 0) + 1;

    if (nextAttempts >= PIN_MAX_FAILED_ATTEMPTS) {
      const lockedUntil = Date.now() + PIN_LOCKOUT_MS;
      updateSettings({
        pin_failed_attempts: 0,
        pin_locked_until: lockedUntil,
      });
      setRemainingLockSeconds(Math.ceil(PIN_LOCKOUT_MS / 1000));
      return { locked: true, remainingAttempts: 0 };
    }

    updateSettings({ pin_failed_attempts: nextAttempts });
    return {
      locked: false,
      remainingAttempts: PIN_MAX_FAILED_ATTEMPTS - nextAttempts,
    };
  }, [updateSettings]);

  const clearFailedAttempts = useCallback(() => {
    const latest = useSettingsStore.getState().settings;
    if ((latest?.pin_failed_attempts ?? 0) > 0 || (latest?.pin_locked_until ?? 0) > 0) {
      updateSettings({
        pin_failed_attempts: 0,
        pin_locked_until: 0,
      });
    }
    setRemainingLockSeconds(0);
  }, [updateSettings]);

  const unlockAndProceed = useCallback(() => {
    if (unlockedRef.current) return;
    unlockedRef.current = true;
    clearFailedAttempts();
    if (returnBack && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.replace('MainTabs');
  }, [clearFailedAttempts, navigation, returnBack]);

  const verifyCandidate = useCallback(
    async (candidatePin: string, seq: number) => {
      if (unlockedRef.current) return;
      setIsSubmitting(true);
      try {
        const latestSettings = useSettingsStore.getState().settings;
        const valid = await verifyPinCode(candidatePin, latestSettings?.pin_hash ?? null);
        if (unlockedRef.current) return;

        if (valid) {
          unlockAndProceed();
          return;
        }

        if (seq === verifySeqRef.current && pinRef.current === candidatePin) {
          triggerDotsShake();
          const { locked, remainingAttempts } = recordFailedAttempt();
          if (locked) {
            setErrorMsg(null);
          } else {
            setErrorMsg(
              `PIN salah. Sisa percobaan: ${remainingAttempts} kali sebelum jeda 30 detik.`
            );
          }
          pinRef.current = '';
          setPin('');
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [recordFailedAttempt, triggerDotsShake, unlockAndProceed]
  );

  const handleDigitPress = (digit: string) => {
    if (unlockedRef.current || isLockedOut || isSubmitting) return;
    if (pinRef.current.length >= PIN_LENGTH) return;
    setErrorMsg(null);

    const nextPin = pinRef.current + digit;
    pinRef.current = nextPin;
    setPin(nextPin);

    if (nextPin.length === PIN_LENGTH) {
      const seq = ++verifySeqRef.current;
      void verifyCandidate(nextPin, seq);
    }
  };

  const handleBackspace = () => {
    if (unlockedRef.current || isLockedOut || isSubmitting || pinRef.current.length === 0) return;
    verifySeqRef.current += 1;
    setErrorMsg(null);
    const nextPin = pinRef.current.slice(0, -1);
    pinRef.current = nextPin;
    setPin(nextPin);
  };

  const handleClear = () => {
    if (unlockedRef.current || isLockedOut || isSubmitting) return;
    verifySeqRef.current += 1;
    setErrorMsg(null);
    pinRef.current = '';
    setPin('');
  };

  const openRecoveryModal = () => {
    setRecoveryStep('verify');
    setRecoveryCodeInput('');
    setNewPinInput('');
    setConfirmNewPinInput('');
    setFreshRecoveryCode('');
    setRecoveryError(null);
    setRecoverySubmitting(false);
    setRecoveryModalOpen(true);
  };

  const closeRecoveryModal = () => {
    if (recoveryStep === 'done') return;
    setRecoveryError(null);
    setRecoveryModalOpen(false);
  };

  const handleVerifyRecoveryCode = async () => {
    if (isLockedOut) return;
    setRecoveryError(null);

    const normalized = normalizeRecoveryCode(recoveryCodeInput);
    if (normalized.length !== 8) {
      setRecoveryError('Masukkan Kode Pemulihan tepat 8 karakter (format XXXX-XXXX).');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const latestHash = useSettingsStore.getState().settings?.pin_recovery_hash ?? null;
      const valid = await verifyRecoveryCode(recoveryCodeInput, latestHash);
      if (!valid) {
        const { locked, remainingAttempts } = recordFailedAttempt();
        if (locked) {
          setRecoveryError(null);
        } else {
          setRecoveryError(
            `Kode Pemulihan tidak cocok. Sisa percobaan: ${remainingAttempts} kali.`
          );
        }
        return;
      }

      clearFailedAttempts();
      setRecoveryError(null);
      setRecoveryStep('reset');
    } catch {
      setRecoveryError('Gagal memverifikasi Kode Pemulihan. Coba lagi.');
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleSaveRecoveredPin = async () => {
    setRecoveryError(null);
    const cleanNewPin = sanitizePinInput(newPinInput, PIN_LENGTH);
    const cleanConfirm = sanitizePinInput(confirmNewPinInput, PIN_LENGTH);

    if (!isValidSixDigitPin(cleanNewPin)) {
      setRecoveryError(`PIN baru harus tepat ${PIN_LENGTH} digit angka.`);
      return;
    }
    if (cleanNewPin !== cleanConfirm) {
      setRecoveryError('Konfirmasi PIN baru tidak sama.');
      return;
    }

    setRecoverySubmitting(true);
    try {
      const nextPinHash = await hashPin(cleanNewPin);
      const nextRecoveryCode = generateRecoveryCode();
      const nextRecoveryHash = await hashRecoveryCode(nextRecoveryCode);

      updateSettings({
        pin_enabled: 1,
        pin_hash: nextPinHash,
        pin_recovery_hash: nextRecoveryHash,
        pin_failed_attempts: 0,
        pin_locked_until: 0,
      });

      setFreshRecoveryCode(nextRecoveryCode);
      setRecoveryStep('done');
    } catch {
      setRecoveryError('Gagal menyimpan PIN baru. Coba lagi.');
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const handleFinishRecovery = () => {
    setRecoveryModalOpen(false);
    showToast('success', 'PIN Diperbarui', 'PIN baru dan Kode Pemulihan baru telah disimpan.');
    unlockAndProceed();
  };

  const hasRecoveryHash = Boolean(settings?.pin_recovery_hash);
  const storeName = settings?.store_name?.trim() || 'LaciLoka';

  const recoveryModalTitle =
    recoveryStep === 'verify'
      ? 'Pemulihan PIN Offline'
      : recoveryStep === 'reset'
        ? 'Buat PIN 6 Angka Baru'
        : 'Catat Kode Pemulihan Baru Anda';

  return (
    <SafeAreaView style={styles.safeArea} testID="pin-lock-screen">
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.lockBadge}>
              <Ionicons name="lock-closed" size={24} color={colors.primary} />
            </View>
            <Text style={styles.storeName} numberOfLines={1}>
              {storeName}
            </Text>
            <Text style={styles.heading}>Masukkan PIN 6 Angka</Text>
            <Text style={styles.subtitle}>
              Buka akses kasir dan data usaha Anda
            </Text>
          </View>

          <View style={styles.dotsSection}>
            <Animated.View
              style={[
                styles.dotsRow,
                { transform: [{ translateX: shakeAnim }] },
              ]}
              accessibilityLabel={`${pin.length} dari ${PIN_LENGTH} digit PIN terisi`}
            >
              {Array.from({ length: PIN_LENGTH }).map((_, index) => {
                const filled = index < pin.length;
                const hasErr = Boolean(errorMsg) || isLockedOut;
                return (
                  <View
                    key={index}
                    testID={`pin-dot-${index}`}
                    style={[
                      styles.dot,
                      filled && styles.dotFilled,
                      hasErr && !filled && styles.dotError,
                      hasErr && filled && styles.dotFilledError,
                    ]}
                  />
                );
              })}
            </Animated.View>

            {isLockedOut ? (
              <View style={styles.lockoutBanner} testID="pin-lockout-banner">
                <Ionicons name="time-outline" size={16} color={colors.dangerText} />
                <Text style={[styles.lockoutText, tabularNumsStyle]} testID="pin-error-text">
                  Terlalu banyak percobaan. Coba lagi dalam {remainingLockSeconds} detik.
                </Text>
              </View>
            ) : errorMsg ? (
              <Text style={styles.errorText} testID="pin-error-text">
                {errorMsg}
              </Text>
            ) : (
              <Text style={styles.hintText}>
                PIN otomatis diperiksa saat 6 angka lengkap
              </Text>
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
                        disabled={isLockedOut || isSubmitting}
                        accessibilityRole="button"
                        accessibilityLabel="Hapus semua PIN"
                        testID="pin-key-clear"
                        style={({ pressed }) => [
                          styles.keyButton,
                          styles.keySecondary,
                          pressed && !isLockedOut && styles.keyPressed,
                          (isLockedOut || isSubmitting) && styles.keyDisabled,
                        ]}
                      >
                        {({ pressed }) => (
                          <Text
                            style={[
                              styles.keyActionText,
                              pressed && !isLockedOut && styles.keyTextPressed,
                            ]}
                          >
                            Hapus
                          </Text>
                        )}
                      </Pressable>
                    );
                  }
                  if (key === 'BACK') {
                    return (
                      <Pressable
                        key={key}
                        onPress={handleBackspace}
                        disabled={isLockedOut || isSubmitting}
                        accessibilityRole="button"
                        accessibilityLabel="Hapus satu angka"
                        testID="pin-key-back"
                        style={({ pressed }) => [
                          styles.keyButton,
                          styles.keySecondary,
                          pressed && !isLockedOut && styles.keyPressed,
                          (isLockedOut || isSubmitting) && styles.keyDisabled,
                        ]}
                      >
                        {({ pressed }) => (
                          <Ionicons
                            name="backspace-outline"
                            size={22}
                            color={
                              pressed && !isLockedOut ? colors.primary : colors.textPrimary
                            }
                          />
                        )}
                      </Pressable>
                    );
                  }
                  return (
                    <Pressable
                      key={key}
                      onPress={() => handleDigitPress(key)}
                      disabled={isLockedOut || isSubmitting}
                      testID={`pin-key-${key}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Angka ${key}`}
                      style={({ pressed }) => [
                        styles.keyButton,
                        pressed && !isLockedOut && styles.keyPressed,
                        (isLockedOut || isSubmitting) && styles.keyDisabled,
                      ]}
                    >
                      {({ pressed }) => (
                        <Text
                          style={[
                            styles.keyDigit,
                            pressed && !isLockedOut && styles.keyTextPressed,
                          ]}
                        >
                          {key}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <Pressable
            onPress={openRecoveryModal}
            accessibilityRole="button"
            accessibilityLabel="Lupa PIN"
            testID="forgot-pin-btn"
            style={({ pressed }) => [
              styles.forgotButton,
              pressed && styles.forgotButtonPressed,
            ]}
          >
            <Text style={styles.forgotText}>Lupa PIN?</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={recoveryModalOpen}
        onClose={closeRecoveryModal}
        title={recoveryModalTitle}
        showCloseButton={recoveryStep !== 'done'}
        closeOnBackdropPress={recoveryStep !== 'done'}
        testID="pin-recovery-modal"
      >
        {recoveryStep === 'verify' ? (
          <View style={styles.modalBody}>
            {!hasRecoveryHash ? (
              <>
                <View style={styles.warningBox}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.warningText} />
                  <Text style={styles.warningText}>
                    Kode Pemulihan belum pernah dikonfigurasi untuk PIN lama ini. Reset PIN
                    offline hanya tersedia untuk PIN yang sudah memiliki Kode Pemulihan 8
                    karakter dari menu Pengaturan.
                  </Text>
                </View>
                <Button
                  title="Tutup"
                  variant="outline"
                  onPress={closeRecoveryModal}
                  fullWidth
                />
              </>
            ) : (
              <>
                <Text style={styles.modalDesc}>
                  Masukkan Kode Pemulihan 8 karakter yang Anda catat saat mengaktifkan PIN.
                  Proses ini bekerja 100% offline tanpa menghapus data toko.
                </Text>

                <Input
                  label="Kode Pemulihan (8 Karakter)"
                  placeholder="Contoh: A7K9-M2P4"
                  value={recoveryCodeInput}
                  onChangeText={(text) => {
                    setRecoveryCodeInput(sanitizeRecoveryCodeInput(text));
                    if (recoveryError) setRecoveryError(null);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={9}
                  editable={!isLockedOut && !recoverySubmitting}
                  testID="recovery-code-input"
                />

                {isLockedOut ? (
                  <View style={styles.inlineErrorBox}>
                    <Text style={[styles.inlineErrorText, tabularNumsStyle]}>
                      Terlalu banyak percobaan. Coba lagi dalam {remainingLockSeconds} detik.
                    </Text>
                  </View>
                ) : recoveryError ? (
                  <View style={styles.inlineErrorBox}>
                    <Text style={styles.inlineErrorText}>{recoveryError}</Text>
                  </View>
                ) : null}

                <View style={styles.modalActions}>
                  <Button
                    title="Batal"
                    variant="outline"
                    onPress={closeRecoveryModal}
                    style={styles.flex1}
                  />
                  <Button
                    title="Verifikasi Kode"
                    variant="primary"
                    onPress={() => void handleVerifyRecoveryCode()}
                    loading={recoverySubmitting}
                    disabled={isLockedOut || normalizeRecoveryCode(recoveryCodeInput).length < 8}
                    style={styles.flex1}
                    testID="verify-recovery-code-btn"
                  />
                </View>
              </>
            )}
          </View>
        ) : recoveryStep === 'reset' ? (
          <View style={styles.modalBody}>
            <Text style={styles.modalDesc}>
              Kode Pemulihan cocok. Buat PIN baru tepat 6 angka untuk mengunci aplikasi.
            </Text>

            <Input
              label="PIN Baru (6 Angka)"
              placeholder="Contoh: 123456"
              value={newPinInput}
              onChangeText={(text) => {
                setNewPinInput(sanitizePinInput(text, PIN_LENGTH));
                if (recoveryError) setRecoveryError(null);
              }}
              keyboardType="numeric"
              secureTextEntry
              maxLength={PIN_LENGTH}
              testID="recovery-new-pin-input"
            />

            <Input
              label="Konfirmasi PIN Baru (6 Angka)"
              placeholder="Ulangi 6 angka PIN baru"
              value={confirmNewPinInput}
              onChangeText={(text) => {
                setConfirmNewPinInput(sanitizePinInput(text, PIN_LENGTH));
                if (recoveryError) setRecoveryError(null);
              }}
              keyboardType="numeric"
              secureTextEntry
              maxLength={PIN_LENGTH}
              testID="recovery-confirm-pin-input"
            />

            {recoveryError ? (
              <View style={styles.inlineErrorBox}>
                <Text style={styles.inlineErrorText}>{recoveryError}</Text>
              </View>
            ) : null}

            <View style={styles.modalActions}>
              <Button
                title="Batal"
                variant="outline"
                onPress={closeRecoveryModal}
                style={styles.flex1}
              />
              <Button
                title="Simpan PIN Baru"
                variant="primary"
                onPress={() => void handleSaveRecoveredPin()}
                loading={recoverySubmitting}
                style={styles.flex1}
                testID="save-recovered-pin-btn"
              />
            </View>
          </View>
        ) : (
          <View style={styles.modalBody}>
            <View style={styles.warningBox}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.warningText} />
              <Text style={styles.warningText}>
                PIN baru aktif dan Kode Pemulihan lama sudah tidak berlaku. Catat kode baru
                di bawah ini di tempat aman sebagai cadangan offline.
              </Text>
            </View>

            <View style={styles.recoveryCodeBox}>
              <Text style={styles.recoveryCodeLabel}>KODE PEMULIHAN BARU</Text>
              <Text
                style={[styles.recoveryCodeValue, tabularNumsStyle]}
                selectable
                testID="new-recovery-code-text"
              >
                {freshRecoveryCode}
              </Text>
            </View>

            <Button
              title="Saya Sudah Mencatat & Masuk"
              variant="primary"
              onPress={handleFinishRecovery}
              fullWidth
              testID="confirm-recovery-done-btn"
            />
          </View>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    alignItems: 'center',
    gap: spacing.lg,
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  lockBadge: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  storeName: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  heading: {
    ...typography.h1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  dotsSection: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  dotFilled: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dotError: {
    borderColor: colors.danger,
  },
  dotFilledError: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  lockoutBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    width: '100%',
    justifyContent: 'center',
  },
  lockoutText: {
    ...typography.caption,
    color: colors.dangerText,
    flexShrink: 1,
    textAlign: 'center',
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
    textAlign: 'center',
  },
  hintText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  keypad: {
    width: '100%',
    gap: spacing.sm,
    alignItems: 'center',
  },
  keypadRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    width: '100%',
  },
  keyButton: {
    flex: 1,
    maxWidth: 92,
    height: 56,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySecondary: {
    backgroundColor: colors.canvas,
  },
  keyPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  keyDisabled: {
    opacity: 0.45,
    backgroundColor: colors.disabledBg,
  },
  keyDigit: {
    ...typography.h1,
    fontSize: 22,
    ...tabularNumsStyle,
    color: colors.textPrimary,
  },
  keyActionText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  keyTextPressed: {
    color: colors.primary,
  },
  forgotButton: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotButtonPressed: {
    backgroundColor: colors.primarySoft,
  },
  forgotText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalDesc: {
    ...typography.body,
    color: colors.textSecondary,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    color: colors.warningText,
    flex: 1,
  },
  inlineErrorBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  inlineErrorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  recoveryCodeBox: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  recoveryCodeLabel: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  recoveryCodeValue: {
    ...typography.display,
    color: colors.primaryDark,
    letterSpacing: 2,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
});
