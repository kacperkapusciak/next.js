// Ported from test/e2e/app-dir/instant-validation-static-shells/instant-validation-static-shells.partial-prefetching.test.ts
// Sandbox: fresh
import { registerInstantValidationStaticShellsTests } from './instant-validation-static-shells.util.ts'

registerInstantValidationStaticShellsTests({
  source:
    'test/e2e/app-dir/instant-validation-static-shells/instant-validation-static-shells.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
