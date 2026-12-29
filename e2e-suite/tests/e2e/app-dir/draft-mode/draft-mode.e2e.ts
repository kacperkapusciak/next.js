// Ported from test/e2e/app-dir/draft-mode/draft-mode.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - draft mode', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/draft-mode/draft-mode.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + path, init)).text())

  function runTests({ basePath = '/' }: { basePath: string }) {
    let origRandHome = 'unintialized'
    let origRandWithCookies = 'unintialized'
    let Cookie = ''

    test(`should use initial rand when draft mode is disabled on ${basePath}index`, async () => {
      const $ = await render$(basePath)
      expect($('#mode').text()).toBe('DISABLED')
      expect($('#rand').text()).toBeDefined()
      origRandHome = $('#rand').text()
    })

    test(`should use initial rand when draft mode is disabled on ${basePath}with-cookies`, async () => {
      const $ = await render$(`${basePath}with-cookies`)
      expect($('#mode').text()).toBe('DISABLED')
      expect($('#rand').text()).toBeDefined()
      expect($('#data').text()).toBe('')
      origRandWithCookies = $('#rand').text()
    })

    if (!isNextDev) {
      if (basePath === '/') {
        test('should not generate rand when draft mode disabled during next start', async () => {
          const $ = await render$(basePath)
          expect($('#mode').text()).toBe('DISABLED')
          expect($('#rand').text()).toBe(origRandHome)
        })
      }

      test('should not read other cookies when draft mode disabled during next start', async () => {
        const opts = { headers: { Cookie: `data=cool` } }
        const $ = await render$(`${basePath}with-cookies`, opts)
        expect($('#mode').text()).toBe('DISABLED')
        expect($('#data').text()).toBe('')
      })
    }

    test('should be disabled from api route handler', async () => {
      const res = await fetch(`${next.url}${basePath}state`)
      expect(await res.text()).toBe('DISABLED')
    })

    test('should have set-cookie header on enable', async () => {
      const res = await fetch(`${next.url}${basePath}enable`)
      const h = res.headers.get('set-cookie') || ''
      const c = h.split(';').find((c) => c.startsWith('__prerender_bypass'))
      expect(c).toBeDefined()
      Cookie = c!
    })

    test('should have set-cookie header with redirect location', async () => {
      const res = await fetch(`${next.url}${basePath}enable-and-redirect`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(307)
      expect(res.headers.get('location')).toContain('/some-other-page')
      const h = res.headers.get('set-cookie') || ''
      const c = h.split(';').find((c) => c.startsWith('__prerender_bypass'))
      expect(c).toBeDefined()
    })

    test('should generate rand when draft mode enabled', async () => {
      const opts = { headers: { Cookie } }
      const $ = await render$(basePath, opts)
      expect($('#mode').text()).toBe('ENABLED')
      expect($('#rand').text()).not.toBe(origRandHome)
    })

    test('should read other cookies when draft mode enabled', async () => {
      const opts = { headers: { Cookie: `${Cookie};data=cool` } }
      const $ = await render$(`${basePath}with-cookies`, opts)
      expect($('#mode').text()).toBe('ENABLED')
      expect($('#rand').text()).not.toBe(origRandWithCookies)
      expect($('#data').text()).toBe('cool')
    })

    test('should be enabled from api route handler when draft mode enabled', async () => {
      const opts = { headers: { Cookie } }
      const res = await fetch(`${next.url}${basePath}state`, opts)
      expect(await res.text()).toBe('ENABLED')
    })

    test('should not perform full page navigation on router.refresh()', async ({ browser }) => {
      const to = encodeURIComponent('/generate/foo')
      await openPage(browser, next, `${basePath}enable-and-redirect?to=${to}`)
      await browser.evaluate('window._test = 42')
      await browser.locator('#refresh').click()

      const start = Date.now()
      while (Date.now() - start < 5000) {
        const value = await browser.evaluate('window._test')
        if (value !== 42) {
          throw new Error('Detected a full page navigation')
        }
        await setTimeout(200)
      }

      expect(await browser.evaluate('window._test')).toBe(42)
    })
  }

  test.describe('in nodejs runtime', () => {
    runTests({ basePath: '/' })
  })

  test.describe('in edge runtime', () => {
    runTests({ basePath: '/with-edge/' })
  })
})
