// The Node calls of the browser tests; the others are in src/node.d.ts and src/node-worker.d.ts.
declare module 'node:child_process' {
  interface Readable {
    on(event: 'data', heard: (chunk: Uint8Array) => void): void
    ref(): void
    unref(): void
  }
  interface Writable {
    write(text: string): void
    unref(): void
  }
  export function spawn(
    file: string,
    args: readonly string[],
    options: { stdio: readonly ('ignore' | 'pipe')[] }
  ): {
    readonly stdio: readonly [null, null, null, Writable, Readable]
    on(event: 'error', heard: (error: Error) => void): void
    kill(signal: 'SIGKILL'): boolean
    unref(): void
  }
}
declare module 'node:fs' {
  export function existsSync(path: string): boolean
  export function readdirSync(path: string): string[]
  export function mkdirSync(path: string, options: { recursive: true }): void
  export function writeFileSync(path: string, data: string | Uint8Array): void
}
declare module 'node:fs/promises' {
  export function utimes(path: string, read: Date, changed: Date): Promise<void>
}
declare module 'node:http' {
  interface Request {
    readonly url: string
    on(event: 'data', heard: (chunk: Uint8Array) => void): void
    on(event: 'end', heard: () => void): void
  }
  interface Response {
    writeHead(status: number, headers: Record<string, string>): void
    end(body: string): void
  }
  export function createServer(answer: (request: Request, response: Response) => void): {
    listen(port: 0, host: '127.0.0.1', ready: () => void): void
    address(): { port: number }
    close(): void
    closeAllConnections(): void
    unref(): void
  }
}
declare module 'node:module' {
  /** From Node 22.13 on. */
  export const stripTypeScriptTypes: ((code: string) => string) | undefined
}
declare module 'node:zlib' {
  export function deflateSync(bytes: Uint8Array, options: { level: number }): Uint8Array
}
