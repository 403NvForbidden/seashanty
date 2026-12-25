// What this plugin is called: its id, its name, what its button says and the ending of its page's file
// come from its own manifest, which is the only place to change them. For the worker; pages cannot read
// files.
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8')) as {
  id: string
  name: string
  contributes: { statusBarItems: [{ text: string }]; customEditors: [{ extensions: [string] }] }
}
export const PLUGIN_ID = manifest.id
export const PLUGIN_NAME = manifest.name
/**
 * In the status bar, and the name of the page's file, folder and hidden project. Another word gives
 * everybody who has the plugin a second folder and a second project: never change it after a release.
 */
export const PLUGIN_LABEL = manifest.contributes.statusBarItems[0].text
export const PAGE_EXTENSION = manifest.contributes.customEditors[0].extensions[0]
