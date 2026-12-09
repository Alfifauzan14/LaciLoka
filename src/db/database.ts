import * as SQLite from 'expo-sqlite';
import { DB_NAME } from '../constants/config';

export type SqlParam = string | number | null;

export interface RunResult {
  lastInsertRowId: number;
  changes: number;
}

export interface DbAdapter {
  execSync(sql: string): void;
  runSync(sql: string, params?: SqlParam[]): RunResult;
  getFirstSync<T>(sql: string, params?: SqlParam[]): T | null;
  getAllSync<T>(sql: string, params?: SqlParam[]): T[];
  withTransactionSync(fn: () => void): void;
}

let rawDbInstance: SQLite.SQLiteDatabase | null = null;
let dbInstance: DbAdapter | null = null;

export function getDb(): DbAdapter {
  if (dbInstance) return dbInstance;

  const rawDb = SQLite.openDatabaseSync(DB_NAME);
  rawDbInstance = rawDb;
  rawDb.execSync(
    'PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -8000;'
  );

  dbInstance = {
    execSync: (sql: string) => {
      rawDb.execSync(sql);
    },
    runSync: (sql: string, params: SqlParam[] = []) => {
      return rawDb.runSync(sql, params);
    },
    getFirstSync: <T>(sql: string, params: SqlParam[] = []) => {
      return rawDb.getFirstSync<T>(sql, params);
    },
    getAllSync: <T>(sql: string, params: SqlParam[] = []) => {
      return rawDb.getAllSync<T>(sql, params);
    },
    withTransactionSync: (fn: () => void) => {
      rawDb.withTransactionSync(fn);
    },
  };

  return dbInstance;
}

export const getDatabase = getDb;

export function checkpointDatabase(): void {
  if (!rawDbInstance) return;
  try {
    rawDbInstance.execSync('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch {
    // Ignore checkpoint errors if database is already closing
  }
}

export function resetDatabaseInstance(): void {
  if (rawDbInstance) {
    try {
      rawDbInstance.closeSync();
    } catch {
      // Ignore close errors when resetting stale handles
    }
  }
  rawDbInstance = null;
  dbInstance = null;
}
