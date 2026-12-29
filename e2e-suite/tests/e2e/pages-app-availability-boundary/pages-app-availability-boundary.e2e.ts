// Ported from test/e2e/pages-app-availability-boundary/pages-app-availability-boundary.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { readText } from '../element-reads.util.ts'

// Regression test for https://github.com/vercel/next.js/issues/99789: the page's client chunks
// reuse the modules `_app` already loaded. Modules imported only by the page must still be
// chunked, even when they are batched next to a module shared with `_app`.
test.describe('pages-app-availability-boundary', () => {
  const next = createNextApp({
    source: 'test/e2e/pages-app-availability-boundary/pages-app-availability-boundary.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('hydrates a page whose imports surround a module shared with _app', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    await browser.locator('#hydrated').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#hydrated')).toHaveText('yes', { timeout: 3_000 })
    expect(await readText(browser, '#values')).toBe(
      'a-page-only,b-boundary,c-shared,d-boundary,e-page'
    )

    const logs = await browserLogs(browser)
    expect(
      logs.filter(({ message }) => message.includes('module factory is not available'))
    ).toEqual([])
  })
})
