// Ported from test/e2e/pages-turbopack-build-manifest/pages-turbopack-build-manifest.test.ts
import vm from 'node:vm'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText, render$, retry } from '../element-reads.util.ts'

test.describe('pages-turbopack-build-manifest', () => {
  const next = createNextApp({
    source: 'test/e2e/pages-turbopack-build-manifest/pages-turbopack-build-manifest.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Webpack's client build manifest lists every chunk of every route, and the
  // per-route chunk lists only get deduplicated in Turbopack production builds.
  test(
    'should only map each route to its page loader in _buildManifest.js',
    { skip: forceGate('turbopack && prod') },
    async () => {
      const $ = await render$(next, '/')
      const src = $('script[src*="/_buildManifest.js"]').attr('src')
      expect(src).toBeDefined()
      const res = await fetch(new URL(src!, next.url))
      expect({ src, status: res.status }).toEqual({ src, status: 200 })
      const source = await res.text()

      // The per-route chunk lists live in each route's page loader chunk, which
      // is only fetched on navigation or prefetch. The manifest is loaded on
      // every page, so it must not repeat them.
      expect(source).not.toContain('__TURBOPACK_PAGE_BOOTSTRAP')
      expect(source).not.toContain('.css')

      const sandbox: { self: Record<string, any> } = { self: {} }
      vm.runInNewContext(source, sandbox)
      const manifest = sandbox.self.__BUILD_MANIFEST
      const routes = Object.keys(manifest).filter(
        (key) => !key.startsWith('__') && key !== 'sortedPages'
      )
      expect(routes).toEqual(expect.arrayContaining(['/', '/a', '/b']))
      for (const route of routes) {
        expect({ route, files: manifest[route] }).toEqual({
          route,
          files: [expect.stringMatching(/\.js$/)],
        })
      }
    }
  )

  test('should apply CSS before rendering a page after client-side navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.__marker = true')

    await browser.locator('#push-a').click()
    await browser.locator('#a').waitFor({ timeout: 10_000 })

    // The navigation was client-side.
    expect(await browser.evaluate('window.__marker')).toBe(true)
    // The page's own and its shared component's stylesheets had loaded by the
    // time the page first rendered.
    expect(await browser.evaluate('window.__styles.a')).toEqual({
      a: 'rgb(255, 0, 0)',
      'a-shared': 'rgb(0, 0, 255)',
    })
    await browser.locator('#a-ready').waitFor({ timeout: 5_000 })
    await browser.locator('#dynamic').waitFor({ timeout: 5_000 })
    await retry(async () => {
      expect(await readText(browser, '#a-ready')).toBe('ready')
      expect(await readText(browser, '#dynamic')).toBe('dynamic')
    })
  })

  test(
    'should prefetch and then navigate to a route',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      const loadedPaths = new Set<string>()
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('response', (response) => {
            if (response.ok()) loadedPaths.add(new URL(response.url()).pathname)
          })
        },
      })
      await browser.evaluate('window.__marker = true')

      let scripts: string[] = []
      await retry(async () => {
        const files = await browser.evaluate<string[]>(`window.__BUILD_MANIFEST['/b']`)
        scripts = files.filter((file) => file.endsWith('.js')).map((file) => `/_next/${file}`)
        expect(scripts.length).toBeGreaterThan(0)
      })
      const missingScripts = () => scripts.filter((script) => !loadedPaths.has(script))
      // Nothing has loaded the route yet.
      expect(missingScripts().length).toBeGreaterThan(0)

      // The link prefetches `/b` once it's in the viewport.
      await browser.locator('#show-link-b').click()
      await retry(async () => {
        expect(missingScripts()).toEqual([])
      })

      await browser.locator('#to-b').click()
      await browser.locator('#b').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('window.__marker')).toBe(true)
      expect(await browser.evaluate('window.__styles.b')).toEqual({
        b: 'rgb(0, 128, 0)',
        'b-shared': 'rgb(0, 0, 255)',
      })
      await browser.locator('#b-ready').waitFor({ timeout: 5_000 })
      await retry(async () => {
        expect(await readText(browser, '#b-ready')).toBe('ready')
      })
    }
  )
})
