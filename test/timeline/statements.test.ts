import { assert, describe, test } from 'orca/testing'
import { readdir, readFile } from 'node:fs/promises'
import { SQL } from '../../src/timeline/orca.ts'

/** The columns that hold conversations, or whatever else somebody wrote, as JSON. */
const JSON_COLUMNS = ['payload_json', 'record_json', 'data', 'actor', 'w.effects', 'e.value']
/** All that may come out of them: times, ids, states, and who sent something. And the name of a session. */
const JSON_FIELDS = [
  '$.body.startedAt', '$.body.durationMs', '$.observedAt', '$.body.resolution.resolvedAt',
  '$.body.typedBy.by', '$.body.from.kind', '$.body.origin', '$.body.command',
  '$.to', '$.kind', '$.action', '$.conversationName', '$.provider'
]
/** Looks for a session's name in it, and only yes or no comes back. */
const COMPARED = ['typed']
/** Every other word of the statements that is not SQL's own: tables, columns and the names given to them. */
const WORDS = new Set(`
  journal_chat_state journal_items agent_session_records provider_links sessions messages dispatch_contexts worker_dispatches
  question_threads worker_terminal_resources item_events items item_links json_each
  session_id workspace_id epoch last_sequence adopted_native_id sequence item_id lifecycle_state turn_completed_at turn_marker hidden
  subagent_row ordinal kind message_role turn_item_id provider_session_id orca_session_id execution_host id cwd session_row_id role ts
  assignee_orca_session_id creator_orca_session_id dispatched_at completed_at status follow_up_of_dispatch_id worktree_id dispatch_id
  created_at answered_at closed_at owner_dispatch_id release_completed_at sqlite_master type item_uid uid number owner_bot_id title ref
  name found started lasted at typed sender origin command resolved session creator follows workspace made count d w e l i agent message turn
`.trim().split(/\s+/))
const KEYWORDS = new Set('SELECT FROM WHERE AND AS IN IS NOT NULL ORDER BY LIMIT LEFT JOIN ON EXISTS LIKE max min'.split(' '))

describe('no text of a conversation is ever asked for', () => {
  for (const [name, sql] of Object.entries(SQL)) {
    if (COMPARED.includes(name)) continue
    test(`the statement "${name}"`, () => {
      assert.match(sql, /^SELECT /)
      assert.ok(!/;|\bUNION\b|(?<!count\()\*/i.test(sql))
      const left = sql.replace(/json_(?:extract|type)\(([\w.]+), '([^']+)'\)/g, (_, column: string, field: string) => {
        assert.ok(JSON_COLUMNS.includes(column) && JSON_FIELDS.includes(field), `${column} ${field}`)
        // Of who did something with an item only whether it was a person or a bot.
        if (column === 'actor') assert.equal(field, '$.kind')
        return ' '
      })
      const words = left.replace('json_each(w.effects)', 'json_each').replace(/'[^']*'/g, ' ').match(/[A-Za-z_]\w*/g) ?? []
      assert.deepEqual(words.filter((word) => !KEYWORDS.has(word) && !WORDS.has(word)), [])
    })
  }

  test('the one that looks for a name in the messages says only yes or no', () => {
    // Everything before the last SELECT are steps in between; that one is only EXISTS OR EXISTS.
    const last = SQL.typed.slice(SQL.typed.lastIndexOf('    SELECT EXISTS ('))
    assert.match(last, /^    SELECT EXISTS \(SELECT 1 FROM name n, message m WHERE instr\([^]*\) > 0\)\n      OR EXISTS \(SELECT 1 FROM done n WHERE [^]*\)\)\) AS found$/)
    assert.match(SQL.typed, /^WITH RECURSIVE\n/)
    assert.equal(SQL.typed.match(/\$\.text/g)!.length, 1)
  })

  test('a title is only asked for of an item of a bot, never of a session', () => {
    assert.deepEqual(Object.entries(SQL).filter(([, sql]) => /\btitle\b/.test(sql)).map(([name]) => name), ['title'])
    assert.match(SQL.title, /^SELECT title FROM items WHERE number = \?$/)
  })

  test('these are all the statements: nothing else in the plugin opens a database of Orca or asks it something', async () => {
    const sources = new URL('../../src/', import.meta.url)
    const files = (await readdir(sources.pathname)).concat((await readdir(new URL('timeline/', sources).pathname)).map((name) => `timeline/${name}`))
    const opening: string[] = []
    for (const file of files.filter((name) => name.endsWith('.ts') && !name.endsWith('.d.ts'))) {
      const code = await readFile(new URL(file, sources).pathname, 'utf8')
      if (/new [\w.]*DatabaseSync\(/.test(code)) opening.push(file)
      for (const [, asked] of code.matchAll(/(?:\.prepare|\bdb!?\.exec)\(([^)]*)\)/g)) {
        assert.match(asked!, /^(SQL\.\w+|'PRAGMA journal_mode'|'BEGIN EXCLUSIVE')$/, `${file}: ${asked}`)
      }
    }
    // store.ts opens only its own lock.
    assert.deepEqual(opening.sort(), ['timeline/orca.ts', 'timeline/store.ts'])
    const reader = await readFile(new URL('timeline/orca.ts', sources).pathname, 'utf8')
    assert.ok(reader.includes('new this.deps.sqlite.DatabaseSync(isOpen ? path : address, { readOnly: true })'))
    assert.equal(reader.match(/DatabaseSync\(/g)!.length, 1)
  })
})
