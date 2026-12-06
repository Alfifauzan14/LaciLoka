import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Input, Modal } from '../common';
import { colors, radius, spacing, touchTarget, typography } from '../../constants/theme';
import type { UnitDefinition, UnitGroup } from '../../constants/units';
import type { UnitType } from '../../types/models';

export interface UnitGroupSection {
  group: UnitGroup;
  title: string;
  items: UnitDefinition[];
}

export interface ProductFormModalsProps {
  unitPickerOpen: boolean;
  unitSearch: string;
  onChangeUnitSearch: (val: string) => void;
  groupedUnits: UnitGroupSection[];
  unitType: UnitType;
  onSelectUnit: (unit: UnitDefinition) => void;
  onCloseUnitPicker: () => void;
  categoryModalOpen: boolean;
  newCategoryName: string;
  categoryError: string | null;
  savingCategory: boolean;
  onChangeCategoryName: (val: string) => void;
  onCreateCategory: () => void;
  onCloseCategoryModal: () => void;
}

export function ProductFormModals({
  unitPickerOpen,
  unitSearch,
  onChangeUnitSearch,
  groupedUnits,
  unitType,
  onSelectUnit,
  onCloseUnitPicker,
  categoryModalOpen,
  newCategoryName,
  categoryError,
  savingCategory,
  onChangeCategoryName,
  onCreateCategory,
  onCloseCategoryModal,
}: ProductFormModalsProps) {
  return (
    <>
      <Modal
        visible={unitPickerOpen}
        onClose={onCloseUnitPicker}
        title="Pilih Satuan Produk"
        subtitle="Cari satuan eceran, grosir kemasan, apotek, atau timbang"
        testID="unit-picker-modal"
      >
        <View style={styles.unitModalBody}>
          <View style={styles.unitSearchWrap}>
            <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
            <TextInput
              value={unitSearch}
              onChangeText={onChangeUnitSearch}
              placeholder="Cari renceng, dus, lusin, kodi, kg, strip..."
              placeholderTextColor={colors.textSecondary}
              accessibilityLabel="Cari satuan produk"
              testID="unit-search-input"
              style={styles.unitSearchInput}
            />
            {unitSearch.length > 0 ? (
              <Pressable
                onPress={() => onChangeUnitSearch('')}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Hapus pencarian satuan"
              >
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            style={styles.unitPickerList}
            contentContainerStyle={styles.unitPickerListContent}
            keyboardShouldPersistTaps="handled"
          >
            {groupedUnits.length === 0 ? (
              <Text style={styles.unitEmptyText}>
                Satuan &quot;{unitSearch.trim()}&quot; tidak ditemukan.
              </Text>
            ) : (
              groupedUnits.map((section) => (
                <View key={section.group} style={styles.unitGroupSection}>
                  <Text style={styles.unitGroupHeader}>{section.title}</Text>
                  <View style={styles.unitGroupItems}>
                    {section.items.map((unit) => {
                      const active = unitType === unit.value;
                      return (
                        <Pressable
                          key={unit.value}
                          onPress={() => onSelectUnit(unit)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          accessibilityLabel={unit.label}
                          style={({ pressed }) => [
                            styles.unitOptionRow,
                            active && styles.unitOptionRowActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.flex1}>
                            <Text
                              style={[
                                styles.unitOptionTitle,
                                active && styles.unitOptionTitleActive,
                              ]}
                            >
                              {unit.label}
                            </Text>
                            <Text style={styles.unitOptionHint} numberOfLines={2}>
                              {unit.calcHint}
                            </Text>
                          </View>
                          {active ? (
                            <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={categoryModalOpen}
        onClose={onCloseCategoryModal}
        title="Tambah Kategori Baru"
      >
        <View style={styles.modalBody}>
          <Input
            label="Nama Kategori"
            value={newCategoryName}
            onChangeText={onChangeCategoryName}
            placeholder="Contoh: Minuman Dingin"
            error={categoryError}
          />
          <View style={styles.modalActions}>
            <Button
              title="Batal"
              variant="outline"
              onPress={onCloseCategoryModal}
              style={styles.flex1}
            />
            <Button
              title="Simpan"
              onPress={onCreateCategory}
              loading={savingCategory}
              style={styles.flex1}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  unitModalBody: {
    gap: spacing.md,
  },
  unitSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.canvas,
  },
  unitSearchInput: {
    flex: 1,
    ...typography.body,
    color: colors.textPrimary,
    paddingVertical: spacing.xs,
  },
  unitPickerList: {
    maxHeight: 360,
  },
  unitPickerListContent: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  unitEmptyText: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  unitGroupSection: {
    gap: spacing.xs,
  },
  unitGroupHeader: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  unitGroupItems: {
    gap: spacing.xs,
  },
  unitOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  unitOptionRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  unitOptionTitle: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  unitOptionTitleActive: {
    color: colors.primary,
  },
  unitOptionHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.85,
  },
  modalBody: {
    gap: spacing.md,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
});
