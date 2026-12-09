import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type CompositeNavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  CurrencyText,
  EmptyState,
  FilterDropdown,
  type FilterDropdownOption,
} from '../../components/common';
import { ProductImportModal } from '../../components/products/ProductImportModal';
import {
  colors,
  fontFamilies,
  headerControl,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import { formatUnitShort, isPackUnit } from '../../constants/units';
import {
  getCategories,
  getProducts,
  type ProductWithSummary,
} from '../../db/repositories/productRepo';
import type { MainTabParamList } from '../../navigation/MainTabNavigator';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import type { Category } from '../../types/models';
import { formatRupiah } from '../../utils/currency';

type ProductListNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Produk'>,
  NativeStackNavigationProp<RootStackParamList>
>;

function renderPrice(product: ProductWithSummary) {
  if (
    product.has_variants === 1 &&
    product.min_variant_price !== null &&
    product.max_variant_price !== null
  ) {
    if (product.min_variant_price === product.max_variant_price) {
      return (
        <CurrencyText
          amount={product.min_variant_price}
          style={styles.productPrice}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        />
      );
    }
    return (
      <Text
        style={[styles.productPrice, tabularNumsStyle]}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {formatRupiah(product.min_variant_price)} - {formatRupiah(product.max_variant_price)}
      </Text>
    );
  }
  return (
    <CurrencyText
      amount={product.sell_price}
      style={styles.productPrice}
      adjustsFontSizeToFit
      minimumFontScale={0.75}
    />
  );
}

function renderStockText(product: ProductWithSummary) {
  const unitLabel = formatUnitShort(product.unit_type);
  if (product.track_stock === 0) {
    return (
      <Text style={[styles.stockText, styles.stockTextSuccess]} numberOfLines={1}>
        Stok Tanpa Batas
      </Text>
    );
  }

  if (product.has_variants === 1) {
    const totalStock = product.total_variant_stock;
    const minVariantStock = product.min_variant_stock;

    if (product.variant_count === 0 || totalStock <= 0) {
      return (
        <Text style={[styles.stockText, styles.stockTextDanger]} numberOfLines={1}>
          Stok Habis
        </Text>
      );
    }

    if (minVariantStock !== null && minVariantStock <= product.min_stock) {
      return (
        <Text
          style={[styles.stockText, styles.stockTextWarning, tabularNumsStyle]}
          numberOfLines={1}
        >
          Stok Menipis: {totalStock} {unitLabel}
        </Text>
      );
    }

    return (
      <Text
        style={[styles.stockText, styles.stockTextSuccess, tabularNumsStyle]}
        numberOfLines={1}
      >
        Stok: {totalStock} {unitLabel}
      </Text>
    );
  }

  if (product.stock_qty <= 0) {
    return (
      <Text style={[styles.stockText, styles.stockTextDanger]} numberOfLines={1}>
        Stok Habis
      </Text>
    );
  }

  if (product.stock_qty <= product.min_stock) {
    return (
      <Text
        style={[styles.stockText, styles.stockTextWarning, tabularNumsStyle]}
        numberOfLines={1}
      >
        Stok Menipis: {product.stock_qty} {unitLabel}
      </Text>
    );
  }

  return (
    <Text
      style={[styles.stockText, styles.stockTextSuccess, tabularNumsStyle]}
      numberOfLines={1}
    >
      Stok: {product.stock_qty} {unitLabel}
    </Text>
  );
}

interface ProductListItemProps {
  item: ProductWithSummary;
  onPress: (productId: number) => void;
}

const ProductListItem = React.memo<ProductListItemProps>(({ item, onPress }) => (
  <Pressable
    onPress={() => onPress(item.id)}
    style={({ pressed }) => [pressed && styles.pressedItem]}
    accessibilityRole="button"
    accessibilityLabel={`Ubah produk ${item.name}`}
  >
    <Card style={styles.productCard}>
      <View style={styles.productRow}>
        {item.image_path ? (
          <Image
            source={{ uri: item.image_path }}
            style={styles.thumbnail}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.thumbnailPlaceholder}>
            <Ionicons name="cube-outline" size={24} color={colors.primary} />
          </View>
        )}

        <View style={styles.productInfo}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={styles.metaText} numberOfLines={1}>
            {item.category_name || 'Tanpa Kategori'} ·{' '}
            {isPackUnit(item.unit_type) && (item.unit_pack_qty ?? 1) > 1
              ? `${formatUnitShort(item.unit_type)} · isi ${item.unit_pack_qty}`
              : formatUnitShort(item.unit_type)}
          </Text>
          {renderPrice(item)}
          <View style={styles.metaLineRow}>
            {renderStockText(item)}
            {item.has_variants === 1 ? (
              <Text style={[styles.variantText, tabularNumsStyle]} numberOfLines={1}>
                · {item.variant_count} Varian
              </Text>
            ) : null}
          </View>
        </View>

        <Ionicons
          name="chevron-forward"
          size={18}
          color={colors.textSecondary}
        />
      </View>
    </Card>
  </Pressable>
));

ProductListItem.displayName = 'ProductListItem';

export default function ProductListScreen(): React.JSX.Element {
  const navigation = useNavigation<ProductListNavProp>();
  const route = useRoute<RouteProp<MainTabParamList, 'Produk'>>();

  const [products, setProducts] = useState<ProductWithSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [lowStockOnly, setLowStockOnly] = useState<boolean>(
    Boolean(route.params?.filterLowStock)
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [importVisible, setImportVisible] = useState(false);
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (route.params?.filterLowStock !== undefined) {
      setLowStockOnly(Boolean(route.params.filterLowStock));
    }
  }, [route.params?.filterLowStock]);

  const loadData = useCallback(() => {
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const cats = getCategories();
      const list = getProducts({
        categoryId: selectedCategoryId,
        search: search.trim(),
        lowStockOnly,
      });

      setCategories(cats);
      setProducts(list);
      hasLoadedRef.current = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar produk.';
      setErrorMsg(msg);
      if (!hasLoadedRef.current) {
        setProducts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [lowStockOnly, search, selectedCategoryId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handlePressProduct = useCallback(
    (productId: number) => {
      navigation.navigate('ProductForm', { productId });
    },
    [navigation]
  );

  const keyExtractor = useCallback((item: ProductWithSummary) => String(item.id), []);

  const renderItem = useCallback(
    ({ item }: { item: ProductWithSummary }) => (
      <ProductListItem item={item} onPress={handlePressProduct} />
    ),
    [handlePressProduct]
  );

  const activeCategoryName = useMemo(() => {
    if (lowStockOnly) return 'Stok Menipis';
    if (selectedCategoryId === null) return 'Semua Kategori';
    return categories.find((c) => c.id === selectedCategoryId)?.name ?? 'Semua Kategori';
  }, [categories, lowStockOnly, selectedCategoryId]);

  const filterKey = lowStockOnly
    ? 'low-stock'
    : selectedCategoryId === null
      ? 'all'
      : `category-${selectedCategoryId}`;

  const filterOptions = useMemo<FilterDropdownOption[]>(
    () => [
      { key: 'all', label: 'Semua Kategori', icon: 'apps-outline' },
      {
        key: 'low-stock',
        label: 'Stok Menipis',
        icon: 'alert-circle-outline',
        tone: 'warning',
        hint: 'Hanya produk yang stoknya sudah di bawah batas minimum.',
      },
      ...categories.map((cat) => ({
        key: `category-${cat.id}`,
        label: cat.name,
        icon: 'pricetag-outline' as const,
      })),
    ],
    [categories]
  );

  const handleSelectFilter = (key: string) => {
    if (key === 'all') {
      setSelectedCategoryId(null);
      setLowStockOnly(false);
      return;
    }
    if (key === 'low-stock') {
      setSelectedCategoryId(null);
      setLowStockOnly(true);
      return;
    }
    setLowStockOnly(false);
    setSelectedCategoryId(Number(key.replace('category-', '')));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Text style={styles.title} numberOfLines={1}>
          Produk
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setImportVisible(true)}
            hitSlop={6}
            style={({ pressed }) => [styles.categoryBtn, pressed && styles.pressedItem]}
            accessibilityRole="button"
            accessibilityLabel="Impor Produk Excel atau CSV"
            testID="header-import-product-btn"
          >
            <Ionicons
              name="cloud-upload-outline"
              size={headerControl.iconSize}
              color={colors.card}
            />
            <Text style={styles.categoryBtnText}>Impor</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('CategoryManager')}
            hitSlop={6}
            style={({ pressed }) => [styles.categoryBtn, pressed && styles.pressedItem]}
            accessibilityRole="button"
            accessibilityLabel="Kelola Kategori"
            testID="header-category-btn"
          >
            <Ionicons
              name="pricetags-outline"
              size={headerControl.iconSize}
              color={colors.card}
            />
            <Text style={styles.categoryBtnText}>Kategori</Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('ProductForm', {})}
            hitSlop={6}
            style={({ pressed }) => [styles.addBtn, pressed && styles.pressedItem]}
            accessibilityRole="button"
            accessibilityLabel="+ Tambah Produk"
            testID="header-add-product-btn"
          >
            <Ionicons
              name="add"
              size={headerControl.iconSize}
              color={colors.card}
            />
            <Text style={styles.addBtnText}>Produk</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.container}>
        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Cari nama produk atau barcode..."
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Cari produk"
              style={styles.searchInput}
              returnKeyType="search"
            />
            {search.length > 0 && (
              <Pressable
                onPress={() => setSearch('')}
                style={styles.clearSearchBtn}
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian"
              >
                <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>

          <FilterDropdown
            label={activeCategoryName}
            icon={lowStockOnly ? 'alert-circle-outline' : 'funnel-outline'}
            active={filterKey !== 'all'}
            options={filterOptions}
            selectedKey={filterKey}
            onSelect={handleSelectFilter}
            accessibilityLabel={`Filter kategori, saat ini ${activeCategoryName}`}
            testID="product-filter-dropdown"
            optionTestIDPrefix="product-filter-option"
            style={styles.filterDropdown}
          />
        </View>

        {errorMsg ? (
          <View style={styles.errorBanner} testID="product-error-banner">
            <View style={styles.errorBannerBody}>
              <Ionicons name="alert-circle-outline" size={20} color={colors.dangerText} />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
            <Button title="Coba Lagi" variant="outline" onPress={loadData} />
          </View>
        ) : null}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Memuat daftar produk...</Text>
          </View>
        ) : (
          <FlatList
            data={products}
            keyExtractor={keyExtractor}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            contentContainerStyle={
              products.length === 0 ? styles.emptyListContent : styles.listContent
            }
            ListEmptyComponent={
              <EmptyState
                title={
                  lowStockOnly
                    ? 'Tidak Ada Stok Menipis'
                    : search.trim()
                      ? 'Produk Tidak Ditemukan'
                      : 'Belum Ada Produk'
                }
                description={
                  lowStockOnly
                    ? 'Semua produk dengan pelacakan stok masih dalam batas aman.'
                    : search.trim()
                      ? 'Coba ubah kata kunci pencarian atau filter kategori Anda.'
                      : 'Tambahkan produk pertama Anda agar siap dijual di Kasir.'
                }
                actionLabel={
                  lowStockOnly || search.trim() ? 'Tampilkan Semua' : '+ Tambah Produk'
                }
                onAction={() => {
                  if (lowStockOnly || search.trim()) {
                    setLowStockOnly(false);
                    setSelectedCategoryId(null);
                    setSearch('');
                  } else {
                    navigation.navigate('ProductForm', {});
                  }
                }}
              />
            }
            renderItem={renderItem}
          />
        )}
      </View>

      <ProductImportModal
        visible={importVisible}
        onClose={() => setImportVisible(false)}
        onImported={loadData}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
    gap: spacing.sm,
  },
  title: {
    ...typography.h1,
    color: colors.card,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  categoryBtn: {
    height: headerControl.height,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  categoryBtnText: {
    fontSize: headerControl.fontSize,
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    color: colors.card,
  },
  addBtn: {
    height: headerControl.height,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  addBtnText: {
    fontSize: headerControl.fontSize,
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    color: colors.card,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  searchWrap: {
    flex: 7,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    ...typography.body,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
  },
  clearSearchBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.md,
  },
  filterDropdown: {
    flex: 3,
    minWidth: 0,
  },
  errorBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    gap: spacing.sm,
  },
  errorBannerBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorBannerText: {
    ...typography.body,
    color: colors.dangerText,
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  emptyListContent: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  pressedItem: {
    opacity: 0.85,
  },
  productCard: {
    padding: spacing.md,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
  },
  thumbnailPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
    gap: spacing.xs,
  },
  productName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  variantText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.primary,
  },
  metaLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  productPrice: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  stockText: {
    ...typography.caption,
    fontWeight: '600',
  },
  stockTextSuccess: {
    color: colors.successText,
  },
  stockTextWarning: {
    color: colors.warningText,
  },
  stockTextDanger: {
    color: colors.dangerText,
  },
});
