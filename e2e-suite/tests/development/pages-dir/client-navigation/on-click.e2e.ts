// Ported from test/development/pages-dir/client-navigation/on-click.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Client navigation with onClick action', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/on-click.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should reload the page and perform additional action', async ({ browser }) => {
    const queryCount = browser.locator('#query-count')
    const stateCount = browser.locator('#state-count')

    await openPage(browser, next, '/nav/on-click')
    await expect(queryCount).toHaveText('QUERY COUNT: 0')
    await expect(stateCount).toHaveText('STATE COUNT: 0')

    await browser.locator('#on-click-link').click()

    await expect(queryCount).toHaveText('QUERY COUNT: 1', { timeout: 3000 })
    await expect(stateCount).toHaveText('STATE COUNT: 1', { timeout: 3000 })
  })

  test('should not reload if default was prevented', async ({ browser }) => {
    const queryCount = browser.locator('#query-count')
    const stateCount = browser.locator('#state-count')

    await openPage(browser, next, '/nav/on-click')
    await expect(queryCount).toHaveText('QUERY COUNT: 0')
    await expect(stateCount).toHaveText('STATE COUNT: 0')

    await browser.locator('#on-click-link-prevent-default').click()

    // Both counts are read in one pass, so a reload that follows the state
    // change is not hidden by an earlier read of the query count.
    await expect(async () => {
      expect(await queryCount.textContent()).toBe('QUERY COUNT: 0')
      expect(await stateCount.textContent()).toBe('STATE COUNT: 1')
    }).toPass({ timeout: 3000 })

    await browser.locator('#on-click-link').click()

    await expect(queryCount).toHaveText('QUERY COUNT: 1', { timeout: 3000 })
    await expect(stateCount).toHaveText('STATE COUNT: 2', { timeout: 3000 })
  })

  test('should always replace the state and perform additional action', async ({ browser }) => {
    const queryCount = browser.locator('#query-count')
    const stateCount = browser.locator('#state-count')

    await openPage(browser, next, '/nav')

    await browser.locator('#on-click-link').click()

    // The old helper waited 5 s for the element of the page being navigated to.
    await queryCount.waitFor({ timeout: 5000 })
    await expect(queryCount).toHaveText('QUERY COUNT: 1', { timeout: 3000 })

    await browser.locator('#on-click-link').click()

    await expect(queryCount).toHaveText('QUERY COUNT: 2', { timeout: 3000 })
    await expect(stateCount).toHaveText('STATE COUNT: 1', { timeout: 3000 })

    // Since we replace the state, back button would simply go us back to /nav
    await browser.back()
    await browser.locator('.nav-home').waitFor({ timeout: 10_000 })
  })
})
