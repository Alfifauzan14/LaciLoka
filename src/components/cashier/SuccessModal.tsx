import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import { printReceipt } from '../../services/printerService';
import { shareReceiptToWhatsApp } from '../../services/whatsappService';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import type {
  StoreSettings,
  Transaction,
  TransactionDetail,
} from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import { PrintableReceiptView } from '../receipt/PrintableReceiptView';

interface SuccessModalProps {
  visible: boolean;
  detail: TransactionDetail | null;
  settings: StoreSettings | null;
  onNewTransaction: () => void;
  onOpenPrinterSettings?: () => void;
}

function getTxSummary(detail: TransactionDetail): Transaction {
  const maybeWrapped = detail as unknown as { transaction?: Transaction };
  return maybeWrapped.transaction ?? detail;
}

export const SuccessModal: React.FC<SuccessModalProps> = ({
  visible,
  detail,
  settings,
  onNewTransaction,
  onOpenPrinterSettings,
}) => {
  const receiptViewRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  if (!detail || !settings) return null;

  const tx = getTxSummary(detail);

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      const result = await printReceipt(detail, settings);
      if (result.ok) {
        showToast(
          'success',
          'Struk Dicetak',
          result.message || 'Struk dikirim ke printer Bluetooth.'
        );
      } else if (onOpenPrinterSettings) {
        showConfirm({
          title: 'Gagal Cetak Struk',
          message:
            result.message ||
            'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.',
          confirmText: 'Pengaturan Printer',
          cancelText: 'Tutup',
          onConfirm: onOpenPrinterSettings,
        });
      } else {
        showToast(
          'error',
          'Gagal Cetak Struk',
          result.message || 'Printer belum terhubung.'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.';
      if (onOpenPrinterSettings) {
        showConfirm({
          title: 'Gagal Cetak Struk',
          message: msg,
          confirmText: 'Pengaturan Printer',
          cancelText: 'Tutup',
          onConfirm: onOpenPrinterSettings,
        });
      } else {
        showToast('error', 'Gagal Cetak Struk', msg);
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    setIsSharing(true);
    try {
      let imageUri: string | null = null;
      if (Platform.OS !== 'web' && receiptViewRef.current) {
        try {
           
          const viewShot = require('react-native-view-shot') as {
            captureRef: (
              ref: React.RefObject<React.ComponentRef<typeof View> | null>,
              opts: { format: 'png'; quality: number }
            ) => Promise<string>;
          };
          imageUri = await viewShot.captureRef(receiptViewRef, {
            format: 'png',
            quality: 0.95,
          });
        } catch {
          imageUri = null;
        }
      }
      const result = await shareReceiptToWhatsApp(detail, settings, imageUri);
      if (!result.ok) {
        showToast(
          'error',
          'Gagal Kirim Struk',
          result.message || 'Tidak dapat membagikan struk ke WhatsApp.'
        );
      } else if (result.message) {
        showToast('success', 'Struk Siap Dikirim', result.message);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Tidak dapat membagikan struk ke WhatsApp.';
      showToast('error', 'Gagal Kirim Struk', msg);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onNewTransaction}
    >
      <View style={styles.backdrop}>
        {/* Rendered off-screen outside overflow:hidden card without opacity:0 for reliable Android capture */}
        <View style={styles.offscreenCapture} pointerEvents="none" accessible={false}>
          <View ref={receiptViewRef} collapsable={false}>
            <PrintableReceiptView detail={detail} settings={settings} />
          </View>
        </View>

        <View style={styles.container}>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.successIconBadge} accessible={false}>
              <Ionicons
                name="checkmark-circle"
                size={44}
                color={colors.successText}
              />
            </View>

            <Text style={styles.title}>Transaksi Berhasil!</Text>
            <Text style={[styles.receiptNo, tabularNumsStyle]}>No. Struk: {tx.receipt_no}</Text>

            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total Tagihan</Text>
                <Text style={[styles.summaryValue, tabularNumsStyle]}>
                  {formatRupiah(tx.total_amount)}
                </Text>
              </View>
              {tx.payment_method === 'CASH' ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Kembalian</Text>
                  <Text style={[styles.changeValue, tabularNumsStyle]}>
                    {formatRupiah(tx.change_amount)}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => void handlePrint()}
                disabled={isPrinting}
                accessibilityRole="button"
                accessibilityLabel="Cetak Struk Bluetooth"
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.secondaryBtnPressed,
                ]}
              >
                {isPrinting ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="printer-outline"
                      size={20}
                      color={colors.primary}
                    />
                    <Text style={styles.secondaryBtnText}>Cetak Struk Bluetooth</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                onPress={() => void handleShareWhatsApp()}
                disabled={isSharing}
                accessibilityRole="button"
                accessibilityLabel="Kirim Struk ke WhatsApp"
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  pressed && styles.secondaryBtnPressed,
                ]}
              >
                {isSharing ? (
                  <ActivityIndicator size="small" color={colors.successText} />
                ) : (
                  <>
                    <MaterialCommunityIcons
                      name="whatsapp"
                      size={20}
                      color={colors.successText}
                    />
                    <Text style={[styles.secondaryBtnText, styles.whatsappBtnText]}>
                      Kirim Struk ke WhatsApp
                    </Text>
                  </>
                )}
              </Pressable>
            </View>

            <Pressable
              onPress={onNewTransaction}
              accessibilityRole="button"
              accessibilityLabel="Transaksi Baru"
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.primaryBtnPressed,
              ]}
            >
              <Text style={styles.primaryBtnText}>Transaksi Baru</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlayDark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  offscreenCapture: {
    position: 'absolute',
    left: -2000,
    top: 0,
  },
  container: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  scrollContent: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  successIconBadge: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  receiptNo: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryCard: {
    width: '100%',
    backgroundColor: colors.canvas,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
    marginVertical: spacing.xs,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  changeValue: {
    ...typography.h2,
    color: colors.successText,
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
  },
  secondaryBtnPressed: {
    backgroundColor: colors.canvas,
  },
  secondaryBtnText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.primary,
    flexShrink: 1,
  },
  whatsappBtnText: {
    color: colors.successText,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  primaryBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
});
