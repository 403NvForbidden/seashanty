// Where Orca is looked for. With folders of its own: the real ones are never touched.
import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { causeOf, mayPass, type Cause } from '../src/ui/cause.ts'
import { wordsIn } from '../src/ui/words.ts'
import { COMMAND, findOrca, placesFor } from '../src/where.ts'
import { tempFolder } from './world.ts'

/** Two folders for apps, with an Orca in those named. */
async function mac(...withOrca: ('shared' | 'own')[]) {
  const root = await tempFolder()
  const app = { shared: join(root, 'Applications/Orca.app'), own: join(root, 'Users/me/Applications/Orca.app') }
  for (const each of withOrca) {
    await mkdir(join(app[each], COMMAND, '..'), { recursive: true })
    await writeFile(join(app[each], COMMAND), '#!/bin/sh\n')
    await chmod(join(app[each], COMMAND), 0o755)
  }
  return { ...app, places: [app.shared, app.own] }
}

test('only the two folders for apps, and never PATH', () => {
  assert.deepEqual(placesFor('/Users/me'), ['/Applications/Orca.app', '/Users/me/Applications/Orca.app'])
  assert.deepEqual(placesFor(undefined), ['/Applications/Orca.app'])
})
test('in either of them; in both, the one that started the plugin', async () => {
  for (const each of ['shared', 'own'] as const) {
    const at = await mac(each)
    assert.deepEqual(await findOrca('darwin', '/somewhere/node', at.places), { app: at[each] })
  }
  const both = await mac('shared', 'own')
  assert.deepEqual(await findOrca('darwin', '/somewhere/node', both.places), { app: both.shared })
  for (const each of ['shared', 'own'] as const) assert.deepEqual(await findOrca('darwin', `${both[each]}/Contents/MacOS/Orca`, both.places), { app: both[each] })
})
test('nowhere, only an empty folder of that name, or no Mac: it says which', async () => {
  const none = await mac()
  assert.deepEqual(await findOrca('darwin', '', none.places), { missing: 'no-orca' })
  await mkdir(join(none.shared, COMMAND), { recursive: true })
  assert.deepEqual(await findOrca('darwin', '', none.places), { missing: 'no-orca' })
  const there = await mac('shared')
  for (const platform of ['win32', 'linux']) assert.deepEqual(await findOrca(platform, '', there.places), { missing: 'not-mac' })
})
test('every reason has words of its own in both languages, and hope only where another try can help', () => {
  assert.deepEqual((['not-mac', 'no-orca', 'timeout', 'exit-code', 'orca-error', 'not-json', 'missing-field'] as const).map((each) => mayPass(causeOf(each))), [false, false, true, true, true, false, false])
  for (const { cannot } of [wordsIn('zh'), wordsIn('en')]) {
    const hints = (Object.keys(cannot) as Cause[]).map((cause) => cannot[cause].hint)
    assert.equal(new Set(hints).size, hints.length)
    for (const cause of Object.keys(cannot) as Cause[]) assert.ok(!cannot[cause].short.endsWith('.') && !cannot[cause].short.endsWith('。'))
  }
})
