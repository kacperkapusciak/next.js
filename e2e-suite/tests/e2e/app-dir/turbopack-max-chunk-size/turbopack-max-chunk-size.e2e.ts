// Ported from test/e2e/app-dir/turbopack-max-chunk-size/turbopack-max-chunk-size.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { element } from '../element.util.ts'

// The size limits apply only to Turbopack production builds. Runtime checks also
// run in development; public-asset assertions work on actual deployments too.
test.describe('turbopack max chunk size', { skip: !isTurbopack && 'Turbopack only' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/turbopack-max-chunk-size/turbopack-max-chunk-size.test.ts',
    setup: {
      overrideFiles: {
        // Share the controlled payload modules with the local CLI chunk matrix.
        components: fileRef('../../../production/app-dir/turbopack-chunking/components'),
        'components/link-accordion.tsx': fileRef(
          '../segment-cache/staleness/components/link-accordion.tsx'
        ),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.each([
    ['/', '#home', 'max chunk size home', '#bulky-b'],
    ['/other', '#other', 'max chunk size other', '#bulky-c'],
  ])(
    'renders %s with explicit client and server limits',
    async (path, selector, title, payload) => {
      const $ = await render(path)
      expect($(selector).text()).toBe(title)
      expect($('#bulky-a').text()).toMatch(/^bulky-a:\d+$/)
      expect($(payload).text()).toMatch(/^bulky-[bc]:\d+$/)
    }
  )

  test('hydrates a lazy chunk and navigates without a document reload', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page, { includeAppShellRequests: true })
      },
    })
    await (await element(browser, '#counter')).click()
    await expect(await element(browser, '#counter')).toHaveText('count: 1')
    await browser.evaluate('window.__maxChunkDocument = "retained"')
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/other"]')).click()
        await (await element(browser, 'a[href="/other"]')).click()
      },
      { includes: 'max chunk size other' }
    )
    await expect(await element(browser, '#other')).toHaveText('max chunk size other')
    await expect(await element(browser, '#bulky-c')).toHaveText(/^bulky-c:\d+$/)
    expect(await browser.evaluate('window.__maxChunkDocument')).toBe('retained')
  })

  // Maximum-size splitting is production-only; deployment assertions stay active.
  test.describe('production output', { skip: isNextDev && 'production only' }, () => {
    test('serves the separated client payload chunks from public script URLs', async () => {
      const $ = await render('/')
      const urls = $('script[src]')
        .map((_, script) => $(script).attr('src'))
        .get()
      expect(urls.length).toBeGreaterThan(0)
      const sources = await Promise.all(
        urls.map(async (url) => {
          const response = await fetch(new URL(url, next.url))
          expect(response.status).toBe(200)
          return response.text()
        })
      )
      const aChunks = sources.filter((source) => source.includes('bulky-a-item-399-'))
      const bChunks = sources.filter((source) => source.includes('bulky-b-item-399-'))
      expect(aChunks.length).toBeGreaterThan(0)
      expect(bChunks.length).toBeGreaterThan(0)
      // Each controlled payload fits the 20 KB estimate; together they don't.
      // Do not cap complete emitted files, which include wrappers and runtime.
      expect(aChunks.every((source) => !source.includes('bulky-b-item-399-'))).toBe(true)
    })
  })
})
