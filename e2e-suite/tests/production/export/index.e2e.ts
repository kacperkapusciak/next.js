// Ported from test/production/export/index.test.ts
import type { AddressInfo, Server } from 'node:net'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { innerText } from '../../../support/page.ts'

const { startStaticServer } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('static export', () => {
  const next = createNextApp({
    source: 'test/production/export/index.test.ts',
    setup: { skipStart: true },
  })

  const nextConfigPath = 'next.config.js'
  const outdir = 'out'
  const outNoTrailSlash = 'outNoTrailSlash'
  let server: Server | undefined
  let port: number
  let serverNoTrailSlash: Server | undefined
  let portNoTrailSlash: number

  test.beforeAll(async () => {
    await next.start()
    const nextConfig = await next.call<string>('readFile', nextConfigPath)
    await next.call('build')

    await next.patchFile(
      nextConfigPath,
      nextConfig
        .replace(`trailingSlash: true`, `trailingSlash: false`)
        .replace(`distDir: 'out'`, `distDir: '${outNoTrailSlash}'`)
    )
    await next.call('build')
    await next.patchFile(nextConfigPath, nextConfig)

    server = await startStaticServer(path.join(next.testDir, outdir))
    serverNoTrailSlash = await startStaticServer(path.join(next.testDir, outNoTrailSlash))
    port = (server.address() as AddressInfo).port
    portNoTrailSlash = (serverNoTrailSlash.address() as AddressInfo).port
  })

  test.afterAll(async () => {
    await Promise.all(
      [server, serverNoTrailSlash].map((running) => {
        if (!running) return
        const closed = new Promise((resolve) => running.close(resolve))
        ;(running as import('node:http').Server).closeAllConnections()
        return closed
      })
    )
    await next.stop()
  })

  const fileExist = (file: string) =>
    next
      .call('readFile', file)
      .then(() => true)
      .catch(() => false)
  const open = (browser: Browser, url: string, serverPort = port) =>
    openPage(browser, next, url, { baseUrl: `http://localhost:${serverPort}` })
  const render = async (url: string) => (await fetch(`http://localhost:${port}${url}`)).text()

  /** `waitForElementByCss(page).elementByCss(element).text()`, compared. */
  async function expectText(browser: Browser, page: string, element: string, text: string) {
    await browser.locator(page).waitFor({ timeout: 10_000 })
    await browser.locator(element).first().waitFor({ timeout: 5_000 })
    await expect(browser.locator(element).first()).toHaveText(text)
  }

  test('should honor trailingSlash for 404 page', async () => {
    expect(await fileExist(path.join(outdir, '404/index.html'))).toBe(true)

    // we still output 404.html for backwards compat
    expect(await fileExist(path.join(outdir, '404.html'))).toBe(true)
  })

  test('should handle trailing slash in getStaticPaths', async () => {
    expect(await fileExist(path.join(outdir, 'gssp/foo/index.html'))).toBe(true)

    expect(await fileExist(path.join(outNoTrailSlash, 'gssp/foo.html'))).toBe(true)
  })

  test('should only output 404.html without trailingSlash', async () => {
    expect(await fileExist(path.join(outNoTrailSlash, '404/index.html'))).toBe(false)

    expect(await fileExist(path.join(outNoTrailSlash, '404.html'))).toBe(true)
  })

  test('should not duplicate /index with trailingSlash', async () => {
    expect(await fileExist(path.join(outdir, 'index/index.html'))).toBe(false)

    expect(await fileExist(path.join(outdir, 'index.html'))).toBe(true)
  })

  test.describe('Render via browser', () => {
    test('should render the home page', async ({ browser }) => {
      await open(browser, '/')
      await expect(browser.locator('#home-page p')).toHaveText('This is the home page')
    })

    test('should add trailing slash on Link', async ({ browser }) => {
      await open(browser, '/')
      await expect(browser.locator('#about-via-link')).toHaveAttribute('href', /\/$/)
    })

    test('should not add any slash on hash Link', async ({ browser }) => {
      await open(browser, '/hash-link')
      await expect(browser.locator('#hash-link')).toHaveAttribute('href', /\/hash-link\/#hash$/)
    })

    test('should preserve hash symbol on empty hash Link', async ({ browser }) => {
      await open(browser, '/empty-hash-link')
      await expect(browser.locator('#empty-hash-link')).toHaveAttribute('href', /\/hello\/#$/)
    })

    test('should preserve question mark on empty query Link', async ({ browser }) => {
      await open(browser, '/empty-query-link')
      await expect(browser.locator('#empty-query-link')).toHaveAttribute('href', /\/hello\/\?$/)
    })

    test('should not add trailing slash on Link when disabled', async ({ browser }) => {
      await open(browser, '/', portNoTrailSlash)
      await expect(browser.locator('#about-via-link')).toHaveAttribute('href', /[^/]$/)
    })

    test('should do navigations via Link', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#about-via-link').click()
      await expectText(browser, '#about-page', '#about-page p', 'This is the About page')
    })

    test('should do navigations via Router', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#about-via-router').click()
      await expectText(browser, '#about-page', '#about-page p', 'This is the About page')
    })

    test('should do run client side javascript', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#counter').click()
      await browser.locator('#counter-page').waitFor({ timeout: 10_000 })
      await browser.locator('#counter-increase').click()
      await browser.locator('#counter-increase').click()
      await expectText(browser, '#counter-page', '#counter-page p', 'Counter: 2')
    })

    test('should render pages using getInitialProps', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#get-initial-props').click()
      await expectText(browser, '#dynamic-page', '#dynamic-page p', 'cool dynamic text')
    })

    test('should render dynamic pages with custom urls', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#dynamic-1').click()
      await expectText(browser, '#dynamic-page', '#dynamic-page p', 'next export is nice')
    })

    test('should support client side navigation', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#counter').click()
      await browser.locator('#counter-page').waitFor({ timeout: 10_000 })
      await browser.locator('#counter-increase').click()
      await browser.locator('#counter-increase').click()
      await expectText(browser, '#counter-page', '#counter-page p', 'Counter: 2')

      // let's go back and come again to this page:
      await browser.locator('#go-back').click()
      await browser.locator('#home-page').waitFor({ timeout: 10_000 })
      await browser.locator('#counter').click()
      await expectText(browser, '#counter-page', '#counter-page p', 'Counter: 2')
    })

    test('should render dynamic import components in the client', async ({ browser }) => {
      await open(browser, '/')
      await browser.locator('#dynamic-imports-link').click()
      await browser.locator('#dynamic-imports-page').waitFor({ timeout: 10_000 })

      await expect
        .poll(() => innerText(browser, 'body'), { timeout: 30_000 })
        .toMatch(/Welcome to dynamic imports/)
    })

    test('should render pages with url hash correctly', async ({ browser }) => {
      await open(browser, '/')

      // Check for the query string content
      await browser.locator('#with-hash').click()
      await expectText(browser, '#dynamic-page', '#dynamic-page p', 'Vercel is awesome')

      await expect(browser.locator('#hash')).toHaveText(/cool/, { timeout: 30_000 })
    })

    test('should render 404 when visiting a page that returns notFound from gsp', async ({
      browser,
    }) => {
      await open(browser, '/')

      await browser.locator('#gsp-notfound-link').click()
      await expectText(browser, 'pre', 'pre', 'Cannot GET /gsp-notfound/')
    })

    test('should navigate even if used a button inside <Link />', async ({ browser }) => {
      await open(browser, '/button-link')

      await browser.locator('button').click()
      await expectText(browser, '#home-page', '#home-page p', 'This is the home page')
    })

    test('should update query after mount', async ({ browser }) => {
      await open(browser, '/query-update?hello=world')
      const query = browser.locator('#query')
      await query.waitFor({ timeout: 5_000 })
      expect(JSON.parse((await query.textContent())!)).toEqual({ hello: 'world', a: 'blue' })
    })

    test.describe('pages in the nested level: level1', () => {
      test('should render the home page', async ({ browser }) => {
        await open(browser, '/')

        await browser.evaluate('document.getElementById("level1-home-page").click()')

        await expect
          .poll(() => innerText(browser, 'body'), { timeout: 30_000 })
          .toMatch(/This is the Level1 home page/)
      })

      test('should render the about page', async ({ browser }) => {
        await open(browser, '/')

        await browser.evaluate('document.getElementById("level1-about-page").click()')

        await expect
          .poll(() => innerText(browser, 'body'), { timeout: 30_000 })
          .toMatch(/This is the Level1 about page/)
      })
    })
  })

  test.describe('Render via SSR', () => {
    test('should render the home page', async () => {
      expect(await render('/')).toMatch(/This is the home page/)
    })

    test('should render the about page', async () => {
      expect(await render('/about')).toMatch(/This is the About page/)
    })

    test('should render links correctly', async () => {
      const $ = cheerio.load(await render('/'))
      const dynamicLink = $('#dynamic-1').prop('href')
      const filePathLink = $('#path-with-extension').prop('href')
      expect(dynamicLink).toEqual('/dynamic/one/')
      expect(filePathLink).toEqual('/file-name.md')
    })

    test('should render a page with getInitialProps', async () => {
      expect(await render('/dynamic')).toMatch(/cool dynamic text/)
    })

    test('should render a dynamically rendered custom url page', async () => {
      expect(await render('/dynamic/one')).toMatch(/next export is nice/)
    })

    test('should render pages with dynamic imports', async () => {
      expect(await render('/dynamic-imports')).toMatch(/Welcome to dynamic imports/)
    })

    test('should render paths with extensions', async () => {
      expect(await render('/file-name.md')).toMatch(/this file has an extension/)
    })

    test('should give empty object for query if there is no query', async () => {
      expect(await render('/get-initial-props-with-no-query')).toMatch(/Query is: {}/)
    })

    test('should render _error on 404.html even if not provided in exportPathMap', async () => {
      // The default error page from the test server
      // contains "404", so need to be specific here
      expect(await render('/404.html')).toMatch(/404.*page.*not.*found/i)
    })

    // since exportTrailingSlash is enabled we should allow this
    test('should render _error on /404/index.html', async () => {
      // The default error page from the test server
      // contains "404", so need to be specific here
      expect(await render('/404/index.html')).toMatch(/404.*page.*not.*found/i)
    })

    test('Should serve static files', async () => {
      expect(await render('/static/data/item.txt')).toBe('item')
    })

    test('Should serve public files', async () => {
      const html = await render('/about')
      const data = await render('/about/data.txt')
      expect(html).toMatch(/This is the About page/)
      expect(data).toBe('data')
    })

    test('Should render dynamic files with query', async () => {
      expect(await render('/blog/nextjs/comment/test')).toMatch(/Blog post nextjs comment test/)
    })
  })
})
