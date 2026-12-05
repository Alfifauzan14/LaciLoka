import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  CurrencyText,
  EmptyState,
  Input,
  Modal,
} from '../../components/common';
import {
  colors,
  headerControl,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import {
  deleteCustomer,
  getCustomerById,
  updateCustomer,
} from '../../db/repositories/customerRepo';
import { getTransactions } from '../../db/repositories/transactionRepo';
import type { RootStackParamList } from '../../navigation/RootNavigator';
import { showConfirm, showToast } from '../../store/useFeedbackStore';
import { useCartStore } from '../../store/useCartStore';
import type { CustomerWithStats, Transaction, TransactionStatus } from '../../types/models';
import { formatDateTimeWib } from '../../utils/date';
import { sanitizePhoneInput } from '../../utils/inputSanitizer';

type CustomerDetailNavProp = NativeStackNavigationProp<RootStackParamList, 'CustomerDetail'>;
type CustomerDetailRouteProp = RouteProp<RootStackParamList, 'CustomerDetail'>;

function getStatusBadgeConfig(status: TransactionStatus): {
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  switch (status) {
    case 'VOID':
      return {
        label: 'VOID',
        bg: colors.dangerSoft,
        border: colors.dangerBorder,
        text: colors.dangerText,
      };
    case 'OPEN':
      return {
        label: 'BELUM LUNAS',
        bg: colors.warningSoft,
        border: colors.accentDark,
        text: colors.warningText,
      };
    default:
      return {
        label: 'LUNAS',
        bg: colors.successSoft,
        border: colors.success,
        text: colors.successText,
      };
  }
}

export default function CustomerDetailScreen(): React.JSX.Element {
  const navigation = useNavigation<CustomerDetailNavProp>();
  const route = useRoute<CustomerDetailRouteProp>();
  const customerId = route.params?.customerId;

  const [customer, setCustomer] = useState<CustomerWithStats | null>(null);
  const [txCount, setTxCount] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editPhoneError, setEditPhoneError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDetail = useCallback(() => {
    if (!customerId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const cust = getCustomerById(customerId);
      const txs = getTransactions({ customerId });
      setCustomer(cust);
      setTxCount(cust?.tx_count ?? 0);
      setTotalSpent(cust?.total_spent ?? 0);
      setTransactions(txs);

      if (cust) {
        setEditName(cust.name);
        setEditPhone(cust.phone ?? '');
        setEditNotes(cust.notes ?? '');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat detail pelanggan.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useFocusEffect(
    useCallback(() => {
      loadDetail();
    }, [loadDetail])
  );

  const handleUpdate = () => {
    const trimmedName = editName.trim();
    if (!customerId || !trimmedName) {
      const msg = 'Nama pelanggan wajib diisi.';
      setEditError(msg);
      showToast('error', 'Periksa Data Pelanggan', msg);
      return;
    }
    setSaving(true);
    setEditError(null);
    setEditPhoneError(null);
    try {
      updateCustomer(customerId, {
        name: trimmedName,
        phone: editPhone.trim() || null,
        notes: editNotes.trim() || null,
      });
      setEditModalOpen(false);
      loadDetail();
      showToast('success', 'Perubahan Disimpan', `Data pelanggan "${trimmedName}" diperbarui.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Tidak dapat memperbarui data pelanggan.';
      if (msg.toLowerCase().includes('nomor')) {
        setEditPhoneError(msg);
      } else {
        setEditError(msg);
      }
      showToast('error', 'Gagal Menyimpan Pelanggan', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!customer) return;
    const customerName = customer.name;
    const idToDelete = customer.id;
    showConfirm({
      title: 'Hapus Pelanggan',
      message: `Yakin ingin menghapus "${customerName}"? Riwayat transaksi tetap aman tersimpan.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      destructive: true,
      onConfirm: () => {
        try {
          deleteCustomer(idToDelete);
          if (useCartStore.getState().selectedCustomer?.id === idToDelete) {
            useCartStore.getState().setCustomer(null);
          }
          showToast('success', 'Pelanggan Dihapus', `"${customerName}" berhasil dihapus.`);
          navigation.goBack();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Tidak dapat menghapus pelanggan.';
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
          style={({ pressed }) => [styles.headerActionPill, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
        >
          <Ionicons name="arrow-back" size={headerControl.iconSize} color={colors.card} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          Detail Pelanggan
        </Text>
        {customer ? (
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                setEditError(null);
                setEditPhoneError(null);
                setEditModalOpen(true);
              }}
              hitSlop={6}
              style={({ pressed }) => [styles.headerActionPill, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Ubah pelanggan"
            >
              <Ionicons
                name="create-outline"
                size={headerControl.iconSize}
                color={colors.card}
              />
            </Pressable>
            <Pressable
              onPress={handleDelete}
              hitSlop={6}
              style={({ pressed }) => [styles.headerActionPill, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Hapus pelanggan"
            >
              <Ionicons
                name="trash-outline"
                size={headerControl.iconSize}
                color={colors.dangerLight}
              />
            </Pressable>
          </View>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </View>

      <View style={styles.body}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Memuat detail pelanggan...</Text>
          </View>
        ) : errorMsg ? (
          <View style={styles.centerBox}>
            <Card style={styles.errorCard}>
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle-outline" size={20} color={colors.dangerText} />
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
              <Button title="Coba Lagi" variant="outline" onPress={loadDetail} />
            </Card>
          </View>
        ) : !customer ? (
          <View style={styles.centerBox}>
            <EmptyState
              title="Pelanggan Tidak Ditemukan"
              description="Data pelanggan mungkin sudah dihapus."
              actionLabel="Kembali"
              onAction={() => navigation.goBack()}
            />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <Card style={styles.profileCard}>
              <Text style={styles.customerName}>{customer.name}</Text>
              <View style={styles.infoLine}>
                <Ionicons name="call-outline" size={16} color={colors.textSecondary} />
                <Text style={styles.infoText}>
                  {customer.phone || 'Belum ada nomor WA/HP'}
                </Text>
              </View>
              {customer.notes ? (
                <View style={styles.infoLine}>
                  <Ionicons
                    name="document-text-outline"
                    size={16}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.infoText}>{customer.notes}</Text>
                </View>
              ) : null}
            </Card>

            <View style={styles.statsRow}>
              <Card style={styles.statCard}>
                <Text style={styles.statLabel}>Jumlah Transaksi</Text>
                <Text style={[styles.statValue, tabularNumsStyle]}>{txCount}</Text>
              </Card>
              <Card style={styles.statCard}>
                <Text style={styles.statLabel}>Total Belanja</Text>
                <CurrencyText amount={totalSpent} style={styles.statValuePrimary} />
              </Card>
            </View>

            <Text style={styles.sectionTitle}>Riwayat Transaksi</Text>
            {transactions.length === 0 ? (
              <EmptyState
                title="Belum Ada Transaksi"
                description="Transaksi yang memilih pelanggan ini akan tercatat di sini."
              />
            ) : (
              <View style={styles.txList}>
                {transactions.map((tx) => {
                  const badge = getStatusBadgeConfig(tx.status);
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() =>
                        navigation.navigate('TransactionDetail', { transactionId: tx.id })
                      }
                      style={({ pressed }) => [pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`Transaksi ${tx.receipt_no}, status ${badge.label}`}
                    >
                      <Card style={styles.txCard}>
                        <View style={styles.txRow}>
                          <View style={styles.flex1}>
                            <Text style={styles.txReceipt}>{tx.receipt_no}</Text>
                            <Text style={styles.txDate}>
                              {formatDateTimeWib(tx.created_at)}
                            </Text>
                          </View>
                          <View style={styles.txRight}>
                            <CurrencyText
                              amount={tx.total_amount}
                              style={[
                                styles.txAmount,
                                tx.status === 'VOID' && styles.txVoid,
                              ]}
                            />
                            <View
                              style={[
                                styles.statusBadge,
                                {
                                  backgroundColor: badge.bg,
                                  borderColor: badge.border,
                                },
                              ]}
                            >
                              <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                                {badge.label}
                              </Text>
                            </View>
                          </View>
                        </View>
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}
      </View>

      <Modal
        visible={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Ubah Pelanggan"
      >
        <View style={styles.modalBody}>
          <Input
            label="Nama Pelanggan *"
            value={editName}
            onChangeText={(val) => {
              setEditName(val);
              if (editError) setEditError(null);
            }}
            error={editError}
          />
          <Input
            label="Nomor WA / HP"
            value={editPhone}
            onChangeText={(val) => {
              setEditPhone(sanitizePhoneInput(val));
              if (editPhoneError) setEditPhoneError(null);
            }}
            keyboardType="phone-pad"
            error={editPhoneError}
          />
          <Input label="Catatan" value={editNotes} onChangeText={setEditNotes} />
          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={() => setEditModalOpen(false)}
              style={styles.flex1}
            />
            <Button
              title="Simpan"
              onPress={handleUpdate}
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
  headerSpacer: {
    width: headerControl.minWidth,
    height: headerControl.height,
  },
  headerActionPill: {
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorCard: {
    width: '100%',
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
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
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  profileCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  customerName: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  infoText: {
    ...typography.body,
    color: colors.textSecondary,
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  statCard: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.xs,
  },
  statLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statValue: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  statValuePrimary: {
    ...typography.h2,
    color: colors.primary,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  txList: {
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.85,
  },
  txCard: {
    padding: spacing.md,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  txReceipt: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  txDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  txRight: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  txAmount: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  txVoid: {
    color: colors.dangerText,
    textDecorationLine: 'line-through',
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  statusBadgeText: {
    ...typography.caption,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
