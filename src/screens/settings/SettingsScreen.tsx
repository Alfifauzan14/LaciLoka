import React, { useCallback, useEffect, useState } from 'react';
import {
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
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Input, Modal } from '../../components/common';
import { PIN_LENGTH, TRIAL_TX_LIMIT } from '../../constants/config';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import { getTransactionCount } from '../../db/repositories/transactionRepo';
import {
  generateRecoveryCode,
  hashPin,
  hashRecoveryCode,
  isValidSixDigitPin,
  verifyPinCode,
} from '../../services/pinService';
import { showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  sanitizeDecimalInput,
  sanitizePhoneInput,
  sanitizePinInput,
} from '../../utils/inputSanitizer';

type NavParams = Record<string, object | undefined>;
type PinModalMode = 'enable' | 'disable' | 'change' | 'regenerate_recovery';

interface NativeFileSystemLegacy {
  documentDirectory: string | null;
  makeDirectoryAsync: (uri: string, opts?: { intermediates?: boolean }) => Promise<void>;
  copyAsync: (opts: { from: string; to: string }) => Promise<void>;
  deleteAsync: (uri: string, opts?: { idempotent?: boolean }) => Promise<void>;
}

async function persistStoreLogo(pickedUri: string): Promise<string> {
  if (Platform.OS === 'web') {
    return pickedUri;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const FileSystem = require('expo-file-system/legacy') as NativeFileSystemLegacy;
  const docDir = FileSystem.documentDirectory;
  if (!docDir) {
    return pickedUri;
  }
  const brandDirUri = `${docDir}brand`;
  await FileSystem.makeDirectoryAsync(brandDirUri, { intermediates: true });
  const targetUri = `${brandDirUri}/store_logo_${Date.now()}.jpg`;
  if (pickedUri !== targetUri) {
    await FileSystem.copyAsync({ from: pickedUri, to: targetUri });
  }
  return targetUri;
}

export default function SettingsScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const settings = useSettingsStore((s) => s.settings);
  const featureFlags = useSettingsStore((s) => s.featureFlags);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const updateFeatureFlags = useSettingsStore((s) => s.updateFeatureFlags);

  const [storeName, setStoreName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [logoVersion, setLogoVersion] = useState(0);
  const [footerNote, setFooterNote] = useState('');
  const [ppnRate, setPpnRate] = useState('11');
  const [storeNameError, setStoreNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [ppnError, setPpnError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [txCount, setTxCount] = useState(0);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinModalMode, setPinModalMode] = useState<PinModalMode>('enable');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [savingPin, setSavingPin] = useState(false);

  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState('');
  const [recoveryModalContext, setRecoveryModalContext] = useState<
    'enable' | 'change' | 'regenerate'
  >('enable');

  useFocusEffect(
    useCallback(() => {
      void (async () => {
        loadSettings();
        const cnt = getTransactionCount();
        setTxCount(cnt);
      })();
    }, [loadSettings])
  );

  useEffect(() => {
    if (settings) {
      setStoreName(settings.store_name);
      setAddress(settings.address);
      setPhone(settings.phone);
      setLogoPath(settings.logo_path);
      setFooterNote(settings.footer_note);
      setPpnRate(String(settings.ppn_rate));
    }
  }, [settings]);

  const pickLogo = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          showToast(
            'warning',
            'Izin Ditolak',
            'Aktifkan izin galeri untuk memilih logo toko.'
          );
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const persistentUri = await persistStoreLogo(res.assets[0].uri);
        setLogoPath(persistentUri);
        setLogoVersion((v) => v + 1);
        showToast(
          'info',
          'Logo Dipilih',
          'Tekan Simpan Profil Toko untuk menyimpan perubahan logo.'
        );
      }
    } catch {
      showToast('error', 'Gagal Memilih Logo', 'Tidak dapat memilih gambar logo.');
    }
  };

  const handleSaveProfile = async () => {
    const trimmedName = storeName.trim();
    const trimmedPhone = phone.trim();
    const phoneDigits = trimmedPhone.replace(/[^0-9]/g, '');

    let hasError = false;
    if (!trimmedName) {
      setStoreNameError('Nama toko wajib diisi.');
      hasError = true;
    } else {
      setStoreNameError(null);
    }

    if (trimmedPhone.length > 0 && phoneDigits.length < 8) {
      setPhoneError('Nomor HP / WhatsApp minimal 8 digit angka.');
      hasError = true;
    } else {
      setPhoneError(null);
    }

    if (hasError) {
      showToast(
        'error',
        'Periksa Profil Toko',
        !trimmedName
          ? 'Nama toko wajib diisi sebelum menyimpan.'
          : 'Nomor HP / WhatsApp minimal 8 digit angka.'
      );
      return;
    }

    setSavingProfile(true);
    try {
      updateSettings({
        store_name: trimmedName,
        address: address.trim(),
        phone: trimmedPhone,
        logo_path: logoPath,
        footer_note: footerNote.trim(),
      });
      showToast('success', 'Perubahan Tersimpan', 'Profil toko berhasil diperbarui.');
    } catch {
      showToast('error', 'Gagal Menyimpan', 'Tidak dapat menyimpan profil toko.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePpn = (enabled: boolean) => {
    const parsed = parseFloat(ppnRate.replace(',', '.'));
    const validRate = Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : 11;
    setPpnError(null);
    updateSettings({
      ppn_enabled: enabled ? 1 : 0,
      ppn_rate: validRate,
    });
    showToast(
      'info',
      enabled ? 'PPN Otomatis Aktif' : 'PPN Otomatis Nonaktif',
      enabled
        ? `Tarif PPN ${validRate}% akan diterapkan di kasir.`
        : 'Perhitungan PPN otomatis dimatikan.'
    );
  };

  const handleSavePpnRate = () => {
    const cleaned = ppnRate.trim().replace(',', '.');
    const parsed = parseFloat(cleaned);
    if (cleaned.length === 0 || !Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      const msg = 'Masukkan nilai PPN antara 0 hingga 100%.';
      setPpnError(msg);
      showToast('error', 'Tarif PPN Tidak Valid', msg);
      return;
    }
    setPpnError(null);
    updateSettings({ ppn_rate: parsed });
    setPpnRate(String(parsed));
    showToast('success', 'Tarif PPN Disimpan', `Tarif PPN diatur ke ${parsed}%.`);
  };

  const openPinModal = (mode: PinModalMode) => {
    setPinModalMode(mode);
    setCurrentPinInput('');
    setPinInput('');
    setPinConfirm('');
    setPinError(null);
    setSavingPin(false);
    setPinModalOpen(true);
  };

  const handleTogglePin = (enabled: boolean) => {
    if (enabled) {
      openPinModal('enable');
      return;
    }
    // Require verifying current PIN before disabling PIN security
    openPinModal('disable');
  };

  const handleConfirmPin = async () => {
    setPinError(null);

    if (
      pinModalMode === 'disable' ||
      pinModalMode === 'change' ||
      pinModalMode === 'regenerate_recovery'
    ) {
      const cleanCurrent = sanitizePinInput(currentPinInput, PIN_LENGTH);
      if (!isValidSixDigitPin(cleanCurrent)) {
        const msg = `Masukkan PIN saat ini tepat ${PIN_LENGTH} digit angka.`;
        setPinError(msg);
        showToast('error', 'PIN Tidak Valid', msg);
        return;
      }
      setSavingPin(true);
      try {
        const isValid = await verifyPinCode(cleanCurrent, settings?.pin_hash ?? null);
        if (!isValid) {
          const msg = 'PIN saat ini salah. Periksa kembali PIN 6 angka Anda.';
          setPinError(msg);
          showToast('error', 'PIN Salah', msg);
          return;
        }

        if (pinModalMode === 'disable') {
          updateSettings({
            pin_enabled: 0,
            pin_hash: null,
            pin_recovery_hash: null,
            pin_failed_attempts: 0,
            pin_locked_until: 0,
          });
          setPinModalOpen(false);
          showToast('success', 'PIN Dinonaktifkan', 'Kunci PIN keamanan telah dimatikan.');
          return;
        }

        if (pinModalMode === 'regenerate_recovery') {
          const freshCode = generateRecoveryCode();
          const recoveryHash = await hashRecoveryCode(freshCode);
          updateSettings({
            pin_recovery_hash: recoveryHash,
            pin_failed_attempts: 0,
            pin_locked_until: 0,
          });
          setPinModalOpen(false);
          setGeneratedRecoveryCode(freshCode);
          setRecoveryModalContext('regenerate');
          setRecoveryModalOpen(true);
          showToast(
            'success',
            'Kode Pemulihan Diperbarui',
            'Kode Pemulihan lama sudah diganti. Catat kode baru Anda.'
          );
          return;
        }
      } catch {
        const msg = 'Gagal memverifikasi PIN saat ini.';
        setPinError(msg);
        showToast('error', 'Verifikasi PIN Gagal', msg);
        return;
      } finally {
        setSavingPin(false);
      }
    }

    const cleanPin = sanitizePinInput(pinInput, PIN_LENGTH);
    if (!isValidSixDigitPin(cleanPin)) {
      setSavingPin(false);
      const msg = `PIN baru harus terdiri dari tepat ${PIN_LENGTH} digit angka.`;
      setPinError(msg);
      showToast('error', 'PIN Tidak Valid', msg);
      return;
    }
    if (cleanPin !== sanitizePinInput(pinConfirm, PIN_LENGTH)) {
      setSavingPin(false);
      const msg = 'Konfirmasi PIN baru tidak sama.';
      setPinError(msg);
      showToast('error', 'Konfirmasi PIN Gagal', msg);
      return;
    }

    setSavingPin(true);
    try {
      const hashed = await hashPin(cleanPin);
      const freshCode = generateRecoveryCode();
      const recoveryHash = await hashRecoveryCode(freshCode);

      updateSettings({
        pin_enabled: 1,
        pin_hash: hashed,
        pin_recovery_hash: recoveryHash,
        pin_failed_attempts: 0,
        pin_locked_until: 0,
      });
      setPinModalOpen(false);
      setGeneratedRecoveryCode(freshCode);
      setRecoveryModalContext(pinModalMode === 'change' ? 'change' : 'enable');
      setRecoveryModalOpen(true);
      showToast(
        'success',
        pinModalMode === 'change' ? 'PIN Diperbarui' : 'PIN Aktif',
        pinModalMode === 'change'
          ? 'PIN 6 angka baru disimpan. Catat Kode Pemulihan baru Anda.'
          : 'PIN 6 angka aktif. Catat Kode Pemulihan Anda di tempat aman.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan PIN.';
      setPinError(msg);
      showToast('error', 'Gagal Menyimpan PIN', msg);
    } finally {
      setSavingPin(false);
    }
  };

  const isLicensed = settings?.license_status === 'ACTIVE';
  const headerStoreName = settings?.store_name?.trim() || 'Toko LaciLoka';

  const pinModalTitle =
    pinModalMode === 'disable'
      ? 'Verifikasi Nonaktifkan PIN'
      : pinModalMode === 'change'
        ? 'Ubah PIN Keamanan (6 Angka)'
        : pinModalMode === 'regenerate_recovery'
          ? 'Buat Ulang Kode Pemulihan'
          : 'Atur PIN Keamanan (6 Angka)';

  const pinSubmitLabel =
    pinModalMode === 'disable'
      ? 'Nonaktifkan PIN'
      : pinModalMode === 'change'
        ? 'Simpan PIN Baru'
        : pinModalMode === 'regenerate_recovery'
          ? 'Buat Kode Baru'
          : 'Aktifkan PIN';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Text style={styles.screenTitle}>Pengaturan</Text>
        <Text style={styles.screenSubtitle} numberOfLines={1}>
          {headerStoreName} • {isLicensed ? 'Lisensi Aktif' : 'Mode Trial'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Profil Toko & Struk</Text>
            <View style={styles.logoRow}>
              {logoPath ? (
                <Image
                  key={`logo-${logoVersion}`}
                  source={{ uri: logoPath }}
                  style={styles.logoPreview}
                />
              ) : (
                <View style={styles.logoPlaceholder}>
                  <Ionicons name="storefront-outline" size={26} color={colors.primary} />
                </View>
              )}
              <View style={styles.logoActions}>
                <Button
                  title={logoPath ? 'Ganti Logo' : 'Upload Logo'}
                  variant="outline"
                  onPress={() => void pickLogo()}
                />
                {logoPath && (
                  <Button
                    title="Hapus Logo"
                    variant="danger"
                    onPress={() => {
                      setLogoPath(null);
                      showToast(
                        'info',
                        'Logo Dihapus',
                        'Tekan Simpan Profil Toko untuk menyimpan perubahan.'
                      );
                    }}
                  />
                )}
              </View>
            </View>

            <Input
              label="Nama Toko *"
              value={storeName}
              onChangeText={(val) => {
                setStoreName(val);
                if (storeNameError) setStoreNameError(null);
              }}
              error={storeNameError}
              placeholder="Contoh: Warung Kopi Loka"
            />
            <Input
              label="Alamat Toko"
              value={address}
              onChangeText={setAddress}
              placeholder="Jl. Merdeka No. 12"
            />
            <Input
              label="Nomor HP / WhatsApp Toko"
              value={phone}
              onChangeText={(val) => {
                setPhone(sanitizePhoneInput(val));
                if (phoneError) setPhoneError(null);
              }}
              error={phoneError}
              keyboardType="phone-pad"
              placeholder="081234567890"
            />
            <Input
              label="Catatan Footer Struk"
              value={footerNote}
              onChangeText={setFooterNote}
              placeholder="Terima kasih sudah berbelanja!"
            />
            <Button
              title="Simpan Profil Toko"
              onPress={() => void handleSaveProfile()}
              loading={savingProfile}
            />
          </Card>

          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Perangkat & Data</Text>
            <Pressable
              onPress={() => navigation.navigate('PrinterSettings')}
              style={styles.menuRow}
              accessibilityRole="button"
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="print-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.menuTitle}>Printer Thermal Bluetooth</Text>
                <Text style={styles.menuSub}>
                  {settings?.printer_name
                    ? `${settings.printer_name} (${settings.paper_size}mm)`
                    : 'Belum ada printer terhubung'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => navigation.navigate('CustomerList')}
              style={styles.menuRow}
              accessibilityRole="button"
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="people-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.menuTitle}>Data Pelanggan</Text>
                <Text style={styles.menuSub}>Kelola pelanggan dan riwayat belanja</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              onPress={() => navigation.navigate('BackupRestore')}
              style={styles.menuRow}
              accessibilityRole="button"
            >
              <View style={styles.menuIconWrap}>
                <Ionicons name="cloud-offline-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.menuTitle}>Backup & Restore Database</Text>
                <Text style={styles.menuSub}>Cadangkan atau pulihkan file laciloka.db</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>
          </Card>

          {/* Fitur Modular (keep exact 6 switches in exact order for E2E) */}
          <Card style={styles.card}>
            <Text style={styles.sectionTitle}>Fitur Modular</Text>

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>PPN Otomatis</Text>
                <Text style={styles.toggleSub}>Hitung pajak otomatis di kasir dan struk</Text>
              </View>
              <Switch
                value={settings?.ppn_enabled === 1}
                onValueChange={handleTogglePpn}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>
            {settings?.ppn_enabled === 1 && (
              <View style={styles.ppnRow}>
                <View style={styles.flex1}>
                  <Input
                    label="Tarif PPN (%)"
                    value={ppnRate}
                    onChangeText={(val) => {
                      setPpnRate(sanitizeDecimalInput(val, 2, 6));
                      if (ppnError) setPpnError(null);
                    }}
                    error={ppnError}
                    keyboardType="decimal-pad"
                  />
                </View>
                <Button
                  title="Terapkan"
                  variant="outline"
                  onPress={handleSavePpnRate}
                  style={styles.ppnApplyBtn}
                />
              </View>
            )}

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>PIN Keamanan</Text>
                <Text style={styles.toggleSub}>
                  Kunci aplikasi dengan PIN 6 angka saat dibuka
                </Text>
              </View>
              <Switch
                value={settings?.pin_enabled === 1}
                onValueChange={handleTogglePin}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>
            {settings?.pin_enabled === 1 && (
              <View style={styles.pinActionsGroup}>
                <Button
                  title="Ubah PIN"
                  variant="outline"
                  onPress={() => openPinModal('change')}
                  testID="change-pin-btn"
                />
                <Button
                  title="Buat Ulang Kode Pemulihan"
                  variant="secondary"
                  onPress={() => openPinModal('regenerate_recovery')}
                  testID="regenerate-recovery-btn"
                />
              </View>
            )}

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>Lacak Stok</Text>
                <Text style={styles.toggleSub}>
                  Tampilkan stok dan kurangi otomatis saat transaksi
                </Text>
              </View>
              <Switch
                value={featureFlags.trackStock}
                onValueChange={(v) => {
                  updateFeatureFlags({ trackStock: v });
                  showToast(
                    'info',
                    v ? 'Lacak Stok Aktif' : 'Lacak Stok Nonaktif',
                    v
                      ? 'Stok produk akan dikurangi otomatis saat transaksi.'
                      : 'Pelacakan stok otomatis dimatikan.'
                  );
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>Data Pelanggan di Kasir</Text>
                <Text style={styles.toggleSub}>
                  Tampilkan tombol pilih pelanggan di panel keranjang
                </Text>
              </View>
              <Switch
                value={featureFlags.enableCustomers}
                onValueChange={(v) => {
                  updateFeatureFlags({ enableCustomers: v });
                  showToast(
                    'info',
                    v ? 'Data Pelanggan Aktif' : 'Data Pelanggan Nonaktif',
                    v
                      ? 'Pilihan pelanggan kini tampil di panel Kasir.'
                      : 'Pilihan pelanggan disembunyikan dari panel Kasir.'
                  );
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>Satuan Lengkap</Text>
                <Text style={styles.toggleSub}>
                  {featureFlags.enableWeightUnits
                    ? 'Semua satuan aktif: grosir, apotek, serta timbang kg/liter.'
                    : 'Hanya satuan inti: pcs, porsi, bungkus, sachet, botol, dus.'}
                </Text>
              </View>
              <Switch
                value={featureFlags.enableWeightUnits}
                onValueChange={(v) => {
                  updateFeatureFlags({ enableWeightUnits: v });
                  showToast(
                    'info',
                    v ? 'Satuan Lengkap Aktif' : 'Satuan Inti Saja',
                    v
                      ? 'Semua satuan UMKM tampil, termasuk kg, gram, ons, liter, ml, dan meter.'
                      : 'Daftar satuan diringkas ke satuan yang paling sering dipakai.'
                  );
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.flex1}>
                <Text style={styles.toggleTitle}>Mode Resto</Text>
                <Text style={styles.toggleSub}>
                  Nomor Meja & Simpan Bill / Piutang
                </Text>
              </View>
              <Switch
                value={featureFlags.enableRestoMode}
                onValueChange={(v) => {
                  updateFeatureFlags({ enableRestoMode: v });
                  showToast(
                    'info',
                    v ? 'Mode Resto Aktif' : 'Mode Resto Nonaktif',
                    v
                      ? 'Fitur Nomor Meja & Simpan Bill kini aktif di Kasir.'
                      : 'Fitur Mode Resto disembunyikan dari Kasir.'
                  );
                }}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.card}
              />
            </View>
          </Card>

          <Card style={styles.card}>
            <View style={styles.licenseHeader}>
              <View style={styles.flex1}>
                <Text style={styles.sectionTitle}>Status Lisensi</Text>
                <Text style={styles.licenseSub}>
                  Device ID: {settings?.device_id || '-'}
                </Text>
              </View>
              <View
                style={[
                  styles.licenseBadge,
                  isLicensed ? styles.licenseActive : styles.licenseTrial,
                ]}
              >
                <Text
                  style={[
                    styles.licenseBadgeText,
                    { color: isLicensed ? colors.successText : colors.warningText },
                  ]}
                >
                  {isLicensed ? 'AKTIF PERMANEN' : 'MODE TRIAL'}
                </Text>
              </View>
            </View>

            {!isLicensed && (
              <>
                <Text style={[styles.trialInfo, tabularNumsStyle]}>
                  Transaksi trial terpakai: {txCount} dari {TRIAL_TX_LIMIT} transaksi gratis.
                </Text>
                <Button
                  title="Aktivasi Lisensi Sekarang"
                  variant="accent"
                  onPress={() =>
                    navigation.navigate('LicenseActivation', { fromSettings: true })
                  }
                />
              </>
            )}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal
        visible={pinModalOpen}
        onClose={() => {
          setPinError(null);
          setPinModalOpen(false);
        }}
        title={pinModalTitle}
        testID="pin-settings-modal"
      >
        <View style={styles.modalBody}>
          {pinModalMode === 'regenerate_recovery' ? (
            <Text style={styles.modalHint}>
              Masukkan PIN 6 angka saat ini untuk membuat Kode Pemulihan 8 karakter baru.
              Kode Pemulihan lama tidak akan berlaku lagi.
            </Text>
          ) : null}

          {(pinModalMode === 'disable' ||
            pinModalMode === 'change' ||
            pinModalMode === 'regenerate_recovery') && (
            <Input
              label="PIN Saat Ini (6 Angka)"
              value={currentPinInput}
              onChangeText={(text) => {
                setCurrentPinInput(sanitizePinInput(text, PIN_LENGTH));
                if (pinError) setPinError(null);
              }}
              keyboardType="numeric"
              secureTextEntry
              maxLength={PIN_LENGTH}
              placeholder="Masukkan 6 angka PIN saat ini"
              testID="settings-current-pin-input"
            />
          )}

          {(pinModalMode === 'enable' || pinModalMode === 'change') && (
            <>
              <Input
                label="PIN Baru (6 Angka)"
                value={pinInput}
                onChangeText={(text) => {
                  setPinInput(sanitizePinInput(text, PIN_LENGTH));
                  if (pinError) setPinError(null);
                }}
                keyboardType="numeric"
                secureTextEntry
                maxLength={PIN_LENGTH}
                placeholder="Contoh: 123456"
                testID="settings-new-pin-input"
              />
              <Input
                label="Konfirmasi PIN Baru (6 Angka)"
                value={pinConfirm}
                onChangeText={(text) => {
                  setPinConfirm(sanitizePinInput(text, PIN_LENGTH));
                  if (pinError) setPinError(null);
                }}
                keyboardType="numeric"
                secureTextEntry
                maxLength={PIN_LENGTH}
                placeholder="Ketik ulang 6 angka PIN baru"
                testID="settings-confirm-pin-input"
              />
            </>
          )}

          {pinError ? (
            <View style={styles.inlineErrorBox}>
              <Text style={styles.inlineErrorText}>{pinError}</Text>
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={() => {
                setPinError(null);
                setPinModalOpen(false);
              }}
              style={styles.flex1}
            />
            <Button
              title={pinSubmitLabel}
              variant={pinModalMode === 'disable' ? 'danger' : 'primary'}
              onPress={() => void handleConfirmPin()}
              loading={savingPin}
              style={styles.flex1}
              testID="settings-pin-submit-btn"
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={recoveryModalOpen}
        onClose={() => undefined}
        title="Kode Pemulihan PIN"
        showCloseButton={false}
        closeOnBackdropPress={false}
        testID="recovery-code-modal"
      >
        <View style={styles.modalBody}>
          <View style={styles.recoveryWarnBox}>
            <Ionicons name="key-outline" size={20} color={colors.warningText} />
            <Text style={styles.recoveryWarnText}>
              {recoveryModalContext === 'regenerate'
                ? 'Kode Pemulihan baru berhasil dibuat dan kode lama sudah tidak berlaku. Catat kode ini di tempat aman.'
                : 'Catat kode ini di tempat aman. Kode ini satu-satunya cara mereset PIN secara offline jika Anda lupa.'}
            </Text>
          </View>

          <View style={styles.recoveryCodeCard}>
            <Text style={styles.recoveryCodeCaption}>KODE PEMULIHAN 8 KARAKTER</Text>
            <Text
              style={[styles.recoveryCodeText, tabularNumsStyle]}
              selectable
              testID="generated-recovery-code"
            >
              {generatedRecoveryCode}
            </Text>
          </View>

          <Button
            title="Saya Sudah Mencatat"
            variant="primary"
            onPress={() => {
              setRecoveryModalOpen(false);
              setGeneratedRecoveryCode('');
            }}
            fullWidth
            testID="ack-recovery-code-btn"
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: 2,
  },
  body: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  screenTitle: {
    ...typography.h1,
    color: colors.card,
  },
  screenSubtitle: {
    ...typography.caption,
    color: colors.primarySoft,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  logoPreview: {
    width: 68,
    height: 68,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
  },
  logoPlaceholder: {
    width: 68,
    height: 68,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoActions: {
    flex: 1,
    gap: spacing.sm,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.xs,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: {
    flex: 1,
  },
  menuTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  menuSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 48,
  },
  toggleTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  toggleSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  ppnRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  ppnApplyBtn: {
    marginBottom: 2,
  },
  licenseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  licenseSub: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  licenseBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
  },
  licenseActive: {
    backgroundColor: colors.successSoft,
    borderColor: colors.success,
  },
  licenseTrial: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.accentDark,
  },
  licenseBadgeText: {
    ...typography.caption,
  },
  trialInfo: {
    ...typography.body,
    color: colors.textSecondary,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalHint: {
    ...typography.body,
    color: colors.textSecondary,
  },
  pinActionsGroup: {
    gap: spacing.sm,
  },
  recoveryWarnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  recoveryWarnText: {
    ...typography.caption,
    color: colors.warningText,
    flex: 1,
  },
  recoveryCodeCard: {
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  recoveryCodeCaption: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  recoveryCodeText: {
    ...typography.display,
    color: colors.primaryDark,
    letterSpacing: 2,
  },
  inlineErrorBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  inlineErrorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
