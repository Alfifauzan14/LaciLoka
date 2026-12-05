import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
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
  HorizontalChipScroll,
} from '../../components/common';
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

  useEffect(() => {
    if (route.params?.filterLowStock !== undefined) {
      setLowStockOnly(Boolean(route.params.filterLowStock));
    }
  }, [route.params?.filterLowStock]);

  const loadData = useCallback(() => {
    setLoading(true);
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar produk.';
      setErrorMsg(msg);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [lowStockOnly, search, selectedCategoryId]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const renderPrice = (product: ProductWithSummary) => {
    if (
      product.has_variants === 1 &&
      product.min_variant_price !== null &&
      product.max_variant_price !== null
    ) {
      if (product.min_variant_price === product.max_variant_price) {
        return <CurrencyText amount={product.min_variant_price} style={styles.productPrice} />;
      }
      return (
        <Text style={[styles.productPrice, tabularNumsStyle]}>
          {formatRupiah(product.min_variant_price)} - {formatRupiah(product.max_variant_price)}
        </Text>
      );
    }
    return <CurrencyText amount={product.sell_price} style={styles.productPrice} />;
  };

  const renderStockBadge = (product: ProductWithSummary) => {
    const unitLabel = formatUnitShort(product.unit_type);
    if (product.track_stock === 0) {
      return (
        <View style={[styles.stockBadge, styles.stockBadgeSuccess]}>
          <Text style={[styles.stockText, styles.stockTextSuccess]}>
            Stok Tanpa Batas
          </Text>
        </View>
      );
    }

    if (product.has_variants === 1) {
      const totalStock = product.total_variant_stock;
      const minVariantStock = product.min_variant_stock;

      if (product.variant_count === 0 || totalStock <= 0) {
        return (
          <View style={[styles.stockBadge, styles.stockBadgeDanger]}>
            <Text style={[styles.stockText, styles.stockTextDanger]}>Stok Habis</Text>
          </View>
        );
      }

      if (minVariantStock !== null && minVariantStock <= product.min_stock) {
        return (
          <View style={[styles.stockBadge, styles.stockBadgeWarning]}>
            <Text style={[styles.stockText, styles.stockTextWarning, tabularNumsStyle]}>
              Stok Menipis: {totalStock} {unitLabel}
            </Text>
          </View>
        );
      }

      return (
        <View style={[styles.stockBadge, styles.stockBadgeSuccess]}>
          <Text style={[styles.stockText, styles.stockTextSuccess, tabularNumsStyle]}>
            Stok: {totalStock} {unitLabel}
          </Text>
        </View>
      );
    }

    if (product.stock_qty <= 0) {
      return (
        <View style={[styles.stockBadge, styles.stockBadgeDanger]}>
          <Text style={[styles.stockText, styles.stockTextDanger]}>Stok Habis</Text>
        </View>
      );
    }

    if (product.stock_qty <= product.min_stock) {
      return (
        <View style={[styles.stockBadge, styles.stockBadgeWarning]}>
          <Text style={[styles.stockText, styles.stockTextWarning, tabularNumsStyle]}>
            Stok Menipis: {product.stock_qty} {unitLabel}
          </Text>
        </View>
      );
    }

    return (
      <View style={[styles.stockBadge, styles.stockBadgeSuccess]}>
        <Text style={[styles.stockText, styles.stockTextSuccess, tabularNumsStyle]}>
          Stok: {product.stock_qty} {unitLabel}
        </Text>
      </View>
    );
  };

  const allSelected = selectedCategoryId === null && !lowStockOnly;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Text style={styles.title} numberOfLines={1}>
          Produk
        </Text>
        <View style={styles.headerActions}>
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

        <View style={styles.filterBarWrap}>
          <HorizontalChipScroll contentContainerStyle={styles.filterScroll}>
            <Pressable
              onPress={() => {
                setSelectedCategoryId(null);
                setLowStockOnly(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: allSelected }}
              style={[styles.chip, allSelected && styles.chipActive]}
            >
              <Text style={[styles.chipText, allSelected && styles.chipTextActive]}>
                Semua
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setLowStockOnly((prev) => !prev)}
              accessibilityRole="button"
              accessibilityState={{ selected: lowStockOnly }}
              style={[styles.chip, lowStockOnly && styles.chipWarningActive]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={lowStockOnly ? colors.card : colors.warningText}
              />
              <Text
                style={[
                  styles.chipText,
                  lowStockOnly ? styles.chipTextActive : styles.chipWarningText,
                ]}
              >
                Stok Menipis
              </Text>
            </Pressable>

            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() =>
                    setSelectedCategoryId((prev) => (prev === cat.id ? null : cat.id))
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </HorizontalChipScroll>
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
            keyExtractor={(item) => String(item.id)}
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
            renderItem={({ item }) => (
              <Pressable
                onPress={() => navigation.navigate('ProductForm', { productId: item.id })}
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
                      <View style={styles.badgeRow}>
                        {renderStockBadge(item)}
                        {item.has_variants === 1 && (
                          <View style={styles.variantPill}>
                            <Text style={[styles.variantPillText, tabularNumsStyle]}>
                              {item.variant_count} Varian
                            </Text>
                          </View>
                        )}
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
            )}
          />
        )}
      </View>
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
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
  filterBarWrap: {
    paddingVertical: spacing.sm,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  chip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipWarningActive: {
    backgroundColor: colors.warningText,
    borderColor: colors.warningText,
  },
  chipText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  chipWarningText: {
    color: colors.warningText,
  },
  chipTextActive: {
    color: colors.card,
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  variantPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  variantPillText: {
    ...typography.caption,
    color: colors.primary,
  },
  priceStockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  productPrice: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  stockBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderWidth: 1,
  },
  stockBadgeSuccess: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  stockBadgeWarning: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.accentDark,
  },
  stockBadgeDanger: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
  },
  stockText: {
    ...typography.caption,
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
