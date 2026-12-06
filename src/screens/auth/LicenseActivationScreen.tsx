import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Input } from '../../components/common';
import { TRIAL_TX_LIMIT } from '../../constants/config';
import {
  colors,
  headerControl,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import { getTransactionCount } from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import {
  activateLicense,
  getOrCreateDeviceId,
  isTrialExpired,
} from '../../services/licenseService';
import { showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';

const logoIcon = require('../../assets/brand/logo_icon.webp');
const lokaWelcome = require('../../assets/brand/loka_welcome.webp');

type Props = NativeStackScreenProps<RootStackParamList, 'LicenseActivation'>;

export function LicenseActivationScreen({ navigation, route }: Props) {
  const fromSettings = route.params?.fromSettings ?? false;
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const settings = useSettingsStore((s) => s.settings);

  const [deviceId, setDeviceId] = useState<string>('');
  const [txCount, setTxCount] = useState<number>(0);
  const [activationCode, setActivationCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasNavigatedRef = useRef(false);

  const loadInfo = useCallback(() => {
    const id = getOrCreateDeviceId();
    loadSettings();
    const count = getTransactionCount();
    setDeviceId(id);
    setTxCount(count);
  }, [loadSettings]);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
        navTimerRef.current = null;
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const isActivated = settings?.license_status === 'ACTIVE';
  const trialExpired = settings ? isTrialExpired(settings, txCount) : false;
  const remainingTrialTx = Math.max(0, TRIAL_TX_LIMIT - txCount);
  const canDismiss = isActivated || !trialExpired;

  useEffect(() => {
    if (canDismiss) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [canDismiss]);

  const markCopiedFeedback = (msg: string) => {
    setCopied(true);
    setCopiedMsg(msg);
    showToast('success', 'Device ID Disalin', msg);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  const handleCopyDeviceId = async () => {
    if (!deviceId) return;
    setCopiedMsg(null);

    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(deviceId);
          markCopiedFeedback('Device ID berhasil disalin ke clipboard.');
          return;
        }
      } catch {
        // Fall through to execCommand fallback
      }
      try {
        if (typeof document !== 'undefined') {
          const textarea = document.createElement('textarea');
          textarea.value = deviceId;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          const ok = document.execCommand('copy');
          document.body.removeChild(textarea);
          if (ok) {
            markCopiedFeedback('Device ID berhasil disalin ke clipboard.');
            return;
          }
        }
      } catch {
        // Fall through to manual instruction
      }
      setCopiedMsg('Salin manual Device ID di atas.');
      showToast('info', 'Salin Manual', 'Salin manual Device ID di atas.');
      return;
    }

    try {
      await Share.share({
        message: deviceId,
        title: 'Device ID LaciLoka',
      });
      markCopiedFeedback('Device ID siap dibagikan.');
    } catch {
      const msg = 'Tekan lama pada Device ID di atas untuk menyalin manual.';
      setCopiedMsg(msg);
      showToast('info', 'Salin Manual', msg);
    }
  };

  const navigateNextAfterAuth = useCallback(() => {
    if (hasNavigatedRef.current) return;
    const latestSettings = useSettingsStore.getState().settings;
    const latestCount = getTransactionCount();
    const stillLocked =
      latestSettings !== null &&
      latestSettings.license_status !== 'ACTIVE' &&
      isTrialExpired(latestSettings, latestCount);

    if (stillLocked) return;

    hasNavigatedRef.current = true;
    if (fromSettings && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    if (latestSettings?.pin_enabled === 1 && latestSettings?.pin_hash) {
      navigation.replace('PinLock');
      return;
    }
    navigation.replace('MainTabs');
  }, [fromSettings, navigation]);

  const handleActivate = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmed = activationCode.trim();
    if (!trimmed) {
      const msg = 'Masukkan kode aktivasi terlebih dahulu.';
      setErrorMsg(msg);
      showToast('error', 'Kode Aktivasi Kosong', msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await activateLicense(trimmed);
      if (!result.ok) {
        setErrorMsg(result.message);
        showToast('error', 'Aktivasi Gagal', result.message);
        return;
      }
      loadInfo();
      setSuccessMsg(result.message);
      showToast('success', 'Lisensi Aktif', result.message);
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
      }
      navTimerRef.current = setTimeout(() => {
        navTimerRef.current = null;
        navigateNextAfterAuth();
      }, 600);
    } catch {
      const msg = 'Terjadi kesalahan saat memverifikasi kode aktivasi.';
      setErrorMsg(msg);
      showToast('error', 'Aktivasi Gagal', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, fromSettings && styles.safeAreaTeal]}
      edges={['top']}
      testID="license-screen"
    >
      {fromSettings ? (
        <View style={styles.topHeader} testID="screen-header">
          {canDismiss ? (
            <Pressable
              onPress={navigateNextAfterAuth}
              hitSlop={6}
              style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="Kembali"
            >
              <Ionicons name="arrow-back" size={headerControl.iconSize} color={colors.card} />
            </Pressable>
          ) : (
            <View style={styles.headerSpacer} />
          )}
          <Text style={styles.topHeaderTitle}>Aktivasi Lisensi</Text>
          <View style={styles.headerSpacer} />
        </View>
      ) : null}

      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={logoIcon}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="Logo LaciLoka"
            />
            <Text style={styles.brandName}>LaciLoka</Text>
          </View>
          <Image
            source={lokaWelcome}
            style={styles.mascot}
            resizeMode="contain"
            accessibilityLabel="Maskot Loka Sambutan"
          />
          <Text style={styles.title}>Aktivasi Lisensi LaciLoka</Text>
          <Text style={styles.subtitle}>
            Lisensi berlaku permanen per perangkat dan diverifikasi 100% offline.
          </Text>
        </View>

        <Card style={styles.statusCard}>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Status Saat Ini</Text>
            <View
              style={[
                styles.statusBadge,
                isActivated
                  ? styles.badgeSuccess
                  : trialExpired
                    ? styles.badgeDanger
                    : styles.badgeAccent,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isActivated
                    ? styles.badgeTextSuccess
                    : trialExpired
                      ? styles.badgeTextDanger
                      : styles.badgeTextAccent,
                ]}
              >
                {isActivated
                  ? 'Lisensi Aktif'
                  : trialExpired
                    ? 'Kuota Trial Habis'
                    : 'Mode Trial'}
              </Text>
            </View>
          </View>
          {!isActivated ? (
            <Text style={styles.trialInfo}>
              {trialExpired
                ? `Batas ${TRIAL_TX_LIMIT} transaksi percobaan telah tercapai. Masukkan kode aktivasi untuk melanjutkan.`
                : `Sisa transaksi percobaan: ${remainingTrialTx} dari ${TRIAL_TX_LIMIT} transaksi.`}
            </Text>
          ) : (
            <Text style={styles.trialInfo}>
              Seluruh fitur kasir dan laporan LaciLoka aktif tanpa batas transaksi.
            </Text>
          )}
        </Card>

        <Card style={styles.deviceCard}>
          <Text style={styles.sectionTitle}>Device ID Perangkat</Text>
          <Text style={styles.helperText}>
            Kirimkan Device ID ini ke tim LaciLoka untuk mendapatkan kode aktivasi.
          </Text>
          <View style={styles.deviceIdBox}>
            <Text style={styles.deviceIdText} selectable testID="device-id-text">
              {deviceId || 'Memuat...'}
            </Text>
          </View>
          <Button
            title={
              copied
                ? 'Tersalin!'
                : Platform.OS === 'web'
                  ? 'Salin Device ID'
                  : 'Salin / Bagikan Device ID'
            }
            onPress={() => void handleCopyDeviceId()}
            variant="secondary"
            leftIcon={
              <Ionicons
                name={copied ? 'checkmark-circle-outline' : 'copy-outline'}
                size={18}
                color={colors.primary}
              />
            }
            fullWidth
            testID="copy-device-id-btn"
          />
          {copiedMsg ? (
            <Text style={styles.copiedText} testID="device-id-copied-text">
              {copiedMsg}
            </Text>
          ) : null}
        </Card>

        {!isActivated ? (
          <Card style={styles.formCard}>
            <Input
              label="Kode Aktivasi"
              placeholder="Tempel kode aktivasi (LL2-...)"
              value={activationCode}
              onChangeText={(text) => {
                setActivationCode(text.toUpperCase().replace(/[^A-Z0-9-]/g, ''));
                setErrorMsg(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              error={errorMsg}
              testID="activation-code-input"
            />
            {successMsg ? (
              <Text style={styles.successText} testID="activation-success-text">
                {successMsg}
              </Text>
            ) : null}
            <Button
              title="Aktifkan Lisensi Offline"
              onPress={() => void handleActivate()}
              variant="primary"
              loading={isSubmitting}
              fullWidth
              style={styles.activateBtn}
              testID="activate-license-btn"
            />
          </Card>
        ) : null}

        {canDismiss ? (
          <Button
            title={
              fromSettings
                ? 'Kembali ke Pengaturan'
                : isActivated
                  ? 'Masuk ke Aplikasi'
                  : 'Lanjut Mode Trial'
            }
            onPress={navigateNextAfterAuth}
            variant="outline"
            fullWidth
            style={styles.continueBtn}
            testID="continue-trial-btn"
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  safeAreaTeal: {
    backgroundColor: colors.primary,
  },
  topHeader: {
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
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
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
  topHeaderTitle: {
    ...typography.h2,
    color: colors.card,
  },
  body: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  logo: {
    width: 44,
    height: 44,
  },
  brandName: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  mascot: {
    width: 112,
    height: 112,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  statusCard: {
    gap: spacing.sm,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
  },
  badgeSuccess: {
    backgroundColor: colors.successSoft,
  },
  badgeAccent: {
    backgroundColor: colors.warningSoft,
  },
  badgeDanger: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  statusBadgeText: {
    ...typography.caption,
  },
  badgeTextSuccess: {
    color: colors.successText,
  },
  badgeTextAccent: {
    color: colors.warningText,
  },
  badgeTextDanger: {
    color: colors.dangerText,
  },
  trialInfo: {
    ...typography.body,
    color: colors.textSecondary,
  },
  deviceCard: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  deviceIdBox: {
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginVertical: spacing.xs,
  },
  deviceIdText: {
    ...typography.h1,
    ...tabularNumsStyle,
    color: colors.textPrimary,
    letterSpacing: 1.5,
  },
  copiedText: {
    ...typography.caption,
    color: colors.successText,
    textAlign: 'center',
  },
  formCard: {
    gap: spacing.md,
  },
  successText: {
    ...typography.bodyBold,
    color: colors.successText,
  },
  activateBtn: {
    marginTop: spacing.xs,
  },
  continueBtn: {
    marginTop: spacing.xs,
  },
});
