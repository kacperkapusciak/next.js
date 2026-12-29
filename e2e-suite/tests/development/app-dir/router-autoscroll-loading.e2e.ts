// Ported from test/development/app-dir/router-autoscroll-loading.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { registerLoadingScrollTests } from './router-autoscroll.util.ts'

test.describe('router autoscrolling on navigation', { skip: forceGate('webpack') }, () => {
  const next = createNextApp({
    source: 'test/development/app-dir/router-autoscroll-loading.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/router-autoscroll') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('bugs', () => {
    registerLoadingScrollTests(next)
  })
})
