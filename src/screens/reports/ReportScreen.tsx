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
  Card,
  CurrencyText,
  EmptyState,
  HorizontalChipScroll,
  Input,
  Modal,
} from '../../components/common';
import {
  colors,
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
import { getSqliteLocalTimestamp } from '../../utils/date';
import { sanitizeDateInput } from '../../utils/inputSanitizer';

type NavParams = Record<string, object | undefined>;
type PeriodKey = 'today' | '7days' | 'month' | 'custom';
type AnalyticsTab = 'products' | 'hours' | 'customers';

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

export default function ReportScreen(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<NavParams>>();
  const { width: windowWidth } = useWindowDimensions();

  const todayStr = toDateStr(new Date());
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [customStart, setCustomStart] = useState(todayStr);
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(todayStr);
  const [draftEnd, setDraftEnd] = useState(todayStr);
  const [dateError, setDateError] = useState<string | null>(null);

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

  const applyPresetRange = (preset: 'lastMonth' | '30days' | 'thisYear') => {
    const now = new Date();
    setDateError(null);
    if (preset === 'lastMonth') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setDraftStart(toDateStr(start));
      setDraftEnd(toDateStr(end));
      return;
    }
    if (preset === '30days') {
      const start = new Date(now);
      start.setDate(now.getDate() - 29);
      setDraftStart(toDateStr(start));
      setDraftEnd(toDateStr(now));
      return;
    }
    const start = new Date(now.getFullYear(), 0, 1);
    setDraftStart(toDateStr(start));
    setDraftEnd(toDateStr(now));
  };

  const handleApplyCustomRange = () => {
    const startVal = draftStart.trim();
    const endVal = draftEnd.trim();

    if (!isValidIsoDate(startVal)) {
      const msg = 'Format tanggal mulai tidak valid. Gunakan format YYYY-MM-DD yang benar.';
      setDateError(msg);
      showToast('error', 'Tanggal Tidak Valid', msg);
      return;
    }
    if (!isValidIsoDate(endVal)) {
      const msg = 'Format tanggal selesai tidak valid. Gunakan format YYYY-MM-DD yang benar.';
      setDateError(msg);
      showToast('error', 'Tanggal Tidak Valid', msg);
      return;
    }
    if (startVal > endVal) {
      const msg = 'Tanggal mulai tidak boleh lebih besar dari tanggal selesai.';
      setDateError(msg);
      showToast('error', 'Rentang Tanggal Salah', msg);
      return;
    }

    setDateError(null);
    setCustomStart(startVal);
    setCustomEnd(endVal);
    setPeriod('custom');
    setCustomModalOpen(false);
    showToast('info', 'Periode Diperbarui', `Menampilkan laporan ${startVal} s/d ${endVal}.`);
  };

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
      ? Math.max(10, Math.min(20, Math.floor((availableChartWidth - chartBarWidth * barCount) / barCount)))
      : 12;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header} testID="screen-header">
        <Text style={styles.title}>Laporan Keuangan</Text>
        <View style={styles.headerBtns}>
          <Pressable
            onPress={() => navigation.navigate('TransactionHistory')}
            style={({ pressed }) => [styles.historyBtn, pressed && styles.headerBtnPressed]}
            accessibilityRole="button"
          >
            <Ionicons name="receipt-outline" size={18} color={colors.card} />
            <Text style={styles.historyBtnText}>Riwayat Nota</Text>
          </Pressable>
          <Pressable
            onPress={() => void handleExportCsv()}
            disabled={exporting}
            style={({ pressed }) => [styles.exportBtn, pressed && styles.headerBtnPressed]}
            accessibilityRole="button"
          >
            {exporting ? (
              <ActivityIndicator size="small" color={colors.primaryDark} />
            ) : (
              <Ionicons name="download-outline" size={18} color={colors.primaryDark} />
            )}
            <Text style={styles.exportBtnText}>Export CSV</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.content}>

        <HorizontalChipScroll contentContainerStyle={styles.periodRow}>
          {(
            [
              { key: 'today', label: 'Hari Ini' },
              { key: '7days', label: '7 Hari' },
              { key: 'month', label: 'Bulan Ini' },
              { key: 'custom', label: 'Custom' },
            ] as const
          ).map((item) => {
            const active = period === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  if (item.key === 'custom') {
                    setDraftStart(customStart);
                    setDraftEnd(customEnd);
                    setDateError(null);
                    setCustomModalOpen(true);
                  } else {
                    setPeriod(item.key);
                  }
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.periodChip, active && styles.periodChipActive]}
              >
                <Text style={[styles.periodText, active && styles.periodTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </HorizontalChipScroll>

        <Text style={styles.rangeCaption}>
          Periode: {range.startDate} s/d {range.endDate}
        </Text>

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
            <Card style={styles.summaryCard}>
              <View style={styles.summaryTopRow}>
                <View style={styles.flex1}>
                  <Text style={styles.summaryLabel}>Total Omzet</Text>
                  <CurrencyText amount={summary.revenue} style={styles.summaryBig} />
                </View>
                <View style={styles.flex1}>
                  <Text style={styles.summaryLabel}>Laba Bersih</Text>
                  <CurrencyText amount={summary.profit} style={styles.summaryProfit} />
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.detailGrid}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Modal (HPP)</Text>
                  <CurrencyText amount={summary.totalCost} style={styles.detailValue} />
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Total Diskon</Text>
                  <CurrencyText amount={summary.totalDiscount} style={styles.detailValue} />
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Total PPN</Text>
                  <CurrencyText amount={summary.totalTax} style={styles.detailValue} />
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Jumlah Transaksi</Text>
                  <Text style={[styles.detailValue, tabularNumsStyle]}>
                    {summary.txCount} transaksi
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.subHeading}>Metode Pembayaran</Text>
              <View style={styles.paymentBreakdown}>
                <View style={styles.paymentItem}>
                  <Text style={styles.paymentLabel}>Tunai</Text>
                  <CurrencyText amount={summary.cashTotal} style={styles.paymentVal} />
                </View>
                <View style={styles.paymentItem}>
                  <Text style={styles.paymentLabel}>QRIS</Text>
                  <CurrencyText amount={summary.qrisTotal} style={styles.paymentVal} />
                </View>
                <View style={styles.paymentItem}>
                  <Text style={styles.paymentLabel}>Transfer</Text>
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

      <Modal
        visible={customModalOpen}
        onClose={() => {
          setDateError(null);
          setCustomModalOpen(false);
        }}
        title="Pilih Rentang Tanggal"
      >
        <View style={styles.modalBody}>
          <Text style={styles.presetLabel}>Pilihan Cepat</Text>
          <View style={styles.presetRow}>
            <Pressable
              onPress={() => applyPresetRange('lastMonth')}
              style={styles.presetChip}
              accessibilityRole="button"
            >
              <Text style={styles.presetChipText}>Bulan Lalu</Text>
            </Pressable>
            <Pressable
              onPress={() => applyPresetRange('30days')}
              style={styles.presetChip}
              accessibilityRole="button"
            >
              <Text style={styles.presetChipText}>30 Hari</Text>
            </Pressable>
            <Pressable
              onPress={() => applyPresetRange('thisYear')}
              style={styles.presetChip}
              accessibilityRole="button"
            >
              <Text style={styles.presetChipText}>Tahun Ini</Text>
            </Pressable>
          </View>

          <Input
            label="Tanggal Mulai (YYYY-MM-DD)"
            value={draftStart}
            onChangeText={(text) => {
              setDraftStart(sanitizeDateInput(text));
              if (dateError) setDateError(null);
            }}
            maxLength={10}
            placeholder="2026-12-01"
          />
          <Input
            label="Tanggal Selesai (YYYY-MM-DD)"
            value={draftEnd}
            onChangeText={(text) => {
              setDraftEnd(sanitizeDateInput(text));
              if (dateError) setDateError(null);
            }}
            maxLength={10}
            placeholder="2026-12-03"
          />

          {dateError ? (
            <View style={styles.inlineErrorBox}>
              <Text style={styles.inlineErrorText}>{dateError}</Text>
            </View>
          ) : null}

          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={() => {
                setDateError(null);
                setCustomModalOpen(false);
              }}
              style={styles.flex1}
            />
            <Button
              title="Terapkan"
              onPress={handleApplyCustomRange}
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
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: {
    ...typography.h1,
    color: colors.card,
  },
  headerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  historyBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  historyBtnText: {
    ...typography.bodyBold,
    color: colors.card,
  },
  exportBtn: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  exportBtnText: {
    ...typography.bodyBold,
    color: colors.primaryDark,
  },
  headerBtnPressed: {
    opacity: 0.85,
  },
  periodRow: {
    gap: spacing.sm,
  },
  periodChip: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  periodChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  periodText: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  periodTextActive: {
    color: colors.card,
  },
  rangeCaption: {
    ...typography.caption,
    color: colors.textSecondary,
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
  summaryCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  summaryTopRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryBig: {
    ...typography.h1,
    color: colors.primary,
    marginTop: 2,
  },
  summaryProfit: {
    ...typography.h1,
    color: colors.successText,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  detailGrid: {
    gap: spacing.xs + 2,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: {
    ...typography.body,
    color: colors.textSecondary,
  },
  detailValue: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  subHeading: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  paymentBreakdown: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  paymentItem: {
    flex: 1,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: 2,
  },
  paymentLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  paymentVal: {
    ...typography.caption,
    color: colors.textPrimary,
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
    minHeight: 48,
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
  modalBody: {
    gap: spacing.md,
  },
  presetLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  presetChip: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChipText: {
    ...typography.caption,
    color: colors.primary,
  },
  inlineErrorBox: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  inlineErrorText: {
    ...typography.caption,
    color: colors.dangerText,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
