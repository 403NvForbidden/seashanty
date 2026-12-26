import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assert, hostError, test } from 'orca/testing'
import { isPageFolder, openPage, PAGE_FOLDER, parsePlaces, storageFile } from '../src/click.ts'
import { workspaceKeyOf } from '../src/read.ts'
import { COMMAND } from '../src/where.ts'
import { PAGE_EXTENSION, PLUGIN_ID } from '../src/self.ts'
import { HERE, LEAK, projectId } from './orca.ts'
import { botId, fresh, sessionId, start, type World } from './world.ts'

test('places: every form of a workspace id leads to one key; other hosts and odd rows are left out', () => {
  const agent = { orcaSessionId: sessionId(1), address: 'term_1' }
  const row = { hostId: 'local', worktreeId: 'r::/p', identity: { key: 'k' }, address: { worktree: 'form' }, agents: [agent] }
  const read = (worktrees: unknown) => parsePlaces(JSON.stringify({ result: { worktrees } }))
  const { byKey, keys } = read([
    row,
    { ...row, hostId: 'ssh:x', worktreeId: 'other' },
    { hostId: 'local', worktreeId: 'folder:1', botHome: true, agents: 3 },
    { hostId: 'local' },
    null
  ])
  const key = workspaceKeyOf('r::/p')
  assert.deepEqual([...keys.entries()], [
    ['r::/p', key], ['identity:k', key], ['form', key], ['folder:1', workspaceKeyOf('folder:1')]
  ])
  assert.deepEqual(byKey.get(key), { id: 'identity:k', botHome: false, addresses: new Map([[sessionId(1), 'term_1']]) })
  assert.equal(read([{ ...row, agents: [{ ...agent, address: '--flag' }] }]).byKey.get(key)!.addresses.size, 0)
  for (const text of ['{', 'null', '{"result":3}']) assert.equal(parsePlaces(text).byKey.size, 0)
  assert.equal(read('x').byKey.size, 0)
})

test("the page's own folder is known by its place and exact name, and that of a plugin before it only when it is told", () => {
  const at = (path: string, earlier?: string[]) => isPageFolder(`${projectId(1)}::${path}`, earlier)
  assert.ok(at(`/Users/x/Library/Application Support/orca/plugins-data/some-one.${PLUGIN_ID}/${PAGE_FOLDER}`))
  const before = ['local.before/Page', 'local.before/页']
  for (const name of before) assert.deepEqual([at(`/x/plugins-data/${name}`, before), at(`/x/plugins-data/${name}`)], [true, false], name)
  // Somebody's work, though it is in the data of a plugin.
  for (const path of ['/x/plugins-data/a.other/Page', '/x/plugins-data/local.before/Page/b', '/x/plugins-data/local.before/Page 2', '/x/plugins-data/not-local.before/Page', '/x/local.before/Page', `/Users/x/${PAGE_FOLDER}`, `/x/plugins-data/a.${PLUGIN_ID}`, `/x/plugins-data/a.${PLUGIN_ID}/${PAGE_FOLDER}/b`, `/x/plugins-data/a.${PLUGIN_ID}/${PAGE_FOLDER}2`]) {
    assert.ok(!at(path, before), path)
  }
})

test('first use: makes the empty file, has Orca add its folder once, and hides only that project', async () => {
  const w = await fresh()
  // Not ours: another folder, a Git project and another host, the last two at the very same path.
  w.projects.push(
    { id: 'theirs', name: 'x', kind: 'folder', hostId: 'local', path: w.root },
    { id: 'git', name: 'x', kind: 'git', hostId: 'local', path: w.pageFolder },
    { id: 'far', name: 'x', kind: 'folder', hostId: 'ssh:x', path: w.pageFolder }
  )
  w.rows.push({ ...w.row('identity:far', 'folder', w.pageFolder), hostId: 'ssh:x' })
  const t = await start(w)
  const open = () => t.worker.command('open')
  assert.equal(await open(), undefined)
  assert.deepEqual(await readdir(w.pageFolder), [`${PAGE_FOLDER}${PAGE_EXTENSION}`])
  const added = () => w.commands.filter((command) => command.startsWith('plugin'))
  assert.deepEqual(added(), [`plugin open local.${PLUGIN_ID} --editor ${join(w.pageFolder, `${PAGE_FOLDER}${PAGE_EXTENSION}`)} --json`])
  assert.deepEqual(t.host.callsOf('project.setHidden'), [{ projectId: 'page-project', hostId: 'local', hidden: true }])

  // From then on Orca knows the folder: nothing is added, and a project shown again stays shown.
  const page = w.projects.find((project) => project.id === 'page-project')!
  page.hidden = false
  const calls = t.host.calls.length
  assert.equal(await open(), undefined)
  assert.equal(added().length, 1)
  assert.deepEqual(t.host.calls.slice(calls).filter(({ method }) => !method.startsWith('storage')), [
    { method: 'workspace.list', params: undefined },
    { method: 'editor.open', params: { workspaceId: 'identity:page', path: `${PAGE_FOLDER}${PAGE_EXTENSION}` } },
    { method: 'workspace.open', params: { workspaceId: 'identity:page' } }
  ])
  assert.deepEqual(t.worker.refusals, [])
  assert.deepEqual(w.storage.get('pageFolder'), { hiddenProject: 'page-project' })

  // Not after a restart either, nor when Orca's list of workspaces is cut off.
  await t.worker.deactivate()
  w.rows = []
  const again = await start(w)
  assert.equal(await again.worker.command('open'), undefined)
  assert.equal(added().length, 2)
  assert.deepEqual(again.host.callsOf('project.setHidden'), [])
  // The owner removed it from Orca: what a press then adds is new, and is hidden.
  w.projects = w.projects.filter((project) => project !== page)
  w.rows = []
  await again.worker.command('open')
  assert.deepEqual(again.host.callsOf('project.setHidden'), [{ projectId: 'page-project-2', hostId: 'local', hidden: true }])
})

test('hiding is tried again with every press until Orca did it, and then never', async () => {
  const w = await fresh()
  let refuse = 2
  const hide = w.results()['project.setHidden'] as (params: object) => object
  const t = await start(w, {
    'project.setHidden': (params: object) => {
      if (refuse-- > 0) throw hostError('action_failed')
      return hide(params)
    }
  })
  for (let press = 0; press < 5; press++) {
    assert.equal(await t.worker.command('open'), undefined)
    w.projects[0]!.hidden = press >= 2 ? false : w.projects[0]!.hidden
  }
  assert.equal(t.host.callsOf('project.setHidden').length, 3)
})

test('the first press works while the first read still runs: storage is written first, so the folder is there', async () => {
  const w = await fresh()
  w.takes = 5_000
  const t = await start(w)
  assert.equal(await t.worker.command('open'), undefined)
  assert.equal(w.running, 1)
  w.pass(5_000)
})

test('the command is stopped at its time limit, and a newer press stops an older one', async () => {
  const w = await fresh()
  const t = await start(w)
  let aborted = false
  const deps = {
    host: t.backend['orca'].host,
    env: { HOME: '/fake', ORCA_USER_DATA_PATH: join(w.root, 'data') },
    hiddenProject: null,
    where: HERE,
    timeoutMs: 20,
    run: (command: { signal: AbortSignal }) =>
      new Promise<{ kind: 'not-started' }>((resolve) =>
        command.signal.addEventListener('abort', () => {
          aborted = true
          resolve({ kind: 'not-started' })
        })
      )
  }
  assert.deepEqual(await openPage({ ...deps, isOld: () => false }), { opened: false, hiddenProject: null })
  assert.ok(aborted)
  const calls = t.host.calls.length
  assert.equal((await openPage({ ...deps, isOld: () => true })).opened, true)
  assert.deepEqual(t.host.calls.slice(calls).map(({ method }) => method), ['workspace.list'])
})

test('a storage file, whatever is in it, means this is no first install', async () => {
  const w = await fresh()
  const env = { ORCA_USER_DATA_PATH: join(w.root, 'data') }
  assert.equal(await storageFile(env), 'none')
  await mkdir(join(w.root, 'data/plugins-data/someone.else'), { recursive: true })
  await writeFile(join(w.root, 'data/plugins-data/someone.else/storage.json'), '{}')
  await mkdir(w.dataFolder, { recursive: true })
  assert.equal(await storageFile(env), 'none')
  for (const text of ['{"set', '']) {
    await writeFile(join(w.dataFolder, 'storage.json'), text)
    assert.equal(await storageFile(env), 'there')
  }
  await mkdir(join(w.root, 'odd'), { recursive: true })
  await writeFile(join(w.root, 'odd/plugins-data'), '')
  assert.equal(await storageFile({ ORCA_USER_DATA_PATH: join(w.root, 'odd') }), 'unsure')
})

test('the command that adds the folder gets the few variables read.ts allows, and Orca by its full path', async () => {
  const w = await fresh()
  const run = w.run
  const seen: { file: string; env: object }[] = []
  w.run = (command) => {
    if (command.args[0] === 'plugin') seen.push({ file: command.file, env: command.env })
    return run(command)
  }
  const t = await start(w)
  await t.worker.command('open')
  assert.deepEqual(JSON.parse(JSON.stringify(seen)), [{ file: join(w.root, 'Orca.app', COMMAND), env: { HOME: '/fake', ORCA_USER_DATA_PATH: join(w.root, 'data') } }])
})

const page = (w: World) => join(w.pageFolder, `${PAGE_FOLDER}${PAGE_EXTENSION}`)

test('a file that is there is left as it is', async () => {
  const w = await fresh()
  await mkdir(w.pageFolder, { recursive: true })
  await writeFile(page(w), 'kept')
  const t = await start(w)
  assert.equal(await t.worker.command('open'), undefined)
  assert.ok(w.commands.at(-1)!.includes(page(w)))
  assert.equal(await readFile(page(w), 'utf8'), 'kept')
})

test('a link where the folder or the file should be is refused, and nothing is made behind it', async () => {
  const w = await fresh()
  const theirs = join(w.root, 'theirs')
  await mkdir(theirs, { recursive: true })
  await mkdir(w.dataFolder, { recursive: true })
  await symlink(theirs, w.pageFolder)
  const t = await start(w)
  assert.match(String(await t.worker.command('open')), /did not open/)
  assert.deepEqual(await readdir(theirs), [])

  const other = await fresh()
  await mkdir(other.pageFolder, { recursive: true })
  await writeFile(join(other.root, 'note'), 'x')
  await symlink(join(other.root, 'note'), page(other))
  const u = await start(other)
  assert.match(String(await u.worker.command('open')), /did not open/)
  for (const world of [w, other]) assert.ok(!world.commands.some((command) => command.startsWith('plugin')))
})

test('Orca refusing, or a broken link in the way: it says so, and logs no path', async () => {
  const w = await fresh()
  const t = await start(w, {
    'editor.open': () => {
      throw hostError('action_failed', `${LEAK}-path`)
    }
  })
  // editor.open refused: the command is tried instead.
  await t.worker.command('open')
  w.projects[0]!.hidden = false
  await t.worker.command('open')
  assert.equal(w.commands.filter((command) => command.startsWith('plugin')).length, 2)
  // The owner had shown the folder again: only a folder just added is hidden.
  assert.equal(t.host.callsOf('project.setHidden').length, 1)
  w.failing = 'plugin'
  assert.match(String(await t.worker.command('open')), /did not open/)
  assert.deepEqual(await t.worker.request('open', { kind: 'page', bot: botId(1) }), { ok: false, why: 'failed' })

  const bare = await fresh()
  await mkdir(bare.dataFolder, { recursive: true })
  await symlink('/no/such/place', bare.pageFolder)
  const u = await start(bare)
  assert.match(String(await u.worker.command('open')), /did not open/)
  assert.ok(!JSON.stringify([t.worker.logs, u.worker.logs]).includes('/'))
  assert.ok(t.worker.logs.includes('page-not-opened'))
})
