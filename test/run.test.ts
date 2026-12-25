// The one test that starts processes: harmless system ones, never Orca.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { assert, test } from 'orca/testing'
import { run } from '../src/run.ts'

const sh = (script: string, more: { args?: string[]; maxBuffer?: number; signal?: AbortSignal } = {}) =>
  run({
    file: '/bin/sh',
    args: ['-c', script, ...(more.args ?? [])],
    env: { PATH: '/bin:/usr/bin' },
    maxBuffer: more.maxBuffer ?? 1_000,
    signal: more.signal ?? new AbortController().signal
  })
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Asks again until it is true, for at most 5 s. */
async function until(check: () => boolean): Promise<boolean> {
  for (let tries = 0; tries < 250; tries++) {
    if (check()) return true
    await wait(20)
  }
  return false
}

test('output, and only the environment given', async () => {
  assert.deepEqual(await sh('echo "hi $HOME"'), { kind: 'ok', stdout: 'hi \n' })
})

test('a failure carries neither output, nor stderr, nor the command', async () => {
  assert.deepEqual(await sh('echo SECRET; echo SECRET >&2; exit 3'), { kind: 'exit' })
  assert.deepEqual(await sh('echo SECRET; kill -9 $$'), { kind: 'not-started' })
  assert.deepEqual(await sh('printf %02000d 0'), { kind: 'too-large' })
  const missing = { file: '/no/such/SECRET', args: [], env: {}, maxBuffer: 10, signal: new AbortController().signal }
  assert.deepEqual(await run(missing), { kind: 'not-started' })
})

test('at the timeout even a process that ignores SIGTERM is gone', async () => {
  const folder = mkdtempSync('/tmp/orca-plugin-test-')
  try {
    const stop = new AbortController()
    const file = `${folder}/pid`
    const outcome = sh('trap "" TERM; echo $$ > "$0"; exec sleep 30', { args: [file], signal: stop.signal })
    let pid = 0
    const started = await until(() => {
      try {
        pid = Number(readFileSync(file, 'utf8'))
      } catch {
        // Not written yet.
      }
      return pid > 0
    })
    assert.ok(started)
    const alive = () => {
      try {
        return process.kill(pid, 0)
      } catch {
        return false
      }
    }
    assert.ok(alive())
    stop.abort()
    assert.ok(await until(() => !alive()), 'still running')
    assert.deepEqual(await outcome, { kind: 'not-started' })
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('stopped before it began', async () => {
  assert.deepEqual(await sh('sleep 30', { signal: AbortSignal.abort() }), { kind: 'not-started' })
})
