// Ported from test/e2e/app-dir/dynamic/dynamic.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import path from 'node:path'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('app dir - next/dynamic', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/dynamic/dynamic.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test('should handle ssr: false in pages when appDir is enabled', async ({ browser }) => {
    const $ = await render$('/legacy/no-ssr')
    expect($.html()).not.toContain('navigator')

    await openPage(browser, next, '/legacy/no-ssr')
    await browser.locator('#pure-client').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('#pure-client').first()).toContainText('navigator')
  })

  test('should handle next/dynamic in SSR correctly', async () => {
    const $ = await render$('/dynamic')
    // filter out the script
    const selector = 'body div'
    const serverContent = $(selector).text()
    // should load chunks generated via async import correctly with React.lazy
    expect(serverContent).toContain('next-dynamic lazy')
    // should support `dynamic` in both server and client components
    expect(serverContent).toContain('next-dynamic dynamic on server')
    expect(serverContent).toContain('next-dynamic dynamic on client')
    expect(serverContent).toContain('next-dynamic server import client')
    expect(serverContent).not.toContain('next-dynamic dynamic no ssr on client')
  })

  test('should handle next/dynamic in hydration correctly', async ({ browser }) => {
    await openPage(browser, next, '/dynamic')
    await browser.locator('#css-text-dynamic-no-ssr-client').first().waitFor({ timeout: 10_000 })

    await expect(browser.locator('#css-text-dynamic-no-ssr-client').first()).toHaveText(
      'next-dynamic dynamic no ssr on client:suffix'
    )
  })

  test('should generate correct client manifest for dynamic chunks', async () => {
    const $ = await render$('/chunk-loading/server')
    expect($('h1').text()).toBe('hello')
  })

  test.each(['/dynamic/async-import', '/legacy/async-import'])(
    'should only reference emitted chunks when the next/dynamic component has an async import on %s',
    async (pathname) => {
      const $ = await render$(pathname)
      expect($('#async-import-target').text()).toBe('next-dynamic async import target')

      const chunks = new Set(
        $('link[rel="preload"][as="script"], script[src]')
          .toArray()
          .map((el) => el.attribs.href ?? el.attribs.src)
      )
      for (const chunk of chunks) {
        const { status } = await fetch(next.url + chunk)
        expect({ chunk, status }).toEqual({ chunk, status: 200 })
      }
    }
  )

  test('should render loading by default if loading is specified and loader is slow', async () => {
    const $ = await render$('/default-loading')

    // First render in dev should show loading, production build will resolve the content.
    expect($('body').text()).toContain(
      isNextDev ? 'Loading...' : 'This is a dynamically imported component'
    )
  })

  test('should not render loading by default', async () => {
    const $ = await render$('/default')
    expect($('#dynamic-component').text()).not.toContain('loading')
  })

  test('should ignore next/dynamic in routes', async () => {
    const response = await fetch(next.url + '/api')
    expect(await response.text()).toEqual('Hello function')
  })

  test('should ignore next/dynamic in sitemap', async () => {
    const response = await fetch(next.url + '/sitemap.xml')
    expect(await response.text()).toContain('<changefreq>yearly</changefreq>')
  })

  if (isNextDev) {
    test('should directly raise error when dynamic component error on server', async () => {
      const pagePath = 'app/default-loading/dynamic-component.js'
      const page = await next.call<string>('readFile', pagePath)
      await next.patchFile(
        pagePath,
        page.replace('const isDevTest = false', 'const isDevTest = true')
      )
      await expect
        .poll(async () => (await fetch(next.url + '/default-loading')).status, { timeout: 3_000 })
        .toBe(200)
    })
  }

  test.describe('no SSR', () => {
    test('should not render client component imported through ssr: false in client components in edge runtime', async ({
      browser,
    }) => {
      // noSSR should not show up in html
      const $ = await render$('/dynamic-mixed-ssr-false/client-edge')
      expect($('#server-false-client-module').toArray()).not.toContain(
        'ssr-false-client-module-text'
      )
      // noSSR should not show up in browser
      await openPage(browser, next, '/dynamic-mixed-ssr-false/client-edge')
      await expect(browser.locator('#ssr-false-client-module').first()).toHaveText(
        'ssr-false-client-module-text'
      )

      // in the server bundle should not contain client component imported through ssr: false
      if (isNextStart) {
        const middlewareManifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/middleware-manifest.json')
        )

        const uniquePageFiles = [
          ...new Set<string>(
            middlewareManifest.functions['/dynamic-mixed-ssr-false/client-edge/page'].files
          ),
        ]

        for (const file of uniquePageFiles) {
          const contents = await next.call<string>('readFile', path.join('.next', file))
          expect(contents).not.toContain('ssr-false-client-module-text')
        }
      }
    })

    test('should not render client component imported through ssr: false in client components', async ({
      browser,
    }) => {
      // noSSR should not show up in html
      const $ = await render$('/dynamic-mixed-ssr-false/client')
      expect($('#client-false-client-module').toArray()).not.toContain(
        'ssr-false-client-module-text'
      )
      // noSSR should not show up in browser
      await openPage(browser, next, '/dynamic-mixed-ssr-false/client')
      await expect(browser.locator('#ssr-false-client-module').first()).toHaveText(
        'ssr-false-client-module-text'
      )

      // in the server bundle should not contain both server and client component imported through ssr: false
      if (isNextStart) {
        const pageServerChunk = await next.call<string>(
          'readFile',
          '.next/server/app/dynamic-mixed-ssr-false/client/page.js'
        )
        expect(pageServerChunk).not.toContain('ssr-false-client-module-text')
      }
    })

    test('should support dynamic import with accessing named exports from client component', async () => {
      const $ = await render$('/dynamic/named-export')
      expect($('#client-button').text()).toBe('this is a client button')
    })

    test('should support dynamic import with TLA in client components', async ({ browser }) => {
      const $ = await render$('/dynamic/async-client')
      expect($('#client-button').text()).toBe('this is an async client button with SSR')
      expect($('#client-button-no-ssr').text()).toBe('')

      await openPage(browser, next, '/dynamic/async-client')
      await expect(browser.locator('#client-button').first()).toHaveText(
        'this is an async client button with SSR'
      )
      await expect(browser.locator('#client-button-no-ssr').first()).toHaveText(
        'this is an async client button'
      )
    })
  })
})
