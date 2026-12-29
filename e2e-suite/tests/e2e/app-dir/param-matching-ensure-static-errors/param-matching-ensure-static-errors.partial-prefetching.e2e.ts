// Ported from test/e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.partial-prefetching.test.ts
import { registerMatchingModeErrors } from './param-matching-ensure-static-errors.util.ts'

registerMatchingModeErrors({
  source:
    'test/e2e/app-dir/param-matching-ensure-static-errors/param-matching-ensure-static-errors.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
