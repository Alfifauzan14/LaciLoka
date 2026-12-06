import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { Card } from '../common';
import { colors, radius, spacing, typography } from '../../constants/theme';
import { formatRupiah } from '../../utils/currency';

export interface TrendBarPoint {
  date: string;
  label: string;
  revenue: number;
}

export interface ReportTrendChartCardProps {
  trend: TrendBarPoint[];
  hasChartData: boolean;
  maxTrend: number;
  availableChartWidth: number;
  chartBarWidth: number;
  chartSpacing: number;
}

export function ReportTrendChartCard({
  trend,
  hasChartData,
  maxTrend,
  availableChartWidth,
  chartBarWidth,
  chartSpacing,
}: ReportTrendChartCardProps) {
  const renderWebBars = (scrollable: boolean) =>
    trend.map((item) => {
      const heightPct = Math.max(6, Math.round((item.revenue / maxTrend) * 100));
      return (
        <View
          key={item.date}
          style={scrollable ? styles.webBarColScrollable : styles.webBarCol}
        >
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
          <Text style={styles.webBarLabel} numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      );
    });

  return (
    <Card style={styles.chartCard}>
      <Text style={styles.cardTitle}>Grafik Tren Penjualan</Text>
      {!hasChartData ? (
        <View style={styles.chartEmpty}>
          <Text style={styles.chartEmptyText}>Belum ada transaksi pada periode grafik.</Text>
        </View>
      ) : Platform.OS === 'web' ? (
        trend.length > 7 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.webChartScrollContent}
          >
            {renderWebBars(true)}
          </ScrollView>
        ) : (
          <View style={styles.webChartContainer}>{renderWebBars(false)}</View>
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
  );
}

const styles = StyleSheet.create({
  chartCard: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  chartEmpty: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  webChartScrollContent: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  webChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  webBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  webBarColScrollable: {
    width: 48,
    alignItems: 'center',
    gap: 4,
  },
  webBarValue: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  webBarTrack: {
    width: 24,
    height: 120,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  webBarFill: {
    width: '100%',
    borderRadius: radius.sm,
  },
  webBarLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  nativeChartWrap: {
    overflow: 'hidden',
  },
  axisText: {
    fontSize: 10,
    color: colors.textSecondary,
  },
});
