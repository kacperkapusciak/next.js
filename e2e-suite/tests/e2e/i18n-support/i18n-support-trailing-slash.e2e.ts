// Ported from test/e2e/i18n-support/i18n-support-trailing-slash.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { readText, retry } from '../element-reads.util.ts'
import {
  locales,
  nonDomainLocales,
  setupI18nFixture,
  type I18nContext,
} from './i18n-support.util.ts'

const { fetchViaHTTP } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// This fixture rewrites requests to an HTTP server on a local port.
test.describe('i18n Support', { skip: forceGate('!deploy') }, () => {
  const { next, ctx } = setupI18nFixture(
    'test/e2e/i18n-support/i18n-support-trailing-slash.test.ts'
  )
  let origConfigContent: string

  test.beforeAll(async () => {
    origConfigContent = await next.call<string>('readFile', 'next.config.js')
  })

  test.describe('with trailingSlash: true', () => {
    const runSlashTests = (curCtx: I18nContext) => {
      if (!curCtx.isDev) {
        test('should preload all locales data correctly', async ({ browser }) => {
          await ctx.open(browser, `${curCtx.basePath}/mixed`)

          await browser.evaluate(`(function() {
            document.querySelector('#to-gsp-en-us').scrollIntoView()
            document.querySelector('#to-gsp-nl-nl').scrollIntoView()
            document.querySelector('#to-gsp-fr').scrollIntoView()
          })()`)

          await retry(async () => {
            const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
            hrefs.sort()

            const baseURL = await browser.url()
            expect(
              hrefs.map((href) =>
                new URL(href, baseURL).pathname
                  .replace(ctx.basePath, '')
                  .replace(/^\/_next\/data\/[^/]+/, '')
              )
            ).toEqual(['/en-US/gsp.json', '/fr.json', '/fr/gsp.json', '/nl-NL/gsp.json'])
          })
        })

        test('should have correct locale domain hrefs', async () => {
          const res = await fetchViaHTTP(curCtx.appPort, '/do-BE/frank/', undefined, {
            redirect: 'manual',
          })
          expect(res.status).toBe(200)

          const html = await res.text()
          const $ = cheerio.load(html)

          expect($('#to-fallback-hello')[0].attribs.href).toBe(
            'http://example.do/do-BE/gsp/fallback/hello/'
          )
          expect($('#to-no-fallback-first')[0].attribs.href).toBe(
            'http://example.do/do-BE/gsp/no-fallback/first/'
          )
        })
      }

      test('should redirect correctly', async () => {
        for (const locale of nonDomainLocales) {
          const res = await fetchViaHTTP(curCtx.appPort, '/', undefined, {
            redirect: 'manual',
            headers: {
              'accept-language': locale,
            },
          })

          if (locale === 'en-US') {
            expect(res.status).toBe(200)
          } else {
            expect(res.status).toBe(307)

            const parsed = new URL(res.headers.get('location')!, res.url)
            expect(parsed.pathname).toBe(`/${locale}/`)
            expect(Object.fromEntries(parsed.searchParams.entries())).toEqual({})
          }
        }
      })

      test('should serve pages correctly with locale prefix', async () => {
        for (const locale of nonDomainLocales) {
          for (const [pathname, asPath] of [
            ['/', '/'],
            ['/links', '/links/'],
            ['/auto-export', '/auto-export/'],
            ['/gsp', '/gsp/'],
            ['/gsp/fallback/[slug]', '/gsp/fallback/always/'],
            ['/gssp', '/gssp/'],
            ['/gssp/[slug]', '/gssp/first/'],
          ]) {
            const res = await fetchViaHTTP(
              curCtx.appPort,
              `${locale === 'en-US' ? '' : `/${locale}`}${asPath}`,
              undefined,
              {
                redirect: 'manual',
              }
            )
            expect(res.status).toBe(200)

            const $ = cheerio.load(await res.text())

            expect($('#router-pathname').text()).toBe(pathname)
            expect($('#router-as-path').text()).toBe(asPath)
            expect($('#router-locale').text()).toBe(locale)
            expect(JSON.parse($('#router-locales').text())).toEqual(locales)
            expect($('#router-default-locale').text()).toBe('en-US')
          }
        }
      })

      test('should return 404 error for repeating locales', async () => {
        const defaultLocale = 'en-US'
        for (const locale of nonDomainLocales) {
          for (const asPath of ['/gsp/fallback/always/', '/post/comment/', '/gssp/first/']) {
            const res = await fetchViaHTTP(
              curCtx.appPort,
              `/${locale}/${defaultLocale}${asPath}`,
              undefined,
              {
                redirect: 'manual',
              }
            )
            expect(res.status).toBe(404)
            const $ = cheerio.load(await res.text())
            const props = JSON.parse($('#props').text())
            expect($('#not-found').text().length > 0).toBe(true)
            expect(props).toEqual({
              is404: true,
              locale,
              locales,
              defaultLocale,
            })
          }
        }
      })

      test('should navigate between pages correctly', async ({ browser }) => {
        for (const locale of nonDomainLocales) {
          const localePath = `/${locale !== 'en-US' ? `${locale}/` : ''}`
          await ctx.open(browser, localePath)

          await browser.evaluate('window.beforeNav = 1')
          await browser.locator('#to-gsp').first().click()
          await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

          expect(await readText(browser, '#router-pathname')).toBe('/gsp')
          expect(await readText(browser, '#router-as-path')).toBe('/gsp/')
          expect(await readText(browser, '#router-locale')).toBe(locale)
          expect(await browser.evaluate('window.beforeNav')).toBe(1)
          expect(await browser.evaluate('window.location.pathname')).toBe(`${localePath}gsp/`)

          await browser.back()
          await browser.locator('#index').first().waitFor({ timeout: 10_000 })

          expect(await readText(browser, '#router-pathname')).toBe('/')
          expect(await readText(browser, '#router-as-path')).toBe('/')
          expect(await readText(browser, '#router-locale')).toBe(locale)
          expect(await browser.evaluate('window.beforeNav')).toBe(1)
          expect(await browser.evaluate('window.location.pathname')).toBe(`${localePath}`)

          await browser.locator('#to-gssp-slug').first().click()
          await browser.locator('#gssp').first().waitFor({ timeout: 10_000 })

          expect(await readText(browser, '#router-pathname')).toBe('/gssp/[slug]')
          expect(await readText(browser, '#router-as-path')).toBe('/gssp/first/')
          expect(await readText(browser, '#router-locale')).toBe(locale)
          expect(await browser.evaluate('window.beforeNav')).toBe(1)
          expect(await browser.evaluate('window.location.pathname')).toBe(
            `${localePath}gssp/first/`
          )

          await browser.back()
          await browser.locator('#index').first().waitFor({ timeout: 10_000 })
          await browser.locator('#to-api-post').first().click()

          await expect(async () => {
            expect(await browser.evaluate('window.location.pathname')).toBe('/api/post/asdf/')
          }).toPass({ timeout: 60_000 })
          const body = await readText(browser, 'body')
          const json = JSON.parse(body)
          expect(json.post).toBe(true)
        }
      })
    }

    test.beforeAll(async () => {
      await next.patchFile('next.config.js', (content) =>
        content!.replace('// trailingSlash', 'trailingSlash')
      )
      await next.call('start')
    })

    test.afterAll(async () => {
      await next.call('stop')
      await next.patchFile('next.config.js', origConfigContent)
    })

    runSlashTests(ctx)
  })

  test.describe('with trailingSlash: false', () => {
    const runSlashTests = (curCtx: I18nContext) => {
      test('should redirect correctly', async () => {
        for (const locale of nonDomainLocales) {
          const res = await fetchViaHTTP(curCtx.appPort, '/', undefined, {
            redirect: 'manual',
            headers: {
              'accept-language': locale,
            },
          })

          if (locale === 'en-US') {
            expect(res.status).toBe(200)
          } else {
            expect(res.status).toBe(307)

            const parsed = new URL(res.headers.get('location')!, res.url)
            expect(parsed.pathname).toBe(`/${locale}`)
            expect(Object.fromEntries(parsed.searchParams.entries())).toEqual({})
          }
        }
      })
    }

    test.beforeAll(async () => {
      await next.patchFile('next.config.js', (content) =>
        content!.replace('// trailingSlash: true', 'trailingSlash: false')
      )
      await next.call('start')
    })

    test.afterAll(async () => {
      await next.call('stop')
      await next.patchFile('next.config.js', origConfigContent)
    })

    runSlashTests(ctx)
  })
})
