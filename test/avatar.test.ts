import { execFile } from 'node:child_process'
import { mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { isSafeSvg, readBotFile, readPicture, readUpload, uploadCode } from '../src/avatar.ts'
import { codeOf, png } from './png.ts'
import { SVG, tempFolder } from './world.ts'

const PICTURES = 'Contents/Resources/app.asar.unpacked/out/renderer/assets'

async function home(text: string): Promise<string> {
  const folder = await tempFolder()
  await writeFile(join(folder, 'bot.json'), text)
  return folder
}
async function app(files: Record<string, string>): Promise<string> {
  const folder = await tempFolder()
  await mkdir(join(folder, PICTURES), { recursive: true })
  for (const [name, text] of Object.entries(files)) await writeFile(join(folder, PICTURES, name), text)
  return folder
}

test('a bot file gives its id and avatar code, and nothing else', async () => {
  assert.deepEqual(await readBotFile(await home('{"id":"b","avatar":"mascot:F1","name":"n"}')), { id: 'b', avatar: 'mascot:F1' })
  assert.deepEqual(await readBotFile(await home('{"id":"b","avatar":{"x":1}}')), { id: 'b', avatar: null })
  for (const text of ['{', 'null', '[]', '{"avatar":"mascot:F1"}', `{"id":"b","x":"${'x'.repeat(70_000)}"}`]) {
    assert.equal(await readBotFile(await home(text)), null)
  }
  assert.equal(await readBotFile('/no/such/folder'), null)
})

test('a link out of the home, or out of the Orca app, is not followed', async () => {
  const outside = await home('{"id":"b","avatar":"mascot:F1"}')
  const folder = await tempFolder()
  await symlink(join(outside, 'bot.json'), join(folder, 'bot.json'))
  assert.equal(await readBotFile(folder), null)
  const orca = await app({})
  await writeFile(join(outside, 'p.svg'), SVG)
  await symlink(join(outside, 'p.svg'), join(orca, PICTURES, 'F1-abc.svg'))
  assert.deepEqual(await readPicture('mascot:F1', orca), { missing: 'outside' })
})

test('a picture by its code, or the reason why not', async () => {
  const orca = await app({
    'F1-Ab_9-x.svg': SVG,
    'F10-abc.svg': SVG,
    'G1-a.svg': SVG,
    'G1-b.svg': SVG,
    'H1-a.svg': SVG.replace('<circle', '<script/><circle'),
    'J1-a.svg': ' '.repeat(70_000) + SVG
  })
  assert.deepEqual(await readPicture('mascot:F1', orca), { svg: SVG })
  const reasons: [string | null, string][] = [
    [null, 'unknown-code'],
    ['mascot:../F1', 'unknown-code'],
    ['image:x', 'unknown-code'],
    ['mascot:K1', 'no-picture'],
    ['mascot:G1', 'no-picture'],
    ['mascot:H1', 'unsafe-picture'],
    ['mascot:J1', 'too-big']
  ]
  for (const [code, missing] of reasons) assert.deepEqual(await readPicture(code, orca), { missing })
  assert.deepEqual(await readPicture('mascot:F1', '/no/such/app'), { missing: 'no-picture' })
})

test('only shapes with local references are safe', () => {
  const svg = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg">${inside}</svg>`
  const good = [
    '<g fill="url(#a)"><path d="M0,0L1-2Z"/></g>',
    '<circle r="1" style="fill:var(--avatar-body,#fff)"/>',
    '<defs><filter id="a"><feGaussianBlur stdDeviation="2.5"/></filter></defs>'
  ]
  const bad = [
    '<script>1</script>', '<image href="x"/>', '<use href="#a"/>', '<a href="x"/>', '<style>*{}</style>', 'text',
    '<g onclick="x()"/>', '<g fill="url(http://x)"/>', '<g style="background:url(x)"/>', '<!-- x -->', '<![CDATA[x]]>',
    '<g fill="&#106;"/>', "<g fill='red'/>", '<foreignObject/>', '<animate/>', '<g xmlns="http://www.w3.org/2000/svg"/>'
  ]
  for (const inside of good) assert.ok(isSafeSvg(svg(inside)), inside)
  for (const inside of bad) assert.ok(!isSafeSvg(svg(inside)), inside)
  assert.ok(!isSafeSvg(`<!DOCTYPE svg>${svg('')}`))
  assert.ok(!isSafeSvg(`${svg('')}<svg`))
})

test('an upload: the PNG in the home that has this code, and nothing else', async () => {
  const folder = await tempFolder()
  const file = join(folder, 'avatar.png')
  const read = async (bytes: Uint8Array, code = codeOf(bytes)) => {
    await writeFile(file, bytes)
    return readUpload(folder, code)
  }
  for (const good of [png(), png({ side: 2000 }), png({ then: [0, 0, 0, 255] })]) assert.deepEqual(await read(good), { png: good })

  const text = (value: string) => new TextEncoder().encode(value)
  const jpeg = new Uint8Array(600).fill(1)
  jpeg.set([0xff, 0xd8, 0xff, 0xe0])
  const odd: [string, Uint8Array, string][] = [
    ['too small', png({ side: 511 }), 'unsafe-picture'],
    ['too large', png({ side: 2001 }), 'unsafe-picture'],
    ['not square', png({ height: 600 }), 'unsafe-picture'],
    ['a JPEG', jpeg, 'unsafe-picture'],
    ['an SVG', text(SVG), 'unsafe-picture'],
    ['only the signature', png().subarray(0, 8), 'unsafe-picture'],
    ['nothing', new Uint8Array(0), 'unsafe-picture'],
    ['over 2 MB', new Uint8Array(2 * 1024 * 1024 + 1), 'too-big']
  ]
  for (const [what, bytes, missing] of odd) assert.deepEqual(await read(bytes), { missing }, what)
  assert.deepEqual(await read(png(), '0123456789abcdef'), { missing: 'changed' })
  assert.deepEqual(await readUpload(await tempFolder(), codeOf(png())), { missing: 'missing' })
})

test('an upload that is a link out of the home, or no file at all, is not read', async () => {
  const [folder, outside] = [await tempFolder(), await tempFolder()]
  await writeFile(join(outside, 'p.png'), png())
  await symlink(join(outside, 'p.png'), join(folder, 'avatar.png'))
  assert.deepEqual(await readUpload(folder, codeOf(png())), { missing: 'outside' })
  const other = await tempFolder()
  await mkdir(join(other, 'avatar.png'), { recursive: true })
  assert.deepEqual(await readUpload(other, codeOf(png())), { missing: 'broken' })
})

test('a pipe instead of a file is not waited for', async () => {
  const folder = await tempFolder()
  for (const name of ['avatar.png', 'bot.json']) {
    await new Promise<void>((resolve, reject) =>
      execFile('/usr/bin/mkfifo', [join(folder, name)], { env: {}, maxBuffer: 1000, encoding: 'utf8', windowsHide: true }, (error) => (error ? reject(error) : resolve()))
    )
  }
  const inTime = <T>(work: Promise<T>) => Promise.race([work, new Promise<'waits'>((resolve) => setTimeout(() => resolve('waits'), 3000))])
  assert.deepEqual(await inTime(readUpload(folder, codeOf(png()))), { missing: 'broken' })
  assert.equal(await inTime(readBotFile(folder)), null)
})

test('only 16 hex digits are the code of an upload', () => {
  assert.equal(uploadCode('upload:0123456789abcdef'), '0123456789abcdef')
  for (const other of [null, '', 'mascot:A1', 'upload:', 'upload:0123456789ABCDEF', 'upload:0123456789abcdef0', 'upload:../../avatar.png']) {
    assert.equal(uploadCode(other), null)
  }
})
