// Ported from test/development/app-dir/app-dir-allowed-dev-origins/app-dir-allowed-dev-origins.test.ts
import os from 'node:os'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const HMR_DIAGNOSTIC = 'Could not connect to the Next.js dev server'

// The dev server listens on all interfaces in tests, so it can also be opened
// through a non-loopback address of this machine. Browsers send that address
// as the page's origin, which is neither loopback nor allowlisted.
function getNonLoopbackAddress(): string {
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        return address.address
      }
    }
  }
  throw new Error('Expected a non-loopback IPv4 address for this machine')
}

test.describe('app-dir-allowed-dev-origins', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/app-dir-allowed-dev-origins/app-dir-allowed-dev-origins.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const appPort = () => new URL(next.url).port

  test('hydrates and connects HMR when opened at 127.0.0.1', async ({ browser }) => {
    await openPage(browser, next, '/', {
      baseUrl: `http://127.0.0.1:${appPort()}`,
      recordLogs: true,
    })

    await expect
      .poll(() => browserLogs(browser), { timeout: 3000 })
      .toContain({ source: 'log', message: '[HMR] connected' })

    await browser.locator('#increment').click()
    await expect(browser.locator('#increment')).toHaveText('Count: 1', { timeout: 3000 })
    expect(await next.get<string>('cliOutput')).not.toContain('from "127.0.0.1"')
  })

  test('does not log the blocked-origin diagnostic after HMR has connected', async ({
    browser,
  }) => {
    let closeHmrConnection = () => {}

    await openPage(browser, next, '/', {
      baseUrl: `http://127.0.0.1:${appPort()}`,
      recordLogs: true,
      async beforePageLoad(page) {
        await page.routeWebSocket(/\/_next\/hmr/, (clientSocket) => {
          const serverSocket = clientSocket.connectToServer()
          clientSocket.onMessage((message) => serverSocket.send(message))
          serverSocket.onMessage((message) => clientSocket.send(message))
          closeHmrConnection = () => void serverSocket.close()
        })
      },
    })

    await expect
      .poll(() => browserLogs(browser), { timeout: 3000 })
      .toContain({ source: 'log', message: '[HMR] connected' })

    const countConnectedLogs = async () =>
      (await browserLogs(browser)).filter(
        (log) => log.source === 'log' && log.message === '[HMR] connected'
      ).length
    const connectedLogCount = await countConnectedLogs()
    closeHmrConnection()

    await expect.poll(countConnectedLogs, { timeout: 3000 }).toBeGreaterThan(connectedLogCount)

    const logs = await browserLogs(browser)
    expect(logs.some((log) => log.message.includes(HMR_DIAGNOSTIC))).toBe(false)
  })

  test('logs one diagnostic when HMR is blocked for a non-loopback host', async ({ browser }) => {
    const host = getNonLoopbackAddress()
    await openPage(browser, next, '/', {
      baseUrl: `http://${host}:${appPort()}`,
      recordLogs: true,
    })

    await expect
      .poll(
        async () =>
          (await browserLogs(browser)).filter(
            (log) => log.source === 'error' && log.message.includes('WebSocket connection to')
          ).length,
        { timeout: 3000 }
      )
      .toBeGreaterThan(1)

    const diagnostics = (await browserLogs(browser)).filter(
      (log) => log.source === 'error' && log.message.includes(HMR_DIAGNOSTIC)
    )
    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0].message).toContain(`"${host}"`)
    expect(diagnostics[0].message).toContain('allowedDevOrigins')
    expect(await next.get<string>('cliOutput')).toContain(`from "${host}"`)
  })

  test('does not blame allowedDevOrigins when HMR fails for another reason', async ({
    browser,
  }) => {
    // The page's host is allowed, but the socket never opens, as with a proxy
    // that doesn't forward WebSocket upgrades.
    await openPage(browser, next, '/', {
      baseUrl: `http://127.0.0.1:${appPort()}`,
      recordLogs: true,
      async beforePageLoad(page) {
        await page.routeWebSocket(/\/_next\/hmr/, (clientSocket) => {
          void clientSocket.close()
        })
      },
    })

    await expect
      .poll(
        async () =>
          (await browserLogs(browser)).filter(
            (log) => log.source === 'warning' && log.message.includes(HMR_DIAGNOSTIC)
          ),
        { timeout: 3000 }
      )
      .toHaveLength(1)

    const logs = await browserLogs(browser)
    expect(logs.some((log) => log.source === 'error' && log.message.includes(HMR_DIAGNOSTIC))).toBe(
      false
    )
    expect(
      logs.some(
        (log) => log.message.includes(HMR_DIAGNOSTIC) && log.message.includes('allowedDevOrigins')
      )
    ).toBe(false)
  })
})
