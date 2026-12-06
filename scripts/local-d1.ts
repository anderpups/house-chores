import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

class LocalD1PreparedStatement {
  private readonly db: DatabaseSync;
  private readonly query: string;
  private readonly boundValues: SQLInputValue[];

  constructor(db: DatabaseSync, query: string, boundValues: SQLInputValue[] = []) {
    this.db = db;
    this.query = query;
    this.boundValues = boundValues;
  }

  bind(...values: unknown[]): D1PreparedStatement {
    const normalized = values.map((v) => {
      if (v === undefined) return null;
      if (typeof v === "boolean") return v ? 1 : 0;
      return v as SQLInputValue;
    });
    return new LocalD1PreparedStatement(
      this.db,
      this.query,
      normalized,
    ) as unknown as D1PreparedStatement;
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.query);
    const row = stmt.get(...this.boundValues) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName !== undefined) {
      return (row[colName] as T) ?? null;
    }
    return row as T;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.db.prepare(this.query);
    const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(this.query);
    if (isSelect) {
      const results = stmt.all(...this.boundValues) as T[];
      return this.wrapResult(results, 0, 0);
    }
    const info = stmt.run(...this.boundValues);
    return this.wrapResult([], Number(info.changes), Number(info.lastInsertRowid));
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    const stmt = this.db.prepare(this.query);
    const info = stmt.run(...this.boundValues);
    return this.wrapResult([], Number(info.changes), Number(info.lastInsertRowid));
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const res = await this.all<Record<string, unknown>>();
    return res.results.map((r) => Object.values(r) as unknown as T);
  }

  executeSync(): D1Result<unknown> {
    const stmt = this.db.prepare(this.query);
    const isSelect = /^\s*(SELECT|PRAGMA|WITH)\b/i.test(this.query);
    if (isSelect) {
      const results = stmt.all(...this.boundValues);
      return this.wrapResult(results, 0, 0);
    }
    const info = stmt.run(...this.boundValues);
    return this.wrapResult([], Number(info.changes), Number(info.lastInsertRowid));
  }

  private wrapResult<T>(results: T[], changes: number, lastRowId: number): D1Result<T> {
    return {
      results,
      success: true,
      meta: {
        duration: 0,
        size_after: 0,
        rows_read: results.length,
        rows_written: changes,
        last_row_id: lastRowId,
        changed_db: changes > 0,
        changes,
      },
    };
  }
}

export function createLocalD1Database(filename: string = ":memory:"): D1Database {
  if (filename !== ":memory:") {
    mkdirSync(dirname(filename), { recursive: true });
  }

  const sqlite = new DatabaseSync(filename);
  sqlite.exec("PRAGMA foreign_keys = ON;");

  const db = {
    prepare(query: string): D1PreparedStatement {
      return new LocalD1PreparedStatement(sqlite, query) as unknown as D1PreparedStatement;
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const out: D1Result<T>[] = [];
        for (const s of statements) {
          const internal = s as unknown as LocalD1PreparedStatement;
          out.push(internal.executeSync() as D1Result<T>);
        }
        sqlite.exec("COMMIT");
        return out;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(query: string): Promise<D1ExecResult> {
      sqlite.exec(query);
      return { count: 1, duration: 0 };
    },
    withSession(): D1DatabaseSession {
      return db as unknown as D1DatabaseSession;
    },
    async dump(): Promise<ArrayBuffer> {
      return new ArrayBuffer(0);
    },
  };

  return db as unknown as D1Database;
}
