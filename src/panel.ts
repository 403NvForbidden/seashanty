// The sidebar: follows the workspace the owner is in, and shows only that bot's tree.
import { startApp } from './ui/app.ts'
import { follow } from './ui/follow.ts'
import icons from './ui/sides/icons.ts'
import line from './ui/sides/line.ts'
import column from './ui/sides/column.ts'
import { sideCss } from './ui/sides/base.ts'
import { themes } from './ui/themes/all.ts'

const app = startApp({ kind: 'panel', themes, sides: [{ ...column, css: sideCss + column.css }, icons, line] })
const again = follow(
  {
    onMove: (moved) => orca.on('workspace.changed', ({ context }) => moved(context)),
    read: () => orca.host.call('workspace.readContext'),
    ask: (workspaceId) => orca.plugin.request('focus', { workspaceId })
  },
  (answer) => app.setFocus(answer)
)
app.onSnapshot(again)
