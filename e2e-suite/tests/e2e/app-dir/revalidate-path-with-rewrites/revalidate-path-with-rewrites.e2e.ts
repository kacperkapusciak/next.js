// Ported from test/e2e/app-dir/revalidate-path-with-rewrites/revalidate-path-with-rewrites.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('revalidatePath with rewrites', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/revalidate-path-with-rewrites/revalidate-path-with-rewrites.test.ts',
    setup: {
      buildArgs: [
        '--debug-build-paths',
        isCacheComponentsEnabled ? '!app/legacy/**/*' : '!app/cache-components/**/*',
      ],
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('static page', () => {
    test('should revalidate a static page that was rewritten', async ({ browser }) => {
      const randomData = browser.locator('#random-data')

      await openPage(browser, next, '/static')
      const initialRandomData = await randomData.textContent()

      expect(initialRandomData).toBeTruthy()

      // Verify the data is cached after refresh
      await browser.reload()
      expect(await randomData.textContent()).toBe(initialRandomData)

      // Trigger revalidation via route handler
      const revalidateRes = await fetch(next.url + '/api/revalidate?path=/static')
      expect(revalidateRes.status).toBe(200)

      // Verify the data changed after revalidation
      await expect(async () => {
        await browser.reload()
        expect(await randomData.textContent()).not.toBe(initialRandomData)
      }).toPass({ timeout: 3000 })
    })
  })

  test.describe('dynamic page', () => {
    test('should revalidate a dynamic page that was rewritten', async ({ browser }) => {
      const randomData = browser.locator('#random-data')

      await openPage(browser, next, '/dynamic')
      const initialRandomData = await randomData.textContent()

      expect(initialRandomData).toBeTruthy()

      // Verify the data is cached after refresh
      await browser.reload()
      expect(await randomData.textContent()).toBe(initialRandomData)

      // Trigger revalidation via route handler
      const revalidateRes = await fetch(next.url + '/api/revalidate?path=/dynamic')
      expect(revalidateRes.status).toBe(200)

      // Verify the data changed after revalidation
      await expect(async () => {
        await browser.reload()
        expect(await randomData.textContent()).not.toBe(initialRandomData)
      }).toPass({ timeout: 3000 })
    })
  })
})
