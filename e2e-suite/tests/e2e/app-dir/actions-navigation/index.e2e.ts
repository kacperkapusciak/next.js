// Ported from test/e2e/app-dir/actions-navigation/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir action handling', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-navigation/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle actions correctly after navigation / redirection events', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#middleware-redirect').click()

    const form = browser.locator('#form')
    expect(await form.textContent()).not.toContain('Loading...')

    await browser.locator('#submit').click()

    await expect(form).toHaveText(/Loading.../, { timeout: 30_000 })

    await expect(async () => {
      expect(await form.textContent()).not.toContain('Loading...')
      expect(await browser.locator('#result').textContent()).toContain(
        'RESULT FROM SERVER ACTION'
      )
    }).toPass({ timeout: 10_000 })
  })

  test('should handle actions correctly after following a relative link', async ({ browser }) => {
    await openPage(browser, next, '/nested-folder/products')

    await browser.locator('a').first().click()

    await browser.locator('#submit').click()

    await expect(browser.locator('#result')).toHaveText('Added to cart!', { timeout: 3000 })
  })
})
