// Ported from test/e2e/app-dir/interception-dynamic-segment-middleware/interception-dynamic-segment-middleware.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The old helpers wait 5 s for the element, then `retry` rereads its text for 3 s.
async function expectText(browser: Browser, selector: string, text: string | RegExp) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await expect(element).toContainText(text, { timeout: 3_000 })
}

async function expectExactText(browser: Browser, selector: string, text: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await expect(element).toHaveText(text, { timeout: 3_000 })
}

test.describe('interception-dynamic-segment-middleware', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-dynamic-segment-middleware/interception-dynamic-segment-middleware.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work when interception route is paired with a dynamic segment & middleware', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('[href="/foo/p/1"]').first().click()
    await expectText(browser, '#modal', /intercepted/)
    await browser.reload()
    await expectExactText(browser, '#modal', 'default')
    await expectText(browser, '#children', /not intercepted/)
  })

  test('should intercept with back/forward navigation with middleware', async ({ browser }) => {
    // Test that interception works correctly with middleware and browser navigation
    await openPage(browser, next, '/')

    // Navigate with interception
    await browser.locator('[href="/foo/p/1"]').first().click()
    await expectText(browser, '#modal', /intercepted/)

    // Go back to root
    await browser.back()
    await expect.poll(() => browser.url(), { timeout: 3000 }).toContain('/')

    // Go forward - should show intercepted version
    await browser.forward()
    await expectText(browser, '#modal', /intercepted/)
  })

  test('should intercept multiple times with middleware active', async ({ browser }) => {
    // Test that repeated interception works when middleware is involved
    await openPage(browser, next, '/')

    for (let i = 0; i < 2; i++) {
      await browser.locator('[href="/foo/p/1"]').first().click()
      await expectText(browser, '#modal', /intercepted/)

      await browser.back()
      await expect.poll(() => browser.url(), { timeout: 3000 }).toMatch(/\/$/)
    }
  })

  test('should preserve the final interception rewrite after a middleware rewrite', async ({
    browser,
  }) => {
    let rewrittenPath: string | undefined
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('response', (response) => {
          if (new URL(response.url()).pathname === '/foo/p/1') {
            rewrittenPath = response.headers()['x-nextjs-rewritten-path']
          }
        })
      },
    })

    await browser.locator('[href="/foo/p/1"]').first().click()
    await expect.poll(() => rewrittenPath, { timeout: 3_000 }).toBe('/en/(.)foo/p/1')
  })
})
