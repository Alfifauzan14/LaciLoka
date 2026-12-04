import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'accent';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

const VARIANT_STYLES: Record<
  ButtonVariant,
  {
    bg: string;
    pressedBg: string;
    borderColor: string;
    textColor: string;
    spinnerColor: string;
  }
> = {
  primary: {
    bg: colors.primary,
    pressedBg: colors.primaryDark,
    borderColor: colors.primary,
    textColor: colors.card,
    spinnerColor: colors.card,
  },
  secondary: {
    bg: colors.primarySoft,
    pressedBg: colors.border,
    borderColor: colors.primarySoft,
    textColor: colors.primary,
    spinnerColor: colors.primary,
  },
  outline: {
    bg: colors.card,
    pressedBg: colors.canvas,
    borderColor: colors.border,
    textColor: colors.textPrimary,
    spinnerColor: colors.primary,
  },
  danger: {
    bg: colors.danger,
    pressedBg: colors.dangerText,
    borderColor: colors.danger,
    textColor: colors.card,
    spinnerColor: colors.card,
  },
  accent: {
    bg: colors.accent,
    pressedBg: colors.accentDark,
    borderColor: colors.accent,
    textColor: colors.textPrimary,
    spinnerColor: colors.textPrimary,
  },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  style,
  textStyle,
  testID,
  accessibilityLabel,
}: ButtonProps) {
  const palette = VARIANT_STYLES[variant];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.sizeLg : styles.sizeMd,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: isDisabled
            ? colors.disabledBg
            : pressed
              ? palette.pressedBg
              : palette.bg,
          borderColor: isDisabled ? colors.disabledBg : palette.borderColor,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={isDisabled ? colors.disabledText : palette.spinnerColor}
        />
      ) : (
        <View style={styles.content}>
          {leftIcon ? <View style={styles.iconLeft}>{leftIcon}</View> : null}
          <Text
            style={[
              styles.label,
              { color: isDisabled ? colors.disabledText : palette.textColor },
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {rightIcon ? <View style={styles.iconRight}>{rightIcon}</View> : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  sizeMd: {
    minHeight: touchTarget.minHeight,
    paddingVertical: spacing.sm,
  },
  sizeLg: {
    minHeight: 52,
    paddingVertical: spacing.md,
  },
  fullWidth: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: {
    marginRight: spacing.sm,
  },
  iconRight: {
    marginLeft: spacing.sm,
  },
  label: {
    ...typography.bodyBold,
    textAlign: 'center',
  },
});
