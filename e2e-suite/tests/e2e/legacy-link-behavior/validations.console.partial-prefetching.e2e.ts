// Ported from test/e2e/legacy-link-behavior/validations.console.partial-prefetching.test.ts
// Sandbox: fresh
import { registerConsoleValidations } from './validations.util.ts'

registerConsoleValidations({
  source: 'test/e2e/legacy-link-behavior/validations.console.partial-prefetching.test.ts',
  hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
})
