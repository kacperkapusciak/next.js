// Ported from test/e2e/app-dir/error-boundary-navigation/override-node-env.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../../support/next-app.ts'
import { registerNotFoundNavigationTests } from './not-found-navigation.util.ts'

test.describe('app dir - not found navigation - with overridden node env', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/error-boundary-navigation/override-node-env.test.ts',
    setup: { env: { NODE_ENV: 'test' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  registerNotFoundNavigationTests(next)
})
