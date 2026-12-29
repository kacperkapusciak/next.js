// Ported from test/e2e/app-dir/cache-components-errors/shared.util.ts
import { test } from '@e2e-dev/web'
import {
  createNextApp,
  fileRef,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

export interface CacheComponentsErrorsContext {
  next: NextApp
  isTurbopack: boolean
  isRspack: boolean
  isNextStart: boolean
  isDebugPrerender: boolean
  prerender: (pathname: string) => Promise<void>
}

interface CacheComponentsErrorsOptions {
  source: string
  prerenderVariant?: 'debug' | 'standard'
  hostEnv?: Record<string, string>
}

// This suite is far too slow to run as a single CI test file, so it's split
// into one entry file per group of sections (each with a
// `.partial-prefetching` variant), all sharing this wrapper. Each entry
// boots its own server (and, in `next start` mode, runs its own builds).
export function runCacheComponentsErrorsTests(
  registerTests: (ctx: CacheComponentsErrorsContext) => void,
  { source, prerenderVariant, hostEnv }: CacheComponentsErrorsOptions
) {
  const next = createNextApp({
    source,
    setup: { files: fileRef('fixtures/default'), skipStart: !isNextDev },
    hostEnv,
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

  test.afterEach(async () => {
    if (isNextStart) {
      await next.call('stop')
    }
  })

  const testCases: { isDebugPrerender: boolean; name: string }[] = []

  if (isNextDev) {
    testCases.push({ isDebugPrerender: false, name: 'Dev' })
  } else {
    const prerenderMode =
      prerenderVariant === undefined
        ? process.env.NEXT_TEST_DEBUG_PRERENDER
        : String(prerenderVariant === 'debug')
    if (!prerenderMode || prerenderMode === 'true') {
      testCases.push({
        isDebugPrerender: true,
        name: 'Build With --prerender-debug',
      })
    }
    if (!prerenderMode || prerenderMode === 'false') {
      testCases.push({
        isDebugPrerender: false,
        name: 'Build Without --prerender-debug',
      })
    }
  }

  for (const { isDebugPrerender, name } of testCases) {
    test.describe(name, () => {
      test.beforeAll(async () => {
        if (isNextStart) {
          const args = ['--experimental-build-mode', 'compile']

          if (isDebugPrerender) {
            args.push('--debug-prerender')
          }

          await next.call('build', { args })
        }
      })

      const prerender = async (pathname: string) => {
        const args = [
          '--experimental-build-mode',
          'generate',
          '--debug-build-paths',
          `app${pathname}/page.tsx`,
        ]

        if (isDebugPrerender) {
          args.push('--debug-prerender')
        }

        await next.call('build', { args })
      }

      registerTests({
        next,
        isTurbopack,
        isRspack,
        isNextStart,
        isDebugPrerender,
        prerender,
      })
    })
  }
}
