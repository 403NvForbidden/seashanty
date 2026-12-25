// Another theme is another file and one line here, in the order the settings show them.
import type { ThemeParts } from '../drawing.ts'
import console from './console.ts'
import folder from './folder.ts'
import footprint from './footprint.ts'
import grid from './grid.ts'
import sea from './sea.ts'
import workshop from './workshop.ts'

export const themes: readonly ThemeParts[] = [console, sea, folder, grid, workshop, footprint]
