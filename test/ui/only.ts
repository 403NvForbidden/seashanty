// Tests that need something this computer may not have are skipped, and say why: never counted as passed. With
// PLUGIN_TEST_NEEDS_BROWSER=1 they fail instead, for whoever has to know that everything was looked at.
import { test } from 'orca/testing'
import { missing } from './kit.ts'

type Test = typeof test
/** The typings of `orca/testing` leave out that node:test takes options. */
const withOptions = test as unknown as (name: string, options: { skip: string }, fn: () => unknown) => Promise<void>

export const onlyIf = (lacks: string | null, isNeeded = process.env.PLUGIN_TEST_NEEDS_BROWSER === '1'): Test =>
  lacks === null
    ? test
    : isNeeded
      ? (name) => test(name, () => Promise.reject(new Error(`not checked: ${lacks}`)))
      : (name, fn) => withOptions(name, { skip: lacks }, fn)
/** `test` for what is drawn. */
export const drawn = onlyIf(missing)
