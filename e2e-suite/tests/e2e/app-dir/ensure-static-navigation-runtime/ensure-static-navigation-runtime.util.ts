import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage, browserLogs } from '../../../../support/open.ts'

export function registerEnsureStaticNavigationRuntimeTests({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe(
    'ensureStatic = "navigation" - runtime behavior',
    { skip: forceGate('!dev') },
    () => {
      const next = createNextApp({ source, hostEnv })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      const HTML = 'html' as const
      const RSC = 'rsc' as const

      const expectSameStaticResponseForMultipleRequests = async (
        href: string,
        requestKind: 'html' | 'rsc' = 'html'
      ): Promise<string> => {
        const responses = new Set<string>()
        const headers: Record<string, string> = requestKind === RSC ? { rsc: '1' } : {}
        for (let i = 0; i < 4; i++) {
          const response = await fetch(next.url + href, { headers }).then((res) => res.text())
          expect(response).not.toBe('')
          responses.add(response)
        }
        const responsesArr = [...responses]
        expect(responsesArr).toHaveLength(1)
        return responsesArr[0]
      }

      const expectNoBrowserErrorLogs = async (browser: Browser) => {
        const logs = await browserLogs(browser)
        expect(logs.filter((log) => log.source === 'warning' || log.source === 'error')).toEqual([])
      }

      test.describe('pages without params', () => {
        test('basic', async ({ browser }) => {
          const href = '/default/no-params'
          const response = await expectSameStaticResponseForMultipleRequests(href)
          const $ = cheerio.load(response)
          expect($('#static-content').text()).toBe('Static content')

          await openPage(browser, next, href, { recordLogs: true })
          await expect(browser.locator('#static-content').first()).toHaveText('Static content')
          await expectNoBrowserErrorLogs(browser)
        })

        test('browser bailout', async ({ browser }) => {
          const href = '/default/browser-bailout'
          const response = await expectSameStaticResponseForMultipleRequests(href)
          const $ = cheerio.load(response)

          // sanity check: browser-only content should not be present
          // (this is not affected by `ensureStatic`)
          expect($('#browser-content-fallback').text()).toBe('Fallback for browser-only content')
          expect($('#browser-content').length).toBe(0)

          // Browser-only content should resolve in the browser (duh)
          await openPage(browser, next, href, { recordLogs: true })
          await expect(browser.locator('#browser-content').first()).toHaveText(
            'Browser-only content'
          )
          await expectNoBrowserErrorLogs(browser)
        })

        test('client-only IO', async ({ browser }) => {
          const href = '/default/client-io'
          const response = await expectSameStaticResponseForMultipleRequests(href)
          const $ = cheerio.load(response)

          // Client-only IO should not run during SSR if we're serving a static prerender.
          expect($('#client-io-fallback').text()).toBe('Fallback for client-only IO')
          expect($('#client-io').length).toBe(0)

          // Client-only IO should resolve in the browser.
          await openPage(browser, next, href, { recordLogs: true })
          await expect(browser.locator('#client-io').first()).toHaveText('Client-only IO')
          await expectNoBrowserErrorLogs(browser)
        })
      })

      test.describe('page with static params', () => {
        const getHref = (slug: string) => `/default/static-params/${slug}`

        const testImpl = async (browser: Browser, slug: string, kind: 'html' | 'rsc') => {
          const href = getHref(slug)
          const response = await expectSameStaticResponseForMultipleRequests(href, kind)
          const expected = `Slug: ${slug}`
          if (kind === HTML) {
            // We should not serve a fallback + resume, so the param should
            // be present in the initial HTML.
            const $ = cheerio.load(response)
            expect($('#slug').text()).toBe(expected)
          } else {
            expect(response).toContain(expected)
          }

          await openPage(browser, next, href, { recordLogs: true })
          await expect(browser.locator('#slug').first()).toHaveText(expected)
          await expectNoBrowserErrorLogs(browser)
        }

        test.describe('serves static results for params that were prerendered at build', () => {
          test.each([
            { slug: 'prerendered-1', kind: HTML },
            { slug: 'prerendered-2', kind: RSC },
          ])('slug: $slug - $kind', async ({ slug, kind }, { browser }) => {
            await testImpl(browser, slug, kind)
          })
        })

        test.describe('serves blocking static results for params that were not prerendered at build', () => {
          test.each([
            { slug: 'not-prerendered-1', kind: HTML },
            { slug: 'not-prerendered-2', kind: RSC },
          ])('slug: $slug - $kind', async ({ slug, kind }, { browser }) => {
            await testImpl(browser, slug, kind)
          })
        })
      })

      test.describe('page with root params', () => {
        const getHref = (lang: string) => `/with-root-param/${lang}`

        const testImpl = async (browser: Browser, lang: string, kind: 'rsc' | 'html') => {
          const href = getHref(lang)
          const response = await expectSameStaticResponseForMultipleRequests(href, kind)
          const expected = `Lang: ${lang}`
          if (kind === HTML) {
            const $ = cheerio.load(response)
            expect($('#lang').text()).toBe(expected)
          } else {
            expect(response).toContain(expected)
          }

          await openPage(browser, next, href, { recordLogs: true })
          await expect(browser.locator('#lang').first()).toHaveText(`Lang: ${lang}`)
          await expectNoBrowserErrorLogs(browser)
        }

        test.describe('serves static results for params that were prerendered at build', () => {
          test.each([
            { lang: 'en', kind: HTML },
            { lang: 'pl', kind: RSC },
          ])('lang: $lang - $kind', async ({ lang, kind }, { browser }) => {
            await testImpl(browser, lang, kind)
          })
        })

        test.describe('serves static results for params that were not prerendered at build', () => {
          test.each([
            { lang: 'de', kind: HTML },
            { lang: 'jp', kind: RSC },
          ])('lang: $lang - $kind', async ({ lang, kind }, { browser }) => {
            await testImpl(browser, lang, kind)
          })
        })
      })
    }
  )
}
