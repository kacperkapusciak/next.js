// Ported from test/development/pages-dir/client-navigation/shallow-routing.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Client navigation with shallow routing', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/shallow-routing.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function incrementCounterTwice(browser: Browser) {
    await openPage(browser, next, '/nav/shallow-routing')
    // Each click reads the counter from the last rendered router.query.
    for (const count of [1, 2]) {
      await browser.locator('#increase').click()
      await expect(browser.locator('#counter')).toHaveText(`Counter: ${count}`, { timeout: 3000 })
    }
  }

  test('should update the url without running getInitialProps', async ({ browser }) => {
    await incrementCounterTwice(browser)

    await expect(browser.locator('#get-initial-props-run-count')).toHaveText(
      'getInitialProps run count: 1'
    )
  })

  test('should handle the back button and should not run getInitialProps', async ({ browser }) => {
    await incrementCounterTwice(browser)

    await browser.back()

    await expect(browser.locator('#counter')).toHaveText('Counter: 1', { timeout: 3000 })

    await expect(browser.locator('#get-initial-props-run-count')).toHaveText(
      'getInitialProps run count: 1'
    )
  })

  test('should run getInitialProps always when rending the page to the screen', async ({
    browser,
  }) => {
    await incrementCounterTwice(browser)

    await browser.locator('#home-link').click()
    await browser.locator('.nav-home').waitFor({ timeout: 10_000 })
    await browser.back()
    await browser.locator('.shallow-routing').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#counter')).toHaveText('Counter: 2')

    await expect(browser.locator('#get-initial-props-run-count')).toHaveText(
      'getInitialProps run count: 2'
    )
  })

  test('should keep the scroll position on shallow routing', async ({ browser }) => {
    const pageYOffset = () => browser.evaluate<number>('window.pageYOffset')

    await openPage(browser, next, '/nav/shallow-routing')
    await browser.evaluate(() => {
      document.querySelector('#increase')!.scrollIntoView()
      return null
    })
    const scrollPosition = await pageYOffset()

    expect(scrollPosition).toBeGreaterThan(3000)

    await browser.locator('#increase').click()
    await expect(browser.locator('#counter')).toHaveText('Counter: 1', { timeout: 3000 })
    const newScrollPosition = await pageYOffset()

    expect(newScrollPosition).toBe(scrollPosition)

    await browser.locator('#increase2').click()
    await expect(async () => {
      expect(await browser.locator('#counter').textContent()).toBe('Counter: 2')
      expect(await pageYOffset()).toBe(0)
    }).toPass({ timeout: 3000 })

    await browser.evaluate(() => {
      document.querySelector('#invalidShallow')!.scrollIntoView()
      return null
    })
    const scrollPositionDown = await pageYOffset()

    expect(scrollPositionDown).toBeGreaterThan(3000)

    await browser.locator('#invalidShallow').click()
    await browser.locator('.nav-home').waitFor({ timeout: 10_000 })
    await expect.poll(pageYOffset, { timeout: 3000 }).toBe(0)
  })
})
