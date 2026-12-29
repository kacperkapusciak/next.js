// Ported from test/development/app-dir/instant-validation-causes/instant-validation-causes.partial-prefetching.test.ts
import { registerInstantValidationCauses } from './instant-validation-causes.util.ts'

registerInstantValidationCauses({
  source:
    'test/development/app-dir/instant-validation-causes/instant-validation-causes.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
