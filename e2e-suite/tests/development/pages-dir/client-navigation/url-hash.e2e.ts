// Ported from test/development/pages-dir/client-navigation/url-hash.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

// Ported from test/development/pages-dir/client-navigation/scroll-position.util.ts
async function expectScrolledTo(browser: Browser, getElementJs: string) {
  await expect(async () => {
    const { expected, actual } = await browser.evaluate<{
      expected: number
      actual: number
    }>(`(() => {
      const el = ${getElementJs}
      // Scrolling to an anchor near the bottom of the page is clamped to the
      // maximum scroll position.
      const expected = Math.min(
        el.getBoundingClientRect().top + window.pageYOffset,
        document.documentElement.scrollHeight - window.innerHeight
      )
      return { expected, actual: window.pageYOffset }
    })()`)
    expect(expected).toBeGreaterThan(0)
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1)
  }).toPass({ timeout: 3_000 })
}

const expectScrolledToTop = (browser: Browser) =>
  expect.poll(() => browser.evaluate<number>('window.pageYOffset'), { timeout: 3_000 }).toBe(0)

// The old helper waited 5 s for the element inside its 3 s retry.
async function expectText(browser: Browser, selector: string, text: string) {
  await browser.locator(selector).first().waitFor({ timeout: 5_000 })
  await expect(browser.locator(selector).first()).toHaveText(text, { timeout: 3_000 })
}

test.describe('Client navigation with URL hash', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/url-hash.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('when hash changes', () => {
    test.describe('check hydration mis-match', () => {
      test('should not have hydration mis-match for hash link', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes', { recordLogs: true })
        const logs = await browserLogs(browser)
        expect(logs.some(({ message }) => message.includes('Warning: Prop'))).toEqual(false)
      })
    })

    test.describe('when hash change via Link', () => {
      test('should not run getInitialProps', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#via-link').click()

        await expectText(browser, 'p', 'COUNT: 0')
      })

      test('should scroll to the specified position on the same page', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        // Scrolls to item 400 on the page
        await browser.locator('#scroll-to-item-400').click()

        await expectScrolledTo(browser, "document.getElementById('item-400')")

        // Scrolls back to top when scrolling to `#` with no value.
        await browser.locator('#via-empty-hash').click()

        await expectScrolledToTop(browser)

        // Scrolls to item 400 on the page
        await browser.locator('#scroll-to-item-400').click()

        await expectScrolledTo(browser, "document.getElementById('item-400')")

        // Scrolls back to top when clicking link with href `#top`.
        await browser.locator('#via-top-hash').click()

        await expectScrolledToTop(browser)

        // Scrolls to cjk anchor on the page
        await browser.locator('#scroll-to-cjk-anchor').click()

        await expectScrolledTo(browser, "document.getElementById('中文')")
      })

      test('should not scroll to hash when scroll={false} is set', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')
        const readScrollTop = () => browser.evaluate<number>('document.documentElement.scrollTop')
        const curScroll = await readScrollTop()
        await browser.locator('#scroll-to-name-item-400-no-scroll').click()

        await expect.poll(readScrollTop, { timeout: 3_000 }).toBe(curScroll)
      })

      test('should scroll to the specified position on the same page with a name property', async ({
        browser,
      }) => {
        await openPage(browser, next, '/nav/hash-changes')

        // Scrolls to item 400 with name="name-item-400" on the page
        await browser.locator('#scroll-to-name-item-400').click()

        await expectScrolledTo(browser, "document.getElementsByName('name-item-400')[0]")

        // Scrolls back to top when scrolling to `#` with no value.
        await browser.locator('#via-empty-hash').click()

        await expectScrolledToTop(browser)
      })

      test('should scroll to the specified position to a new page', async ({ browser }) => {
        await openPage(browser, next, '/nav')

        // Scrolls to item 400 on the page
        await browser.locator('#scroll-to-hash').click()
        await browser.locator('#hash-changes-page').waitFor()

        await expectScrolledTo(browser, "document.getElementById('item-400')")
      })

      test('should scroll to the specified CJK position to a new page', async ({ browser }) => {
        await openPage(browser, next, '/nav')

        // Scrolls to CJK anchor on the page
        await browser.locator('#scroll-to-cjk-hash').click()
        await browser.locator('#hash-changes-page').waitFor()

        await expectScrolledTo(browser, "document.getElementById('中文')")
      })

      test('Should update asPath', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#via-link').click()

        await expectText(browser, 'div#asPath', 'ASPATH: /nav/hash-changes#via-link')
      })
    })

    test.describe('when hash change via A tag', () => {
      test('should not run getInitialProps', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#via-a').click()

        await expectText(browser, 'p', 'COUNT: 0')
      })
    })

    test.describe('when hash get removed', () => {
      test('should not run getInitialProps', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#via-a').click()
        await browser.locator('#page-url').click()

        await expectText(browser, 'p', 'COUNT: 1')
      })

      test('should not run getInitialProps when removing via back', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#scroll-to-item-400').click()
        await browser.back()

        await expectText(browser, 'p', 'COUNT: 0')
      })
    })

    test.describe('when hash set to empty', () => {
      test('should not run getInitialProps', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes')

        await browser.locator('#via-a').click()
        await browser.locator('#via-empty-hash').click()

        await expectText(browser, 'p', 'COUNT: 0')
      })
    })
  })

  test.describe('when hash changes with state', () => {
    test.describe('when passing state via hash change', () => {
      test('should increment the history state counter', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes-with-state#')

        await browser.locator('#increment-history-count').click()
        await browser.locator('#increment-history-count').click()

        await expectText(browser, 'div#history-count', 'HISTORY COUNT: 2')

        // getInitialProps should not be called with only hash changes
        expect(await browser.locator('p').first().textContent()).toBe('COUNT: 0')
      })

      test('should increment the shallow history state counter', async ({ browser }) => {
        await openPage(browser, next, '/nav/hash-changes-with-state#')

        await browser.locator('#increment-shallow-history-count').click()
        await browser.locator('#increment-shallow-history-count').click()

        await expectText(browser, 'div#shallow-history-count', 'SHALLOW HISTORY COUNT: 2')

        expect(await browser.locator('p').first().textContent()).toBe('COUNT: 0')
      })
    })
  })
})
