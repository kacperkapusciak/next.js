// Ported from test/production/fatal-render-error/index.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('fatal-render-error', () => {
  const next = createNextApp({
    source: 'test/production/fatal-render-error/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render page without error correctly', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('index page')
    expect(html).toContain('from _app')
  })

  test('should handle fatal error in _app and _error without loop on direct visit', async ({
    browser,
  }) => {
    await openPage(browser, next, '/with-error')

    // wait a bit to see if we are rendering multiple times unexpectedly
    await waitFor(500)
    expect(await browser.evaluate('window.renderAttempts')).toBeLessThan(10)

    const html = await browser.evaluate(() => document.documentElement.innerHTML)
    expect(html).not.toContain('from _app')
    expect(html).toContain('Application error: a client-side exception has occurred')
  })

  test('should handle fatal error in _app and _error without loop on client-transition', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.renderAttempts = 0')

    // The source's `eval` ignores a rejected push.
    await browser.evaluate('window.next.router.push("/with-error").catch(() => null)')
    await expect
      .poll(() => browser.evaluate('location.pathname'), { timeout: 30_000 })
      .toBe('/with-error')

    // wait a bit to see if we are rendering multiple times unexpectedly
    await waitFor(500)
    expect(await browser.evaluate('window.renderAttempts')).toBeLessThan(10)

    const html = await browser.evaluate(() => document.documentElement.innerHTML)
    expect(html).not.toContain('from _app')
    expect(html).toContain('Application error: a client-side exception has occurred')
  })
})
