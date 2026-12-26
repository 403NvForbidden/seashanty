// Orca's plugin typings do not include Node's, and this plugin takes no packages.
// Only the few Node calls used here are declared.
declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: {
      env: Record<string, string | undefined>
      maxBuffer: number
      encoding: 'utf8'
      windowsHide: boolean
    },
    done: (error: (Error & { code?: string | number | null }) | null, stdout: string) => void
  ): { kill(signal: 'SIGKILL'): boolean }
}
declare module 'node:crypto' {
  export function createHash(kind: 'sha256'): {
    update(data: string | Uint8Array): { digest(encoding: 'hex'): string }
  }
}
declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string
  export function mkdtempSync(prefix: string): string
  export function rmSync(path: string, options: { recursive: boolean }): void
}
declare const process: {
  readonly argv: readonly string[]
  readonly env: Record<string, string | undefined>
  readonly platform: string
  readonly execArgv: readonly string[]
  /** The program this runs in. */
  readonly execPath: string
  /** Signal 0 only asks whether the process is there; it throws when it is not. */
  kill(pid: number, signal: 0): boolean
  readonly stdout: { write(text: string): unknown }
  readonly stderr: { write(text: string): unknown }
  exitCode?: number
}
