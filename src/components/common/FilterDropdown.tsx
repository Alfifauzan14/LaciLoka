import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Modal } from './Modal';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';

export type FilterDropdownIcon = keyof typeof Ionicons.glyphMap;

export interface FilterDropdownOption {
  key: string;
  label: string;
  icon?: FilterDropdownIcon;
  hint?: string;
  tone?: 'default' | 'warning';
}

export interface FilterDropdownProps {
  /** Teks pada tombol pemicu, biasanya nama opsi yang sedang aktif. */
  label: string;
  icon?: FilterDropdownIcon;
  options: FilterDropdownOption[];
  selectedKey: string;
  onSelect: (key: string) => void;
  modalTitle: string;
  modalSubtitle?: string;
  accessibilityLabel: string;
  /** Tandai pemicu dengan warna brand saat filter non-default sedang aktif. */
  active?: boolean;
  /** Sembunyikan label teks (hanya ikon + chevron) untuk baris yang sangat sempit. */
  compact?: boolean;
  testID?: string;
  optionTestIDPrefix?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Filter ringkas berbentuk tombol + menu vertikal.
 * Dipakai agar baris filter kategori/periode tidak lagi memakan satu baris penuh.
 */
export function FilterDropdown({
  label,
  icon = 'funnel-outline',
  options,
  selectedKey,
  onSelect,
  modalTitle,
  modalSubtitle,
  accessibilityLabel,
  active = false,
  compact = false,
  testID,
  optionTestIDPrefix,
  style,
}: FilterDropdownProps): React.JSX.Element {
  const [open, setOpen] = useState(false);

  const selectedOption = useMemo(
    () => options.find((option) => option.key === selectedKey),
    [options, selectedKey]
  );

  const handleSelect = (key: string) => {
    setOpen(false);
    onSelect(key);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        style={({ pressed }) => [
          styles.trigger,
          active && styles.triggerActive,
          pressed && styles.triggerPressed,
          style,
        ]}
      >
        <Ionicons
          name={selectedOption?.icon ?? icon}
          size={16}
          color={active ? colors.primary : colors.textSecondary}
        />
        {compact ? null : (
          <Text
            style={[styles.triggerText, active && styles.triggerTextActive]}
            numberOfLines={1}
          >
            {label}
          </Text>
        )}
        <Ionicons
          name="chevron-down"
          size={14}
          color={active ? colors.primary : colors.textSecondary}
        />
      </Pressable>

      <Modal
        visible={open}
        onClose={() => setOpen(false)}
        title={modalTitle}
        subtitle={modalSubtitle}
        testID={testID ? `${testID}-menu` : undefined}
      >
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        >
          {options.map((option) => {
            const selected = option.key === selectedKey;
            const warning = option.tone === 'warning';
            return (
              <Pressable
                key={option.key}
                onPress={() => handleSelect(option.key)}
                testID={optionTestIDPrefix ? `${optionTestIDPrefix}-${option.key}` : undefined}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                style={({ pressed }) => [
                  styles.optionRow,
                  selected && styles.optionRowSelected,
                  pressed && styles.optionRowPressed,
                ]}
              >
                {option.icon ? (
                  <Ionicons
                    name={option.icon}
                    size={18}
                    color={
                      selected
                        ? colors.primary
                        : warning
                          ? colors.warningText
                          : colors.textSecondary
                    }
                  />
                ) : null}
                <View style={styles.optionTextWrap}>
                  <Text
                    style={[
                      styles.optionLabel,
                      warning && styles.optionLabelWarning,
                      selected && styles.optionLabelSelected,
                    ]}
                    numberOfLines={1}
                  >
                    {option.label}
                  </Text>
                  {option.hint ? (
                    <Text style={styles.optionHint} numberOfLines={2}>
                      {option.hint}
                    </Text>
                  ) : null}
                </View>
                {selected ? (
                  <Ionicons name="checkmark" size={18} color={colors.primary} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    flexShrink: 0,
  },
  triggerActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  triggerPressed: {
    opacity: 0.85,
  },
  triggerText: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  triggerTextActive: {
    color: colors.primary,
  },
  list: {
    maxHeight: 360,
  },
  listContent: {
    gap: spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRowSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  optionRowPressed: {
    backgroundColor: colors.canvas,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  optionLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  optionLabelWarning: {
    color: colors.warningText,
  },
  optionLabelSelected: {
    color: colors.primary,
  },
  optionHint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
