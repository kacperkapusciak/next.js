// Ported from test/e2e/conflicting-app-page-error/index.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('Conflict between app file and pages file', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/conflicting-app-page-error/index.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('production', { skip: forceGate('start') }, () => {
    test('should print error for conflicting app/page', async () => {
      const { cliOutput } = await next.call<{ cliOutput: string }>('build')
      if (isTurbopack) {
        expect(cliOutput).toContain('App Router and Pages Router both match path: /')
        expect(cliOutput).toContain('App Router and Pages Router both match path: /another')
      } else {
        expect(cliOutput).toMatch(/Conflicting app and page files? (were|was) found/)

        for (const [pagePath, appPath] of [
          ['pages/index.js', 'app/page.js'],
          ['pages/another.js', 'app/another/page.js'],
        ]) {
          expect(cliOutput).toContain(`"${pagePath}" - "${appPath}"`)
        }
      }

      expect(cliOutput).not.toContain('/non-conflict-pages')
      expect(cliOutput).not.toContain('/non-conflict')
    })
  })

  async function containConflictsError(browser: Browser, conflicts: string[][]) {
    const { waitForRedbox, getRedboxDescription, getRedboxSource } = overlay(browser)
    await expect(async () => {
      await waitForRedbox()
      if (isTurbopack) {
        expect(await getRedboxDescription()).toContain(
          'App Router and Pages Router both match path:'
        )
      }

      if (!isTurbopack) {
        for (const pair of conflicts) {
          expect(await getRedboxSource()).toContain(`"${pair[0]}" - "${pair[1]}"`)
        }
      }
    }).toPass({ timeout: 3_000 })
  }

  test.describe('development', { skip: forceGate('dev') }, () => {
    test('should show error overlay for /another', async ({ browser }) => {
      await next.call('start')
      await openPage(browser, next, '/another')
      await overlay(browser).waitForRedbox()
      await containConflictsError(browser, [
        ['pages/index.js', 'app/page.js'],
        ['pages/another.js', 'app/another/page.js'],
      ])
    })

    test('should show error overlay for /', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForRedbox()
      await containConflictsError(browser, [
        ['pages/index.js', 'app/page.js'],
        ['pages/another.js', 'app/another/page.js'],
      ])
    })

    test('should support hmr with conflicts', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForRedbox()

      await next.call('renameFile', 'pages/index.js', 'pages/index2.js')
      await next.call('renameFile', 'pages/another.js', 'pages/another2.js')

      // Wait for successful recompilation
      await openPage(browser, next, '/', { waitHydration: false })
      await overlay(browser).waitForNoRedbox()
      await expect(browser.locator('p').first()).toContainText('index - app')

      await openPage(browser, next, '/another', { waitHydration: false })
      await expect(browser.locator('p').first()).toHaveText('another - app')
    })

    test('should not show error overlay for non conflict pages under app or pages dir', async ({
      browser,
    }) => {
      const { waitForNoRedbox, getRedboxHeader } = overlay(browser)
      await openPage(browser, next, '/non-conflict')
      await waitForNoRedbox()
      expect(await getRedboxHeader()).toEqual(null)
      await expect(browser.locator('p').first()).toHaveText('non-conflict app')

      await openPage(browser, next, '/non-conflict-pages', { waitHydration: false })
      await waitForNoRedbox()
      expect(await getRedboxHeader()).toEqual(null)
      await expect(browser.locator('h1').first()).toHaveText('non-conflict pages')
    })

    test('should error again when there is new conflict', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()

      // Re-trigger the conflicted errors
      await next.call('renameFile', 'pages/index2.js', 'pages/index.js')
      await overlay(browser).waitForRedbox()
      await containConflictsError(browser, [['pages/index.js', 'app/page.js']])
    })
  })
})
