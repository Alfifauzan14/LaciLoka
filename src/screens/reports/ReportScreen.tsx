import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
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
import {
  Button,
  CalendarDatePickerModal,
  Card,
  CurrencyText,
  EmptyState,
  FilterDropdown,
  type FilterDropdownOption,
} from '../../components/common';
import {
  colors,
  fontFamilies,
  headerControl,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import {
  getBusyHours,
  getReportSummary,
  getSalesTrend,
  getTopCustomers,
  getTopProducts,
  type TopProductStatWithUnit,
} from '../../db/repositories/reportRepo';
import { getTransactions } from '../../db/repositories/transactionRepo';
import { exportTransactionsCsv } from '../../services/csvExportService';
import { showToast } from '../../store/useFeedbackStore';
import type {
  BusyHourStat,
  DailySalesPoint,
  ReportSummary,
  TopCustomerStat,
} from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import { formatDateId, getSqliteLocalTimestamp } from '../../utils/date';

type NavParams = Record<string, object | undefined>;
type PeriodKey = 'today' | '7days' | 'month' | 'custom';
type AnalyticsTab = 'products' | 'hours' | 'customers';

const PERIOD_LABELS: Record<PeriodKey, string> = {
  today: 'Hari Ini',
  '7days': '7 Hari',
  month: 'Bulan Ini',
  custom: 'Custom',
};

const PERIOD_OPTIONS: FilterDropdownOption[] = [
  {
    key: 'today',
    label: 'Hari Ini',
    icon: 'today-outline',
    hint: 'Penjualan sejak 00:00 hari ini.',
  },
  {
    key: '7days',
    label: '7 Hari',
    icon: 'calendar-outline',
    hint: 'Tujuh hari terakhir termasuk hari ini.',
  },
  {
    key: 'month',
    label: 'Bulan Ini',
    icon: 'calendar-number-outline',
    hint: 'Sejak tanggal 1 bulan berjalan sampai hari ini.',
  },
  {
    key: 'custom',
    label: 'Custom',
    icon: 'options-outline',
    hint: 'Pilih rentang tanggal sendiri lewat kalender.',
  },
];

const EMPTY_SUMMARY: ReportSummary = {
  revenue: 0,
  totalCost: 0,
  profit: 0,
  totalDiscount: 0,
  totalTax: 0,
  txCount: 0,
  cashTotal: 0,
  qrisTotal: 0,
  transferTotal: 0,
};

function toDateStr(d: Date): string {
  return getSqliteLocalTimestamp(d).slice(0, 10);
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map((n) => parseInt(n, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

function getPeriodRange(
  period: PeriodKey,
  customStart: string,
  customEnd: string
): { startDate: string; endDate: string } {
  const now = new Date();
  const today = toDateStr(now);

  if (period === 'today') {
    return { startDate: today, endDate: today };
  }
  if (period === '7days') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { startDate: toDateStr(start), endDate: today };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toDateStr(start), endDate: today };
  }
  return {
    startDate: isValidIsoDate(customStart) ? customStart : today,
    endDate: isValidIsoDate(customEnd) ? customEnd : today,
  };
}

function formatMarginPercent(profit: number, revenue: number): string {
  if (revenue <= 0) return '0%';
  const pct = (profit / revenue) * 100;
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : String(rounded).replace('.', ',')}%`;
}

export default function ReportScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const { width: windowWidth } = useWindowDimensions();

  const todayStr = toDateStr(new Date());
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [customStart, setCustomStart] = useState(todayStr);
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('products');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [summary, setSummary] = useState<ReportSummary>(EMPTY_SUMMARY);
  const [trend, setTrend] = useState<DailySalesPoint[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductStatWithUnit[]>([]);
  const [busyHours, setBusyHours] = useState<BusyHourStat[]>([]);
  const [topCustomers, setTopCustomers] = useState<TopCustomerStat[]>([]);

  const range = useMemo(
    () => getPeriodRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [nextSummary, nextTrend, nextProducts, nextHours, nextCustomers] = await Promise.all([
        Promise.resolve(getReportSummary(range.startDate, range.endDate)),
        Promise.resolve(getSalesTrend(range.startDate, range.endDate)),
        Promise.resolve(getTopProducts(range.startDate, range.endDate, 10)),
        Promise.resolve(getBusyHours(range.startDate, range.endDate)),
        Promise.resolve(getTopCustomers(range.startDate, range.endDate, 10)),
      ]);

      setSummary(nextSummary);
      setTrend(nextTrend);
      setTopProducts(nextProducts);
      setBusyHours(nextHours);
      setTopCustomers(nextCustomers);
    } catch {
      setErrorMessage('Gagal memuat laporan keuangan. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useFocusEffect(
    useCallback(() => {
      void loadReport();
    }, [loadReport])
  );

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const paidTxs = getTransactions({
        startDate: range.startDate,
        endDate: range.endDate,
        status: 'PAID',
      });
      if (paidTxs.length === 0) {
        showToast(
          'warning',
          'Data Kosong',
          'Tidak ada transaksi lunas pada periode ini untuk diekspor.'
        );
        return;
      }
      const res = await exportTransactionsCsv(paidTxs, range.startDate, range.endDate);
      if (!res.ok) {
        showToast('error', 'Gagal Export', res.message);
        return;
      }
      showToast('success', 'Export CSV Berhasil', res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor CSV.';
      showToast('error', 'Gagal Export', msg);
    } finally {
      setExporting(false);
    }
  };

  const handleCalendarConfirm = (startDate: string, endDate: string) => {
    setCustomStart(startDate);
    setCustomEnd(endDate);
    setPeriod('custom');
    setCalendarOpen(false);
    const label =
      startDate === endDate
        ? formatDateId(startDate)
        : `${formatDateId(startDate)} - ${formatDateId(endDate)}`;
    showToast('info', 'Periode Diperbarui', `Menampilkan laporan ${label}.`);
  };

  const formattedRangeLabel =
    range.startDate === range.endDate
      ? formatDateId(range.startDate)
      : `${formatDateId(range.startDate)} - ${formatDateId(range.endDate)}`;

  const hasChartData = trend.some((t) => t.revenue > 0);
  const maxTrend = Math.max(...trend.map((t) => t.revenue), 1);

  const availableChartWidth = Math.max(200, windowWidth - spacing.lg * 4 - 52);
  const barCount = Math.max(trend.length, 1);
  const chartBarWidth =
    barCount <= 7
      ? Math.max(16, Math.min(28, Math.floor((availableChartWidth / barCount) * 0.54)))
      : 18;
  const chartSpacing =
    barCount <= 7
      ? Math.max(
          10,
          Math.min(20, Math.floor((availableChartWidth - chartBarWidth * barCount) / barCount))
        )
      : 12;

  const isNegativeProfit = summary.profit < 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Text style={styles.title} numberOfLines={1}>
          Laporan
        </Text>
        <View style={styles.headerBtns}>
          <Pressable
            onPress={() => navigation.navigate('TransactionHistory')}
            hitSlop={6}
            testID="report-history-btn"
            style={({ pressed }) => [styles.historyBtn, pressed && styles.headerBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel="Riwayat Nota"
          >
            <Ionicons name="receipt-outline" size={15} color={colors.card} />
            <Text style={styles.historyBtnText} numberOfLines={1}>
              Riwayat
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void handleExportCsv()}
            disabled={exporting}
            hitSlop={6}
            testID="report-export-btn"
            style={({ pressed }) => [
              styles.exportBtn,
              exporting && styles.exportBtnDisabled,
              pressed && styles.headerBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Export CSV"
          >
            {exporting ? (
              <ActivityIndicator size="small" color={colors.card} />
            ) : (
              <Ionicons name="download-outline" size={15} color={colors.card} />
            )}
            <Text style={styles.exportBtnText} numberOfLines={1}>
              Export
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.content}>
        <View style={styles.periodRow}>
          <FilterDropdown
            label={PERIOD_LABELS[period]}
            icon="calendar-outline"
            active={period !== 'today'}
            options={PERIOD_OPTIONS}
            selectedKey={period}
            onSelect={(key) => {
              const next = key as PeriodKey;
              if (next === 'custom') {
                setCalendarOpen(true);
                return;
              }
              setPeriod(next);
            }}
            modalTitle="Pilih Periode Laporan"
            modalSubtitle="Rentang tanggal laporan omzet, laba, dan analitik."
            accessibilityLabel={`Periode laporan, saat ini ${PERIOD_LABELS[period]}`}
            testID="report-period-dropdown"
            optionTestIDPrefix="report-period"
            style={styles.periodDropdown}
          />

          <Pressable
            onPress={() => setCalendarOpen(true)}
            testID="report-date-range-pill"
            accessibilityRole="button"
            accessibilityLabel={`Ubah rentang tanggal, saat ini ${formattedRangeLabel}`}
            style={({ pressed }) => [
              styles.dateRangePill,
              period === 'custom' && styles.dateRangePillActive,
              pressed && styles.dateRangePillPressed,
            ]}
          >
            <View style={styles.dateRangeLeft}>
              <Ionicons name="calendar-outline" size={16} color={colors.primary} />
              <Text style={[styles.dateRangeText, tabularNumsStyle]} numberOfLines={1}>
                {formattedRangeLabel}
              </Text>
            </View>
            <Text style={styles.dateRangeAction}>Ubah</Text>
          </Pressable>
        </View>

        {errorMessage ? (
          <Card style={styles.errorBanner}>
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={20} color={colors.dangerText} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
            <Button
              title="Muat Ulang"
              variant="outline"
              onPress={() => void loadReport()}
            />
          </Card>
        ) : null}

        {loading ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loaderText}>Memuat laporan keuangan...</Text>
          </View>
        ) : (
          <>
            <View style={styles.heroMetricsRow}>
              <Card style={[styles.heroMetricCard, styles.heroRevenueCard]}>
                <View style={styles.heroCardHeader}>
                  <Text style={styles.heroLabel}>Omzet</Text>
                  <View style={[styles.heroIconWrap, { backgroundColor: colors.primarySoft }]}>
                    <Ionicons name="wallet-outline" size={16} color={colors.primary} />
                  </View>
                </View>
                <CurrencyText
                  amount={summary.revenue}
                  style={styles.heroRevenueValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.65}
                />
                <Text style={styles.heroSubCaption} numberOfLines={1}>
                  Total penjualan lunas
                </Text>
              </Card>

              <Card
                style={[
                  styles.heroMetricCard,
                  isNegativeProfit ? styles.heroLossCard : styles.heroProfitCard,
                ]}
              >
                <View style={styles.heroCardHeader}>
                  <Text style={styles.heroLabel}>Laba Bersih</Text>
                  <View
                    style={[
                      styles.heroIconWrap,
                      {
                        backgroundColor: isNegativeProfit
                          ? colors.dangerSoft
                          : colors.successSoft,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isNegativeProfit ? 'trending-down-outline' : 'trending-up-outline'}
                      size={16}
                      color={isNegativeProfit ? colors.dangerText : colors.successText}
                    />
                  </View>
                </View>
                <CurrencyText
                  amount={summary.profit}
                  style={isNegativeProfit ? styles.heroLossValue : styles.heroProfitValue}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.65}
                />
                <Text
                  style={[
                    styles.heroSubCaption,
                    tabularNumsStyle,
                    summary.revenue > 0 &&
                      (isNegativeProfit ? styles.marginLossText : styles.marginProfitText),
                  ]}
                  numberOfLines={1}
                >
                  {summary.revenue > 0
                    ? `Margin ${formatMarginPercent(summary.profit, summary.revenue)}`
                    : 'Belum ada penjualan'}
                </Text>
              </Card>
            </View>

            <Card style={styles.secondaryStripCard}>
              <View style={styles.secondaryStripRow}>
                <View style={styles.secondaryCol}>
                  <Text style={styles.secondaryLabel}>Total HPP</Text>
                  <CurrencyText
                    amount={summary.totalCost}
                    style={styles.secondaryValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  />
                </View>

                <View style={styles.verticalDivider} />

                <View style={styles.secondaryCol}>
                  <Text style={styles.secondaryLabel}>Transaksi</Text>
                  <Text style={[styles.secondaryValue, tabularNumsStyle]} numberOfLines={1}>
                    {summary.txCount} nota
                  </Text>
                </View>

                {summary.totalTax > 0 ? (
                  <>
                    <View style={styles.verticalDivider} />
                    <View style={styles.secondaryCol}>
                      <Text style={styles.secondaryLabel}>Total PPN</Text>
                      <CurrencyText
                        amount={summary.totalTax}
                        style={styles.secondaryValue}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                      />
                    </View>
                  </>
                ) : null}
              </View>
            </Card>

            <Card style={styles.paymentCard}>
              <Text style={styles.subHeading}>Metode Pembayaran</Text>
              <View style={styles.paymentList}>
                <View style={styles.paymentRow}>
                  <View style={styles.paymentMethodLeft}>
                    <View style={styles.paymentIconWrap}>
                      <Ionicons name="cash-outline" size={16} color={colors.primary} />
                    </View>
                    <Text style={styles.paymentLabel}>Tunai</Text>
                  </View>
                  <CurrencyText amount={summary.cashTotal} style={styles.paymentVal} />
                </View>

                <View style={styles.divider} />

                <View style={styles.paymentRow}>
                  <View style={styles.paymentMethodLeft}>
                    <View style={styles.paymentIconWrap}>
                      <Ionicons name="qr-code-outline" size={16} color={colors.primary} />
                    </View>
                    <Text style={styles.paymentLabel}>QRIS</Text>
                  </View>
                  <CurrencyText amount={summary.qrisTotal} style={styles.paymentVal} />
                </View>

                <View style={styles.divider} />

                <View style={styles.paymentRow}>
                  <View style={styles.paymentMethodLeft}>
                    <View style={styles.paymentIconWrap}>
                      <Ionicons name="swap-horizontal-outline" size={16} color={colors.primary} />
                    </View>
                    <Text style={styles.paymentLabel}>Transfer Bank</Text>
                  </View>
                  <CurrencyText amount={summary.transferTotal} style={styles.paymentVal} />
                </View>
              </View>
            </Card>

            <Card style={styles.chartCard}>
              <Text style={styles.cardTitle}>Grafik Tren Penjualan</Text>
              {!hasChartData ? (
                <View style={styles.chartEmpty}>
                  <Text style={styles.chartEmptyText}>
                    Belum ada transaksi pada periode grafik.
                  </Text>
                </View>
              ) : Platform.OS === 'web' ? (
                trend.length > 7 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.webChartScrollContent}
                  >
                    {trend.map((item) => {
                      const heightPct = Math.max(
                        6,
                        Math.round((item.revenue / maxTrend) * 100)
                      );
                      return (
                        <View key={item.date} style={styles.webBarColScrollable}>
                          <Text style={styles.webBarValue} numberOfLines={1}>
                            {item.revenue > 0 ? formatRupiah(item.revenue, false) : '0'}
                          </Text>
                          <View style={styles.webBarTrack}>
                            <View
                              style={[
                                styles.webBarFill,
                                {
                                  height: `${heightPct}%`,
                                  backgroundColor:
                                    item.revenue > 0 ? colors.primary : colors.border,
                                },
                              ]}
                            />
                          </View>
                          <Text style={styles.webBarLabel} numberOfLines={1}>
                            {item.label}
                          </Text>
                        </View>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <View style={styles.webChartContainer}>
                    {trend.map((item) => {
                      const heightPct = Math.max(
                        6,
                        Math.round((item.revenue / maxTrend) * 100)
                      );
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
                                  backgroundColor:
                                    item.revenue > 0 ? colors.primary : colors.border,
                                },
                              ]}
                            />
                          </View>
                          <Text style={styles.webBarLabel} numberOfLines={1}>
                            {item.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )
              ) : (
                <View style={styles.nativeChartWrap}>
                  <BarChart
                    data={trend.map((item) => ({
                      value: item.revenue,
                      label: item.label,
                      frontColor: item.revenue > 0 ? colors.primary : colors.border,
                    }))}
                    width={availableChartWidth}
                    barWidth={chartBarWidth}
                    spacing={chartSpacing}
                    initialSpacing={8}
                    endSpacing={8}
                    roundedTop
                    hideRules
                    xAxisThickness={1}
                    xAxisColor={colors.border}
                    yAxisThickness={0}
                    noOfSections={3}
                    yAxisTextStyle={styles.axisText}
                    xAxisLabelTextStyle={styles.axisText}
                  />
                </View>
              )}
            </Card>

            <View style={styles.tabBar}>
              {(
                [
                  { key: 'products', label: 'Produk Terlaris' },
                  { key: 'hours', label: 'Jam Sibuk' },
                  { key: 'customers', label: 'Pelanggan Teratas' },
                ] as const
              ).map((t) => {
                const active = activeTab === t.key;
                return (
                  <Pressable
                    key={t.key}
                    onPress={() => setActiveTab(t.key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Card style={styles.analyticsCard}>
              {activeTab === 'products' &&
                (topProducts.length === 0 ? (
                  <EmptyState
                    title="Belum Ada Data Produk"
                    description="Belum ada penjualan produk pada periode ini."
                  />
                ) : (
                  topProducts.map((item, idx) => (
                    <View
                      key={`${item.product_id ?? 'deleted'}-${item.product_name}-${item.unit_type}-${idx}`}
                      style={styles.analyticsRow}
                    >
                      <View style={styles.rankBadge}>
                        <Text style={[styles.rankText, tabularNumsStyle]}>{idx + 1}</Text>
                      </View>
                      <View style={styles.flex1}>
                        <Text style={styles.analyticsTitle}>{item.product_name}</Text>
                        <Text style={[styles.analyticsSub, tabularNumsStyle]}>
                          Terjual {item.total_qty} {item.unit_type} • Laba{' '}
                          {formatRupiah(item.total_profit)}
                        </Text>
                      </View>
                      <CurrencyText amount={item.total_revenue} style={styles.analyticsAmount} />
                    </View>
                  ))
                ))}

              {activeTab === 'hours' &&
                (busyHours.length === 0 ? (
                  <EmptyState
                    title="Belum Ada Data Jam Sibuk"
                    description="Belum ada transaksi tercatat pada periode ini."
                  />
                ) : (
                  busyHours.map((item) => (
                    <View key={item.hour} style={styles.analyticsRow}>
                      <View style={styles.hourBadge}>
                        <Text style={[styles.hourText, tabularNumsStyle]}>{item.label}</Text>
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.analyticsTitle, tabularNumsStyle]}>
                          {item.tx_count} transaksi
                        </Text>
                      </View>
                      <CurrencyText amount={item.revenue} style={styles.analyticsAmount} />
                    </View>
                  ))
                ))}

              {activeTab === 'customers' &&
                (topCustomers.length === 0 ? (
                  <EmptyState
                    title="Belum Ada Pelanggan Teratas"
                    description="Pilih pelanggan saat transaksi di Kasir untuk melihat statistik ini."
                  />
                ) : (
                  topCustomers.map((item, idx) => (
                    <Pressable
                      key={item.customer_id}
                      onPress={() =>
                        navigation.navigate('CustomerDetail', { customerId: item.customer_id })
                      }
                      accessibilityRole="button"
                      style={styles.analyticsRow}
                    >
                      <View style={styles.rankBadge}>
                        <Text style={[styles.rankText, tabularNumsStyle]}>{idx + 1}</Text>
                      </View>
                      <View style={styles.flex1}>
                        <Text style={styles.analyticsTitle}>
                          {item.customer_name || 'Pelanggan'}
                        </Text>
                        <Text style={[styles.analyticsSub, tabularNumsStyle]}>
                          {item.tx_count} transaksi
                          {item.customer_phone ? ` • ${item.customer_phone}` : ''}
                        </Text>
                      </View>
                      <CurrencyText amount={item.total_spent} style={styles.analyticsAmount} />
                    </Pressable>
                  ))
                ))}
            </Card>
          </>
        )}
      </ScrollView>

      <CalendarDatePickerModal
        visible={calendarOpen}
        initialStartDate={range.startDate}
        initialEndDate={range.endDate}
        onConfirm={handleCalendarConfirm}
        onClose={() => setCalendarOpen(false)}
      />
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
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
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
  title: {
    ...typography.h1,
    color: colors.card,
    flexShrink: 1,
  },
  headerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  historyBtn: {
    height: headerControl.height,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 1,
  },
  historyBtnText: {
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    fontSize: headerControl.fontSize,
    lineHeight: 16,
    color: colors.card,
  },
  exportBtn: {
    height: headerControl.height,
    paddingHorizontal: headerControl.paddingHorizontal,
    borderRadius: headerControl.borderRadius,
    backgroundColor: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 1,
  },
  exportBtnDisabled: {
    opacity: 0.7,
  },
  exportBtnText: {
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    fontSize: headerControl.fontSize,
    lineHeight: 16,
    color: colors.card,
  },
  headerBtnPressed: {
    opacity: 0.85,
  },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  periodDropdown: {
    flexShrink: 0,
    maxWidth: 132,
  },
  dateRangePill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dateRangePillActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  dateRangePillPressed: {
    opacity: 0.85,
  },
  dateRangeLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dateRangeText: {
    ...typography.bodyBold,
    fontSize: 13,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  dateRangeAction: {
    ...typography.caption,
    fontFamily: fontFamilies.semiBold,
    fontWeight: '600',
    color: colors.primary,
    flexShrink: 0,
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
    paddingVertical: spacing.xxl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  loaderText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  heroMetricsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  heroMetricCard: {
    flex: 1,
    minWidth: 0,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  heroRevenueCard: {
    borderColor: colors.primarySoft,
  },
  heroProfitCard: {
    borderColor: colors.successSoft,
  },
  heroLossCard: {
    borderColor: colors.dangerBorder,
  },
  heroCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  heroLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  heroIconWrap: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroRevenueValue: {
    ...typography.h1,
    color: colors.primary,
  },
  heroProfitValue: {
    ...typography.h1,
    color: colors.successText,
  },
  heroLossValue: {
    ...typography.h1,
    color: colors.dangerText,
  },
  heroSubCaption: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  marginProfitText: {
    color: colors.successText,
  },
  marginLossText: {
    color: colors.dangerText,
  },
  secondaryStripCard: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  secondaryStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  secondaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  secondaryValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  verticalDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
  },
  paymentCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  subHeading: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  paymentList: {
    gap: spacing.xs + 2,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  paymentMethodLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  paymentIconWrap: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentLabel: {
    ...typography.body,
    color: colors.textPrimary,
  },
  paymentVal: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  flex1: {
    flex: 1,
  },
  chartCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  chartEmpty: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  chartEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  nativeChartWrap: {
    paddingTop: spacing.xs,
    overflow: 'hidden',
  },
  axisText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  webChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 164,
    gap: spacing.xs,
  },
  webChartScrollContent: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 164,
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  webBarCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  webBarColScrollable: {
    width: 48,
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
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  tabTextActive: {
    color: colors.card,
  },
  analyticsCard: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  analyticsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    ...typography.caption,
    color: colors.primary,
  },
  hourBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  hourText: {
    ...typography.caption,
    color: colors.primary,
  },
  analyticsTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  analyticsSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  analyticsAmount: {
    ...typography.bodyBold,
    color: colors.primary,
  },
});
