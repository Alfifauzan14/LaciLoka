import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import type { PaymentMethod } from '../../types/models';
import { calculateChange, formatRupiah } from '../../utils/currency';
import {
  formatIntegerWithDots,
  parseFormattedInteger,
  sanitizeFormattedIntegerInput,
} from '../../utils/inputSanitizer';

interface PaymentModalProps {
  visible: boolean;
  totalAmount: number;
  isSubmitting: boolean;
  title?: string;
  onConfirmPayment: (params: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    paymentNote: string | null;
  }) => void;
  onClose: () => void;
}

const PAYMENT_TABS: Array<{
  method: PaymentMethod;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}> = [
  { method: 'CASH', label: 'Tunai', icon: 'cash-multiple' },
  { method: 'QRIS', label: 'QRIS', icon: 'qrcode-scan' },
  { method: 'TRANSFER', label: 'Transfer Bank', icon: 'bank-transfer' },
];

const QUICK_AMOUNTS = [20000, 50000, 100000] as const;

export const PaymentModal: React.FC<PaymentModalProps> = ({
  visible,
  totalAmount,
  isSubmitting,
  title = 'Pembayaran',
  onConfirmPayment,
  onClose,
}) => {
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [cashInput, setCashInput] = useState<string>('');
  const [paymentNote, setPaymentNote] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setMethod('CASH');
      setCashInput(totalAmount > 0 ? formatIntegerWithDots(totalAmount) : '');
      setPaymentNote('');
    }
  }, [visible, totalAmount]);

  const parsedCash = parseFormattedInteger(cashInput);
  const isCashEnough = parsedCash >= totalAmount;
  const changeAmount = calculateChange(parsedCash, totalAmount);
  const shortage = Math.max(0, totalAmount - parsedCash);

  const handleSubmit = () => {
    if (isSubmitting) return;
    if (method === 'CASH') {
      if (!isCashEnough) return;
      onConfirmPayment({
        paymentMethod: 'CASH',
        paidAmount: parsedCash,
        paymentNote: null,
      });
      return;
    }
    onConfirmPayment({
      paymentMethod: method,
      paidAmount: totalAmount,
      paymentNote: paymentNote.trim() || null,
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <Pressable
                onPress={onClose}
                disabled={isSubmitting}
                accessibilityRole="button"
                accessibilityLabel="Tutup pembayaran"
                style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              >
                <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.columns}>
              <View style={styles.leftCol}>
                <View style={styles.totalBox}>
                  <Text style={styles.totalLabel}>Total Tagihan</Text>
                  <Text style={[styles.totalValue, tabularNumsStyle]}>
                    {formatRupiah(totalAmount)}
                  </Text>
                </View>

                <View style={styles.tabsList}>
                  {PAYMENT_TABS.map((tab) => {
                    const isActive = method === tab.method;
                    return (
                      <Pressable
                        key={tab.method}
                        onPress={() => setMethod(tab.method)}
                        accessibilityRole="button"
                        accessibilityLabel={`Metode ${tab.label}`}
                        accessibilityState={{ selected: isActive }}
                        style={({ pressed }) => [
                          styles.methodTab,
                          isActive && styles.methodTabActive,
                          pressed && styles.methodTabPressed,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={tab.icon}
                          size={22}
                          color={isActive ? colors.primary : colors.textSecondary}
                        />
                        <Text
                          style={[
                            styles.methodTabText,
                            isActive && styles.methodTabTextActive,
                          ]}
                        >
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.rightCol}>
                {method === 'CASH' ? (
                  <View style={styles.cashPanel}>
                    <Text style={styles.fieldLabel}>Uang Diterima</Text>
                    <View style={styles.cashInputWrap}>
                      <Text style={styles.cashCurrencyPrefix}>Rp</Text>
                      <TextInput
                        testID="payment-cash-input"
                        value={cashInput}
                        onChangeText={(text) => setCashInput(sanitizeFormattedIntegerInput(text))}
                        keyboardType="numeric"
                        inputMode="numeric"
                        accessibilityLabel="Uang Diterima"
                        placeholder="0"
                        placeholderTextColor={colors.textSecondary}
                        style={[styles.cashInput, tabularNumsStyle]}
                      />
                    </View>

                    <View style={styles.quickRow}>
                      <Pressable
                        onPress={() => setCashInput(formatIntegerWithDots(totalAmount))}
                        accessibilityRole="button"
                        accessibilityState={{ selected: parsedCash === totalAmount }}
                        style={({ pressed }) => [
                          styles.quickChip,
                          parsedCash === totalAmount && styles.quickChipActive,
                          pressed && styles.quickChipPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            parsedCash === totalAmount && styles.quickChipTextActive,
                          ]}
                        >
                          Uang Pas
                        </Text>
                      </Pressable>
                      {QUICK_AMOUNTS.map((amt) => {
                        const isSelected = parsedCash === amt;
                        return (
                          <Pressable
                            key={amt}
                            onPress={() => setCashInput(formatIntegerWithDots(amt))}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            style={({ pressed }) => [
                              styles.quickChip,
                              isSelected && styles.quickChipActive,
                              pressed && styles.quickChipPressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.quickChipText,
                                tabularNumsStyle,
                                isSelected && styles.quickChipTextActive,
                              ]}
                            >
                              {formatRupiah(amt, false)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {isCashEnough ? (
                      <View style={styles.changeBox}>
                        <Text style={styles.changeLabel}>Kembalian</Text>
                        <Text style={[styles.changeValue, tabularNumsStyle]}>
                          {formatRupiah(changeAmount)}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.shortageBox}>
                        <Text style={[styles.shortageText, tabularNumsStyle]}>
                          Uang kurang {formatRupiah(shortage)}
                        </Text>
                      </View>
                    )}

                    <Pressable
                      onPress={handleSubmit}
                      disabled={!isCashEnough || isSubmitting}
                      accessibilityRole="button"
                      accessibilityLabel="Konfirmasi Bayar"
                      accessibilityState={{ disabled: !isCashEnough || isSubmitting }}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        (!isCashEnough || isSubmitting) && styles.confirmBtnDisabled,
                        pressed && isCashEnough && !isSubmitting && styles.confirmBtnPressed,
                      ]}
                    >
                      {isSubmitting ? (
                        <ActivityIndicator color={colors.card} />
                      ) : (
                        <Text
                          style={[
                            styles.confirmBtnText,
                            !isCashEnough && styles.confirmBtnTextDisabled,
                          ]}
                        >
                          Konfirmasi Bayar
                        </Text>
                      )}
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.nonCashPanel}>
                    <View style={styles.infoCard}>
                      <MaterialCommunityIcons
                        name={method === 'QRIS' ? 'qrcode-scan' : 'bank-transfer'}
                        size={28}
                        color={colors.primary}
                      />
                      <Text style={styles.infoTitle}>
                        Konfirmasi Pembayaran {method === 'QRIS' ? 'QRIS' : 'Transfer Bank'}
                      </Text>
                      <Text style={[styles.infoDesc, tabularNumsStyle]}>
                        Pastikan pembayaran sebesar {formatRupiah(totalAmount)} sudah diterima di
                        aplikasi atau rekening Anda sebelum menekan tombol lunas.
                      </Text>
                    </View>

                    <View>
                      <Text style={styles.fieldLabel}>Catatan Pembayaran (Opsional)</Text>
                      <TextInput
                        value={paymentNote}
                        onChangeText={setPaymentNote}
                        placeholder={
                          method === 'QRIS'
                            ? 'Contoh: QRIS Statis Toko'
                            : 'Contoh: Transfer BCA'
                        }
                        placeholderTextColor={colors.textSecondary}
                        style={styles.noteInput}
                      />
                    </View>

                    <Pressable
                      onPress={handleSubmit}
                      disabled={isSubmitting}
                      accessibilityRole="button"
                      accessibilityLabel="Konfirmasi Bayar Lunas"
                      accessibilityState={{ disabled: isSubmitting }}
                      style={({ pressed }) => [
                        styles.confirmBtn,
                        isSubmitting && styles.confirmBtnDisabled,
                        pressed && !isSubmitting && styles.confirmBtnPressed,
                      ]}
                    >
                      {isSubmitting ? (
                        <ActivityIndicator color={colors.card} />
                      ) : (
                        <Text style={styles.confirmBtnText}>Konfirmasi Bayar Lunas</Text>
                      )}
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  container: {
    width: '100%',
    maxWidth: 740,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  scrollContent: {
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  closeBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  closeBtnPressed: {
    backgroundColor: colors.border,
  },
  columns: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  leftCol: {
    flex: 42,
    gap: spacing.md,
  },
  rightCol: {
    flex: 58,
  },
  totalBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  totalLabel: {
    ...typography.caption,
    color: colors.primaryDark,
  },
  totalValue: {
    ...typography.display,
    color: colors.primary,
  },
  tabsList: {
    gap: spacing.sm,
  },
  methodTab: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  methodTabActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  methodTabPressed: {
    opacity: 0.85,
  },
  methodTabText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  methodTabTextActive: {
    color: colors.primary,
  },
  cashPanel: {
    gap: spacing.sm,
  },
  nonCashPanel: {
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  fieldLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  cashInputWrap: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  cashCurrencyPrefix: {
    ...typography.h2,
    color: colors.textSecondary,
  },
  cashInput: {
    flex: 1,
    minHeight: 50,
    fontSize: 22,
    fontFamily: typography.h1.fontFamily,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  quickChip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  quickChipPressed: {
    backgroundColor: colors.primarySoft,
  },
  quickChipText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  quickChipTextActive: {
    color: colors.primary,
  },
  changeBox: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.success,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  changeLabel: {
    ...typography.bodyBold,
    color: colors.successText,
  },
  changeValue: {
    ...typography.h1,
    color: colors.successText,
  },
  shortageBox: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    padding: spacing.md,
  },
  shortageText: {
    ...typography.bodyBold,
    color: colors.dangerText,
  },
  infoCard: {
    backgroundColor: colors.canvas,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  infoTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  infoDesc: {
    ...typography.body,
    color: colors.textSecondary,
  },
  noteInput: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
  },
  confirmBtn: {
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  confirmBtnDisabled: {
    backgroundColor: colors.disabledBg,
  },
  confirmBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  confirmBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  confirmBtnTextDisabled: {
    color: colors.disabledText,
  },
});
