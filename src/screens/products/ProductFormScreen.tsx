import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { BarcodeScannerModal } from '../../components/cashier/BarcodeScannerModal';
import {
  Button,
  Card,
  Input,
  Modal,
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
import {
  UNIT_GROUP_LABELS,
  calculatePackBreakdown,
  getAvailableUnits,
  getUnitDefinition,
  isDecimalUnit,
  type UnitDefinition,
  type UnitGroup,
} from '../../constants/units';
import {
  createCategory,
  createProduct,
  deleteProduct,
  findActiveProductByName,
  getCategories,
  getProductById,
  updateProduct,
} from '../../db/repositories/productRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { useCartStore } from '../../store/useCartStore';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { Category, UnitType } from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import {
  formatIntegerWithDots,
  parseFormattedInteger,
  sanitizeDecimalInput,
  sanitizeFormattedIntegerInput,
} from '../../utils/inputSanitizer';

type ProductFormNavProp = NativeStackNavigationProp<RootStackParamList, 'ProductForm'>;
type ProductFormRouteProp = RouteProp<RootStackParamList, 'ProductForm'>;

interface VariantDraft {
  localKey: string;
  id?: number;
  variant_name: string;
  barcode: string;
  cost_price: string;
  sell_price: string;
  stock_qty: string;
}

type BarcodeScanTarget =
  | { type: 'product' }
  | { type: 'variant'; localKey: string }
  | null;

const UNIT_GROUP_ORDER: UnitGroup[] = ['umum', 'grosir', 'apotek', 'timbang'];

function parseStockNumber(raw: string, decimalMode: boolean): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (decimalMode) {
    const cleaned = trimmed.replace(/,/g, '.');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return parseFormattedInteger(trimmed);
}

function normalizeStockForUnit(
  raw: string,
  prevIsDecimal: boolean,
  nextIsDecimal: boolean
): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (nextIsDecimal) {
    const num = parseStockNumber(trimmed, prevIsDecimal);
    if (!Number.isFinite(num)) return '';
    return sanitizeDecimalInput(String(Math.max(0, num)), 3);
  }
  const num = parseStockNumber(trimmed, prevIsDecimal);
  if (!Number.isFinite(num)) return '';
  return formatIntegerWithDots(Math.max(0, Math.round(num)));
}

async function persistProductImage(sourceUri: string): Promise<string> {
  if (Platform.OS === 'web') return sourceUri;
  try {
    const { Directory, File, Paths } = await import('expo-file-system');
    const productsDir = new Directory(Paths.document, 'products');
    if (!productsDir.exists) {
      productsDir.create({ intermediates: true, idempotent: true });
    }
    const extMatch = /\.([a-zA-Z0-9]+)(?:\?|$)/.exec(sourceUri);
    const rawExt = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const ext = ['jpg', 'jpeg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
    const destFile = new File(productsDir, `product_${Date.now()}.${ext}`);
    const srcFile = new File(sourceUri);
    await srcFile.copy(destFile);
    return destFile.uri;
  } catch {
    return sourceUri;
  }
}

export default function ProductFormScreen(): React.JSX.Element {
  const navigation = useNavigation<ProductFormNavProp>();
  const route = useRoute<ProductFormRouteProp>();
  const productId = route.params?.productId;
  const isEditing = typeof productId === 'number';

  const featureFlags = useSettingsStore((s) => s.featureFlags);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(isEditing);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [unitType, setUnitType] = useState<UnitType>('pcs');
  const [unitPackQty, setUnitPackQty] = useState('1');
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [unitSearch, setUnitSearch] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [trackStock, setTrackStock] = useState(featureFlags.trackStock);
  const [stockQty, setStockQty] = useState('0');
  const [minStock, setMinStock] = useState('5');
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([]);

  const [scanTarget, setScanTarget] = useState<BarcodeScanTarget>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    unitPackQty?: string;
    costPrice?: string;
    sellPrice?: string;
    stockQty?: string;
    minStock?: string;
  }>({});

  const loadInitial = useCallback(() => {
    setLoadError(null);
    setLoading(true);
    try {
      const cats = getCategories();
      setCategories(cats);

      if (isEditing && productId !== undefined) {
        const existing = getProductById(productId);
        if (!existing) {
          setLoadError('Produk tidak ditemukan.');
        } else {
          const existingUnitDef = getUnitDefinition(existing.unit_type);
          const existingIsDecimal = existingUnitDef.isDecimal;
          const loadedPack =
            existing.unit_pack_qty && existing.unit_pack_qty > 0
              ? existing.unit_pack_qty
              : existingUnitDef.defaultPackQty;

          setName(existing.name);
          setCategoryId(existing.category_id);
          setBarcode(existing.barcode ?? '');
          setImagePath(existing.image_path ?? null);
          setUnitType(existing.unit_type);
          setUnitPackQty(formatIntegerWithDots(loadedPack));
          setCostPrice(formatIntegerWithDots(existing.cost_price));
          setSellPrice(formatIntegerWithDots(existing.sell_price));
          setTrackStock(existing.track_stock === 1);
          setStockQty(
            existingIsDecimal
              ? String(existing.stock_qty)
              : formatIntegerWithDots(existing.stock_qty)
          );
          setMinStock(
            existingIsDecimal
              ? String(existing.min_stock)
              : formatIntegerWithDots(existing.min_stock)
          );
          setHasVariants(existing.has_variants === 1);
          setVariants(
            (existing.variants ?? []).map((v, idx) => ({
              localKey: `${v.id}-${idx}`,
              id: v.id,
              variant_name: v.variant_name,
              barcode: v.barcode ?? '',
              cost_price: formatIntegerWithDots(v.cost_price),
              sell_price: formatIntegerWithDots(v.sell_price),
              stock_qty: existingIsDecimal
                ? String(v.stock_qty)
                : formatIntegerWithDots(v.stock_qty),
            }))
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data produk.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [isEditing, productId]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const currentUnitDef = useMemo(() => getUnitDefinition(unitType), [unitType]);
  const isWeightUnit = currentUnitDef.isDecimal;
  const showPackSection = currentUnitDef.isPackUnit;

  const availableUnits = useMemo(
    () => getAvailableUnits(featureFlags.enableWeightUnits),
    [featureFlags.enableWeightUnits]
  );

  const groupedUnits = useMemo(() => {
    const query = unitSearch.trim().toLowerCase();
    const filtered = query
      ? availableUnits.filter(
          (u) =>
            u.label.toLowerCase().includes(query) ||
            u.shortLabel.toLowerCase().includes(query) ||
            u.value.toLowerCase().includes(query) ||
            u.groupLabel.toLowerCase().includes(query) ||
            u.subUnitLabel.toLowerCase().includes(query) ||
            u.calcHint.toLowerCase().includes(query)
        )
      : availableUnits;

    return UNIT_GROUP_ORDER.map((group) => ({
      group,
      title: UNIT_GROUP_LABELS[group],
      items: filtered.filter((u) => u.group === group),
    })).filter((section) => section.items.length > 0);
  }, [availableUnits, unitSearch]);

  const selectedCategoryName = useMemo(() => {
    if (categoryId === null) return 'Tanpa Kategori';
    return categories.find((c) => c.id === categoryId)?.name ?? 'Tanpa Kategori';
  }, [categories, categoryId]);

  const duplicateProduct = useMemo(() => {
    if (loading) return null;
    return findActiveProductByName(name, productId);
  }, [loading, name, productId]);

  const parsedCostNum = useMemo(() => parseFormattedInteger(costPrice), [costPrice]);
  const parsedSellNum = useMemo(() => parseFormattedInteger(sellPrice), [sellPrice]);
  const parsedPackNum = useMemo(() => parseFormattedInteger(unitPackQty), [unitPackQty]);

  const marginPreview = useMemo(() => {
    const diff = parsedSellNum - parsedCostNum;
    const pct = parsedSellNum > 0 ? Math.round((diff / parsedSellNum) * 1000) / 10 : 0;
    return { diff, pct };
  }, [parsedCostNum, parsedSellNum]);

  const topPackBreakdown = useMemo(() => {
    if (!showPackSection || parsedPackNum <= 1) return null;
    if (parsedCostNum <= 0 && parsedSellNum <= 0) return null;
    return calculatePackBreakdown(parsedCostNum, parsedSellNum, parsedPackNum);
  }, [parsedCostNum, parsedPackNum, parsedSellNum, showPackSection]);

  const pickImageFromGallery = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          showToast('warning', 'Izin Ditolak', 'Aktifkan izin galeri untuk memilih foto produk.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const persisted = await persistProductImage(res.assets[0].uri);
        setImagePath(persisted);
      }
    } catch {
      showToast('error', 'Gagal Memilih Foto', 'Tidak dapat membuka galeri perangkat.');
    }
  };

  const pickImageFromCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        showToast(
          'warning',
          'Izin Kamera Ditolak',
          'Aktifkan izin kamera untuk memotret foto produk.'
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const persisted = await persistProductImage(res.assets[0].uri);
        setImagePath(persisted);
      }
    } catch {
      showToast(
        'error',
        'Gagal Membuka Kamera',
        'Tidak dapat mengambil foto dari kamera perangkat.'
      );
    }
  };

  const handleCreateInlineCategory = () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      const msg = 'Nama kategori wajib diisi.';
      setCategoryError(msg);
      showToast('error', 'Periksa Nama Kategori', msg);
      return;
    }

    setSavingCategory(true);
    setCategoryError(null);
    try {
      const created = createCategory(trimmed);
      setCategories(getCategories());
      setCategoryId(created.id);
      setNewCategoryName('');
      setCategoryModalOpen(false);
      setCategoryDropdownOpen(false);
      showToast(
        'success',
        'Kategori Ditambahkan',
        `Kategori "${created.name}" berhasil ditambahkan.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat kategori baru.';
      setCategoryError(msg);
      showToast('error', 'Gagal Menambah Kategori', msg);
    } finally {
      setSavingCategory(false);
    }
  };

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      {
        localKey: `${Date.now()}-${prev.length}`,
        variant_name: '',
        barcode: '',
        cost_price: costPrice || '',
        sell_price: sellPrice || '',
        stock_qty: '0',
      },
    ]);
  };

  const updateVariantField = (
    localKey: string,
    field: keyof VariantDraft,
    value: string
  ) => {
    setVariants((prev) =>
      prev.map((v) => (v.localKey === localKey ? { ...v, [field]: value } : v))
    );
  };

  const removeVariantRow = (localKey: string) => {
    setVariants((prev) => prev.filter((v) => v.localKey !== localKey));
  };

  const handleBarcodeScanned = (scannedCode: string) => {
    if (!scanTarget) return;
    const cleaned = scannedCode.trim();
    if (scanTarget.type === 'product') {
      setBarcode(cleaned);
    } else {
      updateVariantField(scanTarget.localKey, 'barcode', cleaned);
    }
    setScanTarget(null);
  };

  const sanitizeStockInput = (val: string) =>
    isWeightUnit ? sanitizeDecimalInput(val, 3) : sanitizeFormattedIntegerInput(val, 9);

  const handleSelectUnit = (nextDef: UnitDefinition) => {
    const prevIsDecimal = isDecimalUnit(unitType);
    const nextIsDecimal = nextDef.isDecimal;

    setUnitType(nextDef.value);
    setUnitPackQty(
      nextDef.isPackUnit ? formatIntegerWithDots(nextDef.defaultPackQty) : '1'
    );
    if (errors.unitPackQty) {
      setErrors((prev) => ({ ...prev, unitPackQty: undefined }));
    }

    setStockQty((prev) => normalizeStockForUnit(prev, prevIsDecimal, nextIsDecimal));
    setMinStock((prev) => normalizeStockForUnit(prev, prevIsDecimal, nextIsDecimal));
    setVariants((prev) =>
      prev.map((v) => ({
        ...v,
        stock_qty: normalizeStockForUnit(v.stock_qty, prevIsDecimal, nextIsDecimal),
      }))
    );

    setUnitPickerOpen(false);
    setUnitSearch('');
  };

  const handleSave = () => {
    setFormError(null);
    const nextErrors: {
      name?: string;
      unitPackQty?: string;
      costPrice?: string;
      sellPrice?: string;
      stockQty?: string;
      minStock?: string;
    } = {};

    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = 'Nama produk wajib diisi.';
    } else {
      const existingDup = findActiveProductByName(trimmedName, productId);
      if (existingDup) {
        nextErrors.name = `Produk "${existingDup.name}" sudah ada. Gunakan nama lain atau tambahkan sebagai varian.`;
      }
    }

    const effectivePackQty = showPackSection ? parseFormattedInteger(unitPackQty) : 1;
    if (showPackSection && effectivePackQty < 1) {
      nextErrors.unitPackQty = `Isi per ${currentUnitDef.shortLabel} minimal 1 ${currentUnitDef.subUnitLabel}.`;
    }

    const parsedCost = parseFormattedInteger(costPrice);
    const parsedSell = parseFormattedInteger(sellPrice);
    const parsedStock = parseStockNumber(stockQty, isWeightUnit);
    const parsedMinStock =
      minStock.trim() === '' ? 5 : parseStockNumber(minStock, isWeightUnit);

    if (!hasVariants) {
      if (parsedCost < 0) {
        nextErrors.costPrice = 'Harga modal tidak boleh negatif.';
      }
      if (parsedSell <= 0) {
        nextErrors.sellPrice = 'Harga jual harus lebih dari Rp 0.';
      }
      if (trackStock) {
        if (!Number.isFinite(parsedStock) || parsedStock < 0) {
          nextErrors.stockQty = 'Stok saat ini tidak boleh negatif.';
        }
        if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
          nextErrors.minStock = 'Batas stok menipis tidak boleh negatif.';
        }
      }
    } else if (trackStock) {
      if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
        nextErrors.minStock = 'Batas stok menipis tidak boleh negatif.';
      }
    }

    setErrors(nextErrors);
    const firstError =
      nextErrors.name ??
      nextErrors.unitPackQty ??
      nextErrors.costPrice ??
      nextErrors.sellPrice ??
      nextErrors.stockQty ??
      nextErrors.minStock;
    if (firstError) {
      setFormError(firstError);
      showToast('error', 'Periksa Data Produk', firstError);
      return;
    }

    const normalizedVariants: Array<{
      id?: number;
      variant_name: string;
      barcode: string | null;
      cost_price: number;
      sell_price: number;
      stock_qty: number;
      is_active: 1;
    }> = [];

    if (hasVariants) {
      if (variants.length === 0) {
        const msg = 'Tambahkan minimal 1 varian atau matikan opsi varian.';
        setFormError(msg);
        showToast('error', 'Periksa Data Produk', msg);
        return;
      }

      const seenVariantNames = new Set<string>();
      const seenBarcodes = new Set<string>();
      const mainBarcode = barcode.trim();
      if (mainBarcode) {
        seenBarcodes.add(mainBarcode);
      }

      for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        const trimmedVariant = v.variant_name.trim();
        if (!trimmedVariant) {
          const msg = `Nama Varian #${i + 1} wajib diisi.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }
        const variantKey = trimmedVariant.toLowerCase();
        if (seenVariantNames.has(variantKey)) {
          const msg = `Nama varian "${trimmedVariant}" duplikat di produk ini.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }
        seenVariantNames.add(variantKey);

        const vBarcode = v.barcode.trim();
        if (vBarcode) {
          if (seenBarcodes.has(vBarcode)) {
            const msg = `Barcode "${vBarcode}" duplikat antar varian.`;
            setFormError(msg);
            showToast('error', 'Periksa Data Produk', msg);
            return;
          }
          seenBarcodes.add(vBarcode);
        }

        const vCost = parseFormattedInteger(v.cost_price);
        const vSell = parseFormattedInteger(v.sell_price);
        const vStock = parseStockNumber(v.stock_qty, isWeightUnit);
        if (vCost < 0) {
          const msg = `HPP Varian "${trimmedVariant}" tidak boleh negatif.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }
        if (vSell <= 0) {
          const msg = `Harga jual Varian "${trimmedVariant}" harus lebih dari Rp 0.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }
        if (trackStock && (!Number.isFinite(vStock) || vStock < 0)) {
          const msg = `Stok Varian "${trimmedVariant}" tidak boleh negatif.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }

        normalizedVariants.push({
          id: v.id,
          variant_name: trimmedVariant,
          barcode: vBarcode || null,
          cost_price: vCost,
          sell_price: vSell,
          stock_qty: Number.isFinite(vStock) ? Math.max(0, vStock) : 0,
          is_active: 1,
        });
      }
    }

    let baseSellPrice = parsedSell;
    let baseCostPrice = parsedCost;
    let baseStockQty = Number.isFinite(parsedStock) ? Math.max(0, parsedStock) : 0;

    if (hasVariants && normalizedVariants.length > 0) {
      const cheapest = normalizedVariants.reduce((best, cur) =>
        cur.sell_price < best.sell_price ? cur : best
      );
      baseSellPrice = cheapest.sell_price;
      baseCostPrice = cheapest.cost_price;
      baseStockQty =
        Math.round(
          normalizedVariants.reduce((sum, item) => sum + item.stock_qty, 0) * 1000
        ) / 1000;
    }

    setSaving(true);
    try {
      const payload = {
        category_id: categoryId,
        name: trimmedName,
        barcode: barcode.trim() || null,
        image_path: imagePath,
        unit_type: unitType,
        unit_pack_qty: showPackSection ? effectivePackQty : 1,
        cost_price: baseCostPrice,
        sell_price: baseSellPrice,
        track_stock: (trackStock ? 1 : 0) as 0 | 1,
        stock_qty: baseStockQty,
        min_stock: Number.isFinite(parsedMinStock) ? parsedMinStock : 5,
        has_variants: (hasVariants ? 1 : 0) as 0 | 1,
        variants: normalizedVariants,
      };

      if (isEditing && productId !== undefined) {
        const updated = updateProduct(productId, payload);
        useCartStore.getState().syncProductInCart(updated, updated.variants);
        showToast(
          'success',
          'Perubahan Disimpan',
          `Produk "${updated.name}" berhasil diperbarui.`
        );
      } else {
        const created = createProduct(payload);
        showToast(
          'success',
          'Produk Ditambahkan',
          `Produk "${created.name}" siap dijual di Kasir.`
        );
      }
      navigation.goBack();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan produk.';
      setFormError(msg);
      showToast('error', 'Gagal Menyimpan Produk', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!isEditing || productId === undefined) return;
    const productName = name.trim() || 'produk ini';
    showConfirm({
      title: 'Hapus Produk',
      message: `Yakin ingin menghapus "${productName}"? Data transaksi lama tetap tersimpan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => {
        try {
          deleteProduct(productId);
          useCartStore.getState().removeProductItems(productId);
          showToast('success', 'Produk Dihapus', `"${productName}" dihapus dari katalog aktif.`);
          navigation.goBack();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Tidak dapat menghapus produk.';
          showToast('error', 'Gagal Menghapus', msg);
        }
      },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.header} testID="screen-header">
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={6}
            style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
          >
            <Ionicons name="arrow-back" size={headerControl.iconSize} color={colors.card} />
          </Pressable>
          <Text style={styles.title} numberOfLines={1}>
            {isEditing ? 'Ubah Produk' : 'Tambah Produk'}
          </Text>
          {isEditing ? (
            <Pressable
              onPress={handleDelete}
              hitSlop={6}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Hapus produk"
            >
              <Ionicons
                name="trash-outline"
                size={headerControl.iconSize}
                color={colors.dangerLight}
              />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
        </View>

        <ScrollView
          style={styles.flex1}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>Memuat data produk...</Text>
            </View>
          ) : loadError ? (
            <Card style={styles.errorCard}>
              <Text style={styles.errorBannerText}>{loadError}</Text>
              <Button title="Coba Lagi" variant="outline" onPress={loadInitial} />
            </Card>
          ) : (
            <>
              {formError ? (
                <View style={styles.errorBanner} testID="product-form-error">
                  <Ionicons name="alert-circle-outline" size={20} color={colors.dangerText} />
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              ) : null}

              <Card style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Foto Produk (Opsional)</Text>
                <View style={styles.photoRow}>
                  {imagePath ? (
                    <Image source={{ uri: imagePath }} style={styles.previewImage} />
                  ) : (
                    <View style={styles.photoPlaceholder}>
                      <Ionicons name="image-outline" size={28} color={colors.textSecondary} />
                    </View>
                  )}
                  <View style={styles.photoActions}>
                    <View style={styles.photoBtnRow}>
                      <Button
                        title={imagePath ? 'Galeri' : 'Pilih Galeri'}
                        variant="outline"
                        onPress={() => void pickImageFromGallery()}
                        style={styles.flex1}
                      />
                      {Platform.OS !== 'web' ? (
                        <Button
                          title="Kamera"
                          variant="secondary"
                          onPress={() => void pickImageFromCamera()}
                          style={styles.flex1}
                        />
                      ) : null}
                    </View>
                    {imagePath ? (
                      <Button
                        title="Hapus Foto"
                        variant="danger"
                        onPress={() => setImagePath(null)}
                      />
                    ) : null}
                  </View>
                </View>
              </Card>

              <Card style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Informasi Produk</Text>
                <Input
                  label="Nama Produk *"
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                  placeholder="Contoh: Kopi Susu Gula Aren"
                  error={errors.name}
                />

                {duplicateProduct ? (
                  <View style={styles.duplicateWarningCard} testID="duplicate-product-warning">
                    <View style={styles.duplicateWarningRow}>
                      <Ionicons
                        name="warning-outline"
                        size={20}
                        color={colors.warningText}
                      />
                      <Text style={styles.duplicateWarningText}>
                        Produk &apos;{duplicateProduct.name}&apos; sudah ada. Sebaiknya tambahkan
                        sebagai varian agar stok &amp; laporan tetap rapi.
                      </Text>
                    </View>
                    <Button
                      title={`Buka Produk '${duplicateProduct.name}'`}
                      variant="outline"
                      onPress={() =>
                        navigation.replace('ProductForm', { productId: duplicateProduct.id })
                      }
                    />
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Kategori</Text>
                  <Pressable
                    onPress={() => setCategoryDropdownOpen((prev) => !prev)}
                    testID="category-dropdown-trigger"
                    accessibilityRole="button"
                    accessibilityLabel={`Pilih Kategori: ${selectedCategoryName}`}
                    accessibilityState={{ expanded: categoryDropdownOpen }}
                    style={({ pressed }) => [
                      styles.selectTrigger,
                      categoryDropdownOpen && styles.selectTriggerActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.selectValue,
                        categoryId === null && styles.selectPlaceholder,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedCategoryName}
                    </Text>
                    <Ionicons
                      name={categoryDropdownOpen ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={colors.textSecondary}
                    />
                  </Pressable>

                  {categoryDropdownOpen ? (
                    <View style={styles.dropdownPanel} testID="category-dropdown-list">
                      <ScrollView
                        style={styles.dropdownScroll}
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                      >
                        <Pressable
                          onPress={() => {
                            setCategoryId(null);
                            setCategoryDropdownOpen(false);
                          }}
                          accessibilityRole="button"
                          accessibilityState={{ selected: categoryId === null }}
                          style={({ pressed }) => [
                            styles.dropdownOption,
                            categoryId === null && styles.dropdownOptionActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dropdownOptionText,
                              categoryId === null && styles.dropdownOptionTextActive,
                            ]}
                          >
                            Tanpa Kategori
                          </Text>
                          {categoryId === null ? (
                            <Ionicons name="checkmark" size={18} color={colors.primary} />
                          ) : null}
                        </Pressable>

                        {categories.map((cat) => {
                          const active = categoryId === cat.id;
                          return (
                            <Pressable
                              key={cat.id}
                              onPress={() => {
                                setCategoryId(cat.id);
                                setCategoryDropdownOpen(false);
                              }}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={({ pressed }) => [
                                styles.dropdownOption,
                                active && styles.dropdownOptionActive,
                                pressed && styles.pressed,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.dropdownOptionText,
                                  active && styles.dropdownOptionTextActive,
                                ]}
                              >
                                {cat.name}
                              </Text>
                              {active ? (
                                <Ionicons name="checkmark" size={18} color={colors.primary} />
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </ScrollView>

                      <Pressable
                        onPress={() => {
                          setCategoryDropdownOpen(false);
                          setNewCategoryName('');
                          setCategoryError(null);
                          setCategoryModalOpen(true);
                        }}
                        testID="category-dropdown-add-btn"
                        accessibilityRole="button"
                        accessibilityLabel="Tambah Kategori Baru"
                        style={({ pressed }) => [
                          styles.dropdownAddAction,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={18}
                          color={colors.primary}
                        />
                        <Text style={styles.dropdownAddActionText}>+ Tambah Kategori Baru</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>

                <View style={styles.barcodeRow}>
                  <View style={styles.flex1}>
                    <Input
                      label="Barcode (Opsional)"
                      value={barcode}
                      onChangeText={(val) => setBarcode(val.trim())}
                      placeholder="Ketik atau pindai barcode"
                    />
                  </View>
                  <Pressable
                    onPress={() => setScanTarget({ type: 'product' })}
                    style={({ pressed }) => [styles.scanBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Scan Barcode"
                  >
                    <Ionicons name="barcode-outline" size={24} color={colors.primary} />
                  </Pressable>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Satuan</Text>
                  <Pressable
                    onPress={() => {
                      setUnitSearch('');
                      setUnitPickerOpen(true);
                    }}
                    testID="unit-picker-trigger"
                    accessibilityRole="button"
                    accessibilityLabel={`Pilih Satuan: ${currentUnitDef.label}`}
                    style={({ pressed }) => [
                      styles.selectTrigger,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.unitTriggerLeft}>
                      <Text style={styles.selectValue} numberOfLines={1}>
                        {currentUnitDef.label}
                      </Text>
                      <View style={styles.unitGroupPill}>
                        <Text style={styles.unitGroupPillText}>
                          {currentUnitDef.groupLabel}
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
                  </Pressable>
                  <Text style={styles.unitHintText}>{currentUnitDef.calcHint}</Text>
                </View>

                {showPackSection ? (
                  <Input
                    label={`Isi per ${currentUnitDef.shortLabel} (${currentUnitDef.subUnitLabel}) *`}
                    value={unitPackQty}
                    onChangeText={(val) => {
                      setUnitPackQty(sanitizeFormattedIntegerInput(val, 6));
                      if (errors.unitPackQty) {
                        setErrors((prev) => ({ ...prev, unitPackQty: undefined }));
                      }
                    }}
                    keyboardType="numeric"
                    placeholder={String(currentUnitDef.defaultPackQty)}
                    helperText={`Contoh: 1 ${currentUnitDef.shortLabel} = ${currentUnitDef.defaultPackQty} ${currentUnitDef.subUnitLabel}`}
                    error={errors.unitPackQty}
                  />
                ) : null}
              </Card>

              {!hasVariants ? (
                <Card style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Harga &amp; Margin Laba</Text>
                  <View style={styles.twoCol}>
                    <View style={styles.flex1}>
                      <Input
                        label="Harga Modal (HPP)"
                        value={costPrice}
                        onChangeText={(val) => {
                          setCostPrice(sanitizeFormattedIntegerInput(val));
                          if (errors.costPrice) {
                            setErrors((prev) => ({ ...prev, costPrice: undefined }));
                          }
                        }}
                        keyboardType="numeric"
                        placeholder="0"
                        error={errors.costPrice}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Input
                        label="Harga Jual *"
                        value={sellPrice}
                        onChangeText={(val) => {
                          setSellPrice(sanitizeFormattedIntegerInput(val));
                          if (errors.sellPrice) {
                            setErrors((prev) => ({ ...prev, sellPrice: undefined }));
                          }
                        }}
                        keyboardType="numeric"
                        placeholder="0"
                        error={errors.sellPrice}
                      />
                    </View>
                  </View>

                  <View style={styles.marginBox}>
                    <Text style={styles.marginLabel}>
                      Estimasi Laba per {currentUnitDef.shortLabel}:
                    </Text>
                    <Text
                      style={[
                        styles.marginValue,
                        tabularNumsStyle,
                        {
                          color:
                            marginPreview.diff >= 0
                              ? colors.successText
                              : colors.dangerText,
                        },
                      ]}
                    >
                      {formatRupiah(marginPreview.diff)} ({marginPreview.pct}%)
                    </Text>
                  </View>

                  {topPackBreakdown ? (
                    <View style={styles.packCalcCard} testID="pack-breakdown-card">
                      <Text style={styles.packCalcTitle}>
                        Perhitungan per {currentUnitDef.subUnitLabel} (isi{' '}
                        {formatIntegerWithDots(parsedPackNum)})
                      </Text>
                      <Text style={[styles.packCalcLine, tabularNumsStyle]}>
                        Per {currentUnitDef.subUnitLabel}: Modal{' '}
                        {formatRupiah(topPackBreakdown.costPerSubUnit)} · Jual{' '}
                        {formatRupiah(topPackBreakdown.sellPerSubUnit)} ·{' '}
                        <Text
                          style={{
                            color:
                              topPackBreakdown.profitPerSubUnit >= 0
                                ? colors.successText
                                : colors.dangerText,
                            fontFamily: fontFamilies.bold,
                          }}
                        >
                          Laba {formatRupiah(topPackBreakdown.profitPerSubUnit)}
                        </Text>
                      </Text>
                    </View>
                  ) : null}
                </Card>
              ) : null}

              <Card style={styles.sectionCard}>
                <View style={styles.switchRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.sectionTitle}>Lacak Stok</Text>
                    <Text style={styles.switchDesc}>
                      {trackStock
                        ? 'Stok berkurang otomatis saat transaksi'
                        : 'Stok Tanpa Batas (cocok untuk produk racikan/jasa)'}
                    </Text>
                  </View>
                  <Switch
                    value={trackStock}
                    onValueChange={setTrackStock}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={colors.card}
                  />
                </View>

                {trackStock && !hasVariants ? (
                  <View style={styles.twoCol}>
                    <View style={styles.flex1}>
                      <Input
                        label="Stok Saat Ini"
                        value={stockQty}
                        onChangeText={(val) => {
                          setStockQty(sanitizeStockInput(val));
                          if (errors.stockQty) {
                            setErrors((prev) => ({ ...prev, stockQty: undefined }));
                          }
                        }}
                        keyboardType={isWeightUnit ? 'decimal-pad' : 'numeric'}
                        placeholder="0"
                        error={errors.stockQty}
                      />
                    </View>
                    <View style={styles.flex1}>
                      <Input
                        label="Batas Stok Menipis"
                        value={minStock}
                        onChangeText={(val) => {
                          setMinStock(sanitizeStockInput(val));
                          if (errors.minStock) {
                            setErrors((prev) => ({ ...prev, minStock: undefined }));
                          }
                        }}
                        keyboardType={isWeightUnit ? 'decimal-pad' : 'numeric'}
                        placeholder="5"
                        error={errors.minStock}
                      />
                    </View>
                  </View>
                ) : null}

                {trackStock && hasVariants ? (
                  <Input
                    label="Batas Stok Menipis (per Varian)"
                    value={minStock}
                    onChangeText={(val) => {
                      setMinStock(sanitizeStockInput(val));
                      if (errors.minStock) {
                        setErrors((prev) => ({ ...prev, minStock: undefined }));
                      }
                    }}
                    keyboardType={isWeightUnit ? 'decimal-pad' : 'numeric'}
                    placeholder="5"
                    helperText="Stok awal diisi langsung di masing-masing varian di bawah."
                    error={errors.minStock}
                  />
                ) : null}
              </Card>

              <Card style={styles.sectionCard}>
                <View style={styles.switchRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.sectionTitle}>Varian Produk</Text>
                    <Text style={styles.switchDesc}>
                      Aktifkan jika produk punya pilihan ukuran, rasa, atau level.
                    </Text>
                  </View>
                  <Switch
                    value={hasVariants}
                    onValueChange={(val) => {
                      setHasVariants(val);
                      if (val) {
                        setErrors((prev) => ({
                          ...prev,
                          costPrice: undefined,
                          sellPrice: undefined,
                          stockQty: undefined,
                        }));
                        if (variants.length === 0) {
                          addVariantRow();
                        }
                      }
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={colors.card}
                  />
                </View>

                {hasVariants ? (
                  <View style={styles.variantList}>
                    {variants.map((v, idx) => {
                      const vCost = parseFormattedInteger(v.cost_price);
                      const vSell = parseFormattedInteger(v.sell_price);
                      const hasVariantPrice =
                        v.cost_price.trim() !== '' || v.sell_price.trim() !== '';
                      const vDiff = vSell - vCost;
                      const vPct =
                        vSell > 0 ? Math.round((vDiff / vSell) * 1000) / 10 : 0;
                      const vProfitColor = !hasVariantPrice
                        ? colors.textSecondary
                        : vDiff >= 0
                          ? colors.successText
                          : colors.dangerText;
                      const variantPackBreakdown =
                        showPackSection &&
                        parsedPackNum > 1 &&
                        (vCost > 0 || vSell > 0)
                          ? calculatePackBreakdown(vCost, vSell, parsedPackNum)
                          : null;

                      return (
                        <View key={v.localKey} style={styles.variantBox}>
                          <View style={styles.variantHeader}>
                            <Text style={styles.variantIndex}>Varian #{idx + 1}</Text>
                            <Pressable
                              onPress={() => removeVariantRow(v.localKey)}
                              style={styles.removeVariantBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`Hapus varian ${idx + 1}`}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={18}
                                color={colors.danger}
                              />
                            </Pressable>
                          </View>

                          <Input
                            label="Nama Varian *"
                            value={v.variant_name}
                            onChangeText={(val) =>
                              updateVariantField(v.localKey, 'variant_name', val)
                            }
                            placeholder="Contoh: Besar / Dingin"
                          />

                          <View style={styles.barcodeRow}>
                            <View style={styles.flex1}>
                              <Input
                                label="Barcode Varian (Opsional)"
                                value={v.barcode}
                                onChangeText={(val) =>
                                  updateVariantField(v.localKey, 'barcode', val.trim())
                                }
                                placeholder="Barcode khusus varian"
                              />
                            </View>
                            <Pressable
                              onPress={() =>
                                setScanTarget({ type: 'variant', localKey: v.localKey })
                              }
                              style={({ pressed }) => [styles.scanBtn, pressed && styles.pressed]}
                              accessibilityRole="button"
                              accessibilityLabel={`Scan Barcode Varian ${idx + 1}`}
                            >
                              <Ionicons
                                name="barcode-outline"
                                size={22}
                                color={colors.primary}
                              />
                            </Pressable>
                          </View>

                          <View style={styles.twoCol}>
                            <View style={styles.flex1}>
                              <Input
                                label="Harga Modal (HPP)"
                                value={v.cost_price}
                                onChangeText={(val) =>
                                  updateVariantField(
                                    v.localKey,
                                    'cost_price',
                                    sanitizeFormattedIntegerInput(val)
                                  )
                                }
                                keyboardType="numeric"
                                placeholder="0"
                              />
                            </View>
                            <View style={styles.flex1}>
                              <Input
                                label="Harga Jual *"
                                value={v.sell_price}
                                onChangeText={(val) =>
                                  updateVariantField(
                                    v.localKey,
                                    'sell_price',
                                    sanitizeFormattedIntegerInput(val)
                                  )
                                }
                                keyboardType="numeric"
                                placeholder="0"
                              />
                            </View>
                          </View>

                          <View style={styles.variantMarginBox}>
                            <View style={styles.variantMarginRow}>
                              <Text style={styles.variantMarginLabel}>
                                Estimasi Laba:
                              </Text>
                              <Text
                                style={[
                                  styles.variantMarginValue,
                                  tabularNumsStyle,
                                  { color: vProfitColor },
                                ]}
                              >
                                {hasVariantPrice
                                  ? `${formatRupiah(vDiff)} (${vPct}%)`
                                  : 'Belum diisi'}
                              </Text>
                            </View>
                            {variantPackBreakdown ? (
                              <Text style={[styles.variantPackLine, tabularNumsStyle]}>
                                Per {currentUnitDef.subUnitLabel}: Modal{' '}
                                {formatRupiah(variantPackBreakdown.costPerSubUnit)} · Jual{' '}
                                {formatRupiah(variantPackBreakdown.sellPerSubUnit)} · Laba{' '}
                                {formatRupiah(variantPackBreakdown.profitPerSubUnit)}
                              </Text>
                            ) : null}
                          </View>

                          {trackStock ? (
                            <Input
                              label="Stok Awal"
                              value={v.stock_qty}
                              onChangeText={(val) =>
                                updateVariantField(
                                  v.localKey,
                                  'stock_qty',
                                  sanitizeStockInput(val)
                                )
                              }
                              keyboardType={isWeightUnit ? 'decimal-pad' : 'numeric'}
                              placeholder="0"
                            />
                          ) : null}
                        </View>
                      );
                    })}

                    <Button
                      title="+ Tambah Varian"
                      variant="outline"
                      onPress={addVariantRow}
                    />
                  </View>
                ) : null}
              </Card>

              <Button
                title={isEditing ? 'Simpan Perubahan' : 'Simpan Produk'}
                onPress={handleSave}
                loading={saving}
                style={styles.saveBtn}
              />
            </>
          )}
        </ScrollView>

        <BarcodeScannerModal
          visible={scanTarget !== null}
          onClose={() => setScanTarget(null)}
          onBarcodeScanned={handleBarcodeScanned}
        />

        <Modal
          visible={unitPickerOpen}
          onClose={() => {
            setUnitPickerOpen(false);
            setUnitSearch('');
          }}
          title="Pilih Satuan Produk"
          subtitle="Cari satuan eceran, grosir kemasan, apotek, atau timbang"
          testID="unit-picker-modal"
        >
          <View style={styles.unitModalBody}>
            <View style={styles.unitSearchWrap}>
              <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
              <TextInput
                value={unitSearch}
                onChangeText={setUnitSearch}
                placeholder="Cari renceng, dus, lusin, kodi, kg, strip..."
                placeholderTextColor={colors.textSecondary}
                accessibilityLabel="Cari satuan produk"
                testID="unit-search-input"
                style={styles.unitSearchInput}
              />
              {unitSearch.length > 0 ? (
                <Pressable
                  onPress={() => setUnitSearch('')}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Hapus pencarian satuan"
                >
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              style={styles.unitPickerList}
              contentContainerStyle={styles.unitPickerListContent}
              keyboardShouldPersistTaps="handled"
            >
              {groupedUnits.length === 0 ? (
                <Text style={styles.unitEmptyText}>
                  Satuan &quot;{unitSearch.trim()}&quot; tidak ditemukan.
                </Text>
              ) : (
                groupedUnits.map((section) => (
                  <View key={section.group} style={styles.unitGroupSection}>
                    <Text style={styles.unitGroupHeader}>{section.title}</Text>
                    <View style={styles.unitGroupItems}>
                      {section.items.map((unit) => {
                        const active = unitType === unit.value;
                        return (
                          <Pressable
                            key={unit.value}
                            onPress={() => handleSelectUnit(unit)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            accessibilityLabel={unit.label}
                            style={({ pressed }) => [
                              styles.unitOptionRow,
                              active && styles.unitOptionRowActive,
                              pressed && styles.pressed,
                            ]}
                          >
                            <View style={styles.flex1}>
                              <Text
                                style={[
                                  styles.unitOptionTitle,
                                  active && styles.unitOptionTitleActive,
                                ]}
                              >
                                {unit.label}
                              </Text>
                              <Text style={styles.unitOptionHint} numberOfLines={2}>
                                {unit.calcHint}
                              </Text>
                            </View>
                            {active ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={20}
                                color={colors.primary}
                              />
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </Modal>

        <Modal
          visible={categoryModalOpen}
          onClose={() => setCategoryModalOpen(false)}
          title="Tambah Kategori Baru"
        >
          <View style={styles.modalBody}>
            <Input
              label="Nama Kategori"
              value={newCategoryName}
              onChangeText={(val) => {
                setNewCategoryName(val);
                if (categoryError) setCategoryError(null);
              }}
              placeholder="Contoh: Minuman Dingin"
              error={categoryError}
            />
            <View style={styles.modalActions}>
              <Button
                title="Batal"
                variant="outline"
                onPress={() => setCategoryModalOpen(false)}
                style={styles.flex1}
              />
              <Button
                title="Simpan"
                onPress={handleCreateInlineCategory}
                loading={savingCategory}
                style={styles.flex1}
              />
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  body: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex1: {
    flex: 1,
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
  headerIconBtn: {
    width: headerControl.minWidth,
    height: headerControl.height,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: headerControl.minWidth,
    height: headerControl.height,
  },
  title: {
    ...typography.h2,
    color: colors.card,
    flex: 1,
    textAlign: 'center',
  },
  duplicateWarningCard: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.accentDark,
    gap: spacing.sm,
  },
  duplicateWarningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  duplicateWarningText: {
    ...typography.caption,
    color: colors.warningText,
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  errorCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  errorBannerText: {
    ...typography.body,
    color: colors.dangerText,
    flex: 1,
  },
  sectionCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  previewImage: {
    width: 88,
    height: 66,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
  },
  photoPlaceholder: {
    width: 88,
    height: 66,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: {
    flex: 1,
    gap: spacing.sm,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  fieldLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  selectTrigger: {
    minHeight: touchTarget.minHeight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  selectTriggerActive: {
    borderColor: colors.primary,
  },
  selectValue: {
    ...typography.body,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  selectPlaceholder: {
    color: colors.textSecondary,
  },
  dropdownPanel: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  dropdownScroll: {
    maxHeight: 220,
  },
  dropdownOption: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  dropdownOptionActive: {
    backgroundColor: colors.primarySoft,
  },
  dropdownOptionText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  dropdownOptionTextActive: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  dropdownAddAction: {
    minHeight: 46,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.canvas,
  },
  dropdownAddActionText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  unitTriggerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  unitGroupPill: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  unitGroupPillText: {
    ...typography.caption,
    color: colors.primary,
    fontSize: 11,
  },
  unitHintText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.8,
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  scanBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  marginBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.sm,
  },
  marginLabel: {
    ...typography.body,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  marginValue: {
    ...typography.bodyBold,
  },
  packCalcCard: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  packCalcTitle: {
    ...typography.caption,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  packCalcLine: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  switchDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  variantList: {
    gap: spacing.md,
  },
  variantBox: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.canvas,
  },
  variantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  variantIndex: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  removeVariantBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
  variantMarginBox: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  variantMarginRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  variantMarginLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  variantMarginValue: {
    ...typography.caption,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
  },
  variantPackLine: {
    ...typography.caption,
    color: colors.primaryDark,
    fontSize: 11,
  },
  unitModalBody: {
    gap: spacing.md,
  },
  unitSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    gap: spacing.sm,
  },
  unitSearchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    minHeight: 42,
  },
  unitPickerList: {
    maxHeight: 380,
  },
  unitPickerListContent: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  unitEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  unitGroupSection: {
    gap: spacing.xs,
  },
  unitGroupHeader: {
    ...typography.caption,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  unitGroupItems: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.card,
  },
  unitOptionRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  unitOptionRowActive: {
    backgroundColor: colors.primarySoft,
  },
  unitOptionTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  unitOptionTitleActive: {
    color: colors.primary,
  },
  unitOptionHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  saveBtn: {
    marginTop: spacing.sm,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
