// Ported from test/e2e/app-dir/app-client-cache/client-cache.defaults.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { openPage } from '../../../../support/open.ts'
import {
  browserConfigWithFixedTime,
  click,
  clickAndRead,
  createRequestsListener,
  expectFullPagePrefetch,
  fastForward,
  getPathname,
  hasElement,
  readText,
  waitForElement,
} from './client-cache.util.ts'

test.describe('app dir client cache semantics (default semantics)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-client-cache/client-cache.defaults.test.ts',
    setup: {
      files: fileRef('fixtures/regular'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    // dev doesn't support prefetch={true}, so this just performs a basic test to make sure data is reused for 30s
    test('should return fresh data every navigation', async ({ browser }) => {
      await openPage(browser, next, '/', browserConfigWithFixedTime)

      // navigate to prefetch-auto page
      await click(browser, '[href="/1"]')

      let initialNumber = await readText(browser, '#random-number')

      // Navigate back to the index, and then back to the prefetch-auto page
      await click(browser, '[href="/"]')
      await fastForward(browser, 5 * 1000)
      await click(browser, '[href="/1"]')

      let newNumber = await readText(browser, '#random-number')

      expect(newNumber).not.toBe(initialNumber)
    })
  } else {
    test.describe('prefetch={true}', () => {
      test('should prefetch the full page', async ({ browser }) => {
        await expectFullPagePrefetch(browser, next)
      })

      test('should re-use the cache for the full page, only for 5 mins', async ({ browser }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)
        const randomNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        await click(browser, '[href="/"]')

        const number = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(number).toBe(randomNumber)

        await fastForward(browser, 5 * 60 * 1000)

        await click(browser, '[href="/"]')

        const newNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(newNumber).not.toBe(randomNumber)
      })

      test('should prefetch again after 5 mins if the link is visible again', async ({
        browser,
      }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)
        const { getRequests, clearRequests } = await createRequestsListener(browser)

        await expect
          .poll(
            () =>
              getRequests().some(
                ([url, didPartialPrefetch]) => getPathname(url) === '/0' && !didPartialPrefetch
              ),
            { timeout: 30_000 }
          )
          .toBe(true)

        const randomNumber = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        await fastForward(browser, 5 * 60 * 1000)
        clearRequests()

        await click(browser, '[href="/"]')

        await expect
          .poll(
            () =>
              getRequests().some(
                ([url, didPartialPrefetch]) => getPathname(url) === '/0' && !didPartialPrefetch
              ),
            { timeout: 30_000 }
          )
          .toBe(true)

        const number = await clickAndRead(browser, '[href="/0?timeout=0"]', '#random-number')

        expect(number).not.toBe(randomNumber)
      })
    })
    test.describe('prefetch={false}', () => {
      test.beforeEach(async ({ browser }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)
      })
      test('should not prefetch the page at all', async ({ browser }) => {
        const { getRequests } = await createRequestsListener(browser)

        await click(browser, '[href="/2"]')
        await waitForElement(browser, '#random-number')

        expect(getRequests().filter(([url]) => getPathname(url) === '/2')).toHaveLength(1)

        expect(
          getRequests().some(
            ([url, didPartialPrefetch]) => getPathname(url) === '/2' && didPartialPrefetch
          )
        ).toBe(false)
      })
      test('should not re-use the page segment cache', async ({ browser }) => {
        const randomNumber = await clickAndRead(browser, '[href="/2"]', '#random-number')

        await click(browser, '[href="/"]')

        const number = await clickAndRead(browser, '[href="/2"]', '#random-number')

        expect(number).not.toBe(randomNumber)

        await fastForward(browser, 30 * 1000)

        await click(browser, '[href="/"]')

        const newNumber = await clickAndRead(browser, '[href="/2"]', '#random-number')

        expect(newNumber).not.toBe(randomNumber)
      })
    })
    test.describe('prefetch={undefined} - default', () => {
      test.beforeEach(async ({ browser }) => {
        await openPage(browser, next, '/', browserConfigWithFixedTime)
      })

      test('should prefetch partially a dynamic page', async ({ browser }) => {
        const { getRequests, clearRequests } = await createRequestsListener(browser)

        await expect
          .poll(
            () =>
              getRequests().some(
                ([url, didPartialPrefetch]) => getPathname(url) === '/1' && didPartialPrefetch
              ),
            { timeout: 30_000 }
          )
          .toBe(true)

        clearRequests()

        await click(browser, '[href="/1"]')
        await waitForElement(browser, '#random-number')

        expect(
          getRequests().some(
            ([url, didPartialPrefetch]) => getPathname(url) === '/1' && !didPartialPrefetch
          )
        ).toBe(true)
      })
      test('should not re-use the page segment cache', async ({ browser }) => {
        const randomNumber = await clickAndRead(browser, '[href="/1"]', '#random-number')

        await click(browser, '[href="/"]')

        const number = await clickAndRead(browser, '[href="/1"]', '#random-number')

        expect(number).not.toBe(randomNumber)

        await fastForward(browser, 5 * 1000)

        await click(browser, '[href="/"]')

        const newNumber = await clickAndRead(browser, '[href="/1"]', '#random-number')

        expect(newNumber).not.toBe(randomNumber)

        await fastForward(browser, 30 * 1000)

        await click(browser, '[href="/"]')

        const newNumber2 = await clickAndRead(browser, '[href="/1"]', '#random-number')

        expect(newNumber2).not.toBe(newNumber)
      })

      test('should refetch the full page after 5 mins', async ({ browser }) => {
        // Wait for initial prefetch to complete before clicking
        await waitForIdleNetwork()

        const randomLoadingNumber = await clickAndRead(
          browser,
          '[href="/1?timeout=1000"]',
          '#loading'
        )

        const randomNumber = await readText(browser, '#random-number', 10_000)

        await fastForward(browser, 5 * 60 * 1000)

        await click(browser, '[href="/"]')
        await waitForElement(browser, '[href="/1?timeout=1000"]')

        // Wait for prefetch requests to complete before clicking, otherwise
        // clicking during an in-flight prefetch aborts it and skips loading state
        await waitForIdleNetwork()

        const newLoadingNumber = await clickAndRead(browser, '[href="/1?timeout=1000"]', '#loading')

        const newNumber = await readText(browser, '#random-number', 10_000)

        expect(newLoadingNumber).not.toBe(randomLoadingNumber)

        expect(newNumber).not.toBe(randomNumber)
      })

      test('should respect a loading boundary that returns `null`', async ({ browser }) => {
        await click(browser, '[href="/null-loading"]')

        // the page content should disappear immediately
        await expect
          .poll(() => hasElement(browser, '[href="/null-loading"]'), { timeout: 3_000 })
          .toBe(false)

        // the root layout should still be visible
        expect(await hasElement(browser, '#root-layout')).toBe(true)

        // the dynamic content should eventually appear
        await waitForElement(browser, '#random-number')
        expect(await hasElement(browser, '#random-number')).toBe(true)
      })
    })

    test('should renew the initial seeded data after expiration time', async ({ browser }) => {
      await openPage(browser, next, '/without-loading/1', browserConfigWithFixedTime)

      const initialNumber = await readText(browser, '#random-number')

      // Expire the cache
      await fastForward(browser, 30 * 1000)
      await click(browser, '[href="/without-loading"]')
      await click(browser, '[href="/without-loading/1"]')

      const newNumber = await readText(browser, '#random-number')

      // The number should be different, as the seeded data has expired after 30s
      expect(newNumber).not.toBe(initialNumber)
    })
  }
})
