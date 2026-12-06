import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';
import type { Customer } from '../../types/models';

export interface CustomerPickerModalProps {
  visible: boolean;
  customers: Customer[];
  selectedCustomer: Customer | null;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  onSelectCustomer: (customer: Customer | null) => void;
  onClose: () => void;
}

export function CustomerPickerModal({
  visible,
  customers,
  selectedCustomer,
  searchQuery,
  onChangeSearch,
  onSelectCustomer,
  onClose,
}: CustomerPickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['landscape', 'portrait']}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Pilih Pelanggan</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Tutup pilih pelanggan"
              style={styles.closeBtn}
            >
              <MaterialCommunityIcons name="close" size={22} color={colors.textPrimary} />
            </Pressable>
          </View>

          <TextInput
            value={searchQuery}
            onChangeText={onChangeSearch}
            placeholder="Cari nama atau nomor WA pelanggan..."
            placeholderTextColor={colors.textSecondary}
            style={styles.searchInput}
          />

          <Pressable
            onPress={() => {
              onSelectCustomer(null);
              onClose();
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedCustomer === null }}
            style={[styles.option, selectedCustomer === null && styles.optionActive]}
          >
            <Text style={styles.optionName}>Pelanggan Umum (Tanpa Nama)</Text>
          </Pressable>

          <FlatList
            data={customers}
            keyExtractor={(c) => String(c.id)}
            style={styles.list}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.emptyText}>Belum ada data pelanggan tersimpan.</Text>
            }
            renderItem={({ item }) => {
              const isSelected = selectedCustomer?.id === item.id;
              return (
                <Pressable
                  onPress={() => {
                    onSelectCustomer(item);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={[styles.option, isSelected && styles.optionActive]}
                >
                  <Text style={styles.optionName}>{item.name}</Text>
                  {item.phone ? <Text style={styles.optionPhone}>{item.phone}</Text> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  closeBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    ...typography.body,
    color: colors.textPrimary,
  },
  list: {
    maxHeight: 240,
  },
  option: {
    minHeight: touchTarget.minHeight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionName: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  optionPhone: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
});
