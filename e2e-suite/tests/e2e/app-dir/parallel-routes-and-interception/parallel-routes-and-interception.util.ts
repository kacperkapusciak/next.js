import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { render$, retry } from '../../element-reads.util.ts'
import {
  check,
  click,
  clickForText,
  readText,
  reloadForText,
  visible,
  waitForText,
} from '../browser-steps.util.ts'

// Ports `test/e2e/app-dir/parallel-routes-and-interception-utils.ts`.

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

/** The source's `nextConfig`. Its rewrites are a function, which cannot cross to the host. */
export const nextConfigFile = (options = '') => `
  module.exports = {
    ${options}
    async rewrites() {
      return {
        beforeFiles: [
          {
            source: '/foo',
            destination: '/en/foo',
          },
          {
            source: '/photos',
            destination: '/en/photos',
          },
        ],
      }
    },
  }
`

function withRoutingFixture(
  source: string,
  trailingSlash: boolean,
  registerTests: (next: NextApp) => void
) {
  test.describe(`parallel-routes-and-interception (trailingSlash: ${trailingSlash})`, () => {
    const next = createNextApp({
      source,
      setup: {
        overrideFiles: {
          'next.config.js': nextConfigFile(`trailingSlash: ${trailingSlash},`),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    registerTests(next)
  })
}

export function runParallelRoutes(
  source: string,
  trailingSlash: boolean,
  devShard: 'layouts' | 'navigation' = 'layouts'
) {
  withRoutingFixture(source, trailingSlash, (next) => {
    // Split only dev: start and deploy share one build for both groups.
    test.describe('parallel routes', () => {
      if (!isNextDev || devShard === 'layouts') registerLayouts()
      if (!isNextDev || devShard === 'navigation') registerNavigation()
    })

    function registerLayouts() {
      // FIXME: Flaky test
      test(
        'should support parallel route tab bars',
        { skip: forceGate('!deploy') },
        async ({ browser }) => {
          await openPage(browser, next, '/parallel-tab-bar')

          const hasHome = async () => {
            await check(() => waitForText(browser, '#home'), 'Tab bar page (@children)')
          }
          const hasViewsHome = async () => {
            await check(() => waitForText(browser, '#views-home'), 'Views home')
          }
          const hasViewDuration = async () => {
            await check(() => waitForText(browser, '#view-duration'), 'View duration')
          }
          const hasImpressions = async () => {
            await check(() => waitForText(browser, '#impressions'), 'Impressions')
          }
          const hasAudienceHome = async () => {
            await check(() => waitForText(browser, '#audience-home'), 'Audience home')
          }
          const hasDemographics = async () => {
            await check(() => waitForText(browser, '#demographics'), 'Demographics')
          }
          const hasSubscribers = async () => {
            await check(() => waitForText(browser, '#subscribers'), 'Subscribers')
          }
          const checkUrlPath = async (path: string) => {
            await check(
              () => browser.url(),
              `${next.url}/parallel-tab-bar${path}${trailingSlash ? '/' : ''}`
            )
          }

          // Initial page
          const step1 = async () => {
            await hasHome()
            await hasViewsHome()
            await hasAudienceHome()
            await checkUrlPath('')
          }

          await step1()
          // Navigate to /views/duration
          await click(browser, '#view-duration-link')

          const step2 = async () => {
            await hasHome()
            await hasViewDuration()
            await hasAudienceHome()
            await checkUrlPath('/view-duration')
          }

          await step2()

          // Navigate to /views/impressions
          await click(browser, '#impressions-link')

          const step3 = async () => {
            await hasHome()
            await hasImpressions()
            await hasAudienceHome()
            await checkUrlPath('/impressions')
          }

          await step3()

          // Navigate to /audience/demographics
          await click(browser, '#demographics-link')

          const step4 = async () => {
            await hasHome()
            await hasImpressions()
            await hasDemographics()
            await checkUrlPath('/demographics')
          }

          await step4()

          // Navigate to /audience/subscribers
          await click(browser, '#subscribers-link')

          const step5 = async () => {
            await hasHome()
            await hasImpressions()
            await hasSubscribers()
            await checkUrlPath('/subscribers')
          }

          await step5()

          // Navigate to /
          await click(browser, '#home-link-audience')

          await checkUrlPath('')

          // TODO: home link behavior
          // await step1()

          // TODO: fix back/forward navigation test
          // Test that back navigation works as intended
          await browser.back()
          await step5()
          await browser.back()
          await step4()
          await browser.back()
          await step3()

          await browser.back()
          await step2()
          await browser.back()
          await step1()

          // Test that forward navigation works as intended
          await browser.forward()
          await step2()
          await browser.forward()
          await step3()
          await browser.forward()
          await step4()
          await browser.forward()
          await step5()
        }
      )

      test('should match parallel routes', async () => {
        const $ = await render$(next, '/parallel/nested')
        const pageText = $('#parallel-layout').text()
        expect(pageText).toContain('parallel/layout')
        expect(pageText).toContain('parallel/@foo/nested/layout')
        expect(pageText).toContain('parallel/@foo/nested/@a/page')
        expect(pageText).toContain('parallel/@foo/nested/@b/page')
        expect(pageText).toContain('parallel/@bar/nested/layout')
        expect(pageText).toContain('parallel/@bar/nested/@a/page')
        expect(pageText).toContain('parallel/@bar/nested/@b/page')
        expect(pageText).toContain('parallel/nested/page')
      })

      test('should match parallel routes in route groups', async () => {
        const $ = await render$(next, '/parallel/nested-2')
        const pageText = $('#parallel-layout').text()
        expect(pageText).toContain('parallel/layout')
        expect(pageText).toContain('parallel/(new)/layout')
        expect(pageText).toContain('parallel/(new)/@baz/nested/page')
      })

      // FIXME: Flaky test
      test(
        'should throw a 404 when no matching parallel route is found',
        { skip: forceGate('!deploy') },
        async ({ browser }) => {
          await openPage(browser, next, '/parallel-tab-bar')
          // we make sure the page is available through navigating
          await check(() => waitForText(browser, '#home'), 'Tab bar page (@children)')
          await click(browser, '#view-duration-link')
          await check(() => waitForText(browser, '#view-duration'), 'View duration')

          // fetch /parallel-tab-bar/view-duration
          const res = await fetch(`${next.url}/parallel-tab-bar/view-duration`)
          const html = await res.text()
          expect(html).toContain('page could not be found')
        }
      )

      test('should render nested parallel routes', async ({ browser }) => {
        await openPage(browser, next, '/parallel-side-bar/nested/deeper')
        await check(() => waitForText(browser, '#nested-deeper-main'), 'Nested deeper page')

        await check(
          () => waitForText(browser, '#nested-deeper-sidebar'),
          'Nested deeper sidebar here'
        )

        await click(browser, `[href="/parallel-side-bar/nested${trailingSlash ? '/' : ''}"]`)

        await check(() => waitForText(browser, '#nested-main'), 'Nested page')

        await check(() => waitForText(browser, '#nested-sidebar'), 'Nested sidebar here')

        await click(browser, `[href="/parallel-side-bar${trailingSlash ? '/' : ''}"]`)

        await check(() => waitForText(browser, '#main'), 'homepage')

        await check(() => waitForText(browser, '#sidebar-main'), 'root sidebar here')
      })

      test('should support layout files in parallel routes', async ({ browser }) => {
        await openPage(browser, next, '/parallel-layout')
        await check(() => waitForText(browser, '#parallel-layout'), 'parallel layout')

        // navigate to /parallel-layout/subroute
        await click(browser, `[href="/parallel-layout/subroute${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#parallel-layout'), 'parallel layout')
        await check(() => waitForText(browser, '#parallel-subroute'), 'parallel subroute layout')
      })

      test('should only scroll to the parallel route that was navigated to', async ({
        browser,
      }) => {
        await openPage(browser, next, '/parallel-scroll')

        await browser.evaluate(() => {
          window.scrollTo(0, 1000)
          return null
        })
        const position = await browser.evaluate(() => window.scrollY)
        await click(browser, `[href="/parallel-scroll/nav${trailingSlash ? '/' : ''}"]`)
        await visible(browser, '#modal', 10_000)
        // check that we didn't scroll back to the top
        await check(() => browser.evaluate(() => window.scrollY), position)
      })
    }

    function registerNavigation() {
      test('should apply the catch-all route to the parallel route if no matching route is found', async ({
        browser,
      }) => {
        await openPage(browser, next, '/parallel-catchall')

        await click(browser, `[href="/parallel-catchall/bar${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#main'), 'bar slot')
        await check(() => waitForText(browser, '#slot-content'), 'slot catchall')

        await click(browser, `[href="/parallel-catchall/foo${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#main'), 'foo')
        await check(() => waitForText(browser, '#slot-content'), 'foo slot')

        await click(browser, `[href="/parallel-catchall/baz${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#main'), /main catchall/)
        await check(() => waitForText(browser, '#main'), /catchall page client component/)
        await check(() => waitForText(browser, '#slot-content'), 'baz slot')
      })

      test('should match the catch-all routes of the more specific path, if there is more than one catch-all route', async ({
        browser,
      }) => {
        await openPage(browser, next, '/parallel-nested-catchall')

        await click(browser, `[href="/parallel-nested-catchall/foo${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#main'), 'foo')
        await check(() => waitForText(browser, '#slot-content'), 'foo slot')

        await click(browser, `[href="/parallel-nested-catchall/bar${trailingSlash ? '/' : ''}"]`)
        await check(() => waitForText(browser, '#main'), 'bar')
        await check(() => waitForText(browser, '#slot-content'), 'slot catchall')

        await click(
          browser,
          `[href="/parallel-nested-catchall/foo/123${trailingSlash ? '/' : ''}"]`
        )
        await check(() => waitForText(browser, '#main'), 'foo id')
        await check(() => waitForText(browser, '#slot-content'), 'foo id catchAll')
      })

      test('should navigate with a link with prefetch=false', async ({ browser }) => {
        await openPage(browser, next, '/parallel-prefetch-false')

        // check if the default view loads
        await check(() => waitForText(browser, '#default-parallel'), 'default view for parallel')

        // check that navigating to /foo re-renders the layout to display @parallel/foo
        await check(
          () =>
            clickForText(
              browser,
              `[href="/parallel-prefetch-false/foo${trailingSlash ? '/' : ''}"]`,
              '#parallel-foo'
            ),
          'parallel for foo'
        )
      })

      test('should display all parallel route params with useParams', async ({ browser }) => {
        await openPage(browser, next, '/parallel-dynamic/foo/bar')

        await check(() => waitForText(browser, '#foo'), `{"slug":"foo","id":"bar"}`)

        await check(() => waitForText(browser, '#bar'), `{"slug":"foo","id":"bar"}`)
      })

      test('should load CSS for a default page that exports another page', async ({ browser }) => {
        await openPage(browser, next, '/default-css')

        expect(
          await browser.evaluate(
            () => window.getComputedStyle(document.getElementById('red-text')!).color
          )
        ).toBe('rgb(255, 0, 0)')

        // the more page will now be using the page's `default.tsx` file, which re-exports the root page.
        await click(browser, `[href="/default-css/more${trailingSlash ? '/' : ''}"]`)

        expect(
          await browser.evaluate(
            () => window.getComputedStyle(document.getElementById('red-text')!).color
          )
        ).toBe('rgb(255, 0, 0)')

        // ensure that everything still works on a fresh load
        await browser.reload()

        expect(
          await browser.evaluate(
            () => window.getComputedStyle(document.getElementById('red-text')!).color
          )
        ).toBe('rgb(255, 0, 0)')
      })

      // FIXME: Flaky test
      test('should handle a loading state', { skip: forceGate('!deploy') }, async ({ browser }) => {
        await openPage(browser, next, '/with-loading')
        expect(await readText(browser, '#slot')).toBe('Root Slot')
        expect(await readText(browser, '#children')).toBe('Root Page')

        // should have triggered a loading state
        expect(
          await clickForText(
            browser,
            `[href="/with-loading/foo${trailingSlash ? '/' : ''}"]`,
            '#loading-page'
          )
        ).toBe('Loading...')

        // should eventually load the full page
        await retry(async () => {
          expect(await readText(browser, '#slot')).toBe('Nested Slot')
          expect(await readText(browser, '#children')).toBe('Welcome to Foo Page')
        })
      })

      if (isNextDev) {
        test('should support parallel routes with no page component', async ({ browser }) => {
          await openPage(browser, next, '/parallel-no-page/foo')
          const timestamp = await readText(browser, '#timestamp')

          await setTimeout(3000)

          await check(async () => {
            // an invalid response triggers a fast refresh, so if the timestamp doesn't update, this behaved correctly
            const newTimestamp = await readText(browser, '#timestamp')
            return newTimestamp !== timestamp ? 'failure' : 'success'
          }, 'success')
        })

        test('should support nested parallel routes', async ({ browser }) => {
          await openPage(browser, next, '/parallel-nested/home/nested')
          const timestamp = await readText(browser, '#timestamp')

          await setTimeout(3000)

          await check(async () => {
            // an invalid response triggers a fast refresh, so if the timestamp doesn't update, this behaved correctly
            const newTimestamp = await readText(browser, '#timestamp')
            return newTimestamp !== timestamp ? 'failure' : 'success'
          }, 'success')
        })
      }
    }
  })
}

export function runRouteInterception(
  source: string,
  trailingSlash: boolean,
  devShard: 'basic' | 'dynamic' = 'basic'
) {
  withRoutingFixture(source, trailingSlash, (next) => {
    const includeDynamic = !isNextDev || devShard === 'dynamic'
    if (includeDynamic) registerDynamicRoutes()

    function registerDynamicRoutes() {
      test.describe('route intercepting with dynamic routes', () => {
        test('should render intercepted route', async ({ browser }) => {
          await openPage(
            browser,
            next,
            `/intercepting-routes-dynamic/photos${trailingSlash ? '/' : ''}`
          )

          // Check if navigation to modal route works
          await check(
            () =>
              clickForText(
                browser,
                `[href="/intercepting-routes-dynamic/photos/next/123${trailingSlash ? '/' : ''}"]`,
                '#user-intercept-page'
              ),
            'Intercepted Page'
          )

          // Check if url matches even though it was intercepted.
          await check(
            () => browser.url(),
            next.url + '/intercepting-routes-dynamic/photos/next/123' + (trailingSlash ? '/' : '')
          )

          // Trigger a refresh, this should load the normal page, not the modal.
          await check(() => reloadForText(browser, '#user-regular-page'), 'Regular Page')

          // Check if the url matches still.
          await check(
            () => browser.url(),
            next.url + '/intercepting-routes-dynamic/photos/next/123' + (trailingSlash ? '/' : '')
          )
        })
      })

      test.describe('route intercepting with prerendered dynamic routes ', () => {
        test('should render intercepted route', async ({ browser }) => {
          await openPage(browser, next, '/intercepting-routes-dynamic-prerendered/photos', {
            recordLogs: true,
          })

          // Check if navigation to modal route works.
          await click(
            browser,
            `[href="/intercepting-routes-dynamic-prerendered/photos/1${trailingSlash ? '/' : ''}"]`
          )

          // This should load the intercepted page.
          await visible(browser, '#photo-intercepted-1', 10_000)
          await retry(async () => {
            expect(await waitForText(browser, '#photo-intercepted-1')).toBe('Photo INTERCEPTED 1')
          })

          // Check if url matches even though it was intercepted.
          expect(await browser.url()).toBe(
            next.url +
              '/intercepting-routes-dynamic-prerendered/photos/1' +
              (trailingSlash ? '/' : '')
          )

          // There must not be any errors from prefetching the intercepted page.
          expect((await browserLogs(browser)).filter(({ source }) => source === 'error')).toEqual(
            []
          )

          // Trigger a refresh, this should load the normal page, not the modal.
          await browser.reload()
          expect(await waitForText(browser, '#photo-page-1')).toBe('Photo PAGE 1')

          // Check if the url matches still.
          expect(await browser.url()).toBe(
            next.url +
              '/intercepting-routes-dynamic-prerendered/photos/1' +
              (trailingSlash ? '/' : '')
          )
        })
      })

      test.describe('route intercepting with dynamic optional catch-all routes', () => {
        test('should render intercepted route', async ({ browser }) => {
          await openPage(
            browser,
            next,
            `/intercepting-routes-dynamic-catchall/photos${trailingSlash ? '/' : ''}`
          )

          // Check if navigation to modal route works
          await check(
            () =>
              clickForText(
                browser,
                `[href="/intercepting-routes-dynamic-catchall/photos/optional-catchall/123${trailingSlash ? '/' : ''}"]`,
                '#optional-catchall-intercept-page'
              ),
            'Intercepted Page'
          )

          // Check if url matches even though it was intercepted.
          await check(
            () => browser.url(),
            next.url +
              '/intercepting-routes-dynamic-catchall/photos/optional-catchall/123' +
              (trailingSlash ? '/' : '')
          )

          // Trigger a refresh, this should load the normal page, not the modal.
          await check(
            () => reloadForText(browser, '#optional-catchall-regular-page'),
            'Regular Page'
          )

          // Check if the url matches still.
          await check(
            () => browser.url(),
            next.url +
              '/intercepting-routes-dynamic-catchall/photos/optional-catchall/123' +
              (trailingSlash ? '/' : '')
          )
        })
      })

      test.describe('route intercepting with dynamic catch-all routes', () => {
        test('should render intercepted route', async ({ browser }) => {
          await openPage(
            browser,
            next,
            `/intercepting-routes-dynamic-catchall/photos${trailingSlash ? '/' : ''}`
          )

          // Check if navigation to modal route works
          await check(
            () =>
              clickForText(
                browser,
                `[href="/intercepting-routes-dynamic-catchall/photos/catchall/123${trailingSlash ? '/' : ''}"]`,
                '#catchall-intercept-page'
              ),
            'Intercepted Page'
          )

          // Check if url matches even though it was intercepted.
          await check(
            () => browser.url(),
            next.url +
              '/intercepting-routes-dynamic-catchall/photos/catchall/123' +
              (trailingSlash ? '/' : '')
          )

          // Trigger a refresh, this should load the normal page, not the modal.
          await check(() => reloadForText(browser, '#catchall-regular-page'), 'Regular Page')

          // Check if the url matches still.
          await check(
            () => browser.url(),
            next.url +
              '/intercepting-routes-dynamic-catchall/photos/catchall/123' +
              (trailingSlash ? '/' : '')
          )
        })
      })
    }

    test.describe('route intercepting', () => {
      if (!isNextDev || devShard === 'basic') registerBasicRoutes()
      if (includeDynamic) registerDynamicParams()

      if (isNextStart) {
        test('should not have /default paths in the prerender manifest', async () => {
          const prerenderManifest = JSON.parse(
            await next.call<string>('readFile', '.next/prerender-manifest.json')
          )

          const routes = Object.keys(prerenderManifest.routes)

          for (const route of routes) {
            expect(route.endsWith('/default')).toBe(false)
          }
        })
      }
    })

    function registerBasicRoutes() {
      test('should render intercepted route', async ({ browser }) => {
        await openPage(browser, next, `/intercepting-routes/feed${trailingSlash ? '/' : ''}`)

        // Check if navigation to modal route works.
        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-routes/feed/photos/1${trailingSlash ? '/' : ''}"]`,
              '#photo-intercepted-1'
            ),
          'Photo INTERCEPTED 1'
        )

        // Check if intercepted route was rendered while existing page content was removed.
        // Content would only be preserved when combined with parallel routes.
        // await check(() => readText(browser, '#feed-page')).not.toBe('Feed')

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes/feed/photos/1' + (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(() => reloadForText(browser, '#photo-page-1'), 'Photo PAGE 1')

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes/feed/photos/1' + (trailingSlash ? '/' : '')
        )
      })

      test('should render an intercepted route from a slot', async ({ browser }) => {
        await openPage(browser, next, '/')

        await check(() => waitForText(browser, '#default-slot'), 'default from @slot')

        await check(
          () =>
            clickForText(
              browser,
              `[href="/nested${trailingSlash ? '/' : ''}"]`,
              '#interception-slot'
            ),
          'interception from @slot/nested'
        )

        // Check if the client component is rendered
        await check(() => waitForText(browser, '#interception-slot-client'), 'client component')

        await check(() => reloadForText(browser, '#nested'), 'hello world from /nested')
      })

      test('should render an intercepted route at the top level from a nested path', async ({
        browser,
      }) => {
        await openPage(browser, next, `/nested-link${trailingSlash ? '/' : ''}`)

        await check(() => waitForText(browser, '#default-slot'), 'default from @slot')

        await check(
          () =>
            clickForText(
              browser,
              `[href="/nested${trailingSlash ? '/' : ''}"]`,
              '#interception-slot'
            ),
          'interception from @slot/nested'
        )

        await check(() => reloadForText(browser, '#nested'), 'hello world from /nested')
      })

      test('should render intercepted route from a nested route', async ({ browser }) => {
        await openPage(browser, next, `/intercepting-routes/feed/nested${trailingSlash ? '/' : ''}`)

        // Check if navigation to modal route works.
        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-routes/feed/photos/1${trailingSlash ? '/' : ''}"]`,
              '#photo-intercepted-1'
            ),
          'Photo INTERCEPTED 1'
        )

        // Check if intercepted route was rendered while existing page content was removed.
        // Content would only be preserved when combined with parallel routes.
        // await check(() => readText(browser, '#feed-page')).not.toBe('Feed')

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes/feed/photos/1' + (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(() => reloadForText(browser, '#photo-page-1'), 'Photo PAGE 1')

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url + '/intercepting-routes/feed/photos/1' + (trailingSlash ? '/' : '')
        )
      })

      test('should re-render the layout on the server when it had a default child route', async ({
        browser,
      }) => {
        await openPage(browser, next, `/parallel-non-intercepting${trailingSlash ? '/' : ''}`)

        // check if the default view loads
        await check(() => waitForText(browser, '#default-parallel'), 'default view for parallel')

        // check that navigating to /foo re-renders the layout to display @parallel/foo
        await check(
          () =>
            clickForText(
              browser,
              `[href="/parallel-non-intercepting/foo${trailingSlash ? '/' : ''}"]`,
              '#parallel-foo'
            ),
          'parallel for foo'
        )

        // check that navigating to /foo also re-renders the base children
        await check(() => readText(browser, '#children-foo'), 'foo')
      })

      test('should render modal when paired with parallel routes', async ({ browser }) => {
        await openPage(
          browser,
          next,
          `/intercepting-parallel-modal/vercel${trailingSlash ? '/' : ''}`
        )
        // Check if navigation to modal route works.
        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-parallel-modal/photo/1${trailingSlash ? '/' : ''}"]`,
              '#photo-modal-1'
            ),
          'Photo MODAL 1'
        )

        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-parallel-modal/photo/2${trailingSlash ? '/' : ''}"]`,
              '#photo-modal-2'
            ),
          'Photo MODAL 2'
        )

        // Check if modal was rendered while existing page content is preserved.
        await check(() => readText(browser, '#user-page'), 'Feed for vercel')

        // Check if url matches even though it was intercepted.
        await check(
          () => browser.url(),
          next.url + '/intercepting-parallel-modal/photo/2' + (trailingSlash ? '/' : '')
        )

        // Trigger a refresh, this should load the normal page, not the modal.
        await check(() => reloadForText(browser, '#photo-page-2'), 'Photo PAGE 2')

        // Check if the url matches still.
        await check(
          () => browser.url(),
          next.url + '/intercepting-parallel-modal/photo/2' + (trailingSlash ? '/' : '')
        )
      })

      test('should support intercepting with beforeFiles rewrites', async ({ browser }) => {
        await openPage(browser, next, `/foo${trailingSlash ? '/' : ''}`)

        await check(
          () =>
            clickForText(browser, `[href="/photos${trailingSlash ? '/' : ''}"]`, '#intercepted'),
          'intercepted'
        )
      })
    }

    function registerDynamicParams() {
      test('should support intercepting local dynamic sibling routes', async ({ browser }) => {
        await openPage(browser, next, `/intercepting-siblings${trailingSlash ? '/' : ''}`)

        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-siblings/1${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '1'
        )
        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-siblings/2${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '2'
        )
        await check(
          () =>
            clickForText(
              browser,
              `[href="/intercepting-siblings/3${trailingSlash ? '/' : ''}"]`,
              '#intercepted-sibling'
            ),
          '3'
        )

        await openPage(browser, next, `/intercepting-siblings/1${trailingSlash ? '/' : ''}`)

        await check(() => waitForText(browser, '#main-slot'), '1')
      })

      test('should intercept on routes that contain hyphenated/special dynamic params', async ({
        browser,
      }) => {
        await openPage(
          browser,
          next,
          `/interception-route-special-params/some-random-param${trailingSlash ? '/' : ''}`
        )

        await click(
          browser,
          `[href="/interception-route-special-params/some-random-param/some-page${trailingSlash ? '/' : ''}"]`
        )

        const interceptionText =
          'Hello from [this-is-my-route]/@intercept/some-page. Param: some-random-param'
        const pageText = 'Hello from [this-is-my-route]/some-page. Param: some-random-param'

        await retry(async () => {
          expect(await readText(browser, 'body')).toContain(interceptionText)

          expect(await readText(browser, 'body')).not.toContain(pageText)
        })

        await browser.reload()

        await retry(async () => {
          expect(await readText(browser, 'body')).toContain(pageText)

          expect(await readText(browser, 'body')).not.toContain(interceptionText)
        })
      })
    }
  })
}
