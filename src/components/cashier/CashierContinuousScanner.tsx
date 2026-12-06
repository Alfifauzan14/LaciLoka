import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  PermissionsAndroid,
  Platform,
  Pressable,
  requireNativeComponent,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';
import type { Product } from '../../types/models';

interface NativeScannerEvent {
  code: string;
}

interface NativeScannerViewProps extends ViewProps {
  active: boolean;
  torchEnabled: boolean;
  cooldownMs: number;
  onBarcodeScanned?: (event: NativeSyntheticEvent<NativeScannerEvent>) => void;
}

const NATIVE_VIEW_NAME = 'LaciLokaCameraScannerView';

const NativeCameraScannerView =
  Platform.OS === 'android' && UIManager.getViewManagerConfig(NATIVE_VIEW_NAME)
    ? requireNativeComponent<NativeScannerViewProps>(NATIVE_VIEW_NAME)
    : null;

export interface CashierContinuousScannerProps {
  products: Product[];
  scanNotice: string | null;
  paused?: boolean;
  onScanned: (barcode: string) => void;
  onClose: () => void;
}

export function CashierContinuousScanner({
  products,
  scanNotice,
  paused = false,
  onScanned,
  onClose,
}: CashierContinuousScannerProps) {
  const [hasPermission, setHasPermission] = useState(Platform.OS !== 'android');
  const [permissionChecked, setPermissionChecked] = useState(Platform.OS !== 'android');
  const [torchEnabled, setTorchEnabled] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let mounted = true;
    void (async () => {
      try {
        const already = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA);
        if (already) {
          if (mounted) {
            setHasPermission(true);
            setPermissionChecked(true);
          }
          return;
        }
        const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
          title: 'Izin Kamera LaciLoka',
          message:
            'LaciLoka memerlukan kamera untuk memindai barcode barang langsung ke keranjang.',
          buttonPositive: 'Izinkan',
          buttonNegative: 'Batal',
        });
        if (mounted) {
          setHasPermission(res === PermissionsAndroid.RESULTS.GRANTED);
          setPermissionChecked(true);
        }
      } catch {
        if (mounted) {
          setHasPermission(false);
          setPermissionChecked(true);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const barcodeProducts = products.filter((p) => Boolean(p.barcode)).slice(0, 8);

  return (
    <View style={styles.container} testID="cashier-continuous-scanner">
      <View style={styles.topBar}>
        <View style={styles.titleRow}>
          <MaterialCommunityIcons name="barcode-scan" size={22} color={colors.card} />
          <View style={styles.titleTextWrap}>
            <Text style={styles.title} numberOfLines={1}>
              Mode Scan Beruntun
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Arahkan barcode ke kamera — barang langsung masuk keranjang kanan
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          {NativeCameraScannerView && hasPermission ? (
            <Pressable
              onPress={() => setTorchEnabled((prev) => !prev)}
              style={({ pressed }) => [
                styles.torchBtn,
                torchEnabled && styles.torchBtnActive,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={torchEnabled ? 'Matikan Flash' : 'Nyalakan Flash'}
            >
              <MaterialCommunityIcons
                name={torchEnabled ? 'flashlight' : 'flashlight-off'}
                size={20}
                color={torchEnabled ? colors.primary : colors.card}
              />
            </Pressable>
          ) : null}

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Selesai Scan"
            testID="close-continuous-scanner-btn"
          >
            <MaterialCommunityIcons name="check-bold" size={18} color={colors.primary} />
            <Text style={styles.doneBtnText}>Selesai Scan</Text>
          </Pressable>
        </View>
      </View>

      {scanNotice ? (
        <View
          style={[
            styles.noticeBar,
            (scanNotice.startsWith('Barcode tidak') || scanNotice.startsWith('Gagal')) &&
              styles.noticeBarError,
          ]}
          testID="scanner-notice-banner"
        >
          <MaterialCommunityIcons
            name={
              scanNotice.startsWith('Barcode tidak') || scanNotice.startsWith('Gagal')
                ? 'alert-circle'
                : 'check-circle'
            }
            size={18}
            color={colors.card}
          />
          <Text style={styles.noticeText} numberOfLines={1}>
            {scanNotice}
          </Text>
        </View>
      ) : null}

      <View style={styles.cameraStage}>
        {NativeCameraScannerView && hasPermission ? (
          <>
            <NativeCameraScannerView
              style={StyleSheet.absoluteFill}
              active={!paused}
              torchEnabled={torchEnabled}
              cooldownMs={1000}
              onBarcodeScanned={(e) => {
                const code = e.nativeEvent?.code;
                if (code) onScanned(code);
              }}
            />
            <View style={styles.reticleOverlay} pointerEvents="none">
              <View style={styles.reticleBox}>
                <View style={styles.scanLine} />
              </View>
              <Text style={styles.reticleHint}>
                Scan barang berkali-kali atau tekan + di keranjang kanan
              </Text>
            </View>
          </>
        ) : Platform.OS === 'android' && permissionChecked && !hasPermission ? (
          <View style={styles.fallbackBox}>
            <MaterialCommunityIcons name="camera-off-outline" size={44} color={colors.card} />
            <Text style={styles.fallbackTitle}>Izin Kamera Belum Diberikan</Text>
            <Text style={styles.fallbackDesc}>
              Aktifkan izin kamera di pengaturan HP, lalu buka mode scan kembali.
            </Text>
          </View>
        ) : (
          <View style={styles.webPreviewBox}>
            <View style={styles.reticleBox}>
              <MaterialCommunityIcons name="camera-outline" size={32} color={colors.card} />
              <Text style={styles.webCameraLabel}>Pratinjau Kamera Landscape (Web)</Text>
            </View>
            <Text style={styles.webHint}>
              Di Android, kamera aktif otomatis. Untuk uji coba di web, klik produk ber-barcode di
              bawah ini berulang kali:
            </Text>
            {barcodeProducts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.webSimList}
              >
                {barcodeProducts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      if (p.barcode) onScanned(p.barcode);
                    }}
                    style={({ pressed }) => [styles.webSimChip, pressed && styles.pressed]}
                    testID={`web-sim-scan-${p.id}`}
                  >
                    <MaterialCommunityIcons name="barcode" size={16} color={colors.primary} />
                    <Text style={styles.webSimChipText} numberOfLines={1}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.webHint}>
                Belum ada produk yang memiliki barcode. Tambahkan barcode di menu Produk untuk uji
                simulasi scan.
              </Text>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1320',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing.sm,
  },
  titleTextWrap: {
    flex: 1,
  },
  title: {
    ...typography.bodyBold,
    color: colors.card,
  },
  subtitle: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.88)',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  torchBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchBtnActive: {
    backgroundColor: colors.card,
    borderColor: colors.card,
  },
  doneBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  doneBtnText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  pressed: {
    opacity: 0.85,
  },
  noticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.success,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  noticeBarError: {
    backgroundColor: colors.danger,
  },
  noticeText: {
    ...typography.bodyBold,
    color: colors.card,
    flex: 1,
  },
  cameraStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  reticleBox: {
    width: '72%',
    maxWidth: 360,
    height: 150,
    borderWidth: 2,
    borderColor: '#2DD4BF',
    borderRadius: radius.md,
    backgroundColor: 'rgba(13, 115, 119, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
  },
  scanLine: {
    width: '88%',
    height: 2,
    backgroundColor: '#2DD4BF',
  },
  reticleHint: {
    ...typography.caption,
    color: colors.card,
    marginTop: spacing.md,
    backgroundColor: 'rgba(11, 19, 32, 0.72)',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  fallbackBox: {
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  fallbackTitle: {
    ...typography.h2,
    color: colors.card,
    textAlign: 'center',
  },
  fallbackDesc: {
    ...typography.body,
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
    maxWidth: 320,
  },
  webPreviewBox: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },
  webCameraLabel: {
    ...typography.bodyBold,
    color: colors.card,
  },
  webHint: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.84)',
    textAlign: 'center',
    maxWidth: 400,
  },
  webSimList: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  webSimChip: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  webSimChipText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    maxWidth: 160,
  },
});
