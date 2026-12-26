// Without a browser: said, counted as skipped, and with the switch an error.
import { execFile } from 'node:child_process'
import { assert, test } from 'orca/testing'

const run = (env: Record<string, string>) =>
  new Promise<{ ok: boolean; count: (what: string) => number }>((done) => {
    // The options of this run bring `orca/testing` along; the one that says it is a test file of another run does not go with it.
    const args = [...process.execArgv.filter((each) => !each.startsWith('--test')), '--test-reporter=tap', new URL('./resize.test.ts', import.meta.url).pathname]
    const options = { env: { HOME: process.env.HOME, PATH: process.env.PATH, PLUGIN_TEST_BROWSER: '/no/such/browser', ...env }, maxBuffer: 4_000_000, encoding: 'utf8' as const, windowsHide: true }
    execFile(process.execPath, args, options, (error, out) => done({ ok: !error, count: (what) => Number(new RegExp(`^# ${what} (\\d+)$`, 'm').exec(out)?.[1]) }))
  })

test('drawings that nobody could look at are skipped, not passed', async () => {
  const { ok, count } = await run({})
  // What is left is the one that closes the browser.
  assert.deepEqual([ok, count('pass'), count('fail')], [true, 1, 0])
  assert.ok(count('skipped') > 5)
})
test('with the switch a missing browser is an error', async () => {
  const { ok, count } = await run({ PLUGIN_TEST_NEEDS_BROWSER: '1' })
  assert.deepEqual([ok, count('skipped')], [false, 0])
  assert.ok(count('fail') > 5)
})
