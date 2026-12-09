import { Platform } from 'react-native';
import { DB_NAME } from '../constants/config';
import { checkpointDatabase, resetDatabaseInstance } from '../db/database';
import { initDatabase, resetMigrationState } from '../db/migrations';
import { getDateKeyYyyymmdd } from '../utils/date';

const REQUIRED_TABLES = [
  'store_settings',
  'categories',
  'products',
  'product_variants',
  'customers',
  'transactions',
  'transaction_items',
] as const;

// Base64 encoding of 16-byte SQLite header: "SQLite format 3\0"
const SQLITE_MAGIC_HEADER_BASE64 = 'U1FMaXRlIGZvcm1hdCAzAA==';
const MAX_BACKUP_FILE_BYTES = 100 * 1024 * 1024; // 100 MB upper bound to prevent storage exhaustion
const WEB_STORAGE_KEY = 'laciloka_sqlite_web_v1';

interface BackupValidationResult {
  valid: boolean;
  error?: string;
}

export interface PickedBackupResult {
  ok: boolean;
  canceled?: boolean;
  fileUri?: string;
  fileName?: string;
  message: string;
}

interface NativeRnfsModule {
  DownloadDirectoryPath?: string;
  DocumentDirectoryPath?: string;
  mkdir: (path: string) => Promise<void>;
  copyFile: (src: string, dest: string) => Promise<void>;
  read: (path: string, length: number, position: number, encoding?: string) => Promise<string>;
  unlink: (path: string) => Promise<void>;
  exists: (path: string) => Promise<boolean>;
  stat?: (path: string) => Promise<{ size: number | string }>;
}

interface NativeFileSystemLegacy {
  documentDirectory: string | null;
  cacheDirectory: string | null;
  makeDirectoryAsync: (uri: string, opts?: { intermediates?: boolean }) => Promise<void>;
  copyAsync: (opts: { from: string; to: string }) => Promise<void>;
  deleteAsync: (uri: string, opts?: { idempotent?: boolean }) => Promise<void>;
}

interface NativeSqliteModule {
  defaultDatabaseDirectory?: string;
  openDatabaseSync: (name: string) => {
    getAllSync: <T>(sql: string) => T[];
    closeSync: () => void;
  };
}

function getNativeDbDir(): string {
   
  const SQLite = require('expo-sqlite') as NativeSqliteModule;
  return (SQLite.defaultDatabaseDirectory ?? '').replace(/^file:\/\//, '').replace(/\/+$/, '');
}

function getNativeDbPath(): string {
  const dir = getNativeDbDir();
  return dir ? `${dir}/${DB_NAME}` : DB_NAME;
}

async function unlinkIfExists(RNFS: NativeRnfsModule, filePath: string): Promise<void> {
  try {
    if (await RNFS.exists(filePath)) {
      await RNFS.unlink(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

export async function exportDatabaseBackup(): Promise<{
  ok: boolean;
  filePath?: string;
  message: string;
}> {
  const fileName = `LaciLoka_Backup_${getDateKeyYyyymmdd()}.db`;

  if (Platform.OS === 'web') {
    try {
      const raw =
        typeof localStorage !== 'undefined' ? localStorage.getItem(WEB_STORAGE_KEY) ?? '{}' : '{}';
      if (typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([raw], { type: 'application/json;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${fileName}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
      return {
        ok: true,
        filePath: `${fileName}.json`,
        message: 'Backup database berhasil diunduh.',
      };
    } catch {
      return { ok: false, message: 'Gagal mengunduh backup database di browser.' };
    }
  }

  try {
    // Flush WAL frames into laciloka.db so no recent transactions or products are missed
    checkpointDatabase();

     
    const RNFS = require('react-native-fs') as NativeRnfsModule;
     
    const FileSystem = require('expo-file-system/legacy') as NativeFileSystemLegacy;

    const sourcePath = getNativeDbPath();
    if (!(await RNFS.exists(sourcePath))) {
      return { ok: false, message: 'File database utama tidak ditemukan.' };
    }

    const docDir = FileSystem.documentDirectory;
    if (!docDir) {
      return { ok: false, message: 'Direktori penyimpanan internal tidak tersedia.' };
    }

    // Always write to app internal storage (valid on Android 10-15 and for expo-sharing FileProvider)
    const internalDirUri = `${docDir}LaciLoka`;
    await FileSystem.makeDirectoryAsync(internalDirUri, { intermediates: true });
    const internalUri = `${internalDirUri}/${fileName}`;
    const internalPath = internalUri.replace(/^file:\/\//, '');
    await unlinkIfExists(RNFS, internalPath);
    await RNFS.copyFile(sourcePath, internalPath);

    // Best-effort copy to Downloads/LaciLoka/ (matching PRD) without failing on Android 11+ Scoped Storage
    let downloadsPath: string | null = null;
    try {
      if (RNFS.DownloadDirectoryPath) {
        const dlDir = `${RNFS.DownloadDirectoryPath}/LaciLoka`;
        await RNFS.mkdir(dlDir);
        const dlDest = `${dlDir}/${fileName}`;
        await unlinkIfExists(RNFS, dlDest);
        await RNFS.copyFile(internalPath, dlDest);
        downloadsPath = dlDest;
      }
    } catch {
      // Android 11-15 Scoped Storage may deny direct writes to Downloads; internal copy + Share handles it
    }

    try {
       
      const Sharing = require('expo-sharing') as {
        isAvailableAsync: () => Promise<boolean>;
        shareAsync: (uri: string, opts?: { mimeType?: string; dialogTitle?: string }) => Promise<void>;
      };
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(internalUri, {
          mimeType: 'application/x-sqlite3',
          dialogTitle: 'Simpan Backup Database LaciLoka',
        });
      }
    } catch {
      // Backup file is already safely written locally
    }

    const displayPath = downloadsPath ?? internalPath;
    return {
      ok: true,
      filePath: displayPath,
      message: downloadsPath
        ? `Backup disimpan di ${downloadsPath}`
        : 'Backup database berhasil dibuat dan siap disimpan melalui menu Bagikan.',
    };
  } catch {
    return { ok: false, message: 'Gagal membuat cadangan database.' };
  }
}

export async function validateBackupFile(fileUri: string): Promise<BackupValidationResult> {
  if (Platform.OS === 'web') {
    return { valid: true };
  }

  let tempDbPath: string | null = null;
  let cachedCandidatePath: string | null = null;
   
  const RNFS = require('react-native-fs') as NativeRnfsModule;

  try {
    let cleanPath = fileUri.replace(/^file:\/\//, '');

    if (fileUri.startsWith('content://')) {
       
      const FileSystem = require('expo-file-system/legacy') as NativeFileSystemLegacy;
      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        return { valid: false, error: 'Direktori sementara tidak tersedia.' };
      }
      const cachedUri = `${cacheDir}laciloka_candidate_${Date.now()}.db`;
      await FileSystem.copyAsync({ from: fileUri, to: cachedUri });
      cleanPath = cachedUri.replace(/^file:\/\//, '');
      cachedCandidatePath = cleanPath;
    }

    if (!(await RNFS.exists(cleanPath))) {
      return { valid: false, error: 'File backup tidak ditemukan.' };
    }

    if (RNFS.stat) {
      const fileStat = await RNFS.stat(cleanPath);
      const sizeBytes = Number(fileStat.size);
      if (Number.isFinite(sizeBytes) && sizeBytes > MAX_BACKUP_FILE_BYTES) {
        return {
          valid: false,
          error: 'Ukuran file backup terlalu besar (maksimal 100 MB).',
        };
      }
    }

    const headerBase64 = (await RNFS.read(cleanPath, 16, 0, 'base64')).trim();
    if (headerBase64 !== SQLITE_MAGIC_HEADER_BASE64) {
      return {
        valid: false,
        error: 'File bukan database SQLite yang valid.',
      };
    }

    // Copy candidate into expo-sqlite directory under a temporary DB name so openDatabaseSync opens it reliably
     
    const SQLite = require('expo-sqlite') as NativeSqliteModule;
    const dbDir = getNativeDbDir();
    if (!dbDir) {
      return { valid: false, error: 'Direktori database tidak ditemukan.' };
    }

    const tempDbName = `laciloka_validate_${Date.now()}.db`;
    tempDbPath = `${dbDir}/${tempDbName}`;
    await RNFS.mkdir(dbDir);
    await unlinkIfExists(RNFS, tempDbPath);
    await RNFS.copyFile(cleanPath, tempDbPath);

    const tempDb = SQLite.openDatabaseSync(tempDbName);
    try {
      const tables = tempDb.getAllSync<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table'"
      );
      const tableNames = new Set(tables.map((t) => t.name));
      for (const req of REQUIRED_TABLES) {
        if (!tableNames.has(req)) {
          return {
            valid: false,
            error: `Struktur database tidak lengkap (tabel "${req}" tidak ditemukan).`,
          };
        }
      }

      const integrityRows = tempDb.getAllSync<{ quick_check: string }>('PRAGMA quick_check');
      const isIntact =
        integrityRows.length === 1 &&
        typeof integrityRows[0]?.quick_check === 'string' &&
        integrityRows[0].quick_check.toLowerCase() === 'ok';
      if (!isIntact) {
        return {
          valid: false,
          error: 'File backup database rusak atau korup (gagal cek integritas SQLite).',
        };
      }
      return { valid: true };
    } finally {
      tempDb.closeSync();
    }
  } catch {
    return {
      valid: false,
      error: 'Gagal membaca atau memvalidasi file backup database.',
    };
  } finally {
    if (tempDbPath) {
      await unlinkIfExists(RNFS, tempDbPath);
      await unlinkIfExists(RNFS, `${tempDbPath}-wal`);
      await unlinkIfExists(RNFS, `${tempDbPath}-shm`);
    }
    if (cachedCandidatePath) {
      await unlinkIfExists(RNFS, cachedCandidatePath);
    }
  }
}

export async function pickAndValidateBackupFile(): Promise<PickedBackupResult> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      message: 'Restore file .db hanya tersedia di perangkat Android.',
    };
  }

  try {
     
    const DocumentPicker = require('expo-document-picker') as {
      getDocumentAsync: (opts?: {
        type?: string | string[];
        copyToCacheDirectory?: boolean;
      }) => Promise<{
        canceled: boolean;
        assets?: Array<{ uri: string; name?: string; size?: number }>;
      }>;
    };

    const picked = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
    });

    if (picked.canceled || !picked.assets || picked.assets.length === 0) {
      return {
        ok: false,
        canceled: true,
        message: 'Pemilihan file backup dibatalkan.',
      };
    }

    const asset = picked.assets[0];
    if (typeof asset.size === 'number' && asset.size > MAX_BACKUP_FILE_BYTES) {
      return {
        ok: false,
        message: 'Ukuran file backup terlalu besar (maksimal 100 MB).',
      };
    }
    const validation = await validateBackupFile(asset.uri);
    if (!validation.valid) {
      return {
        ok: false,
        message: validation.error ?? 'File backup tidak valid.',
      };
    }

    return {
      ok: true,
      fileUri: asset.uri,
      fileName: asset.name ?? asset.uri.split('/').pop() ?? 'backup.db',
      message: 'File backup valid dan siap dipulihkan.',
    };
  } catch {
    return {
      ok: false,
      message: 'Gagal memilih file backup database.',
    };
  }
}

export async function applyDatabaseBackup(
  fileUri: string
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      message: 'Restore file .db hanya tersedia di perangkat Android.',
    };
  }

  try {
    const validation = await validateBackupFile(fileUri);
    if (!validation.valid) {
      return { ok: false, message: validation.error ?? 'File backup tidak valid.' };
    }

    let cleanSrc = fileUri.replace(/^file:\/\//, '');
    let cachedSrcPath: string | null = null;
    const destPath = getNativeDbPath();
    const rollbackPath = `${destPath}.bak`;

     
    const RNFS = require('react-native-fs') as NativeRnfsModule;

    if (fileUri.startsWith('content://')) {
       
      const FileSystem = require('expo-file-system/legacy') as NativeFileSystemLegacy;
      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        return { ok: false, message: 'Direktori sementara tidak tersedia untuk restore.' };
      }
      const cachedUri = `${cacheDir}laciloka_restore_${Date.now()}.db`;
      await FileSystem.copyAsync({ from: fileUri, to: cachedUri });
      cleanSrc = cachedUri.replace(/^file:\/\//, '');
      cachedSrcPath = cleanSrc;
    }

    // Flush WAL and back up live database before overwriting so failed restore can roll back
    checkpointDatabase();
    resetDatabaseInstance();

    await unlinkIfExists(RNFS, rollbackPath);
    const hadLiveDb = await RNFS.exists(destPath);
    if (hadLiveDb) {
      await RNFS.copyFile(destPath, rollbackPath);
    }

    try {
      await unlinkIfExists(RNFS, `${destPath}-wal`);
      await unlinkIfExists(RNFS, `${destPath}-shm`);
      await unlinkIfExists(RNFS, destPath);

      await RNFS.copyFile(cleanSrc, destPath);

      await unlinkIfExists(RNFS, `${destPath}-wal`);
      await unlinkIfExists(RNFS, `${destPath}-shm`);

      resetMigrationState();
      initDatabase();
      await unlinkIfExists(RNFS, rollbackPath);
    } catch (restoreErr) {
      resetDatabaseInstance();
      if (hadLiveDb && (await RNFS.exists(rollbackPath))) {
        await unlinkIfExists(RNFS, destPath);
        await RNFS.copyFile(rollbackPath, destPath);
        await unlinkIfExists(RNFS, rollbackPath);
        resetMigrationState();
        initDatabase();
      }
      throw restoreErr;
    } finally {
      if (cachedSrcPath) {
        await unlinkIfExists(RNFS, cachedSrcPath);
      }
    }

    return { ok: true, message: 'Database berhasil dipulihkan dari file backup.' };
  } catch {
    return { ok: false, message: 'Gagal memulihkan database dari file backup.' };
  }
}

export async function restoreDatabaseBackup(): Promise<{ ok: boolean; message: string }> {
  const picked = await pickAndValidateBackupFile();
  if (!picked.ok || !picked.fileUri) {
    return { ok: false, message: picked.message };
  }
  return applyDatabaseBackup(picked.fileUri);
}
