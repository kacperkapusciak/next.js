import fs from 'node:fs/promises'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import type cheerio from 'cheerio'
import { expect } from 'e2e'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { render$, retry } from '../../element-reads.util.ts'
import { check, click, readText, visible } from '../browser-steps.util.ts'

// Ports `test/e2e/app-dir/metadata-test-suite.ts`.

const isNextStart = process.env.NEXT_TEST_MODE === 'start'
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isRspack = Boolean(process.env.NEXT_RSPACK)

// Webpack: /favicon.ico?<hash>
// Turbopack: /favicon.ico?favicon.<hash>.ico
const FAVICON_REGEX = /\/favicon.ico\?\w+/

const render = async (next: NextApp, pathname: string) => (await fetch(next.url + pathname)).text()

const documentTitle = (browser: Browser) => browser.evaluate(() => document.title)

async function getTitle(browser: Browser) {
  const title = browser.locator('title').first()
  await title.waitFor({ state: 'attached', timeout: 5_000 })
  return title.textContent()
}

/** `createDomMatcher()`, without Jest's `expect`. */
const createDomMatcher =
  (browser: Browser) =>
  async (tag: string, query: string, expected: Record<string, string | null>) => {
    const props = await browser.evaluate(
      ({ selector, keys }: { selector: string; keys: string[] }) => {
        const element = document.querySelector(selector)
        const attributes: Record<string, string | null> = {}
        if (element) for (const key of keys) attributes[key] = element.getAttribute(key)
        return attributes
      },
      { selector: `${tag}[${query}]`, keys: Object.keys(expected) }
    )
    expect(props).toEqual(expected)
  }

/** `createMultiHtmlMatcher()`, without Jest's `expect`. */
const createMultiHtmlMatcher =
  ($: ReturnType<typeof cheerio.load>) =>
  (tag: string, queryKey: string, attribute: string, expected: Record<string, unknown>) => {
    const actual: Record<string, unknown> = {}
    for (const key of Object.keys(expected)) {
      const elements = $(`${tag}[${queryKey}="${key}"]`)
      actual[key] =
        elements.length > 1
          ? elements.toArray().map((element) => $(element).attr(attribute))
          : elements.attr(attribute)
    }
    expect(actual).toEqual(expected)
  }

async function checkMeta(
  browser: Browser,
  queryValue: string,
  expected: unknown,
  queryKey: string,
  tag = 'meta',
  attribute = 'content'
) {
  const values = await browser.evaluate(
    ({ selector, attribute }: { selector: string; attribute: string }) =>
      [...document.querySelectorAll(selector)].map((element) => element.getAttribute(attribute)),
    { selector: `${tag}[${queryKey}="${queryValue}"]`, attribute }
  )
  if (Array.isArray(expected)) {
    expect(values).toEqual(expected)
  } else if (expected === undefined) {
    expect(values).not.toContain(undefined)
  } else {
    expect(values).toContain(expected)
  }
}

/** `createMultiDomMatcher()`, without Jest's `expect`. */
const createMultiDomMatcher =
  (browser: Browser) =>
  async (tag: string, queryKey: string, attribute: string, expected: Record<string, unknown>) => {
    for (const key of Object.keys(expected)) {
      await checkMeta(browser, key, expected[key], queryKey, tag, attribute)
    }
  }

const checkMetaNameContentPair = (browser: Browser, name: string, content: string) =>
  checkMeta(browser, name, content, 'name')

const checkLink = (browser: Browser, rel: string, content: unknown) =>
  checkMeta(browser, rel, content, 'rel', 'link', 'href')

export function registerMetadataTests(source: string, group?: 'social' | 'routes') {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (group === 'social') return runSocialTests(next)
  if (group === 'routes') return runRouteTests(next)

  runBasicTests(next)
  // Only Webpack dev has separate social and route test files.
  if (!isNextDev || isTurbopack || isRspack) {
    runSocialTests(next)
    runRouteTests(next)
  }
}

function runBasicTests(next: NextApp) {
  test.describe('basic', () => {
    test('should support title and description', async ({ browser }) => {
      await openPage(browser, next, '/title')
      expect(await documentTitle(browser)).toBe('this is the page title')
      await checkMetaNameContentPair(browser, 'description', 'this is the layout description')
    })

    test('should support title template', async ({ browser }) => {
      await openPage(browser, next, '/title-template')
      // Use the parent layout (root layout) instead of app/title-template/layout.tsx
      expect(await documentTitle(browser)).toBe('Page')
    })

    test('should support stashed title in one layer of page and layout', async ({ browser }) => {
      await openPage(browser, next, '/title-template/extra')
      // Use the parent layout (app/title-template/layout.tsx) instead of app/title-template/extra/layout.tsx
      expect(await documentTitle(browser)).toBe('Extra Page | Layout')
    })

    test('should use parent layout title when no title is defined in page', async ({ browser }) => {
      await openPage(browser, next, '/title-template/use-layout-title')
      expect(await documentTitle(browser)).toBe('title template layout default')
    })

    test('should support stashed title in two layers of page and layout', async () => {
      const $inner = await render$(next, '/title-template/extra/inner')
      expect($inner('title').text()).toBe('Inner Page | Extra Layout')

      const $deep = await render$(next, '/title-template/extra/inner/deep')
      expect($deep('title').text()).toBe('extra layout default | Layout')
    })

    test('should support other basic tags', async ({ browser }) => {
      await openPage(browser, next, '/basic')
      const matchDom = createDomMatcher(browser)
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        generator: 'next.js',
        'application-name': 'test',
        referrer: 'origin-when-cross-origin',
        keywords: 'next.js,react,javascript',
        author: ['huozhi', 'tree'],
        'color-scheme': 'dark',
        viewport:
          'width=device-width, initial-scale=1, maximum-scale=1, interactive-widget=resizes-visual',
        creator: 'shu',
        publisher: 'vercel',
        robots: 'index, follow',
        'format-detection': 'telephone=no, address=no, email=no',
      })

      await matchMultiDom('link', 'rel', 'href', {
        manifest: '/api/manifest',
        author: 'https://tree.com',
        preconnect: '/preconnect-url',
        preload: '/api/preload',
        'dns-prefetch': '/dns-prefetch-url',
        prev: '/basic?page=1',
        next: '/basic?page=3',
      })

      // Manifest link should have crossOrigin attribute
      await matchDom('link', 'rel="manifest"', {
        href: '/api/manifest',
        crossOrigin: isNextDeploy ? 'use-credentials' : null,
      })

      await matchDom('meta', 'name="theme-color"', {
        media: '(prefers-color-scheme: dark)',
        content: 'cyan',
      })
    })

    test('should support other basic tags (edge)', async ({ browser }) => {
      await openPage(browser, next, '/basic-edge')
      const matchMultiDom = createMultiDomMatcher(browser)
      const matchDom = createDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        generator: 'next.js',
        'application-name': 'test',
        referrer: 'origin-when-cross-origin',
        keywords: 'next.js,react,javascript',
        author: ['huozhi', 'tree'],
        robots: 'index, follow',
        'format-detection': 'telephone=no, address=no, email=no',
      })

      await matchMultiDom('link', 'rel', 'href', {
        manifest: '/api/manifest',
        author: 'https://tree.com',
        preconnect: '/preconnect-url',
        preload: '/api/preload',
        'dns-prefetch': '/dns-prefetch-url',
        prev: '/basic?page=1',
        next: '/basic?page=3',
      })

      // Manifest link should have crossOrigin attribute
      await matchDom('link', 'rel="manifest"', {
        href: '/api/manifest',
        crossOrigin: isNextDeploy ? 'use-credentials' : null,
      })
    })

    test('should support apple related tags `itunes` and `appWebApp`', async ({ browser }) => {
      await openPage(browser, next, '/apple')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        'apple-itunes-app': 'app-id=myAppStoreID, app-argument=myAppArgument',
        'mobile-web-app-capable': 'yes',
        'apple-mobile-web-app-title': 'Apple Web App',
        'apple-mobile-web-app-status-bar-style': 'black-translucent',
      })

      const matchDom = createDomMatcher(browser)

      await matchDom('link', 'href="/assets/startup/apple-touch-startup-image-768x1004.png"', {
        rel: 'apple-touch-startup-image',
        media: null,
      })

      await matchDom('link', 'href="/assets/startup/apple-touch-startup-image-1536x2008.png"', {
        rel: 'apple-touch-startup-image',
        media: '(device-width: 768px) and (device-height: 1024px)',
      })
    })

    test('should support socials related tags like facebook and pinterest', async ({ browser }) => {
      await openPage(browser, next, '/socials')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'property', 'content', {
        'fb:app_id': '12345678',
        'fb:admins': ['120', '122', '124'],
        'pinterest-rich-pin': 'true',
      })
    })

    test('should support alternate tags', async ({ browser }) => {
      await openPage(browser, next, '/alternates')
      const matchDom = createDomMatcher(browser)

      await matchDom('link', 'rel="canonical"', {
        href: 'https://example.com/alternates',
        title: 'Canonical page',
      })
      await matchDom('link', 'title="js title"', {
        type: 'application/rss+xml',
        href: 'https://example.com/blog/js.rss',
      })
      await matchDom('link', 'title="rss"', {
        type: 'application/rss+xml',
        href: 'https://example.com/blog.rss',
      })
      await matchDom('link', 'hreflang="en-US"', {
        rel: 'alternate',
        href: 'https://example.com/alternates/en-US',
      })
      await matchDom('link', 'hreflang="de-DE"', {
        rel: 'alternate',
        href: 'https://example.com/alternates/de-DE',
      })
      await matchDom('link', 'media="only screen and (max-width: 600px)"', {
        rel: 'alternate',
        href: 'https://example.com/mobile',
      })
    })

    test('should relative canonical url', async ({ browser }) => {
      await openPage(browser, next, '/alternates/child')
      const matchDom = createDomMatcher(browser)
      await matchDom('link', 'rel="canonical"', {
        href: 'https://example.com/alternates/child',
      })
      await matchDom('link', 'hreflang="en-US"', {
        rel: 'alternate',
        href: 'https://example.com/alternates/child/en-US',
      })
      await matchDom('link', 'hreflang="de-DE"', {
        rel: 'alternate',
        href: 'https://example.com/alternates/child/de-DE',
      })

      await openPage(browser, next, '/alternates/child/123')
      await matchDom('link', 'rel="canonical"', {
        href: 'https://example.com/alternates/child/123',
      })
    })

    test('should not contain query in canonical url after client navigation', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await visible(browser, 'p#index', 10_000)
      await browser.evaluate(() => {
        ;(window as any).next.router.push('/alternates')
        return null
      })

      const matchDom = createDomMatcher(browser)
      // Dynamic metadata streams in async
      await retry(async () => {
        await matchDom('link', 'rel="canonical"', {
          href: 'https://example.com/alternates',
        })
        await matchDom('link', 'title="js title"', {
          type: 'application/rss+xml',
          href: 'https://example.com/blog/js.rss',
        })
      })
    })

    test('should support robots tags', async () => {
      const $ = await render$(next, '/robots')
      const matchMultiDom = createMultiHtmlMatcher($)
      matchMultiDom('meta', 'name', 'content', {
        robots: 'noindex, follow, nocache',
        googlebot:
          'index, nofollow, noimageindex, max-video-preview:standard, max-image-preview:-1, max-snippet:-1',
      })
    })

    test('should support verification tags', async () => {
      const $ = await render$(next, '/verification')
      const matchMultiDom = createMultiHtmlMatcher($)
      matchMultiDom('meta', 'name', 'content', {
        'google-site-verification': 'google',
        y_key: 'yahoo',
        'yandex-verification': 'yandex',
        me: ['my-email', 'my-link'],
      })
      expect($('meta[name="me"]').length).toBe(2)
    })

    test('should support appLinks tags', async ({ browser }) => {
      await openPage(browser, next, '/app-links')
      const matchMultiDom = createMultiDomMatcher(browser)
      await matchMultiDom('meta', 'property', 'content', {
        'al:ios:url': 'https://example.com/ios',
        'al:ios:app_store_id': 'app_store_id',
        'al:android:package': 'com.example.android/package',
        'al:android:app_name': 'app_name_android',
        'al:web:should_fallback': 'true',
      })
    })

    test('should apply metadata when navigating client-side', async ({ browser }) => {
      await openPage(browser, next, '/')

      expect(await getTitle(browser)).toBe('index page')
      await click(browser, '#to-basic')
      await visible(browser, '#basic', 10_000)

      await retry(async () => {
        await checkMetaNameContentPair(browser, 'referrer', 'origin-when-cross-origin')
      })

      await browser.back()
      await visible(browser, '#index', 10_000)
      expect(await getTitle(browser)).toBe('index page')
      await click(browser, '#to-title')
      await visible(browser, '#title', 10_000)

      await retry(async () => {
        expect(await getTitle(browser)).toBe('this is the page title')
      })
    })

    test('should support generateMetadata dynamic props', async ({ browser }) => {
      await openPage(browser, next, '/dynamic/slug')
      expect(await getTitle(browser)).toBe('params - slug')

      await checkMetaNameContentPair(browser, 'keywords', 'parent,child')

      await openPage(browser, next, '/dynamic/blog?q=xxx')
      await check(() => readText(browser, 'p'), /params - blog query - xxx/)
    })

    test('should handle metadataBase for urls resolved as only URL type', async () => {
      // including few urls in opengraph and alternates
      const url$ = await render$(next, '/metadata-base/url')

      // compose with metadataBase
      expect(url$('link[rel="canonical"]').attr('href')).toBe('https://bar.example/url/subpath')

      // override metadataBase
      const urlInstance$ = await render$(next, '/metadata-base/url-instance')
      expect(urlInstance$('meta[property="og:url"]').attr('content')).toBe(
        'https://outerspace.com/huozhi.png'
      )
    })

    test('should handle metadataBase as url string', async () => {
      const url$ = await render$(next, '/metadata-base/url-string')

      expect(url$('link[rel="canonical"]').attr('href')).toBe(
        'https://example.com/case/metadata-base/url-string'
      )
    })
  })
}

function runSocialTests(next: NextApp) {
  test.describe('opengraph', () => {
    test('should render a scalar music album song descriptor', async () => {
      const $ = await render$(next, '/opengraph/music-album')

      expect($('meta[property="og:type"]').attr('content')).toBe('music.album')
      expect(
        $('meta[property="music:song"]')
          .map((_, tag) => $(tag).attr('content'))
          .get()
      ).toEqual(['https://example.com/song'])
      expect($('meta[property="music:song:disc"]').attr('content')).toBe('1')
      expect($('meta[property="music:song:track"]').attr('content')).toBe('2')
      expect($('meta[property="music:musician"]').attr('content')).toBe(
        'https://example.com/musician'
      )
    })

    test('should render scalar music playlist songs and creators', async () => {
      const $ = await render$(next, '/opengraph/music-playlist')

      expect($('meta[property="og:type"]').attr('content')).toBe('music.playlist')
      for (const property of ['song', 'creator']) {
        expect(
          $(`meta[property="music:${property}"]`)
            .map((_, tag) => $(tag).attr('content'))
            .get()
        ).toEqual([`https://example.com/${property}`])
      }
    })

    test('should support opengraph tags', async ({ browser }) => {
      await openPage(browser, next, '/opengraph')
      const matchMultiDom = createMultiDomMatcher(browser)
      await matchMultiDom('meta', 'property', 'content', {
        'og:title': 'My custom title',
        'og:description': 'My custom description',
        'og:url': 'https://example.com',
        'og:site_name': 'My custom site name',
        'og:locale': 'en-US',
        'og:type': 'website',
        'og:image': ['https://example.com/image.png', 'https://example.com/image2.png'],
        'og:image:width': ['800', '1800'],
        'og:image:height': ['600', '1600'],
        'og:image:alt': 'My custom alt',
        'og:video': 'https://example.com/video.mp4',
        'og:video:width': '800',
        'og:video:height': '450',
        'og:audio': 'https://example.com/audio.mp3',
      })

      await matchMultiDom('meta', 'name', 'content', {
        'twitter:card': 'summary_large_image',
        'twitter:title': 'My custom title',
        'twitter:description': 'My custom description',
        'twitter:image': ['https://example.com/image.png', 'https://example.com/image2.png'],
        'twitter:image:width': ['800', '1800'],
        'twitter:image:height': ['600', '1600'],
        'twitter:image:alt': 'My custom alt',
      })
    })

    test('should support opengraph with article type', async ({ browser }) => {
      await openPage(browser, next, '/opengraph/article')
      const matchMultiDom = createMultiDomMatcher(browser)
      await matchMultiDom('meta', 'property', 'content', {
        'og:title': 'My custom title | Layout open graph title',
        'og:description': 'My custom description',
        'og:type': 'article',
        'og:image': 'https://example.com/og-image.jpg',
        'og:email': 'author@vercel.com',
        'og:phone_number': '1234567890',
        'og:fax_number': '1234567890',
        'article:published_time': '2023-01-01T00:00:00.000Z',
        'article:author': ['author1', 'author2', 'author3'],
      })
    })

    test('should pick up opengraph-image and twitter-image as static metadata files', async () => {
      const $ = await render$(next, '/opengraph/static')

      const match = createMultiHtmlMatcher($)
      match('meta', 'property', 'content', {
        'og:image:width': '114',
        'og:image:height': '114',
        'og:image:type': 'image/png',
        'og:image:alt': 'A alt txt for og',
        'og:image': isNextDev
          ? expect.stringMatching(/http:\/\/localhost:\d+\/opengraph\/static\/opengraph-image/)
          : expect.stringMatching(
              new RegExp(
                `https:\\/\\/(${
                  isNextDeploy ? '[^/]+' : 'example\\.com'
                })\\/opengraph\\/static\\/opengraph-image`
              )
            ),
      })

      match('meta', 'name', 'content', {
        'twitter:image': isNextDev
          ? expect.stringMatching(/http:\/\/localhost:\d+\/opengraph\/static\/twitter-image/)
          : expect.stringMatching(
              new RegExp(
                `https:\\/\\/(${
                  isNextDeploy ? '[^/]+' : 'example\\.com'
                })\\/opengraph\\/static\\/twitter-image`
              )
            ),
        'twitter:image:alt': 'A alt txt for twitter',
        'twitter:card': 'summary_large_image',
      })

      // favicon shouldn't be overridden
      expect($('link[rel="icon"]').attr('href')).toMatch(FAVICON_REGEX)
    })

    test('should override file based images when opengraph-image and twitter-image specify images property', async () => {
      const $ = await render$(next, '/opengraph/static/override')

      const match = createMultiHtmlMatcher($)
      match('meta', 'property', 'content', {
        'og:title': 'no-og-image',
        'og:image': undefined,
      })

      match('meta', 'name', 'content', {
        'twitter:image': undefined,
        'twitter:title': 'no-tw-image',
      })

      // icon should be overridden and contain favicon.ico
      const [favicon, ...icons] = $('link[rel="icon"]')
        .toArray()
        .map((i) => $(i).attr('href'))

      expect(favicon).toMatch(FAVICON_REGEX)
      expect(icons).toEqual(['https://custom-icon-1.png'])
    })

    test('metadataBase should override fallback base for resolving OG images', async ({
      browser,
    }) => {
      await openPage(browser, next, '/metadata-base/opengraph')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'property', 'content', {
        'og:image': 'https://acme.com/og-image.png',
      })
    })
  })

  test.describe('icons', () => {
    test('should support basic object icons field', async ({ browser }) => {
      await openPage(browser, next, '/icons')

      await checkLink(browser, 'shortcut icon', '/shortcut-icon.png')
      await checkLink(browser, 'icon', '/icon.png')
      await checkLink(browser, 'apple-touch-icon', '/apple-icon.png')
      await checkLink(browser, 'other-touch-icon', '/other-touch-icon.png')
    })

    test('should support basic string icons field', async ({ browser }) => {
      await openPage(browser, next, '/icons/string')
      await checkLink(browser, 'icon', '/icon.png')
    })

    test('should support basic complex descriptor icons field', async ({ browser }) => {
      await openPage(browser, next, '/icons/descriptor')
      const matchDom = createDomMatcher(browser)

      await checkLink(browser, 'shortcut icon', '/shortcut-icon.png')
      await checkLink(browser, 'icon', [
        expect.stringMatching(FAVICON_REGEX),
        '/icon.png',
        'https://example.com/icon.png',
      ])
      await checkLink(browser, 'apple-touch-icon', [
        '/icon2.png',
        '/apple-icon.png',
        '/apple-icon-x3.png',
      ])

      await checkLink(browser, 'other-touch-icon', '/other-touch-icon.png')

      await matchDom('link', 'href="/apple-icon-x3.png"', {
        sizes: '180x180',
        type: 'image/png',
      })
    })

    test('should merge icons from layout if no static icons files are specified', async ({
      browser,
    }) => {
      await openPage(browser, next, '/icons/descriptor/from-layout')
      const matchDom = createDomMatcher(browser)

      await matchDom('link', 'href="favicon-light.png"', {
        media: '(prefers-color-scheme: light)',
      })
      await matchDom('link', 'href="favicon-dark.png"', {
        media: '(prefers-color-scheme: dark)',
      })
    })

    test('should not hoist meta[itemProp] to head', async () => {
      const $ = await render$(next, '/')
      expect($('head meta[itemProp]').length).toBe(0)
      expect($('header meta[itemProp]').length).toBe(1)
    })

    test('should support root level of favicon.ico', async () => {
      let $ = await render$(next, '/')
      const favIcon = $('link[rel="icon"]')
      expect(favIcon.attr('href')).toMatch(FAVICON_REGEX)
      expect(favIcon.attr('type')).toBe('image/x-icon')
      // Turbopack renders / emits image differently
      expect(['16x16', '48x48']).toContain(favIcon.attr('sizes'))

      const iconSvg = $('link[rel="icon"][type="image/svg+xml"]')
      expect(iconSvg.attr('href')).toContain('/icon.svg?')
      // Turbopack renders / emits image differently
      expect(['any', '48x48']).toContain(iconSvg.attr('sizes'))

      $ = await render$(next, '/basic')
      const icon = $('link[rel="icon"]')
      expect(icon.attr('href')).toMatch(FAVICON_REGEX)
      expect(['16x16', '48x48']).toContain(favIcon.attr('sizes'))

      if (!isNextDeploy) {
        const faviconFileBuffer = await fs.readFile(path.join(next.testDir, 'app/favicon.ico'))
        const faviconResponse = Buffer.from(
          await fetch(next.url + '/favicon.ico').then((res) => res.arrayBuffer())
        )
        return expect(Buffer.compare(faviconResponse, faviconFileBuffer)).toBe(0)
      }
    })
  })

  test.describe('file based icons', () => {
    test('should render icon and apple touch icon meta if their images are specified', async () => {
      const $ = await render$(next, '/icons/static/nested')

      const $icon = $('link[rel="icon"][type!="image/x-icon"]')
      const $appleIcon = $('link[rel="apple-touch-icon"]')

      expect($icon.attr('href')).toMatch(/\/icons\/static\/nested\/icon1/)
      expect($icon.attr('sizes')).toBe('32x32')
      expect($icon.attr('type')).toBe('image/png')
      expect($appleIcon.attr('href')).toMatch(/\/icons\/static\/nested\/apple-icon/)
      expect($appleIcon.attr('type')).toBe('image/png')
      expect($appleIcon.attr('sizes')).toContain('114x114')
    })

    test('should not render if image file is not specified', async () => {
      const $ = await render$(next, '/icons/static')

      const $icon = $('link[rel="icon"][type!="image/x-icon"]')

      expect($icon.attr('href')).toMatch(/\/icons\/static\/icon/)
      expect($icon.attr('sizes')).toBe('114x114')

      // No apple icon if it's not provided
      const $appleIcon = $('link[rel="apple-touch-icon"]')
      expect($appleIcon.length).toBe(0)

      const $dynamic = await render$(next, '/icons/static/dynamic-routes/123')
      const $dynamicIcon = $dynamic('link[rel="icon"][type!="image/x-icon"]')
      const dynamicIconHref = $dynamicIcon.attr('href')
      // Static icon files under dynamic routes use "-" as placeholder
      // since the file content is the same regardless of params
      expect(dynamicIconHref).toMatch(/\/icons\/static\/dynamic-routes\/-\/icon/)
      const dynamicIconRes = await fetch(next.url + dynamicIconHref)
      expect(dynamicIconRes.status).toBe(200)
    })
  })

  test.describe('twitter', () => {
    test('should support twitter card summary_large_image when image present', async ({
      browser,
    }) => {
      await openPage(browser, next, '/twitter')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        'twitter:title': 'Twitter Title',
        'twitter:description': 'Twitter Description',
        'twitter:site:id': 'siteId',
        'twitter:creator': 'creator',
        'twitter:creator:id': 'creatorId',
        'twitter:image': 'https://twitter.com/image.png',
        'twitter:image:secure_url': 'https://twitter.com/secure.png',
        'twitter:card': 'summary_large_image',
      })
    })

    test('should render twitter card summary when image is not present', async ({ browser }) => {
      await openPage(browser, next, '/twitter/no-image')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        'twitter:title': 'Twitter Title',
        'twitter:description': 'Twitter Description',
        'twitter:site:id': 'siteId',
        'twitter:creator': 'creator',
        'twitter:creator:id': 'creatorId',
        'twitter:card': 'summary',
      })
    })

    test('should support default twitter player card', async ({ browser }) => {
      await openPage(browser, next, '/twitter/player')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        'twitter:title': 'Twitter Title',
        'twitter:description': 'Twitter Description',
        'twitter:site:id': 'siteId',
        'twitter:creator': 'creator',
        'twitter:creator:id': 'creatorId',
        'twitter:image': 'https://twitter.com/image.png',
        // player properties
        'twitter:card': 'player',
        'twitter:player': 'https://twitter.com/player',
        'twitter:player:stream': 'https://twitter.com/stream',
        'twitter:player:width': '100',
        'twitter:player:height': '100',
      })
    })

    test('should support default twitter app card', async ({ browser }) => {
      await openPage(browser, next, '/twitter/app')
      const matchMultiDom = createMultiDomMatcher(browser)

      await matchMultiDom('meta', 'name', 'content', {
        'twitter:title': 'Twitter Title',
        'twitter:description': 'Twitter Description',
        'twitter:site:id': 'siteId',
        'twitter:creator': 'creator',
        'twitter:creator:id': 'creatorId',
        'twitter:image': [
          'https://twitter.com/image-100x100.png',
          'https://twitter.com/image-200x200.png',
        ],
        // app properties
        'twitter:card': 'app',
        'twitter:app:id:iphone': 'twitter_app://iphone',
        'twitter:app:id:ipad': 'twitter_app://ipad',
        'twitter:app:id:googleplay': 'twitter_app://googleplay',
        'twitter:app:url:iphone': 'https://iphone_url',
        'twitter:app:url:ipad': 'https://ipad_url',
        'twitter:app:url:googleplay': undefined,
      })
    })
  })
}

function runRouteTests(next: NextApp) {
  test.describe('static routes', () => {
    test('should have /favicon.ico as route', async () => {
      const res = await fetch(next.url + '/favicon.ico')
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/x-icon')
      expect(res.headers.get('cache-control')).toBe(
        isNextDev ? 'no-cache, must-revalidate' : 'public, max-age=0, must-revalidate'
      )
    })

    test('should have icons as route', async () => {
      const resIcon = await fetch(next.url + '/icons/static/icon.png')
      const resAppleIcon = await fetch(next.url + '/icons/static/nested/apple-icon.png')

      expect(resAppleIcon.status).toBe(200)
      expect(resAppleIcon.headers.get('content-type')).toBe('image/png')
      expect(resAppleIcon.headers.get('cache-control')).toBe(
        isNextDev ? 'no-cache, must-revalidate' : 'public, max-age=0, must-revalidate'
      )
      expect(resIcon.status).toBe(200)
      expect(resIcon.headers.get('content-type')).toBe('image/png')
      expect(resIcon.headers.get('cache-control')).toBe(
        isNextDev ? 'no-cache, must-revalidate' : 'public, max-age=0, must-revalidate'
      )
    })

    test('should support root dir robots.txt', async () => {
      const res = await fetch(next.url + '/robots.txt')
      expect(res.headers.get('content-type')).toBe(
        // In dev, sendStatic() is used to send static files, which adds MIME type.
        isNextDev ? 'text/plain; charset=UTF-8' : 'text/plain'
      )
      expect(await res.text()).toContain('User-Agent: *\nDisallow:')
      const invalidRobotsResponse = await fetch(next.url + '/title/robots.txt')
      expect(invalidRobotsResponse.status).toBe(404)
    })

    test('should support sitemap.xml under every routes', async () => {
      const res = await fetch(next.url + '/sitemap.xml')
      expect(res.headers.get('content-type')).toBe('application/xml')
      const sitemap = await res.text()
      expect(sitemap).toContain('<?xml version="1.0" encoding="UTF-8"?>')
      expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
      const invalidSitemapResponse = await fetch(next.url + '/title/sitemap.xml')
      expect(invalidSitemapResponse.status).toBe(200)
    })

    test('should support static manifest.webmanifest', async () => {
      const res = await fetch(next.url + '/manifest.webmanifest')
      expect(res.headers.get('content-type')).toBe('application/manifest+json')
      const manifest = await res.json()
      expect(manifest).toMatchObject({
        name: 'Next.js Static Manifest',
        short_name: 'Next.js App',
        description: 'Next.js App',
        start_url: '/',
        display: 'standalone',
        background_color: '#fff',
        theme_color: '#fff',
      })
    })

    if (isNextStart) {
      test('should build favicon.ico as a custom route', async () => {
        const appPathsManifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/app-paths-manifest.json')
        )
        expect(appPathsManifest['/robots.txt/route']).toBe('app/robots.txt/route.js')
        expect(appPathsManifest['/sitemap.xml/route']).toBe('app/sitemap.xml/route.js')
      })
    }
  })

  if (isNextStart) {
    test.describe('static optimization', () => {
      test('should build static files into static route', async () => {
        expect(
          await next.call('hasFile', '.next/server/app/opengraph/static/opengraph-image.png.meta')
        ).toBe(true)
        expect(
          await next.call('hasFile', '.next/server/app/opengraph/static/opengraph-image.png.body')
        ).toBe(true)
        expect(
          await next.call(
            'hasFile',
            '.next/server/app/opengraph/static/opengraph-image.png/[__metadata_id__]/route.js'
          )
        ).toBe(false)
      })
    })
  }

  test.describe('viewport', () => {
    test('should support dynamic viewport export', async ({ browser }) => {
      await openPage(browser, next, '/viewport')
      const matchMultiDom = createMultiDomMatcher(browser)
      await matchMultiDom('meta', 'name', 'content', {
        'theme-color': '#000',
      })
    })

    test('should skip initial-scale from viewport if it is set to undefined', async ({
      browser,
    }) => {
      await openPage(browser, next, '/viewport/skip-initial-scale')
      const matchMultiDom = createMultiDomMatcher(browser)
      await matchMultiDom('meta', 'name', 'content', {
        viewport: 'width=device-width',
      })
    })
  })

  test.describe('react cache', () => {
    test('should have same title and page value on initial load', async ({ browser }) => {
      await openPage(browser, next, '/cache-deduping')
      const value = await readText(browser, '#value')
      const value2 = await readText(browser, '#value2')
      // Value in the title should match what's shown on the page component
      const title = await documentTitle(browser)
      const obj = JSON.parse(title)
      // Check `cache()`
      expect(obj.val.toString()).toBe(value)
      // Check `fetch()`
      // TODO-APP: Investigate why fetch deduping doesn't apply but cache() does.
      if (!isNextDev) {
        expect(obj.val2.toString()).toBe(value2)
      }
    })

    test('should have same title and page value when navigating', async ({ browser }) => {
      await openPage(browser, next, '/cache-deduping/navigating')
      await click(browser, '#link-to-deduping-page')
      await visible(browser, '#value', 10_000)
      const value = await readText(browser, '#value')
      const value2 = await readText(browser, '#value2')
      // Dynamic metadata streams in async
      await retry(async () => {
        expect(await documentTitle(browser)).toContain('"page":"cache-deduping"')
      })
      // Value in the title should match what's shown on the page component
      const title = await documentTitle(browser)
      const obj = JSON.parse(title)
      // Check `cache()`
      expect(obj.val.toString()).toBe(value)
      // Check `fetch()`
      // TODO-APP: Investigate why fetch deduping doesn't apply but cache() does.
      if (!isNextDev) {
        expect(obj.val2.toString()).toBe(value2)
      }
    })
  })

  test('should not effect metadata images convention like files under pages directory', async () => {
    const iconHtml = await render(next, '/blog/icon')
    const ogHtml = await render(next, '/blog/opengraph-image')
    expect(iconHtml).toContain('pages-icon-page')
    expect(ogHtml).toContain('pages-opengraph-image-page')
  })

  test.describe('hmr', () => {
    if (isNextDev) {
      // This test frequently causes a compilation error when run in Turbopack
      // which also causes all subsequent tests to fail. Disabled while we investigate to reduce flakes.
      test(
        'should handle updates to the file icon name and order',
        { skip: isTurbopack && 'frequently causes a compilation error with Turbopack' },
        async () => {
          await next.call('renameFile', 'app/icons/static/icon.png', 'app/icons/static/icon2.png')

          await check(async () => {
            const $ = await render$(next, '/icons/static')
            const $icon = $('link[rel="icon"][type!="image/x-icon"]')
            return $icon.attr('href')
          }, /\/icons\/static\/icon2/)

          await next.call('renameFile', 'app/icons/static/icon2.png', 'app/icons/static/icon.png')
        }
      )
    }
  })

  test('regression: renders a large shell', async ({ browser }) => {
    const pageErrors: unknown[] = []
    await openPage(browser, next, '/large-shell/foo', {
      beforePageLoad(page) {
        page.on('pageerror', (error) => {
          pageErrors.push(error)
        })
      },
    })

    // TODO: Assert on errorless pages by default.
    // This isn't 100% accurate.
    // We sometimes receive the pageerror after the hydration complete event
    // since that event is just for shell hydration not everything being hydrated.
    expect(pageErrors).toEqual([])
  })
}
