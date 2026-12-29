// Ported from test/e2e/app-dir/navigation/navigation-hash-and-history.test.ts
// Inlines registerNavigationHistory() from test/e2e/app-dir/navigation-history-utils.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const pageYOffset = (browser: Browser) => browser.evaluate<number>('window.pageYOffset')
const historyLength = (browser: Browser) => browser.evaluate<number>('window.history.length')

/** Clicks a link of a hash page and waits for the scroll position it leads to. */
async function checkScroll(browser: Browser, val: number | string, expectedScroll: number) {
  await browser.locator(`#link-to-${val}`).click({ timeout: 5_000 })
  await expect.poll(() => pageYOffset(browser), { timeout: 10_000 }).toEqual(expectedScroll)
}

async function expectHeading(browser: Browser, text: string) {
  await browser.locator('h1').waitFor({ timeout: 5_000 })
  await expect(browser.locator('h1')).toHaveText(text, { timeout: 3_000 })
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/navigation/navigation-hash-and-history.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const expectUrl = (browser: Browser, url: string) =>
    expect.poll(() => browser.url(), { timeout: 3_000 }).toEqual(next.url + url)

  test.describe('hash', () => {
    test('should scroll to the specified hash', async ({ browser }) => {
      // Requests made to navigate, excluding prefetches: a hash-only
      // navigation is same-document and must not fetch data, while
      // prefetch heuristics are free to fire at any time.
      const navigationRscRequestUrls = new Set<string>()
      await openPage(browser, next, '/hash', {
        beforePageLoad(page) {
          page.on('request', (req) => {
            const headers = req.headers()
            if (
              headers['rsc'] &&
              !headers['next-router-prefetch'] &&
              !headers['next-router-segment-prefetch']
            ) {
              navigationRscRequestUrls.add(req.url())
            }
          })
        },
      })

      const checkLink = async (val: number | string, expectedScroll: number) => {
        const link = browser.locator(`#link-to-${val}`)
        await link.waitFor({ timeout: 5_000 })
        const target = new URL((await link.getAttribute('href'))!, next.url)
        await link.click()

        // Both #top and #non-existent expect zero scroll. Don't start the
        // next navigation until the current hash has actually committed.
        await expect(async () => {
          expect(new URL(await browser.url()).hash).toBe(target.hash)
          expect(await pageYOffset(browser)).toBe(expectedScroll)
        }).toPass({ timeout: 10_000 })
      }

      if (!isNextDev) {
        await waitForIdleNetwork()
      }

      // Wait for all network requests to finish, and then initialize the flag
      // used to determine if any navigation RSC requests are made.
      navigationRscRequestUrls.clear()

      await checkLink(6, 128)
      await checkLink(50, 744)
      await checkLink(160, 2284)
      await checkLink(300, 4244)
      await checkLink(500, 7044) // this one is hash only (`href="#hash-500"`)
      await checkLink('top', 0)
      await checkLink('non-existent', 0)

      if (!isNextDev) {
        // Hash-only navigations must not fetch any data.
        expect(Array.from(navigationRscRequestUrls)).toEqual([])
      }

      await checkLink('query-param', 2284)
      await waitForIdleNetwork()

      const hasQueryParamRscRequest = Array.from(navigationRscRequestUrls).some((url) =>
        url.includes('with-query-param')
      )
      if (await gate(next, 'cacheComponents && prefetching')) {
        // The page doesn't read search params, and the layout's params didn't
        // change, so the navigation is served from the client cache.
        expect(hasQueryParamRscRequest).toBe(false)
      } else {
        // There should be an RSC request if the query param is changed
        expect(hasQueryParamRscRequest).toBe(true)
      }
    })

    test('should not scroll to hash when scroll={false} is set', async ({ browser }) => {
      await openPage(browser, next, '/hash-changes')
      const curScroll = await browser.evaluate<number>('document.documentElement.scrollTop')
      await browser.locator('#scroll-to-name-item-400-no-scroll').click({ timeout: 5_000 })
      expect(curScroll).toBe(
        await browser.evaluate<number>('document.documentElement.scrollTop')
      )
    })
  })

  test.describe('hash-with-scroll-offset', () => {
    test('should scroll to the specified hash', async ({ browser }) => {
      await openPage(browser, next, '/hash-with-scroll-offset')

      await checkScroll(browser, 6, 108)
      await checkScroll(browser, 50, 724)
      await checkScroll(browser, 160, 2264)
      await checkScroll(browser, 300, 4224)
      await checkScroll(browser, 500, 7024) // this one is hash only (`href="#hash-500"`)
      await checkScroll(browser, 'top', 0)
      await checkScroll(browser, 'non-existent', 0)
    })
  })

  test.describe('hash-link-back-to-same-page', () => {
    test('should scroll to the specified hash', async ({ browser }) => {
      await openPage(browser, next, '/hash-link-back-to-same-page')

      await checkScroll(browser, 6, 114)
      await checkScroll(browser, 50, 730)
      await checkScroll(browser, 160, 2270)

      // Navigate to other
      await browser.locator('#to-other-page').click({ timeout: 5_000 })
      // Wait for other ot load
      await browser.locator('#link-to-home').waitFor({ timeout: 10_000 })
      // Navigate back to hash-link-back-to-same-page
      await browser.locator('#link-to-home').click()
      // Wait for hash-link-back-to-same-page to load
      await browser.locator('#to-other-page').waitFor({ timeout: 10_000 })

      await expect.poll(() => pageYOffset(browser), { timeout: 3_000 }).toEqual(0)
    })
  })

  test.describe('relative hashes and queries', () => {
    const pathname = '/nested-relative-query-and-hash'

    test('should work with a hash-only href', async ({ browser }) => {
      await openPage(browser, next, pathname)
      await browser.locator('#link-to-h1-hash-only').click({ timeout: 5_000 })

      await expectUrl(browser, pathname + '#h1')
    })

    test('should work with a hash-only `router.push(...)`', async ({ browser }) => {
      await openPage(browser, next, pathname)
      await browser.locator('#button-to-h3-hash-only').click({ timeout: 5_000 })

      await expectUrl(browser, pathname + '#h3')
    })

    test('should work with a query-only href', async ({ browser }) => {
      await openPage(browser, next, pathname)
      await browser.locator('#link-to-dummy-query').click({ timeout: 5_000 })

      await expectUrl(browser, pathname + '?foo=1&bar=2')
    })

    test('should work with both relative hashes and queries', async ({ browser }) => {
      await openPage(browser, next, pathname)
      await browser.locator('#link-to-h2-with-hash-and-query').click({ timeout: 5_000 })

      await expectUrl(browser, pathname + '?here=ok#h2')

      // Only update hash
      await browser.locator('#link-to-h1-hash-only').click({ timeout: 5_000 })
      await expectUrl(browser, pathname + '?here=ok#h1')

      // Replace all with new query
      await browser.locator('#link-to-dummy-query').click({ timeout: 5_000 })
      await expectUrl(browser, pathname + '?foo=1&bar=2')

      // Add hash to existing query
      await browser.locator('#link-to-h1-hash-only').click({ timeout: 5_000 })
      await expectUrl(browser, pathname + '?foo=1&bar=2#h1')

      // Update hash again via `router.push(...)`
      await browser.locator('#button-to-h3-hash-only').click({ timeout: 5_000 })
      await expectUrl(browser, pathname + '?foo=1&bar=2#h3')
    })
  })

  test.describe('cross-pathname Link then same-pathname hash change', () => {
    const startPath = '/hash-cross-path-push'
    const destinationPath = '/hash-cross-path-push/destination'

    test('should replace (not concatenate) the hash when <Link> triggers the same-pathname hash change', async ({
      browser,
    }) => {
      await openPage(browser, next, startPath)

      await browser.locator('#link-to-target-foo').click({ timeout: 5_000 })
      await expectUrl(browser, destinationPath + '#foo')

      await browser.locator('#link-to-target-baz').click({ timeout: 5_000 })
      await expectUrl(browser, destinationPath + '#baz')
    })
  })

  // Dev runs these separately; start and deploy reuse the existing build.
  if (isNextDev) return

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

      await browser
        .locator("[href='/scroll-restoration/other']")
        .click({ timeout: 5_000 })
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
      await expect
        .poll(() => historyLength(browser), { timeout: 3_000 })
        .toBe(initialLength + 1)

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
