import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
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
import { formatUnitShort, isDecimalUnit, isPackUnit } from '../../constants/units';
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
  if (isDecimalUnit(product.unit_type)) {
    return 'scale';
  }
  if (product.has_variants === 1) {
    return 'tag-multiple-outline';
  }
  if (isPackUnit(product.unit_type)) {
    return 'package-variant';
  }
  return 'package-variant-closed';
}

function getUnitBadgeLabel(product: Product): string | null {
  if (product.has_variants === 1) {
    return 'Varian';
  }
  const unitShort = formatUnitShort(product.unit_type);
  const packQty = product.unit_pack_qty ?? 1;
  if (isPackUnit(product.unit_type) && packQty > 1) {
    return `${unitShort} (${packQty})`;
  }
  if (isDecimalUnit(product.unit_type) || product.unit_type !== 'pcs') {
    return unitShort;
  }
  return null;
}

interface ProductCardProps {
  item: Product;
  trackStockEnabled: boolean;
  onPress: (product: Product) => void;
}

const ProductCard = React.memo<ProductCardProps>(
  ({ item, trackStockEnabled, onPress }) => {
    const effectiveStock = getEffectiveStock(item);
    const isTracked = trackStockEnabled && item.track_stock === 1;
    const isOutOfStock = isTracked && effectiveStock <= 0;
    const isLowStock = isTracked && effectiveStock > 0 && effectiveStock <= item.min_stock;
    const unitShort = formatUnitShort(item.unit_type);
    const badgeLabel = getUnitBadgeLabel(item);

    let stockLabel = 'Stok Tanpa Batas';
    let stockColor: string = colors.successText;

    if (isTracked) {
      if (isOutOfStock) {
        stockLabel = 'Stok Habis';
        stockColor = colors.dangerText;
      } else if (isLowStock) {
        stockLabel = `Stok: ${effectiveStock} ${unitShort}`;
        stockColor = colors.warningText;
      } else {
        stockLabel = `Stok: ${effectiveStock} ${unitShort}`;
        stockColor = colors.textSecondary;
      }
    }

    return (
      <Pressable
        onPress={() => onPress(item)}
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
                size={30}
                color={colors.primary}
              />
            </View>
          )}
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.priceRow}>
            <Text
              style={[styles.productPrice, tabularNumsStyle]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
            >
              {getDisplayPrice(item)}
            </Text>
            {item.has_variants !== 1 ? (
              <Text style={styles.unitSuffix} numberOfLines={1}>
                /{unitShort}
              </Text>
            ) : null}
          </View>
          <View style={styles.metaRow}>
            {trackStockEnabled ? (
              <Text
                style={[styles.stockText, tabularNumsStyle, { color: stockColor }]}
                numberOfLines={1}
              >
                {stockLabel}
              </Text>
            ) : null}
            {badgeLabel ? (
              <Text style={styles.typeLabelText} numberOfLines={1}>
                {trackStockEnabled ? `· ${badgeLabel}` : badgeLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }
);

ProductCard.displayName = 'ProductCard';

export const ProductGrid: React.FC<ProductGridProps> = React.memo(({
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

  // Pad the last row with invisible spacers so 1 or 2 leftover products keep the same card width.
  const gridData = useMemo<Array<Product | null>>(() => {
    const remainder = products.length % numColumns;
    if (remainder === 0) return products;
    return [...products, ...Array<null>(numColumns - remainder).fill(null)];
  }, [products, numColumns]);

  const keyExtractor = useCallback(
    (item: Product | null, index: number) => (item ? String(item.id) : `spacer-${index}`),
    []
  );

  const renderItem = useCallback(
    ({ item }: { item: Product | null }) => {
      if (!item) {
        return <View style={styles.spacer} pointerEvents="none" />;
      }
      return (
        <ProductCard
          item={item}
          trackStockEnabled={trackStockEnabled}
          onPress={onPressProduct}
        />
      );
    },
    [onPressProduct, trackStockEnabled]
  );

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
      data={gridData}
      keyExtractor={keyExtractor}
      numColumns={numColumns}
      columnWrapperStyle={styles.columnWrapper}
      contentContainerStyle={styles.listContent}
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      windowSize={5}
      removeClippedSubviews={Platform.OS === 'android'}
      onRefresh={onRefresh}
      refreshing={isLoading}
      renderItem={renderItem}
    />
  );
});

ProductGrid.displayName = 'ProductGrid';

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
    padding: 12,
  },
  spacer: {
    flex: 1,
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
    aspectRatio: 16 / 9,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
    marginBottom: spacing.sm,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.canvas,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 5,
  },
  productName: {
    ...typography.bodyBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 2,
  },
  productPrice: {
    ...typography.bodyBold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.primary,
    flexShrink: 1,
  },
  unitSuffix: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    flexShrink: 0,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  stockText: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '600',
  },
  typeLabelText: {
    ...typography.caption,
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
});
