// Ported from test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, gate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { assertCssHmrStartupRecovery } from '../css-hmr-initial-load-race/css-hmr-startup-recovery.util.ts'

const skip = forceGate('dev && turbopack')

// No App directory or prewarmed route: the first browser loads Pages' global CSS
// through _app. An App route observer must not mask this independent regression.
test.describe('css-hmr-pages-initial-load-race', () => {
  const next = createNextApp({
    source: 'test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Requires a local file edit and a development HMR stream.
  test(
    'reloads a missed global CSS edit on the very first Pages navigation',
    { skip },
    async ({ browser }) => {
      await assertCssHmrStartupRecovery(browser, next, '/', 'global.css')
    }
  )

  test(
    'recovers when the first greeting is delivered only after hydration',
    { skip },
    async ({ browser }) => {
      await assertCssHmrStartupRecovery(browser, next, '/', 'global.css', {
        delayGreetingUntilHydrated: true,
      })
    }
  )

  test('only emits the Pages baseline for actual dev Turbopack HMR', async () => {
    const hasHmr = await gate(next, 'dev && turbopack')
    const response = await fetch(next.url + '/')
    expect(response.status).toBe(200)
    const html = await response.text()
    if (hasHmr) expect(html).toMatch(/var __nextHmrInitialVersion="\d+";/)
    else expect(html).not.toContain('__nextHmrInitialVersion')
  })

  test(
    'keeps an unchanged Pages load at one document and one CSS request',
    { skip },
    async ({ browser }) => {
      let documents = 0
      let stylesheets = 0
      let greeting: string | undefined
      let firstSubscription: string | undefined
      await openPage(browser, next, '/', {
        async beforePageLoad(page) {
          page.on('request', (request) => {
            if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
              documents++
            }
            if (new URL(request.url()).pathname.endsWith('.css')) stylesheets++
          })
          await page.routeWebSocket(/\/_next\/hmr/, (clientSocket) => {
            const serverSocket = clientSocket.connectToServer()
            serverSocket.onMessage((payload) => {
              if (typeof payload === 'string') {
                const message = JSON.parse(payload)
                if (message.type === 'turbopack-connected') {
                  greeting ??= message.data.hmrVersion
                }
              }
              clientSocket.send(payload)
            })
            clientSocket.onMessage((payload) => {
              if (typeof payload === 'string') {
                const message = JSON.parse(payload)
                if (message.type === 'turbopack-subscribe') {
                  firstSubscription ??= message.hmrVersion
                }
              }
              serverSocket.send(payload)
            })
          })
        },
      })
      await expect(async () => {
        expect(greeting).toMatch(/^\d+$/)
        expect(firstSubscription).toMatch(/^\d+$/)
      }).toPass({ timeout: 3_000 })
      expect(greeting).toBe(await browser.evaluate<string>('window.__nextHmrInitialVersion'))
      expect(firstSubscription).toBe(greeting)
      await browser.locator('#counter').click()
      await expect(browser.locator('#counter')).toHaveText('1')
      expect(documents).toBe(1)
      expect(stylesheets).toBe(1)
    }
  )
})
