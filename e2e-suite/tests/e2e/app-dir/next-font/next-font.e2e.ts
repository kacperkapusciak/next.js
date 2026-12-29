// Ported from test/e2e/app-dir/next-font/next-font.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev as isDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// TODO-APP: due to a current implementation limitation, we don't have proper tree
// shaking when across the server/client boundaries (e.g. all referenced client
// modules by a server module will be included in the bundle even it's not actually
// used by that server module).
// This is a known limitation of flight-client-entry-plugin and we will improve
// this in the future.

const getAttrs = (elems: ReturnType<ReturnType<typeof cheerio.load>>) =>
  elems
    .toArray()
    .map((elem) => elem.attribs)
    // There is something weord that causes different machines to have different order of things
    // My machine behaves differently to CI
    .sort((a, b) => (a.href < b.href ? -1 : 1))

const computedStyle = (
  browser: Browser,
  selector: string,
  property: 'fontFamily' | 'fontWeight' | 'fontStyle'
) =>
  browser.evaluate(
    ([target, name]: string[]) =>
      getComputedStyle(document.querySelector(target)!)[name as 'fontFamily'],
    [selector, property]
  )

test.describe('app dir - next/font', () => {
  test.describe('app dir - next-font', () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/next-font/next-font.test.ts',
      setup: {
        files: {
          app: fileRef('app'),
          fonts: fileRef('fonts'),
          node_modules: fileRef('node_modules'),
          'next.config.js': fileRef('next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (path: string) =>
      cheerio.load(await (await fetch(next.url + path)).text())

    test.describe('import values', () => {
      test('should have correct values at /', async () => {
        const $ = await render$('/')

        // layout
        expect(JSON.parse($('#root-layout').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          variable: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_variable$/ : /^__variable_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font1', 'font1 Fallback'$/),
          },
        })
        // page
        expect(JSON.parse($('#root-page').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          variable: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_variable$/ : /^__variable_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font2', 'font2 Fallback'$/),
          },
        })
        // Comp
        expect(JSON.parse($('#root-comp').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font3', 'font3 Fallback'$/),
            fontStyle: 'italic',
            fontWeight: 900,
          },
        })
      })

      test('should have correct values at /client', async () => {
        const $ = await render$('/client')

        // root layout
        expect(JSON.parse($('#root-layout').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          variable: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_variable$/ : /^__variable_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font1', 'font1 Fallback'$/),
          },
        })

        // layout
        expect(JSON.parse($('#client-layout').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font4', 'font4 Fallback'$/),
            fontWeight: 100,
          },
        })
        // page
        expect(JSON.parse($('#client-page').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font5', 'font5 Fallback'$/),
            fontStyle: 'italic',
          },
        })
        // Comp
        expect(JSON.parse($('#client-comp').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font6', 'font6 Fallback'$/),
          },
        })
      })

      test('should transform code in node_modules', async () => {
        const $ = await render$('/third-party')
        expect(JSON.parse($('#third-party-page').text())).toEqual({
          className: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_className$/ : /^__className_.*/
          ),
          style: {
            fontFamily: expect.stringMatching(/^'font1', 'font1 Fallback'$/),
          },
          variable: expect.stringMatching(
            process.env.IS_TURBOPACK_TEST ? /.*_variable$/ : /^__variable_.*/
          ),
        })
      })
    })

    test.describe('computed styles', () => {
      test('should have correct styles at /', async ({ browser }) => {
        await openPage(browser, next, '/')

        // layout
        expect(await computedStyle(browser, '#root-layout', 'fontFamily')).toMatch(/^font1, "font1 Fallback"$/)
        expect(await computedStyle(browser, '#root-layout', 'fontWeight')).toBe('400')
        expect(await computedStyle(browser, '#root-layout', 'fontStyle')).toBe('normal')

        // page
        expect(await computedStyle(browser, '#root-page', 'fontFamily')).toMatch(/^font2, "font2 Fallback"$/)
        expect(await computedStyle(browser, '#root-page', 'fontWeight')).toBe('400')
        expect(await computedStyle(browser, '#root-page', 'fontStyle')).toBe('normal')

        // Comp
        expect(await computedStyle(browser, '#root-comp', 'fontFamily')).toMatch(/^font3, "font3 Fallback"$$/)
        expect(await computedStyle(browser, '#root-comp', 'fontWeight')).toBe('900')
        expect(await computedStyle(browser, '#root-comp', 'fontStyle')).toBe('italic')
      })

      test('should have correct styles at /client', async ({ browser }) => {
        await openPage(browser, next, '/client')

        // root layout
        expect(await computedStyle(browser, '#root-layout', 'fontFamily')).toMatch(/^font1, "font1 Fallback"$/)
        expect(await computedStyle(browser, '#root-layout', 'fontWeight')).toBe('400')
        expect(await computedStyle(browser, '#root-layout', 'fontStyle')).toBe('normal')

        // layout
        expect(await computedStyle(browser, '#client-layout', 'fontFamily')).toMatch(/^font4, "font4 Fallback"$/)
        expect(await computedStyle(browser, '#client-layout', 'fontWeight')).toBe('100')
        expect(await computedStyle(browser, '#client-layout', 'fontStyle')).toBe('normal')

        // page
        expect(await computedStyle(browser, '#client-page', 'fontFamily')).toMatch(/^font5, "font5 Fallback"$/)
        expect(await computedStyle(browser, '#client-page', 'fontWeight')).toBe('400')
        expect(await computedStyle(browser, '#client-page', 'fontStyle')).toBe('italic')

        // Comp
        expect(await computedStyle(browser, '#client-comp', 'fontFamily')).toMatch(/^font6, "font6 Fallback"$$/)
        expect(await computedStyle(browser, '#client-comp', 'fontWeight')).toBe('400')
        expect(await computedStyle(browser, '#client-comp', 'fontStyle')).toBe('normal')
      })
    })

    if (!isDev) {
      test.describe('preload', () => {
        test('should preload correctly with server components', async () => {
          const result = await fetch(next.url + '/')
          const headers = result.headers

          const html = await result.text()
          const $ = cheerio.load(html)

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)

          const fontPreloadlinksInHeaders = headers
            .get('link')!
            .split(', ')
            .filter((link) => link.match(/as=.*font/))
          expect(fontPreloadlinksInHeaders.length).toBeGreaterThan(2)
          for (const link of fontPreloadlinksInHeaders) {
            expect(link).toMatch(/<[^>]*?_next[^>]*?\.woff2(\?dpl=[^>]*)?>/)
            expect(link).toMatch(/rel=.*preload/)
            expect(link).toMatch(/crossorigin=""/)
          }

          const items = getAttrs($('link[as="font"]'))

          // We expect the font preloads to be in headers exclusively
          expect(items.length).toBe(0)
        })

        test('should preload correctly with client components', async () => {
          const $ = await render$('/client')

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)

          const links = getAttrs($('link[as="font"]'))

          for (const link of links) {
            expect(link.as).toBe('font')
            expect(link.crossorigin).toBe('')
            if (process.env.IS_TURBOPACK_TEST) {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.(.*)\.woff2/
              )
            } else {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.woff2/
              )
            }
            expect(link.rel).toBe('preload')
            expect(link.type).toBe('font/woff2')
          }
        })

        test('should preload correctly with layout using fonts', async () => {
          const $ = await render$('/layout-with-fonts')

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)

          const links = getAttrs($('link[as="font"]'))

          for (const link of links) {
            expect(link.as).toBe('font')
            expect(link.crossorigin).toBe('')
            if (process.env.IS_TURBOPACK_TEST) {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.(.*)\.woff2/
              )
            } else {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.woff2/
              )
            }
            expect(link.rel).toBe('preload')
            expect(link.type).toBe('font/woff2')
          }
        })

        test('should preload correctly with template using fonts', async () => {
          const $ = await render$('/template-with-fonts')

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)

          const links = getAttrs($('link[as="font"]'))

          for (const link of links) {
            expect(link.as).toBe('font')
            expect(link.crossorigin).toBe('')
            if (process.env.IS_TURBOPACK_TEST) {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.(.*)\.woff2/
              )
            } else {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.woff2/
              )
            }
            expect(link.rel).toBe('preload')
            expect(link.type).toBe('font/woff2')
          }
        })

        test('should preload correctly with page using fonts', async () => {
          const $ = await render$('/page-with-fonts')

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)

          const links = getAttrs($('link[as="font"]'))

          for (const link of links) {
            expect(link.as).toBe('font')
            expect(link.crossorigin).toBe('')
            if (process.env.IS_TURBOPACK_TEST) {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.(.*)\.woff2/
              )
            } else {
              expect(link.href).toMatch(
                /\/_next\/static\/(immutable\/)?media\/(.*)-s.p.woff2/
              )
            }
            expect(link.rel).toBe('preload')
            expect(link.type).toBe('font/woff2')
          }
        })
      })

      test.describe('preconnect', () => {
        test.each([['page'], ['layout'], ['component'], ['template']])(
          'should add preconnect when preloading is disabled in %s',
          async (type) => {
            const $ = await render$(`/preconnect-${type}`)

            // Preconnect
            expect($('link[rel="preconnect"]').length).toBe(1)
            expect($('link[rel="preconnect"]').get(0)!.attribs).toEqual({
              crossorigin: '',
              href: '/',
              rel: 'preconnect',
            })
            // Preload
            expect($('link[as="font"]').length).toBe(0)
          }
        )

        test('should not preconnect when css is used but no fonts', async () => {
          const $ = await render$('/no-preconnect')

          // Preconnect
          expect($('link[rel="preconnect"]').length).toBe(0)
          // Preload
          expect(getAttrs($('link[as="font"]'))).toEqual([])
        })
      })
    }

    test.describe('navigation', () => {
      test('should not have duplicate preload tags on navigation', async ({ browser }) => {
        await openPage(browser, next, '/navigation')

        // Before navigation, root layout imports the font
        const preloadBeforeNavigation = browser.locator('link[as="font"]')
        expect(await preloadBeforeNavigation.count()).toBe(1)
        const href = await preloadBeforeNavigation.getAttribute('href')
        if (process.env.IS_TURBOPACK_TEST) {
          expect(href).toMatch(
            /\/_next\/static\/(immutable\/)?media\/(.*)-s\.p\.(.*)\.woff2/
          )
        } else {
          expect(href).toMatch(
            /\/_next\/static\/(immutable\/)?media\/(.*)-s\.p\.woff2/
          )
        }

        // Navigate to a page that also imports that font
        await browser.locator('a').first().click({ timeout: 5_000 })
        await browser.locator('#page-with-same-font').waitFor({ timeout: 10_000 })

        // After navigating
        const preloadAfterNavigation = browser.locator('link[as="font"]')
        expect(await preloadAfterNavigation.count()).toBe(1)

        const href2 = await preloadAfterNavigation.getAttribute('href')
        if (process.env.IS_TURBOPACK_TEST) {
          expect(href2).toMatch(
            /\/_next\/static\/(immutable\/)?media\/(.*)-s\.p\.(.*)\.woff2/
          )
        } else {
          expect(href2).toMatch(
            /\/_next\/static\/(immutable\/)?media\/(.*)-s\.p\.woff2/
          )
        }
      })
    })

    if (isDev) {
      test.describe('Dev errors', () => {
        test('should recover on font loader error', async ({ browser }) => {
          await openPage(browser, next, '/')
          const font1Content = await next.call<string>('readFile', 'fonts/index.js')

          // Break file
          await next.patchFile(
            'fonts/index.js',
            font1Content.replace(
              './font1_roboto.woff2',
              './does-not-exist.woff2'
            )
          )
          await overlay(browser).waitForRedbox()
          expect(await overlay(browser).getRedboxSource()).toContain(
            "Can't resolve './does-not-exist.woff2'"
          )

          // Fix file
          await next.patchFile('fonts/index.js', font1Content)
          await browser.locator('#root-page').waitFor({ timeout: 10_000 })
        })
      })
    }
  })
})
