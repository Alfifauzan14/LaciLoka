import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BarcodeScannerModal } from '../../components/cashier/BarcodeScannerModal';
import { CartPanel } from '../../components/cashier/CartPanel';
import { PaymentModal } from '../../components/cashier/PaymentModal';
import { ProductGrid } from '../../components/cashier/ProductGrid';
import { SuccessModal } from '../../components/cashier/SuccessModal';
import { VariantModal } from '../../components/cashier/VariantModal';
import { WeightNumpadModal } from '../../components/cashier/WeightNumpadModal';
import { HorizontalChipScroll } from '../../components/common';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  touchTarget,
  typography,
} from '../../constants/theme';
import { getCustomers } from '../../db/repositories/customerRepo';
import {
  getCategories,
  getProductByBarcode,
  getProducts,
} from '../../db/repositories/productRepo';
import {
  createTransaction,
  getOpenTransactions,
  getTrialLimitStatus,
  settleOpenTransaction,
  voidTransaction,
  type TransactionWithItems,
} from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { createHidScannerHandler } from '../../services/barcodeService';
import { useCartStore } from '../../store/useCartStore';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import type {
  Category,
  Customer,
  PaymentMethod,
  Product,
  ProductVariant,
  TransactionDetail,
} from '../../types/models';
import {
  calculateChange,
  calculateItemCost,
  calculateItemSubtotal,
  formatRupiah,
} from '../../utils/currency';
import { formatReceiptDateTime } from '../../utils/date';
import { lockToLandscape, lockToPortrait } from '../../utils/orientation';

export const CashierScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const settings = useSettingsStore((s) => s.settings);
  const featureFlags = useSettingsStore((s) => s.featureFlags);
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  const items = useCartStore((s) => s.items);
  const discountType = useCartStore((s) => s.discountType);
  const discountValue = useCartStore((s) => s.discountValue);
  const selectedCustomer = useCartStore((s) => s.selectedCustomer);
  const tableNo = useCartStore((s) => s.tableNo);
  const addItem = useCartStore((s) => s.addItem);
  const setSelectedCustomer = useCartStore((s) => s.setCustomer);
  const clearCart = useCartStore((s) => s.clearCart);
  const getTotals = useCartStore((s) => s.getTotals);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [openBills, setOpenBills] = useState<TransactionWithItems[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [weightProduct, setWeightProduct] = useState<Product | null>(null);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [customerPickerVisible, setCustomerPickerVisible] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [openBillsVisible, setOpenBillsVisible] = useState(false);
  const [settlingBill, setSettlingBill] = useState<TransactionWithItems | null>(null);
  const [paymentVisible, setPaymentVisible] = useState(false);
  const [isSubmittingTx, setIsSubmittingTx] = useState(false);
  const [completedTx, setCompletedTx] = useState<TransactionDetail | null>(null);

  const hidInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const isSearchFocusedRef = useRef(false);
  const hidBufferRef = useRef('');
  const [hidValue, setHidValue] = useState('');

  const anyModalOpen =
    variantProduct !== null ||
    weightProduct !== null ||
    scannerVisible ||
    customerPickerVisible ||
    openBillsVisible ||
    paymentVisible ||
    completedTx !== null;

  const focusHidInput = useCallback(() => {
    if (Platform.OS === 'web') return;
    if (isSearchFocusedRef.current) return;
    setTimeout(() => {
      if (!isSearchFocusedRef.current) {
        hidInputRef.current?.focus();
      }
    }, 100);
  }, []);

  useEffect(() => {
    if (!anyModalOpen) {
      focusHidInput();
    }
  }, [anyModalOpen, focusHidInput]);

  useEffect(() => {
    if (!featureFlags.enableCustomers && selectedCustomer !== null) {
      setSelectedCustomer(null);
    }
  }, [featureFlags.enableCustomers, selectedCustomer, setSelectedCustomer]);

  const loadCatalog = useCallback(async () => {
    setIsLoading(true);
    setCatalogError(null);
    try {
      const [loadedProducts, loadedCategories, loadedCustomers] = await Promise.all([
        getProducts({ includeInactive: false }),
        getCategories(),
        getCustomers(),
      ]);
      const loadedOpenBills = getOpenTransactions();
      setProducts(loadedProducts);
      setCategories(loadedCategories);
      setCustomers(loadedCustomers);
      setOpenBills(loadedOpenBills);

      // Clear stale selectedCustomer if it was deleted outside Cashier to prevent SQLite FK error
      const currentSelected = useCartStore.getState().selectedCustomer;
      if (currentSelected && !loadedCustomers.some((c) => c.id === currentSelected.id)) {
        setSelectedCustomer(null);
      }
    } catch {
      setCatalogError('Tidak dapat memuat daftar produk dari database lokal.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const promptTrialLimitActivation = useCallback(
    (message?: string) => {
      const text =
        message ||
        'Batas 10 transaksi trial telah tercapai. Aktifkan lisensi di Pengaturan untuk melanjutkan.';
      showConfirm({
        title: 'Batas Transaksi Trial Tercapai',
        message: text,
        confirmText: 'Aktifkan Lisensi',
        cancelText: 'Nanti',
        onConfirm: () => {
          lockToPortrait();
          navigation.navigate('LicenseActivation', { fromSettings: true });
        },
      });
    },
    [navigation]
  );

  const exitCashier = useCallback(() => {
    const currentItems = useCartStore.getState().items;
    if (currentItems.length > 0) {
      showConfirm({
        title: 'Konfirmasi Keluar',
        message: 'Keranjang masih berisi item. Keluar dari kasir?',
        confirmText: 'Keluar',
        cancelText: 'Batal',
        destructive: true,
        onConfirm: () => {
          lockToPortrait();
          if (navigation.canGoBack()) {
            navigation.goBack();
          }
        },
      });
      return;
    }

    lockToPortrait();
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      lockToLandscape();
      void loadSettings();
      void loadCatalog();
      focusHidInput();

      const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
        const currentItems = useCartStore.getState().items;
        if (currentItems.length > 0) {
          showConfirm({
            title: 'Konfirmasi Keluar',
            message: 'Keranjang masih berisi item. Keluar dari kasir?',
            confirmText: 'Keluar',
            cancelText: 'Batal',
            destructive: true,
            onConfirm: () => {
              lockToPortrait();
              if (navigation.canGoBack()) {
                navigation.goBack();
              }
            },
          });
          return true;
        }
        lockToPortrait();
        return false;
      });

      return () => {
        backSub.remove();
        lockToPortrait();
      };
    }, [focusHidInput, loadCatalog, loadSettings, navigation])
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategoryId !== null && p.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      const matchName = p.name.toLowerCase().includes(q);
      const matchBarcode = (p.barcode ?? '').toLowerCase().includes(q);
      const matchVariantBarcode = (p.variants ?? []).some((v) =>
        (v.barcode ?? '').toLowerCase().includes(q)
      );
      return matchName || matchBarcode || matchVariantBarcode;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const showTemporaryNotice = useCallback((msg: string) => {
    setScanNotice(msg);
    setTimeout(() => {
      setScanNotice((current) => (current === msg ? null : current));
    }, 2500);
  }, []);

  const tryAddSimpleProduct = useCallback(
    (product: Product, qty: number): boolean => {
      const shouldTrack = featureFlags.trackStock && product.track_stock === 1;
      if (shouldTrack) {
        const existingItem = useCartStore
          .getState()
          .items.find((i) => i.product_id === product.id && i.variant_id === null);
        const currentQty = existingItem?.qty ?? 0;
        if (product.stock_qty <= 0) {
          showToast('warning', 'Stok Habis', `Stok "${product.name}" sudah habis.`);
          return false;
        }
        if (Math.round((currentQty + qty) * 1000) / 1000 > product.stock_qty) {
          showToast(
            'warning',
            'Stok Tidak Cukup',
            `Sisa stok "${product.name}" hanya ${product.stock_qty} ${product.unit_type}.`
          );
          return false;
        }
      }
      const result = addItem(product, undefined, qty, featureFlags.trackStock);
      if (!result.ok && result.error) {
        showToast('warning', 'Stok Tidak Cukup', result.error);
        return false;
      }
      return result.ok;
    },
    [addItem, featureFlags.trackStock]
  );

  const handlePressProduct = useCallback(
    (product: Product) => {
      if (product.has_variants === 1) {
        setVariantProduct(product);
        return;
      }
      if (
        featureFlags.enableWeightUnits &&
        (product.unit_type === 'kg' || product.unit_type === 'liter')
      ) {
        if (featureFlags.trackStock && product.track_stock === 1 && product.stock_qty <= 0) {
          showToast('warning', 'Stok Habis', `Stok "${product.name}" sudah habis.`);
          return;
        }
        setWeightProduct(product);
        return;
      }
      tryAddSimpleProduct(product, 1);
      focusHidInput();
    },
    [featureFlags.enableWeightUnits, featureFlags.trackStock, focusHidInput, tryAddSimpleProduct]
  );

  const handleSelectVariant = useCallback(
    (product: Product, variant: ProductVariant): boolean => {
      const shouldTrack = featureFlags.trackStock && product.track_stock === 1;
      if (shouldTrack) {
        const existingItem = useCartStore
          .getState()
          .items.find((i) => i.product_id === product.id && i.variant_id === variant.id);
        const currentQty = existingItem?.qty ?? 0;
        if (variant.stock_qty <= 0) {
          showToast('warning', 'Stok Habis', `Stok varian "${variant.variant_name}" habis.`);
          return false;
        }
        if (currentQty + 1 > variant.stock_qty) {
          showToast(
            'warning',
            'Stok Tidak Cukup',
            `Sisa stok "${variant.variant_name}" hanya ${variant.stock_qty}.`
          );
          return false;
        }
      }
      const res = addItem(product, variant, 1, featureFlags.trackStock);
      if (!res.ok) {
        if (res.error) showToast('warning', 'Stok Tidak Cukup', res.error);
        return false;
      }
      setVariantProduct(null);
      focusHidInput();
      return true;
    },
    [addItem, featureFlags.trackStock, focusHidInput]
  );

  const handleBarcodeLookup = useCallback(
    async (rawCode: string) => {
      try {
        const result = await getProductByBarcode(rawCode);
        if (!result) {
          showTemporaryNotice(`Barcode tidak ditemukan: ${rawCode}`);
          return;
        }
        if (result.variant) {
          const added = handleSelectVariant(result.product, result.variant);
          if (added) {
            showTemporaryNotice(
              `Ditambahkan: ${result.product.name} (${result.variant.variant_name})`
            );
          }
          return;
        }
        if (result.product.has_variants === 1) {
          setVariantProduct(result.product);
          return;
        }
        if (
          featureFlags.enableWeightUnits &&
          (result.product.unit_type === 'kg' || result.product.unit_type === 'liter')
        ) {
          handlePressProduct(result.product);
          return;
        }
        const added = tryAddSimpleProduct(result.product, 1);
        if (added) {
          showTemporaryNotice(`Ditambahkan: ${result.product.name}`);
        }
      } catch {
        showTemporaryNotice('Gagal memproses barcode.');
      }
    },
    [
      featureFlags.enableWeightUnits,
      handlePressProduct,
      handleSelectVariant,
      showTemporaryNotice,
      tryAddSimpleProduct,
    ]
  );

  const hidHandlers = useMemo(
    () =>
      createHidScannerHandler(
        (code) => {
          void handleBarcodeLookup(code);
        },
        (val) => {
          hidBufferRef.current = val;
          setHidValue(val);
        },
        () => hidBufferRef.current
      ),
    [handleBarcodeLookup]
  );

  const ppnEnabled = settings?.ppn_enabled === 1;
  const ppnRate = settings?.ppn_rate ?? 11;
  const totals = getTotals(ppnEnabled, ppnRate);

  const existingWeightCartQty = useMemo(() => {
    if (!weightProduct) return 0;
    const found = items.find(
      (i) => i.product_id === weightProduct.id && i.variant_id === null
    );
    return found?.qty ?? 0;
  }, [items, weightProduct]);

  const handleOpenCheckout = () => {
    if (items.length === 0) return;
    const trialStatus = getTrialLimitStatus();
    if (trialStatus.limitReached) {
      promptTrialLimitActivation();
      return;
    }
    setSettlingBill(null);
    setPaymentVisible(true);
  };

  const handleSaveOpenBill = () => {
    if (items.length === 0 || !featureFlags.enableRestoMode) return;
    const trialStatus = getTrialLimitStatus();
    if (trialStatus.limitReached) {
      promptTrialLimitActivation();
      return;
    }

    try {
      const currentTotals = getTotals(ppnEnabled, ppnRate);
      const preparedItems = items.map((item) => ({
        product_id: item.product_id,
        variant_id: item.variant_id,
        product_name: item.product_name,
        variant_name: item.variant_name,
        unit_type: item.unit_type,
        qty: item.qty,
        unit_cost: item.unit_cost,
        unit_price: item.unit_price,
        subtotal: calculateItemSubtotal(item.qty, item.unit_price),
        total_cost: calculateItemCost(item.qty, item.unit_cost),
      }));

      const saved = createTransaction(
        {
          customer_id: featureFlags.enableCustomers ? selectedCustomer?.id ?? null : null,
          table_no: tableNo.trim() || null,
          items: preparedItems,
          subtotal: currentTotals.subtotal,
          discount_type: discountType,
          discount_value: discountValue,
          discount_amount: currentTotals.discountAmount,
          tax_rate: ppnEnabled ? ppnRate : 0,
          tax_amount: currentTotals.taxAmount,
          total_amount: currentTotals.totalAmount,
          total_cost: currentTotals.totalCost,
          profit_amount: currentTotals.profitAmount,
          payment_method: 'CASH',
          payment_note: null,
          paid_amount: 0,
          change_amount: 0,
          status: 'OPEN',
        },
        featureFlags.trackStock
      );

      clearCart();
      void loadCatalog();
      const label = saved.table_no ? `Meja ${saved.table_no}` : saved.receipt_no;
      showTemporaryNotice(`Bill tersimpan: ${label}`);
      showToast('success', 'Bill Tersimpan', `Bill ${label} berhasil disimpan.`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan bill terbuka ke database.';
      if (msg.toLowerCase().includes('trial')) {
        promptTrialLimitActivation(msg);
      } else {
        showToast('error', 'Gagal Simpan Bill', msg);
      }
    }
  };

  const handleVoidOpenBill = (bill: TransactionWithItems) => {
    const billLabel = bill.table_no || bill.receipt_no;
    const confirmMsg = `Batalkan bill ${billLabel}? Stok yang terlacak akan dikembalikan.`;
    showConfirm({
      title: 'Batalkan Bill',
      message: confirmMsg,
      confirmText: 'Ya, Batalkan',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => {
        try {
          voidTransaction(bill.id, featureFlags.trackStock);
          void loadCatalog();
          showTemporaryNotice(`Bill ${billLabel} dibatalkan.`);
          showToast('success', 'Bill Dibatalkan', `Bill ${billLabel} berhasil dibatalkan.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Gagal membatalkan bill.';
          showToast('error', 'Gagal Membatalkan Bill', msg);
        }
      },
    });
  };

  const handleConfirmPayment = async (params: {
    paymentMethod: PaymentMethod;
    paidAmount: number;
    paymentNote: string | null;
  }) => {
    setIsSubmittingTx(true);
    try {
      if (settlingBill) {
        const changeAmount =
          params.paymentMethod === 'CASH'
            ? calculateChange(params.paidAmount, settlingBill.total_amount)
            : 0;

        const detail = settleOpenTransaction(settlingBill.id, {
          payment_method: params.paymentMethod,
          payment_note: params.paymentNote,
          paid_amount: params.paidAmount,
          change_amount: changeAmount,
        });
        setPaymentVisible(false);
        setSettlingBill(null);
        setOpenBillsVisible(false);
        setCompletedTx(detail);
        void loadCatalog();
        return;
      }

      const currentTotals = getTotals(ppnEnabled, ppnRate);
      const changeAmount =
        params.paymentMethod === 'CASH'
          ? calculateChange(params.paidAmount, currentTotals.totalAmount)
          : 0;
      const preparedItems = items.map((item) => ({
        product_id: item.product_id,
        variant_id: item.variant_id,
        product_name: item.product_name,
        variant_name: item.variant_name,
        unit_type: item.unit_type,
        qty: item.qty,
        unit_cost: item.unit_cost,
        unit_price: item.unit_price,
        subtotal: calculateItemSubtotal(item.qty, item.unit_price),
        total_cost: calculateItemCost(item.qty, item.unit_cost),
      }));

      const detail = createTransaction(
        {
          customer_id: featureFlags.enableCustomers ? selectedCustomer?.id ?? null : null,
          table_no: featureFlags.enableRestoMode ? tableNo.trim() || null : null,
          items: preparedItems,
          subtotal: currentTotals.subtotal,
          discount_type: discountType,
          discount_value: discountValue,
          discount_amount: currentTotals.discountAmount,
          tax_rate: ppnEnabled ? ppnRate : 0,
          tax_amount: currentTotals.taxAmount,
          total_amount: currentTotals.totalAmount,
          total_cost: currentTotals.totalCost,
          profit_amount: currentTotals.profitAmount,
          payment_method: params.paymentMethod,
          payment_note: params.paymentNote,
          paid_amount: params.paidAmount,
          change_amount: changeAmount,
          status: 'PAID',
        },
        featureFlags.trackStock
      );
      setPaymentVisible(false);
      clearCart();
      setCompletedTx(detail);
      void loadCatalog();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan transaksi ke database.';
      if (msg.toLowerCase().includes('trial')) {
        setPaymentVisible(false);
        promptTrialLimitActivation(msg);
      } else {
        showToast('error', 'Transaksi Gagal', msg);
      }
    } finally {
      setIsSubmittingTx(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.splitContainer}>
        {/* Capture USB/Bluetooth HID barcode scanners without raising the soft keyboard */}
        {Platform.OS !== 'web' ? (
          <TextInput
            ref={hidInputRef}
            value={hidValue}
            onChangeText={hidHandlers.handleTextChange}
            onSubmitEditing={hidHandlers.handleSubmit}
            showSoftInputOnFocus={false}
            blurOnSubmit={false}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.hidInput}
            accessible={false}
          />
        ) : null}

        <View style={styles.leftPanel}>
          <View style={styles.topBar}>
            <View style={styles.searchBox}>
              <MaterialCommunityIcons
                name="magnify"
                size={20}
                color={colors.textSecondary}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => {
                  isSearchFocusedRef.current = true;
                }}
                onBlur={() => {
                  isSearchFocusedRef.current = false;
                  focusHidInput();
                }}
                placeholder="Cari nama produk atau barcode..."
                placeholderTextColor={colors.textSecondary}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {searchQuery.length > 0 ? (
                <Pressable
                  onPress={() => setSearchQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Hapus pencarian"
                  hitSlop={6}
                  style={styles.clearSearchBtn}
                >
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
              ) : null}
            </View>

            <Pressable
              onPress={() => setScannerVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Scan Barcode Kamera"
              style={({ pressed }) => [
                styles.scanBtn,
                pressed && styles.scanBtnPressed,
              ]}
            >
              <MaterialCommunityIcons
                name="barcode-scan"
                size={22}
                color={colors.primary}
              />
            </Pressable>
          </View>

          {scanNotice ? (
            <View style={styles.noticeBanner}>
              <Text style={styles.noticeText} numberOfLines={1}>
                {scanNotice}
              </Text>
            </View>
          ) : null}

          <View style={styles.categoryBarWrap}>
            <HorizontalChipScroll contentContainerStyle={styles.categoryScroll}>
              <Pressable
                onPress={() => setSelectedCategoryId(null)}
                accessibilityRole="button"
                accessibilityState={{ selected: selectedCategoryId === null }}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                style={[
                  styles.categoryPill,
                  selectedCategoryId === null && styles.categoryPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.categoryPillText,
                    selectedCategoryId === null && styles.categoryPillTextActive,
                  ]}
                >
                  Semua
                </Text>
              </Pressable>

              {categories.map((cat) => {
                const isActive = selectedCategoryId === cat.id;
                return (
                  <Pressable
                    key={String(cat.id)}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    style={[
                      styles.categoryPill,
                      isActive && styles.categoryPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.categoryPillText,
                        isActive && styles.categoryPillTextActive,
                      ]}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </HorizontalChipScroll>
          </View>

          <View style={styles.gridWrap}>
            <ProductGrid
              products={filteredProducts}
              isLoading={isLoading}
              trackStockEnabled={featureFlags.trackStock}
              errorMessage={catalogError}
              onPressProduct={handlePressProduct}
              onRefresh={() => void loadCatalog()}
              onRetry={() => void loadCatalog()}
            />
          </View>
        </View>

        <View style={styles.rightPanel}>
          <CartPanel
            ppnEnabled={ppnEnabled}
            ppnRate={ppnRate}
            trackStockEnabled={featureFlags.trackStock}
            enableCustomers={featureFlags.enableCustomers}
            enableRestoMode={featureFlags.enableRestoMode}
            openBillsCount={openBills.length}
            onOpenBills={
              featureFlags.enableRestoMode ? () => setOpenBillsVisible(true) : undefined
            }
            onSaveOpenBill={featureFlags.enableRestoMode ? handleSaveOpenBill : undefined}
            onOpenCustomerPicker={() => setCustomerPickerVisible(true)}
            onExitCashier={exitCashier}
            onCheckout={handleOpenCheckout}
          />
        </View>
      </View>

      <VariantModal
        visible={variantProduct !== null}
        product={variantProduct}
        trackStockEnabled={featureFlags.trackStock}
        onSelectVariant={(prod, variant) => {
          handleSelectVariant(prod, variant);
        }}
        onClose={() => setVariantProduct(null)}
      />

      <WeightNumpadModal
        visible={weightProduct !== null}
        product={weightProduct}
        existingCartQty={existingWeightCartQty}
        trackStockEnabled={featureFlags.trackStock}
        onConfirm={(prod, qty) => {
          tryAddSimpleProduct(prod, qty);
          setWeightProduct(null);
        }}
        onClose={() => setWeightProduct(null)}
      />

      <BarcodeScannerModal
        visible={scannerVisible}
        onScanned={(code) => void handleBarcodeLookup(code)}
        onClose={() => setScannerVisible(false)}
      />

      {featureFlags.enableRestoMode ? (
        <Modal
          visible={openBillsVisible}
          transparent
          animationType="fade"
          supportedOrientations={['landscape', 'portrait']}
          onRequestClose={() => setOpenBillsVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.openBillsModalCard}>
              <View style={styles.customerModalHeader}>
                <Text style={styles.customerModalTitle}>
                  Bill Terbuka ({openBills.length})
                </Text>
                <Pressable
                  onPress={() => setOpenBillsVisible(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup daftar bill terbuka"
                  style={styles.customerCloseBtn}
                >
                  <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
                </Pressable>
              </View>

              <FlatList
                data={openBills}
                keyExtractor={(b) => String(b.id)}
                style={styles.customerList}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <Text style={styles.customerEmptyText}>
                    Belum ada bill terbuka saat ini.
                  </Text>
                }
                renderItem={({ item }) => (
                  <View style={styles.openBillCard}>
                    <View style={styles.openBillInfo}>
                      <Text style={styles.openBillTitle} numberOfLines={1}>
                        {item.table_no ? `Meja: ${item.table_no}` : item.receipt_no}
                      </Text>
                      <Text style={[styles.openBillMeta, tabularNumsStyle]} numberOfLines={1}>
                        {item.receipt_no} | {formatReceiptDateTime(item.created_at)} |{' '}
                        {item.items.length} item
                      </Text>
                      {item.customer_name ? (
                        <Text style={styles.openBillMeta} numberOfLines={1}>
                          Pelanggan: {item.customer_name}
                        </Text>
                      ) : null}
                      <Text style={[styles.openBillTotal, tabularNumsStyle]}>
                        {formatRupiah(item.total_amount)}
                      </Text>
                    </View>

                    <View style={styles.openBillActions}>
                      <Pressable
                        onPress={() => handleVoidOpenBill(item)}
                        accessibilityRole="button"
                        accessibilityLabel={`Void bill ${item.table_no || item.receipt_no}`}
                        style={({ pressed }) => [
                          styles.openBillVoidBtn,
                          pressed && styles.scanBtnPressed,
                        ]}
                      >
                        <Text style={styles.openBillVoidText}>Void</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setSettlingBill(item);
                          setOpenBillsVisible(false);
                          setPaymentVisible(true);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Bayar bill ${item.table_no || item.receipt_no}`}
                        style={({ pressed }) => [
                          styles.openBillPayBtn,
                          pressed && styles.scanBtnPressed,
                        ]}
                      >
                        <Text style={styles.openBillPayText}>Bayar</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              />
            </View>
          </View>
        </Modal>
      ) : null}

      <Modal
        visible={customerPickerVisible}
        transparent
        animationType="fade"
        supportedOrientations={['landscape', 'portrait']}
        onRequestClose={() => setCustomerPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.customerModalCard}>
            <View style={styles.customerModalHeader}>
              <Text style={styles.customerModalTitle}>Pilih Pelanggan</Text>
              <Pressable
                onPress={() => setCustomerPickerVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Tutup pilih pelanggan"
                style={styles.customerCloseBtn}
              >
                <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <TextInput
              value={customerSearch}
              onChangeText={setCustomerSearch}
              placeholder="Cari nama atau nomor WA pelanggan..."
              placeholderTextColor={colors.textSecondary}
              style={styles.customerSearchInput}
            />

            <Pressable
              onPress={() => {
                setSelectedCustomer(null);
                setCustomerPickerVisible(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedCustomer === null }}
              style={[
                styles.customerOption,
                selectedCustomer === null && styles.customerOptionActive,
              ]}
            >
              <Text style={styles.customerOptionName}>Pelanggan Umum (Tanpa Nama)</Text>
            </Pressable>

            <FlatList
              data={filteredCustomers}
              keyExtractor={(c) => String(c.id)}
              style={styles.customerList}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <Text style={styles.customerEmptyText}>
                  Belum ada data pelanggan tersimpan.
                </Text>
              }
              renderItem={({ item }) => {
                const isSelected = selectedCustomer?.id === item.id;
                return (
                  <Pressable
                    onPress={() => {
                      setSelectedCustomer(item);
                      setCustomerPickerVisible(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[
                      styles.customerOption,
                      isSelected && styles.customerOptionActive,
                    ]}
                  >
                    <Text style={styles.customerOptionName}>{item.name}</Text>
                    {item.phone ? (
                      <Text style={styles.customerOptionPhone}>{item.phone}</Text>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      <PaymentModal
        visible={paymentVisible}
        totalAmount={settlingBill ? settlingBill.total_amount : totals.totalAmount}
        isSubmitting={isSubmittingTx}
        title={settlingBill ? 'Pelunasan Bill' : 'Pembayaran'}
        onConfirmPayment={(params) => void handleConfirmPayment(params)}
        onClose={() => {
          setPaymentVisible(false);
          setSettlingBill(null);
        }}
      />

      <SuccessModal
        visible={completedTx !== null}
        detail={completedTx}
        settings={settings}
        onNewTransaction={() => setCompletedTx(null)}
        onOpenPrinterSettings={() => {
          setCompletedTx(null);
          lockToPortrait();
          navigation.navigate('PrinterSettings');
        }}
      />
    </SafeAreaView>
  );
};

export default CashierScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  splitContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.canvas,
  },
  hidInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    left: -100,
    top: -100,
  },
  leftPanel: {
    flex: 55,
    minWidth: 0,
    padding: spacing.md,
  },
  rightPanel: {
    flex: 45,
    minWidth: 0,
  },
  topBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchBox: {
    flex: 1,
    height: 48,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    ...typography.body,
    color: colors.textPrimary,
  },
  clearSearchBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBtnPressed: {
    opacity: 0.8,
  },
  noticeBanner: {
    marginTop: spacing.xs,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  noticeText: {
    ...typography.caption,
    color: colors.primaryDark,
  },
  categoryBarWrap: {
    minHeight: 44,
    marginVertical: spacing.sm,
    justifyContent: 'center',
  },
  categoryScroll: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  categoryPill: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryPillText: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  categoryPillTextActive: {
    color: colors.card,
  },
  gridWrap: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  customerModalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  openBillsModalCard: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  customerModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  customerModalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  customerCloseBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerSearchInput: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
  },
  customerList: {
    maxHeight: 240,
  },
  customerOption: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  customerOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  customerOptionName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  customerOptionPhone: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  customerEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  openBillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    padding: spacing.md,
    marginBottom: spacing.xs,
  },
  openBillInfo: {
    flex: 1,
    gap: 2,
  },
  openBillTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  openBillMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  openBillTotal: {
    ...typography.h2,
    color: colors.primary,
    marginTop: 2,
  },
  openBillActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  openBillVoidBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openBillVoidText: {
    ...typography.bodyBold,
    color: colors.dangerText,
  },
  openBillPayBtn: {
    minWidth: 68,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openBillPayText: {
    ...typography.bodyBold,
    color: colors.card,
  },
});
