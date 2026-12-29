// Ported from test/e2e/app-dir/back-forward-cache/back-forward-cache.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function accumulateStateOnPage1(browser: Browser) {
  const incrementButton1 = browser.locator('#increment-button-1')
  const counterDisplay1 = browser.locator('#counter-display-1')
  await expect(async () => {
    // we do this inside of retry in case button event handler
    // isn't ready yet
    await incrementButton1.click()

    expect(await counterDisplay1.textContent()).toBe('Count: 1')
  }).toPass({ timeout: 3000, intervals: [500] })
  await incrementButton1.click()

  await expect(counterDisplay1).toHaveText('Count: 2')
}

async function accumulateStateOnPage2(browser: Browser) {
  const incrementButton2 = browser.locator('#increment-button-2')
  for (let i = 0; i < 9; i++) {
    await incrementButton2.click()
  }
  await expect(browser.locator('#counter-display-2')).toHaveText('Count: 9')
}

// Pages kept in the bfcache stay in the document, hidden.
const heading = (browser: Browser) => browser.locator('h2:visible')

test.describe('back/forward cache', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/back-forward-cache/back-forward-cache.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('React state is preserved when navigating with back/forward buttons', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page/1')

    // Accumulate some state on page 1.
    await accumulateStateOnPage1(browser)

    // Navigate to page 2. Accumulate some state here, too.
    await browser.locator('a[href="/page/2"]').click()
    await accumulateStateOnPage2(browser)

    // Navigate back to page 1. Its state should be preserved.
    await browser.back()
    await browser.locator('#counter-display-1').waitFor()
    await expect(browser.locator('#counter-display-1')).toHaveText('Count: 2')

    // Navigate forward to page 2. Its state should be preserved.
    await browser.forward()
    await browser.locator('#counter-display-2').waitFor()
    await expect(browser.locator('#counter-display-2')).toHaveText('Count: 9')
  })

  test('React state is preserved when navigating back/forward with links', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page/1')

    // Accumulate some state on page 1.
    await accumulateStateOnPage1(browser)

    // Navigate to page 2. Accumulate some state here, too.
    const linkToPage2 = browser.locator('a[href="/page/2"]')
    await linkToPage2.click()
    await accumulateStateOnPage2(browser)

    // Navigate back to page 1. Its state should be preserved.
    await browser.locator('a[href="/page/1"]').click()
    await browser.locator('#counter-display-1').waitFor()
    await expect(browser.locator('#counter-display-1')).toHaveText('Count: 2')

    // Navigate back to page 2. Its state should be preserved.
    await linkToPage2.click()
    await browser.locator('#counter-display-2').waitFor()
    await expect(browser.locator('#counter-display-2')).toHaveText('Count: 9')
  })

  test(
    'React state is preserved when navigating back to a page with different search params than before ',
    {
      skip: 'FIXME: Flaky test: https://vercel.slack.com/archives/C07CJPHL49E/p1758009379720479',
    },
    async ({ browser }) => {
      await openPage(browser, next, '/page/1')

      // Accumulate some state on page 1.
      await accumulateStateOnPage1(browser)

      // Navigate to page 2.
      await browser.locator('a[href="/page/2"]').click()

      // Navigate back to page 1, but with a different search param.
      await browser.locator('a[href="/page/1?param=true"]').click()

      await expect(async () => {
        expect(await browser.locator('#counter-display-1:visible').textContent()).toBe('Count: 2')
        expect(await browser.locator('#has-search-param-1:visible').textContent()).toBe(
          'Has search param: yes'
        )
      }).toPass({ timeout: 3000, intervals: [500] })
    }
  )

  test('bfcache only preserves up to N entries', async ({ browser }) => {
    // The current limit is hardcoded to 3.
    await openPage(browser, next, '/page/1')
    await expect(heading(browser)).toHaveText('Page 1', { timeout: 3000 })

    // Accumulate some state on page 1.
    await accumulateStateOnPage1(browser)

    // Navigate to page 2. Accumulate some state here, too.
    const linkToPage2 = browser.locator('a[href="/page/2"]')
    await linkToPage2.click()
    await expect(heading(browser)).toHaveText('Page 2', { timeout: 3000 })

    await accumulateStateOnPage2(browser)

    // Navigate to 2 additional pages.
    await browser.locator('a[href="/page/3"]').click()
    await expect(heading(browser)).toHaveText('Page 3', { timeout: 3000 })
    await browser.locator('a[href="/page/4"]').click()
    await expect(heading(browser)).toHaveText('Page 4', { timeout: 3000 })

    // The bfcache size is now 4. Because the limit is 3, page 1 should have
    // been evicted, but not page 2.

    // Navigate to page 2 to confirm its state is preserved.
    await linkToPage2.click()
    await expect(heading(browser)).toHaveText('Page 2', { timeout: 3000 })
    await browser.locator('#counter-display-2').waitFor()
    await expect(browser.locator('#counter-display-2')).toHaveText('Count: 9')

    // Navigate back to page 1 to confirm its state is not preserved.
    await browser.locator('a[href="/page/1"]').click()
    await expect(heading(browser)).toHaveText('Page 1', { timeout: 3000 })

    await browser.locator('#counter-display-1').waitFor()
    await expect(browser.locator('#counter-display-1')).toHaveText('Count: 0')
  })

  test('navigate back and forth repeatedly between the same pages without evicting', async ({
    browser,
  }) => {
    // The current limit is hardcoded to 3.
    await openPage(browser, next, '/page/1')

    // Accumulate some state on page 1.
    await accumulateStateOnPage1(browser)

    // Navigate to page 2. Accumulate some state here, too.
    const linkToPage2 = browser.locator('a[href="/page/2"]')
    await linkToPage2.click()
    await accumulateStateOnPage2(browser)

    // Navigate between pages 1 and 2 repeatedly
    const linkToPage1 = browser.locator('a[href="/page/1"]')
    await linkToPage1.click()
    await linkToPage2.click()
    await linkToPage1.click()
    await linkToPage2.click()
    await linkToPage1.click()
    await linkToPage2.click()

    // Confirm the state is preserved on both pages.
    await browser.locator('#counter-display-2').waitFor()
    await expect(browser.locator('#counter-display-2')).toHaveText('Count: 9')

    await linkToPage1.click()
    await browser.locator('#counter-display-1').waitFor()
    await expect(browser.locator('#counter-display-1')).toHaveText('Count: 2')
  })
})
