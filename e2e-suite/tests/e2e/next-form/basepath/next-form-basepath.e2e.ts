// Ported from test/e2e/next-form/basepath/next-form-basepath.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - form - with basepath', () => {
  const next = createNextApp({
    source: 'test/e2e/next-form/basepath/next-form-basepath.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should add basePath to `action`', async ({ browser }) => {
    await openPage(browser, next, '/base/forms/basic')

    const start = Date.now()
    await browser.evaluate(`window.__MPA_NAV_ID = ${start}`)

    await browser.locator('input[name="query"]').fill('my search')

    await browser.locator('[type="submit"]').click()

    await expect(browser.locator('#search-results')).toHaveText(/query: "my search"/, {
      timeout: 10_000,
    })

    expect(await browser.evaluate('window.__MPA_NAV_ID ?? null')).toEqual(start)
  })

  test("should not add basePath to a submitter's formAction", async ({ browser }) => {
    await openPage(browser, next, '/base/forms/button-formaction')

    const start = Date.now()
    await browser.evaluate(`window.__MPA_NAV_ID = ${start}`)

    await browser.locator('input[name="query"]').fill('my search')

    await browser.locator('[type="submit"]').click()

    await expect(browser.locator('#search-results')).toHaveText(/query: "my search"/, {
      timeout: 10_000,
    })

    expect(await browser.evaluate('window.__MPA_NAV_ID ?? null')).toEqual(start)
  })
})
