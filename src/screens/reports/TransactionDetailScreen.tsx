import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, CurrencyText, EmptyState } from '../../components/common';
import { PrintableReceiptView } from '../../components/receipt/PrintableReceiptView';
import {
  colors,
  headerControl,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import {
  getTransactionDetail,
  voidTransaction,
} from '../../db/repositories/transactionRepo';
import { printReceipt } from '../../services/printerService';
import { shareReceiptToWhatsApp } from '../../services/whatsappService';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { TransactionDetail, TransactionStatus } from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import { formatDateTimeWib } from '../../utils/date';

type NavParams = Record<string, object | undefined>;
type TransactionDetailRouteParams = {
  transactionId: number;
};

const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer Bank',
};

function getStatusBadge(status: TransactionStatus): {
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  if (status === 'VOID') {
    return {
      label: 'VOID',
      bg: colors.dangerSoft,
      border: colors.dangerBorder,
      text: colors.dangerText,
    };
  }
  if (status === 'OPEN') {
    return {
      label: 'BELUM LUNAS',
      bg: colors.warningSoft,
      border: colors.accentDark,
      text: colors.warningText,
    };
  }
  return {
    label: 'LUNAS',
    bg: colors.successSoft,
    border: colors.success,
    text: colors.successText,
  };
}

export default function TransactionDetailScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const route =
    useRoute<
      RouteProp<{ TransactionDetail: TransactionDetailRouteParams }, 'TransactionDetail'>
    >();
  const transactionId = route.params?.transactionId;

  const settings = useSettingsStore((s) => s.settings);
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  const receiptRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [detail, setDetail] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [voiding, setVoiding] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!transactionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const [res] = await Promise.all([
        Promise.resolve(getTransactionDetail(transactionId)),
        settings ? Promise.resolve(settings) : Promise.resolve(loadSettings()),
      ]);
      setDetail(res);
    } catch {
      setErrorMessage('Gagal memuat detail transaksi. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [loadSettings, settings, transactionId]);

  useFocusEffect(
    useCallback(() => {
      void loadDetail();
    }, [loadDetail])
  );

  const showPrintFailureConfirm = (message: string) => {
    showConfirm({
      title: 'Gagal Mencetak',
      message,
      confirmText: 'Pengaturan Printer',
      cancelText: 'Tutup',
      onConfirm: () => navigation.navigate('PrinterSettings'),
    });
  };

  const handlePrint = async () => {
    if (!detail || !settings) return;
    setPrinting(true);
    try {
      const res = await printReceipt(detail, settings);
      if (!res.ok) {
        showPrintFailureConfirm(
          res.message || 'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.'
        );
      } else {
        showToast('success', 'Cetak Berhasil', res.message || 'Struk dikirim ke printer Bluetooth.');
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Printer belum terhubung. Cek Bluetooth atau atur di Pengaturan Printer.';
      showPrintFailureConfirm(msg);
    } finally {
      setPrinting(false);
    }
  };

  const handleWhatsApp = async () => {
    if (!detail || !settings) return;
    setSharing(true);
    try {
      let imageUri: string | null = null;
      if (Platform.OS !== 'web' && receiptRef.current) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const viewShot = require('react-native-view-shot') as {
            captureRef: (
              ref: React.RefObject<React.ComponentRef<typeof View> | null>,
              opts: { format: 'png'; quality: number }
            ) => Promise<string>;
          };
          imageUri = await viewShot.captureRef(receiptRef, {
            format: 'png',
            quality: 0.95,
          });
        } catch {
          imageUri = null;
        }
      }

      const res = await shareReceiptToWhatsApp(detail, settings, imageUri);
      if (!res.ok) {
        showToast(
          'error',
          'Gagal Mengirim',
          res.message || 'Tidak dapat membuka WhatsApp di perangkat ini.'
        );
      } else if (res.message) {
        showToast('success', 'Struk Siap Dikirim', res.message);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Tidak dapat membuka WhatsApp di perangkat ini.';
      showToast('error', 'Gagal Mengirim', msg);
    } finally {
      setSharing(false);
    }
  };

  const executeVoid = async () => {
    if (!detail || detail.status === 'VOID') return;
    setVoiding(true);
    try {
      voidTransaction(detail.id);
      await loadDetail();
      showToast(
        'success',
        'Transaksi Di-Void',
        'Transaksi telah di-void dan stok dikembalikan.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membatalkan transaksi.';
      showToast('error', 'Gagal Void Transaksi', msg);
    } finally {
      setVoiding(false);
    }
  };

  const handleVoid = () => {
    if (!detail || detail.status === 'VOID') return;
    const confirmMsg = `Batalkan transaksi ${detail.receipt_no}? Stok produk yang terlacak akan dikembalikan otomatis.`;
    showConfirm({
      title: 'Void Transaksi',
      message: confirmMsg,
      confirmText: 'Ya, Void Transaksi',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => executeVoid(),
    });
  };

  const statusBadge = detail ? getStatusBadge(detail.status) : null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={6}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={headerControl.iconSize + 2} color={colors.card} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          Detail Transaksi
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.body}>
      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loaderText}>Memuat detail transaksi...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centerBox}>
          <Card style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Button
              title="Muat Ulang"
              variant="outline"
              onPress={() => void loadDetail()}
            />
          </Card>
        </View>
      ) : !detail ? (
        <View style={styles.centerBox}>
          <EmptyState
            title="Transaksi Tidak Ditemukan"
            description="Data transaksi tidak tersedia."
            actionLabel="Kembali"
            onAction={() => navigation.goBack()}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Card style={styles.card}>
            <View style={styles.receiptHeaderRow}>
              <View style={styles.flex1}>
                <Text style={styles.receiptNo}>{detail.receipt_no}</Text>
                <Text style={styles.dateText}>{formatDateTimeWib(detail.created_at)}</Text>
              </View>
              {statusBadge ? (
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: statusBadge.bg,
                      borderColor: statusBadge.border,
                    },
                  ]}
                >
                  <Text style={[styles.statusText, { color: statusBadge.text }]}>
                    {statusBadge.label}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.metaGrid}>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Metode Bayar</Text>
                <Text style={styles.metaValue}>
                  {PAYMENT_LABEL[detail.payment_method] ?? detail.payment_method}
                </Text>
              </View>
              {detail.customer_name ? (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Pelanggan</Text>
                  <Text style={styles.metaValue}>{detail.customer_name}</Text>
                </View>
              ) : null}
              {detail.table_no ? (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Nomor Meja</Text>
                  <Text style={styles.metaValue}>{detail.table_no}</Text>
                </View>
              ) : null}
              {detail.payment_note ? (
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Catatan</Text>
                  <Text style={styles.metaValue}>{detail.payment_note}</Text>
                </View>
              ) : null}
            </View>
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Daftar Item</Text>
            {detail.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={styles.flex1}>
                  <Text style={styles.itemName}>
                    {item.product_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </Text>
                  <Text style={[styles.itemSub, tabularNumsStyle]}>
                    {item.qty} {item.unit_type} x {formatRupiah(item.unit_price)}
                  </Text>
                </View>
                <CurrencyText amount={item.subtotal} style={styles.itemSubtotal} />
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <CurrencyText amount={detail.subtotal} style={styles.summaryValue} />
            </View>
            {detail.tax_amount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>PPN ({detail.tax_rate}%)</Text>
                <CurrencyText amount={detail.tax_amount} style={styles.summaryValue} />
              </View>
            )}
            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <CurrencyText amount={detail.total_amount} style={styles.totalValue} />
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Dibayar</Text>
              <CurrencyText amount={detail.paid_amount} style={styles.summaryValue} />
            </View>
            {detail.payment_method === 'CASH' && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Kembalian</Text>
                <CurrencyText amount={detail.change_amount} style={styles.summaryValue} />
              </View>
            )}
          </Card>

          <View style={styles.actionGroup}>
            <Button
              title="Cetak Ulang Struk"
              onPress={() => void handlePrint()}
              loading={printing}
            />
            <Button
              title="Kirim Ulang WhatsApp"
              variant="outline"
              onPress={() => void handleWhatsApp()}
              loading={sharing}
            />
            {detail.status !== 'VOID' && (
              <Button
                title="Void Transaksi"
                variant="danger"
                onPress={handleVoid}
                loading={voiding}
              />
            )}
          </View>
        </ScrollView>
      )}
      </View>

      {/* Off-viewport receipt renderer for react-native-view-shot (no opacity: 0 or overflow: hidden) */}
      {detail && settings && Platform.OS !== 'web' ? (
        <View style={styles.offscreenCapture} pointerEvents="none">
          <View ref={receiptRef} collapsable={false}>
            <PrintableReceiptView detail={detail} settings={settings} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  body: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
  },
  backBtn: {
    width: headerControl.minWidth,
    height: headerControl.height,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    opacity: 0.85,
  },
  headerSpacer: {
    width: headerControl.minWidth,
    height: headerControl.height,
  },
  title: {
    ...typography.h2,
    color: colors.card,
    flex: 1,
    textAlign: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  loaderText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorBanner: {
    width: '100%',
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerText,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  receiptHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  receiptNo: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  dateText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
  },
  statusText: {
    ...typography.caption,
  },
  metaGrid: {
    gap: spacing.xs + 2,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  metaValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  itemName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  itemSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemSubtotal: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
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
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  totalLabel: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  totalValue: {
    ...typography.h2,
    color: colors.primary,
  },
  actionGroup: {
    gap: spacing.sm,
  },
  offscreenCapture: {
    position: 'absolute',
    left: -10000,
    top: 0,
  },
});
