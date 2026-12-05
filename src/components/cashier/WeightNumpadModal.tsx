import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
import { getUnitDefinition } from '../../constants/units';
import type { Product } from '../../types/models';
import { calculateItemSubtotal, formatRupiah } from '../../utils/currency';

interface WeightNumpadModalProps {
  visible: boolean;
  product: Product | null;
  existingCartQty?: number;
  trackStockEnabled?: boolean;
  onConfirm: (product: Product, qty: number) => void;
  onClose: () => void;
}

const NUMPAD_KEYS = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  '.', '0', 'BACK',
] as const;

export const WeightNumpadModal: React.FC<WeightNumpadModalProps> = ({
  visible,
  product,
  existingCartQty = 0,
  trackStockEnabled = true,
  onConfirm,
  onClose,
}) => {
  const [inputStr, setInputStr] = useState<string>('');

  useEffect(() => {
    if (visible) {
      setInputStr('');
    }
  }, [visible, product?.id]);

  const parsedQty = useMemo(() => {
    const num = parseFloat(inputStr);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.round(num * 1000) / 1000;
  }, [inputStr]);

  if (!product) return null;

  const unitDef = getUnitDefinition(product.unit_type);
  const unitShort = unitDef.shortLabel;
  const quickChips = unitDef.quickAmounts.map((amt) => String(amt));

  const isTracked = trackStockEnabled && product.track_stock === 1;
  const remainingStock = Math.max(0, Math.round((product.stock_qty - existingCartQty) * 1000) / 1000);
  const totalWithCart = Math.round((existingCartQty + parsedQty) * 1000) / 1000;
  const subtotal = calculateItemSubtotal(parsedQty, product.sell_price);
  const exceedsStock = isTracked && totalWithCart > product.stock_qty;
  const canSubmit = parsedQty > 0 && !exceedsStock;

  const handleKeyPress = (key: (typeof NUMPAD_KEYS)[number]) => {
    if (key === 'BACK') {
      setInputStr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === '.') {
      setInputStr((prev) => {
        if (prev.includes('.')) return prev;
        return prev.length === 0 ? '0.' : `${prev}.`;
      });
      return;
    }
    setInputStr((prev) => {
      if (prev === '0') return key;
      if (prev.length >= 8) return prev;
      return `${prev}${key}`;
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
              <View style={styles.headerInfo}>
                <Text style={styles.title} numberOfLines={1}>
                  {product.name}
                </Text>
                <Text style={[styles.subtitle, tabularNumsStyle]}>
                  {formatRupiah(product.sell_price)} / {unitShort}
                  {isTracked ? `  |  Stok: ${product.stock_qty} ${unitShort}` : ''}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Tutup input berat"
                style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              >
                <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.columns}>
              <View style={styles.leftCol}>
                <View style={styles.displayBox}>
                  <Text style={styles.displayLabel}>Jumlah ({unitDef.label})</Text>
                  <View style={styles.displayValueRow}>
                    <Text style={[styles.displayValue, tabularNumsStyle]}>
                      {inputStr || '0'}
                    </Text>
                    <Text style={styles.displayUnit}>{unitShort}</Text>
                  </View>
                  <Text style={[styles.subtotalPreview, tabularNumsStyle]}>
                    Subtotal: {formatRupiah(subtotal)}
                  </Text>
                  {exceedsStock ? (
                    <Text style={[styles.errorText, tabularNumsStyle]}>
                      {existingCartQty > 0
                        ? `Melebihi stok tersedia (di keranjang: ${existingCartQty}, sisa: ${remainingStock} ${unitShort})`
                        : `Melebihi stok tersedia (${product.stock_qty} ${unitShort})`}
                    </Text>
                  ) : null}
                </View>

                <Text style={styles.quickLabel}>Pilihan Cepat</Text>
                <View style={styles.quickRow}>
                  {quickChips.map((chip) => {
                    const isActive = inputStr === chip;
                    return (
                      <Pressable
                        key={chip}
                        onPress={() => setInputStr(chip)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isActive }}
                        style={({ pressed }) => [
                          styles.quickChip,
                          isActive && styles.quickChipActive,
                          pressed && styles.quickChipPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.quickChipText,
                            tabularNumsStyle,
                            isActive && styles.quickChipTextActive,
                          ]}
                        >
                          {chip} {unitShort}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => {
                    if (canSubmit) {
                      onConfirm(product, parsedQty);
                    }
                  }}
                  disabled={!canSubmit}
                  accessibilityRole="button"
                  accessibilityLabel="Tambah ke Keranjang"
                  accessibilityState={{ disabled: !canSubmit }}
                  style={({ pressed }) => [
                    styles.submitBtn,
                    !canSubmit && styles.submitBtnDisabled,
                    pressed && canSubmit && styles.submitBtnPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.submitBtnText,
                      !canSubmit && styles.submitBtnTextDisabled,
                    ]}
                  >
                    Tambah ke Keranjang
                  </Text>
                </Pressable>
              </View>

              <View style={styles.rightCol}>
                <View style={styles.numpadGrid}>
                  {NUMPAD_KEYS.map((key) => {
                    const isBack = key === 'BACK';
                    return (
                      <Pressable
                        key={key}
                        onPress={() => handleKeyPress(key)}
                        accessibilityRole="button"
                        accessibilityLabel={isBack ? 'Hapus' : key}
                        style={({ pressed }) => [
                          styles.numKey,
                          isBack && styles.numKeyBack,
                          pressed && styles.numKeyPressed,
                        ]}
                      >
                        {isBack ? (
                          <Text style={styles.numKeyBackText}>Hapus</Text>
                        ) : (
                          <Text style={[styles.numKeyText, tabularNumsStyle]}>{key}</Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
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
    maxWidth: 640,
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
    gap: spacing.sm,
  },
  headerInfo: {
    flex: 1,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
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
    gap: spacing.md,
  },
  leftCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rightCol: {
    flex: 1,
  },
  displayBox: {
    backgroundColor: colors.canvas,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
  },
  displayLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  displayValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  displayValue: {
    fontSize: 30,
    lineHeight: 36,
    fontFamily: typography.display.fontFamily,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  displayUnit: {
    ...typography.h2,
    color: colors.textSecondary,
  },
  subtotalPreview: {
    ...typography.bodyBold,
    color: colors.primary,
    marginTop: 2,
  },
  errorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  quickLabel: {
    ...typography.caption,
    color: colors.textSecondary,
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
  submitBtn: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  submitBtnDisabled: {
    backgroundColor: colors.disabledBg,
  },
  submitBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  submitBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  submitBtnTextDisabled: {
    color: colors.disabledText,
  },
  numpadGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  numKey: {
    width: '31.5%',
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numKeyBack: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  numKeyPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  numKeyText: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  numKeyBackText: {
    ...typography.bodyBold,
    color: colors.dangerText,
  },
});
