// Ported from test/e2e/next-image-new/app-dir/app-dir-fill-and-styles.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { registerImageStyleTests } from '../image-style-tests.util.ts'

// Other modes use the existing rendering fixture.
test.describe('Image Component App Dir Tests', { skip: forceGate('dev && !turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/app-dir/app-dir-fill-and-styles.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  registerImageStyleTests(next)
})
