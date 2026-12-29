// Ported from test/development/app-dir/navigation-history.test.ts
// Inlines registerNavigationHistory() from test/e2e/app-dir/navigation-history-utils.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const pageYOffset = (browser: Browser) => browser.evaluate<number>('window.pageYOffset')
const historyLength = (browser: Browser) => browser.evaluate<number>('window.history.length')

async function expectHeading(browser: Browser, text: string) {
  await browser.locator('h1').waitFor({ timeout: 5_000 })
  await expect(browser.locator('h1')).toHaveText(text, { timeout: 3_000 })
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/navigation-history.test.ts',
    setup: { files: fileRef('../../e2e/app-dir/navigation') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('scroll restoration', () => {
    test('should restore original scroll position when navigating back', async ({ browser }) => {
      await openPage(browser, next, '/scroll-restoration', {
        // throttling the CPU to rule out flakiness based on how quickly the page loads
        cpuThrottleRate: 6,
      })

      const body = browser.locator('body')
      await expect(body).toContainText('Item 50')
      await browser.locator('#load-more').click({ timeout: 5_000 })
      await browser.locator('#load-more').click({ timeout: 5_000 })
      await browser.locator('#load-more').click({ timeout: 5_000 })
      await expect(body).toContainText('Item 200')

      // scroll to the bottom of the page
      await browser.evaluate('window.scrollTo(0, document.body.scrollHeight)')

      // grab the current position
      const scrollPosition = await pageYOffset(browser)

      await browser.locator("[href='/scroll-restoration/other']").click({ timeout: 5_000 })
      await browser.locator('#back-button').click({ timeout: 8_000 })

      const newScrollPosition = await pageYOffset(browser)

      // confirm that the scroll position was restored
      expect(newScrollPosition).toEqual(scrollPosition)
    })
  })

  test.describe('browser back to a revalidated page', () => {
    test('should load the page', async ({ browser }) => {
      await openPage(browser, next, '/popstate-revalidate')
      await expect(browser.locator('h1')).toHaveText('Home')
      await browser.locator("[href='/popstate-revalidate/foo']").click({ timeout: 5_000 })
      await browser.locator('#submit-button').waitFor({ timeout: 10_000 })
      await expect(browser.locator('h1')).toHaveText('Form')
      await browser.locator('#submit-button').click({ timeout: 5_000 })

      await expect(browser.locator('body')).toContainText('Form Submitted.', { timeout: 3_000 })

      await browser.back()

      await expectHeading(browser, 'Home')
    })
  })

  test.describe('browser back after a push followed by a refresh', () => {
    test('should load the previous page', async ({ browser }) => {
      await openPage(browser, next, '/push-and-refresh')
      await expect(browser.locator('h1')).toHaveText('Home')
      const initialLength = await historyLength(browser)

      await browser.locator('#push-and-refresh').click({ timeout: 5_000 })

      await expectHeading(browser, 'Target')
      await expect.poll(() => historyLength(browser), { timeout: 3_000 }).toBe(initialLength + 1)

      await browser.back()

      await expectHeading(browser, 'Home')
    })
  })

  test.describe('replace during a push that has not committed', () => {
    test('should supersede the pending push', async ({ browser }) => {
      await openPage(browser, next, '/push-and-replace')
      // Compile the destination pages so the push settles before the replace.
      await browser.evaluate(
        `Promise.all([
          fetch('/push-and-replace/suspended'),
          fetch('/push-and-replace/other'),
        ]).then(() => 'ok')`
      )
      await expect(browser.locator('h1')).toHaveText('Home')
      const initialLength = await historyLength(browser)

      await browser.locator('#push-and-replace').click({ timeout: 5_000 })

      await expectHeading(browser, 'Other')
      expect(await browser.url()).toContain('/push-and-replace/other')
      expect(await historyLength(browser)).toBe(initialLength)
    })
  })
})
