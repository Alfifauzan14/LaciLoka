import { Platform } from 'react-native';
import type { Transaction } from '../types/models';
import { getDateKeyYyyymmdd } from '../utils/date';

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number | null | undefined): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Prevent CSV Formula Injection (Excel/Sheets) on text cells while keeping numeric values & bare '-' intact
  if (typeof value === 'string' && str !== '-' && CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(transactions: Transaction[]): string {
  const paidTransactions = transactions.filter((tx) => tx.status === 'PAID');
  const headers = [
    'No Struk',
    'Tanggal',
    'Pelanggan',
    'Meja',
    'Metode Bayar',
    'Status',
    'Subtotal',
    'PPN',
    'Total',
    'HPP',
    'Laba',
  ];

  const rows = paidTransactions.map((tx) =>
    [
      tx.receipt_no,
      tx.created_at,
      tx.customer_name ?? '-',
      tx.table_no ?? '-',
      tx.payment_method,
      tx.status,
      tx.subtotal,
      tx.tax_amount,
      tx.total_amount,
      tx.total_cost,
      tx.profit_amount,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  // UTF-8 BOM for clean Excel / Google Sheets Indonesian compatibility
  return `\uFEFF${headers.join(',')}\n${rows.join('\n')}`;
}

function sanitizeDatePart(dateStr: string): string {
  const cleaned = dateStr.replace(/[^0-9]/g, '').slice(0, 8);
  return cleaned || getDateKeyYyyymmdd();
}

export async function exportTransactionsCsv(
  transactions: Transaction[],
  startDate: string,
  endDate: string
): Promise<{ ok: boolean; filePath?: string; message: string }> {
  const paidTransactions = transactions.filter((tx) => tx.status === 'PAID');
  if (paidTransactions.length === 0) {
    return {
      ok: false,
      message: 'Tidak ada transaksi lunas pada periode ini untuk diekspor.',
    };
  }

  const csvContent = buildTransactionsCsv(paidTransactions);
  const fileName = `Laporan_LaciLoka_${sanitizeDatePart(startDate)}_${sanitizeDatePart(endDate)}.csv`;

  if (Platform.OS === 'web') {
    try {
      if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
      return {
        ok: true,
        filePath: fileName,
        message: 'Laporan CSV berhasil diunduh.',
      };
    } catch {
      return {
        ok: false,
        message: 'Gagal mengunduh file CSV di browser.',
      };
    }
  }

  try {
     
    const FileSystem = require('expo-file-system/legacy') as {
      documentDirectory: string | null;
      makeDirectoryAsync: (uri: string, opts?: { intermediates?: boolean }) => Promise<void>;
      writeAsStringAsync: (uri: string, contents: string) => Promise<void>;
    };

    const docDir = FileSystem.documentDirectory;
    if (!docDir) {
      return {
        ok: false,
        message: 'Direktori penyimpanan internal tidak tersedia.',
      };
    }

    const internalDirUri = `${docDir}LaciLoka`;
    await FileSystem.makeDirectoryAsync(internalDirUri, { intermediates: true });
    const internalUri = `${internalDirUri}/${fileName}`;
    await FileSystem.writeAsStringAsync(internalUri, csvContent);

    // Best-effort copy to Downloads/LaciLoka for devices that permit direct Downloads write
    let downloadsPath: string | null = null;
    try {
       
      const RNFS = require('react-native-fs') as {
        DownloadDirectoryPath?: string;
        mkdir: (path: string) => Promise<void>;
        writeFile: (path: string, content: string, encoding?: string) => Promise<void>;
      };
      if (RNFS.DownloadDirectoryPath) {
        const dlDir = `${RNFS.DownloadDirectoryPath}/LaciLoka`;
        await RNFS.mkdir(dlDir);
        const dlFile = `${dlDir}/${fileName}`;
        await RNFS.writeFile(dlFile, csvContent, 'utf8');
        downloadsPath = dlFile;
      }
    } catch {
      // Android 11+ Scoped Storage may block direct Downloads writes; internal copy + Share handles it
    }

    try {
       
      const Sharing = require('expo-sharing') as {
        isAvailableAsync: () => Promise<boolean>;
        shareAsync: (uri: string, opts?: { mimeType?: string; dialogTitle?: string }) => Promise<void>;
      };
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(internalUri, {
          mimeType: 'text/csv',
          dialogTitle: 'Bagikan Laporan CSV',
        });
      }
    } catch {
      // Share sheet dismissal or unavailability does not fail the export
    }

    const displayPath = downloadsPath ?? internalUri.replace(/^file:\/\//, '');
    return {
      ok: true,
      filePath: displayPath,
      message: downloadsPath
        ? `Laporan CSV (${paidTransactions.length} transaksi lunas) disimpan di ${downloadsPath}`
        : `Laporan CSV (${paidTransactions.length} transaksi lunas) berhasil dibuat dan siap dibagikan.`,
    };
  } catch {
    return {
      ok: false,
      message: 'Gagal mengekspor laporan CSV. Periksa ruang penyimpanan perangkat.',
    };
  }
}
