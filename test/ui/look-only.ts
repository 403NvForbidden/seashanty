// Runs in the test page: the full page in a place that only shows it.
import { startApp } from '../../src/ui/app.ts'
import { fullPage } from '../../src/ui/full-page.ts'
import { inOrca } from '../../src/ui/host.ts'

startApp(fullPage, { ...inOrca(), canChange: false })
