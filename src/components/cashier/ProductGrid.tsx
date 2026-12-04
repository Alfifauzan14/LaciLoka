import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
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
import type { Product } from '../../types/models';
import { formatRupiah } from '../../utils/currency';

interface ProductGridProps {
  products: Product[];
  isLoading: boolean;
  trackStockEnabled?: boolean;
  errorMessage?: string | null;
  onPressProduct: (product: Product) => void;
  onRefresh?: () => void;
  onRetry?: () => void;
}

function getEffectiveStock(product: Product): number {
  if (product.has_variants === 1 && product.variants && product.variants.length > 0) {
    return product.variants.reduce((sum, v) => sum + (v.is_active === 1 ? v.stock_qty : 0), 0);
  }
  return product.stock_qty;
}

function getDisplayPrice(product: Product): string {
  if (product.has_variants === 1 && product.variants && product.variants.length > 0) {
    const activePrices = product.variants
      .filter((v) => v.is_active === 1)
      .map((v) => v.sell_price);
    if (activePrices.length > 0) {
      const minPrice = Math.min(...activePrices);
      return `Mulai ${formatRupiah(minPrice)}`;
    }
  }
  return formatRupiah(product.sell_price);
}

function getFallbackIconName(
  product: Product
): React.ComponentProps<typeof MaterialCommunityIcons>['name'] {
  if (product.unit_type === 'kg' || product.unit_type === 'liter') {
    return 'scale';
  }
  if (product.has_variants === 1) {
    return 'tag-multiple-outline';
  }
  return 'package-variant-closed';
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  isLoading,
  trackStockEnabled = true,
  errorMessage = null,
  onPressProduct,
  onRefresh,
  onRetry,
}) => {
  const { width } = useWindowDimensions();
  const numColumns = useMemo(() => (width >= 720 ? 3 : 2), [width]);

  if (isLoading && products.length === 0) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.stateTitle}>Memuat produk...</Text>
      </View>
    );
  }

  if (!isLoading && errorMessage && products.length === 0) {
    return (
      <View style={styles.centerState}>
        <MaterialCommunityIcons
          name="alert-circle-outline"
          size={40}
          color={colors.dangerText}
        />
        <Text style={styles.stateTitle}>Gagal memuat katalog</Text>
        <Text style={styles.stateSubtitle}>{errorMessage}</Text>
        {onRetry || onRefresh ? (
          <Pressable
            onPress={onRetry ?? onRefresh}
            accessibilityRole="button"
            accessibilityLabel="Coba Lagi"
            style={({ pressed }) => [styles.retryBtn, pressed && styles.retryBtnPressed]}
          >
            <Text style={styles.retryBtnText}>Coba Lagi</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (!isLoading && products.length === 0) {
    return (
      <View style={styles.centerState}>
        <MaterialCommunityIcons name="magnify-close" size={40} color={colors.textSecondary} />
        <Text style={styles.stateTitle}>Produk tidak ditemukan</Text>
        <Text style={styles.stateSubtitle}>
          Coba ubah kata kunci pencarian atau pilih kategori lain.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      key={numColumns}
      data={products}
      keyExtractor={(item) => String(item.id)}
      numColumns={numColumns}
      columnWrapperStyle={styles.columnWrapper}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      onRefresh={onRefresh}
      refreshing={isLoading}
      renderItem={({ item }) => {
        const effectiveStock = getEffectiveStock(item);
        const isTracked = trackStockEnabled && item.track_stock === 1;
        const isOutOfStock = isTracked && effectiveStock <= 0;
        const isLowStock = isTracked && effectiveStock > 0 && effectiveStock <= item.min_stock;

        let stockLabel = 'Stok Tanpa Batas';
        let stockBg: string = colors.successSoft;
        let stockColor: string = colors.successText;

        if (isTracked) {
          if (isOutOfStock) {
            stockLabel = 'Stok Habis';
            stockBg = colors.dangerSoft;
            stockColor = colors.dangerText;
          } else if (isLowStock) {
            stockLabel = `Stok: ${effectiveStock}`;
            stockBg = colors.warningSoft;
            stockColor = colors.warningText;
          } else {
            stockLabel = `Stok: ${effectiveStock}`;
            stockBg = colors.canvas;
            stockColor = colors.textSecondary;
          }
        }

        return (
          <Pressable
            onPress={() => onPressProduct(item)}
            accessibilityRole="button"
            accessibilityLabel={`Tambah ${item.name}`}
            style={({ pressed }) => [
              styles.card,
              isOutOfStock && styles.cardOutOfStock,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.imageContainer}>
              {item.image_path ? (
                <Image
                  source={{ uri: item.image_path }}
                  style={styles.image}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <MaterialCommunityIcons
                    name={getFallbackIconName(item)}
                    size={28}
                    color={colors.primary}
                  />
                </View>
              )}

              {item.has_variants === 1 ? (
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>Varian</Text>
                </View>
              ) : item.unit_type === 'kg' || item.unit_type === 'liter' ? (
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>{item.unit_type}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.cardBody}>
              <Text style={styles.productName} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={[styles.productPrice, tabularNumsStyle]} numberOfLines={1}>
                {getDisplayPrice(item)}
              </Text>
              {trackStockEnabled ? (
                <View style={[styles.stockBadge, { backgroundColor: stockBg }]}>
                  <Text
                    style={[styles.stockText, tabularNumsStyle, { color: stockColor }]}
                    numberOfLines={1}
                  >
                    {stockLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  columnWrapper: {
    gap: spacing.sm,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  stateTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  stateSubtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  retryBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  card: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    minHeight: 156,
  },
  cardOutOfStock: {
    opacity: 0.72,
  },
  cardPressed: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
    marginBottom: spacing.sm,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  typeBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  typeBadgeText: {
    ...typography.caption,
    color: colors.primary,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  productName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    lineHeight: 18,
  },
  productPrice: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  stockBadge: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 2,
  },
  stockText: {
    ...typography.caption,
  },
});
