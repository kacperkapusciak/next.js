// Ported from test/development/app-hmr/server-restart.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { elementText, expectText } from '../app-dir/element.util.ts'

test.describe('app-dir server restart', () => {
  const next = createNextApp({
    source: 'test/development/app-hmr/server-restart.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      patchFileDelay: 1000,
      forcedPort: 'random',
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should reload the page when the server restarts', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(async () => {
      expect(await elementText(browser, 'body')).toMatch(/hello world/)
    }).toPass({ timeout: 3_000 })

    // Verify the counter is at 0 initially
    expect(await elementText(browser, '#counter-value')).toBe('Count: 0')

    // Click increment button to change state
    await browser.locator('#increment-button').click()
    expect(await elementText(browser, '#counter-value')).toBe('Count: 1')

    // Click again to make it 2
    await browser.locator('#increment-button').click()
    expect(await elementText(browser, '#counter-value')).toBe('Count: 2')

    // Set up reload detection before stopping the server
    let reloadPromise = new Promise((resolve) => {
      livePage().on('request', (req) => {
        if (req.url().endsWith('/')) {
          resolve(req.url())
        }
      })
    })

    await next.call('stop')

    // Start a new server instance on the same port (forcedPort: 'random' was
    // resolved to a concrete port in setup() so next.start() reuses it).
    await next.call('start')

    // Wait for the browser to reload
    await reloadPromise

    // Verify the page content is still available after reload
    await expect(async () => {
      expect(await elementText(browser, 'body')).toMatch(/hello world/)
    }).toPass({ timeout: 3_000 })

    // IMPORTANT: Verify the counter state is reset to 0 after reload
    // This proves the page actually reloaded and didn't just reconnect
    await expectText(browser, '#counter-value', 'Count: 0')
  })
})
