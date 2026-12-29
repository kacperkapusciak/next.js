// Ported from test/production/error-in-error/error-in-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Handles an Error in _error', () => {
  const next = createNextApp({ source: 'test/production/error-in-error/error-in-error.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Handles error during SSR', async () => {
    const html = await (await fetch(next.url + '/some-404-page')).text()
    expect(html).toMatch(/Internal Server Error/i)
  })

  test('Handles error during client transition', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a').first().click()
    await expect
      .poll(() => browser.evaluate<string>('document.body.innerHTML'), { timeout: 3_000 })
      .toMatch(/Internal Server Error/i)
  })
})
