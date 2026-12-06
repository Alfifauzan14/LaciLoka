import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radius, spacing, typography } from '../../constants/theme';
import {
  commitProductImport,
  exportProductImportTemplate,
  parseProductImportBytes,
  pickProductImportFile,
  type ImportPreviewResult,
} from '../../services/productImportService';
import { useFeedbackStore } from '../../store/useFeedbackStore';
import { formatRupiah } from '../../utils/currency';
import { Button } from '../common/Button';

export interface ProductImportModalProps {
  visible: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function ProductImportModal({ visible, onClose, onImported }: ProductImportModalProps) {
  const showToast = useFeedbackStore((s) => s.showToast);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [busy, setBusy] = useState(false);

  const handleClose = () => {
    if (busy) return;
    setPreview(null);
    onClose();
  };

  const handleDownloadTemplate = async (format: 'xlsx' | 'csv') => {
    setBusy(true);
    try {
      await exportProductImportTemplate(format);
      showToast(
        'success',
        'Template Siap',
        `Template ${format.toUpperCase()} berhasil dibuat.`
      );
    } catch {
      showToast('error', 'Gagal Mengunduh', 'Tidak dapat membuat file template.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickFile = async () => {
    setBusy(true);
    try {
      const picked = await pickProductImportFile();
      if (!picked) return;
      const parsed = parseProductImportBytes(picked.bytes, picked.name);
      if (parsed.totalRows === 0) {
        showToast('warning', 'File Kosong', 'Tidak ada baris produk yang terbaca dari file.');
        return;
      }
      setPreview(parsed);
    } catch {
      showToast(
        'error',
        'Gagal Membaca File',
        'Pastikan file berformat .xlsx atau .csv yang valid.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = () => {
    if (!preview || preview.validRows.length === 0) return;
    setBusy(true);
    try {
      const res = commitProductImport(preview.validRows);
      showToast(
        'success',
        'Impor Berhasil',
        `${res.importedCount} produk ditambahkan${
          res.createdCategories > 0 ? ` (${res.createdCategories} kategori baru)` : ''
        }.`
      );
      setPreview(null);
      onImported();
      onClose();
    } catch {
      showToast(
        'error',
        'Gagal Mengimpor',
        'Terjadi kesalahan saat menyimpan produk. Tidak ada data yang tersimpan sebagian.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <View style={styles.card} testID="product-import-modal">
          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>Impor Produk Excel / CSV</Text>
              <Text style={styles.subtitle}>
                Tambah banyak produk sekaligus tanpa input satu per satu.
              </Text>
            </View>
            <Pressable
              onPress={handleClose}
              style={styles.closeBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Tutup"
              testID="close-import-modal-btn"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          {!preview ? (
            <View style={styles.body}>
              <Text style={styles.sectionLabel}>1. Unduh Template (Opsional)</Text>
              <Text style={styles.helperText}>
                Kolom: nama, kategori, satuan, harga_beli, harga_jual, stok, stok_minimal, barcode.
              </Text>
              <View style={styles.templateRow}>
                <Pressable
                  onPress={() => void handleDownloadTemplate('xlsx')}
                  disabled={busy}
                  style={({ pressed }) => [styles.templateBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  testID="download-template-xlsx-btn"
                >
                  <Ionicons name="document-outline" size={18} color={colors.primary} />
                  <Text style={styles.templateBtnText}>Template .xlsx</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDownloadTemplate('csv')}
                  disabled={busy}
                  style={({ pressed }) => [styles.templateBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                  testID="download-template-csv-btn"
                >
                  <Ionicons name="list-outline" size={18} color={colors.primary} />
                  <Text style={styles.templateBtnText}>Template .csv</Text>
                </Pressable>
              </View>

              <Text style={[styles.sectionLabel, styles.stepTwoLabel]}>
                2. Pilih File untuk Pratinjau
              </Text>
              <Button
                title="Pilih File Excel / CSV"
                onPress={() => void handlePickFile()}
                loading={busy}
                fullWidth
                leftIcon={<Ionicons name="cloud-upload-outline" size={18} color={colors.card} />}
                testID="pick-import-file-btn"
              />
            </View>
          ) : (
            <View style={styles.body}>
              <Text style={styles.fileName} numberOfLines={1}>
                File: {preview.fileName}
              </Text>
              <View style={styles.summaryRow}>
                <Text style={[styles.summaryItem, styles.summaryValid]}>
                  Siap diimpor: {preview.validRows.length}
                </Text>
                {preview.errorRows.length > 0 ? (
                  <Text style={[styles.summaryItem, styles.summaryError]}>
                    Dilewati: {preview.errorRows.length}
                  </Text>
                ) : null}
                {preview.newCategories.length > 0 ? (
                  <Text style={[styles.summaryItem, styles.summaryInfo]}>
                    Kategori baru: {preview.newCategories.length}
                  </Text>
                ) : null}
              </View>

              <ScrollView style={styles.previewList} nestedScrollEnabled>
                {preview.errorRows.map((err) => (
                  <View key={`err-${err.rowNumber}`} style={styles.previewRow}>
                    <Text style={styles.errorRowTitle} numberOfLines={1}>
                      Baris {err.rowNumber}: {err.name}
                    </Text>
                    <Text style={styles.errorRowReason}>{err.reason}</Text>
                  </View>
                ))}
                {preview.validRows.slice(0, 50).map((item) => (
                  <View key={`ok-${item.rowNumber}`} style={styles.previewRow}>
                    <View style={styles.validRowTop}>
                      <Text style={styles.validRowName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.validRowPrice}>{formatRupiah(item.sellPrice)}</Text>
                    </View>
                    <Text style={styles.validRowMeta} numberOfLines={1}>
                      {(item.categoryName || 'Tanpa Kategori') +
                        ` · Stok ${item.stockQty} ${item.unitType}`}
                    </Text>
                  </View>
                ))}
                {preview.validRows.length > 50 ? (
                  <Text style={styles.moreHint}>
                    +{preview.validRows.length - 50} produk valid lainnya siap disimpan.
                  </Text>
                ) : null}
              </ScrollView>

              <View style={styles.footerActions}>
                <Button
                  title="Ganti File"
                  variant="secondary"
                  onPress={() => setPreview(null)}
                  disabled={busy}
                />
                <View style={styles.primaryActionWrap}>
                  <Button
                    title={`Impor ${preview.validRows.length} Produk`}
                    onPress={handleCommit}
                    disabled={busy || preview.validRows.length === 0}
                    loading={busy}
                    fullWidth
                    testID="confirm-import-btn"
                  />
                </View>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTextWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionLabel: {
    ...typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  stepTwoLabel: {
    marginTop: spacing.sm,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  templateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  templateBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.sm,
  },
  templateBtnText: {
    ...typography.body,
    fontWeight: '600',
    color: colors.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  fileName: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  summaryItem: {
    ...typography.caption,
    fontWeight: '700',
  },
  summaryValid: {
    color: colors.success,
  },
  summaryError: {
    color: colors.danger,
  },
  summaryInfo: {
    color: colors.primary,
  },
  previewList: {
    maxHeight: 260,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  previewRow: {
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  validRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  validRowName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  validRowPrice: {
    ...typography.body,
    fontWeight: '700',
    color: colors.primary,
  },
  validRowMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  errorRowTitle: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.danger,
  },
  errorRowReason: {
    ...typography.caption,
    color: colors.danger,
    marginTop: 2,
  },
  moreHint: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.sm,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  primaryActionWrap: {
    flex: 1,
  },
});
