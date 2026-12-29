// Ported from test/development/app-dir/router-autoscroll-regressions.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { registerScrollRegressions } from './router-autoscroll.util.ts'

test.describe('router autoscrolling on navigation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/router-autoscroll-regressions.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/router-autoscroll') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Webpack dev runs the loading-boundary regressions separately.
  registerScrollRegressions(next, isTurbopack || Boolean(process.env.NEXT_RSPACK))
})
