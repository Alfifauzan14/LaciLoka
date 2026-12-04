import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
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

interface ScannedObjectLike {
  type?: string;
  value?: string;
}

interface VisionCameraV5Module {
  Camera: React.ComponentType<{
    style?: unknown;
    device: unknown;
    isActive: boolean;
    outputs?: unknown[];
    onError?: (error: Error) => void;
  }>;
  useCameraDevice: (position: 'back' | 'front') => unknown;
  useCameraPermission: () => {
    hasPermission: boolean;
    canRequestPermission?: boolean;
    requestPermission: () => Promise<boolean>;
  };
  useObjectOutput: (props: {
    types: string[];
    onObjectsScanned?: (objects: ScannedObjectLike[]) => void;
  }) => unknown;
  isScannedCode?: (obj: ScannedObjectLike) => boolean;
}

const BARCODE_OBJECT_TYPES: string[] = [
  'ean-13',
  'ean-8',
  'upc-e',
  'code-128',
  'code-39',
  'code-93',
  'codabar',
  'itf-14',
  'interleaved-2-of-5',
  'qr',
  'pdf-417',
  'aztec',
  'data-matrix',
];

function loadVisionCameraV5(): VisionCameraV5Module | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-vision-camera') as Partial<VisionCameraV5Module>;
    if (
      mod &&
      typeof mod.useCameraDevice === 'function' &&
      typeof mod.useCameraPermission === 'function' &&
      typeof mod.useObjectOutput === 'function' &&
      mod.Camera
    ) {
      return mod as VisionCameraV5Module;
    }
    return null;
  } catch {
    return null;
  }
}

interface CameraErrorBoundaryProps {
  children: React.ReactNode;
  fallback: React.ReactNode;
}

interface CameraErrorBoundaryState {
  hasError: boolean;
}

class CameraErrorBoundary extends React.Component<
  CameraErrorBoundaryProps,
  CameraErrorBoundaryState
> {
  constructor(props: CameraErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): CameraErrorBoundaryState {
    return { hasError: true };
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface NativeVisionCameraProps {
  visionCamera: VisionCameraV5Module;
  isActive: boolean;
  onScanned: (code: string) => void;
}

const NativeVisionCameraView: React.FC<NativeVisionCameraProps> = ({
  visionCamera,
  isActive,
  onScanned,
}) => {
  const hasScannedRef = useRef(false);
  const [permRequested, setPermRequested] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const { hasPermission, requestPermission } = visionCamera.useCameraPermission();
  const device = visionCamera.useCameraDevice('back');

  useEffect(() => {
    hasScannedRef.current = false;
    setCameraError(null);
  }, [isActive]);

  useEffect(() => {
    if (isActive && !hasPermission && !permRequested) {
      setPermRequested(true);
      void requestPermission().catch(() => {
        setCameraError('Tidak dapat meminta izin kamera.');
      });
    }
  }, [hasPermission, isActive, permRequested, requestPermission]);

  const objectOutput = visionCamera.useObjectOutput({
    types: BARCODE_OBJECT_TYPES,
    onObjectsScanned: (objects) => {
      if (hasScannedRef.current || !Array.isArray(objects)) return;
      for (const obj of objects) {
        const isCode =
          typeof visionCamera.isScannedCode === 'function'
            ? visionCamera.isScannedCode(obj)
            : typeof obj?.value === 'string';
        if (!isCode) continue;
        const raw = obj?.value;
        if (!raw) continue;
        const cleaned = normalizeBarcode(raw);
        if (isValidBarcode(cleaned)) {
          hasScannedRef.current = true;
          onScanned(cleaned);
          return;
        }
      }
    },
  });

  const outputs = useMemo(() => (objectOutput ? [objectOutput] : []), [objectOutput]);

  if (cameraError) {
    return (
      <View style={styles.cameraFallback}>
        <Text style={styles.fallbackTitle}>Kamera Tidak Dapat Dimuat</Text>
        <Text style={styles.fallbackDesc}>
          {cameraError} Silakan ketik kode barcode secara manual di bawah.
        </Text>
      </View>
    );
  }

  if (!hasPermission) {
    return (
      <View style={styles.cameraFallback}>
        <Text style={styles.fallbackTitle}>Izin Kamera Diperlukan</Text>
        <Text style={styles.fallbackDesc}>
          Izinkan akses kamera untuk memindai barcode produk, atau ketik kode di bawah.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          accessibilityRole="button"
          accessibilityLabel="Izinkan Kamera"
          style={({ pressed }) => [styles.permBtn, pressed && styles.permBtnPressed]}
        >
          <Text style={styles.permBtnText}>Izinkan Kamera</Text>
        </Pressable>
      </View>
    );
  }

  if (!device) {
    return (
      <View style={styles.cameraFallback}>
        <Text style={styles.fallbackTitle}>Kamera Tidak Tersedia</Text>
        <Text style={styles.fallbackDesc}>
          Gunakan input manual di bawah atau scanner Bluetooth/USB.
        </Text>
      </View>
    );
  }

  const CameraComponent = visionCamera.Camera;
  return (
    <View style={styles.cameraBox}>
      <CameraComponent
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={isActive}
        outputs={outputs}
        onError={(err) => {
          setCameraError(err?.message || 'Sesi kamera mengalami gangguan.');
        }}
      />
      <View style={styles.scanFrameOverlay} pointerEvents="none">
        <View style={styles.scanFrame} />
        <Text style={styles.scanHint}>Arahkan kamera ke barcode produk</Text>
      </View>
    </View>
  );
};

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  visible,
  onScanned,
  onBarcodeScanned,
  onClose,
  title = 'Scan Barcode Produk',
  subtitle,
}) => {
  const [manualCode, setManualCode] = useState('');
  const visionCamera = useMemo(() => loadVisionCameraV5(), []);

  useEffect(() => {
    if (visible) {
      setManualCode('');
    }
  }, [visible]);

  const emitScanned = (code: string) => {
    const callback = onScanned ?? onBarcodeScanned;
    callback?.(code);
    onClose();
  };

  const handleManualSubmit = () => {
    const cleaned = normalizeBarcode(manualCode);
    if (!isValidBarcode(cleaned)) return;
    emitScanned(cleaned);
  };

  const manualValid = isValidBarcode(manualCode);

  const manualFallbackView = (
    <View style={styles.webPreviewBox}>
      <Image
        source={require('../../assets/brand/loka_scanner.webp')}
        style={styles.mascot}
        resizeMode="contain"
      />
      <Text style={styles.fallbackTitle}>
        {Platform.OS === 'web' ? 'Mode Pratinjau Web / Input Manual' : 'Input Manual Barcode'}
      </Text>
      <Text style={styles.fallbackDesc}>
        {Platform.OS === 'web'
          ? 'Kamera native aktif di perangkat Android. Masukkan kode barcode secara manual di bawah ini.'
          : 'Kamera tidak tersedia saat ini. Masukkan kode barcode secara manual di bawah ini.'}
      </Text>
    </View>
  );

  return (
    <Modal
      visible={visible}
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

            {visible && Platform.OS !== 'web' && visionCamera ? (
              <CameraErrorBoundary fallback={manualFallbackView}>
                <NativeVisionCameraView
                  visionCamera={visionCamera}
                  isActive={visible}
                  onScanned={emitScanned}
                />
              </CameraErrorBoundary>
            ) : (
              manualFallbackView
            )}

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
  cameraBox: {
    height: 190,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.obsidian,
    position: 'relative',
  },
  scanFrameOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  scanFrame: {
    width: 220,
    height: 100,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radius.md,
  },
  scanHint: {
    ...typography.caption,
    color: colors.card,
    backgroundColor: colors.overlayDark,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  cameraFallback: {
    minHeight: 150,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.xs,
  },
  webPreviewBox: {
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.xs,
  },
  mascot: {
    width: 68,
    height: 68,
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
  permBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  permBtnPressed: {
    backgroundColor: colors.primaryDark,
  },
  permBtnText: {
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
