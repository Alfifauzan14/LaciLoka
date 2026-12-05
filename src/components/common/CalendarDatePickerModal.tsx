import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colors,
  radius,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import { formatDateId, getSqliteLocalTimestamp } from '../../utils/date';
import { Button } from './Button';
import { Modal } from './Modal';

export interface CalendarDatePickerModalProps {
  visible: boolean;
  initialStartDate: string;
  initialEndDate: string;
  onConfirm: (startDate: string, endDate: string) => void;
  onClose: () => void;
}

const MONTHS_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

interface CalendarDayCell {
  iso: string;
  day: number;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getTodayIso(): string {
  return getSqliteLocalTimestamp(new Date()).slice(0, 10);
}

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map((part) => parseInt(part, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(y, m - 1, d);
  if (
    check.getFullYear() !== y ||
    check.getMonth() !== m - 1 ||
    check.getDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m - 1, day: d };
}

function buildMonthWeeks(year: number, monthIndex: number): Array<Array<CalendarDayCell | null>> {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const slots: Array<CalendarDayCell | null> = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    slots.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    slots.push({
      iso: toIsoDate(year, monthIndex, day),
      day,
    });
  }
  while (slots.length % 7 !== 0) {
    slots.push(null);
  }

  const weeks: Array<Array<CalendarDayCell | null>> = [];
  for (let i = 0; i < slots.length; i += 7) {
    weeks.push(slots.slice(i, i + 7));
  }
  return weeks;
}

export function CalendarDatePickerModal({
  visible,
  initialStartDate,
  initialEndDate,
  onConfirm,
  onClose,
}: CalendarDatePickerModalProps): React.JSX.Element {
  const todayIso = getTodayIso();
  const nowParts = parseIsoDate(todayIso) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [startDate, setStartDate] = useState<string | null>(initialStartDate || todayIso);
  const [endDate, setEndDate] = useState<string | null>(initialEndDate || todayIso);
  const [viewYear, setViewYear] = useState<number>(nowParts.year);
  const [viewMonth, setViewMonth] = useState<number>(nowParts.month);

  useEffect(() => {
    if (!visible) return;
    const parsedStart = parseIsoDate(initialStartDate);
    const parsedEnd = parseIsoDate(initialEndDate);

    if (parsedStart && parsedEnd) {
      const normalizedStart =
        initialStartDate <= initialEndDate ? initialStartDate : initialEndDate;
      const normalizedEnd =
        initialStartDate <= initialEndDate ? initialEndDate : initialStartDate;
      setStartDate(normalizedStart);
      setEndDate(normalizedEnd);
      const focus = parseIsoDate(normalizedEnd) ?? parsedStart;
      setViewYear(focus.year);
      setViewMonth(focus.month);
    } else if (parsedStart) {
      setStartDate(initialStartDate);
      setEndDate(initialStartDate);
      setViewYear(parsedStart.year);
      setViewMonth(parsedStart.month);
    } else {
      const currentToday = getTodayIso();
      const parsedToday = parseIsoDate(currentToday);
      setStartDate(currentToday);
      setEndDate(currentToday);
      if (parsedToday) {
        setViewYear(parsedToday.year);
        setViewMonth(parsedToday.month);
      }
    }
  }, [visible, initialStartDate, initialEndDate]);

  const weeks = useMemo(
    () => buildMonthWeeks(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePrevYear = () => {
    setViewYear((y) => y - 1);
  };

  const handleNextYear = () => {
    setViewYear((y) => y + 1);
  };

  const handleJumpToday = () => {
    const currentToday = getTodayIso();
    const parsed = parseIsoDate(currentToday);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
    setStartDate(currentToday);
    setEndDate(currentToday);
  };

  const handleSelectDay = (iso: string) => {
    if (!startDate || (startDate && endDate)) {
      setStartDate(iso);
      setEndDate(null);
      return;
    }

    if (iso < startDate) {
      setEndDate(startDate);
      setStartDate(iso);
    } else {
      setEndDate(iso);
    }
  };

  const handleConfirm = () => {
    if (!startDate) return;
    onConfirm(startDate, endDate ?? startDate);
  };

  const effectiveEnd = endDate ?? startDate;
  const isWaitingSecondDate = startDate !== null && endDate === null;

  return (
    <Modal
      visible={visible}
      onClose={onClose}
      title="Pilih Rentang Tanggal"
      subtitle="Ketuk tanggal mulai lalu tanggal selesai"
      scrollable
      maxWidth={400}
      testID="calendar-date-picker-modal"
      footer={
        <View style={styles.footerActions}>
          <Button
            title="Batal"
            variant="outline"
            onPress={onClose}
            style={styles.footerBtn}
          />
          <Button
            title="Terapkan Rentang"
            onPress={handleConfirm}
            disabled={!startDate}
            testID="calendar-confirm-btn"
            style={styles.footerBtnPrimary}
          />
        </View>
      }
    >
      <View style={styles.container}>
        <View style={styles.summaryRow}>
          <View
            style={[
              styles.summaryChip,
              startDate && !isWaitingSecondDate && styles.summaryChipFilled,
            ]}
          >
            <Text style={styles.summaryChipLabel}>Dari</Text>
            <Text style={[styles.summaryChipValue, tabularNumsStyle]} numberOfLines={1}>
              {startDate ? formatDateId(startDate) : 'Pilih tanggal'}
            </Text>
          </View>

          <Ionicons name="arrow-forward" size={16} color={colors.textSecondary} />

          <View
            style={[
              styles.summaryChip,
              isWaitingSecondDate && styles.summaryChipActive,
              endDate && styles.summaryChipFilled,
            ]}
          >
            <Text style={styles.summaryChipLabel}>Sampai</Text>
            <Text
              style={[
                styles.summaryChipValue,
                tabularNumsStyle,
                !endDate && styles.summaryChipHint,
              ]}
              numberOfLines={1}
            >
              {endDate
                ? formatDateId(endDate)
                : startDate
                  ? formatDateId(startDate)
                  : 'Pilih tanggal'}
            </Text>
          </View>
        </View>

        <View style={styles.navBar}>
          <Pressable
            onPress={handlePrevMonth}
            hitSlop={6}
            testID="calendar-prev-month"
            accessibilityRole="button"
            accessibilityLabel="Bulan sebelumnya"
            style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.textPrimary} />
          </Pressable>

          <Text style={[styles.monthTitle, tabularNumsStyle]}>
            {MONTHS_FULL_ID[viewMonth]} {viewYear}
          </Text>

          <Pressable
            onPress={handleNextMonth}
            hitSlop={6}
            testID="calendar-next-month"
            accessibilityRole="button"
            accessibilityLabel="Bulan berikutnya"
            style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed]}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.quickNavRow}>
          <View style={styles.yearStepper}>
            <Pressable
              onPress={handlePrevYear}
              hitSlop={6}
              testID="calendar-prev-year"
              accessibilityRole="button"
              accessibilityLabel="Tahun sebelumnya"
              style={({ pressed }) => [styles.yearBtn, pressed && styles.navBtnPressed]}
            >
              <Ionicons name="play-back" size={12} color={colors.textSecondary} />
              <Text style={[styles.yearBtnText, tabularNumsStyle]}>{viewYear - 1}</Text>
            </Pressable>
            <Pressable
              onPress={handleNextYear}
              hitSlop={6}
              testID="calendar-next-year"
              accessibilityRole="button"
              accessibilityLabel="Tahun berikutnya"
              style={({ pressed }) => [styles.yearBtn, pressed && styles.navBtnPressed]}
            >
              <Text style={[styles.yearBtnText, tabularNumsStyle]}>{viewYear + 1}</Text>
              <Ionicons name="play-forward" size={12} color={colors.textSecondary} />
            </Pressable>
          </View>

          <Pressable
            onPress={handleJumpToday}
            hitSlop={6}
            testID="calendar-today-btn"
            accessibilityRole="button"
            accessibilityLabel="Lompat ke hari ini"
            style={({ pressed }) => [styles.todayBtn, pressed && styles.todayBtnPressed]}
          >
            <Ionicons name="today-outline" size={14} color={colors.primary} />
            <Text style={styles.todayBtnText}>Hari Ini</Text>
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS_ID.map((dayLabel) => (
            <View key={dayLabel} style={styles.weekdayCell}>
              <Text style={styles.weekdayText}>{dayLabel}</Text>
            </View>
          ))}
        </View>

        <View style={styles.grid}>
          {weeks.map((week, weekIdx) => (
            <View key={`week-${viewYear}-${viewMonth}-${weekIdx}`} style={styles.weekRow}>
              {week.map((cell, colIdx) => {
                if (!cell) {
                  return (
                    <View
                      key={`empty-${weekIdx}-${colIdx}`}
                      style={styles.dayCellSlot}
                    />
                  );
                }

                const isStart = startDate !== null && cell.iso === startDate;
                const isEnd = effectiveEnd !== null && cell.iso === effectiveEnd;
                const isEndpoint = isStart || isEnd;
                const isSingleDay = startDate !== null && effectiveEnd === startDate;
                const isInRange =
                  startDate !== null &&
                  endDate !== null &&
                  cell.iso > startDate &&
                  cell.iso < endDate;
                const isToday = cell.iso === todayIso;

                return (
                  <Pressable
                    key={cell.iso}
                    onPress={() => handleSelectDay(cell.iso)}
                    testID={`calendar-day-${cell.iso}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.day} ${MONTHS_FULL_ID[viewMonth]} ${viewYear}`}
                    accessibilityState={{ selected: isEndpoint || isInRange }}
                    style={styles.dayCellSlot}
                  >
                    {isInRange ? <View style={styles.rangeFullBand} /> : null}
                    {isStart && !isSingleDay ? (
                      <View style={styles.rangeRightBand} />
                    ) : null}
                    {isEnd && !isSingleDay ? (
                      <View style={styles.rangeLeftBand} />
                    ) : null}

                    <View
                      style={[
                        styles.dayPill,
                        isToday && !isEndpoint && styles.dayPillToday,
                        isEndpoint && styles.dayPillSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          tabularNumsStyle,
                          isInRange && styles.dayTextInRange,
                          isToday && !isEndpoint && styles.dayTextToday,
                          isEndpoint && styles.dayTextSelected,
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryChip: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  summaryChipFilled: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  summaryChipActive: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  summaryChipLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryChipValue: {
    ...typography.bodyBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textPrimary,
  },
  summaryChipHint: {
    color: colors.primaryDark,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnPressed: {
    backgroundColor: colors.primarySoft,
  },
  monthTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
    flex: 1,
  },
  quickNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  yearStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  yearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.canvas,
    borderWidth: 1,
    borderColor: colors.border,
  },
  yearBtnText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  todayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  todayBtnPressed: {
    opacity: 0.85,
  },
  todayBtnText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.primaryDark,
  },
  weekdayRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.xs + 2,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  grid: {
    gap: 2,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayCellSlot: {
    flex: 1,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rangeFullBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 3,
    bottom: 3,
    backgroundColor: colors.primarySoft,
  },
  rangeRightBand: {
    position: 'absolute',
    left: '50%',
    right: 0,
    top: 3,
    bottom: 3,
    backgroundColor: colors.primarySoft,
  },
  rangeLeftBand: {
    position: 'absolute',
    left: 0,
    right: '50%',
    top: 3,
    bottom: 3,
    backgroundColor: colors.primarySoft,
  },
  dayPill: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayPillToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  dayPillSelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  dayTextInRange: {
    color: colors.primaryDark,
    fontWeight: '600',
  },
  dayTextToday: {
    color: colors.primary,
    fontWeight: '700',
  },
  dayTextSelected: {
    color: colors.card,
    fontWeight: '700',
  },
  footerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  footerBtn: {
    flex: 1,
  },
  footerBtnPrimary: {
    flex: 1.4,
  },
});
