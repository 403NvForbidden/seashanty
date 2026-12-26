import { assert, test } from 'orca/testing'
import { readFileSync } from 'node:fs'
import { PAGE_EXTENSION, PLUGIN_ID, PLUGIN_LABEL, PLUGIN_NAME } from '../src/self.ts'
import { wordsIn } from '../src/ui/words.ts'
import { build, canServe, filesOf, OLD_NODE } from './ui/site.ts'
import { onlyIf } from './ui/only.ts'

const served = onlyIf(canServe ? null : OLD_NODE)

/** The folder of the times has this name, whatever the plugin is called. */
const SHARED = 'Sea Shanty'
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the id, the name and the ending of the page come from the manifest', () => {
  assert.match(PLUGIN_ID, /^[a-z][a-z0-9-]*$/)
  assert.ok(PLUGIN_NAME.length > 0)
  // It names a folder, and the status bar has room for so much.
  assert.match(PLUGIN_LABEL, /^[^/\\:]{1,64}$/)
  assert.match(PAGE_EXTENSION, /^\.[a-z]+$/)
})
served('no code says them a second time, so that a copy under another id finds its own data', () => {
  const files = [...new Set(['src/worker.ts', 'src/page.ts', 'src/panel.ts'].flatMap(filesOf))]
  assert.ok(files.includes('src/click.ts'))
  for (const path of files) {
    // The folder of the times is the same for every copy, and has this name for good.
    const code = build(path).replace(path === 'src/timeline/store.ts' ? `${SHARED}/timeline'` : '', '')
    for (const word of [PLUGIN_ID, PLUGIN_NAME, SHARED, `${PAGE_EXTENSION}\``, `${PAGE_EXTENSION}'`]) assert.ok(!code.includes(word), `${path}: ${word}`)
  }
})
test('words that have a name in them take it from there', () => {
  for (const words of [wordsIn('zh'), wordsIn('en')]) {
    for (const text of [words.statusBar('Some Name', 0, 0), words.statusBar('Some Name', 1, 2), words.statusBarTip('Some Name', 'Some Name'), words.statusBarTip('Some Name', 'Some Name', words.cannot.late.short), words.pageFailed('Some Name')]) {
      assert.match(text, /Some Name/)
      assert.ok(!text.includes('  '), text)
    }
  }
  // A space only beside a Latin letter.
  const { titleBot, titleDuty, look } = wordsIn('zh')
  assert.deepEqual([titleBot('Helper', 1, 2), titleBot('青苔', 1, 2)], ['Helper 在 1 个项目里，开了 2 个会话', '青苔在 1 个项目里，开了 2 个会话'])
  assert.deepEqual([titleBot('Helper', 0, 0), titleDuty('Helper', 1), look('Helper'), look('青苔')], ['Helper 还没有挂项目', 'Helper 负责 1 个项目', '看 Helper', '看青苔'])
})
