// Ported from test/development/pages-hmr-isr-manifest-before-router/pages-hmr-isr-manifest-before-router.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../support/overlay.ts'

const { waitForStaticIndicator } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('pages-hmr-isr-manifest-before-router', () => {
  const next = createNextApp({
    source:
      'test/development/pages-hmr-isr-manifest-before-router/pages-hmr-isr-manifest-before-router.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle the ISR manifest arriving before the router is created', async ({
    browser,
  }) => {
    // Compile the page up front so the browser load below is not dominated by
    // on-demand compilation.
    await (await fetch(next.url + '/')).text()

    const warnings: string[] = []
    let pageChunkHeldUntilManifest = false

    await openPage(browser, next, '/', {
      async beforePageLoad(page) {
        page.on('console', (msg) => {
          if (msg.type() === 'warning') {
            warnings.push(msg.text())
          }
        })

        // The server sends the ISR manifest as soon as the HMR socket connects.
        let manifestReceived = false
        page.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (String(payload).includes('"type":"isrManifest"')) {
              manifestReceived = true
            }
          })
        })

        // Hold back the page entry chunk until the ISR manifest has been
        // received. The router is only created once the page entry has loaded,
        // so this deterministically delivers the manifest before the router
        // exists.
        await page.route(
          (url) =>
            url.pathname.includes('/_next/static/chunks/') &&
            // webpack: pages/index.js, Turbopack: pages_index_<hash>.js
            /pages[/_]index[._]/.test(url.pathname),
          async (route) => {
            try {
              await expect.poll(() => manifestReceived, { timeout: 3_000 }).toBe(true)
              pageChunkHeldUntilManifest = true
            } catch {
              // Reported by the `pageChunkHeldUntilManifest` assertion below.
            } finally {
              // Always let the page load, even if the manifest wasn't observed.
              await route.continue()
            }
          }
        )
      },
    })

    await expect(browser.locator('p').first()).toHaveText('hello world')
    expect(pageChunkHeldUntilManifest).toBe(true)
    expect(warnings.filter((warning) => warning.includes('[HMR] Invalid message'))).toEqual([])
    // The static indicator still reflects the page once the router exists.
    await waitForStaticIndicator(overlayBrowser(browser), 'Dynamic')
  })
})
