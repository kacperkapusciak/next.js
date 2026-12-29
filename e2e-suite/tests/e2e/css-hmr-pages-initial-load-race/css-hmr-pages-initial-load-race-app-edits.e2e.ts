// Ported from test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-app-edits.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'
import {
  assertCssHmrStartupRecovery,
  closePage,
} from '../css-hmr-initial-load-race/css-hmr-startup-recovery.util.ts'

// These cases edit the shared _app file and observe development HMR.
test.describe('css-hmr-pages-initial-load-race', { skip: forceGate('dev && turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-app-edits.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('observes replacement global CSS after ensuring another Page', async ({ browser }) => {
    const appLabel = browser.locator('#app-label')
    const counter = browser.locator('#counter')
    const originalApp = await next.call<string>('readFile', 'pages/_app.tsx')
    let documents = 0
    await openPage(browser, next, '/', {
      async beforePageLoad(page) {
        await page.addInitScript(() => {
          ;(window as unknown as Record<string, string>).__appObserverDocument = crypto.randomUUID()
        })
        page.on('request', (request) => {
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
            documents++
          }
        })
      },
    })
    const documentId = await browser.evaluate<string>('window.__appObserverDocument')
    try {
      await browser.locator('#other').click()
      await expect
        .poll(async () => new URL(await browser.url()).pathname, { timeout: 3_000 })
        .toBe('/other')
      await counter.click()
      await expect(counter).toHaveText('1')
      await next.patchFile('pages/_app.tsx', originalApp.replace('original-app', 'edited-app'))
      await expect(appLabel).toHaveText('edited-app', { timeout: 3_000 })
      await expect(counter).toHaveText('1')
      expect(await browser.evaluate<string>('window.__appObserverDocument')).toBe(documentId)
      expect(documents).toBe(1)
      await next.patchFile(
        'pages/_app.tsx',
        originalApp
          .replace('original-app', 'edited-app')
          .replace('../global.css', '../replacement.css')
      )
      await expect(appLabel).toHaveText('edited-app', { timeout: 3_000 })
      // Removing one CSS dependency and adding another already triggers runtime
      // reloads without this observer. Check the new dependency is live, rather
      // than promising state preservation for that structural change.
      await expect(async () => {
        const hrefs = await browser.evaluate<string[]>(
          `Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((link) => link.getAttribute('href'))`
        )
        const css = (
          await Promise.all(hrefs.map(async (href) => (await fetch(next.url + href)).text()))
        ).join('\n')
        expect(css).toContain('.replacement-marker')
      }).toPass({ timeout: 3_000 })
      // No subscribed browser may detect this edit on behalf of the global
      // observer. Its changed CSS dependency must be watched before new HTML.
      await closePage(browser)
      await assertCssHmrStartupRecovery(browser, next, '/other', 'replacement.css')
    } finally {
      await closePage(browser)
      await next.patchFile('pages/_app.tsx', originalApp)
    }
  })

  test('keeps global _app compile/runtime issues visible and recovers without a reload loop', async ({
    browser,
  }) => {
    const { waitForRedbox, waitForNoRedbox, getRedboxDescription } = overlay(browser)
    const counter = browser.locator('#counter')
    const originalApp = await next.call<string>('readFile', 'pages/_app.tsx')
    let documents = 0
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('request', (request) => {
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
            documents++
          }
        })
      },
    })
    try {
      await counter.click()
      await next.patchFile('pages/_app.tsx', `${originalApp}\ninvalid syntax !\n`)
      await waitForRedbox()
      // Another ensure must not let observer setup alone clear the global error.
      expect((await fetch(next.url + '/other')).status).toBe(500)
      await waitForRedbox()
      expect(documents).toBe(1)
      await next.patchFile('pages/_app.tsx', originalApp)
      await waitForNoRedbox()
      await expect(counter).toHaveText('1')
      expect(documents).toBe(1)
      await next.patchFile(
        'pages/_app.tsx',
        originalApp.replace(
          '  return (',
          "  throw new Error('global-app-runtime-error')\n  return ("
        )
      )
      await waitForRedbox()
      expect(await getRedboxDescription()).toContain('global-app-runtime-error')
      await next.patchFile('pages/_app.tsx', originalApp)
      await waitForNoRedbox()
      await expect(browser.locator('#app-label')).toHaveText('original-app')
      expect(documents).toBe(1)
      await closePage(browser)
      await assertCssHmrStartupRecovery(browser, next, '/', 'global.css')
    } finally {
      await closePage(browser)
      await next.patchFile('pages/_app.tsx', originalApp)
    }
  })
})
