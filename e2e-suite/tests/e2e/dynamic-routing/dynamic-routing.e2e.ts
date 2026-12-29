// Ported from test/e2e/dynamic-routing/dynamic-routing.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { runTests } from './dynamic-routing.util.ts'

// Deploy mode exclusion: The assertions exercise behavior specific to the local Next.js server.
// Some assertions (`should not decode slashes`, `should serve file with
// plus from public/static folder`) depend on local Next.js URL handling
// and don't apply to Vercel's deploy infrastructure.
test.describe('Dynamic Routing', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/dynamic-routing/dynamic-routing.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  runTests({ next, middlewareEnabled: false }, isNextDev ? 'navigation' : undefined)
})
