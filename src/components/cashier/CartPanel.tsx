import React, { useCallback } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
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
  typography,
} from '../../constants/theme';
import { formatUnitShort, isDecimalUnit } from '../../constants/units';
import { useCartStore } from '../../store/useCartStore';
import type { CartItem, UnitType } from '../../types/models';
import { calculateItemSubtotal, formatRupiah } from '../../utils/currency';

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

function getQtyStep(unitType: UnitType): number {
  if (!isDecimalUnit(unitType)) return 1;
  if (unitType === 'gram' || unitType === 'ml') return 50;
  if (unitType === 'ons') return 0.5;
  return 0.25;
}

interface CartItemRowProps {
  item: CartItem;
  trackStockEnabled: boolean;
  onUpdateQty: (key: string, qty: number, shouldTrackStock?: boolean) => void;
  onRemoveItem: (key: string) => void;
}

const CartItemRow = React.memo<CartItemRowProps>(
  ({ item, trackStockEnabled, onUpdateQty, onRemoveItem }) => {
    const lineSubtotal = calculateItemSubtotal(item.qty, item.unit_price);
    const step = getQtyStep(item.unit_type);
    const unitShort = formatUnitShort(item.unit_type);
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
            <Text style={[styles.itemUnitPrice, tabularNumsStyle]} numberOfLines={1}>
              {formatRupiah(item.unit_price)} x {item.qty} {unitShort}
            </Text>
          </View>

          <Pressable
            onPress={() => onRemoveItem(item.key)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${item.product_name}`}
            style={({ pressed }) => [styles.deleteBtn, pressed && styles.deleteBtnPressed]}
          >
            <MaterialCommunityIcons
              name="trash-can-outline"
              size={18}
              color={colors.dangerText}
            />
          </Pressable>
        </View>

        <View style={styles.itemBottom}>
          <Text style={[styles.itemSubtotal, tabularNumsStyle]} numberOfLines={1}>
            {formatRupiah(lineSubtotal)}
          </Text>

          <View style={styles.stepper}>
            <Pressable
              onPress={() => onUpdateQty(item.key, item.qty - step, trackStockEnabled)}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel="Kurangi jumlah"
              style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
            >
              <MaterialCommunityIcons name="minus" size={16} color={colors.textPrimary} />
            </Pressable>
            <Text style={[styles.stepQty, tabularNumsStyle]}>{item.qty}</Text>
            <Pressable
              onPress={() => onUpdateQty(item.key, item.qty + step, trackStockEnabled)}
              disabled={atMaxStock}
              hitSlop={4}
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
                size={16}
                color={atMaxStock ? colors.disabledText : colors.textPrimary}
              />
            </Pressable>
          </View>
        </View>
      </View>
    );
  }
);

CartItemRow.displayName = 'CartItemRow';

export const CartPanel: React.FC<CartPanelProps> = React.memo(({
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
  const selectedCustomer = useCartStore((s) => s.selectedCustomer);
  const tableNo = useCartStore((s) => s.tableNo);
  const updateQty = useCartStore((s) => s.updateQty);
  const removeItem = useCartStore((s) => s.removeItem);
  const setCustomer = useCartStore((s) => s.setCustomer);
  const setTableNo = useCartStore((s) => s.setTableNo);
  const getTotals = useCartStore((s) => s.getTotals);

  const totals = getTotals(ppnEnabled, ppnRate);
  const isCartEmpty = items.length === 0;
  const showContextStrip = enableCustomers || enableRestoMode;
  const showSaveBillBtn = enableRestoMode && Boolean(onSaveOpenBill);

  const keyExtractor = useCallback((item: CartItem) => item.key, []);

  const renderItem = useCallback(
    ({ item }: { item: CartItem }) => (
      <CartItemRow
        item={item}
        trackStockEnabled={trackStockEnabled}
        onUpdateQty={updateQty}
        onRemoveItem={removeItem}
      />
    ),
    [removeItem, trackStockEnabled, updateQty]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Keranjang
          </Text>
          {items.length > 0 ? (
            <Text style={[styles.countText, tabularNumsStyle]}>
              · {items.length} item
            </Text>
          ) : null}
        </View>

        <Pressable
          testID="cart-exit-btn"
          onPress={onExitCashier}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Selesai Menjual"
          style={({ pressed }) => [styles.exitBtn, pressed && styles.btnPressed]}
        >
          <Text style={styles.exitBtnText} numberOfLines={1}>
            Selesai Menjual
          </Text>
        </Pressable>
      </View>

      {showContextStrip ? (
        <View testID="cart-context-strip" style={styles.contextStrip}>
          {enableCustomers ? (
            <View
              style={[
                styles.customerChipWrap,
                selectedCustomer && styles.customerChipWrapActive,
              ]}
            >
              <Pressable
                testID="cart-customer-chip"
                onPress={onOpenCustomerPicker}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel="Pilih Pelanggan"
                style={({ pressed }) => [
                  styles.customerChipMain,
                  pressed && styles.btnPressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="account-outline"
                  size={15}
                  color={selectedCustomer ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.customerChipText,
                    selectedCustomer && styles.customerChipTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {selectedCustomer ? selectedCustomer.name : 'Pelanggan'}
                </Text>
              </Pressable>

              {selectedCustomer ? (
                <Pressable
                  testID="cart-customer-clear-btn"
                  onPress={() => setCustomer(null)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Hapus pilihan pelanggan"
                  style={({ pressed }) => [
                    styles.customerClearBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={14}
                    color={colors.primaryDark}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {enableRestoMode ? (
            <TextInput
              testID="cart-table-input"
              value={tableNo}
              onChangeText={setTableNo}
              placeholder="Meja"
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Nomor Meja"
              style={[
                styles.tableMiniInput,
                !enableCustomers && styles.tableMiniInputExpanded,
              ]}
            />
          ) : null}

          {enableRestoMode && onOpenBills ? (
            <Pressable
              testID="cart-open-bills-btn"
              onPress={onOpenBills}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Bill Terbuka (${openBillsCount})`}
              style={({ pressed }) => [
                styles.openBillsBtn,
                openBillsCount > 0 && styles.openBillsBtnActive,
                pressed && styles.btnPressed,
              ]}
            >
              <MaterialCommunityIcons
                name="receipt-text-clock-outline"
                size={14}
                color={openBillsCount > 0 ? colors.warningText : colors.textPrimary}
              />
              <Text
                style={[
                  styles.openBillsText,
                  tabularNumsStyle,
                  openBillsCount > 0 && styles.openBillsTextActive,
                ]}
                numberOfLines={1}
              >
                Bill ({openBillsCount})
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <FlatList
        testID="cart-item-list"
        data={items}
        keyExtractor={keyExtractor}
        style={styles.list}
        contentContainerStyle={isCartEmpty ? styles.emptyListContent : styles.listContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="cart-outline"
              size={34}
              color={colors.textSecondary}
            />
            <Text style={styles.emptyTitle}>Keranjang masih kosong</Text>
            <Text style={styles.emptySubtitle}>
              Ketuk produk di sebelah kiri untuk mulai transaksi.
            </Text>
          </View>
        }
        renderItem={renderItem}
      />

      <View style={styles.footer}>
        {ppnEnabled ? (
          <>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={[styles.summaryValue, tabularNumsStyle]}>
                {formatRupiah(totals.subtotal)}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>PPN ({ppnRate}%)</Text>
              <Text style={[styles.summaryValue, tabularNumsStyle]}>
                {formatRupiah(totals.taxAmount)}
              </Text>
            </View>
          </>
        ) : null}

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={[styles.totalValue, tabularNumsStyle]}>
            {formatRupiah(totals.totalAmount)}
          </Text>
        </View>

        <View style={styles.ctaRow}>
          {showSaveBillBtn && onSaveOpenBill ? (
            <Pressable
              testID="cart-save-bill-btn"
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
            testID="cart-checkout-btn"
            onPress={onCheckout}
            disabled={isCartEmpty}
            accessibilityRole="button"
            accessibilityLabel="Lanjutkan ke Pembayaran"
            accessibilityState={{ disabled: isCartEmpty }}
            style={({ pressed }) => [
              styles.checkoutBtn,
              showSaveBillBtn && styles.checkoutBtnSplit,
              isCartEmpty && styles.checkoutBtnDisabled,
              pressed && !isCartEmpty && styles.checkoutBtnPressed,
            ]}
          >
            <Text
              style={[styles.checkoutBtnText, isCartEmpty && styles.checkoutBtnTextDisabled]}
              numberOfLines={1}
            >
              {showSaveBillBtn ? 'Bayar' : 'Lanjutkan ke Pembayaran'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
});

CartPanel.displayName = 'CartPanel';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.card,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headerTitle: {
    ...typography.h2,
    fontSize: 18,
    color: colors.textPrimary,
  },
  countText: {
    ...typography.caption,
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  exitBtn: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitBtnText: {
    ...typography.caption,
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  btnPressed: {
    opacity: 0.75,
  },
  contextStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  customerChipWrap: {
    flex: 1,
    minWidth: 0,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    overflow: 'hidden',
  },
  customerChipWrapActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  customerChipMain: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  customerChipText: {
    ...typography.caption,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  customerChipTextActive: {
    color: colors.primaryDark,
    fontWeight: '600',
  },
  customerClearBtn: {
    height: '100%',
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tableMiniInput: {
    width: 82,
    height: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: 8,
    paddingVertical: 0,
    ...typography.caption,
    color: colors.textPrimary,
  },
  tableMiniInputExpanded: {
    width: undefined,
    flex: 1,
  },
  openBillsBtn: {
    height: 34,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  openBillsBtnActive: {
    borderColor: colors.accentDark,
    backgroundColor: colors.warningSoft,
  },
  openBillsText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  openBillsTextActive: {
    color: colors.warningText,
    fontWeight: '700',
  },
  list: {
    flex: 1,
    minHeight: 110,
  },
  listContent: {
    paddingVertical: 4,
  },
  emptyListContent: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: 4,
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
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 4,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  itemTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    ...typography.bodyBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  itemUnitPrice: {
    ...typography.caption,
    fontSize: 13,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  deleteBtn: {
    width: 40,
    height: 40,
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
    fontSize: 15,
    color: colors.primary,
    flexShrink: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    minWidth: 42,
    minHeight: 42,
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
    fontSize: 15,
    color: colors.textPrimary,
    minWidth: 30,
    textAlign: 'center',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    marginBottom: 4,
  },
  totalLabel: {
    ...typography.h2,
    fontSize: 18,
    color: colors.textPrimary,
  },
  totalValue: {
    fontSize: 22,
    lineHeight: 26,
    fontFamily: typography.display.fontFamily,
    fontWeight: '800',
    color: colors.successText,
  },
  ctaRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  saveBillBtn: {
    flex: 0.42,
    height: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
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
    fontSize: 14,
    color: colors.primary,
  },
  checkoutBtn: {
    flex: 1,
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  checkoutBtnSplit: {
    flex: 0.58,
  },
  checkoutBtnDisabled: {
    backgroundColor: colors.disabledBg,
  },
  checkoutBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  checkoutBtnText: {
    ...typography.bodyBold,
    fontSize: 16,
    color: colors.card,
  },
  checkoutBtnTextDisabled: {
    color: colors.disabledText,
  },
});
