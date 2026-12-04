import { Linking, Platform } from 'react-native';
import type { PaymentMethod, StoreSettings, TransactionDetail } from '../types/models';
import { formatRupiah } from '../utils/currency';
import { formatReceiptDateTime } from '../utils/date';

function normalizeIndonesianPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'CASH':
      return 'Tunai';
    case 'QRIS':
      return 'QRIS';
    case 'TRANSFER':
      return 'Transfer Bank';
  }
}

function normalizeFileUri(uri: string): string {
  if (uri.startsWith('file://') || uri.startsWith('content://') || uri.startsWith('data:')) {
    return uri;
  }
  return `file://${uri}`;
}

export function formatReceiptText(tx: TransactionDetail, settings: StoreSettings): string {
  const lines: string[] = [`*${settings.store_name}*`];
  if (settings.address) lines.push(settings.address);
  if (settings.phone) lines.push(`Telp: ${settings.phone}`);
  lines.push('------------------------');
  lines.push(`No Struk : ${tx.receipt_no}`);
  lines.push(`Tanggal  : ${formatReceiptDateTime(tx.created_at)}`);
  if (tx.customer_name) {
    lines.push(`Pelanggan: ${tx.customer_name}`);
  }
  if (tx.table_no) {
    lines.push(`Meja     : ${tx.table_no}`);
  }
  lines.push('------------------------');

  for (const item of tx.items) {
    const title = item.variant_name
      ? `${item.product_name} (${item.variant_name})`
      : item.product_name;
    lines.push(title);
    lines.push(
      `  ${item.qty} ${item.unit_type} x ${formatRupiah(item.unit_price)} = ${formatRupiah(item.subtotal)}`
    );
  }

  lines.push('------------------------');
  lines.push(`Subtotal : ${formatRupiah(tx.subtotal)}`);
  if (tx.discount_amount > 0) {
    lines.push(`Diskon   : -${formatRupiah(tx.discount_amount)}`);
  }
  if (tx.tax_amount > 0) {
    lines.push(`PPN (${tx.tax_rate}%): ${formatRupiah(tx.tax_amount)}`);
  }
  lines.push(`*TOTAL   : ${formatRupiah(tx.total_amount)}*`);
  lines.push(`Bayar (${getPaymentMethodLabel(tx.payment_method)}): ${formatRupiah(tx.paid_amount)}`);
  if (tx.payment_method === 'CASH') {
    lines.push(`Kembali  : ${formatRupiah(tx.change_amount)}`);
  }
  if (tx.payment_note) {
    lines.push(`Catatan  : ${tx.payment_note}`);
  }

  if (settings.footer_note) {
    lines.push('');
    lines.push(settings.footer_note);
  }

  return lines.join('\n');
}

interface ReactNativeShareLike {
  Social?: {
    WHATSAPP?: string;
    Whatsapp?: string;
  };
  shareSingle?: (opts: {
    social: string;
    whatsAppNumber?: string;
    url?: string;
    type?: string;
    message?: string;
  }) => Promise<unknown>;
  open?: (opts: { url?: string; type?: string; message?: string }) => Promise<unknown>;
}

export async function shareReceiptToWhatsApp(
  tx: TransactionDetail,
  settings: StoreSettings,
  imageUri?: string | null
): Promise<{ ok: boolean; message?: string }> {
  const text = formatReceiptText(tx, settings);
  const normalizedPhone = tx.customer_phone ? normalizeIndonesianPhone(tx.customer_phone) : '';

  if (imageUri && Platform.OS !== 'web') {
    const shareUrl = normalizeFileUri(imageUri);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const rawShare = require('react-native-share') as {
        default?: ReactNativeShareLike;
      } & ReactNativeShareLike;
      const Share = rawShare.default ?? rawShare;
      const whatsappSocial = Share.Social?.WHATSAPP ?? Share.Social?.Whatsapp ?? 'whatsapp';

      if (normalizedPhone && typeof Share.shareSingle === 'function') {
        try {
          await Share.shareSingle({
            social: whatsappSocial,
            whatsAppNumber: normalizedPhone,
            url: shareUrl,
            type: 'image/png',
            message: text,
          });
          return { ok: true, message: 'Struk berhasil dibagikan ke WhatsApp pelanggan.' };
        } catch (singleErr) {
          const singleMsg = singleErr instanceof Error ? singleErr.message : '';
          if (singleMsg.toLowerCase().includes('cancel')) {
            return { ok: false, message: 'Pengiriman struk dibatalkan.' };
          }
          // Fall back to Share.open if direct WhatsApp single share fails
        }
      }

      if (typeof Share.open === 'function') {
        await Share.open({
          url: shareUrl,
          type: 'image/png',
          message: text,
        });
        return { ok: true, message: 'Struk berhasil dibagikan.' };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('cancel')) {
        return { ok: false, message: 'Pengiriman struk dibatalkan.' };
      }
      // Fall through to WhatsApp text URL if image share fails
    }
  }

  const encoded = encodeURIComponent(text);
  const waUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  try {
    await Linking.openURL(waUrl);
    return { ok: true, message: 'Membuka WhatsApp...' };
  } catch {
    return {
      ok: false,
      message: 'Tidak dapat membuka WhatsApp di perangkat ini.',
    };
  }
}
