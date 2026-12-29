// Ported from test/e2e/app-dir/not-found/basic/index.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('app dir - not-found - basic', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/not-found/basic/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("should propagate notFound errors past a segment's error boundary", async ({ browser }) => {
    await openPage(browser, next, '/error-boundary')
    await browser.locator('button').first().click({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('Root Not Found')

    await openPage(browser, next, '/error-boundary/nested/nested-2')
    await browser.locator('button').first().click({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('Not Found (error-boundary/nested)')

    await openPage(browser, next, '/error-boundary/nested/trigger-not-found')
    await expect(browser.locator('h1').first()).toHaveText('Not Found (error-boundary/nested)')
  })

  test('should return 404 status code for custom not-found page', async () => {
    const res = await fetch(next.url + '/_not-found')
    expect(res.status).toBe(404)
  })

  if (isNextStart) {
    test('should include not found client reference manifest in the file trace', async () => {
      const fileTrace = JSON.parse(
        await next.call<string>('readFile', '.next/server/app/_not-found/page.js.nft.json')
      )

      const isTraced = fileTrace.files.some((filePath: string) =>
        filePath.includes('page_client-reference-manifest.js')
      )

      expect(isTraced).toBe(true)
    })

    test('should not output /404 in tree view logs', async () => {
      const output = await next.get<string>('cliOutput')
      expect(output).not.toContain('○ /404')
    })

    test('should use root not-found content for 404 html', async () => {
      // static /404 page will use /_not-found content
      const page404 = await next.call<string>('readFile', '.next/server/pages/404.html')
      expect(page404).toContain('Root Not Found')
    })
  }

  test.describe('with default runtime', () => {
    registerRuntimeTests(false)
  })

  if (!isNextDev) {
    test.describe('with runtime = edge', () => {
      let originalLayout = ''

      test.beforeAll(async () => {
        await next.call('stop')
        originalLayout = await next.call<string>('readFile', 'app/layout.js')
        await next.patchFile('app/layout.js', `export const runtime = 'edge'\n${originalLayout}`)
        await next.call('start')
      })
      test.afterAll(async () => {
        await next.patchFile('app/layout.js', originalLayout)
      })

      registerRuntimeTests(true)
    })
  }

  // `registerRuntimeTests()` in test/e2e/app-dir/not-found/basic-utils.ts.
  function registerRuntimeTests(isEdge: boolean) {
    test('should return 404 status if notFound() is called in shell', async () => {
      const res = await fetch(next.url + '/shell-not-found')

      expect(res.status).toBe(404)
      expect(await res.text()).toContain('"noindex"')
    })

    test('should use the not-found page for non-matching routes', async ({ browser }) => {
      await openPage(browser, next, '/random-content')
      await expect(browser.locator('h1').first()).toContainText('Root Not Found')
      // should contain root layout content
      await expect(browser.locator('#layout-nav')).toHaveText('Navbar')
    })

    test('should match dynamic route not-found boundary correctly', async ({ browser }) => {
      // `/dynamic` display works
      await openPage(browser, next, '/dynamic')
      await expect(browser.locator('main').first()).toHaveText('dynamic')

      // `/dynamic/404` calling notFound() will match the same level not-found boundary
      await openPage(browser, next, '/dynamic/404')
      await expect(browser.locator('#not-found')).toHaveText('dynamic/[id] not found')

      await openPage(browser, next, '/dynamic/123')
      await expect(browser.locator('#page')).toHaveText('dynamic [id]')
    })

    test('should escalate notFound to parent layout if no not-found boundary present in current layer', async ({
      browser,
    }) => {
      await openPage(browser, next, '/dynamic-layout-without-not-found')
      await expect(browser.locator('h1').first()).toHaveText('Dynamic with Layout')

      // no not-found boundary in /dynamic-layout-without-not-found, escalate to parent layout to render root not-found
      await openPage(browser, next, '/dynamic-layout-without-not-found/404')
      await expect(browser.locator('h1').first()).toHaveText('Root Not Found')

      await openPage(browser, next, '/dynamic-layout-without-not-found/123')
      await expect(browser.locator('#page')).toHaveText('dynamic-layout-without-not-found [id]')
    })

    if (isNextDev) {
      test('should not reload the page', async ({ browser }) => {
        await openPage(browser, next, '/random-content')
        const timestamp = await browser.locator('#timestamp').textContent()

        await setTimeout(3000)

        await expect
          .poll(() => browser.locator('#timestamp').textContent(), { timeout: 30_000 })
          .toBe(timestamp)
      })

      // Disabling for Edge because it is too flakey.
      // @TODO investigate a proper for fix for this flake
      if (!isEdge) {
        test('should render the 404 page when the file is removed, and restore the page when re-added', async ({
          browser,
        }) => {
          await openPage(browser, next, '/')
          const heading = browser.locator('h1').first()
          await expect(heading).toHaveText('My page', { timeout: 30_000 })
          await next.call('renameFile', './app/page.js', './app/foo.js')
          await expect(heading).toHaveText('Root Not Found', { timeout: 30_000 })
          await next.call('renameFile', './app/foo.js', './app/page.js')
          await expect(heading).toHaveText('My page', { timeout: 30_000 })
        })
      }
    }

    if (!isNextDev && !isEdge) {
      test('should create the 404 mapping and copy the file to pages', async () => {
        const html = await next.call<string>('readFile', '.next/server/pages/404.html')
        expect(html).toContain('Root Not Found')
        expect(await next.call<string>('readFile', '.next/server/pages-manifest.json')).toContain(
          '"pages/404.html"'
        )
      })
    }
  }
})
