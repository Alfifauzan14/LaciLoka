import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { BarChart } from 'react-native-gifted-charts';
import { Button, Card, CurrencyText, EmptyState } from '../../components/common';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import { getDailySalesTrend, getDashboardMetrics } from '../../db/repositories/reportRepo';
import { getTransactions } from '../../db/repositories/transactionRepo';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { DailySalesPoint, DashboardMetrics, Transaction } from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import { formatDateTimeWib } from '../../utils/date';

type NavParams = Record<string, object | undefined>;

const logoIcon = require('../../assets/brand/logo_icon.webp');

const PAYMENT_LABEL: Record<string, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  TRANSFER: 'Transfer',
};

const EMPTY_METRICS: DashboardMetrics = {
  todayRevenue: 0,
  todayProfit: 0,
  todayTxCount: 0,
  lowStockCount: 0,
};

export default function DashboardScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const { width: windowWidth } = useWindowDimensions();
  const settings = useSettingsStore((s) => s.settings);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY_METRICS);
  const [trend, setTrend] = useState<DailySalesPoint[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);
    try {
      const [nextMetrics, nextTrend, txs] = await Promise.all([
        Promise.resolve(getDashboardMetrics()),
        Promise.resolve(getDailySalesTrend(7)),
        Promise.resolve(getTransactions({ limit: 5 })),
      ]);

      setMetrics(nextMetrics);
      setTrend(nextTrend);
      setRecentTransactions(txs);
    } catch {
      setErrorMessage('Gagal memuat ringkasan dashboard. Silakan coba lagi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard])
  );

  const hasChartData = trend.some((item) => item.revenue > 0);
  const maxTrendValue = Math.max(...trend.map((t) => t.revenue), 1);

  // Responsive BarChart width so 7 bars never clip on 360dp phones
  const availableChartWidth = Math.max(200, windowWidth - spacing.lg * 4 - 52);
  const barCount = Math.max(trend.length, 1);
  const responsiveBarWidth = Math.max(
    14,
    Math.min(26, Math.floor((availableChartWidth / barCount) * 0.56))
  );
  const responsiveSpacing = Math.max(
    8,
    Math.min(18, Math.floor((availableChartWidth - responsiveBarWidth * barCount) / barCount))
  );

  const barData = trend.map((item) => ({
    value: item.revenue,
    label: item.label,
    frontColor: item.revenue > 0 ? colors.primary : colors.border,
  }));

  const storeName = settings?.store_name?.trim() || 'Toko LaciLoka';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <View style={styles.headerLeft}>
          <View style={styles.logoMarkWrap}>
            <Image
              source={logoIcon}
              style={styles.logoMark}
              resizeMode="contain"
              accessibilityLabel="Logo LaciLoka"
            />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.greetingCaption}>Selamat berjualan,</Text>
            <Text style={styles.storeTitle} numberOfLines={1}>
              {storeName}
            </Text>
          </View>
        </View>
        <View style={styles.offlineBadge}>
          <View style={styles.offlineDot} />
          <Text style={styles.offlineBadgeText}>100% Offline Aman</Text>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDashboard(true)}
            colors={[colors.primary]}
          />
        }
      >

        {errorMessage ? (
          <Card style={styles.errorBanner}>
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={20} color={colors.dangerText} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
            <Button
              title="Coba Lagi"
              variant="outline"
              onPress={() => void loadDashboard()}
            />
          </Card>
        ) : null}

        {loading && !refreshing ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loaderText}>Memuat ringkasan hari ini...</Text>
          </View>
        ) : (
          <View style={styles.metricsGrid}>
            <Card style={styles.metricCard}>
              <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>Omzet Hari Ini</Text>
                <View style={[styles.metricIconWrap, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="wallet-outline" size={18} color={colors.primary} />
                </View>
              </View>
              <CurrencyText
                amount={metrics.todayRevenue}
                style={styles.metricValueDisplay}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}
              />
            </Card>

            <Card style={styles.metricCard}>
              <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>Laba Bersih Hari Ini</Text>
                <View style={[styles.metricIconWrap, { backgroundColor: colors.successSoft }]}>
                  <Ionicons name="trending-up-outline" size={18} color={colors.successText} />
                </View>
              </View>
              <CurrencyText
                amount={metrics.todayProfit}
                style={styles.metricValueSuccess}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              />
            </Card>

            <Card style={styles.metricCard}>
              <View style={styles.metricHeader}>
                <Text style={styles.metricLabel}>Transaksi Hari Ini</Text>
                <View style={[styles.metricIconWrap, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="receipt-outline" size={18} color={colors.primary} />
                </View>
              </View>
              <Text style={[styles.metricValueDark, tabularNumsStyle]}>
                {metrics.todayTxCount}
              </Text>
            </Card>

            <Pressable
              style={styles.metricPressable}
              onPress={() => navigation.navigate('Produk', { filterLowStock: true })}
              accessibilityRole="button"
              accessibilityLabel="Lihat produk stok menipis"
            >
              <Card
                style={[
                  styles.metricCardFull,
                  metrics.lowStockCount > 0 && styles.metricCardAlert,
                ]}
              >
                <View style={styles.metricHeader}>
                  <Text style={styles.metricLabel}>Stok Menipis</Text>
                  <View
                    style={[
                      styles.metricIconWrap,
                      {
                        backgroundColor:
                          metrics.lowStockCount > 0 ? colors.warningSoft : colors.primarySoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={18}
                      color={metrics.lowStockCount > 0 ? colors.warningText : colors.textSecondary}
                    />
                  </View>
                </View>
                <View style={styles.lowStockRow}>
                  <Text
                    style={[
                      styles.metricValueDark,
                      tabularNumsStyle,
                      metrics.lowStockCount > 0 && { color: colors.warningText },
                    ]}
                  >
                    {metrics.lowStockCount}
                  </Text>
                  <Text style={styles.tapHintText}>Lihat</Text>
                </View>
              </Card>
            </Pressable>
          </View>
        )}

        <Card style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Tren Penjualan 7 Hari</Text>
            <Pressable
              onPress={() => navigation.navigate('Laporan')}
              style={styles.linkButton}
              accessibilityRole="button"
            >
              <Text style={styles.linkButtonText}>Detail</Text>
            </Pressable>
          </View>

          {!hasChartData ? (
            <View style={styles.chartEmpty}>
              <Ionicons name="bar-chart-outline" size={28} color={colors.textSecondary} />
              <Text style={styles.chartEmptyText}>
                Belum ada transaksi tercatat dalam 7 hari terakhir.
              </Text>
            </View>
          ) : Platform.OS === 'web' ? (
            <View style={styles.webChartContainer}>
              {trend.map((item) => {
                const heightPct = Math.max(6, Math.round((item.revenue / maxTrendValue) * 100));
                return (
                  <View key={item.date} style={styles.webBarCol}>
                    <Text style={styles.webBarValue} numberOfLines={1}>
                      {item.revenue > 0 ? formatRupiah(item.revenue, false) : '0'}
                    </Text>
                    <View style={styles.webBarTrack}>
                      <View
                        style={[
                          styles.webBarFill,
                          {
                            height: `${heightPct}%`,
                            backgroundColor: item.revenue > 0 ? colors.primary : colors.border,
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.webBarLabel}>{item.label}</Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.nativeChartWrap}>
              <BarChart
                data={barData}
                width={availableChartWidth}
                barWidth={responsiveBarWidth}
                spacing={responsiveSpacing}
                initialSpacing={8}
                endSpacing={8}
                roundedTop
                hideRules
                xAxisThickness={1}
                xAxisColor={colors.border}
                yAxisThickness={0}
                yAxisTextStyle={styles.chartAxisText}
                xAxisLabelTextStyle={styles.chartAxisText}
                noOfSections={3}
                isAnimated
              />
            </View>
          )}
        </Card>

        <View style={styles.sectionHeaderStandalone}>
          <Text style={styles.sectionTitle}>5 Transaksi Terakhir</Text>
          <Pressable
            onPress={() => navigation.navigate('TransactionHistory')}
            style={styles.linkButton}
            accessibilityRole="button"
          >
            <Text style={styles.linkButtonText}>Semua Nota</Text>
          </Pressable>
        </View>

        {recentTransactions.length === 0 ? (
          <EmptyState
            title="Belum Ada Transaksi"
            description="Transaksi yang selesai di Kasir akan langsung muncul di sini."
            actionLabel="Buka Kasir"
            onAction={() => navigation.navigate('Cashier')}
          />
        ) : (
          <View style={styles.txList}>
            {recentTransactions.map((tx) => (
              <Pressable
                key={tx.id}
                onPress={() =>
                  navigation.navigate('TransactionDetail', { transactionId: tx.id })
                }
                style={({ pressed }) => [
                  styles.txItemPressable,
                  pressed && styles.pressedItem,
                ]}
                accessibilityRole="button"
              >
                <Card style={styles.txCard}>
                  <View style={styles.txRow}>
                    <View style={styles.txLeft}>
                      <View style={styles.txTitleRow}>
                        <Text style={styles.txReceiptNo}>{tx.receipt_no}</Text>
                        {tx.status === 'VOID' && (
                          <View style={styles.voidBadge}>
                            <Text style={styles.voidBadgeText}>VOID</Text>
                          </View>
                        )}
                        {tx.status === 'OPEN' && (
                          <View style={styles.openBadge}>
                            <Text style={styles.openBadgeText}>BELUM LUNAS</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.txDate}>{formatDateTimeWib(tx.created_at)}</Text>
                      <Text style={styles.txMeta}>
                        {PAYMENT_LABEL[tx.payment_method] ?? tx.payment_method}
                        {tx.customer_name ? ` • ${tx.customer_name}` : ''}
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <CurrencyText
                        amount={tx.total_amount}
                        style={[
                          styles.txAmount,
                          tx.status === 'VOID' && styles.txAmountVoid,
                        ]}
                      />
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={colors.textSecondary}
                      />
                    </View>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minWidth: 0,
  },
  logoMarkWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoMark: {
    width: 32,
    height: 32,
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  greetingCaption: {
    ...typography.caption,
    color: colors.primarySoft,
  },
  storeTitle: {
    ...typography.h2,
    color: colors.card,
  },
  offlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.primaryDark,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    flexShrink: 0,
  },
  offlineDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.success,
  },
  offlineBadgeText: {
    ...typography.caption,
    color: colors.card,
  },
  errorBanner: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.dangerBorder,
    padding: spacing.md,
    gap: spacing.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    ...typography.body,
    color: colors.dangerText,
    flex: 1,
  },
  loaderBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  loaderText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: 148,
    padding: spacing.md,
    gap: spacing.sm,
  },
  metricPressable: {
    width: '48%',
    flexGrow: 1,
    minWidth: 148,
    minHeight: 48,
  },
  metricCardFull: {
    width: '100%',
    flex: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  metricCardAlert: {
    borderColor: colors.accentDark,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    flex: 1,
  },
  metricIconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValueDisplay: {
    ...typography.display,
    color: colors.primary,
  },
  metricValueSuccess: {
    ...typography.h2,
    color: colors.successText,
  },
  metricValueDark: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  lowStockRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  tapHintText: {
    ...typography.caption,
    color: colors.primary,
  },
  sectionCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeaderStandalone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  linkButton: {
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
  },
  linkButtonText: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  chartEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  chartEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  nativeChartWrap: {
    paddingTop: spacing.sm,
    overflow: 'hidden',
  },
  chartAxisText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  webChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 168,
    paddingTop: spacing.md,
    gap: spacing.xs,
  },
  webBarCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  webBarValue: {
    ...typography.caption,
    color: colors.textSecondary,
    ...tabularNumsStyle,
  },
  webBarTrack: {
    flex: 1,
    width: '60%',
    maxWidth: 28,
    justifyContent: 'flex-end',
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  webBarFill: {
    width: '100%',
    borderRadius: radius.sm,
  },
  webBarLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  txList: {
    gap: spacing.sm,
  },
  txItemPressable: {
    minHeight: 48,
  },
  pressedItem: {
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
  txLeft: {
    flex: 1,
    gap: 2,
  },
  txTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  txReceiptNo: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  voidBadge: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
  },
  voidBadgeText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  openBadge: {
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.accentDark,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
  },
  openBadgeText: {
    ...typography.caption,
    color: colors.warningText,
  },
  txDate: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  txMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  txRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  txAmount: {
    ...typography.bodyBold,
    color: colors.primary,
  },
  txAmountVoid: {
    color: colors.dangerText,
    textDecorationLine: 'line-through',
  },
});
