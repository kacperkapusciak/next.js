// Ported from test/e2e/app-dir/cache-components-errors/unstable-deprecations.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Cache Components Errors', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/cache-components-errors/unstable-deprecations.test.ts',
    setup: { files: fileRef('fixtures/unstable-deprecations') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Deprecating `unstable` prefix for `cacheLife` and `cacheTag`', () => {
    test('warns if you use `cacheLife` through `unstable_cacheLife`', async ({ browser }) => {
      if (isNextDev) {
        await openPage(browser, next, '/life')

        expect(await next.get<string>('cliOutput')).toContain(
          'Error: `unstable_cacheLife` was recently stabilized'
        )
      } else {
        expect(await next.get<string>('cliOutput')).toContain(
          'Error: `unstable_cacheLife` was recently stabilized'
        )
      }
    })
    test('warns if you use `cacheTag` through `unstable_cacheTag`', async ({ browser }) => {
      if (isNextDev) {
        await openPage(browser, next, '/tag')

        expect(await next.get<string>('cliOutput')).toContain(
          'Error: `unstable_cacheTag` was recently stabilized'
        )
      } else {
        expect(await next.get<string>('cliOutput')).toContain(
          'Error: `unstable_cacheTag` was recently stabilized'
        )
      }
    })
  })
})
