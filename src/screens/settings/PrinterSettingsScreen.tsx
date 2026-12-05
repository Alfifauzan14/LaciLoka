import React, { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, EmptyState } from '../../components/common';
import { colors, headerControl, radius, spacing, typography } from '../../constants/theme';
import {
  scanBluetoothPrinters,
  testPrint,
  type BluetoothDeviceInfo,
} from '../../services/printerService';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';

export default function PrinterSettingsScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const settings = useSettingsStore((s) => s.settings);
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const [scanning, setScanning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [devices, setDevices] = useState<BluetoothDeviceInfo[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings])
  );

  const handleScan = async () => {
    setScanning(true);
    try {
      const list = await scanBluetoothPrinters();
      const validDevices = list.filter((d) => d.inner_mac_address.length > 0);
      setDevices(validDevices);
      setHasScanned(true);
      if (validDevices.length === 0) {
        showToast(
          'warning',
          'Printer Tidak Ditemukan',
          'Tidak ditemukan printer thermal terpasang. Perangkat audio/TWS otomatis disembunyikan. Pastikan printer sudah dipasangkan di Pengaturan Bluetooth Android.'
        );
      } else {
        showToast(
          'success',
          'Pemindaian Selesai',
          `Ditemukan ${validDevices.length} printer thermal terpasang.`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memindai Bluetooth. Pastikan Bluetooth aktif dan izin lokasi diberikan.';
      showToast('error', 'Gagal Scan Bluetooth', msg);
    } finally {
      setScanning(false);
    }
  };

  const handleSelectPrinter = (device: BluetoothDeviceInfo) => {
    try {
      updateSettings({
        printer_mac: device.inner_mac_address,
        printer_name: device.device_name,
      });
      showToast('success', 'Printer Dipilih', `${device.device_name} siap digunakan.`);
    } catch {
      showToast('error', 'Gagal Menyimpan', 'Tidak dapat menyimpan pilihan printer.');
    }
  };

  const handleClearPrinter = () => {
    showConfirm({
      title: 'Hapus Printer Tersimpan',
      message:
        'Printer yang tersimpan akan dihapus dari pengaturan. Anda dapat memindai dan memilih printer lagi kapan saja.',
      confirmText: 'Hapus Printer',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => {
        try {
          updateSettings({
            printer_mac: null,
            printer_name: null,
          });
          showToast('success', 'Printer Dihapus', 'Printer tersimpan telah dibersihkan.');
        } catch {
          showToast('error', 'Gagal Menghapus', 'Tidak dapat menghapus printer tersimpan.');
        }
      },
    });
  };

  const handlePaperSize = (size: 58 | 80) => {
    updateSettings({ paper_size: size });
    showToast(
      'success',
      'Ukuran Kertas Diperbarui',
      `Ukuran kertas thermal diatur ke ${size}mm.`
    );
  };

  const handleTestPrint = async () => {
    if (!settings) return;
    setTesting(true);
    try {
      const res = await testPrint(settings);
      showToast(
        res.ok ? 'success' : 'error',
        res.ok ? 'Tes Cetak Berhasil' : 'Gagal Tes Cetak',
        res.message
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Printer belum terhubung. Cek Bluetooth atau pilih printer terlebih dahulu.';
      showToast('error', 'Gagal Tes Cetak', msg);
    } finally {
      setTesting(false);
    }
  };

  const selectedPaper = settings?.paper_size ?? 58;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={6}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={headerControl.iconSize} color={colors.card} />
        </Pressable>
        <Text style={styles.title}>Pengaturan Printer</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Printer Aktif</Text>
          <View style={styles.activeBox}>
            <Ionicons name="print" size={24} color={colors.primary} />
            <View style={styles.flex1}>
              <Text style={styles.printerName}>
                {settings?.printer_name || 'Belum ada printer dipilih'}
              </Text>
              <Text style={styles.printerMac}>
                {settings?.printer_mac || 'Silakan pindai perangkat Bluetooth di bawah'}
              </Text>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Ukuran Kertas Thermal</Text>
          <View style={styles.paperRow}>
            {([58, 80] as const).map((size) => {
              const active = selectedPaper === size;
              return (
                <Pressable
                  key={size}
                  onPress={() => handlePaperSize(size)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.paperBtn, active && styles.paperBtnActive]}
                >
                  <Text style={[styles.paperText, active && styles.paperTextActive]}>
                    {size}mm ({size === 58 ? '32 karakter' : '48 karakter'})
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            title="Tes Cetak Struk"
            variant="outline"
            onPress={() => void handleTestPrint()}
            loading={testing}
          />

          {settings?.printer_mac ? (
            <Button
              title="Hapus Printer Tersimpan"
              variant="danger"
              onPress={handleClearPrinter}
            />
          ) : null}
        </Card>

        <Card style={styles.card}>
          <View style={styles.scanHeader}>
            <Text style={styles.sectionTitle}>Perangkat Bluetooth</Text>
            <Button
              title={scanning ? 'Memindai...' : 'Scan Bluetooth'}
              onPress={() => void handleScan()}
              loading={scanning}
            />
          </View>

          {devices.length === 0 ? (
            <EmptyState
              title={
                hasScanned
                  ? 'Tidak Ditemukan Printer Thermal'
                  : 'Belum Ada Daftar Printer'
              }
              description={
                hasScanned
                  ? 'Tidak ditemukan printer thermal terpasang. Perangkat audio/TWS otomatis disembunyikan. Pastikan printer sudah dipasangkan di Pengaturan Bluetooth Android.'
                  : 'Tekan Scan Bluetooth untuk menampilkan printer thermal yang sudah dipasangkan di Pengaturan Bluetooth Android. Perangkat audio/TWS otomatis disembunyikan.'
              }
            />
          ) : (
            <View style={styles.deviceList}>
              {devices.map((d) => {
                const isSelected = settings?.printer_mac === d.inner_mac_address;
                return (
                  <Pressable
                    key={d.inner_mac_address}
                    onPress={() => handleSelectPrinter(d)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[styles.deviceRow, isSelected && styles.deviceRowSelected]}
                  >
                    <View style={styles.flex1}>
                      <Text style={styles.deviceName}>{d.device_name}</Text>
                      <Text style={styles.deviceMac}>{d.inner_mac_address}</Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={22} color={colors.successText} />
                    ) : (
                      <Text style={styles.selectLabel}>Pilih</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>
      </ScrollView>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
  },
  backBtn: {
    height: headerControl.height,
    minWidth: headerControl.minWidth,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    opacity: 0.85,
  },
  headerSpacer: {
    width: headerControl.minWidth,
    height: headerControl.height,
  },
  title: {
    ...typography.h2,
    color: colors.card,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  activeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.canvas,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  flex1: {
    flex: 1,
  },
  printerName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  printerMac: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  fieldLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  paperRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  paperBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  paperBtnActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  paperText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  paperTextActive: {
    color: colors.primary,
  },
  scanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  deviceList: {
    gap: spacing.sm,
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  deviceRowSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  deviceName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  deviceMac: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  selectLabel: {
    ...typography.bodyBold,
    color: colors.primary,
  },
});
