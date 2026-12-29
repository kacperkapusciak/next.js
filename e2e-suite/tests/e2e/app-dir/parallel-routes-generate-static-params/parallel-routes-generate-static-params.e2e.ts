// Ported from test/e2e/app-dir/parallel-routes-generate-static-params/parallel-routes-generate-static-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-generate-static-params', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-generate-static-params/parallel-routes-generate-static-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the intercepted/non-intercepted modal', async ({ browser }) => {
    await openPage(browser, next, '/en')
    await expect(browser.locator('h1')).toHaveText('Home Page')
    await browser.locator("[href='/en/interception/123']").click()
    await browser.locator('#intercepted-slot').waitFor({ timeout: 10_000 })

    await expect(browser.locator('h1')).toHaveText('Home Page')
    await expect(browser.locator('h2')).toHaveText('Modal for Interception Page')

    await browser.back()

    await browser.locator('#home-page').waitFor({ timeout: 10_000 })

    await browser.locator("[href='/en/no-interception/123']").click()

    await browser.locator('#non-intercepted-page').waitFor({ timeout: 10_000 })

    // The modal slot renders a second h1 after the page's own.
    await expect(browser.locator('h1').first()).toHaveText('No Interception Page')
  })
})
