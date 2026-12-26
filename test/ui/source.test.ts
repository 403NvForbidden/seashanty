// Rules about the files themselves: all words in one place, nothing from outside, nothing of ours.
import { assert, describe } from 'orca/testing'
import { words } from '../../src/ui/words.ts'
import { build, canServe, filesOf, OLD_NODE } from './site.ts'
import { onlyIf } from './only.ts'

const served = onlyIf(canServe ? null : OLD_NODE)

const files = canServe ? [...new Set([...filesOf('src/page.ts'), ...filesOf('src/panel.ts')])] : []
/** Without comments: `//` inside an address or a string is left alone. */
const codeOf = (path: string) =>
  build(path)
    .replace(/\/\*[^]*?\*\//g, '')
    .replace(/(^|[\s;{}),])\/\/.*$/gm, '$1')

describe('the files a page loads', () => {
  served('words on screen are only in words-zh.ts and words-en.ts', () => {
    const elsewhere = files.filter((path) => !/^src\/ui\/words-(zh|en)\.ts$/.test(path) && /[\u4e00-\u9fff，。、；：（）「」]/.test(codeOf(path)))
    assert.deepEqual(elsewhere, [])
  })
  served('every word the drawings ask for is there: they are not type checked', () => {
    for (const path of files) {
      for (const [, word] of codeOf(path).matchAll(/\bwords\.(?!ts\b)([A-Za-z0-9]+)/g)) assert.ok(word! in words, `${path}: ${word}`)
    }
  })
  served('no word is kept from the time a file is loaded: another language would not reach it', () => {
    for (const path of files) assert.deepEqual(codeOf(path).match(/^(?:export )?const \w+(?:: [^=\n]+)? ?= ?(?!.*=>)[^\n]*\b(?:words\.|LOOSE\b|ME\b)[^\n]*/gm) ?? [], [], path)
  })
  served('nothing is loaded from outside, evaluated or stored in the page', () => {
    for (const path of files) {
      const code = codeOf(path).replaceAll('http://www.w3.org/2000/svg', '')
      assert.ok(!/https?:|\bfetch\(['"]|XMLHttpRequest|\beval\(|new Function|localStorage|sessionStorage|location\.hash/.test(code), path)
    }
  })
  served('no worker code, and nothing that is only for trying things out', () => {
    assert.deepEqual(files.filter((path) => !/^src\/(ui\/|page\.ts|panel\.ts)/.test(path)), [])
    for (const path of files) assert.ok(!/\bdemo\b|registerTheme|window\.(SIDE|OV)|freeze/.test(codeOf(path)), path)
  })
})
