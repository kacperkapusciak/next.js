// Ported from test/e2e/app-dir/app-static/app-static-custom-handler-dev.test.ts
// Sandbox: fresh webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import {
  registerDynamicRenderingTests,
  registerFetchPolicyTests,
  registerPagesCacheTests,
  setupAppStatic,
} from './app-static.util.ts'
import { withCustomCacheHandler } from './app-static-variants.util.ts'

// Other modes share the fixture in app-static-custom-handler.e2e.ts.
withCustomCacheHandler(() => {
  test.describe('app-dir static/dynamic handling', { skip: forceGate('dev && !turbopack') }, () => {
    const context = setupAppStatic(
      'test/e2e/app-dir/app-static/app-static-custom-handler-dev.test.ts'
    )
    registerPagesCacheTests(context)
    registerFetchPolicyTests(context)
    registerDynamicRenderingTests(context)
  })
})
