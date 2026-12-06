import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Input, Modal } from '../common';
import {
  colors,
  fontFamilies,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import { normalizeRecoveryCode } from '../../services/pinService';
import { sanitizePinInput, sanitizeRecoveryCodeInput } from '../../utils/inputSanitizer';

export type RecoveryStep = 'verify' | 'reset' | 'done';

export interface PinRecoveryModalProps {
  visible: boolean;
  step: RecoveryStep;
  title: string;
  hasRecoveryHash: boolean;
  pinLength: number;
  recoveryCodeInput: string;
  onChangeRecoveryCode: (val: string) => void;
  newPinInput: string;
  onChangeNewPin: (val: string) => void;
  confirmNewPinInput: string;
  onChangeConfirmNewPin: (val: string) => void;
  freshRecoveryCode: string;
  isLockedOut: boolean;
  remainingLockSeconds: number;
  recoveryError: string | null;
  recoverySubmitting: boolean;
  onClose: () => void;
  onVerifyRecoveryCode: () => void;
  onSaveRecoveredPin: () => void;
  onFinishRecovery: () => void;
}

export function PinRecoveryModal({
  visible,
  step,
  title,
  hasRecoveryHash,
  pinLength,
  recoveryCodeInput,
  onChangeRecoveryCode,
  newPinInput,
  onChangeNewPin,
  confirmNewPinInput,
  onChangeConfirmNewPin,
  freshRecoveryCode,
  isLockedOut,
  remainingLockSeconds,
  recoveryError,
  recoverySubmitting,
  onClose,
  onVerifyRecoveryCode,
  onSaveRecoveredPin,
  onFinishRecovery,
}: PinRecoveryModalProps) {
  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title={title}
      showCloseButton={step !== 'done'}
      closeOnBackdropPress={step !== 'done'}
      testID="pin-recovery-modal"
    >
      {step === 'verify' ? (
        <View style={styles.modalBody}>
          {!hasRecoveryHash ? (
            <>
              <View style={styles.warningBox}>
                <Ionicons name="alert-circle-outline" size={20} color={colors.warningText} />
                <Text style={styles.warningText}>
                  Kode Pemulihan belum pernah dikonfigurasi untuk PIN lama ini. Reset PIN offline
                  hanya tersedia untuk PIN yang sudah memiliki Kode Pemulihan 8 karakter dari menu
                  Pengaturan.
                </Text>
              </View>
              <Button title="Tutup" variant="outline" onPress={onClose} fullWidth />
            </>
          ) : (
            <>
              <Text style={styles.modalDesc}>
                Masukkan Kode Pemulihan 8 karakter yang Anda catat saat mengaktifkan PIN. Proses
                ini bekerja 100% offline tanpa menghapus data toko.
              </Text>

              <Input
                label="Kode Pemulihan (8 Karakter)"
                placeholder="Contoh: A7K9-M2P4"
                value={recoveryCodeInput}
                onChangeText={(text) => onChangeRecoveryCode(sanitizeRecoveryCodeInput(text))}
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
                <Button title="Batal" variant="outline" onPress={onClose} style={styles.flex1} />
                <Button
                  title="Verifikasi Kode"
                  variant="primary"
                  onPress={onVerifyRecoveryCode}
                  loading={recoverySubmitting}
                  disabled={isLockedOut || normalizeRecoveryCode(recoveryCodeInput).length < 8}
                  style={styles.flex1}
                  testID="verify-recovery-code-btn"
                />
              </View>
            </>
          )}
        </View>
      ) : step === 'reset' ? (
        <View style={styles.modalBody}>
          <Text style={styles.modalDesc}>
            Kode Pemulihan cocok. Buat PIN baru tepat 6 angka untuk mengunci aplikasi.
          </Text>

          <Input
            label="PIN Baru (6 Angka)"
            placeholder="Contoh: 123456"
            value={newPinInput}
            onChangeText={(text) => onChangeNewPin(sanitizePinInput(text, pinLength))}
            keyboardType="numeric"
            secureTextEntry
            maxLength={pinLength}
            testID="recovery-new-pin-input"
          />

          <Input
            label="Konfirmasi PIN Baru (6 Angka)"
            placeholder="Ulangi 6 angka PIN baru"
            value={confirmNewPinInput}
            onChangeText={(text) => onChangeConfirmNewPin(sanitizePinInput(text, pinLength))}
            keyboardType="numeric"
            secureTextEntry
            maxLength={pinLength}
            testID="recovery-confirm-pin-input"
          />

          {recoveryError ? (
            <View style={styles.inlineErrorBox}>
              <Text style={styles.inlineErrorText}>{recoveryError}</Text>
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button title="Batal" variant="outline" onPress={onClose} style={styles.flex1} />
            <Button
              title="Simpan PIN Baru"
              variant="primary"
              onPress={onSaveRecoveredPin}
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
              PIN baru aktif dan Kode Pemulihan lama sudah tidak berlaku. Catat kode baru di bawah
              ini di tempat aman sebagai cadangan offline.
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
            onPress={onFinishRecovery}
            fullWidth
            testID="confirm-recovery-done-btn"
          />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBody: {
    gap: spacing.md,
  },
  modalDesc: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    color: colors.warningText,
    flex: 1,
    lineHeight: 18,
  },
  inlineErrorBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  inlineErrorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flex1: {
    flex: 1,
  },
  recoveryCodeBox: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  recoveryCodeLabel: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: fontFamilies.bold,
    letterSpacing: 0.8,
  },
  recoveryCodeValue: {
    fontSize: 24,
    lineHeight: 32,
    fontFamily: fontFamilies.bold,
    color: colors.textPrimary,
    letterSpacing: 2,
  },
});
