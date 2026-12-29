// Ported from test/production/app-dir/graceful-degrade/graceful-degrade.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { deleteBrowserDynamicChunks, errorLogs } from './graceful-degrade.util.ts'

test.describe('graceful-degrade', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/graceful-degrade/graceful-degrade.test.ts',
  })

  // Delete client chunks to simulate chunk loading failure
  test.beforeAll(async () => {
    await next.start()
    await deleteBrowserDynamicChunks(next)
  })
  test.afterAll(() => next.stop())

  test('should degrade to graceful error when chunk loading fails in ssr for bot', async ({
    browser,
  }) => {
    await openPage(browser, next, '/chunk-loading-failed', {
      userAgent: 'Googlebot',
      recordLogs: true,
    })

    expect(await errorLogs(browser)).toMatch(/Failed to load resource./)
    // Should show the original content
    const originHtml = browser.locator('html')
    const originBody = browser.locator('body')
    await originHtml.waitFor({ timeout: 5_000 })
    await originBody.waitFor({ timeout: 5_000 })
    expect(await originHtml.getAttribute('class')).toBe('layout-cls')
    expect(await originBody.getAttribute('class')).toBe('body-cls')

    // Do not contain the global error boundary text
    expect(await originBody.textContent()).not.toMatch(/This page couldn\u2019t load/)
  })

  test('should preserve the ssr html when browser errors for bot', async ({ browser }) => {
    await openPage(browser, next, '/browser-crash', {
      userAgent: 'Googlebot',
      recordLogs: true,
    })

    expect(await errorLogs(browser)).toMatch(/Error: boom/)

    await browser.locator('body').waitFor({ timeout: 5_000 })
    const bodyText = await browser.locator('body').textContent()
    expect(bodyText).not.toMatch(/This page couldn\u2019t load/)
    expect(bodyText).toMatch(/fine/)
  })
})
