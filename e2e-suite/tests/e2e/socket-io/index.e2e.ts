// Ported from test/e2e/socket-io/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// Deploy mode exclusion: This suite controls a local server or proxy process.
// the socket.io setup relies on patching next's `http.Server` instance,
// which we can't do when deployed
test.describe('socket-io', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/socket-io/index.test.ts',
    setup: {
      dependencies: {
        'socket.io': '4.7.2',
        'socket.io-client': '4.7.2',
        'utf-8-validate': '6.0.3',
        bufferutil: '4.0.8',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support socket.io without falling back to polling', async ({ browser }) => {
    let requestsCount = 0

    // The old wrapper closed the first page when it opened the second, so both
    // of the source's browsers were this last page.
    await openPage(browser, next, '/')
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('request', () => {
          requestsCount++
        })
      },
    })

    const status = browser.locator('#status')
    await status.waitFor({ timeout: 5_000 })
    await expect(status).toHaveText('Connected', { timeout: 3_000 })

    const input = browser.locator('input').first()

    await input.fill('hello world')
    await expect.poll(() => input.inputValue(), { timeout: 10_000 }).toContain('hello world')

    expect(requestsCount).toBeGreaterThan(0)
    const currentRequestsCount = requestsCount

    await input.fill('123456')
    await expect.poll(() => input.inputValue(), { timeout: 10_000 }).toContain('123456')

    // There should be no new requests (polling) and using the existing WS connection
    expect(requestsCount).toBe(currentRequestsCount)
  })
})
