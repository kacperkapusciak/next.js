// Ported from test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { registerVaryParamsTests } from './vary-params-base-dynamic.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('segment cache - vary params base dynamic', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('prefetching is disabled in dev mode', () => {})
    return
  }

  // Keep the cases in one deployment because they invalidate the same paths
  // and cache tags. Local production instances have separate caches.
  registerVaryParamsTests(
    next,
    isNextDeploy
      ? ['time-based', 'api', 'browser', 'production-shape']
      : ['time-based', 'production-shape']
  )
})
