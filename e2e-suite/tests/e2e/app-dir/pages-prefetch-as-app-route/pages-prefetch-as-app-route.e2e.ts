// Ported from test/e2e/app-dir/pages-prefetch-as-app-route/pages-prefetch-as-app-route.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('pages router - prefetch with `as` pointing at an app route', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pages-prefetch-as-app-route/pages-prefetch-as-app-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `router.prefetch()` is a no-op in development, so the client router filter
  // marker is only ever written by production builds.
  const skip = isNextDev && '`router.prefetch()` is a no-op in development'
  test.describe('production mode', { skip }, () => {
    async function hoverLink(browser: Browser, id: string, markerKey: string) {
      await browser.evaluate('window.beforeNav = 1')
      await browser.locator(`#${id}`).hover()

      // wait until the prefetch has consulted the client router filter and
      // stored the marker this test depends on
      await expect
        .poll(
          () =>
            browser.evaluate<boolean>(
              `window.next.router.components[${JSON.stringify(markerKey)}]?.__appRouter ?? false`
            ),
          { timeout: 3_000 }
        )
        .toBe(true)
    }

    test('should hard navigate to the app route when the link is clicked', async ({ browser }) => {
      await openPage(browser, next, '/')
      await hoverLink(browser, 'app-link', '/dashboard')

      await browser.locator('#app-link').click()
      await browser.locator('#app-page').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('typeof window.beforeNav')).toBe('undefined')
      expect(await browser.evaluate('location.pathname')).toBe('/dashboard')
    })

    test('should keep shallow navigation working on the static pages route after prefetching the link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await hoverLink(browser, 'app-link', '/dashboard')

      await browser.locator('#tab-b').click()
      await expect(browser.locator('#tab')).toHaveText('b', { timeout: 3_000 })

      // a hard navigation would have reset the flag
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      expect(await browser.evaluate('location.search')).toBe('?tab=b')
    })

    test('should keep shallow navigation working on the dynamic pages route after prefetching the link', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blog/first')
      await hoverLink(browser, 'app-link', '/dashboard')

      await browser.locator('#tab-b').click()
      await expect(browser.locator('#tab')).toHaveText('b', { timeout: 3_000 })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      await expect(browser.locator('#pages-page')).toHaveText('hello from pages/blog/[slug]')
      // the props from getServerSideProps must survive the shallow navigation
      await expect(browser.locator('#slug')).toHaveText('first')
      await expect(browser.locator('#tab-b')).toHaveAttribute('href', '/blog/first?tab=b')
    })

    test('should hard navigate when the href route was flagged by the prefetch and `as` differs', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      // `/modal` is a pages route and the static prefix of `app/modal/[id]`
      await hoverLink(browser, 'modal-link', '/modal')

      // href is the flagged `/modal`, `as` is `/pretty` which the filter does
      // not know. This must fall back to a hard navigation instead of reading
      // the marker as component data.
      await browser.locator('#push-pretty').click()
      await browser.locator('#modal-page').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('typeof window.beforeNav')).toBe('undefined')
      expect(await browser.evaluate('location.pathname')).toBe('/pretty')
    })

    test('should hard navigate when a config rewrite resolves to the flagged route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await hoverLink(browser, 'modal-link', '/modal')

      // `/pretty` holds no marker, but the config rewrite resolves it to
      // `/modal` after the first marker guard ran.
      await browser.locator('#push-pretty-rewrite').click()
      await browser.locator('#modal-page').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('typeof window.beforeNav')).toBe('undefined')
      expect(await browser.evaluate('location.pathname')).toBe('/pretty')
      await expect(browser.locator('#modal-page')).toHaveText('hello from pages/modal')
    })

    test('should keep the hash-only change client side when the prefetch flagged the current route', async ({
      browser,
    }) => {
      // loaded through the config rewrite: the route is `/modal`, the URL is
      // `/pretty`, so the filter does not skip `/modal` as the current path
      await openPage(browser, next, '/pretty')
      await browser.evaluate('window.beforeNav = 1')

      // the filter matches `/modal`, but the cache entry of the current
      // route must survive the prefetch
      await browser.locator('#prefetch-canonical').click()
      await expect(browser.locator('#prefetch-state')).toHaveText('done', { timeout: 3_000 })

      // a hash-only change does not call `getRouteInfo()`; it renders the
      // cache entry of the current route directly and stays client side
      await browser.locator('#hash-link').click()
      await expect
        .poll(
          () =>
            browser.evaluate(
              '({ hash: location.hash, asPath: window.next.router.asPath })'
            ),
          { timeout: 3_000 }
        )
        .toEqual({ hash: '#section', asPath: '/pretty#section' })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      // the props from getServerSideProps must still be rendered
      await expect(browser.locator('#modal-page')).toHaveText('hello from pages/modal')
      expect(await browser.evaluate('location.pathname')).toBe('/pretty')
    })
  })
})
