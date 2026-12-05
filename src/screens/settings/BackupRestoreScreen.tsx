import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Input, Modal } from '../../components/common';
import { colors, headerControl, radius, spacing, typography } from '../../constants/theme';
import {
  applyDatabaseBackup,
  exportDatabaseBackup,
  pickAndValidateBackupFile,
} from '../../services/backupService';
import { useCartStore } from '../../store/useCartStore';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useSettingsStore } from '../../store/useSettingsStore';

interface ValidatedBackupFile {
  fileUri: string;
  fileName: string;
}

export default function BackupRestoreScreen(): React.JSX.Element {
  const navigation = useNavigation();

  const [backingUp, setBackingUp] = useState(false);
  const [pickingBackup, setPickingBackup] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [lastBackupPath, setLastBackupPath] = useState<string | null>(null);

  const [selectedBackup, setSelectedBackup] = useState<ValidatedBackupFile | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      const res = await exportDatabaseBackup();
      if (res.filePath) {
        setLastBackupPath(res.filePath);
      }
      showToast(
        res.ok ? 'success' : 'error',
        res.ok ? 'Backup Berhasil' : 'Gagal Backup',
        res.message
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal membuat cadangan database.';
      showToast('error', 'Gagal Backup', msg);
    } finally {
      setBackingUp(false);
    }
  };

  const handlePickAndValidateBackup = async () => {
    if (Platform.OS === 'web') {
      showToast(
        'info',
        'Khusus Perangkat Android',
        'Restore file SQLite (.db) hanya tersedia pada aplikasi Android.'
      );
      return;
    }

    setPickingBackup(true);
    try {
      const picked = await pickAndValidateBackupFile();
      if (picked.canceled) {
        return;
      }
      if (!picked.ok || !picked.fileUri || !picked.fileName) {
        showToast('error', 'File Backup Tidak Valid', picked.message);
        return;
      }

      const candidate: ValidatedBackupFile = {
        fileUri: picked.fileUri,
        fileName: picked.fileName,
      };
      setSelectedBackup(candidate);

      showConfirm({
        title: 'Konfirmasi Restore Database',
        message: `File "${candidate.fileName}" lolos validasi. Semua data produk, transaksi, dan pengaturan saat ini akan ditimpa. Lanjutkan ke konfirmasi akhir?`,
        confirmText: 'Lanjutkan',
        cancelText: 'Batal',
        destructive: true,
        onConfirm: () => {
          setConfirmText('');
          setConfirmError(null);
          setConfirmModalOpen(true);
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memilih file backup.';
      showToast('error', 'Gagal Memilih File', msg);
    } finally {
      setPickingBackup(false);
    }
  };

  const handleFinalRestore = async () => {
    if (!selectedBackup) return;

    if (confirmText.trim().toUpperCase() !== 'PULIHKAN') {
      const msg = 'Ketik kata PULIHKAN dengan benar untuk melanjutkan.';
      setConfirmError(msg);
      showToast('error', 'Konfirmasi Belum Sesuai', msg);
      return;
    }

    setConfirmError(null);
    setRestoring(true);
    try {
      const res = await applyDatabaseBackup(selectedBackup.fileUri);
      if (!res.ok) {
        showToast('error', 'Restore Gagal', res.message);
        return;
      }
      useSettingsStore.getState().loadSettings();
      useCartStore.getState().clearCart();
      setConfirmModalOpen(false);
      setSelectedBackup(null);
      setConfirmText('');
      showToast('success', 'Restore Berhasil', res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memulihkan database.';
      showToast('error', 'Gagal Restore', msg);
    } finally {
      setRestoring(false);
    }
  };

  const isConfirmPhraseReady = confirmText.trim().toUpperCase() === 'PULIHKAN';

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
        <Text style={styles.title}>Backup & Restore</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.content}>
        <Card style={styles.infoBanner}>
          <Ionicons name="shield-checkmark" size={22} color={colors.successText} />
          <Text style={styles.infoText}>
            Seluruh data tersimpan lokal di file laciloka.db. Buat cadangan berkala dan
            simpan ke Google Drive atau WhatsApp pribadi agar aman jika HP berganti.
          </Text>
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Ekspor Cadangan (Backup)</Text>
          <Text style={styles.desc}>
            Menyalin seluruh produk, pelanggan, riwayat transaksi, dan pengaturan toko ke
            folder Downloads/LaciLoka serta membuka menu Bagikan.
          </Text>
          {lastBackupPath && (
            <View style={styles.pathBox}>
              <Text style={styles.pathText} numberOfLines={2}>
                Terakhir disimpan: {lastBackupPath}
              </Text>
            </View>
          )}
          <Button
            title="Ekspor Cadangan Database"
            onPress={() => void handleBackup()}
            loading={backingUp}
          />
        </Card>

        <Card style={styles.card}>
          <Text style={styles.sectionTitle}>Pulihkan Data (Restore)</Text>
          <Text style={styles.desc}>
            Pilih file cadangan .db terlebih dahulu. Aplikasi akan memvalidasi header SQLite
            dan struktur 7 tabel utama sebelum meminta konfirmasi ganda.
          </Text>

          {selectedBackup ? (
            <View style={styles.validatedFileBox}>
              <View style={styles.validatedFileRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.successText} />
                <Text style={styles.validatedFileTitle}>File Tervalidasi</Text>
              </View>
              <Text style={styles.validatedFileName} numberOfLines={2}>
                {selectedBackup.fileName}
              </Text>
              <Button
                title="Lanjutkan Konfirmasi Pulihkan"
                variant="danger"
                onPress={() => {
                  setConfirmText('');
                  setConfirmError(null);
                  setConfirmModalOpen(true);
                }}
              />
            </View>
          ) : null}

          <Button
            title={
              selectedBackup
                ? 'Pilih File Backup Lain (.db)'
                : 'Pilih File & Validasi Backup'
            }
            variant={selectedBackup ? 'outline' : 'danger'}
            onPress={() => void handlePickAndValidateBackup()}
            loading={pickingBackup}
          />
        </Card>
      </ScrollView>

      <Modal
        visible={confirmModalOpen}
        onClose={() => {
          setConfirmError(null);
          setConfirmModalOpen(false);
        }}
        title="Konfirmasi Akhir Restore"
      >
        <View style={styles.modalBody}>
          {selectedBackup ? (
            <View style={styles.modalFileBadge}>
              <Ionicons name="document-outline" size={18} color={colors.primary} />
              <Text style={styles.modalFileText} numberOfLines={2}>
                {selectedBackup.fileName}
              </Text>
            </View>
          ) : null}

          <View style={styles.warnBox}>
            <Text style={styles.modalWarn}>
              Tindakan ini tidak dapat dibatalkan. Seluruh data saat ini akan diganti dengan
              isi file backup di atas. Ketik PULIHKAN untuk menimpa database.
            </Text>
          </View>

          <Input
            label="Ketik PULIHKAN"
            value={confirmText}
            onChangeText={(text) => {
              setConfirmText(text);
              if (confirmError) setConfirmError(null);
            }}
            placeholder="PULIHKAN"
            error={confirmError}
          />
          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={() => {
                setConfirmError(null);
                setConfirmModalOpen(false);
              }}
              style={styles.flex1}
            />
            <Button
              title="Pulihkan Database"
              variant="danger"
              onPress={() => void handleFinalRestore()}
              loading={restoring}
              disabled={!isConfirmPhraseReady}
              style={styles.flex1}
            />
          </View>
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
  title: {
    ...typography.h2,
    color: colors.card,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  infoBanner: {
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  infoText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  desc: {
    ...typography.body,
    color: colors.textSecondary,
  },
  pathBox: {
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  pathText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  validatedFileBox: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  validatedFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  validatedFileTitle: {
    ...typography.bodyBold,
    color: colors.successText,
  },
  validatedFileName: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalFileBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  modalFileText: {
    ...typography.bodyBold,
    color: colors.primary,
    flex: 1,
  },
  warnBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  modalWarn: {
    ...typography.body,
    color: colors.dangerText,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
});
