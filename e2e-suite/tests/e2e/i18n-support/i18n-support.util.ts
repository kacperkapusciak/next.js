// Ported from test/e2e/i18n-support/shared.ts and test/e2e/i18n-support-test-utils.ts
import fs from 'node:fs'
import http from 'node:http'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import escapeRegex from 'escape-string-regexp'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../support/overlay.ts'
import { readAttribute, readText, retry } from '../element-reads.util.ts'

const { fetchViaHTTP, fetchViaRawHttp, findPort, getDeploymentId, normalizeRegEx, renderViaHTTP } =
  await loadRepoHelper<typeof import('../../../../test/lib/next-test-utils.ts')>(
    'test/lib/next-test-utils.ts'
  )

export interface I18nContext {
  readonly basePath: string
  readonly isDev: boolean
  readonly appDir: string
  readonly appPort: string
  readonly buildId: string
  readonly buildPagesDir: string
  open(browser: Browser, pathname: string): Promise<void>
}

/** `setupI18nFixture()`: `start` starts the server, which the source does by hand. */
export function setupI18nFixture(source: string) {
  const next = createNextApp({ source, setup: { skipStart: true } })
  let buildId = 'development'

  const ctx: I18nContext = {
    basePath: '',
    isDev: isNextDev,
    get appDir() {
      return next.testDir
    },
    get appPort() {
      return new URL(next.url).port
    },
    get buildId() {
      return buildId
    },
    get buildPagesDir() {
      return join(next.testDir, '.next/server/pages')
    },
    open: (browser, pathname) => openPage(browser, next, pathname),
  }

  let externalServer: http.Server | undefined

  test.beforeAll(async () => {
    await next.start()
    const externalPort = await findPort()
    const server = http.createServer((req, res) => {
      res.statusCode = 200
      res.end(JSON.stringify({ url: req.url, external: true }))
    })
    externalServer = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(externalPort, () => resolve())
    })

    await next.patchFile('next.config.js', (content) =>
      content!.replace(/__EXTERNAL_PORT__/g, String(externalPort))
    )
  })

  test.afterAll(async () => {
    externalServer?.close()
    await next.stop()
  })

  async function start() {
    await next.call('start')
    if (!isNextDev) {
      buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
    }
  }

  return { next, ctx, start }
}

const domainLocales = ['go', 'go-BE', 'do', 'do-BE']
export const nonDomainLocales = ['en-US', 'nl-NL', 'nl-BE', 'nl', 'fr-BE', 'fr', 'en']
const defaultLocales = ['en-US', 'do', 'go']
export const locales = [...nonDomainLocales, ...domainLocales]

async function addDefaultLocaleCookie(browser: Browser) {
  // make sure default locale is used in case browser isn't set to
  // favor en-US by default, (we use all caps to ensure it's case-insensitive)
  const { origin } = new URL(await browser.url())
  await browser.setCookies([{ url: origin, name: 'NEXT_LOCALE', value: 'EN-US' }])
  await browser.reload()
}

export function runRoutingTests(ctx: I18nContext) {
  if (ctx.basePath) {
    test('should handle basePath like pathname', async () => {
      const { basePath } = ctx

      for (const pathname of [
        `${basePath}extra`,
        `/en${basePath}`,
        `${basePath}extra/en`,
        `${basePath}en`,
        `/en${basePath}`,
      ]) {
        const res = await fetchViaHTTP(ctx.appPort, pathname, undefined, {
          redirect: 'manual',
        })
        expect(res.status).toBe(404)
        expect(await res.text()).toContain('This page could not be found')
      }
    })
  }

  test('should 404 for locale prefixed static assets correctly', async () => {
    const staticDir = join(ctx.appDir, '.next/static')
    // Like the source's glob, finds nothing when the folder is missing.
    const assets = fs.existsSync(staticDir)
      ? fs
          .readdirSync(staticDir, { recursive: true, encoding: 'utf8' })
          .filter((file) => file.endsWith('.js'))
      : []

    const deploymentDpl = getDeploymentId(ctx.appDir, ctx.isDev)

    // Only use a subset of the locales to speed up the test
    for (const locale of [...nonDomainLocales.slice(0, 2), ...domainLocales.slice(0, 2)]) {
      for (const asset of assets) {
        const dpl = asset.includes(ctx.buildId)
          ? deploymentDpl.getDeploymentIdQuery()
          : deploymentDpl.getAssetQuery()

        // _next/static asset
        const res = await fetchViaHTTP(
          ctx.appPort,
          `${ctx.basePath || ''}/${locale}/_next/static/${encodeURI(asset)}${dpl}`,
          undefined,
          { redirect: 'manual' }
        )

        if (!defaultLocales.includes(locale)) {
          expect(res.status).toBe(404)
          expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
          expect(await res.text()).toBe('Not Found')
        } else {
          // We only 404 for non-default locale
          expect(res.status).toBe(200)
        }
      }
    }
  })

  test('should serve public file on locale domain', async () => {
    for (const host of ['example.do', 'example.com']) {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath || ''}/files/texts/file.txt`,
        undefined,
        {
          headers: {
            host,
          },
        }
      )
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('hello from file.txt')
    }
  })

  test('should 404 for locale prefixed public folder files', async () => {
    for (const locale of locales) {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath || ''}/${locale}/files/texts/file.txt`,
        undefined,
        { redirect: 'manual' }
      )

      if (!defaultLocales.includes(locale)) {
        expect(res.status).toBe(404)
        expect(await res.text()).toContain('could not be found')
      } else {
        // We only 404 for non-default locale
        expect(res.status).toBe(200)
      }
    }
  })

  test('should redirect external domain correctly', async () => {
    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || ''}/do/redirect-5`, undefined, {
      headers: {
        'accept-language': 'do',
      },
      redirect: 'manual',
    })

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://jobs.example.com/')

    const res2 = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || ''}/redirect-5`, undefined, {
      redirect: 'manual',
    })

    expect(res2.status).toBe(307)
    expect(res2.headers.get('location')).toBe('https://jobs.example.com/')

    const res3 = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || ''}/fr/redirect-5`, undefined, {
      redirect: 'manual',
    })

    expect(res3.status).toBe(307)
    expect(res3.headers.get('location')).toBe('https://jobs.example.com/')
  })

  test('should have domainLocales available on useRouter', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || '/'}`)
    expect(JSON.parse(await readText(browser, '#router-domain-locales'))).toEqual([
      {
        http: true,
        domain: 'example.do',
        defaultLocale: 'do',
        locales: ['do-BE'],
      },
      { domain: 'example.com', defaultLocale: 'go', locales: ['go-BE'] },
    ])
  })

  test('should not error with similar named cookie to locale cookie', async () => {
    const res = await fetchViaHTTP(ctx.appPort, ctx.basePath || '/', undefined, {
      headers: {
        cookie: 'NEXT_LOCALE2=hello',
      },
    })

    expect(res.status).toBe(200)
    expect(await res.text()).toContain('index page')
  })

  test('should not add duplicate locale key when navigating back to root path with query params', async ({
    browser,
  }) => {
    const basePath = ctx.basePath || ''
    const queryKey = 'query'
    const queryValue = '1'
    await ctx.open(browser, `${basePath}/fr?${queryKey}=${queryValue}`)

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr`)
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ [queryKey]: queryValue })
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr/another`)
    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr`)
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ [queryKey]: queryValue })
    expect(await readText(browser, '#router-locale')).toBe('fr')
  })

  test('should not add duplicate locale key when navigating back to root path with hash', async ({
    browser,
  }) => {
    const basePath = ctx.basePath || ''
    const hashValue = '#anchor-1'
    await ctx.open(browser, `${basePath}/fr${hashValue}`)

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr`)
    expect(await browser.evaluate(() => document.location.hash)).toBe(hashValue)
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr/another`)
    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(`${basePath}/fr`)
    expect(await browser.evaluate(() => document.location.hash)).toBe(hashValue)
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(await readText(browser, '#router-locale')).toBe('fr')
  })

  test('should handle navigating back to different casing of locale', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || ''}/FR/links`)

    expect(await browser.evaluate(() => document.location.pathname)).toBe(
      `${ctx.basePath || ''}/FR/links`
    )
    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(
      `${ctx.basePath || ''}/fr/another`
    )
    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')

    await browser.back()
    await browser.locator('#links').first().waitFor({ timeout: 10_000 })

    expect(await browser.evaluate(() => document.location.pathname)).toBe(
      `${ctx.basePath || ''}/FR/links`
    )
    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-locale')).toBe('fr')
  })

  test('should have correct initial query values for fallback', async () => {
    const res = await fetchViaHTTP(
      ctx.appPort,
      `${ctx.basePath || '/gsp/fallback/random-' + Date.now()}`
    )

    const html = await res.text()
    const $ = cheerio.load(html)

    expect(JSON.parse($('#router-query').text())).toEqual({})
  })

  test('should navigate to page with same name as development buildId', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || '/'}`)

    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/developments')
    })()`)

    await browser.locator('#developments').first().waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(await readText(browser, '#router-default-locale')).toBe('en-US')
    expect(await readText(browser, '#router-pathname')).toBe('/developments')
    expect(await readText(browser, '#router-as-path')).toBe('/developments')
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locales,
      locale: 'en-US',
      defaultLocale: 'en-US',
    })
  })

  // this test can not currently be tested in browser without modifying the
  // host resolution since it needs a domain to test locale domains behavior
  test.skip('should redirect to locale domain correctly client-side', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || '/'}`)

    await browser.evaluate(`(function() {
      window.next.router.push(
        window.next.router.pathname,
        window.next.router.asPath,
        {
          locale: 'go'
        }
      )
    })()`)

    await retry(async () => {
      expect(await browser.evaluate('window.location.hostname')).toMatch(/example\.com/)
    })
    expect(await browser.evaluate('window.location.pathname')).toBe(ctx.basePath || '/')

    await ctx.open(browser, `${ctx.basePath || '/'}`)
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function() {
      window.next.router.push(
        '/gssp',
        undefined,
        {
          locale: 'go-BE'
        }
      )
    })()`)

    await retry(async () => {
      expect(await browser.evaluate('window.location.hostname')).toMatch(/example\.com/)
    })
    expect(await browser.evaluate('window.location.pathname')).toBe(
      `${ctx.basePath || ''}/go-BE/gssp`
    )
  })

  // this test can not currently be tested in browser without modifying the
  // host resolution since it needs a domain to test locale domains behavior
  test.skip('should render the correct href for locale domain', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || ''}/links?nextLocale=go`)

    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      expect(href).toBe(`https://example.com${ctx.basePath || ''}${pathname}`)
    }
    expect(await readAttribute(browser, '#to-external', 'href')).toBe('https://nextjs.org/')

    await ctx.open(browser, `${ctx.basePath || ''}/links?nextLocale=go-BE`)

    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      expect(href).toBe(`https://example.com${ctx.basePath || ''}/go-BE${pathname}`)
    }
    expect(await readAttribute(browser, '#to-external', 'href')).toBe('https://nextjs.org/')
  })

  // The page is accessible on subpath as well as on the domain url without subpath.
  // Once this is not the case the test will need to be changed to access it via domain.
  test('should prerender with the correct href for locale domain', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || ''}/go`)

    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      expect(href).toBe(`https://example.com${ctx.basePath || ''}${pathname}`)
    }
    expect(await readAttribute(browser, '#to-external', 'href')).toBe('https://nextjs.org/')

    await ctx.open(browser, `${ctx.basePath || ''}/go-BE`)

    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      expect(href).toBe(`https://example.com${ctx.basePath || ''}/go-BE${pathname}`)
    }
    expect(await readAttribute(browser, '#to-external', 'href')).toBe('https://nextjs.org/')
  })

  test('should render the correct href with locale domains but not on a locale domain', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath || ''}/links?nextLocale=go`)

    let baseURL = await browser.url()
    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      const { hostname, pathname: hrefPathname } = new URL(href!, baseURL)
      expect(hostname).not.toBe('example.com')
      expect(hrefPathname).toBe(`${ctx.basePath || ''}/go${pathname}`)
    }

    await ctx.open(browser, `${ctx.basePath || ''}/links?nextLocale=go-BE`)

    baseURL = await browser.url()
    for (const [element, pathname] of [
      ['#to-another', '/another'],
      ['#to-gsp', '/gsp'],
      ['#to-fallback-first', '/gsp/fallback/first'],
      ['#to-fallback-hello', '/gsp/fallback/hello'],
      ['#to-gssp', '/gssp'],
      ['#to-gssp-slug', '/gssp/first'],
    ]) {
      const href = await readAttribute(browser, element, 'href')
      const { hostname, pathname: hrefPathname } = new URL(href!, baseURL)
      expect(hostname).not.toBe('example.com')
      expect(hrefPathname).toBe(`${ctx.basePath || ''}/go-BE${pathname}`)
    }
  })

  test('should navigate through history with query correctly', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || '/'}`)

    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push(
        window.next.router.pathname,
        window.next.router.asPath,
        { locale: 'nl' }
      )
    })()`)

    await retry(async () => {
      expect(await readText(browser, '#router-locale')).toBe('nl')
    })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await browser.evaluate(`(function() {
      window.next.router.push(
        '/gssp?page=1'
      )
    })()`)

    await retry(async () => {
      const html = await browser.evaluate<string>('document.documentElement.innerHTML')
      const props = JSON.parse(cheerio.load(html)('#props').text())

      expect(props).toEqual({
        locale: 'nl',
        locales,
        defaultLocale: 'en-US',
        query: { page: '1' },
      })
    })

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })
    await browser.forward()
    await browser.locator('#gssp').first().waitFor({ timeout: 10_000 })

    const props2 = JSON.parse(await readText(browser, '#props'))
    expect(props2).toEqual({
      locale: 'nl',
      locales,
      defaultLocale: 'en-US',
      query: { page: '1' },
    })
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  if (!ctx.isDev) {
    test('should not contain backslashes in pages-manifest', async () => {
      const pagesManifestContent = fs.readFileSync(
        join(ctx.buildPagesDir, '../pages-manifest.json'),
        'utf8'
      )
      expect(pagesManifestContent).not.toContain('\\')
      expect(pagesManifestContent).toContain('/')
    })
  }

  test('should resolve href correctly when dynamic route matches locale prefixed', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/nl`)
    await browser.evaluate('window.beforeNav = 1')

    await browser.evaluate(`(function() {
      window.next.router.push('/post-1?a=b')
    })()`)
    await browser.locator('#post').first().waitFor({ timeout: 10_000 })

    const router = JSON.parse(await readText(browser, '#router'))
    expect(router.query).toEqual({ post: 'post-1', a: 'b' })
    expect(router.pathname).toBe('/[post]')
    expect(router.asPath).toBe('/post-1?a=b')
    expect(router.locale).toBe('nl')

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })
    expect(await readText(browser, '#router-locale')).toBe('nl')
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
  })

  test('should use default locale when no locale is in href with locale false', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/nl/locale-false?nextLocale=fr`)

    await browser.evaluate('window.beforeNav = 1')

    if (!ctx.isDev) {
      await browser.evaluate(`(function() {
        document.querySelector('#to-gssp-slug-default').scrollIntoView()
        document.querySelector('#to-gsp-default').scrollIntoView()
      })()`)

      await retry(async () => {
        const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
        hrefs.sort()

        expect(
          hrefs.map((href) =>
            new URL(href).pathname.replace(ctx.basePath, '').replace(/^\/_next\/data\/[^/]+/, '')
          )
        ).toEqual([
          '/en-US/gsp.json',
          '/fr/gsp.json',
          '/fr/gsp/fallback/first.json',
          '/fr/gsp/fallback/hello.json',
        ])
      })
    }

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  if (ctx.isDev) {
    test('should show error for redirect and notFound returned at same time', async () => {
      const html = await renderViaHTTP(
        ctx.appPort,
        `${ctx.basePath}/_next/data/development/en/gsp/fallback/mixed-not-found-redirect.json`
      )

      expect(html).toContain(
        '`redirect` and `notFound` can not both be returned from getStaticProps at the same time. Page: /gsp/fallback/[slug]'
      )
    })
  } else {
    test('should preload all locales data correctly', async ({ browser }) => {
      await ctx.open(browser, `${ctx.basePath}/mixed`)

      await browser.evaluate(`(function() {
        document.querySelector('#to-gsp-en-us').scrollIntoView()
        document.querySelector('#to-gsp-nl-nl').scrollIntoView()
        document.querySelector('#to-gsp-fr').scrollIntoView()
      })()`)

      await retry(async () => {
        const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
        hrefs.sort()

        expect(
          hrefs.map((href) =>
            new URL(href).pathname.replace(ctx.basePath, '').replace(/^\/_next\/data\/[^/]+/, '')
          )
        ).toEqual(['/en-US/gsp.json', '/fr.json', '/fr/gsp.json', '/nl-NL/gsp.json'])
      })
    })
  }

  test('should have correct values for non-prefixed path', async () => {
    for (const paths of [
      ['/links', '/links'],
      ['/another', '/another'],
      ['/gsp/fallback/first', '/gsp/fallback/[slug]'],
      ['/gsp/no-fallback/first', '/gsp/no-fallback/[slug]'],
    ]) {
      const [asPath, pathname] = paths

      const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}${asPath}`, undefined, {
        redirect: 'manual',
        headers: {
          'accept-language': 'fr',
        },
      })

      expect(res.status).toBe(200)
      const $ = cheerio.load(await res.text())
      expect($('html').attr('lang')).toBe('en-US')
      expect($('#router-locale').text()).toBe('en-US')
      expect($('#router-default-locale').text()).toBe('en-US')
      expect(JSON.parse($('#router-locales').text())).toEqual(locales)
      expect($('#router-pathname').text()).toBe(pathname)
      expect($('#router-as-path').text()).toBe(asPath)
    }
  })

  test('should not have hydration mis-match from hash', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en#`)

    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')
    expect(await readText(browser, '#router-locale')).toBe('en')
    expect(await readText(browser, '#router-default-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(await readText(browser, '#router-as-path')).toBe('/')
    expect(await browser.evaluate('window.caughtWarns')).toEqual([])
  })

  if (!ctx.isDev) {
    test('should add i18n config to routes-manifest', async () => {
      const routesManifest = JSON.parse(
        fs.readFileSync(join(ctx.appDir, '.next/routes-manifest.json'), 'utf8')
      )

      expect(routesManifest.i18n).toEqual({
        locales,
        defaultLocale: 'en-US',
        domains: [
          {
            http: true,
            domain: 'example.do',
            defaultLocale: 'do',
            locales: ['do-BE'],
          },
          {
            domain: 'example.com',
            defaultLocale: 'go',
            locales: ['go-BE'],
          },
        ],
      })
    })

    test('should output correct prerender-manifest', async () => {
      const prerenderManifest = JSON.parse(
        fs.readFileSync(join(ctx.appDir, '.next/prerender-manifest.json'), 'utf8')
      )
      const staticRoutes: Record<string, unknown> = {}
      const dynamicRoutes: Record<string, unknown> = {}

      for (const key of Object.keys(prerenderManifest.routes).sort()) {
        const item = prerenderManifest.routes[key]
        staticRoutes[key] = item
      }

      for (const key of Object.keys(prerenderManifest.dynamicRoutes).sort()) {
        const item = prerenderManifest.dynamicRoutes[key]
        item.routeRegex = normalizeRegEx(item.routeRegex)
        item.dataRouteRegex = normalizeRegEx(item.dataRouteRegex)
        dynamicRoutes[key] = item
      }

      await expectInlineSnapshot(
        JSON.stringify(staticRoutes, null, 2)
          .replace(/\\\\/g, '\\')
          .replace(new RegExp(escapeRegex(ctx.buildId), 'g'), 'BUILD_ID'),
        `
       "{
         "/do": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do-BE.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do-BE/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do-BE/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do-BE/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/do-BE/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do-BE/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do-BE/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/do/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/do/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/do/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en-US.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en-US/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en-US/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp/fallback/first": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp/fallback/first.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp/fallback/second": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp/fallback/second.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp/no-fallback/first": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/no-fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp/no-fallback/first.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/gsp/no-fallback/second": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/no-fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/gsp/no-fallback/second.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en-US/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/not-found/blocking-fallback/first": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/not-found/blocking-fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/not-found/blocking-fallback/first.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/not-found/blocking-fallback/second": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/not-found/blocking-fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/not-found/blocking-fallback/second.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/not-found/fallback/first": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/not-found/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/not-found/fallback/first.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en-US/not-found/fallback/second": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/not-found/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en-US/not-found/fallback/second.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/en/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/en/not-found": {
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/en/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr-BE.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr-BE/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr-BE/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr-BE/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/fr-BE/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr-BE/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr-BE/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/fr/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/fr/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/fr/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go-BE.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go-BE/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go-BE/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go-BE/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/go-BE/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go-BE/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go-BE/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/go/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/go/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/go/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-BE.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-BE/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-BE/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-BE/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/nl-BE/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-BE/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-BE/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-NL.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/gsp/no-fallback/second": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/no-fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/gsp/no-fallback/second.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl-NL/not-found": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl-NL/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl/404": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl/404.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl/frank": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl/frank.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl/gsp": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl/gsp.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl/gsp/fallback/always": {
           "routeType": "page",
           "response": "complete",
           "compute": "static",
           "initialRevalidateSeconds": false,
           "srcRoute": "/gsp/fallback/[slug]",
           "dataRoute": "/_next/data/BUILD_ID/nl/gsp/fallback/always.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/nl/not-found": {
           "initialRevalidateSeconds": false,
           "srcRoute": null,
           "dataRoute": "/_next/data/BUILD_ID/nl/not-found.json",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         }
       }"
      `
      )

      await expectInlineSnapshot(
        JSON.stringify(dynamicRoutes, null, 2)
          .replace(/\\\\/g, '\\')
          .replace(new RegExp(escapeRegex(ctx.buildId), 'g'), 'BUILD_ID')
          .replace(new RegExp(escapeRegex(escapeRegex(ctx.buildId)), 'g'), 'BUILD_ID'),
        `
       "{
         "/gsp/fallback/[slug]": {
           "routeRegex": "^\\/gsp\\/fallback\\/([^\\/]+?)(?:\\/)?$",
           "dataRoute": "/_next/data/BUILD_ID/gsp/fallback/[slug].json",
           "fallback": "/gsp/fallback/[slug].html",
           "routeType": "fallback",
           "response": "initial",
           "compute": "static",
           "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/gsp\\/fallback\\/([^\\/]+?)\\.json$",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/gsp/no-fallback/[slug]": {
           "routeRegex": "^\\/gsp\\/no\\-fallback\\/([^\\/]+?)(?:\\/)?$",
           "dataRoute": "/_next/data/BUILD_ID/gsp/no-fallback/[slug].json",
           "fallback": false,
           "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/gsp\\/no\\-fallback\\/([^\\/]+?)\\.json$",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/not-found/blocking-fallback/[slug]": {
           "routeRegex": "^\\/not\\-found\\/blocking\\-fallback\\/([^\\/]+?)(?:\\/)?$",
           "dataRoute": "/_next/data/BUILD_ID/not-found/blocking-fallback/[slug].json",
           "fallback": null,
           "routeType": "page",
           "response": "empty",
           "compute": "blocking",
           "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/not\\-found\\/blocking\\-fallback\\/([^\\/]+?)\\.json$",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         },
         "/not-found/fallback/[slug]": {
           "routeRegex": "^\\/not\\-found\\/fallback\\/([^\\/]+?)(?:\\/)?$",
           "dataRoute": "/_next/data/BUILD_ID/not-found/fallback/[slug].json",
           "fallback": "/not-found/fallback/[slug].html",
           "routeType": "fallback",
           "response": "initial",
           "compute": "static",
           "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/not\\-found\\/fallback\\/([^\\/]+?)\\.json$",
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token"
           ]
         }
       }"
      `
      )
    })
  }

  test('should resolve auto-export dynamic route correctly', async () => {
    for (const locale of nonDomainLocales) {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath}/${locale}/dynamic/first`,
        undefined,
        {
          redirect: 'manual',
        }
      )
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('dynamic page')
    }
  })

  test('should navigate to auto-export dynamic page', async ({ browser }) => {
    for (const locale of nonDomainLocales) {
      await ctx.open(browser, `${ctx.basePath}/${locale}`)
      await browser.evaluate('window.beforeNav = 1')

      await browser.locator('#to-dynamic').first().click()
      await browser.locator('#dynamic').first().waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      expect(await readText(browser, '#router-locale')).toBe(locale)
      expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
      expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ slug: 'first' })
      expect(await readText(browser, '#router-pathname')).toBe('/dynamic/[slug]')
      expect(await readText(browser, '#router-as-path')).toBe('/dynamic/first')
      expect(await browser.evaluate('window.location.pathname')).toBe(
        `${locale === 'en-US' ? `${ctx.basePath}` : `${ctx.basePath}/${locale}`}/dynamic/first`
      )

      await browser.back()
      await browser.locator('#index').first().waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      expect(await readText(browser, '#router-locale')).toBe(locale)
      expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
      expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
      expect(await readText(browser, '#router-pathname')).toBe('/')
      expect(await readText(browser, '#router-as-path')).toBe('/')
    }
  })

  test('should apply trailingSlash redirect correctly', async () => {
    for (const [testPath, path, hostname, query] of [
      ['/first/', '/first', 'localhost', {}],
      ['/en/', '/en', 'localhost', {}],
      ['/en/another/', '/en/another', 'localhost', {}],
      ['/fr/', '/fr', 'localhost', {}],
      ['/fr/another/', '/fr/another', 'localhost', {}],
    ] as const) {
      const res = await fetchViaHTTP(ctx.appPort, testPath, undefined, {
        redirect: 'manual',
      })
      expect(res.status).toBe(308)

      const parsed = new URL(res.headers.get('location')!, res.url)
      expect(parsed.pathname).toBe(path)

      if (hostname === 'localhost') {
        expect([hostname, '127.0.0.1']).toContain(parsed.hostname)
      } else {
        expect(parsed.hostname).toBe(hostname)
      }
      expect(Object.fromEntries(parsed.searchParams.entries())).toEqual(query)
    }
  })

  test('should apply redirects correctly', async () => {
    for (const [path, shouldRedirect, locale, pathname] of [
      ['/en-US/redirect-1', true],
      ['/en/redirect-1', false],
      ['/nl/redirect-2', true],
      ['/fr/redirect-2', false],
      ['/redirect-3', true],
      ['/en/redirect-3', true, '/en'],
      ['/nl-NL/redirect-3', true, '/nl-NL'],
      ['/redirect-4', true, null, '/'],
      ['/nl/redirect-4', true, null, '/nl'],
    ]) {
      const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}${path}`, undefined, {
        redirect: 'manual',
      })

      expect(res.status).toBe(shouldRedirect ? 307 : 200)

      if (shouldRedirect) {
        const parsed = new URL(res.headers.get('location')!, res.url)
        expect(parsed.pathname).toBe(
          `${ctx.basePath}${locale || ''}${pathname || '/somewhere-else'}`
        )
        expect(Object.fromEntries(parsed.searchParams.entries())).toEqual({})
      }
    }
  })

  test('should apply headers correctly', async () => {
    for (const [path, shouldAdd] of [
      ['/en-US/add-header-1', true],
      ['/en/add-header-1', false],
      ['/nl/add-header-2', true],
      ['/fr/add-header-2', false],
      ['/add-header-3', true],
      ['/en/add-header-3', true],
      ['/nl-NL/add-header-3', true],
    ] as const) {
      const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}${path}`, undefined, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(res.headers.get('x-hello')).toBe(shouldAdd ? 'world' : null)
    }
  })

  test('should visit API route directly correctly', async () => {
    for (const locale of locales) {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath || ''}/${locale}/api/hello`,
        undefined,
        {
          redirect: 'manual',
        }
      )

      expect(res.status).toBe(404)
    }

    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || ''}/api/hello`)

    const data = await res.json()
    expect(data).toEqual({
      hello: true,
      query: {},
    })
  })

  test('should visit dynamic API route directly correctly', async () => {
    for (const locale of locales) {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath || ''}/${locale}/api/post/first`,
        undefined,
        {
          redirect: 'manual',
        }
      )

      expect(res.status).toBe(404)
    }

    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || ''}/api/post/first`)

    const data = await res.json()
    expect(data).toEqual({
      post: true,
      query: {
        slug: 'first',
      },
    })
  })

  for (const locale of locales) {
    test(`should rewrite to API route correctly for ${locale} locale`, async () => {
      const res = await fetchViaHTTP(
        ctx.appPort,
        `${ctx.basePath || ''}${locale === 'en-US' ? '' : `/${locale}`}/sitemap.xml`,
        undefined,
        {
          redirect: 'manual',
        }
      )

      expect(res.headers.get('content-type')).toContain('application/json')
      const data = await res.json()
      expect(data).toEqual({
        hello: true,
        query: {},
      })
    })
  }

  test('should apply rewrites correctly', async () => {
    let res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/en-US/rewrite-1`, undefined, {
      redirect: 'manual',
    })

    expect(res.status).toBe(200)

    let html = await res.text()
    let $ = cheerio.load(html)
    expect($('html').attr('lang')).toBe('en-US')
    expect($('#router-locale').text()).toBe('en-US')
    expect($('#router-pathname').text()).toBe('/another')
    expect($('#router-as-path').text()).toBe('/rewrite-1')

    res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/nl/rewrite-2`, undefined, {
      redirect: 'manual',
    })

    expect(res.status).toBe(200)

    html = await res.text()
    $ = cheerio.load(html)
    expect($('html').attr('lang')).toBe('nl')
    expect($('#router-locale').text()).toBe('nl')
    expect($('#router-pathname').text()).toBe('/another')
    expect($('#router-as-path').text()).toBe('/rewrite-2')

    res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/fr/rewrite-3`, undefined, {
      redirect: 'manual',
    })

    expect(res.status).toBe(200)

    html = await res.text()
    $ = cheerio.load(html)
    expect($('html').attr('lang')).toBe('nl')
    expect($('#router-locale').text()).toBe('nl')
    expect($('#router-pathname').text()).toBe('/another')
    expect($('#router-as-path').text()).toBe('/rewrite-3')

    for (const locale of nonDomainLocales) {
      res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}/rewrite-4`, undefined, {
        redirect: 'manual',
      })

      expect(res.status).toBe(200)

      html = await res.text()
      $ = cheerio.load(html)
      expect($('html').attr('lang')).toBe(locale)
      expect($('#router-locale').text()).toBe(locale)
      expect($('#router-pathname').text()).toBe('/another')
      expect($('#router-as-path').text()).toBe('/rewrite-4')

      res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}/rewrite-5`, undefined, {
        redirect: 'manual',
      })

      expect(res.status).toBe(200)

      const json = await res.json()
      expect(json.url).toBe('/')
      expect(json.external).toBe(true)
    }
  })
}

const localeTestGroups = {
  'link-navigation': runLocaleLinkNavigationTests,
  'locale-selection': runLocaleSelectionTests,
  'page-generation': runLocalePageGenerationTests,
  'fallback-404': runLocaleFallback404Tests,
  'blocking-fallback-404': runLocaleBlockingFallback404Tests,
  'page-rendering': runLocalePageRenderingTests,
}

export function runLocaleTests(ctx: I18nContext, group?: keyof typeof localeTestGroups) {
  if (group) {
    localeTestGroups[group](ctx)
    return
  }

  for (const register of Object.values(localeTestGroups)) {
    register(ctx)
  }
}

function runLocaleLinkNavigationTests(ctx: I18nContext) {
  test('should navigate with locale prop correctly', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/links?nextLocale=fr`)
    await addDefaultLocaleCookie(browser)
    await browser.evaluate('window.beforeNav = 1')

    if (!ctx.isDev) {
      await browser.evaluate(`(function() {
        document.querySelector('#to-gsp').scrollIntoView()
        document.querySelector('#to-fallback-first').scrollIntoView()
        document.querySelector('#to-no-fallback-first').scrollIntoView()
      })()`)

      await retry(async () => {
        const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
        hrefs.sort()

        expect(
          hrefs.map((href) =>
            new URL(href).pathname.replace(ctx.basePath, '').replace(/^\/_next\/data\/[^/]+/, '')
          )
        ).toEqual(['/fr/gsp.json', '/fr/gsp/fallback/first.json', '/fr/gsp/fallback/hello.json'])
      })
    }

    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-as-path')).toBe('/links?nextLocale=fr')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'fr' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readAttribute(browser, 'html', 'lang')).toBe('fr')

    let parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/fr/another`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})

    await browser.evaluate('window.history.back()')
    await browser.locator('#links').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-as-path')).toBe('/links?nextLocale=fr')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'fr' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/links`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({
      nextLocale: 'fr',
    })

    await browser.evaluate('window.history.forward()')
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readAttribute(browser, 'html', 'lang')).toBe('fr')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/fr/another`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(await browser.evaluate('window.caughtWarns')).toEqual([])
  })

  test('should navigate with locale prop correctly GSP', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/links?nextLocale=nl`)
    await addDefaultLocaleCookie(browser)
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-as-path')).toBe('/links?nextLocale=nl')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'nl' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    await browser.locator('#to-fallback-first').first().click()
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/gsp/fallback/[slug]')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp/fallback/first')
    expect(await readText(browser, '#router-locale')).toBe('nl')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ slug: 'first' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('nl')

    let parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/nl/gsp/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})

    await browser.evaluate('window.history.back()')
    await browser.locator('#links').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/links')
    expect(await readText(browser, '#router-as-path')).toBe('/links?nextLocale=nl')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'nl' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/links`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({
      nextLocale: 'nl',
    })

    await browser.evaluate('window.history.forward()')
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/gsp/fallback/[slug]')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp/fallback/first')
    expect(await readText(browser, '#router-locale')).toBe('nl')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ slug: 'first' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('nl')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/nl/gsp/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(await browser.evaluate('window.caughtWarns')).toEqual([])
  })

  test('should navigate with locale false correctly', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/locale-false?nextLocale=fr`)
    await addDefaultLocaleCookie(browser)
    await browser.evaluate('window.beforeNav = 1')

    if (!ctx.isDev) {
      await browser.evaluate(`(function() {
        document.querySelector('#to-gsp').scrollIntoView()
        document.querySelector('#to-fallback-first').scrollIntoView()
        document.querySelector('#to-no-fallback-first').scrollIntoView()
      })()`)

      await retry(async () => {
        const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
        hrefs.sort()

        expect(
          hrefs.map((href) =>
            new URL(href).pathname.replace(ctx.basePath, '').replace(/^\/_next\/data\/[^/]+/, '')
          )
        ).toEqual([
          '/en-US/gsp.json',
          '/fr/gsp.json',
          '/fr/gsp/fallback/first.json',
          '/fr/gsp/fallback/hello.json',
        ])
      })
    }

    expect(await readText(browser, '#router-pathname')).toBe('/locale-false')
    expect(await readText(browser, '#router-as-path')).toBe('/locale-false?nextLocale=fr')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'fr' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readAttribute(browser, 'html', 'lang')).toBe('fr')

    let parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/fr/another`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})

    await browser.evaluate('window.history.back()')
    await browser.locator('#links').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/locale-false')
    expect(await readText(browser, '#router-as-path')).toBe('/locale-false?nextLocale=fr')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'fr' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/locale-false`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({
      nextLocale: 'fr',
    })

    await browser.evaluate('window.history.forward()')
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('fr')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readAttribute(browser, 'html', 'lang')).toBe('fr')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/fr/another`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(await browser.evaluate('window.caughtWarns')).toEqual([])
  })

  test('should navigate with locale false correctly GSP', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/locale-false?nextLocale=nl`)
    await addDefaultLocaleCookie(browser)
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, '#router-pathname')).toBe('/locale-false')
    expect(await readText(browser, '#router-as-path')).toBe('/locale-false?nextLocale=nl')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'nl' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    await browser.locator('#to-fallback-first').first().click()
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/gsp/fallback/[slug]')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp/fallback/first')
    expect(await readText(browser, '#router-locale')).toBe('nl')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ slug: 'first' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('nl')

    let parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/nl/gsp/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})

    await browser.evaluate('window.history.back()')
    await browser.locator('#links').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/locale-false')
    expect(await readText(browser, '#router-as-path')).toBe('/locale-false?nextLocale=nl')
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ nextLocale: 'nl' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/locale-false`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({
      nextLocale: 'nl',
    })

    await browser.evaluate('window.history.forward()')
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/gsp/fallback/[slug]')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp/fallback/first')
    expect(await readText(browser, '#router-locale')).toBe('nl')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({ slug: 'first' })
    expect(await readAttribute(browser, 'html', 'lang')).toBe('nl')

    parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/nl/gsp/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(await browser.evaluate('window.caughtWarns')).toEqual([])
  })

  test('should update asPath on the client correctly', async ({ browser }) => {
    for (const check of ['en', 'En']) {
      await ctx.open(browser, `${ctx.basePath}/${check}`)

      expect(await readAttribute(browser, 'html', 'lang')).toBe('en')
      expect(await readText(browser, '#router-locale')).toBe('en')
      expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
      expect(await readText(browser, '#router-as-path')).toBe('/')
      expect(await readText(browser, '#router-pathname')).toBe('/')
    }
  })
}

function runLocaleSelectionTests(ctx: I18nContext) {
  if (!ctx.isDev) {
    test('should handle fallback correctly after generating', async ({ browser }) => {
      await ctx.open(browser, `${ctx.basePath}/en/gsp/fallback/hello-fallback`)

      // wait for the fallback to be generated/stored to ISR cache
      await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

      // now make sure we're serving the previously generated file from the cache
      const html = await renderViaHTTP(
        ctx.appPort,
        `${ctx.basePath}/en/gsp/fallback/hello-fallback`
      )
      const $ = cheerio.load(html)

      expect($('#gsp').text()).toBe('gsp page')
      expect($('#router-locale').text()).toBe('en')
      expect(JSON.parse($('#router-locales').text())).toEqual(locales)
      expect($('#router-pathname').text()).toBe('/gsp/fallback/[slug]')
      expect($('#router-as-path').text()).toBe('/gsp/fallback/hello-fallback')
    })
  }

  test('should use correct default locale for locale domains', async () => {
    // Global fetch derives the Host header from the URL authority and cannot
    // override it, so locale-domain tests use a raw HTTP request.
    const res = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath || '/'}`, {
      headers: {
        host: 'example.do',
      },
    })

    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('html').attr('lang')).toBe('do')
    expect($('#router-locale').text()).toBe('do')
    expect($('#router-as-path').text()).toBe('/')
    expect($('#router-pathname').text()).toBe('/')
    // expect(JSON.parse($('#router-locales').text())).toEqual(['fr','fr-BE'])
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)

    const res2 = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath || '/'}`, {
      headers: {
        host: 'example.com',
      },
    })

    expect(res2.status).toBe(200)

    const html2 = await res2.text()
    const $2 = cheerio.load(html2)

    expect($2('html').attr('lang')).toBe('go')
    expect($2('#router-locale').text()).toBe('go')
    expect($2('#router-as-path').text()).toBe('/')
    expect($2('#router-pathname').text()).toBe('/')
    // expect(JSON.parse($2('#router-locales').text())).toEqual(['nl-BE','fr-BE'])
    expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
  })

  test('should not strip locale prefix for default locale with locale domains', async () => {
    const res = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath}/do`, {
      headers: {
        host: 'example.do',
      },
      redirect: 'manual',
    })

    expect(res.status).toBe(200)

    // const result = new URL(res.headers.get('location'), true)
    // expect(result.pathname).toBe('/')
    // expect(result.query).toEqual({})

    const res2 = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath}/go`, {
      headers: {
        host: 'example.com',
      },
      redirect: 'manual',
    })

    expect(res2.status).toBe(200)

    // const result2 = new URL(res2.headers.get('location'), true)
    // expect(result2.pathname).toBe('/')
    // expect(result2.query).toEqual({})
  })

  // ('should set locale cookie when removing default locale and accept-lang doesnt match', async () => {
  //   const res = await fetchViaHTTP(ctx.appPort, '/en-US', undefined, {
  //     headers: {
  //       'accept-language': 'nl',
  //     },
  //     redirect: 'manual',
  //   })

  //   expect(res.status).toBe(307)

  //   const parsedUrl = new URL(res.headers.get('location'), true)
  //   expect(parsedUrl.pathname).toBe('/')
  //   expect(parsedUrl.query).toEqual({})
  //   expect(res.headers.get('set-cookie')).toContain('NEXT_LOCALE=en-US')
  // })

  test('should not redirect to accept-lang preferred locale with locale cookie', async () => {
    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || '/'}`, undefined, {
      headers: {
        'accept-language': 'nl',
        cookie: 'NEXT_LOCALE=en-US',
      },
      redirect: 'manual',
    })

    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('en-US')
    expect($('#router-pathname').text()).toBe('/')
    expect($('#router-as-path').text()).toBe('/')
  })

  test('should redirect to correct locale domain', async () => {
    const checks = [
      // test domain, locale prefix, redirect result
      // ['example.be', 'nl-BE', 'http://example.be/'],
      ['example.com', 'do', 'http://example.do/'],
      ['example.do', 'go', 'https://example.com/'],
      // ['example.fr', 'fr', 'http://example.fr/'],
    ]

    for (const check of checks) {
      const [domain, locale, location] = check

      const res = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath || '/'}`, {
        headers: {
          host: domain,
          'accept-language': locale,
        },
        redirect: 'manual',
      })

      expect(res.status).toBe(307)
      expect(res.headers.get('location')).toBe(location)
    }
  })

  test.describe('should handle locales with domain', () => {
    const domainItems = [
      {
        // used for testing, this should not be needed in most cases
        // as production domains should always use https
        http: true,
        domain: 'example.do',
        defaultLocale: 'do',
        locales: ['do-BE'],
      },
      {
        domain: 'example.com',
        defaultLocale: 'go',
        locales: ['go-BE'],
      },
    ]

    // For each domain, check that the locale is handled correctly.
    for (const { domain } of domainItems) {
      test.describe(`for domain ${domain}`, () => {
        // For each locale in all the domains, check that the locale is handled
        // correctly.
        for (const locale of domainItems.flatMap((item) => item.locales)) {
          test(`should handle locale ${locale}`, async () => {
            const res = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath || '/'}`, {
              headers: {
                host: domain,
                'accept-language': locale,
              },
              redirect: 'manual',
            })

            const expectedDomainItem = domainItems.find(
              (item) => item.defaultLocale === locale || item.locales.includes(locale)
            )!

            const shouldRedirect =
              expectedDomainItem.domain !== domain || locale !== expectedDomainItem.defaultLocale

            if (shouldRedirect) {
              expect(res.status).toBe(307)
            } else {
              expect(res.status).toBe(200)
            }

            if (shouldRedirect) {
              const parsedUrl = new URL(res.headers.get('location')!)

              const expectedPathname = `/${
                expectedDomainItem.defaultLocale === locale ? '' : locale
              }`
              expect(parsedUrl.pathname).toBe(expectedPathname)
              expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
              expect(parsedUrl.hostname).toBe(expectedDomainItem.domain)
            } else {
              const html = await res.text()
              const $ = cheerio.load(html)

              expect($('html').attr('lang')).toBe(locale)
              expect($('#router-locale').text()).toBe(locale)
              expect(JSON.parse($('#router-locales').text())).toEqual(locales)
              // this will not be the domain's defaultLocale since we don't
              // generate a prerendered version for each locale domain currently
              expect($('#router-default-locale').text()).toBe('en-US')
            }
          })
        }
      })
    }
  })

  test('should provide defaultLocale correctly for locale domain', async () => {
    for (const { host, locale } of [
      { host: 'example.do', locale: 'do' },
      { host: 'example.com', locale: 'go' },
    ]) {
      const res = await fetchViaRawHttp(ctx.appPort, `${ctx.basePath}/gssp`, {
        redirect: 'manual',
        headers: {
          host,
        },
      })

      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)
      expect($('#router-locale').text()).toBe(locale)
      expect($('#router-default-locale').text()).toBe(locale)
      expect(JSON.parse($('#props').text())).toEqual({
        defaultLocale: locale,
        locale,
        locales,
        query: {},
      })
      expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    }
  })
}

function runLocalePageGenerationTests(ctx: I18nContext) {
  test('should generate fallbacks with all locales', async () => {
    for (const locale of nonDomainLocales) {
      const html = await renderViaHTTP(
        ctx.appPort,
        `${ctx.basePath}/${locale}/gsp/fallback/${Math.random()}`
      )
      const $ = cheerio.load(html)
      expect($('html').attr('lang')).toBe(locale)
    }
  })

  test('should generate auto-export page with all locales', async () => {
    for (const locale of nonDomainLocales) {
      const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}`)
      const $ = cheerio.load(html)
      expect($('html').attr('lang')).toBe(locale)
      expect($('#router-locale').text()).toBe(locale)
      expect($('#router-as-path').text()).toBe('/')
      expect($('#router-pathname').text()).toBe('/')
      expect(JSON.parse($('#router-locales').text())).toEqual(locales)

      const html2 = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}/auto-export`)
      const $2 = cheerio.load(html2)
      expect($2('html').attr('lang')).toBe(locale)
      expect($2('#router-locale').text()).toBe(locale)
      expect($2('#router-as-path').text()).toBe('/auto-export')
      expect($2('#router-pathname').text()).toBe('/auto-export')
      expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
    }
  })

  test('should generate non-dynamic GSP page with all locales', async () => {
    for (const locale of nonDomainLocales) {
      const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}/gsp`)
      const $ = cheerio.load(html)
      expect($('html').attr('lang')).toBe(locale)
      expect($('#router-locale').text()).toBe(locale)
      expect($('#router-as-path').text()).toBe('/gsp')
      expect($('#router-pathname').text()).toBe('/gsp')
      expect(JSON.parse($('#router-locales').text())).toEqual(locales)

      // make sure locale is case-insensitive
      const html2 = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/${locale.toUpperCase()}/gsp`)
      const $2 = cheerio.load(html2)
      expect($2('html').attr('lang')).toBe(locale)
      expect($2('#router-locale').text()).toBe(locale)
      expect($2('#router-as-path').text()).toBe('/gsp')
      expect($2('#router-pathname').text()).toBe('/gsp')
      expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
    }
  })

  if (!ctx.isDev) {
    test('should not output GSP pages that returned notFound', async () => {
      const skippedLocales = ['en', 'nl']

      for (const locale of nonDomainLocales) {
        const pagePath = join(ctx.buildPagesDir, locale, 'not-found.html')
        const dataPath = join(ctx.buildPagesDir, locale, 'not-found.json')

        expect(fs.existsSync(pagePath)).toBe(!skippedLocales.includes(locale))
        expect(fs.existsSync(dataPath)).toBe(!skippedLocales.includes(locale))
      }
    })
  }

  test('should 404 for GSP pages that returned notFound', async ({ browser }) => {
    const skippedLocales = ['en', 'nl']

    for (const locale of nonDomainLocales) {
      const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/${locale}/not-found`)
      expect(res.status).toBe(skippedLocales.includes(locale) ? 404 : 200)

      if (skippedLocales.includes(locale)) {
        await ctx.open(browser, `${ctx.basePath}/${locale}/not-found`)
        expect(await readAttribute(browser, 'html', 'lang')).toBe(locale)
        expect(await browser.evaluate<string>('document.documentElement.innerHTML')).toContain(
          'This page could not be found'
        )

        const props = JSON.parse(await readText(browser, '#props'))

        expect(props.is404).toBe(true)
        expect(props.locale).toBe(locale)

        const parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
        expect(parsedUrl.pathname).toBe(`${ctx.basePath}/${locale}/not-found`)
        expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
      }
    }
  })

  test('should transition on client properly for page that starts with locale', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/fr`)
    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/frank')
    })()`)

    await browser.locator('#frank').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-locale')).toBe('fr')
    expect(await readText(browser, '#router-default-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readText(browser, '#router-pathname')).toBe('/frank')
    expect(await readText(browser, '#router-as-path')).toBe('/frank')
    expect(new URL(await browser.evaluate(() => window.location.href)).pathname).toBe(
      `${ctx.basePath}/fr/frank`
    )
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should 404 for GSP that returned notFound on client-transition', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en`)
    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/not-found')
    })()`)

    await browser.locator('h1').first().waitFor({ timeout: 10_000 })

    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')
    expect(await readText(browser, 'html')).toContain('This page could not be found')
    const props = JSON.parse(await readText(browser, '#props'))

    expect(props.is404).toBe(true)
    expect(props.locale).toBe('en')
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })
}

function runLocaleFallback404Tests(ctx: I18nContext) {
  test('should render 404 for fallback page that returned 404 on client transition', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/en`)
    await browser.evaluate(`(function() {
      next.router.push('/not-found/fallback/first')
    })()`)
    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, 'html')).toContain('This page could not be found')
    const props = JSON.parse(await readText(browser, '#props'))

    expect(props.is404).toBe(true)
    expect(props.locale).toBe('en')
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')

    const parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/en/not-found/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    if (ctx.isDev) {
      // make sure page doesn't reload un-necessarily in development
      await setTimeout(10 * 1000)
    }
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should render 404 for fallback page that returned 404', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en/not-found/fallback/first`)
    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, 'html')).toContain('This page could not be found')
    const props = JSON.parse(await readText(browser, '#props'))

    expect(props.is404).toBe(true)
    expect(props.locale).toBe('en')
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')

    const parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/en/not-found/fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    if (ctx.isDev) {
      // make sure page doesn't reload un-necessarily in development
      await setTimeout(10 * 1000)
    }
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })
}

function runLocaleBlockingFallback404Tests(ctx: I18nContext) {
  test('should render 404 for blocking fallback page that returned 404 on client transition', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/en`)
    await browser.evaluate(`(function() {
      next.router.push('/not-found/blocking-fallback/first')
    })()`)
    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, 'html')).toContain('This page could not be found')
    const props = JSON.parse(await readText(browser, '#props'))

    expect(props.is404).toBe(true)
    expect(props.locale).toBe('en')
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')

    const parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/en/not-found/blocking-fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    if (ctx.isDev) {
      // make sure page doesn't reload un-necessarily in development
      await setTimeout(10 * 1000)
    }
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should render 404 for blocking fallback page that returned 404', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en/not-found/blocking-fallback/first`)
    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    await browser.evaluate('window.beforeNav = 1')

    expect(await readText(browser, 'html')).toContain('This page could not be found')
    const props = JSON.parse(await readText(browser, '#props'))

    expect(props.is404).toBe(true)
    expect(props.locale).toBe('en')
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')

    const parsedUrl = new URL(await browser.evaluate<string>('window.location.href'))
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/en/not-found/blocking-fallback/first`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    if (ctx.isDev) {
      // make sure page doesn't reload un-necessarily in development
      await setTimeout(10 * 1000)
    }
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })
}

function runLocalePageRenderingTests(ctx: I18nContext) {
  test('should not remove locale prefix for default locale', async () => {
    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/en-US`, undefined, {
      redirect: 'manual',
      headers: {
        'Accept-Language': 'en-US;q=0.9',
      },
    })

    expect(res.status).toBe(200)

    // const parsedUrl = new URL(res.headers.get('location'), true)

    // expect(parsedUrl.pathname).toBe('/')
    // expect(parsedUrl.query).toEqual({})

    // make sure locale is case-insensitive
    const res2 = await fetchViaHTTP(ctx.appPort, `${ctx.basePath}/eN-Us`, undefined, {
      redirect: 'manual',
      headers: {
        'Accept-Language': 'en-US;q=0.9',
      },
    })

    expect(res2.status).toBe(200)

    // const parsedUrl2 = new URL(res.headers.get('location'), true)

    // expect(parsedUrl2.pathname).toBe('/')
    // expect(parsedUrl2.query).toEqual({})
  })

  test('should load getStaticProps page correctly SSR (default locale no prefix)', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/gsp`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('en-US')
  })

  test('should load getStaticProps fallback prerender page correctly SSR (default locale no prefix)', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/gsp/fallback/first`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      params: {
        slug: 'first',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse($('#router-query').text())).toEqual({
      slug: 'first',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('en-US')
  })

  test('should load getStaticProps fallback non-prerender page correctly (default locale no prefix', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/gsp/fallback/another`)

    await browser.locator('#props').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en-US',
      locales,
      params: {
        slug: 'another',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({
      slug: 'another',
    })
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
  })

  test('should redirect to locale prefixed route for /', async () => {
    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || '/'}`, undefined, {
      redirect: 'manual',
      headers: {
        'Accept-Language': 'nl-NL,nl;q=0.9,en-US;q=0.8,en;q=0.7',
      },
    })
    expect(res.status).toBe(307)

    const parsedUrl = new URL(res.headers.get('location')!, res.url)
    expect(parsedUrl.pathname).toBe(`${ctx.basePath}/nl-NL`)
    expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})

    const res2 = await fetchViaHTTP(
      ctx.appPort,
      '/',
      { hello: 'world' },
      {
        redirect: 'manual',
        headers: {
          'Accept-Language': 'en;q=0.9',
        },
      }
    )
    expect(res2.status).toBe(307)

    const parsedUrl2 = new URL(res2.headers.get('location')!, res2.url)
    expect(parsedUrl2.pathname).toBe(`${ctx.basePath}/en`)
    expect(Object.fromEntries(parsedUrl2.searchParams.entries())).toEqual({
      hello: 'world',
    })
  })

  test('should use default locale for / without accept-language', async () => {
    const res = await fetchViaHTTP(ctx.appPort, `${ctx.basePath || '/'}`, undefined, {
      redirect: 'manual',
    })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($('#router-query').text())).toEqual({})
    expect($('#router-pathname').text()).toBe('/')
    expect($('#router-as-path').text()).toBe('/')

    const res2 = await fetchViaHTTP(
      ctx.appPort,
      `${ctx.basePath || '/'}`,
      { hello: 'world' },
      {
        redirect: 'manual',
      }
    )
    expect(res2.status).toBe(200)

    const html2 = await res2.text()
    const $2 = cheerio.load(html2)

    expect($2('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
    // page is auto-export so query isn't hydrated until client
    expect(JSON.parse($2('#router-query').text())).toEqual({})
    expect($2('#router-pathname').text()).toBe('/')
    // expect($2('#router-as-path').text()).toBe('/')
  })

  test('should load getStaticProps page correctly SSR', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/en-US/gsp`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('en-US')
  })

  test('should load getStaticProps fallback prerender page correctly SSR', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/en-US/gsp/fallback/first`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      params: {
        slug: 'first',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse($('#router-query').text())).toEqual({
      slug: 'first',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('en-US')
  })

  test('should load getStaticProps fallback non-prerender page correctly', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en/gsp/fallback/another`)

    await browser.locator('#props').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en',
      locales,
      params: {
        slug: 'another',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({
      slug: 'another',
    })
    expect(await readText(browser, '#router-locale')).toBe('en')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)

    expect(await readAttribute(browser, 'html', 'lang')).toBe('en')
  })

  test('should load getServerSideProps page correctly SSR (default locale no prefix)', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/gssp`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      query: {},
      defaultLocale: 'en-US',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($('#router-query').text())).toEqual({})
    expect($('html').attr('lang')).toBe('en-US')
  })

  test('should navigate client side for default locale with no prefix', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath || '/'}`)
    await addDefaultLocaleCookie(browser)

    const checkIndexValues = async () => {
      expect(await readText(browser, '#router-locale')).toBe('en-US')
      expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
      expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
      expect(await readText(browser, '#router-pathname')).toBe('/')
      expect(await readText(browser, '#router-as-path')).toBe('/')
      expect(new URL(await browser.evaluate(() => window.location.href)).pathname).toBe(
        `${ctx.basePath || '/'}`
      )
    }

    await checkIndexValues()

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(new URL(await browser.evaluate(() => window.location.href)).pathname).toBe(
      `${ctx.basePath}/another`
    )

    await browser.locator('#to-index').first().click()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })

    await checkIndexValues()

    await browser.locator('#to-gsp').first().click()
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await readText(browser, '#router-pathname')).toBe('/gsp')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp')
    expect(new URL(await browser.evaluate(() => window.location.href)).pathname).toBe(
      `${ctx.basePath}/gsp`
    )

    await browser.locator('#to-index').first().click()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })

    await checkIndexValues()

    await browser.clearCookies()
  })

  test('should load getStaticProps fallback non-prerender page another locale correctly', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/nl-NL/gsp/fallback/another`)

    await browser.locator('#props').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'nl-NL',
      locales,
      params: {
        slug: 'another',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({
      slug: 'another',
    })
    expect(await readText(browser, '#router-locale')).toBe('nl-NL')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
  })

  test('should load getStaticProps non-fallback correctly', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en-US/gsp/no-fallback/first`)

    await browser.locator('#props').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en-US',
      locales,
      params: {
        slug: 'first',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({
      slug: 'first',
    })
    expect(await readText(browser, '#router-locale')).toBe('en-US')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(await readAttribute(browser, 'html', 'lang')).toBe('en-US')
  })

  test('should load getStaticProps non-fallback correctly another locale', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/nl-NL/gsp/no-fallback/second`)

    await browser.locator('#props').first().waitFor({ timeout: 10_000 })

    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'nl-NL',
      locales,
      params: {
        slug: 'second',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({
      slug: 'second',
    })
    expect(await readText(browser, '#router-locale')).toBe('nl-NL')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(await readAttribute(browser, 'html', 'lang')).toBe('nl-NL')
  })

  test('should load getStaticProps non-fallback correctly another locale via cookie', async () => {
    const html = await renderViaHTTP(
      ctx.appPort,
      `${ctx.basePath}/nl-NL/gsp/no-fallback/second`,
      {},
      {
        headers: {
          cookie: 'NEXT_LOCALE=nl-NL',
        },
      }
    )
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'nl-NL',
      locales,
      params: {
        slug: 'second',
      },
      defaultLocale: 'en-US',
    })
    expect(JSON.parse($('#router-query').text())).toEqual({
      slug: 'second',
    })
    expect($('#router-locale').text()).toBe('nl-NL')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect($('html').attr('lang')).toBe('nl-NL')
  })

  test('should load getServerSideProps page correctly SSR', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/en-US/gssp`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      query: {},
      defaultLocale: 'en-US',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($('#router-query').text())).toEqual({})
    expect($('html').attr('lang')).toBe('en-US')

    const html2 = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/nl-NL/gssp`)
    const $2 = cheerio.load(html2)

    expect(JSON.parse($2('#props').text())).toEqual({
      locale: 'nl-NL',
      locales,
      query: {},
      defaultLocale: 'en-US',
    })
    expect($2('#router-locale').text()).toBe('nl-NL')
    expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($2('#router-query').text())).toEqual({})
    expect($2('html').attr('lang')).toBe('nl-NL')
  })

  test('should load dynamic getServerSideProps page correctly SSR', async () => {
    const html = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/en-US/gssp/first`)
    const $ = cheerio.load(html)

    expect(JSON.parse($('#props').text())).toEqual({
      locale: 'en-US',
      locales,
      params: {
        slug: 'first',
      },
      defaultLocale: 'en-US',
    })
    expect($('#router-locale').text()).toBe('en-US')
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($('#router-query').text())).toEqual({ slug: 'first' })
    expect($('html').attr('lang')).toBe('en-US')

    const html2 = await renderViaHTTP(ctx.appPort, `${ctx.basePath}/nl-NL/gssp/first`)
    const $2 = cheerio.load(html2)

    expect(JSON.parse($2('#props').text())).toEqual({
      locale: 'nl-NL',
      locales,
      params: {
        slug: 'first',
      },
      defaultLocale: 'en-US',
    })
    expect($2('#router-locale').text()).toBe('nl-NL')
    expect(JSON.parse($2('#router-locales').text())).toEqual(locales)
    expect(JSON.parse($2('#router-query').text())).toEqual({ slug: 'first' })
    expect($2('html').attr('lang')).toBe('nl-NL')
  })

  test('should navigate to another page and back correctly with locale', async ({ browser }) => {
    await ctx.open(browser, `${ctx.basePath}/en`)

    await browser.evaluate('window.beforeNav = "hi"')

    await browser.locator('#to-another').first().click()
    await browser.locator('#another').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/another')
    expect(await readText(browser, '#router-as-path')).toBe('/another')
    expect(await readText(browser, '#router-locale')).toBe('en')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en',
      locales,
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(await readText(browser, '#router-as-path')).toBe('/')
  })

  test('should navigate to getStaticProps page and back correctly with locale', async ({
    browser,
  }) => {
    await ctx.open(browser, `${ctx.basePath}/en`)

    await browser.evaluate('window.beforeNav = "hi"')

    await browser.locator('#to-gsp').first().click()
    await browser.locator('#gsp').first().waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#router-pathname')).toBe('/gsp')
    expect(await readText(browser, '#router-as-path')).toBe('/gsp')
    expect(await readText(browser, '#router-locale')).toBe('en')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      locale: 'en',
      locales,
      defaultLocale: 'en-US',
    })
    expect(JSON.parse(await readText(browser, '#router-query'))).toEqual({})
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')

    await browser.back()
    await browser.locator('#index').first().waitFor({ timeout: 10_000 })
    expect(await browser.evaluate('window.beforeNav')).toBe('hi')
    expect(await readText(browser, '#router-pathname')).toBe('/')
    expect(await readText(browser, '#router-as-path')).toBe('/')
  })
}
