import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  NativeModules,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  colors,
  radius,
  spacing,
  touchTarget,
  typography,
} from '../../constants/theme';
import { isValidBarcode, normalizeBarcode } from '../../services/barcodeService';

export interface BarcodeScannerModalProps {
  visible: boolean;
  onScanned?: (barcode: string) => void;
  onBarcodeScanned?: (barcode: string) => void;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

interface NativeBarcodeScanResult {
  status: 'scanned' | 'manual' | 'cancelled';
  value?: string;
}

interface NativeBarcodeScannerModule {
  scanBarcode: () => Promise<NativeBarcodeScanResult>;
}

function getNativeBarcodeScanner(): NativeBarcodeScannerModule | null {
  if (Platform.OS !== 'android') return null;
  const mod = NativeModules.LaciLokaBarcodeScanner as Partial<NativeBarcodeScannerModule> | undefined;
  if (mod && typeof mod.scanBarcode === 'function') {
    return mod as NativeBarcodeScannerModule;
  }
  return null;
}

async function ensureCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const alreadyGranted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.CAMERA
    );
    if (alreadyGranted) return true;

    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Izin Kamera LaciLoka',
        message:
          'LaciLoka memerlukan akses kamera untuk memindai barcode produk secara offline.',
        buttonPositive: 'Izinkan',
        buttonNegative: 'Batal',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  visible,
  onScanned,
  onBarcodeScanned,
  onClose,
  title = 'Scan Barcode Produk',
  subtitle,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const callbacksRef = useRef({ onScanned, onBarcodeScanned, onClose });
  callbacksRef.current = { onScanned, onBarcodeScanned, onClose };

  const activeSessionRef = useRef(0);
  const hasNativeAndroidScanner = Platform.OS === 'android' && getNativeBarcodeScanner() !== null;

  const emitScanned = useCallback((code: string) => {
    const { onScanned: primaryCb, onBarcodeScanned: secondaryCb, onClose: closeCb } =
      callbacksRef.current;
    const callback = primaryCb ?? secondaryCb;
    callback?.(code);
    closeCb();
  }, []);

  const launchNativeScanner = useCallback(async () => {
    const nativeScanner = getNativeBarcodeScanner();
    if (!nativeScanner) {
      setManualMode(true);
      return;
    }

    const sessionId = ++activeSessionRef.current;
    setManualMode(false);
    setFallbackNotice(null);

    const hasPermission = await ensureCameraPermission();
    if (activeSessionRef.current !== sessionId) return;

    if (!hasPermission) {
      setFallbackNotice(
        'Izin kamera belum diberikan. Anda tetap dapat memasukkan kode barcode secara manual di bawah ini.'
      );
      setManualMode(true);
      return;
    }

    try {
      const result = await nativeScanner.scanBarcode();
      if (activeSessionRef.current !== sessionId) return;

      if (result?.status === 'scanned' && typeof result.value === 'string') {
        const cleaned = normalizeBarcode(result.value);
        if (isValidBarcode(cleaned)) {
          emitScanned(cleaned);
          return;
        }
        callbacksRef.current.onClose();
        return;
      }

      if (result?.status === 'manual') {
        setFallbackNotice(null);
        setManualMode(true);
        return;
      }

      callbacksRef.current.onClose();
    } catch {
      if (activeSessionRef.current !== sessionId) return;
      setFallbackNotice(
        'Pemindai kamera tidak dapat dibuka saat ini. Silakan masukkan kode barcode secara manual di bawah ini.'
      );
      setManualMode(true);
    }
  }, [emitScanned]);

  useEffect(() => {
    if (!visible) {
      activeSessionRef.current += 1;
      setManualMode(false);
      setManualCode('');
      setFallbackNotice(null);
      return;
    }

    setManualCode('');
    setFallbackNotice(null);

    if (Platform.OS === 'android' && getNativeBarcodeScanner() !== null) {
      void launchNativeScanner();
    } else {
      setManualMode(true);
    }
  }, [visible, launchNativeScanner]);

  const handleManualSubmit = () => {
    const cleaned = normalizeBarcode(manualCode);
    if (!isValidBarcode(cleaned)) return;
    emitScanned(cleaned);
  };

  const manualValid = isValidBarcode(manualCode);

  if (!visible || !manualMode) {
    return null;
  }

  return (
    <Modal
      visible={visible && manualMode}
      transparent
      animationType="fade"
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.container}>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.header}>
              <View style={styles.headerTextWrap}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Tutup pemindai barcode"
                style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              >
                <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.manualInfoBox}>
              <View style={styles.iconBadge} accessible={false}>
                <MaterialCommunityIcons
                  name="barcode-scan"
                  size={32}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.fallbackTitle}>
                {Platform.OS === 'web'
                  ? 'Mode Pratinjau Web / Input Manual'
                  : 'Input Manual Barcode'}
              </Text>
              <Text style={styles.fallbackDesc}>
                {fallbackNotice ??
                  (Platform.OS === 'web'
                    ? 'Kamera native aktif di perangkat Android. Masukkan kode barcode secara manual di bawah ini.'
                    : 'Ketik atau tempel nomor barcode produk di bawah ini, atau gunakan scanner Bluetooth/USB.')}
              </Text>

              {hasNativeAndroidScanner ? (
                <Pressable
                  onPress={() => void launchNativeScanner()}
                  accessibilityRole="button"
                  accessibilityLabel="Buka Pemindai Kamera"
                  style={({ pressed }) => [styles.retryCamBtn, pressed && styles.retryCamBtnPressed]}
                >
                  <MaterialCommunityIcons name="barcode-scan" size={18} color={colors.card} />
                  <Text style={styles.retryCamBtnText}>Buka Kamera Lagi</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.manualRow}>
              <TextInput
                value={manualCode}
                onChangeText={setManualCode}
                onSubmitEditing={handleManualSubmit}
                placeholder="Ketik atau tempel nomor barcode..."
                placeholderTextColor={colors.textSecondary}
                returnKeyType="search"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.manualInput}
              />
              <Pressable
                onPress={handleManualSubmit}
                disabled={!manualValid}
                accessibilityRole="button"
                accessibilityLabel="Cari Barcode"
                style={({ pressed }) => [
                  styles.manualBtn,
                  !manualValid && styles.manualBtnDisabled,
                  pressed && manualValid && styles.manualBtnPressed,
                ]}
              >
                <Text
                  style={[
                    styles.manualBtnText,
                    !manualValid && styles.manualBtnTextDisabled,
                  ]}
                >
                  Cari
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlayDark,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  container: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  manualInfoBox: {
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.xs,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  fallbackTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  fallbackDesc: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryCamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    marginTop: spacing.xs,
  },
  retryCamBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  retryCamBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  manualRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  manualInput: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
  },
  manualBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualBtnDisabled: {
    backgroundColor: colors.disabledBg,
  },
  manualBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  manualBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  manualBtnTextDisabled: {
    color: colors.disabledText,
  },
});
