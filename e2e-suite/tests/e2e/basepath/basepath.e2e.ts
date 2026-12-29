// Ported from test/e2e/basepath/basepath.test.ts
import assert from 'node:assert'
import http from 'node:http'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('basePath', () => {
  const basePath = '/docs'

  const next = createNextApp({
    source: 'test/e2e/basepath/basepath.test.ts',
    setup: {
      files: {
        external: fileRef('external'),
        pages: fileRef('pages'),
        public: fileRef('public'),
        'next.config.js': `module.exports = {
  basePath: '${basePath}',
  onDemandEntries: {
    // Make sure entries are not getting disposed.
    maxInactiveAge: 1000 * 60 * 60,
  },
  async rewrites() {
    return [
      {
        source: '/rewrite-no-basepath',
        destination: 'https://example.vercel.sh',
        basePath: false,
      },
    ]
  },

  async headers() {
    return [
      {
        source: '/add-header',
        headers: [
          {
            key: 'x-hello',
            value: 'world',
          },
        ],
      },
      {
        source: '/add-header-no-basepath',
        basePath: false,
        headers: [
          {
            key: 'x-hello',
            value: 'world',
          },
        ],
      },
    ]
  },
}
`,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let externalServer: http.Server | undefined
  let externalUrl = 'https://example.vercel.sh'

  test.beforeAll(async () => {
    // Avoid third-party network and DOM dependencies when the browser can reach
    // the test runner. Deployed tests cannot reach a server on this process.
    if (isNextDeploy) return

    externalServer = http.createServer((_req, res) => {
      res.setHeader('Content-Type', 'text/html')
      res.end('<!doctype html><p data-external-page>external page</p>')
    })

    await new Promise<void>((resolve, reject) => {
      externalServer!.once('error', reject)
      externalServer!.listen(0, '127.0.0.1', () => {
        externalServer!.off('error', reject)
        const address = externalServer!.address()
        if (!address || typeof address === 'string') {
          reject(new Error('Failed to determine the external server port'))
          return
        }
        externalUrl = `http://127.0.0.1:${address.port}`
        resolve()
      })
    })
  })

  test.afterAll(async () => {
    if (!externalServer) return

    await new Promise<void>((resolve, reject) => {
      externalServer!.close((err) => (err ? reject(err) : resolve()))
    })
  })

  test('should navigate to external site and back', async ({ browser }) => {
    await openPage(
      browser,
      next,
      `${basePath}/external-and-back?external=${encodeURIComponent(externalUrl)}`
    )
    const initialUrl = await browser.url()
    await expect(browser.locator('#from')).toHaveText('server')

    await browser.locator('a').first().click()
    await expect
      .poll(
        () =>
          browser.evaluate(
            `window.location.origin !== ${JSON.stringify(new URL(initialUrl).origin)}`
          ),
        { timeout: 60_000 }
      )
      .toBeTruthy()
    if (!isNextDeploy) {
      await browser.locator('[data-external-page]').waitFor({ timeout: 10_000 })
    }

    await browser.back()
    await expect
      .poll(
        () =>
          browser.evaluate(
            `window.location.href === ${JSON.stringify(initialUrl)} && !!document.querySelector('#from')`
          ),
        { timeout: 60_000 }
      )
      .toBeTruthy()
    await expect(browser.locator('#from')).toHaveText('server')
  })

  if (process.env.BROWSER_NAME === 'safari') {
    // currently only testing the above test in safari
    // we can investigate testing more cases below if desired
    return
  }

  test('should navigate back correctly to a dynamic route', async ({ browser }) => {
    await openPage(browser, next, `${basePath}`)

    await expect(browser.locator('#index-page')).toContainText('index page')

    await browser.evaluate('window.beforeNav = 1')

    await browser.evaluate('window.next.router.push("/catchall/first")')
    await expect(browser.locator('p').first()).toHaveText(/first/, { timeout: 30_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await browser.evaluate('window.next.router.push("/catchall/second")')
    await expect(browser.locator('p').first()).toHaveText(/second/, { timeout: 30_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await browser.evaluate('window.next.router.back()')
    await expect(browser.locator('p').first()).toHaveText(/first/, { timeout: 30_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await browser.evaluate('window.history.forward()')
    await expect(browser.locator('p').first()).toHaveText(/second/, { timeout: 30_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  if (!isNextDev) {
    test('should add basePath to routes-manifest', { skip: forceGate('!deploy') }, async () => {
      const routesManifest = JSON.parse(
        await next.call<string>('readFile', '.next/routes-manifest.json')
      )
      expect(routesManifest.basePath).toBe(basePath)
    })

    test(
      'should prefetch pages correctly when manually called',
      { skip: forceGate('!deploy') },
      async ({ browser }) => {
        await openPage(browser, next, `${basePath}/other-page`)
        await browser.evaluate('window.next.router.prefetch("/gssp")')

        const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/gssp')

        await expect
          .poll(
            () =>
              browser.evaluate(
                (chunk: string) =>
                  [...document.querySelectorAll('link[rel=prefetch]')].some((link) =>
                    link.getAttribute('href')?.includes(chunk)
                  ) ||
                  [...document.querySelectorAll('script')].some((script) =>
                    script.getAttribute('src')?.includes(chunk)
                  ),
                chunk
              ),
            { timeout: 30_000 }
          )
          .toBe(true)
      }
    )

    test(
      'should prefetch pages correctly in viewport with <Link>',
      { skip: forceGate('!deploy') },
      async ({ browser }) => {
        await openPage(browser, next, `${basePath}/hello`)
        await browser.evaluate('window.next.router.prefetch("/gssp")')

        await expect(async () => {
          const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
          hrefs.sort()

          assert.deepEqual(
            hrefs.map((href) => new URL(href).pathname.replace(/\/_next\/data\/[^/]+/, '')),
            [
              `${basePath}/gsp.json`,
              `${basePath}/index.json`,
              // `${basePath}/index/index.json`,
            ]
          )

          const chunkGsp = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/gsp')
          const chunkGssp = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/gssp')
          const chunkOtherPage = getClientBuildManifestLoaderChunkUrlPath(
            next.testDir,
            '/other-page'
          )

          const prefetches = await browser.evaluate<string[]>(
            `[].slice.call(document.querySelectorAll("link[rel=prefetch]")).map((e) => new URL(e.href).pathname)`
          )
          expect(prefetches).toContain(expect.stringContaining(chunkGsp))
          expect(prefetches).toContain(expect.stringContaining(chunkGssp))
          expect(prefetches).toContain(expect.stringContaining(chunkOtherPage))
        }).toPass({ timeout: 30_000 })
      }
    )
  }

  test('should serve public file with basePath correctly', async () => {
    const res = await fetch(next.url + `${basePath}/data.txt`)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('hello world')
  })

  test('should 404 for public file without basePath', async () => {
    const res = await fetch(next.url + '/data.txt')
    expect(res.status).toBe(404)
  })

  test('should add header with basePath by default', async () => {
    const res = await fetch(next.url + `${basePath}/add-header`)
    expect(res.headers.get('x-hello')).toBe('world')
  })

  test('should not add header without basePath without disabling', async () => {
    const res = await fetch(next.url + '/add-header')
    expect(res.headers.get('x-hello')).toBe(null)
  })

  test('should not add header with basePath when set to false', async () => {
    const res = await fetch(next.url + `${basePath}/add-header-no-basepath`)
    expect(res.headers.get('x-hello')).toBe(null)
  })

  test('should add header without basePath when set to false', async () => {
    const res = await fetch(next.url + '/add-header-no-basepath')
    expect(res.headers.get('x-hello')).toBe('world')
  })

  test('should update dynamic params after mount correctly', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello-dynamic`)
    await expect(browser.locator('#slug')).toHaveText(/slug: hello-dynamic/, { timeout: 30_000 })
  })

  test('should navigate to index page with getStaticProps', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.beforeNavigate = "hi"')

    await browser.locator('#index-gsp').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })

    expect(await browser.evaluate('window.beforeNavigate')).toBe('hi')
    await expect(browser.locator('#prop')).toHaveText('hello world')
    await expect(browser.locator('#nested')).toHaveText('no')
    expect(JSON.parse((await browser.locator('#query').textContent())!)).toEqual({})
    await expect(browser.locator('#pathname')).toHaveText('/')

    if (!isNextDev) {
      const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
      hrefs.sort()

      expect(
        hrefs.map((href) => new URL(href).pathname.replace(/\/_next\/data\/[^/]+/, ''))
      ).toEqual([
        `${basePath}/gsp.json`,
        `${basePath}/index.json`,
        // `${basePath}/index/index.json`,
      ])
    }
  })

  // TODO: investigate index/index seems this shouldn't work
  // as pages/index.js conflicts with pages/index/index.js
  test.skip('should navigate to nested index page with getStaticProps', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.beforeNavigate = "hi"')

    await browser.locator('#nested-index-gsp').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })

    expect(await browser.evaluate('window.beforeNavigate')).toBe('hi')
    await expect(browser.locator('#prop')).toHaveText('hello world')
    await expect(browser.locator('#nested')).toHaveText('yes')
    expect(JSON.parse((await browser.locator('#query').textContent())!)).toEqual({})
    await expect(browser.locator('#pathname')).toHaveText('/index')

    if (!isNextDev) {
      const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
      hrefs.sort()

      expect(
        hrefs.map((href) => new URL(href).pathname.replace(/\/_next\/data\/[^/]+/, ''))
      ).toEqual([`${basePath}/gsp.json`, `${basePath}/index.json`, `${basePath}/index/index.json`])
    }
  })

  test('should work with nested folder with same name as basePath', async ({ browser }) => {
    const html = await (await fetch(next.url + `${basePath}/docs/another`)).text()
    expect(html).toContain('hello from another')

    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.next.router.push("/docs/another")')

    await expect(browser.locator('p').first()).toHaveText(/hello from another/, { timeout: 30_000 })
  })

  test('should work with normal dynamic page', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.locator('#dynamic-link').click()
    await expect
      .poll(() => browser.evaluate(() => document.documentElement.innerHTML), { timeout: 30_000 })
      .toMatch(/slug: first/)
  })

  test('should work with catch-all page', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.locator('#catchall-link').click()
    await expect
      .poll(() => browser.evaluate(() => document.documentElement.innerHTML), { timeout: 30_000 })
      .toMatch(/parts: hello\/world/)
  })

  test('should redirect trailing slash correctly', async () => {
    const res = await fetch(next.url + `${basePath}/hello/`, { redirect: 'manual' })
    expect(res.status).toBe(308)
    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe(`${basePath}/hello`)
    const text = await res.text()
    expect(text).toContain(`${basePath}/hello`)
  })

  test('should redirect trailing slash on root correctly', async () => {
    const res = await fetch(next.url + `${basePath}/`, { redirect: 'manual' })
    expect(res.status).toBe(308)
    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe(`${basePath}`)
    const text = await res.text()
    expect(text).toContain(`${basePath}`)
  })

  test('should navigate an absolute url', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/absolute-url`)
    await browser.locator('#absolute-link').click()
    await expect
      .poll(() => browser.evaluate(() => window.location.origin), { timeout: 30_000 })
      .toBe('https://vercel.com')
  })

  test(
    'should navigate an absolute local url with basePath',
    { skip: forceGate('!deploy') },
    async ({ browser }) => {
      await openPage(
        browser,
        next,
        `${basePath}/absolute-url-basepath?port=${new URL(next.url).port}`
      )
      await browser.evaluate('window._didNotNavigate = true')
      await browser.locator('#absolute-link').click()
      await browser.locator('#something-else-page').waitFor({ timeout: 10_000 })
      const text = await browser.locator('#something-else-page').textContent()

      expect(text).toBe('something else')
      expect(await browser.evaluate('window._didNotNavigate')).toBe(true)
    }
  )

  test(
    'should navigate an absolute local url without basePath',
    { skip: forceGate('!deploy') },
    async ({ browser }) => {
      await openPage(
        browser,
        next,
        `${basePath}/absolute-url-no-basepath?port=${new URL(next.url).port}`
      )
      await browser.locator('#absolute-link').click()
      await expect
        .poll(() => browser.evaluate(() => location.pathname), { timeout: 30_000 })
        .toBe('/rewrite-no-basepath')
      await browser.locator('body').waitFor({ timeout: 5_000 })
      const text = await browser.locator('body').textContent()

      expect(text).toContain('Example Domain')
    }
  )

  test('should show the hello page under the /docs prefix', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    const text = await browser.locator('h1').first().textContent()
    expect(text).toBe('Hello World')
  })

  test('should have correct router paths on first load of /', async ({ browser }) => {
    await openPage(browser, next, `${basePath}`)
    await browser.locator('#pathname').waitFor({ timeout: 10_000 })
    const pathname = await browser.locator('#pathname').textContent()
    expect(pathname).toBe('/')
    await browser.locator('#as-path').waitFor({ timeout: 5_000 })
    const asPath = await browser.locator('#as-path').textContent()
    expect(asPath).toBe('/')
  })

  test('should have correct router paths on first load of /hello', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.locator('#pathname').waitFor({ timeout: 10_000 })
    const pathname = await browser.locator('#pathname').textContent()
    expect(pathname).toBe('/hello')
    await browser.locator('#as-path').waitFor({ timeout: 5_000 })
    const asPath = await browser.locator('#as-path').textContent()
    expect(asPath).toBe('/hello')
  })

  test('should fetch data for getStaticProps without reloading', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.beforeNavigate = true')
    await browser.locator('#gsp-link').click()
    await browser.locator('#gsp').waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.beforeNavigate')).toBe(true)

    const props = JSON.parse((await browser.locator('#props').textContent())!)
    expect(props.hello).toBe('world')

    await browser.locator('#pathname').waitFor({ timeout: 5_000 })
    const pathname = await browser.locator('#pathname').textContent()
    expect(pathname).toBe('/gsp')
  })

  test('should fetch data for getServerSideProps without reloading', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.beforeNavigate = true')
    await browser.locator('#gssp-link').click()
    await browser.locator('#gssp').waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.beforeNavigate')).toBe(true)

    const props = JSON.parse((await browser.locator('#props').textContent())!)
    expect(props.hello).toBe('world')

    await browser.locator('#pathname').waitFor({ timeout: 5_000 })
    const pathname = await browser.locator('#pathname').textContent()
    await browser.locator('#asPath').waitFor({ timeout: 5_000 })
    const asPath = await browser.locator('#asPath').textContent()
    expect(pathname).toBe('/gssp')
    expect(asPath).toBe('/gssp')
  })

  test('should have correct href for a link', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    const href = await browser.locator('a').first().getAttribute('href')
    const { pathname } = new URL(href!, await browser.url())
    expect(pathname).toBe(`${basePath}/other-page`)
  })

  test('should have correct href for a link to /', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/link-to-root`)
    const href = await browser.locator('#link-back').getAttribute('href')
    const { pathname } = new URL(href!, await browser.url())
    expect(pathname).toBe(`${basePath}`)
  })

  test('should show 404 for page not under the /docs prefix', async () => {
    const text = await (await fetch(next.url + '/hello')).text()
    expect(text).not.toContain('Hello World')
    // the custom 404 only shows inside of the basePath so this
    // could be a platform default 404 page on deploy
    if (!isNextDeploy) {
      expect(text).toContain('This page could not be found')
    }
  })

  test('should show the other-page page under the /docs prefix', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/other-page`)
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    const text = await browser.locator('h1').first().textContent()
    expect(text).toBe('Hello Other')
  })

  test('should have basePath field on Router', async () => {
    const html = await (await fetch(next.url + `${basePath}/hello`)).text()
    const $ = cheerio.load(html)
    expect($('#base-path').text()).toBe(`${basePath}`)
  })

  test('should navigate to the page without refresh', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await browser.locator('#other-page-link').click()
    await browser.locator('#other-page-title').waitFor({ timeout: 10_000 })
    const text = await browser.locator('h1').first().textContent()

    expect(text).toBe('Hello Other')
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')
  })

  test('should allow URL query strings without refresh', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello?query=true`)
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await new Promise((resolve) => {
      // Timeout of EventSource created in setupPing()
      // (on-demand-entries-utils.js) is 5000 ms (see #13132, #13560)
      setTimeout(resolve, isNextDev ? 10000 : 1000)
    })
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')

    await browser.locator('#pathname').waitFor({ timeout: 5_000 })
    const pathname = await browser.locator('#pathname').textContent()
    expect(pathname).toBe('/hello')
    expect(await browser.evaluate('window.location.pathname')).toBe(`${basePath}/hello`)
    expect(await browser.evaluate('window.location.search')).toBe('?query=true')

    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
  })

  test('should allow URL query strings on index without refresh', async ({ browser }) => {
    await openPage(browser, next, `${basePath}?query=true`)
    await browser.evaluate('window.itdidnotrefresh = "hello"')
    await new Promise((resolve) => {
      // Timeout of EventSource created in setupPing()
      // (on-demand-entries-utils.js) is 5000 ms (see #13132, #13560)
      setTimeout(resolve, isNextDev ? 10000 : 1000)
    })
    expect(await browser.evaluate('window.itdidnotrefresh')).toBe('hello')

    await browser.locator('#pathname').waitFor({ timeout: 5_000 })
    const pathname = await browser.locator('#pathname').textContent()
    expect(pathname).toBe('/')
    expect(await browser.evaluate('window.location.pathname')).toBe(basePath)
    expect(await browser.evaluate('window.location.search')).toBe('?query=true')

    if (isNextDev) {
      await overlay(browser).waitForNoRedbox()
    }
  })

  test('should correctly replace state when same asPath but different url', async ({ browser }) => {
    await openPage(browser, next, `${basePath}`)
    await browser.locator('#hello-link').click()
    await browser.locator('#something-else-link').waitFor({ timeout: 10_000 })
    await browser.locator('#something-else-link').click()
    await browser.locator('#something-else-page').waitFor({ timeout: 10_000 })
    await browser.back()
    await browser.locator('#index-page').waitFor({ timeout: 10_000 })
    await browser.forward()
    await browser.locator('#something-else-page').waitFor({ timeout: 10_000 })
  })
})
