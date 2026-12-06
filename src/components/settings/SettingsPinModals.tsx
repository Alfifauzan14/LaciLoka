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
import { sanitizePinInput } from '../../utils/inputSanitizer';

export type PinSettingsModalMode = 'enable' | 'disable' | 'change' | 'regenerate_recovery';

export interface SettingsPinModalsProps {
  pinModalOpen: boolean;
  pinModalMode: PinSettingsModalMode;
  pinModalTitle: string;
  pinSubmitLabel: string;
  pinLength: number;
  currentPinInput: string;
  onChangeCurrentPin: (val: string) => void;
  pinInput: string;
  onChangePin: (val: string) => void;
  pinConfirm: string;
  onChangePinConfirm: (val: string) => void;
  pinError: string | null;
  savingPin: boolean;
  onClosePinModal: () => void;
  onConfirmPin: () => void;
  recoveryModalOpen: boolean;
  recoveryModalContext: 'enable' | 'change' | 'regenerate';
  generatedRecoveryCode: string;
  onAcknowledgeRecovery: () => void;
}

export function SettingsPinModals({
  pinModalOpen,
  pinModalMode,
  pinModalTitle,
  pinSubmitLabel,
  pinLength,
  currentPinInput,
  onChangeCurrentPin,
  pinInput,
  onChangePin,
  pinConfirm,
  onChangePinConfirm,
  pinError,
  savingPin,
  onClosePinModal,
  onConfirmPin,
  recoveryModalOpen,
  recoveryModalContext,
  generatedRecoveryCode,
  onAcknowledgeRecovery,
}: SettingsPinModalsProps) {
  return (
    <>
      <Modal
        visible={pinModalOpen}
        onClose={onClosePinModal}
        title={pinModalTitle}
        testID="pin-settings-modal"
      >
        <View style={styles.modalBody}>
          {pinModalMode === 'regenerate_recovery' ? (
            <Text style={styles.modalHint}>
              Masukkan PIN 6 angka saat ini untuk membuat Kode Pemulihan 8 karakter baru. Kode
              Pemulihan lama tidak akan berlaku lagi.
            </Text>
          ) : null}

          {(pinModalMode === 'disable' ||
            pinModalMode === 'change' ||
            pinModalMode === 'regenerate_recovery') && (
            <Input
              label="PIN Saat Ini (6 Angka)"
              value={currentPinInput}
              onChangeText={(text) => onChangeCurrentPin(sanitizePinInput(text, pinLength))}
              keyboardType="numeric"
              secureTextEntry
              maxLength={pinLength}
              placeholder="Masukkan 6 angka PIN saat ini"
              testID="settings-current-pin-input"
            />
          )}

          {(pinModalMode === 'enable' || pinModalMode === 'change') && (
            <>
              <Input
                label="PIN Baru (6 Angka)"
                value={pinInput}
                onChangeText={(text) => onChangePin(sanitizePinInput(text, pinLength))}
                keyboardType="numeric"
                secureTextEntry
                maxLength={pinLength}
                placeholder="Contoh: 123456"
                testID="settings-new-pin-input"
              />
              <Input
                label="Konfirmasi PIN Baru (6 Angka)"
                value={pinConfirm}
                onChangeText={(text) => onChangePinConfirm(sanitizePinInput(text, pinLength))}
                keyboardType="numeric"
                secureTextEntry
                maxLength={pinLength}
                placeholder="Ketik ulang 6 angka PIN baru"
                testID="settings-confirm-pin-input"
              />
            </>
          )}

          {pinError ? (
            <View style={styles.inlineErrorBox}>
              <Text style={styles.inlineErrorText}>{pinError}</Text>
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={onClosePinModal}
              style={styles.flex1}
            />
            <Button
              title={pinSubmitLabel}
              variant={pinModalMode === 'disable' ? 'danger' : 'primary'}
              onPress={onConfirmPin}
              loading={savingPin}
              style={styles.flex1}
              testID="settings-pin-submit-btn"
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={recoveryModalOpen}
        onClose={() => undefined}
        title="Kode Pemulihan PIN"
        showCloseButton={false}
        closeOnBackdropPress={false}
        testID="recovery-code-modal"
      >
        <View style={styles.modalBody}>
          <View style={styles.recoveryWarnBox}>
            <Ionicons name="key-outline" size={20} color={colors.warningText} />
            <Text style={styles.recoveryWarnText}>
              {recoveryModalContext === 'regenerate'
                ? 'Kode Pemulihan baru berhasil dibuat dan kode lama sudah tidak berlaku. Catat kode ini di tempat aman.'
                : 'Catat kode ini di tempat aman. Kode ini satu-satunya cara mereset PIN secara offline jika Anda lupa.'}
            </Text>
          </View>

          <View style={styles.recoveryCodeCard}>
            <Text style={styles.recoveryCodeCaption}>KODE PEMULIHAN 8 KARAKTER</Text>
            <Text
              style={[styles.recoveryCodeText, tabularNumsStyle]}
              selectable
              testID="generated-recovery-code"
            >
              {generatedRecoveryCode}
            </Text>
          </View>

          <Button
            title="Saya Sudah Mencatat"
            variant="primary"
            onPress={onAcknowledgeRecovery}
            fullWidth
            testID="ack-recovery-code-btn"
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  modalBody: {
    gap: spacing.md,
  },
  modalHint: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 20,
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
  recoveryWarnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  recoveryWarnText: {
    ...typography.caption,
    color: colors.warningText,
    flex: 1,
    lineHeight: 18,
  },
  recoveryCodeCard: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  recoveryCodeCaption: {
    ...typography.caption,
    color: colors.primary,
    fontFamily: fontFamilies.bold,
    letterSpacing: 0.8,
  },
  recoveryCodeText: {
    fontSize: 24,
    lineHeight: 32,
    fontFamily: fontFamilies.bold,
    color: colors.textPrimary,
    letterSpacing: 2,
  },
});
