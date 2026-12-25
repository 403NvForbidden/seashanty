// The samples are made up from nothing. An answer saved from a real Orca would tell when somebody
// worked, even with its names replaced: so every time in them has to be in one invented day.
import { assert, test } from 'orca/testing'
import { sample } from './orca.ts'

const DAY = Date.parse('2026-01-10T00:00:00Z')
const isInDay = (ms: number) => ms >= DAY && ms < DAY + 86_400_000

/** Every time: a number of seconds or more digits since 1970, a date in words, or an id that holds one. */
export function timesIn(value: unknown, path = ''): { path: string; ms: number }[] {
  if (typeof value === 'number') return Math.abs(value) < 1e8 ? [] : [{ path, ms: value < 1e11 ? value * 1000 : value < 1e14 ? value : value / 1000 }]
  if (typeof value === 'string') {
    const dates = [...value.matchAll(/\d{4}-\d\d-\d\d(?:[T ][\d:.]+(?:Z|[+-]\d\d:?\d\d)?)?/g)].map(([text]) => Date.parse(text)).filter((ms) => !Number.isNaN(ms))
    const digits = [...value.matchAll(/(?<![\w-])1\d{9}(?:\d{3})?(?![\w-])/g)].map(([text]) => (text.length === 10 ? 1000 : 1) * Number(text))
    // The first 48 bits of a version 7 UUID are a time.
    const ids = [...value.matchAll(/\b([0-9a-f]{8})-([0-9a-f]{4})-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-/gi)].map(([, high, low]) => parseInt(`${high}${low}`, 16))
    return [...dates, ...digits, ...ids].map((ms) => ({ path, ms }))
  }
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inside]) => timesIn(inside, `${path}.${key}`))
}

test('every time in the samples is in one invented day of January 2026', () => {
  for (const name of ['worktree-ps', 'bot-list', 'bot-item-list']) {
    const times = timesIn(JSON.parse(sample(name)))
    assert.deepEqual(times.filter(({ ms }) => !isInDay(ms)), [], name)
    // Every five minutes: no day of anybody looks like that.
    for (const { ms, path } of times) assert.equal(ms % 300_000, 0, `${name}${path}`)
  }
  assert.ok(timesIn(JSON.parse(sample('worktree-ps'))).length > 20)
})
test('the search for times finds each way to write one', () => {
  const real = 1_700_000_000_000
  const found = (value: unknown) => timesIn({ at: value }).map(({ ms }) => ms)
  assert.deepEqual(found(real), [real])
  assert.deepEqual(found(real / 1000), [real])
  assert.deepEqual(found(real * 1000), [real])
  assert.deepEqual(found('2023-11-14T22:13:20Z'), [real])
  assert.deepEqual(found(`at ${real}`), [real])
  assert.deepEqual(found('018bcfe5-6800-7000-8000-000000000000'), [real])
  assert.deepEqual(found(300), [])
})
test('ids and names in the samples are made up', () => {
  for (const name of ['worktree-ps', 'bot-list', 'bot-item-list']) {
    const text = sample(name)
    assert.ok([...text.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)].every(([id]) => id.startsWith('00000000-0000-0000-0000-')), name)
    for (const [, key, value] of text.matchAll(/"(name|title|displayName|conversationName|prompt|text|preview|path|branch|description|botName)": "([^"]+)"/g)) {
      assert.match(value!, /^(fake-|Bots$)/, `${name}: ${key}`)
    }
  }
})
