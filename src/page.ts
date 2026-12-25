// The full page: one bot at a time, or all of them in five layouts. Orca opens it as a custom
// editor on an empty file of the worker's, so there is no document to read or write.
import { startApp } from './ui/app.ts'
import { fullPage } from './ui/full-page.ts'

const app = startApp(fullPage)
// `orca plugin shot --editor` takes its picture once the editor asked for its document
// (references/workflow.md, "Seeing and driving a custom editor"): ask with something drawn.
app.onSnapshot(() => void orca.document?.get().catch(() => {}))
setTimeout(() => void orca.document?.get().catch(() => {}), 4000)
