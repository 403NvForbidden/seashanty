// What the full page is made of, for every place that shows it.
import type { Parts } from './app.ts'
import hub from './layouts/hub.ts'
import islands from './layouts/islands.ts'
import metro from './layouts/metro.ts'
import topdown from './layouts/topdown.ts'
import wires from './layouts/wires.ts'
import { themes } from './themes/all.ts'

export const fullPage: Parts = { kind: 'page', themes, layouts: [wires, hub, topdown, metro, islands] }
