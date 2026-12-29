// Ported from test/e2e/css-hmr-initial-load-race/css-hmr-initial-load-race.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, gate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { assertCssHmrStartupRecovery } from './css-hmr-startup-recovery.util.ts'

const stylesheet = 'app/globals.css'
const skip = forceGate('dev && turbopack')

// Regression coverage for https://github.com/vercel/next.js/pull/99893.
// These repeated App/Pages races are complemented by a fresh Pages-only fixture
// so an already ensured App route cannot mask missing global Pages observation.
test.describe('css-hmr-initial-load-race', () => {
  const next = createNextApp({
    source: 'test/e2e/css-hmr-initial-load-race/css-hmr-initial-load-race.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const [attempt, pathname] of ['/', '/legacy', '/'].entries()) {
    // Requires a local file edit and a development HMR stream.
    test(
      `reloads a missed startup CSS edit on ${pathname} (attempt ${attempt}), then preserves ordinary CSS HMR`,
      { skip },
      async ({ browser }) => {
        await fetch(next.url + pathname)
        await assertCssHmrStartupRecovery(browser, next, pathname, stylesheet)
      }
    )
  }

  test(
    'recovers a Pages race when the first greeting arrives after hydration',
    { skip },
    async ({ browser }) => {
      await fetch(next.url + '/legacy')
      await assertCssHmrStartupRecovery(browser, next, '/legacy', stylesheet, {
        delayGreetingUntilHydrated: true,
      })
    }
  )

  test(
    'does not reload or refetch CSS on an unchanged initial load',
    { skip },
    async ({ browser }) => {
      let documentRequests = 0
      let cssRequests = 0
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('request', (request) => {
            if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
              documentRequests++
            }
            if (new URL(request.url()).pathname.endsWith('.css')) cssRequests++
          })
        },
      })
      await browser.locator('#counter').click()
      await expect(browser.locator('#counter')).toHaveText('1')
      expect(await browser.evaluate<string>('window.__nextHmrInitialVersion')).toMatch(/^\d+$/)
      expect(documentRequests).toBe(1)
      expect(cssRequests).toBe(1)
    }
  )

  test('emits the initial baseline only in dev-server HTML with Turbopack HMR', async ({
    browser,
  }) => {
    const hasHmr = await gate(next, 'dev && turbopack')
    for (const path of ['/', '/legacy']) {
      const response = await fetch(next.url + path)
      expect(response.status).toBe(200)
      const html = await response.text()
      if (hasHmr) {
        expect(html).toMatch(/var __nextHmrInitialVersion="\d+";/)
      } else {
        expect(html).not.toContain('__nextHmrInitialVersion')
      }
      await openPage(browser, next, path)
      if (hasHmr) {
        expect(await browser.evaluate<string>('window.__nextHmrInitialVersion')).toMatch(/^\d+$/)
      } else {
        expect(await browser.evaluate('typeof window.__nextHmrInitialVersion')).toBe('undefined')
      }
      await browser.locator('#counter').click()
      await expect(browser.locator('#counter')).toHaveText('1')
    }
  })

  // CSP nonce extraction is meaningful on the self-hosted dev server.
  test('reuses the bootstrap CSP nonce for the inline baseline', { skip }, async () => {
    const policy = "script-src 'self' 'nonce-hmr-baseline-test' 'unsafe-eval'"
    for (const path of ['/', '/legacy']) {
      const response = await fetch(next.url + path, {
        headers: { 'Content-Security-Policy': policy },
      })
      const html = await response.text()
      const scripts = Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g))
      const baseline = scripts.find(([, , content]) =>
        content.includes('var __nextHmrInitialVersion=')
      )
      expect(baseline).toBeDefined()
      expect(baseline![1]).toContain('nonce="hmr-baseline-test"')
    }
  })
})
