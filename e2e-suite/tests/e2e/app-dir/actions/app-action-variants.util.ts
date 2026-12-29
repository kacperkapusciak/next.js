import { test } from '@e2e-dev/web'
import stripAnsi from 'strip-ansi'
import { createNextApp, fileRef, type NextAppOptions } from '../../../../support/next-app.ts'
import { appActionSetup } from './app-action.util.ts'

/** The app of a source that sets `process.env.TEST_NODE_MIDDLEWARE = 'true'`. */
export const nodeMiddlewareApp = (source: string): NextAppOptions => ({
  source,
  setup: {
    ...appActionSetup,
    overrideFiles: { 'middleware.js': fileRef('middleware-node.js') },
  },
  hostEnv: { TEST_NODE_MIDDLEWARE: 'true' },
})

/** `setupActionSizeLimitTests()` of app-action.util.ts, for an app with its own options. */
export function setupSizeLimitApp(app: NextAppOptions) {
  const next = createNextApp({ ...app, setup: { ...app.setup, skipStart: true } })
  const logs: string[] = []

  test.beforeAll(async () => {
    await next.start()
    const onLog = (log: string) => {
      logs.push(stripAnsi(log.trim()))
    }

    await next.call('on', 'stdout', onLog)
    await next.call('on', 'stderr', onLog)
  })
  test.afterAll(() => next.stop())

  test.afterEach(async () => {
    logs.length = 0

    await next.call('stop')
  })

  return { next, logs }
}
