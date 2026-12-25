// Node's own SQLite. Asked for only when it is needed: on a Node without it only the timeline is missing.
export interface Statement {
  all(...values: (string | number)[]): Record<string, unknown>[]
}
export interface Database {
  prepare(sql: string): Statement
  exec(sql: string): void
  close(): void
}
export interface Sqlite {
  DatabaseSync: new (path: string | URL, options?: { readOnly?: boolean }) => Database
}
export const loadSqlite = (): Promise<Sqlite | null> => import('node:sqlite').then((found) => found as unknown as Sqlite, () => null)
