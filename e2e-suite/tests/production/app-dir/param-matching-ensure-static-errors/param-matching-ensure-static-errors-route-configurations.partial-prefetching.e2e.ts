// Ported from test/production/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors-route-configurations.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { registerParamMatchingEnsureStaticErrors } from '../../../e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.util.ts'

test.describe('param-matching-ensure-static-errors', () => {
  registerParamMatchingEnsureStaticErrors(
    {
      // This test sits next to the fixture, which the source also takes from there.
      source:
        'test/e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.test.ts',
      hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
    },
    'route-configurations'
  )
})
