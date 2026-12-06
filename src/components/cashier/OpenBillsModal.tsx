import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import type { TransactionWithItems } from '../../db/repositories/transactionRepo';
import { formatRupiah } from '../../utils/currency';
import { formatReceiptDateTime } from '../../utils/date';

export interface OpenBillsModalProps {
  visible: boolean;
  openBills: TransactionWithItems[];
  onClose: () => void;
  onVoidBill: (bill: TransactionWithItems) => void;
  onPayBill: (bill: TransactionWithItems) => void;
}

export function OpenBillsModal({
  visible,
  openBills,
  onClose,
  onVoidBill,
  onPayBill,
}: OpenBillsModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Bill Terbuka ({openBills.length})</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup daftar bill terbuka"
              style={styles.closeBtn}
            >
              <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          <FlatList
            data={openBills}
            keyExtractor={(b) => String(b.id)}
            style={styles.list}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Belum ada bill terbuka saat ini.</Text>
            }
            renderItem={({ item }) => (
              <View style={styles.billCard}>
                <View style={styles.billInfo}>
                  <Text style={styles.billTitle} numberOfLines={1}>
                    {item.table_no ? `Meja: ${item.table_no}` : item.receipt_no}
                  </Text>
                  <Text style={[styles.billMeta, tabularNumsStyle]} numberOfLines={1}>
                    {item.receipt_no} | {formatReceiptDateTime(item.created_at)} |{' '}
                    {item.items.length} item
                  </Text>
                  {item.customer_name ? (
                    <Text style={styles.billMeta} numberOfLines={1}>
                      Pelanggan: {item.customer_name}
                    </Text>
                  ) : null}
                  <Text style={[styles.billTotal, tabularNumsStyle]}>
                    {formatRupiah(item.total_amount)}
                  </Text>
                </View>

                <View style={styles.billActions}>
                  <Pressable
                    onPress={() => onVoidBill(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Void bill ${item.table_no || item.receipt_no}`}
                    style={({ pressed }) => [styles.voidBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.voidText}>Void</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => onPayBill(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Bayar bill ${item.table_no || item.receipt_no}`}
                    style={({ pressed }) => [styles.payBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.payText}>Bayar</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  closeBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    maxHeight: 240,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  billCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  billInfo: {
    flex: 1,
    gap: 2,
  },
  billTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  billMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  billTotal: {
    ...typography.h2,
    color: colors.primary,
    marginTop: 2,
  },
  billActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  voidBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voidText: {
    ...typography.bodyBold,
    color: colors.dangerText,
  },
  payBtn: {
    minWidth: 68,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  pressed: {
    opacity: 0.78,
  },
});
