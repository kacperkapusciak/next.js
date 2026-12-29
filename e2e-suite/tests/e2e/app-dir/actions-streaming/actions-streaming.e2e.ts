// Ported from test/e2e/app-dir/actions-streaming/actions-streaming.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('actions-streaming', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions-streaming/actions-streaming.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('actions returning a ReadableStream', () => {
    test('should properly stream the response without buffering', async ({ browser }) => {
      await openPage(browser, next, '/readable-stream')
      await browser.locator('#stream-button').click()

      await expect(browser.locator('#stream-button')).toHaveText('Streaming...')

      // If we're streaming properly, we should see the first chunks arrive
      // quickly.
      await expect(browser.locator('h3').first()).toHaveText(/Received \d+ chunks/)
      await expect(browser.locator('#chunks')).toContainText('Lorem ipsum dolor sit')

      // Finally, wait for the response to finish streaming.
      await expect(async () => {
        expect(await browser.locator('h3').first().textContent()).toBe('Received 50 chunks')
        expect(await browser.locator('#stream-button').textContent()).toBe('Start Stream')
      }).toPass({ timeout: 15_000, intervals: [500] })
    })
  })
})
