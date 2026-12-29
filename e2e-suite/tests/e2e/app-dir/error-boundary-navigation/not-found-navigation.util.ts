import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

export function registerNotFoundNavigationTests(next: NextApp) {
  test('should allow navigation on not-found', async ({ browser }) => {
    await openPage(browser, next, '/trigger-404')
    await expect(browser.locator('#not-found-component')).toHaveText('Not Found!')

    await browser.locator('#to-result').click()
    await expect(browser.locator('#result-page')).toHaveText('Result Page!', { timeout: 10_000 })
  })

  test('should allow navigation on error', async ({ browser }) => {
    await openPage(browser, next, '/trigger-error')
    await expect(browser.locator('#error-component')).toHaveText('Error Happened!')

    await browser.locator('#to-result').click()
    await expect(browser.locator('#result-page')).toHaveText('Result Page!', { timeout: 10_000 })
  })

  test('should allow navigation to other routes on route that was initially not-found', async ({
    browser,
  }) => {
    // Intentionally non-existent route.
    await openPage(browser, next, '/testabc')
    await expect(browser.locator('#not-found-component')).toHaveText('Not Found!')

    await browser.locator('#to-result').click()
    await expect(browser.locator('#result-page')).toHaveText('Result Page!', { timeout: 10_000 })
  })

  test('should allow navigation back to route that was initially not-found', async ({
    browser,
  }) => {
    // Intentionally non-existent route.
    await openPage(browser, next, '/testabc')
    await expect(browser.locator('#not-found-component')).toHaveText('Not Found!')

    await browser.locator('#to-result').click()
    await browser.locator('#result-page').waitFor({ timeout: 10_000 })
    await browser.back()
    await browser.locator('#not-found-component').waitFor({ timeout: 10_000 })
  })

  test('should allow navigating to a page calling notfound', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#trigger-404-link').click()
    await browser.locator('#not-found-component').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#not-found-component')).toHaveText('Not Found!')

    await browser.back()
    await browser.locator('#homepage').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#homepage')).toHaveText('Home')
  })

  test('should allow navigating to a non-existent page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#non-existent-link').click()
    await browser.locator('#not-found-component').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#not-found-component')).toHaveText('Not Found!')

    await browser.back()
    await browser.locator('#homepage').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#homepage')).toHaveText('Home')
  })

  test('should be able to navigate to other page from root not-found page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#go-to-404').click()
    await browser.locator('#not-found-component').waitFor({ timeout: 10_000 })

    await browser.locator('#go-to-dynamic').click()
    await browser.locator('#dynamic').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#dynamic')).toHaveText('Dynamic page: foo')

    await browser.locator('#go-to-dynamic-404').click()
    await browser.locator('#not-found-component').waitFor({ timeout: 10_000 })

    await browser.locator('#go-to-index').click()
    await browser.locator('#homepage').waitFor({ timeout: 10_000 })
  })
}
