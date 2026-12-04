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
  HorizontalChipScroll,
  Input,
  Modal,
} from '../../components/common';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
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
  sanitizeDecimalInput,
  sanitizeIntegerInput,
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

const UNIT_OPTIONS: Array<{ value: UnitType; label: string }> = [
  { value: 'pcs', label: 'Pcs' },
  { value: 'porsi', label: 'Porsi' },
  { value: 'kg', label: 'Kg' },
  { value: 'liter', label: 'Liter' },
];

function parseLocaleNumber(raw: string): number {
  const cleaned = raw.trim().replace(/,/g, '.');
  if (!cleaned) return 0;
  return Number(cleaned);
}

function normalizeStockForUnit(raw: string, nextIsWeight: boolean): string {
  if (!raw.trim()) return '';
  if (nextIsWeight) {
    return sanitizeDecimalInput(raw, 3);
  }
  const parsed = parseLocaleNumber(raw);
  if (!Number.isFinite(parsed)) return '';
  return sanitizeIntegerInput(String(Math.max(0, Math.round(parsed))));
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
  const [barcode, setBarcode] = useState('');
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [unitType, setUnitType] = useState<UnitType>('pcs');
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
          setName(existing.name);
          setCategoryId(existing.category_id);
          setBarcode(existing.barcode ?? '');
          setImagePath(existing.image_path ?? null);
          setUnitType(existing.unit_type);
          setCostPrice(String(existing.cost_price));
          setSellPrice(String(existing.sell_price));
          setTrackStock(existing.track_stock === 1);
          setStockQty(String(existing.stock_qty));
          setMinStock(String(existing.min_stock));
          setHasVariants(existing.has_variants === 1);
          setVariants(
            (existing.variants ?? []).map((v, idx) => ({
              localKey: `${v.id}-${idx}`,
              id: v.id,
              variant_name: v.variant_name,
              barcode: v.barcode ?? '',
              cost_price: String(v.cost_price),
              sell_price: String(v.sell_price),
              stock_qty: String(v.stock_qty),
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

  const duplicateProduct = useMemo(() => {
    if (loading) return null;
    return findActiveProductByName(name, productId);
  }, [loading, name, productId]);

  const marginPreview = useMemo(() => {
    const costRaw = parseLocaleNumber(costPrice);
    const sellRaw = parseLocaleNumber(sellPrice);
    const cost = Number.isFinite(costRaw) ? Math.round(costRaw) : 0;
    const sell = Number.isFinite(sellRaw) ? Math.round(sellRaw) : 0;
    const diff = sell - cost;
    const pct = sell > 0 ? Math.round((diff / sell) * 1000) / 10 : 0;
    return { diff, pct };
  }, [costPrice, sellPrice]);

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
        cost_price: costPrice || '0',
        sell_price: sellPrice || '0',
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

  const handleSave = () => {
    setFormError(null);
    const nextErrors: {
      name?: string;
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

    const parsedCost = parseLocaleNumber(costPrice);
    const parsedSell = parseLocaleNumber(sellPrice);
    const parsedStock = parseLocaleNumber(stockQty);
    const parsedMinStock = minStock.trim() === '' ? 5 : parseLocaleNumber(minStock);

    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      nextErrors.costPrice = 'Harga modal tidak boleh negatif.';
    }
    if (!Number.isFinite(parsedSell) || parsedSell < 0) {
      nextErrors.sellPrice = 'Harga jual tidak boleh negatif.';
    } else if (!hasVariants && Math.round(parsedSell) <= 0) {
      nextErrors.sellPrice = 'Harga jual harus lebih dari Rp 0.';
    }

    if (trackStock && !hasVariants) {
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        nextErrors.stockQty = 'Stok saat ini tidak boleh negatif.';
      }
      if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
        nextErrors.minStock = 'Batas stok menipis tidak boleh negatif.';
      }
    } else if (trackStock && hasVariants) {
      if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
        nextErrors.minStock = 'Batas stok menipis tidak boleh negatif.';
      }
    }

    setErrors(nextErrors);
    const firstError =
      nextErrors.name ??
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

        const vCost = parseLocaleNumber(v.cost_price);
        const vSell = parseLocaleNumber(v.sell_price);
        const vStock = parseLocaleNumber(v.stock_qty);
        if (!Number.isFinite(vCost) || vCost < 0) {
          const msg = `HPP Varian "${trimmedVariant}" tidak boleh negatif.`;
          setFormError(msg);
          showToast('error', 'Periksa Data Produk', msg);
          return;
        }
        if (!Number.isFinite(vSell) || Math.round(vSell) <= 0) {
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
          cost_price: Math.round(vCost),
          sell_price: Math.round(vSell),
          stock_qty: Number.isFinite(vStock) ? Math.max(0, vStock) : 0,
          is_active: 1,
        });
      }
    }

    const baseSellPrice =
      hasVariants && Math.round(parsedSell) <= 0 && normalizedVariants.length > 0
        ? Math.min(...normalizedVariants.map((v) => v.sell_price))
        : Math.round(parsedSell);

    const baseCostPrice =
      hasVariants && Math.round(parsedCost) <= 0 && normalizedVariants.length > 0
        ? Math.min(...normalizedVariants.map((v) => v.cost_price))
        : Math.round(parsedCost);

    setSaving(true);
    try {
      const payload = {
        category_id: categoryId,
        name: trimmedName,
        barcode: barcode.trim() || null,
        image_path: imagePath,
        unit_type: unitType,
        cost_price: baseCostPrice,
        sell_price: baseSellPrice,
        track_stock: (trackStock ? 1 : 0) as 0 | 1,
        stock_qty: Number.isFinite(parsedStock) ? parsedStock : 0,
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

  const availableUnits = featureFlags.enableWeightUnits
    ? UNIT_OPTIONS
    : UNIT_OPTIONS.filter((u) => u.value === 'pcs' || u.value === 'porsi');

  const isWeightUnit = unitType === 'kg' || unitType === 'liter';
  const sanitizeStockInput = (val: string) =>
    isWeightUnit ? sanitizeDecimalInput(val, 3) : sanitizeIntegerInput(val);

  const handleSelectUnit = (nextUnit: UnitType) => {
    setUnitType(nextUnit);
    const nextIsWeight = nextUnit === 'kg' || nextUnit === 'liter';
    setStockQty((prev) => normalizeStockForUnit(prev, nextIsWeight));
    setMinStock((prev) => normalizeStockForUnit(prev, nextIsWeight));
    setVariants((prev) =>
      prev.map((v) => ({
        ...v,
        stock_qty: normalizeStockForUnit(v.stock_qty, nextIsWeight),
      }))
    );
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
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Kembali"
          >
            <Ionicons name="arrow-back" size={22} color={colors.card} />
          </Pressable>
          <Text style={styles.title}>
            {isEditing ? 'Ubah Produk' : 'Tambah Produk'}
          </Text>
          {isEditing ? (
            <Pressable
              onPress={handleDelete}
              style={({ pressed }) => [styles.deleteIconBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Hapus produk"
            >
              <Ionicons name="trash-outline" size={20} color={colors.dangerLight} />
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

                <View style={styles.fieldHeaderRow}>
                  <Text style={styles.fieldLabel}>Kategori</Text>
                  <Pressable
                    onPress={() => {
                      setNewCategoryName('');
                      setCategoryError(null);
                      setCategoryModalOpen(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Tambah Kategori Baru"
                    style={({ pressed }) => [styles.inlineAddCatBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
                    <Text style={styles.inlineAddCatText}>+ Kategori</Text>
                  </Pressable>
                </View>
                <HorizontalChipScroll contentContainerStyle={styles.chipRow}>
                  <Pressable
                    onPress={() => setCategoryId(null)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: categoryId === null }}
                    style={[styles.chip, categoryId === null && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        categoryId === null && styles.chipTextActive,
                      ]}
                    >
                      Tanpa Kategori
                    </Text>
                  </Pressable>
                  {categories.map((c) => {
                    const active = categoryId === c.id;
                    return (
                      <Pressable
                        key={c.id}
                        onPress={() => setCategoryId(c.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {c.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </HorizontalChipScroll>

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

                <Text style={styles.fieldLabel}>Satuan</Text>
                <View style={styles.unitRow}>
                  {availableUnits.map((u) => {
                    const active = unitType === u.value;
                    return (
                      <Pressable
                        key={u.value}
                        onPress={() => handleSelectUnit(u.value)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.unitBtn, active && styles.unitBtnActive]}
                      >
                        <Text
                          style={[styles.unitBtnText, active && styles.unitBtnTextActive]}
                        >
                          {u.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Card>

              <Card style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Harga & Margin Laba</Text>
                <View style={styles.twoCol}>
                  <View style={styles.flex1}>
                    <Input
                      label="Harga Modal (HPP)"
                      value={costPrice}
                      onChangeText={(val) => {
                        setCostPrice(sanitizeIntegerInput(val));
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
                        setSellPrice(sanitizeIntegerInput(val));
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
                  <Text style={styles.marginLabel}>Estimasi Laba per {unitType}:</Text>
                  <Text
                    style={[
                      styles.marginValue,
                      tabularNumsStyle,
                      {
                        color:
                          marginPreview.diff >= 0 ? colors.successText : colors.dangerText,
                      },
                    ]}
                  >
                    {formatRupiah(marginPreview.diff)} ({marginPreview.pct}%)
                  </Text>
                </View>
              </Card>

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
                      if (val && variants.length === 0) {
                        addVariantRow();
                      }
                    }}
                    trackColor={{ false: colors.border, true: colors.primary }}
                    thumbColor={colors.card}
                  />
                </View>

                {hasVariants ? (
                  <View style={styles.variantList}>
                    {variants.map((v, idx) => (
                      <View key={v.localKey} style={styles.variantBox}>
                        <View style={styles.variantHeader}>
                          <Text style={styles.variantIndex}>Varian #{idx + 1}</Text>
                          <Pressable
                            onPress={() => removeVariantRow(v.localKey)}
                            style={styles.removeVariantBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Hapus varian ${idx + 1}`}
                          >
                            <Ionicons name="trash-outline" size={18} color={colors.danger} />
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
                            <Ionicons name="barcode-outline" size={22} color={colors.primary} />
                          </Pressable>
                        </View>
                        <View style={styles.twoCol}>
                          <View style={styles.flex1}>
                            <Input
                              label="HPP Varian"
                              value={v.cost_price}
                              onChangeText={(val) =>
                                updateVariantField(
                                  v.localKey,
                                  'cost_price',
                                  sanitizeIntegerInput(val)
                                )
                              }
                              keyboardType="numeric"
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
                                  sanitizeIntegerInput(val)
                                )
                              }
                              keyboardType="numeric"
                            />
                          </View>
                        </View>
                        {trackStock ? (
                          <Input
                            label="Stok Varian"
                            value={v.stock_qty}
                            onChangeText={(val) =>
                              updateVariantField(
                                v.localKey,
                                'stock_qty',
                                sanitizeStockInput(val)
                              )
                            }
                            keyboardType={isWeightUnit ? 'decimal-pad' : 'numeric'}
                          />
                        ) : null}
                      </View>
                    ))}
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
  },
  backBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteIconBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: {
    width: touchTarget.minWidth,
  },
  title: {
    ...typography.h2,
    color: colors.card,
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
  fieldHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  inlineAddCatBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  inlineAddCatText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  chipRow: {
    gap: spacing.sm,
  },
  chip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: colors.card,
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
  unitRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  unitBtn: {
    minHeight: touchTarget.minHeight,
    minWidth: 72,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  unitBtnText: {
    ...typography.bodyBold,
    color: colors.textSecondary,
  },
  unitBtnTextActive: {
    color: colors.primary,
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
  },
  marginLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  marginValue: {
    ...typography.bodyBold,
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
