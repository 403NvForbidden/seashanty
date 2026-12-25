// The only place that starts a process.
import { execFile } from 'node:child_process'
import type { Run } from './read.ts'

export const run: Run = ({ file, args, env, maxBuffer, signal }) =>
  new Promise((resolve) => {
    const child = execFile(file, args, { env, maxBuffer, encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      signal.removeEventListener('abort', kill)
      if (!error) resolve({ kind: 'ok', stdout })
      else if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') resolve({ kind: 'too-large' })
      else if (typeof error.code === 'number') resolve({ kind: 'exit' })
      // Never pass the error on: its message repeats the command and stderr.
      else resolve({ kind: 'not-started' })
    })
    // Not execFile's own `signal`: that sends SIGTERM whatever `killSignal` says, and a process
    // that ignores it would stay behind, one more every round.
    const kill = () => child.kill('SIGKILL')
    if (signal.aborted) kill()
    else signal.addEventListener('abort', kill)
  })
