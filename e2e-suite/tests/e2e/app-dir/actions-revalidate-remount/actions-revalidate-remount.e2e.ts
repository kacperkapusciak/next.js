// Ported from test/e2e/app-dir/actions-revalidate-remount/actions-revalidate-remount.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('actions-revalidate-remount', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-revalidate-remount/actions-revalidate-remount.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not remount the page + loading component when revalidating', async ({ browser }) => {
    await openPage(browser, next, '/test', { recordLogs: true })
    const timeElement = browser.locator('#time')
    await timeElement.waitFor({ timeout: 5_000 })
    const initialTime = await timeElement.textContent()

    expect(initialTime).toMatch(/Time: \d+/)

    await browser.locator('button').first().click()

    await timeElement.waitFor({ timeout: 5_000 })
    await expect(async () => {
      const time = await timeElement.textContent()
      expect(time).toMatch(/Time: \d+/)

      // The time should be updated
      expect(initialTime).not.toBe(time)

      const logs = (await browserLogs(browser)).filter((log) => log.message === 'Loading Mounted')

      // There should not be any loading logs
      expect(logs.length).toBe(0)
    }).toPass({ timeout: 3_000 })
  })
})
