// The Node calls of avatar.ts, click.ts and their tests; the others are in node.d.ts.
declare module 'node:fs/promises' {
  interface Stats {
    readonly size: number
    readonly ino: number
    readonly mtimeMs: number
    isFile(): boolean
    isDirectory(): boolean
    isSymbolicLink(): boolean
  }
  interface FileHandle {
    stat(): Promise<Stats>
    read(buffer: Uint8Array, offset: number, length: number, position: number): Promise<{ bytesRead: number }>
    writeFile(text: string): Promise<void>
    sync(): Promise<void>
    close(): Promise<void>
  }
  export const constants: { readonly O_RDONLY: number; readonly O_NONBLOCK: number }
  export function open(path: string, flags: 'r' | 'r+' | 'wx' | 'a' | number, mode?: number): Promise<FileHandle>
  export function rename(from: string, to: string): Promise<void>
  export function link(from: string, to: string): Promise<void>
  export function copyFile(from: string, to: string): Promise<void>
  export function readdir(path: string): Promise<string[]>
  export function realpath(path: string): Promise<string>
  export function lstat(path: string): Promise<Stats>
  export function stat(path: string): Promise<Stats>
  export function mkdir(path: string, options: { recursive: true; mode?: number }): Promise<unknown>
  export function mkdtemp(prefix: string): Promise<string>
  export function appendFile(path: string, text: string): Promise<void>
  export function writeFile(path: string, data: string | Uint8Array): Promise<void>
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
  export function chmod(path: string, mode: number): Promise<void>
  export function symlink(target: string, path: string): Promise<void>
  export function rmdir(path: string): Promise<void>
  export function rm(path: string, options: { recursive: true; force: true }): Promise<void>
}
declare const Buffer: { from(bytes: Uint8Array): { toString(encoding: 'base64'): string } }
declare module 'node:path' {
  export function join(...parts: string[]): string
  export function relative(from: string, to: string): string
  export const sep: string
}
declare module 'node:url' {
  export function pathToFileURL(path: string): URL
}
declare module 'node:os' {
  export function tmpdir(): string
}
declare module 'node:crypto' {
  export function randomUUID(): string
}
// Only for `loadSqlite`, which says what it needs of it.
declare module 'node:sqlite' {}
