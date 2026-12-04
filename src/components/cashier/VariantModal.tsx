import React from 'react';
import {
  FlatList,
  Modal,
  Pressable,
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
import type { Product, ProductVariant } from '../../types/models';
import { formatRupiah } from '../../utils/currency';

interface VariantModalProps {
  visible: boolean;
  product: Product | null;
  trackStockEnabled?: boolean;
  onSelectVariant: (product: Product, variant: ProductVariant) => void;
  onClose: () => void;
}

export const VariantModal: React.FC<VariantModalProps> = ({
  visible,
  product,
  trackStockEnabled = true,
  onSelectVariant,
  onClose,
}) => {
  if (!product) return null;

  const activeVariants = (product.variants ?? []).filter((v) => v.is_active === 1);
  const trackStock = trackStockEnabled && product.track_stock === 1;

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
          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title} numberOfLines={1}>
                {product.name}
              </Text>
              <Text style={styles.subtitle}>Pilih varian untuk langsung masuk keranjang</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup pilihan varian"
              style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
            >
              <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          {activeVariants.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>Belum ada varian aktif untuk produk ini.</Text>
            </View>
          ) : (
            <FlatList
              data={activeVariants}
              keyExtractor={(v) => String(v.id)}
              numColumns={2}
              columnWrapperStyle={styles.row}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isOut = trackStock && item.stock_qty <= 0;
                return (
                  <Pressable
                    onPress={() => onSelectVariant(product, item)}
                    disabled={isOut}
                    accessibilityRole="button"
                    accessibilityLabel={`Varian ${item.variant_name}`}
                    accessibilityState={{ disabled: isOut }}
                    style={({ pressed }) => [
                      styles.variantBtn,
                      isOut && styles.variantBtnDisabled,
                      pressed && !isOut && styles.variantBtnPressed,
                    ]}
                  >
                    <Text
                      style={[styles.variantName, isOut && styles.variantNameDisabled]}
                      numberOfLines={2}
                    >
                      {item.variant_name}
                    </Text>
                    <Text
                      style={[
                        styles.variantPrice,
                        tabularNumsStyle,
                        isOut && styles.variantPriceDisabled,
                      ]}
                    >
                      {formatRupiah(item.sell_price)}
                    </Text>
                    {trackStock ? (
                      <Text
                        style={[
                          styles.variantStock,
                          tabularNumsStyle,
                          isOut ? styles.variantStockOut : undefined,
                        ]}
                      >
                        {isOut ? 'Stok Habis' : `Sisa Stok: ${item.stock_qty}`}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          )}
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
    maxWidth: 560,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  headerTextWrap: {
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
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  row: {
    gap: spacing.sm,
  },
  variantBtn: {
    flex: 1,
    minHeight: 68,
    backgroundColor: colors.canvas,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    justifyContent: 'center',
    gap: 4,
  },
  variantBtnPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  variantBtnDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.border,
  },
  variantName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  variantNameDisabled: {
    color: colors.disabledText,
  },
  variantPrice: {
    ...typography.h2,
    color: colors.primary,
  },
  variantPriceDisabled: {
    color: colors.disabledText,
  },
  variantStock: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  variantStockOut: {
    color: colors.dangerText,
  },
  emptyBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
  },
});
