// Ported from test/e2e/app-dir/params-hooks-compat/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - params hooks compat', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/params-hooks-compat/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const expectJSON = (browser: Browser, selector: string, expected: unknown) =>
    expect
      .poll(async () => JSON.parse((await browser.locator(selector).textContent()) ?? ''))
      .toEqual(expected)

  test('should only access search params with useSearchParams', async ({ browser }) => {
    await openPage(browser, next, '/app/foobar?q=app')
    await expectJSON(browser, '#use-search-params', { q: 'app' })

    await openPage(browser, next, '/pages/foobar?q=pages')
    await expectJSON(browser, '#use-search-params', { q: 'pages' })
  })

  test('should only access path params with useParams', async ({ browser }) => {
    await openPage(browser, next, '/app/foobar?a=app')
    await expectJSON(browser, '#use-params', { slug: 'foobar' })

    await openPage(browser, next, '/pages/foobar?a=pages')
    await expectJSON(browser, '#use-params', { slug: 'foobar' })
  })
})
