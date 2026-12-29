// Ported from test/e2e/router-rerender/router-rerender.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('router rerender', () => {
  const next = createNextApp({ source: 'test/e2e/router-rerender/router-rerender.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with middleware', () => {
    test('should not trigger unnecessary rerenders when middleware is used', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')

      // `evaluate` returns JSON, which has no `undefined`, so compare the types too.
      await expect
        .poll(
          () =>
            browser.evaluate(() => {
              const { __renders } = window as unknown as { __renders?: (string | undefined)[] }
              return __renders?.map((query) => [typeof query, query ?? null]) ?? null
            }),
          { timeout: 3_000 }
        )
        .toEqual([['undefined', null]])
    })
  })

  test.describe('with rewrites', () => {
    const skip = 'TODO: Figure out the `isReady` issue.'
    test(
      'should not trigger unnecessary rerenders when rewrites are used',
      { skip },
      async () => {}
    )
    test(
      'should rerender with the correct query parameter if present with rewrites',
      { skip },
      async () => {}
    )
  })
})
