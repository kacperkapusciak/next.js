// Ported from test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic-browser-revalidation.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { registerVaryParamsTests } from './vary-params-base-dynamic.util.ts'

test.describe('segment cache - vary params base dynamic', { skip: forceGate('start') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/vary-params-base-dynamic/vary-params-base-dynamic-browser-revalidation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  registerVaryParamsTests(next, ['browser'])
})
