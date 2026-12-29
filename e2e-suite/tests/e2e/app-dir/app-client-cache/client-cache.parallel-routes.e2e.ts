// Ported from test/e2e/app-dir/app-client-cache/client-cache.parallel-routes.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'
import { readText, waitForElement } from './client-cache.util.ts'

// TODO: This suite is flaky in production and deploy modes, skip until stabilized.
test.describe(
  'app dir client cache with parallel routes',
  { skip: 'flaky in production and deploy modes' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/app-client-cache/client-cache.parallel-routes.test.ts',
      setup: { files: fileRef('fixtures/parallel-routes') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (isNextDev) {
      // dev doesn't support prefetch={true}
      test('should skip dev', () => {})
      return
    }

    async function reveal(browser: Browser, href: string) {
      // Get the reveal element and scroll it into view.
      const reveal = await waitForElement(browser, `[data-link-accordion="${href}"]`, 5_000)
      await reveal.scrollIntoView()

      // Click the reveal element to reveal the content.
      await reveal.click()

      // Return the anchor link element.
      return waitForElement(browser, `a[href="${href}"]`, 5_000)
    }

    test.describe('prefetch={true}', () => {
      test('should prefetch the full page', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          async beforePageLoad(p) {
            page = p
            await browser.clock.install()
          },
        })
        const act = createRouterAct(page)

        // Reveal the link to trigger prefetch and wait for it to complete
        const link = await act(
          async () => {
            return reveal(browser, '/0')
          },
          { includes: 'random-number' }
        )

        // Navigate to /0 - should not make additional requests
        await act(async () => {
          await link.click()
          await waitForElement(browser, '#random-number')
        }, 'no-requests')
      })

      test('should re-use the cache for the full page, only for 5 mins', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          async beforePageLoad(p) {
            page = p
            await browser.clock.install()
          },
        })
        const act = createRouterAct(page)

        // Toggle the link, assert on the prefetch content
        const link = await act(
          async () => {
            await reveal(browser, '/0')
            return waitForElement(browser, '[href="/0"]', 5_000)
          },
          { includes: 'random-number' }
        )

        // Navigate to the page, assert no requests are made
        const randomNumber = await act(async () => {
          await link.click()
          return readText(browser, '#random-number', 10_000)
        }, 'no-requests')

        // Toggle the home link, assert on the homepage content
        const homeLink = await act(
          async () => {
            return reveal(browser, '/')
          },
          { includes: 'home-page' }
        )

        // Navigate home, assert no requests are made
        await act(async () => {
          await homeLink.click()
          await waitForElement(browser, '#home-page')
        }, 'no-requests')

        // Toggle the link to the other page again, navigate, assert no requests (because it's cached)
        const number = await act(async () => {
          const link = await reveal(browser, '/0')
          await link.click()
          return readText(browser, '#random-number', 10_000)
        }, 'no-requests')

        expect(number).toBe(randomNumber)

        // Navigate back home
        await act(async () => {
          const link = await reveal(browser, '/')
          await link.click()
          await waitForElement(browser, '#home-page')
        }, 'no-requests')

        // Fast forward 5 minutes
        await browser.clock.fastForward(5 * 60 * 1000)

        // Toggle the link to the other page again, assert on prefetch content
        const linkAfterExpiry = await act(
          async () => {
            return reveal(browser, '/0')
          },
          { includes: 'random-number' }
        )

        // Navigate to the page and verify the content is fresh (different from cached)
        const newNumber = await act(async () => {
          await linkAfterExpiry.click()
          return readText(browser, '#random-number', 10_000)
        }, 'no-requests')

        expect(newNumber).not.toBe(randomNumber)
      })
    })
  }
)
