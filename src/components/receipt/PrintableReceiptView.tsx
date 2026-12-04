import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  colors,
  spacing,
  tabularNumsStyle,
  typography,
} from '../../constants/theme';
import type {
  PaymentMethod,
  StoreSettings,
  Transaction,
  TransactionDetail,
  TransactionItem,
} from '../../types/models';
import { formatRupiah } from '../../utils/currency';
import { formatReceiptDateTime } from '../../utils/date';

interface PrintableReceiptViewProps {
  detail: TransactionDetail;
  settings: StoreSettings;
}

function normalizeDetail(detail: TransactionDetail): {
  tx: Transaction;
  items: TransactionItem[];
} {
  const maybeWrapped = detail as unknown as {
    transaction?: Transaction;
    items?: TransactionItem[];
  };
  if (maybeWrapped.transaction) {
    return {
      tx: maybeWrapped.transaction,
      items: maybeWrapped.items ?? [],
    };
  }
  return {
    tx: detail,
    items: detail.items ?? [],
  };
}

function getPaymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'Tunai';
    case 'QRIS':
      return 'QRIS';
    case 'TRANSFER':
      return 'Transfer Bank';
  }
}

export const PrintableReceiptView: React.FC<PrintableReceiptViewProps> = ({
  detail,
  settings,
}) => {
  const { tx, items } = normalizeDetail(detail);

  return (
    <View style={styles.paper}>
      {settings.logo_path ? (
        <Image
          source={{ uri: settings.logo_path }}
          style={styles.logo}
          resizeMode="contain"
        />
      ) : null}

      <Text style={styles.storeName}>{settings.store_name.toUpperCase()}</Text>
      {settings.address ? <Text style={styles.storeMeta}>{settings.address}</Text> : null}
      {settings.phone ? <Text style={styles.storeMeta}>Telp: {settings.phone}</Text> : null}

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.metaLabel}>No: {tx.receipt_no}</Text>
        <Text style={styles.metaLabel}>{formatReceiptDateTime(tx.created_at)}</Text>
      </View>
      {tx.customer_name ? (
        <Text style={styles.metaLabel}>Pelanggan: {tx.customer_name}</Text>
      ) : null}
      {tx.table_no ? <Text style={styles.metaLabel}>Meja: {tx.table_no}</Text> : null}

      <View style={styles.divider} />

      {items.map((item) => {
        const title = item.variant_name
          ? `${item.product_name} (${item.variant_name})`
          : item.product_name;
        return (
          <View key={String(item.id)} style={styles.itemBlock}>
            <Text style={styles.itemTitle}>{title}</Text>
            <View style={styles.row}>
              <Text style={[styles.itemQty, tabularNumsStyle]}>
                {item.qty} {item.unit_type} x {formatRupiah(item.unit_price, false)}
              </Text>
              <Text style={[styles.itemSubtotal, tabularNumsStyle]}>
                {formatRupiah(item.subtotal, false)}
              </Text>
            </View>
          </View>
        );
      })}

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.summaryLabel}>Subtotal</Text>
        <Text style={[styles.summaryValue, tabularNumsStyle]}>
          {formatRupiah(tx.subtotal)}
        </Text>
      </View>

      {tx.discount_amount > 0 ? (
        <View style={styles.row}>
          <Text style={styles.summaryLabel}>Diskon</Text>
          <Text style={[styles.summaryValue, tabularNumsStyle]}>
            -{formatRupiah(tx.discount_amount)}
          </Text>
        </View>
      ) : null}

      {tx.tax_amount > 0 ? (
        <View style={styles.row}>
          <Text style={styles.summaryLabel}>PPN ({tx.tax_rate}%)</Text>
          <Text style={[styles.summaryValue, tabularNumsStyle]}>
            {formatRupiah(tx.tax_amount)}
          </Text>
        </View>
      ) : null}

      <View style={[styles.row, styles.totalRow]}>
        <Text style={styles.totalLabel}>TOTAL</Text>
        <Text style={[styles.totalValue, tabularNumsStyle]}>
          {formatRupiah(tx.total_amount)}
        </Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.row}>
        <Text style={styles.summaryLabel}>Bayar ({getPaymentLabel(tx.payment_method)})</Text>
        <Text style={[styles.summaryValue, tabularNumsStyle]}>
          {formatRupiah(tx.paid_amount)}
        </Text>
      </View>

      {tx.payment_method === 'CASH' ? (
        <View style={styles.row}>
          <Text style={styles.summaryLabel}>Kembalian</Text>
          <Text style={[styles.summaryValue, tabularNumsStyle]}>
            {formatRupiah(tx.change_amount)}
          </Text>
        </View>
      ) : null}

      {tx.payment_note ? (
        <Text style={styles.metaLabel}>Catatan: {tx.payment_note}</Text>
      ) : null}

      <View style={styles.divider} />

      {settings.footer_note ? (
        <Text style={styles.footerNote}>{settings.footer_note}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  paper: {
    width: 320,
    backgroundColor: colors.card,
    padding: spacing.lg,
    gap: 4,
  },
  logo: {
    width: 72,
    height: 48,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  storeName: {
    ...typography.h2,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  storeMeta: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  divider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderStyle: 'dashed',
    marginVertical: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemBlock: {
    marginBottom: 4,
  },
  itemTitle: {
    ...typography.bodyBold,
    fontSize: 13,
    color: colors.textPrimary,
  },
  itemQty: {
    ...typography.caption,
    color: colors.textSecondary,
    paddingLeft: spacing.sm,
  },
  itemSubtotal: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  summaryLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryValue: {
    ...typography.caption,
    color: colors.textPrimary,
  },
  totalRow: {
    marginTop: 4,
  },
  totalLabel: {
    ...typography.bodyBold,
    color: colors.textPrimary,
  },
  totalValue: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  footerNote: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
