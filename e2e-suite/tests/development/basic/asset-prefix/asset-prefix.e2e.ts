// Ported from test/development/basic/asset-prefix/asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('asset-prefix', () => {
  const next = createNextApp({
    source: 'test/development/basic/asset-prefix/asset-prefix.test.ts',
    setup: {
      files: fileRef('fixture'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load the app properly without reloading', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })
    await browser.evaluate(`window.__v = 1`)

    await expect(browser.locator('#text').first()).toHaveText('Hello World')

    await expect
      .poll(
        async () => {
          const logs = await browserLogs(browser)
          const hasError = logs.some((log) => log.message.includes('Failed to fetch'))
          return hasError ? 'error' : 'success'
        },
        { timeout: 30_000 }
      )
      .toBe('success')

    expect(await browser.evaluate(`window.__v`)).toBe(1)
  })

  test('should navigate to another page without hard navigating', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`window.__v = 1`)
    await browser.locator('[href="/page2"]').first().click()
    await browser.locator('div').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('div').first()).toHaveText('Page 2', { timeout: 3_000 })
    expect(await browser.evaluate(`window.__v`)).toBe(1)
  })

  test.describe('rewrites', () => {
    test('rewrites that do not start with assetPrefix should still work', async () => {
      const res = await fetch(next.url + '/not-custom-asset-prefix/api/test-json')
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })

    test('should respect rewrites that start with assetPrefix', async () => {
      const res = await fetch(next.url + '/custom-asset-prefix/api/test-json')
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })
  })
})
