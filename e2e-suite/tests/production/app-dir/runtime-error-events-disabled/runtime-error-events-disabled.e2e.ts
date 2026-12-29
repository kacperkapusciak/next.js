// Ported from test/production/app-dir/runtime-error-events-disabled/runtime-error-events-disabled.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('runtime-error-events-disabled', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/runtime-error-events-disabled/runtime-error-events-disabled.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not open an HMR socket in production even when reporting is enabled', async ({
    browser,
  }) => {
    const sockets: string[] = []
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('websocket', (socket) => {
          sockets.push(socket.url())
        })
      },
    })
    await browser.locator('#throw').click({ timeout: 5_000 })
    await browser.locator('#increment').click({ timeout: 5_000 })
    await browser.locator('#count').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#count')).toHaveText('1')
    expect(sockets.filter((url) => url.includes('/_next/hmr'))).toEqual([])
    expect((await fetch(next.url + '/_next/hmr')).status).toBe(404)
  })
})
