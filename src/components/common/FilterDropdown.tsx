import React, { useMemo, useRef, useState } from 'react';
import {
  Modal as RNModal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Filter ringkas berbentuk tombol + menu dropdown ke bawah (posisi kanan).
 */
export function FilterDropdown({
  label,
  icon = 'funnel-outline',
  options,
  selectedKey,
  onSelect,
  accessibilityLabel,
  active = false,
  compact = false,
  testID,
  optionTestIDPrefix,
  style,
}: FilterDropdownProps): React.JSX.Element {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);

  const selectedOption = useMemo(
    () => options.find((option) => option.key === selectedKey),
    [options, selectedKey]
  );

  const handleOpen = () => {
    const node = triggerRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (width > 0 && height > 0) {
          setAnchor({ x, y, width, height });
        } else {
          setAnchor(null);
        }
        setOpen(true);
      });
    } else {
      setAnchor(null);
      setOpen(true);
    }
  };

  const handleSelect = (key: string) => {
    setOpen(false);
    onSelect(key);
  };

  const menuWidth = Math.min(260, Math.max(200, windowWidth - spacing.lg * 2));
  const rawTop = anchor ? anchor.y + anchor.height + 6 : 120;
  const maxMenuHeight = Math.max(160, Math.min(340, windowHeight - rawTop - spacing.lg));
  const menuTop = Math.min(rawTop, Math.max(spacing.lg, windowHeight - maxMenuHeight - spacing.lg));

  // Align right edge with the trigger when possible, clamped inside the screen
  const rawRight = anchor ? windowWidth - (anchor.x + anchor.width) : spacing.lg;
  const menuRight = Math.max(
    spacing.md,
    Math.min(rawRight, windowWidth - menuWidth - spacing.md)
  );

  return (
    <>
      <View ref={triggerRef} collapsable={false} style={[styles.triggerWrap, style]}>
        <Pressable
          onPress={handleOpen}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ expanded: open }}
          hitSlop={4}
          style={({ pressed }) => [
            styles.trigger,
            active && styles.triggerActive,
            pressed && styles.triggerPressed,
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
              ellipsizeMode="tail"
            >
              {label}
            </Text>
          )}
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={active ? colors.primary : colors.textSecondary}
          />
        </Pressable>
      </View>

      <RNModal
        visible={open}
        transparent
        animationType="none"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.portalRoot}>
          <Pressable
            style={styles.backdrop}
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Tutup menu filter"
          />

          <View
            testID={testID ? `${testID}-menu` : undefined}
            style={[
              styles.dropdownMenu,
              {
                top: menuTop,
                right: menuRight,
                width: menuWidth,
                maxHeight: maxMenuHeight,
              },
            ]}
          >
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {options.map((option, index) => {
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
                      index > 0 && styles.optionDivider,
                      pressed && styles.optionRowPressed,
                    ]}
                  >
                    {option.icon ? (
                      <Ionicons
                        name={option.icon}
                        size={17}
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
          </View>
        </View>
      </RNModal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerWrap: {
    flexShrink: 0,
    minWidth: 0,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    minWidth: 0,
  },
  triggerActive: {
    borderColor: colors.primary,
  },
  triggerPressed: {
    opacity: 0.85,
  },
  triggerText: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textPrimary,
    flex: 1,
    minWidth: 0,
  },
  triggerTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  portalRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.14)',
  },
  dropdownMenu: {
    position: 'absolute',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingVertical: spacing.xs,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 46,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  optionDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  optionRowPressed: {
    backgroundColor: colors.canvas,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  optionLabel: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  optionLabelWarning: {
    color: colors.warningText,
  },
  optionLabelSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
  optionHint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
