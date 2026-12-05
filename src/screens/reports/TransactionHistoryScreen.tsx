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
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  CurrencyText,
  EmptyState,
  HorizontalChipScroll,
} from '../../components/common';
import { colors, headerControl, radius, spacing, typography } from '../../constants/theme';
import { getTransactions } from '../../db/repositories/transactionRepo';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { Transaction, TransactionStatus } from '../../types/models';
import { formatDateTimeWib } from '../../utils/date';

type NavParams = Record<string, object | undefined>;

const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer',
};

function getStatusBadge(status: TransactionStatus): {
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  if (status === 'VOID') {
    return {
      label: 'VOID',
      bg: colors.dangerSoft,
      border: colors.dangerBorder,
      text: colors.dangerText,
    };
  }
  if (status === 'OPEN') {
    return {
      label: 'BELUM LUNAS',
      bg: colors.warningSoft,
      border: colors.accentDark,
      text: colors.warningText,
    };
  }
  return {
    label: 'LUNAS',
    bg: colors.successSoft,
    border: colors.success,
    text: colors.successText,
  };
}

export default function TransactionHistoryScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const enableRestoMode = useSettingsStore((s) => s.featureFlags.enableRestoMode);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TransactionStatus | 'ALL'>('ALL');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [hasOpenBills, setHasOpenBills] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [list, openSample] = await Promise.all([
        Promise.resolve(
          getTransactions({
            search: search.trim() || undefined,
            status: statusFilter === 'ALL' ? undefined : statusFilter,
          })
        ),
        Promise.resolve(getTransactions({ status: 'OPEN', limit: 1 })),
      ]);
      setTransactions(list);
      setHasOpenBills(openSample.length > 0);
    } catch {
      setErrorMessage('Gagal memuat riwayat nota. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory])
  );

  const showOpenFilter = enableRestoMode || hasOpenBills || statusFilter === 'OPEN';
  const filterOptions: Array<{ key: TransactionStatus | 'ALL'; label: string }> = [
    { key: 'ALL', label: 'Semua' },
    { key: 'PAID', label: 'Lunas' },
    ...(showOpenFilter ? [{ key: 'OPEN' as const, label: 'Belum Lunas' }] : []),
    { key: 'VOID', label: 'Void / Batal' },
  ];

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
          <Ionicons name="arrow-back" size={headerControl.iconSize + 2} color={colors.card} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          Riwayat Nota
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.body}>
        <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Cari nomor struk atau nama pelanggan..."
          placeholderTextColor={colors.textSecondary}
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

      <View style={styles.filterWrap}>
        <HorizontalChipScroll contentContainerStyle={styles.filterRow}>
          {filterOptions.map((item) => {
            const active = statusFilter === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setStatusFilter(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </HorizontalChipScroll>
      </View>

      {errorMessage ? (
        <View style={styles.errorWrap}>
          <Card style={styles.errorBanner}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Button
              title="Muat Ulang"
              variant="outline"
              onPress={() => void loadHistory()}
            />
          </Card>
        </View>
      ) : null}

      {loading && transactions.length === 0 ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loaderText}>Memuat riwayat nota...</Text>
        </View>
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => String(item.id)}
          refreshing={loading}
          onRefresh={() => void loadHistory()}
          contentContainerStyle={
            transactions.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <EmptyState
              title="Belum Ada Riwayat Nota"
              description="Transaksi yang sesuai filter pencarian akan muncul di sini."
            />
          }
          renderItem={({ item }) => {
            const badge = getStatusBadge(item.status);
            return (
              <Pressable
                onPress={() =>
                  navigation.navigate('TransactionDetail', { transactionId: item.id })
                }
                accessibilityRole="button"
                style={({ pressed }) => [styles.itemPressable, pressed && styles.pressed]}
              >
                <Card style={styles.card}>
                  <View style={styles.row}>
                    <View style={styles.left}>
                      <View style={styles.receiptRow}>
                        <Text style={styles.receiptNo}>{item.receipt_no}</Text>
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: badge.bg, borderColor: badge.border },
                          ]}
                        >
                          <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                            {badge.label}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.dateText}>{formatDateTimeWib(item.created_at)}</Text>
                      <Text style={styles.metaText}>
                        {PAYMENT_LABEL[item.payment_method] ?? item.payment_method}
                        {item.table_no ? ` • Meja ${item.table_no}` : ''}
                        {item.customer_name ? ` • ${item.customer_name}` : ''}
                      </Text>
                    </View>
                    <View style={styles.right}>
                      <CurrencyText
                        amount={item.total_amount}
                        style={[
                          styles.amountText,
                          item.status === 'VOID' && styles.amountVoid,
                        ]}
                      />
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textSecondary}
                      />
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          }}
        />
      )}
      </View>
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
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.primary,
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
    flex: 1,
    textAlign: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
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
    minHeight: 48,
  },
  clearBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.md,
  },
  filterWrap: {
    paddingVertical: spacing.sm,
  },
  filterRow: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  filterChip: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  filterTextActive: {
    color: colors.card,
  },
  errorWrap: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerText,
  },
  loaderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loaderText: {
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
  itemPressable: {
    minHeight: 48,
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
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  receiptNo: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  statusBadge: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
  },
  statusBadgeText: {
    ...typography.caption,
  },
  dateText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  amountText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  amountVoid: {
    color: colors.dangerText,
    textDecorationLine: 'line-through',
  },
});
