// Ported from test/e2e/app-dir/server-actions-redirect-middleware-rewrite/server-actions-redirect-middleware-rewrite.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - server-actions-redirect-middleware-rewrite.test', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/server-actions-redirect-middleware-rewrite/server-actions-redirect-middleware-rewrite.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should redirect correctly in nodejs runtime with middleware rewrite', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-action/node')
    await browser.locator('button').first().click()

    // The source's `waitForElementByCss` gives the element 10 s to appear.
    await browser.locator('#redirected').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#redirected')).toHaveText('Redirected', { timeout: 3_000 })
    expect(await browser.url()).toBe(`${next.url}/redirect`)
  })

  test('should redirect correctly in edge runtime with middleware rewrite', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-action/edge')
    await browser.locator('button').first().click()

    await browser.locator('#redirected').waitFor({ timeout: 10_000 })
    await expect(async () => {
      expect(await browser.locator('#redirected').textContent()).toBe('Redirected')

      expect(await browser.url()).toBe(`${next.url}/redirect`)
    }).toPass({ timeout: 3_000 })
  })
})
