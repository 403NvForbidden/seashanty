// Where Orca is on this Mac: in one of the two folders for apps, and nowhere else. Nothing from PATH: what is
// called `orca` there may be anybody's.
import { stat } from 'node:fs/promises'
import { join } from 'node:path'

const NAME = 'Orca.app'
/** Orca's command inside the app. */
export const COMMAND = 'Contents/Resources/bin/orca'

/** The app's folder, or why there is none. */
export type Where = { app: string } | { missing: 'not-mac' | 'no-orca' }

export const placesFor = (home: string | undefined): string[] => ['/Applications', ...(home ? [join(home, 'Applications')] : [])].map((folder) => join(folder, NAME))

/** `running`: the program this runs in. When Orca is in both folders, the one that started the plugin goes first. */
export async function findOrca(platform: string, running: string, places: readonly string[]): Promise<Where> {
  if (platform !== 'darwin') return { missing: 'not-mac' }
  const isOurs = (app: string) => running.startsWith(`${app}/`)
  for (const app of [...places.filter(isOurs), ...places.filter((each) => !isOurs(each))]) {
    if (await stat(join(app, COMMAND)).then((file) => file.isFile(), () => false)) return { app }
  }
  return { missing: 'no-orca' }
}
