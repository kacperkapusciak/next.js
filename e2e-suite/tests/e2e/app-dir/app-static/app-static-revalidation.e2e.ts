// Ported from test/e2e/app-dir/app-static/app-static-revalidation.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import {
  registerConfigRevalidationTests,
  registerTagRevalidationTests,
  setupAppStatic,
} from './app-static.util.ts'

// Other modes share the fixture in app-static.e2e.ts.
test.describe('app-dir static/dynamic handling', { skip: forceGate('dev && webpack') }, () => {
  const context = setupAppStatic('test/e2e/app-dir/app-static/app-static-revalidation.test.ts')
  registerTagRevalidationTests(context)
  registerConfigRevalidationTests(context)
})
