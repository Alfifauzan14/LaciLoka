import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, EmptyState, Input, Modal } from '../../components/common';
import {
  colors,
  fontFamilies,
  headerControl,
  radius,
  spacing,
  touchTarget,
  typography,
} from '../../constants/theme';
import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
} from '../../db/repositories/productRepo';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import type { Category } from '../../types/models';

export default function CategoryManagerScreen(): React.JSX.Element {
  const navigation = useNavigation();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = getCategories();
      setCategories(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat daftar kategori.';
      setErrorMsg(msg);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [loadCategories])
  );

  const openCreateModal = () => {
    setEditingCategory(null);
    setNameInput('');
    setInputError(null);
    setModalVisible(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);
    setNameInput(category.name);
    setInputError(null);
    setModalVisible(true);
  };

  const handleSave = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      const msg = 'Nama kategori wajib diisi.';
      setInputError(msg);
      showToast('error', 'Periksa Data Kategori', msg);
      return;
    }

    setSaving(true);
    setInputError(null);
    try {
      if (editingCategory) {
        updateCategory(editingCategory.id, trimmed);
        showToast('success', 'Kategori Diperbarui', `Kategori "${trimmed}" berhasil diperbarui.`);
      } else {
        createCategory(trimmed);
        showToast('success', 'Kategori Ditambahkan', `Kategori "${trimmed}" berhasil ditambahkan.`);
      }
      setModalVisible(false);
      loadCategories();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tidak dapat menyimpan kategori.';
      setInputError(msg);
      showToast('error', 'Gagal Menyimpan Kategori', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (category: Category) => {
    showConfirm({
      title: 'Hapus Kategori',
      message: `Hapus kategori "${category.name}"? Produk dalam kategori ini akan menjadi Tanpa Kategori.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => {
        try {
          deleteCategory(category.id);
          loadCategories();
          showToast('success', 'Kategori Dihapus', `Kategori "${category.name}" berhasil dihapus.`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Tidak dapat menghapus kategori.';
          showToast('error', 'Gagal Menghapus', msg);
        }
      },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={6}
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={headerControl.iconSize} color={colors.card} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          Kelola Kategori
        </Text>
        <Pressable
          onPress={openCreateModal}
          hitSlop={6}
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="+ Tambah"
        >
          <Ionicons name="add" size={headerControl.iconSize} color={colors.card} />
          <Text style={styles.addBtnText}>Tambah</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {errorMsg ? (
          <View style={styles.errorBanner}>
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle-outline" size={20} color={colors.dangerText} />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
            <Button title="Coba Lagi" variant="outline" onPress={loadCategories} />
          </View>
        ) : null}

        {loading && categories.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Memuat daftar kategori...</Text>
          </View>
        ) : (
          <FlatList
            data={categories}
            keyExtractor={(item) => String(item.id)}
            refreshing={loading}
            onRefresh={loadCategories}
            contentContainerStyle={
              categories.length === 0 ? styles.emptyContainer : styles.listContent
            }
            ListEmptyComponent={
              <EmptyState
                title="Belum Ada Kategori"
                description="Buat kategori seperti Makanan, Minuman, atau Sembako agar produk mudah dicari."
                actionLabel="+ Tambah Kategori"
                onAction={openCreateModal}
              />
            }
            renderItem={({ item }) => (
              <Card style={styles.card}>
                <View style={styles.row}>
                  <Text style={styles.categoryName}>{item.name}</Text>
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => openEditModal(item)}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Ubah ${item.name}`}
                    >
                      <Ionicons name="create-outline" size={20} color={colors.primary} />
                    </Pressable>
                    <Pressable
                      onPress={() => handleDelete(item)}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Hapus ${item.name}`}
                    >
                      <Ionicons name="trash-outline" size={20} color={colors.danger} />
                    </Pressable>
                  </View>
                </View>
              </Card>
            )}
          />
        )}
      </View>

      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editingCategory ? 'Ubah Kategori' : 'Tambah Kategori'}
      >
        <View style={styles.modalBody}>
          <Input
            label="Nama Kategori"
            value={nameInput}
            onChangeText={(val) => {
              setNameInput(val);
              if (inputError) setInputError(null);
            }}
            placeholder="Contoh: Minuman Dingin"
            error={inputError}
          />
          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={() => setModalVisible(false)}
              style={styles.flex1}
            />
            <Button
              title="Simpan"
              onPress={handleSave}
              loading={saving}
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
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
    gap: spacing.sm,
  },
  backBtn: {
    width: headerControl.minWidth,
    height: headerControl.height,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...typography.h2,
    color: colors.card,
    flex: 1,
  },
  addBtn: {
    height: headerControl.height,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  addBtnText: {
    fontSize: headerControl.fontSize,
    fontFamily: fontFamilies.bold,
    fontWeight: '700',
    color: colors.card,
  },
  pressed: {
    opacity: 0.85,
  },
  errorBanner: {
    margin: spacing.lg,
    marginBottom: 0,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    gap: spacing.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorBannerText: {
    ...typography.body,
    color: colors.dangerText,
    flex: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  emptyContainer: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  card: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    gap: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
});
