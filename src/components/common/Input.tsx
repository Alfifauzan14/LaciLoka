import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  helperText?: string;
  required?: boolean;
  leftAccessory?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputWrapperStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<TextStyle>;
}

function resolveInputMode(
  keyboardType: TextInputProps['keyboardType'],
  inputMode: TextInputProps['inputMode']
): TextInputProps['inputMode'] {
  if (inputMode) return inputMode;
  switch (keyboardType) {
    case 'numeric':
    case 'number-pad':
      return 'numeric';
    case 'decimal-pad':
      return 'decimal';
    case 'phone-pad':
      return 'tel';
    case 'email-address':
      return 'email';
    default:
      return undefined;
  }
}

export function Input({
  label,
  error,
  helperText,
  required = false,
  leftAccessory,
  rightAccessory,
  containerStyle,
  inputWrapperStyle,
  style,
  onFocus,
  onBlur,
  editable = true,
  keyboardType,
  inputMode,
  ...rest
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const resolvedInputMode = resolveInputMode(keyboardType, inputMode);

  const borderColor = error
    ? colors.danger
    : isFocused
      ? colors.primary
      : colors.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            borderColor,
            backgroundColor: editable ? colors.card : colors.canvas,
          },
          inputWrapperStyle,
        ]}
      >
        {leftAccessory ? <View style={styles.leftAccessory}>{leftAccessory}</View> : null}
        <TextInput
          accessibilityLabel={label}
          {...rest}
          keyboardType={keyboardType}
          inputMode={resolvedInputMode}
          editable={editable}
          placeholderTextColor={colors.textSecondary}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            !editable && styles.inputDisabled,
            style,
          ]}
        />
        {rightAccessory ? <View style={styles.rightAccessory}>{rightAccessory}</View> : null}
      </View>

      {error ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    ...typography.bodyBold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  required: {
    color: colors.danger,
  },
  inputWrapper: {
    minHeight: touchTarget.minHeight,
    borderWidth: 1,
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  leftAccessory: {
    marginRight: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightAccessory: {
    marginLeft: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    ...typography.body,
    flex: 1,
    color: colors.textPrimary,
    minHeight: touchTarget.minHeight - 2,
    paddingVertical: spacing.sm,
  },
  inputDisabled: {
    color: colors.textSecondary,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
    marginTop: spacing.xs,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
});
