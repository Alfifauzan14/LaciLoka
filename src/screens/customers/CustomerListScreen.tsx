import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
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
import { createCustomer, getCustomers } from '../../db/repositories/customerRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { showToast } from '../../store/useFeedbackStore';
import type { CustomerWithStats } from '../../types/models';
import { sanitizePhoneInput } from '../../utils/inputSanitizer';

type CustomerListNavProp = NativeStackNavigationProp<RootStackParamList, 'CustomerList'>;

export default function CustomerListScreen(): React.JSX.Element {
  const navigation = useNavigation<CustomerListNavProp>();
  const [customers, setCustomers] = useState<CustomerWithStats[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(() => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = getCustomers(search.trim() || undefined);
      setCustomers(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data pelanggan.';
      setErrorMsg(msg);
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      loadCustomers();
    }, [loadCustomers])
  );

  const handleOpenCreateModal = () => {
    setName('');
    setPhone('');
    setNotes('');
    setNameError(null);
    setPhoneError(null);
    setModalVisible(true);
  };

  const handleCreate = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      const msg = 'Nama pelanggan wajib diisi.';
      setNameError(msg);
      showToast('error', 'Periksa Data Pelanggan', msg);
      return;
    }
    setSaving(true);
    setNameError(null);
    setPhoneError(null);
    try {
      createCustomer({
        name: trimmedName,
        phone: phone.trim() || null,
        notes: notes.trim() || null,
      });
      setModalVisible(false);
      setName('');
      setPhone('');
      setNotes('');
      loadCustomers();
      showToast('success', 'Pelanggan Ditambahkan', `"${trimmedName}" berhasil ditambahkan.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tidak dapat menyimpan data pelanggan.';
      if (msg.toLowerCase().includes('nomor')) {
        setPhoneError(msg);
      } else {
        setNameError(msg);
      }
      showToast('error', 'Gagal Menyimpan Pelanggan', msg);
    } finally {
      setSaving(false);
    }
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
          Data Pelanggan
        </Text>
        <Pressable
          onPress={handleOpenCreateModal}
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
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Cari nama atau nomor WA/HP..."
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Cari pelanggan"
            style={styles.searchInput}
          />
          {search.length > 0 && (
            <Pressable
              onPress={() => setSearch('')}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Hapus pencarian"
            >
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {errorMsg ? (
          <View style={styles.errorBanner}>
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle-outline" size={20} color={colors.dangerText} />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
            <Button title="Coba Lagi" variant="outline" onPress={loadCustomers} />
          </View>
        ) : null}

        {loading && customers.length === 0 ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Memuat data pelanggan...</Text>
          </View>
        ) : (
          <FlatList
            data={customers}
            keyExtractor={(item) => String(item.id)}
            refreshing={loading}
            onRefresh={loadCustomers}
            contentContainerStyle={
              customers.length === 0 ? styles.emptyContainer : styles.listContent
            }
            ListEmptyComponent={
              <EmptyState
                title={search.trim() ? 'Pelanggan Tidak Ditemukan' : 'Belum Ada Pelanggan'}
                description={
                  search.trim()
                    ? 'Coba ubah nama atau nomor WA/HP yang Anda cari.'
                    : 'Catat pelanggan tetap agar mudah mengirim struk WhatsApp dan melihat riwayat belanja.'
                }
                actionLabel={search.trim() ? 'Reset Pencarian' : '+ Tambah Pelanggan'}
                onAction={() => {
                  if (search.trim()) {
                    setSearch('');
                  } else {
                    handleOpenCreateModal();
                  }
                }}
              />
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() =>
                  navigation.navigate('CustomerDetail', { customerId: item.id })
                }
                style={({ pressed }) => [pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Lihat detail pelanggan ${item.name}`}
              >
                <Card style={styles.card}>
                  <View style={styles.row}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {item.name.trim().charAt(0).toUpperCase() || 'P'}
                      </Text>
                    </View>
                    <View style={styles.info}>
                      <Text style={styles.name}>{item.name}</Text>
                      <Text style={styles.phone}>
                        {item.phone || 'Belum ada nomor WA/HP'}
                      </Text>
                      {item.notes ? (
                        <Text style={styles.notes} numberOfLines={1}>
                          {item.notes}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={colors.textSecondary}
                    />
                  </View>
                </Card>
              </Pressable>
            )}
          />
        )}
      </View>

      <Modal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title="Tambah Pelanggan"
      >
        <View style={styles.modalBody}>
          <Input
            label="Nama Pelanggan *"
            value={name}
            onChangeText={(val) => {
              setName(val);
              if (nameError) setNameError(null);
            }}
            placeholder="Contoh: Ibu Sari"
            error={nameError}
          />
          <Input
            label="Nomor WA / HP"
            value={phone}
            onChangeText={(val) => {
              setPhone(sanitizePhoneInput(val));
              if (phoneError) setPhoneError(null);
            }}
            keyboardType="phone-pad"
            placeholder="Contoh: 081234567890"
            error={phoneError}
          />
          <Input
            label="Catatan (Opsional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Contoh: Pelanggan langganan kopi"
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
              onPress={handleCreate}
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight,
  },
  clearBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.md,
  },
  errorBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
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
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
  },
  emptyContainer: {
    flexGrow: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  card: {
    padding: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...typography.h2,
    color: colors.primary,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  phone: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  notes: {
    ...typography.caption,
    color: colors.textSecondary,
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
