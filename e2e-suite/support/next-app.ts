import { AsyncResource } from 'node:async_hooks'
import { fork, type ChildProcess } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const repo = path.resolve(import.meta.dirname, '../..')

export interface NextAppOptions {
  /** Repo-relative path of the Jest test this file was ported from. */
  source: string
  /** JSON-safe `nextTestSetup` options. `files` defaults to the source test's directory. */
  setup?: Record<string, unknown>
  /** `process.env` the source sets at the top of the file, for the app only. */
  hostEnv?: Record<string, string | undefined>
}

/** `new FileRef(join(__dirname, path))` of the source test. */
export const fileRef = (path: string) => ({ $fileRef: path })

/** A `RegExp` option, such as `serverReadyPattern`, which JSON cannot carry. */
export const regExp = ({ source, flags }: RegExp) => ({ $regExp: source, flags })

/** The mode under test, known at collection time, for conditional tests. */
export const isNextDev = process.env.NEXT_TEST_MODE === 'dev'

/** The bundler under test, known at collection time. */
export const isTurbopack = Boolean(process.env.IS_TURBOPACK_TEST)

interface HostCallback {
  callback: number
  call: number
  args: unknown[]
}

interface HostOutput {
  output: string
  reset: boolean
}

interface HostReply {
  id: number
  value?: unknown
  state?: Record<string, unknown>
  error?: { message: string; stack?: string }
}

export interface NextApp {
  readonly url: string
  readonly isNextDev: boolean
  readonly isNextStart: boolean
  readonly isTurbopack: boolean
  readonly testDir: string
  readonly distDir: string
  /**
   * CLI output so far, for repo helpers that take a getter. It trails the app by
   * up to 20 ms: `await get('cliOutput')` is exact.
   */
  readonly cliOutput: string
  /** Sets up the app before the tests. Restart its server with `call('start')`. */
  start(): Promise<void>
  stop(): Promise<void>
  get<T = unknown>(property: string): Promise<T>
  /** Calls a `NextInstance` method. Function arguments run in the test process. */
  call<T = unknown>(method: string, ...args: unknown[]): Promise<T>
  /** `next.patchFile()`: restores the file after `run`, when it is given. */
  patchFile(
    filename: string,
    content: string | ((content: string | undefined) => string),
    run?: (context: { newFile: boolean }) => Promise<void>
  ): Promise<{ newFile: boolean }>
}

/** Starts the source test's isolated Next.js app in a child process. */
export function createNextApp({ source, setup = {}, hostEnv }: NextAppOptions): NextApp {
  let host: ChildProcess | undefined
  let output = ''
  let nextId = 0
  let cliOutput = ''
  let state: Record<string, unknown> | undefined
  const pending = new Map<number, (reply: HostReply) => void>()
  const callbacks: Array<(...args: unknown[]) => unknown> = []
  const callbackIds = new Map<(...args: unknown[]) => unknown, number>()

  const toArgument = (value: unknown) => {
    if (typeof value !== 'function') return value
    const callback = value as (...args: unknown[]) => unknown
    let id = callbackIds.get(callback)
    if (id === undefined) callbackIds.set(callback, (id = callbackIds.size))
    // The host's message arrives outside the test, where e2e cancels polling.
    callbacks[id] = AsyncResource.bind(callback)
    return { $callback: id }
  }

  const runCallback = async ({ callback, call, args }: HostCallback) => {
    try {
      const value = await callbacks[callback](...args)
      host?.send({ type: 'callback', call, value })
    } catch (error) {
      const { message, stack } = error as Error
      host?.send({ type: 'callback', call, error: { message, stack } })
    }
  }

  const send = <T>(request: Record<string, unknown>): Promise<T> =>
    new Promise((resolve, reject) => {
      if (!host?.connected) {
        reject(new Error(`the Next.js host for ${source} is not running`))
        return
      }
      const id = nextId++
      pending.set(id, ({ error, value, state: latest }) => {
        pending.delete(id)
        if (latest) state = latest
        if (error) {
          reject(new Error(`${error.stack ?? error.message}\n\n${output.slice(-6000)}`))
        } else {
          resolve(value as T)
        }
      })
      host.send({ id, ...request })
    })

  const read = <T>(key: string): T => {
    if (!state) throw new Error(`the Next.js app for ${source} has not started`)
    return state[key] as T
  }

  return {
    get url() {
      return read<string>('url')
    },
    get isNextDev() {
      return read<boolean>('isNextDev')
    },
    get isNextStart() {
      return read<boolean>('isNextStart')
    },
    get isTurbopack() {
      return read<boolean>('isTurbopack')
    },
    get cliOutput() {
      return cliOutput
    },
    get testDir() {
      return read<string>('testDir')
    },
    get distDir() {
      return read<string>('distDir')
    },
    async start() {
      host = fork(path.join(import.meta.dirname, 'next-host.cjs'), [source], {
        cwd: repo,
        env: { ...process.env, ...hostEnv },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      })
      const collect = (chunk: Buffer) => {
        output += chunk
      }
      host.stdout?.on('data', collect)
      host.stderr?.on('data', collect)
      host.on('message', (message: HostReply | HostCallback | HostOutput) => {
        if ('output' in message) {
          cliOutput = message.reset ? message.output : cliOutput + message.output
          return
        }
        if ('callback' in message) void runCallback(message)
        else pending.get(message.id)?.(message)
      })
      host.on('exit', (code) => {
        for (const [id, settle] of pending) {
          settle({ id, error: { message: `the Next.js host exited with code ${code}` } })
        }
      })
      await send({ type: 'setup', options: setup })
    },
    async stop() {
      if (host?.connected) await send({ type: 'teardown' })
      state = undefined
    },
    get: (property) => send({ type: 'get', method: property }),
    call: (method, ...args) => send({ type: 'call', method, args: args.map(toArgument) }),
    async patchFile(filename, content, run) {
      const text =
        typeof content === 'string'
          ? content
          : content(
              await readFile(path.join(read<string>('testDir'), filename), 'utf8').catch(
                (error: NodeJS.ErrnoException) => {
                  if (error.code === 'ENOENT') return undefined
                  throw error
                }
              )
            )
      return send({
        type: 'call',
        method: 'patchFile',
        args: run ? [filename, text, toArgument(run)] : [filename, text],
      })
    },
  }
}
