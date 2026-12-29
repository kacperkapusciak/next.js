// Ported from test/e2e/index-index/index-index-nested.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { registerNestedIndexTests } from './nested-index-tests.util.ts'

test.describe('nested index.js', { skip: forceGate('dev && !turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/index-index/index-index-nested.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  registerNestedIndexTests(next)
})
