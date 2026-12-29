// Ported from test/production/app-dir/graceful-degrade/graceful-degrade-non-bot.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { deleteBrowserDynamicChunks, errorLogs } from './graceful-degrade.util.ts'

test.describe('graceful-degrade - non bot', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/graceful-degrade/graceful-degrade-non-bot.test.ts',
  })

  // Delete client chunks to simulate chunk loading failure
  test.beforeAll(async () => {
    await next.start()
    await deleteBrowserDynamicChunks(next)
  })
  test.afterAll(() => next.stop())

  test('should not degrade to graceful error when chunk loading fails in ssr for non-bot user agents', async ({
    browser,
  }) => {
    await openPage(browser, next, '/chunk-loading-failed', { recordLogs: true })

    expect(await errorLogs(browser)).toMatch(/Failed to load resource./)
    // Should not show the original content
    const html = browser.locator('html')
    const body = browser.locator('body')
    await html.waitFor({ timeout: 5_000 })
    await body.waitFor({ timeout: 5_000 })
    expect(await html.getAttribute('class')).not.toBe('layout-cls')
    expect(await body.getAttribute('class')).not.toBe('body-cls')

    // Client errors show "This page couldn\u2019t load"
    expect(await body.textContent()).toMatch(/This page couldn\u2019t load/)
  })

  test('should show error boundary when browser errors when error boundary is defined', async ({
    browser,
  }) => {
    await openPage(browser, next, '/browser-crash-error-boundary', { recordLogs: true })

    expect(await errorLogs(browser)).toMatch(/Error: boom/)

    await browser.locator('body').waitFor({ timeout: 5_000 })
    const bodyText = await browser.locator('body').textContent()
    expect(bodyText).toMatch(/Custom error boundary/)
    expect(bodyText).not.toMatch(/fine/)
  })
})
