import React, { useState } from 'react';
import {
  FlatList,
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
import { useCartStore } from '../../store/useCartStore';
import type { DiscountType } from '../../types/models';
import { calculateItemSubtotal, formatRupiah } from '../../utils/currency';
import {
  sanitizeDecimalInput,
  sanitizeIntegerInput,
} from '../../utils/inputSanitizer';

interface CartPanelProps {
  ppnEnabled: boolean;
  ppnRate: number;
  trackStockEnabled: boolean;
  enableCustomers: boolean;
  enableRestoMode: boolean;
  openBillsCount?: number;
  onOpenBills?: () => void;
  onSaveOpenBill?: () => void;
  onOpenCustomerPicker: () => void;
  onExitCashier: () => void;
  onCheckout: () => void;
}

export const CartPanel: React.FC<CartPanelProps> = ({
  ppnEnabled,
  ppnRate,
  trackStockEnabled,
  enableCustomers,
  enableRestoMode,
  openBillsCount = 0,
  onOpenBills,
  onSaveOpenBill,
  onOpenCustomerPicker,
  onExitCashier,
  onCheckout,
}) => {
  const items = useCartStore((s) => s.items);
  const discountType = useCartStore((s) => s.discountType);
  const discountValue = useCartStore((s) => s.discountValue);
  const selectedCustomer = useCartStore((s) => s.selectedCustomer);
  const tableNo = useCartStore((s) => s.tableNo);
  const updateQty = useCartStore((s) => s.updateQty);
  const removeItem = useCartStore((s) => s.removeItem);
  const setDiscount = useCartStore((s) => s.setDiscount);
  const setTableNo = useCartStore((s) => s.setTableNo);
  const getTotals = useCartStore((s) => s.getTotals);

  const [discountModalVisible, setDiscountModalVisible] = useState(false);
  const [draftDiscountType, setDraftDiscountType] = useState<DiscountType>(discountType);
  const [draftDiscountValue, setDraftDiscountValue] = useState<string>(
    discountValue > 0 ? String(discountValue) : ''
  );

  const totals = getTotals(ppnEnabled, ppnRate);

  const openDiscountModal = () => {
    setDraftDiscountType(discountType === 'NONE' ? 'FIXED' : discountType);
    setDraftDiscountValue(discountValue > 0 ? String(discountValue) : '');
    setDiscountModalVisible(true);
  };

  const handleDiscountInputChange = (text: string) => {
    if (draftDiscountType === 'PERCENT') {
      setDraftDiscountValue(sanitizeDecimalInput(text, 2, 6));
      return;
    }
    setDraftDiscountValue(sanitizeIntegerInput(text));
  };

  const applyDiscount = () => {
    const num = parseFloat(draftDiscountValue.replace(',', '.').replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(num) || num <= 0 || draftDiscountType === 'NONE') {
      setDiscount('NONE', 0);
    } else if (draftDiscountType === 'PERCENT') {
      const clamped = Math.min(100, Math.max(0, num));
      setDiscount('PERCENT', Math.round(clamped * 100) / 100);
    } else {
      setDiscount('FIXED', Math.round(num));
    }
    setDiscountModalVisible(false);
  };

  const clearDiscount = () => {
    setDiscount('NONE', 0);
    setDiscountModalVisible(false);
  };

  const isCartEmpty = items.length === 0;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Keranjang
          </Text>
          {items.length > 0 ? (
            <View style={styles.countBadge}>
              <Text style={[styles.countBadgeText, tabularNumsStyle]}>{items.length}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.headerActions}>
          {enableRestoMode && onOpenBills ? (
            <Pressable
              onPress={onOpenBills}
              accessibilityRole="button"
              accessibilityLabel={`Bill Terbuka (${openBillsCount})`}
              style={({ pressed }) => [
                styles.headerActionBtn,
                openBillsCount > 0 && styles.openBillsBtnActive,
                pressed && styles.btnPressed,
              ]}
            >
              <MaterialCommunityIcons
                name="receipt-text-clock-outline"
                size={16}
                color={openBillsCount > 0 ? colors.warningText : colors.textPrimary}
              />
              <Text
                style={[
                  styles.headerActionText,
                  tabularNumsStyle,
                  openBillsCount > 0 && styles.openBillsTextActive,
                ]}
                numberOfLines={1}
              >
                Bill Terbuka ({openBillsCount})
              </Text>
            </Pressable>
          ) : null}

          {enableCustomers ? (
            <Pressable
              onPress={onOpenCustomerPicker}
              accessibilityRole="button"
              accessibilityLabel="Pilih Pelanggan"
              style={({ pressed }) => [
                styles.customerBtn,
                selectedCustomer && styles.customerBtnActive,
                pressed && styles.btnPressed,
              ]}
            >
              <MaterialCommunityIcons
                name="account-outline"
                size={18}
                color={selectedCustomer ? colors.primary : colors.textPrimary}
              />
              <Text
                style={[
                  styles.customerBtnText,
                  selectedCustomer && styles.customerBtnTextActive,
                ]}
                numberOfLines={1}
              >
                {selectedCustomer ? selectedCustomer.name : 'Pelanggan'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onExitCashier}
            accessibilityRole="button"
            accessibilityLabel="Selesai Menjual"
            style={({ pressed }) => [styles.exitBtn, pressed && styles.btnPressed]}
          >
            <Text style={styles.exitBtnText} numberOfLines={1}>
              Selesai Menjual
            </Text>
          </Pressable>
        </View>
      </View>

      {enableRestoMode ? (
        <View style={styles.tableRow}>
          <Text style={styles.tableLabel}>Nomor Meja</Text>
          <TextInput
            value={tableNo}
            onChangeText={setTableNo}
            placeholder="Contoh: Meja 04"
            placeholderTextColor={colors.textSecondary}
            style={styles.tableInput}
          />
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        style={styles.list}
        contentContainerStyle={isCartEmpty ? styles.emptyListContent : styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="cart-outline"
              size={40}
              color={colors.textSecondary}
            />
            <Text style={styles.emptyTitle}>Keranjang masih kosong</Text>
            <Text style={styles.emptySubtitle}>
              Ketuk produk di sebelah kiri untuk mulai transaksi.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const lineSubtotal = calculateItemSubtotal(item.qty, item.unit_price);
          const step = item.unit_type === 'kg' || item.unit_type === 'liter' ? 0.25 : 1;
          const enforceStock = trackStockEnabled && item.track_stock === 1;
          const atMaxStock = enforceStock && item.qty >= item.available_stock;

          return (
            <View style={styles.cartItem}>
              <View style={styles.itemTop}>
                <View style={styles.itemTitleWrap}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {item.product_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </Text>
                  <Text style={[styles.itemUnitPrice, tabularNumsStyle]}>
                    {formatRupiah(item.unit_price)} x {item.qty} {item.unit_type}
                  </Text>
                </View>

                <Pressable
                  onPress={() => removeItem(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`Hapus ${item.product_name}`}
                  style={({ pressed }) => [styles.deleteBtn, pressed && styles.deleteBtnPressed]}
                >
                  <MaterialCommunityIcons
                    name="trash-can-outline"
                    size={20}
                    color={colors.dangerText}
                  />
                </Pressable>
              </View>

              <View style={styles.itemBottom}>
                <Text style={[styles.itemSubtotal, tabularNumsStyle]}>
                  {formatRupiah(lineSubtotal)}
                </Text>

                <View style={styles.stepper}>
                  <Pressable
                    onPress={() => updateQty(item.key, item.qty - step, trackStockEnabled)}
                    accessibilityRole="button"
                    accessibilityLabel="Kurangi jumlah"
                    style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
                  >
                    <MaterialCommunityIcons name="minus" size={18} color={colors.textPrimary} />
                  </Pressable>
                  <Text style={[styles.stepQty, tabularNumsStyle]}>{item.qty}</Text>
                  <Pressable
                    onPress={() => updateQty(item.key, item.qty + step, trackStockEnabled)}
                    disabled={atMaxStock}
                    accessibilityRole="button"
                    accessibilityLabel="Tambah jumlah"
                    accessibilityState={{ disabled: atMaxStock }}
                    style={({ pressed }) => [
                      styles.stepBtn,
                      atMaxStock && styles.stepBtnDisabled,
                      pressed && !atMaxStock && styles.stepBtnPressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="plus"
                      size={18}
                      color={atMaxStock ? colors.disabledText : colors.textPrimary}
                    />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Subtotal</Text>
          <Text style={[styles.summaryValue, tabularNumsStyle]}>
            {formatRupiah(totals.subtotal)}
          </Text>
        </View>

        <View style={styles.summaryRow}>
          <Pressable
            onPress={openDiscountModal}
            disabled={isCartEmpty}
            accessibilityRole="button"
            accessibilityLabel={totals.discountAmount > 0 ? 'Ubah Diskon' : 'Tambah Diskon'}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
            style={({ pressed }) => [styles.discountTrigger, pressed && styles.btnPressed]}
          >
            <Text style={[styles.discountLink, isCartEmpty && styles.discountLinkDisabled]}>
              {totals.discountAmount > 0
                ? discountType === 'PERCENT'
                  ? `Ubah Diskon (${discountValue}%)`
                  : 'Ubah Diskon'
                : '+ Diskon'}
            </Text>
          </Pressable>
          <Text style={[styles.discountAmountText, tabularNumsStyle]}>
            {totals.discountAmount > 0 ? `-${formatRupiah(totals.discountAmount)}` : 'Rp 0'}
          </Text>
        </View>

        {ppnEnabled ? (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>PPN ({ppnRate}%)</Text>
            <Text style={[styles.summaryValue, tabularNumsStyle]}>
              {formatRupiah(totals.taxAmount)}
            </Text>
          </View>
        ) : null}

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={[styles.totalValue, tabularNumsStyle]}>
            {formatRupiah(totals.totalAmount)}
          </Text>
        </View>

        <View style={styles.ctaRow}>
          {enableRestoMode && onSaveOpenBill ? (
            <Pressable
              onPress={onSaveOpenBill}
              disabled={isCartEmpty}
              accessibilityRole="button"
              accessibilityLabel="Simpan Bill"
              accessibilityState={{ disabled: isCartEmpty }}
              style={({ pressed }) => [
                styles.saveBillBtn,
                isCartEmpty && styles.saveBillBtnDisabled,
                pressed && !isCartEmpty && styles.saveBillBtnPressed,
              ]}
            >
              <Text
                style={[styles.saveBillBtnText, isCartEmpty && styles.checkoutBtnTextDisabled]}
                numberOfLines={1}
              >
                Simpan Bill
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            onPress={onCheckout}
            disabled={isCartEmpty}
            accessibilityRole="button"
            accessibilityLabel="Lanjutkan ke Pembayaran"
            accessibilityState={{ disabled: isCartEmpty }}
            style={({ pressed }) => [
              styles.checkoutBtn,
              isCartEmpty && styles.checkoutBtnDisabled,
              pressed && !isCartEmpty && styles.checkoutBtnPressed,
            ]}
          >
            <Text
              style={[styles.checkoutBtnText, isCartEmpty && styles.checkoutBtnTextDisabled]}
              numberOfLines={1}
            >
              Lanjutkan ke Pembayaran
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={discountModalVisible}
        transparent
        animationType="fade"
        supportedOrientations={['landscape', 'portrait']}
        onRequestClose={() => setDiscountModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScrollContent}
            >
              <Text style={styles.modalTitle}>Atur Diskon Transaksi</Text>

              <View style={styles.typeRow}>
                <Pressable
                  onPress={() => {
                    setDraftDiscountType('FIXED');
                    setDraftDiscountValue((prev) => {
                      if (!prev) return '';
                      const parsed = parseFloat(prev.replace(',', '.'));
                      return Number.isFinite(parsed)
                        ? sanitizeIntegerInput(String(Math.max(0, Math.round(parsed))))
                        : '';
                    });
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draftDiscountType === 'FIXED' }}
                  style={[
                    styles.typeTab,
                    draftDiscountType === 'FIXED' && styles.typeTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeTabText,
                      draftDiscountType === 'FIXED' && styles.typeTabTextActive,
                    ]}
                  >
                    Nominal (Rp)
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setDraftDiscountType('PERCENT');
                    setDraftDiscountValue((prev) => sanitizeDecimalInput(prev, 2, 6));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draftDiscountType === 'PERCENT' }}
                  style={[
                    styles.typeTab,
                    draftDiscountType === 'PERCENT' && styles.typeTabActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeTabText,
                      draftDiscountType === 'PERCENT' && styles.typeTabTextActive,
                    ]}
                  >
                    Persen (%)
                  </Text>
                </Pressable>
              </View>

              <TextInput
                value={draftDiscountValue}
                onChangeText={handleDiscountInputChange}
                keyboardType={draftDiscountType === 'PERCENT' ? 'decimal-pad' : 'numeric'}
                inputMode={draftDiscountType === 'PERCENT' ? 'decimal' : 'numeric'}
                placeholder={
                  draftDiscountType === 'PERCENT' ? 'Contoh: 10 atau 7.5' : 'Contoh: 5000'
                }
                placeholderTextColor={colors.textSecondary}
                style={[styles.discountInput, tabularNumsStyle]}
              />

              {draftDiscountType === 'PERCENT' ? (
                <Text style={styles.discountHint}>Maksimal 100% (mendukung desimal, mis. 7.5%)</Text>
              ) : null}

              <View style={styles.modalActions}>
                <Pressable
                  onPress={clearDiscount}
                  accessibilityRole="button"
                  style={styles.modalSecondaryBtn}
                >
                  <Text style={styles.modalSecondaryText}>Hapus Diskon</Text>
                </Pressable>
                <Pressable
                  onPress={applyDiscount}
                  accessibilityRole="button"
                  style={styles.modalPrimaryBtn}
                >
                  <Text style={styles.modalPrimaryText}>Terapkan</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.card,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 0,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  countBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    ...typography.caption,
    color: colors.primary,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    flexShrink: 1,
  },
  headerActionBtn: {
    minHeight: touchTarget.minHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  openBillsBtnActive: {
    borderColor: colors.accentDark,
    backgroundColor: colors.warningSoft,
  },
  headerActionText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  openBillsTextActive: {
    color: colors.warningText,
    fontWeight: '700',
  },
  customerBtn: {
    minHeight: touchTarget.minHeight,
    maxWidth: 124,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  customerBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  customerBtnText: {
    ...typography.caption,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  customerBtnTextActive: {
    color: colors.primary,
  },
  exitBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitBtnText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  btnPressed: {
    opacity: 0.75,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  tableInput: {
    flex: 1,
    maxWidth: 180,
    minHeight: 40,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    ...typography.caption,
    color: colors.textPrimary,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  emptyListContent: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.xs,
  },
  emptyTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  cartItem: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 6,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  itemTitleWrap: {
    flex: 1,
  },
  itemName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  itemUnitPrice: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  deleteBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  deleteBtnPressed: {
    backgroundColor: colors.dangerSoft,
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  itemSubtotal: {
    ...typography.bodyBold,
    color: colors.primary,
    flexShrink: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.border,
  },
  stepBtnPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  stepQty: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    minWidth: 26,
    textAlign: 'center',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 6,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  discountTrigger: {
    paddingVertical: 4,
    paddingRight: spacing.sm,
  },
  discountLink: {
    ...typography.caption,
    color: colors.primary,
  },
  discountLinkDisabled: {
    color: colors.disabledText,
  },
  discountAmountText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  totalLabel: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  totalValue: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: typography.display.fontFamily,
    fontWeight: '800',
    color: colors.successText,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  saveBillBtn: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  saveBillBtnDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.border,
  },
  saveBillBtnPressed: {
    opacity: 0.85,
  },
  saveBillBtnText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  checkoutBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  checkoutBtnDisabled: {
    backgroundColor: colors.disabledBg,
  },
  checkoutBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  checkoutBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  checkoutBtnTextDisabled: {
    color: colors.disabledText,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  modalScrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  typeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  typeTab: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTabActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  typeTabText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  typeTabTextActive: {
    color: colors.primary,
  },
  discountInput: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    ...typography.h2,
    color: colors.textPrimary,
  },
  discountHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: -spacing.xs,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalSecondaryBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSecondaryText: {
    ...typography.bodyBold,
    color: colors.dangerText,
  },
  modalPrimaryBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryText: {
    ...typography.bodyBold,
    color: colors.card,
  },
});
