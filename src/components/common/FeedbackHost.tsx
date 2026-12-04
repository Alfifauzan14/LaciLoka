import React, { useState } from 'react';
import {
  Modal as RNModal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  colors,
  radius,
  spacing,
  touchTarget,
  typography,
} from '../../constants/theme';
import { useFeedbackStore, type ToastType } from '../../store/useFeedbackStore';
import { Button } from './Button';

function getToastPalette(type: ToastType) {
  switch (type) {
    case 'success':
      return {
        bg: colors.successSoft,
        border: colors.success,
        text: colors.successText,
        icon: 'checkmark-circle' as const,
      };
    case 'error':
      return {
        bg: colors.dangerSoft,
        border: colors.dangerBorder,
        text: colors.dangerText,
        icon: 'alert-circle' as const,
      };
    case 'warning':
      return {
        bg: colors.warningSoft,
        border: colors.accentDark,
        text: colors.warningText,
        icon: 'warning' as const,
      };
    default:
      return {
        bg: colors.primarySoft,
        border: colors.primary,
        text: colors.primaryDark,
        icon: 'information-circle' as const,
      };
  }
}

export const FeedbackHost: React.FC = () => {
  const insets = useSafeAreaInsets();
  const toast = useFeedbackStore((s) => s.toast);
  const hideToast = useFeedbackStore((s) => s.hideToast);
  const confirm = useFeedbackStore((s) => s.confirm);
  const hideConfirm = useFeedbackStore((s) => s.hideConfirm);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const handleConfirmPress = async () => {
    if (!confirm) return;
    const action = confirm.onConfirm;
    if (!action) {
      hideConfirm();
      return;
    }
    try {
      setConfirmLoading(true);
      await action();
    } finally {
      setConfirmLoading(false);
      hideConfirm();
    }
  };

  return (
    <>
      {toast ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.toastWrap,
            { bottom: Math.max(insets.bottom + 84, 88) },
          ]}
        >
          {(() => {
            const palette = getToastPalette(toast.type);
            return (
              <View
                accessibilityLiveRegion="polite"
                accessibilityRole="alert"
                testID="app-feedback-toast"
                style={[
                  styles.toastCard,
                  { backgroundColor: palette.bg, borderColor: palette.border },
                ]}
              >
                <Ionicons name={palette.icon} size={22} color={palette.text} />
                <View style={styles.toastBody}>
                  <Text style={[styles.toastTitle, { color: palette.text }]}>
                    {toast.title}
                  </Text>
                  {toast.message ? (
                    <Text style={[styles.toastMessage, { color: palette.text }]}>
                      {toast.message}
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={hideToast}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup notifikasi"
                  style={styles.toastCloseBtn}
                >
                  <Ionicons name="close" size={18} color={palette.text} />
                </Pressable>
              </View>
            );
          })()}
        </View>
      ) : null}

      <RNModal
        visible={Boolean(confirm)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!confirmLoading) hideConfirm();
        }}
      >
        <View style={styles.confirmBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!confirmLoading) hideConfirm();
            }}
            accessibilityLabel="Tutup dialog konfirmasi"
          />
          {confirm ? (
            <View
              accessibilityRole="alert"
              testID="app-confirm-dialog"
              style={styles.confirmCard}
            >
              <View style={styles.confirmHeader}>
                <View
                  style={[
                    styles.confirmIconWrap,
                    confirm.destructive ? styles.confirmIconDanger : styles.confirmIconPrimary,
                  ]}
                >
                  <Ionicons
                    name={confirm.destructive ? 'warning-outline' : 'help-circle-outline'}
                    size={22}
                    color={confirm.destructive ? colors.dangerText : colors.primary}
                  />
                </View>
                <Text style={styles.confirmTitle}>{confirm.title}</Text>
              </View>
              <Text style={styles.confirmMessage}>{confirm.message}</Text>
              <View style={styles.confirmActions}>
                {!confirm.hideCancel ? (
                  <Button
                    title={confirm.cancelText ?? 'Batal'}
                    variant="outline"
                    onPress={hideConfirm}
                    disabled={confirmLoading}
                    style={styles.confirmBtn}
                  />
                ) : null}
                <Button
                  title={confirm.confirmText ?? 'Ya, Lanjutkan'}
                  variant={confirm.destructive ? 'danger' : 'primary'}
                  onPress={() => void handleConfirmPress()}
                  loading={confirmLoading}
                  style={styles.confirmBtn}
                />
              </View>
            </View>
          ) : null}
        </View>
      </RNModal>
    </>
  );
};

const styles = StyleSheet.create({
  toastWrap: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 9999,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    elevation: 6,
    shadowColor: colors.obsidian,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
  },
  toastBody: {
    flex: 1,
    gap: 2,
  },
  toastTitle: {
    ...typography.bodyBold,
  },
  toastMessage: {
    ...typography.caption,
  },
  toastCloseBtn: {
    minWidth: touchTarget.minWidth - 12,
    minHeight: touchTarget.minHeight - 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  confirmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  confirmIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmIconPrimary: {
    backgroundColor: colors.primarySoft,
  },
  confirmIconDanger: {
    backgroundColor: colors.dangerSoft,
  },
  confirmTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    flex: 1,
  },
  confirmMessage: {
    ...typography.body,
    color: colors.textSecondary,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  confirmBtn: {
    flex: 1,
  },
});
