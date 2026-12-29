import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { retry } from '../../element-reads.util.ts'
import { click, readText, visible } from '../browser-steps.util.ts'

// Ports the source folder's `test-utils.ts`.

export function setupDynamicChildTests(source: string) {
  const next = createNextApp({ source, setup: { files: { app: fileRef('app') } } })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function createBrowserActor(
    browser: Browser,
    url: string,
    {
      errorPage = false,
      waitForPrefetch = false,
    }: {
      errorPage?: boolean
      waitForPrefetch?: boolean
    } = {}
  ) {
    let act!: RouterAct
    await openPage(browser, next, url, {
      beforePageLoad(page) {
        act = createRouterAct(page, { allowErrorStatusCodes: [404] })
      },
      // throttling the CPU to rule out flakiness based on how quickly the page loads
      cpuThrottleRate: 6,
    })

    // If we're on the error page, we don't have a nav element to wait for.
    if (errorPage) return

    const reveal = async () => {
      await click(browser, '#reveal')

      // Ensure the navigation links are rendered before scrolling
      await visible(browser, '#nav a', 10_000)

      // Scroll to bottom to ensure all links enter viewport and trigger prefetches
      await browser.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight)
        return null
      })
    }

    if (waitForPrefetch) {
      // The page has navigation links that will be automatically prefetched.
      // Some routes will 404 (like /es which isn't in generateStaticParams),
      // so we allow 404 status codes. Let's reveal the navigation links and let
      // the prefetching occur.
      await act(
        reveal,
        // If we're in development, we don't have any prefetching to wait for.
        isNextDev ? 'no-requests' : undefined
      )
    } else {
      // Most assertions only need the nav revealed, and should not block on
      // background prefetch request completion.
      await reveal()
    }
  }

  return { next, createBrowserActor }
}

type DynamicChildTestContext = ReturnType<typeof setupDynamicChildTests>

export function registerWithoutGenerateStaticParams({
  createBrowserActor,
}: DynamicChildTestContext) {
  test.describe('Without generateStaticParams (no-gsp)', () => {
    test.each(['en', 'fr', 'es'])(
      'should render a 200 for /%s/no-gsp/stories/dynamic-123',
      async (locale, { browser }) => {
        await createBrowserActor(browser, '/en')

        await click(browser, `[href="/${locale}/no-gsp/stories/dynamic-123"]`)

        await visible(browser, '#story-locale')
        await retry(async () => {
          expect(await readText(browser, '#story-locale')).toBe(`Locale: ${locale}`)
          expect(await readText(browser, '#story-slug')).toBe('Story: dynamic-123')
        })
      }
    )

    test('should allow dynamic params even with /es locale', async ({ browser }) => {
      // Even though /es is not in the root generateStaticParams,
      // no-gsp routes should still work because they don't enforce static params
      await createBrowserActor(browser, '/es/no-gsp/stories/dynamic-123')

      expect(await readText(browser, '#story-locale')).toBe('Locale: es')
      expect(await readText(browser, '#story-slug')).toBe('Story: dynamic-123')
    })
  })
}

export function registerWithGenerateStaticParams({
  next,
  createBrowserActor,
}: DynamicChildTestContext) {
  test.describe('With generateStaticParams (gsp)', () => {
    test.describe('Static params (static-123)', () => {
      test.each(['en', 'fr'])(
        'should render a 200 for /%s/gsp/stories/static-123',
        async (locale, { browser }) => {
          await createBrowserActor(browser, `/${locale}`)

          await click(browser, `[href="/${locale}/gsp/stories/static-123"]`)

          await visible(browser, '#story-locale')
          await retry(async () => {
            expect(await readText(browser, '#story-locale')).toBe(`Locale: ${locale}`)
            expect(await readText(browser, '#story-slug')).toBe('Story: static-123')
          })
        }
      )

      test('should render a 404 for /es/gsp/stories/static-123 (locale not in generateStaticParams)', async () => {
        const response = await fetch(next.url + '/es/gsp/stories/static-123')
        expect(response.status).toBe(404)
      })
    })

    test.describe('Dynamic params (dynamic-123)', () => {
      test.each(['en', 'fr'])(
        'should render a 404 for /%s/gsp/stories/dynamic-123 (slug not in generateStaticParams)',
        async (locale, { browser }) => {
          // Navigate from a valid locale page to a slug that isn't in
          // generateStaticParams and assert the client renders the 404.
          //
          // We deliberately don't use `createRouterAct` here. The page eagerly
          // prefetches its sibling nav links — several of which are themselves
          // 404 routes — so the prefetch network doesn't reliably go idle.
          // Wrapping the navigation in `act` (which waits for a quiet network)
          // would time out. This test only cares about the rendered result,
          // not the prefetch traffic.
          await openPage(browser, next, `/${locale}`, {
            cpuThrottleRate: 6,
          })
          await click(browser, '#reveal')
          await visible(browser, '#nav')
          await click(browser, `[href="/${locale}/gsp/stories/dynamic-123"]`)

          await visible(browser, '.next-error-h1')
          await retry(async () => {
            expect(await readText(browser, '.next-error-h1')).toBe('404')
          })
        }
      )

      test('should render a 404 for /es/gsp/stories/dynamic-123 (both locale and slug not allowed)', async () => {
        const response = await fetch(next.url + '/es/gsp/stories/dynamic-123')
        expect(response.status).toBe(404)
      })
    })
  })
}
