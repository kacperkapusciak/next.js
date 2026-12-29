// Ported from test/e2e/legacy-link-behavior/validations.wrapped-link.partial-prefetching.test.ts
// Sandbox: webpack
import { registerWrappedLinkValidations } from './validations.util.ts'

registerWrappedLinkValidations({
  source: 'test/e2e/legacy-link-behavior/validations.wrapped-link.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
