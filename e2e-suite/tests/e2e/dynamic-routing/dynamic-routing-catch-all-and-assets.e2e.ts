// Ported from test/e2e/dynamic-routing/dynamic-routing-catch-all-and-assets.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { runTests } from './dynamic-routing.util.ts'

// Production uses the original fixture for all cases so it builds once.
test.describe('Dynamic Routing', { skip: forceGate('dev') }, () => {
  const next = createNextApp({
    source: 'test/e2e/dynamic-routing/dynamic-routing-catch-all-and-assets.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  runTests({ next, middlewareEnabled: false }, 'catch-all-and-assets')
})
