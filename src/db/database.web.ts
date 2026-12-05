import { getSqliteLocalTimestamp } from '../utils/date';
import type { DbAdapter, RunResult, SqlParam } from './database';

export type { DbAdapter, RunResult, SqlParam } from './database';

const STORAGE_KEY = 'laciloka_sqlite_web_v1';

type RowValue = string | number | null;
type Row = Record<string, RowValue>;

interface WebDbState {
  tables: Record<string, Row[]>;
  autoInc: Record<string, number>;
  defaults: Record<string, Record<string, RowValue | '__NOW__'>>;
}

function createEmptyState(): WebDbState {
  return { tables: {}, autoInc: {}, defaults: {} };
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (!inSingleQuote && ch === '-' && next === '-') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      if (inSingleQuote && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
    }
    if (!inSingleQuote && ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function splitCommaTopLevel(input: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inQuote = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (ch === "'") {
      if (inQuote && next === "'") {
        current += "''";
        i++;
        continue;
      }
      inQuote = !inQuote;
    } else if (!inQuote) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function stripQuotes(s: string): string {
  const t = s.trim();
  if (t.startsWith("'") && t.endsWith("'")) {
    return t.slice(1, -1).replace(/''/g, "'");
  }
  return t;
}

function parseTokenValue(token: string, params: SqlParam[], paramIdx: { value: number }): RowValue {
  const t = token.trim();
  if (t === '?') {
    const v = params[paramIdx.value++];
    return v === undefined ? null : v;
  }
  if (/^NULL$/i.test(t)) return null;
  if (/^datetime\s*\(\s*'now'\s*,\s*'localtime'\s*\)$/i.test(t)) {
    return getSqliteLocalTimestamp();
  }
  if (t.startsWith("'") && t.endsWith("'")) {
    return stripQuotes(t);
  }
  const num = Number(t);
  if (!Number.isNaN(num) && t !== '') return num;
  return t;
}

function resolveField(row: Row, expr: string): RowValue {
  const clean = expr.trim();
  if (clean in row) return row[clean];
  const dotIdx = clean.indexOf('.');
  if (dotIdx !== -1) {
    if (clean in row) return row[clean];
    const colOnly = clean.slice(dotIdx + 1);
    if (colOnly in row) return row[colOnly];
  }
  return null;
}

function evalScalarExpr(row: Row, expr: string, params: SqlParam[], paramIdx: { value: number }): RowValue {
  const e = expr.trim();
  if (e === '?') {
    const v = params[paramIdx.value++];
    return v === undefined ? null : v;
  }
  if (/^NULL$/i.test(e)) return null;
  if (e.startsWith("'") && e.endsWith("'")) return stripQuotes(e);
  if (/^-?\d+(\.\d+)?$/.test(e)) return Number(e);
  if (/^datetime\s*\(\s*'now'\s*,\s*'localtime'\s*\)$/i.test(e)) {
    return getSqliteLocalTimestamp();
  }

  const lowerMatch = /^LOWER\s*\((.+)\)$/i.exec(e);
  if (lowerMatch) {
    const inner = evalScalarExpr(row, lowerMatch[1], params, paramIdx);
    return inner === null ? null : String(inner).toLowerCase();
  }

  const substrMatch = /^substr\s*\((.+),\s*(\d+),\s*(\d+)\)$/i.exec(e);
  if (substrMatch) {
    const strVal = evalScalarExpr(row, substrMatch[1], params, paramIdx);
    const start = Math.max(0, Number(substrMatch[2]) - 1);
    const len = Number(substrMatch[3]);
    return strVal === null ? null : String(strVal).slice(start, start + len);
  }

  const strftimeMatch = /^strftime\s*\(\s*'(%[HmdY])'\s*,\s*(.+)\)$/i.exec(e);
  if (strftimeMatch) {
    const fmt = strftimeMatch[1];
    const val = evalScalarExpr(row, strftimeMatch[2], params, paramIdx);
    if (val === null) return null;
    const s = String(val);
    if (fmt === '%H') return s.slice(11, 13) || '00';
    if (fmt === '%Y') return s.slice(0, 4);
    if (fmt === '%m') return s.slice(5, 7);
    if (fmt === '%d') return s.slice(8, 10);
  }

  const castIntMatch = /^CAST\s*\((.+)\s+AS\s+INTEGER\)$/i.exec(e);
  if (castIntMatch) {
    const val = evalScalarExpr(row, castIntMatch[1], params, paramIdx);
    return val === null ? 0 : parseInt(String(val), 10) || 0;
  }

  const coalesceMatch = /^COALESCE\s*\((.+)\)$/i.exec(e);
  if (coalesceMatch) {
    const args = splitCommaTopLevel(coalesceMatch[1]);
    for (const arg of args) {
      const v = evalScalarExpr(row, arg, params, paramIdx);
      if (v !== null && v !== undefined) return v;
    }
    return null;
  }

  const caseMatch = /^CASE\s+WHEN\s+(.+?)\s+THEN\s+(.+?)\s+ELSE\s+(.+?)\s+END$/i.exec(e);
  if (caseMatch) {
    const cond = evalWhere(row, caseMatch[1], params, paramIdx);
    const thenVal = evalScalarExpr(row, caseMatch[2], params, paramIdx);
    const elseVal = evalScalarExpr(row, caseMatch[3], params, paramIdx);
    return cond ? thenVal : elseVal;
  }

  return resolveField(row, e);
}

function splitTopLevelKeyword(expr: string, keyword: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuote = false;
  let lastIdx = 0;
  const upper = expr.toUpperCase();
  const kwLen = keyword.length;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "'") {
      if (inQuote && expr[i + 1] === "'") {
        i++;
        continue;
      }
      inQuote = !inQuote;
    } else if (!inQuote) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && upper.startsWith(keyword, i)) {
        const prev = i === 0 ? ' ' : expr[i - 1];
        const next = i + kwLen >= expr.length ? ' ' : expr[i + kwLen];
        if (/\s|\(/.test(prev) && /\s|\(/.test(next)) {
          parts.push(expr.slice(lastIdx, i).trim());
          i += kwLen - 1;
          lastIdx = i + 1;
        }
      }
    }
  }
  parts.push(expr.slice(lastIdx).trim());
  return parts;
}

function stripOuterParens(expr: string): string {
  let s = expr.trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let inQuote = false;
    let wrapsAll = true;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "'") inQuote = !inQuote;
      else if (!inQuote) {
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0 && i < s.length - 1) {
            wrapsAll = false;
            break;
          }
        }
      }
    }
    if (!wrapsAll) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}

function likeMatch(value: RowValue, pattern: RowValue): boolean {
  if (value === null || pattern === null) return false;
  const escaped = String(pattern)
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(String(value));
}

function evalWhere(row: Row, whereClause: string, params: SqlParam[], paramIdx: { value: number }): boolean {
  const clean = stripOuterParens(whereClause);
  if (!clean) return true;

  const orParts = splitTopLevelKeyword(clean, 'OR');
  if (orParts.length > 1) {
    let matched = false;
    for (const part of orParts) {
      if (evalWhere(row, part, params, paramIdx)) {
        matched = true;
      }
    }
    return matched;
  }

  const andParts = splitTopLevelKeyword(clean, 'AND');
  if (andParts.length > 1) {
    let allMatched = true;
    for (const part of andParts) {
      if (!evalWhere(row, part, params, paramIdx)) {
        allMatched = false;
      }
    }
    return allMatched;
  }

  const isNullMatch = /^(.+?)\s+IS\s+NULL$/i.exec(clean);
  if (isNullMatch) {
    return evalScalarExpr(row, isNullMatch[1], params, paramIdx) === null;
  }

  const isNotNullMatch = /^(.+?)\s+IS\s+NOT\s+NULL$/i.exec(clean);
  if (isNotNullMatch) {
    return evalScalarExpr(row, isNotNullMatch[1], params, paramIdx) !== null;
  }

  const inMatch = /^(.+?)\s+IN\s*\((.+)\)$/i.exec(clean);
  if (inMatch) {
    const lhs = evalScalarExpr(row, inMatch[1], params, paramIdx);
    const items = splitCommaTopLevel(inMatch[2]).map((t) => evalScalarExpr(row, t, params, paramIdx));
    return items.some((item) => item === lhs);
  }

  const likeRegex = /^(.+?)\s+LIKE\s+(.+)$/i.exec(clean);
  if (likeRegex) {
    const lhs = evalScalarExpr(row, likeRegex[1], params, paramIdx);
    const rhs = evalScalarExpr(row, likeRegex[2], params, paramIdx);
    return likeMatch(lhs, rhs);
  }

  const compMatch = /^(.+?)\s*(<=|>=|<>|!=|=|<|>)\s*(.+)$/.exec(clean);
  if (compMatch) {
    const lhs = evalScalarExpr(row, compMatch[1], params, paramIdx);
    const op = compMatch[2];
    const rhs = evalScalarExpr(row, compMatch[3], params, paramIdx);

    if (lhs === null || rhs === null) {
      if (op === '!=' || op === '<>') return lhs !== rhs;
      return false;
    }

    switch (op) {
      case '=':
        return lhs === rhs;
      case '!=':
      case '<>':
        return lhs !== rhs;
      case '<':
        return lhs < rhs;
      case '<=':
        return lhs <= rhs;
      case '>':
        return lhs > rhs;
      case '>=':
        return lhs >= rhs;
      default:
        return false;
    }
  }

  return true;
}

class WebDatabaseAdapter implements DbAdapter {
  private state: WebDbState;

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): WebDbState {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as WebDbState;
          if (parsed && parsed.tables && parsed.autoInc) {
            return {
              tables: parsed.tables,
              autoInc: parsed.autoInc,
              defaults: parsed.defaults ?? {},
            };
          }
        }
      }
    } catch {
      // Fallback to fresh state
    }
    return createEmptyState();
  }

  private saveState(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch {
      // Ignore storage quota issues in restricted environments
    }
  }

  execSync(sql: string): void {
    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      this.executeSingle(stmt, []);
    }
    this.saveState();
  }

  runSync(sql: string, params: SqlParam[] = []): RunResult {
    const result = this.executeSingle(sql.trim(), params);
    this.saveState();
    return result.runResult;
  }

  getFirstSync<T>(sql: string, params: SqlParam[] = []): T | null {
    const rows = this.getAllSync<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  getAllSync<T>(sql: string, params: SqlParam[] = []): T[] {
    const result = this.executeSingle(sql.trim(), params);
    return result.rows as T[];
  }

  withTransactionSync(fn: () => void): void {
    const snapshot = deepClone(this.state);
    try {
      fn();
      this.saveState();
    } catch (err) {
      this.state = snapshot;
      this.saveState();
      throw err;
    }
  }

  private executeSingle(sql: string, params: SqlParam[]): { runResult: RunResult; rows: Row[] } {
    const clean = sql.replace(/;+$/, '').trim();
    if (!clean) {
      return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: [] };
    }

    const upper = clean.toUpperCase();
    if (
      upper.startsWith('PRAGMA') ||
      upper.startsWith('CREATE INDEX') ||
      upper.startsWith('BEGIN') ||
      upper === 'COMMIT' ||
      upper === 'ROLLBACK'
    ) {
      return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: [] };
    }

    if (upper.startsWith('CREATE TABLE')) {
      this.handleCreateTable(clean);
      return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: [] };
    }

    if (upper.startsWith('ALTER TABLE')) {
      this.handleAlterTable(clean);
      return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: [] };
    }

    if (upper.startsWith('INSERT')) {
      return { runResult: this.handleInsert(clean, params), rows: [] };
    }

    if (upper.startsWith('UPDATE')) {
      return { runResult: this.handleUpdate(clean, params), rows: [] };
    }

    if (upper.startsWith('DELETE')) {
      return { runResult: this.handleDelete(clean, params), rows: [] };
    }

    if (upper.startsWith('SELECT')) {
      return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: this.handleSelect(clean, params) };
    }

    return { runResult: { lastInsertRowId: 0, changes: 0 }, rows: [] };
  }

  private handleCreateTable(sql: string): void {
    const match = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(\w+)\s*\(([\s\S]+)\)$/i.exec(sql);
    if (!match) return;
    const tableName = match[1];
    const body = match[2];

    if (!this.state.tables[tableName]) {
      this.state.tables[tableName] = [];
    }
    if (this.state.autoInc[tableName] === undefined) {
      this.state.autoInc[tableName] = 1;
    }
    if (!this.state.defaults[tableName]) {
      this.state.defaults[tableName] = {};
    }

    const defs = splitCommaTopLevel(body);
    for (const def of defs) {
      if (/^(FOREIGN\s+KEY|PRIMARY\s+KEY|UNIQUE|CHECK|CONSTRAINT)/i.test(def)) continue;
      const colMatch = /^(\w+)\s+/.exec(def);
      if (!colMatch) continue;
      const colName = colMatch[1];
      const defaultMatch = /\bDEFAULT\s+((?:\([^)]+\))|(?:'(?:[^']|'')*')|(?:-?\d+(?:\.\d+)?)|NULL)/i.exec(def);
      if (defaultMatch) {
        const rawDef = defaultMatch[1].trim();
        if (/^\(datetime\('now',\s*'localtime'\)\)$/i.test(rawDef)) {
          this.state.defaults[tableName][colName] = '__NOW__';
        } else if (/^NULL$/i.test(rawDef)) {
          this.state.defaults[tableName][colName] = null;
        } else if (rawDef.startsWith("'") && rawDef.endsWith("'")) {
          this.state.defaults[tableName][colName] = stripQuotes(rawDef);
        } else {
          const n = Number(rawDef);
          this.state.defaults[tableName][colName] = Number.isNaN(n) ? rawDef : n;
        }
      } else {
        this.state.defaults[tableName][colName] = null;
      }
    }
  }

  private handleAlterTable(sql: string): void {
    const match = /^ALTER\s+TABLE\s+(\w+)\s+ADD\s+COLUMN\s+(\w+)\s+([\s\S]+)$/i.exec(sql);
    if (!match) return;
    const tableName = match[1];
    const colName = match[2];
    const rest = match[3];

    if (!this.state.defaults[tableName]) {
      this.state.defaults[tableName] = {};
    }
    if (colName in this.state.defaults[tableName]) {
      return;
    }

    let defaultValue: RowValue | '__NOW__' = null;
    const defaultMatch = /\bDEFAULT\s+((?:\([^)]+\))|(?:'(?:[^']|'')*')|(?:-?\d+(?:\.\d+)?)|NULL)/i.exec(rest);
    if (defaultMatch) {
      const rawDef = defaultMatch[1].trim();
      if (/^NULL$/i.test(rawDef)) {
        defaultValue = null;
      } else if (rawDef.startsWith("'") && rawDef.endsWith("'")) {
        defaultValue = stripQuotes(rawDef);
      } else {
        const n = Number(rawDef);
        defaultValue = Number.isNaN(n) ? rawDef : n;
      }
    }

    this.state.defaults[tableName][colName] = defaultValue;
    const rows = this.state.tables[tableName] ?? [];
    for (const row of rows) {
      if (!(colName in row)) {
        row[colName] = defaultValue === '__NOW__' ? getSqliteLocalTimestamp() : defaultValue;
      }
    }
  }

  private handleInsert(sql: string, params: SqlParam[]): RunResult {
    const match = /^INSERT\s+(?:OR\s+(IGNORE)\s+)?INTO\s+(\w+)\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]+)\)$/i.exec(sql);
    if (!match) return { lastInsertRowId: 0, changes: 0 };

    const isIgnore = Boolean(match[1]);
    const tableName = match[2];
    const cols = splitCommaTopLevel(match[3]).map((c) => c.trim());
    const valTokens = splitCommaTopLevel(match[4]);

    const rows = this.state.tables[tableName] ?? [];
    const defaults = this.state.defaults[tableName] ?? {};
    const paramIdx = { value: 0 };

    const newRow: Row = {};
    for (const [k, v] of Object.entries(defaults)) {
      newRow[k] = v === '__NOW__' ? getSqliteLocalTimestamp() : v;
    }

    cols.forEach((col, idx) => {
      newRow[col] = parseTokenValue(valTokens[idx] ?? 'NULL', params, paramIdx);
    });

    if (newRow.id === undefined || newRow.id === null) {
      const maxExisting = rows.reduce((m, r) => Math.max(m, Number(r.id ?? 0)), 0);
      const nextId = Math.max(this.state.autoInc[tableName] ?? 1, maxExisting + 1);
      newRow.id = nextId;
      this.state.autoInc[tableName] = nextId + 1;
    } else if (typeof newRow.id === 'number') {
      this.state.autoInc[tableName] = Math.max(this.state.autoInc[tableName] ?? 1, newRow.id + 1);
    }

    const duplicate = rows.some(
      (r) =>
        (newRow.id !== null && r.id === newRow.id) ||
        (tableName === 'categories' &&
          newRow.name !== null &&
          r.name === newRow.name) ||
        (tableName === 'transactions' &&
          newRow.receipt_no !== null &&
          r.receipt_no === newRow.receipt_no)
    );
    if (duplicate) {
      if (isIgnore) {
        return { lastInsertRowId: 0, changes: 0 };
      }
      throw new Error(`UNIQUE constraint failed: ${tableName}`);
    }

    rows.push(newRow);
    this.state.tables[tableName] = rows;
    return { lastInsertRowId: Number(newRow.id ?? 0), changes: 1 };
  }

  private handleUpdate(sql: string, params: SqlParam[]): RunResult {
    const match = /^UPDATE\s+(\w+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (!match) return { lastInsertRowId: 0, changes: 0 };

    const tableName = match[1];
    const setParts = splitCommaTopLevel(match[2]);
    const whereClause = match[3] ?? '';
    const rows = this.state.tables[tableName] ?? [];

    let changes = 0;
    for (const row of rows) {
      const paramIdx = { value: 0 };
      // Bind SET placeholders before WHERE to match SQL parameter order.
      const updates: Record<string, RowValue> = {};
      for (const part of setParts) {
        const eqIdx = part.indexOf('=');
        if (eqIdx === -1) continue;
        const col = part.slice(0, eqIdx).trim();
        const rhs = part.slice(eqIdx + 1).trim();

        const arithMatch = /^(\w+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)$/.exec(rhs);
        if (arithMatch) {
          const curVal = Number(row[arithMatch[1]] ?? 0);
          const delta = Number(parseTokenValue(arithMatch[3], params, paramIdx) ?? 0);
          updates[col] = arithMatch[2] === '+' ? curVal + delta : curVal - delta;
          continue;
        }

        const maxArithMatch = /^MAX\s*\(\s*0\s*,\s*(\w+)\s*([+-])\s*(\?|\d+(?:\.\d+)?)\s*\)$/i.exec(rhs);
        if (maxArithMatch) {
          const curVal = Number(row[maxArithMatch[1]] ?? 0);
          const delta = Number(parseTokenValue(maxArithMatch[3], params, paramIdx) ?? 0);
          const next = maxArithMatch[2] === '+' ? curVal + delta : curVal - delta;
          updates[col] = Math.max(0, next);
          continue;
        }

        updates[col] = parseTokenValue(rhs, params, paramIdx);
      }

      const matchesWhere = whereClause ? evalWhere(row, whereClause, params, paramIdx) : true;
      if (matchesWhere) {
        if (tableName === 'categories' && updates.name !== undefined && updates.name !== null) {
          const conflict = rows.some((other) => other !== row && other.name === updates.name);
          if (conflict) {
            throw new Error('UNIQUE constraint failed: categories.name');
          }
        }
        if (
          tableName === 'transactions' &&
          updates.receipt_no !== undefined &&
          updates.receipt_no !== null
        ) {
          const conflict = rows.some(
            (other) => other !== row && other.receipt_no === updates.receipt_no
          );
          if (conflict) {
            throw new Error('UNIQUE constraint failed: transactions.receipt_no');
          }
        }
        Object.assign(row, updates);
        changes++;
      }
    }

    return { lastInsertRowId: 0, changes };
  }

  private handleDelete(sql: string, params: SqlParam[]): RunResult {
    const match = /^DELETE\s+FROM\s+(\w+)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (!match) return { lastInsertRowId: 0, changes: 0 };

    const tableName = match[1];
    const whereClause = match[2] ?? '';
    const rows = this.state.tables[tableName] ?? [];

    const deletedIds: RowValue[] = [];
    const kept: Row[] = [];
    for (const row of rows) {
      const paramIdx = { value: 0 };
      const shouldDelete = whereClause ? evalWhere(row, whereClause, params, paramIdx) : true;
      if (shouldDelete) {
        deletedIds.push(row.id);
      } else {
        kept.push(row);
      }
    }

    this.state.tables[tableName] = kept;

    // Enforce foreign key cascades/set-nulls from schema.sql
    if (deletedIds.length > 0) {
      const idSet = new Set(deletedIds);
      if (tableName === 'categories') {
        for (const p of this.state.tables.products ?? []) {
          if (idSet.has(p.category_id)) p.category_id = null;
        }
      } else if (tableName === 'products') {
        this.state.tables.product_variants = (this.state.tables.product_variants ?? []).filter(
          (v) => !idSet.has(v.product_id)
        );
        for (const item of this.state.tables.transaction_items ?? []) {
          if (idSet.has(item.product_id)) item.product_id = null;
        }
      } else if (tableName === 'product_variants') {
        for (const item of this.state.tables.transaction_items ?? []) {
          if (idSet.has(item.variant_id)) item.variant_id = null;
        }
      } else if (tableName === 'customers') {
        for (const tx of this.state.tables.transactions ?? []) {
          if (idSet.has(tx.customer_id)) tx.customer_id = null;
        }
      } else if (tableName === 'transactions') {
        this.state.tables.transaction_items = (this.state.tables.transaction_items ?? []).filter(
          (item) => !idSet.has(item.transaction_id)
        );
      }
    }

    return { lastInsertRowId: 0, changes: deletedIds.length };
  }

  private handleSelect(sql: string, params: SqlParam[]): Row[] {
    const selectRegex =
      /^SELECT\s+([\s\S]+?)\s+FROM\s+(\w+)(?:\s+(?:AS\s+)?(\w+))?([\s\S]*)$/i.exec(sql);
    if (!selectRegex) return [];

    const selectColsRaw = selectRegex[1].trim();
    const baseTable = selectRegex[2];
    const baseAlias = selectRegex[3] && !/^(LEFT|WHERE|GROUP|ORDER|LIMIT)$/i.test(selectRegex[3])
      ? selectRegex[3]
      : baseTable;
    let remainder = selectRegex[4]?.trim() ?? '';
    if (selectRegex[3] && /^(LEFT|WHERE|GROUP|ORDER|LIMIT)$/i.test(selectRegex[3])) {
      remainder = `${selectRegex[3]} ${remainder}`.trim();
    }

    const joins: Array<{ table: string; alias: string; leftCol: string; rightCol: string }> = [];
    const joinRegex = /^LEFT\s+JOIN\s+(\w+)(?:\s+(?:AS\s+)?(\w+))?\s+ON\s+([\w.]+)\s*=\s*([\w.]+)/i;
    while (true) {
      const jm = joinRegex.exec(remainder);
      if (!jm) break;
      joins.push({
        table: jm[1],
        alias: jm[2] ?? jm[1],
        leftCol: jm[3],
        rightCol: jm[4],
      });
      remainder = remainder.slice(jm[0].length).trim();
    }

    let whereClause = '';
    let groupByClause = '';
    let orderByClause = '';
    let limitClause = '';

    const limitMatch = /\s+LIMIT\s+(\?|\d+)$/i.exec(` ${remainder}`);
    if (limitMatch) {
      limitClause = limitMatch[1];
      remainder = ` ${remainder}`.slice(0, limitMatch.index).trim();
    }

    const orderMatch = /\s+ORDER\s+BY\s+([\s\S]+)$/i.exec(` ${remainder}`);
    if (orderMatch) {
      orderByClause = orderMatch[1].trim();
      remainder = ` ${remainder}`.slice(0, orderMatch.index).trim();
    }

    const groupMatch = /\s+GROUP\s+BY\s+([\s\S]+)$/i.exec(` ${remainder}`);
    if (groupMatch) {
      groupByClause = groupMatch[1].trim();
      remainder = ` ${remainder}`.slice(0, groupMatch.index).trim();
    }

    const whereMatch = /^WHERE\s+([\s\S]+)$/i.exec(remainder);
    if (whereMatch) {
      whereClause = whereMatch[1].trim();
    }

    const baseRows = this.state.tables[baseTable] ?? [];
    let workingRows: Row[] = baseRows.map((r) => {
      const prefixed: Row = {};
      for (const [k, v] of Object.entries(r)) {
        prefixed[k] = v;
        prefixed[`${baseAlias}.${k}`] = v;
        prefixed[`${baseTable}.${k}`] = v;
      }
      return prefixed;
    });

    for (const join of joins) {
      const joinRows = this.state.tables[join.table] ?? [];
      const nextRows: Row[] = [];
      for (const row of workingRows) {
        const leftVal = resolveField(row, join.leftCol);
        const rightColName = join.rightCol.includes('.') ? join.rightCol.split('.')[1] : join.rightCol;
        const matches = joinRows.filter((jr) => leftVal !== null && jr[rightColName] === leftVal);
        if (matches.length === 0) {
          nextRows.push({ ...row });
        } else {
          for (const jr of matches) {
            const combined = { ...row };
            for (const [k, v] of Object.entries(jr)) {
              combined[`${join.alias}.${k}`] = v;
              combined[`${join.table}.${k}`] = v;
            }
            nextRows.push(combined);
          }
        }
      }
      workingRows = nextRows;
    }

    let consumedWhereParams = 0;
    if (whereClause) {
      workingRows = workingRows.filter((row) => {
        const paramIdx = { value: 0 };
        const ok = evalWhere(row, whereClause, params, paramIdx);
        consumedWhereParams = paramIdx.value;
        return ok;
      });
      if (workingRows.length === 0) {
        // Count ? placeholders in whereClause so LIMIT ? gets the right param
        consumedWhereParams = (whereClause.match(/\?/g) ?? []).length;
      }
    }

    const selectCols = splitCommaTopLevel(selectColsRaw);
    const hasAggregate = selectCols.some((c) => /\b(COUNT|SUM|MAX|MIN|AVG)\s*\(/i.test(c));

    let resultRows: Row[] = [];
    if (groupByClause || hasAggregate) {
      const groups = new Map<string, Row[]>();
      if (!groupByClause) {
        groups.set('__ALL__', workingRows);
      } else {
        const groupExprs = splitCommaTopLevel(groupByClause);
        for (const row of workingRows) {
          const key = groupExprs
            .map((ge) => String(evalScalarExpr(row, ge, params, { value: 0 }) ?? 'NULL'))
            .join('|');
          const arr = groups.get(key) ?? [];
          arr.push(row);
          groups.set(key, arr);
        }
      }

      for (const groupRows of groups.values()) {
        if (groupRows.length === 0 && groupByClause) continue;
        const out: Row = {};
        const sample = groupRows[0] ?? {};
        for (const colExpr of selectCols) {
          const { expr, alias } = this.splitAlias(colExpr);
          out[alias] = this.evalAggregateExpr(expr, groupRows, sample);
        }
        resultRows.push(out);
      }
    } else {
      for (const row of workingRows) {
        if (selectColsRaw === '*' || selectColsRaw === `${baseAlias}.*`) {
          const cleanRow: Row = {};
          for (const [k, v] of Object.entries(row)) {
            if (!k.includes('.')) cleanRow[k] = v;
          }
          resultRows.push(cleanRow);
        } else {
          const out: Row = {};
          for (const colExpr of selectCols) {
            if (colExpr.trim() === `${baseAlias}.*`) {
              for (const [k, v] of Object.entries(row)) {
                if (!k.includes('.')) out[k] = v;
              }
              continue;
            }
            const { expr, alias } = this.splitAlias(colExpr);
            out[alias] = evalScalarExpr(row, expr, params, { value: consumedWhereParams });
          }
          resultRows.push(out);
        }
      }
    }

    if (orderByClause) {
      const orderSpecs = splitCommaTopLevel(orderByClause).map((spec) => {
        const parts = spec.trim().split(/\s+/);
        const dir = parts[parts.length - 1]?.toUpperCase() === 'DESC' ? -1 : 1;
        const col =
          parts[parts.length - 1]?.toUpperCase() === 'DESC' ||
          parts[parts.length - 1]?.toUpperCase() === 'ASC'
            ? parts.slice(0, -1).join(' ')
            : spec.trim();
        return { col, dir };
      });

      resultRows.sort((a, b) => {
        for (const { col, dir } of orderSpecs) {
          const va = resolveField(a, col);
          const vb = resolveField(b, col);
          if (va === vb) continue;
          if (va === null) return 1;
          if (vb === null) return -1;
          return va < vb ? -1 * dir : 1 * dir;
        }
        return 0;
      });
    }

    if (limitClause) {
      const limitVal =
        limitClause === '?'
          ? Number(params[consumedWhereParams] ?? 0)
          : Number(limitClause);
      if (Number.isFinite(limitVal) && limitVal >= 0) {
        resultRows = resultRows.slice(0, limitVal);
      }
    }

    return resultRows;
  }

  private splitAlias(colExpr: string): { expr: string; alias: string } {
    const asMatch = /^([\s\S]+?)\s+AS\s+(\w+)$/i.exec(colExpr.trim());
    if (asMatch) {
      return { expr: asMatch[1].trim(), alias: asMatch[2].trim() };
    }
    const clean = colExpr.trim();
    const dotIdx = clean.lastIndexOf('.');
    return { expr: clean, alias: dotIdx !== -1 ? clean.slice(dotIdx + 1) : clean };
  }

  private evalAggregateExpr(expr: string, rows: Row[], sample: Row): RowValue {
    const e = expr.trim();

    const coalesceMatch = /^COALESCE\s*\((.+)\)$/i.exec(e);
    if (coalesceMatch) {
      const args = splitCommaTopLevel(coalesceMatch[1]);
      for (const arg of args) {
        const v = this.evalAggregateExpr(arg, rows, sample);
        if (v !== null && v !== undefined) return v;
      }
      return null;
    }

    if (/^COUNT\s*\(\s*\*\s*\)$/i.test(e)) {
      return rows.length;
    }

    const sumMatch = /^SUM\s*\((.+)\)$/i.exec(e);
    if (sumMatch) {
      if (rows.length === 0) return null;
      let total = 0;
      for (const r of rows) {
        const val = evalScalarExpr(r, sumMatch[1], [], { value: 0 });
        total += Number(val ?? 0);
      }
      return total;
    }

    const maxMatch = /^MAX\s*\((.+)\)$/i.exec(e);
    if (maxMatch) {
      if (rows.length === 0) return null;
      let best: RowValue = null;
      for (const r of rows) {
        const val = evalScalarExpr(r, maxMatch[1], [], { value: 0 });
        if (val !== null && (best === null || val > best)) best = val;
      }
      return best;
    }

    return evalScalarExpr(sample, e, [], { value: 0 });
  }
}

let webInstance: WebDatabaseAdapter | null = null;

export function getDb(): DbAdapter {
  if (!webInstance) {
    webInstance = new WebDatabaseAdapter();
  }
  return webInstance;
}

export const getDatabase = getDb;

export function checkpointDatabase(): void {
  // No-op on web storage adapter
}

export function resetDatabaseInstance(): void {
  webInstance = null;
}
