import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../../support/gate.ts'
import {
  createNextApp,
  type NextApp,
  type NextAppOptions,
} from '../../../../../support/next-app.ts'
import {
  testPrefetchStaticShellCacheEligibility,
  testPrefetchStaticShellEnsureStatic,
} from '../prefetch-static-shell-cache-eligibility.util.ts'
import { testPrefetchStaticShellRequests } from '../prefetch-static-shell-requests.util.ts'

type Options = Pick<NextAppOptions, 'source' | 'hostEnv'>

function registerStaticShellTests(options: Options, register: (next: NextApp) => void) {
  test.describe(
    'static App Shell prefetch attempt',
    { skip: forceGate('prefetching && !deploy') },
    () => {
      const next = createNextApp(options)
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      register(next)
    }
  )
}

/** The body of prefetch-static-shell-cache-eligibility.test.ts. */
export function registerCacheEligibilityTests(options: Options) {
  registerStaticShellTests(options, (next) => {
    testPrefetchStaticShellCacheEligibility(next)
    testPrefetchStaticShellEnsureStatic(next)
  })
}

/** The body of prefetch-static-shell-requests.test.ts. */
export function registerRequestTests(options: Options) {
  registerStaticShellTests(options, testPrefetchStaticShellRequests)
}
