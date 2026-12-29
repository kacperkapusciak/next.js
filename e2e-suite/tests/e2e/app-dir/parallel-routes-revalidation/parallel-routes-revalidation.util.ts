import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { retry } from '../../element-reads.util.ts'
import { check, click, hasElement, readText, visible } from '../browser-steps.util.ts'

// Ports `test/e2e/app-dir/parallel-routes-revalidation-test-utils.ts`.

const isNextStart = process.env.NEXT_TEST_MODE === 'start'
export const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

type Group = 'revalidation' | 'interception' | 'regular' | 'dynamic'

export function runParallelRoutesRevalidationTests(source: string, group: Group | 'all') {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const includes = (testGroup: Group) => group === 'all' || group === testGroup

  if (includes('revalidation')) {
    // This test is skipped when deployed as it relies on a shared data store
    // For testing purposes we just use an in-memory object, but when deployed
    // this could hit a separate lambda instance that won't share the same reference
    if (!isNextDeploy) {
      test('should submit the action and revalidate the page data', async ({ browser }) => {
        await openPage(browser, next, '/prr')
        await check(() => hasElement(browser, '#create-entry'), false)

        // there shouldn't be any data yet
        expect(await browser.locator('#entries li').count()).toBe(0)

        await click(browser, "[href='/prr/revalidate-modal']")

        await check(() => hasElement(browser, '#create-entry'), true)

        await click(browser, '#create-entry')

        // we created an entry and called revalidate, so we should have 1 entry
        await retry(async () => {
          expect(await browser.locator('#entries li').count()).toBe(1)
        })

        await click(browser, '#create-entry')

        // we created an entry and called revalidate, so we should have 2 entries
        await retry(async () => {
          expect(await browser.locator('#entries li').count()).toBe(2)
        })

        await click(browser, "[href='/prr']")

        // following a link back to `/` should close the modal
        await check(() => hasElement(browser, '#create-entry'), false)
        await check(() => readText(browser, 'body'), /Current Data/)
      })
    }

    test('refreshes a retained slot using its original URL after multiple navigations', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prr/retained-search/one?value=first')
      const originalRender = await readText(browser, '#retained-render')
      expect(await readText(browser, '#retained-value')).toBe('first')

      for (const [page, value] of [
        ['two', 'second'],
        ['three', 'third'],
      ]) {
        await click(browser, `a[href="/prr/retained-search/${page}?value=${value}"]`)
        await retry(async () => {
          expect(await readText(browser, '#active-page')).toBe(page)
        })
        expect(await readText(browser, '#retained-value')).toBe('first')
        expect(await readText(browser, '#retained-render')).toBe(originalRender)
      }

      await click(browser, '#refresh-button')
      await retry(async () => {
        expect(await readText(browser, '#retained-render')).not.toBe(originalRender)
      })
      expect(await readText(browser, '#retained-value')).toBe('first')
      expect(await readText(browser, '#active-page')).toBe('three')
      expect(new URL(await browser.url()).search).toBe('?value=third')
    })

    test('should handle router.refresh() when called in a slot', async ({ browser }) => {
      await openPage(browser, next, '/prr')
      await check(() => hasElement(browser, '#refresh-router'), false)
      await readText(browser, '#random-number')
      await click(browser, "[href='/prr/refresh-modal']")
      await check(() => hasElement(browser, '#refresh-router'), true)
      await click(browser, '#refresh-router')

      // The source compares two promises here, which always differ. The numbers
      // themselves do not: `/prr` is static in production.
      await readText(browser, '#random-number')

      await click(browser, "[href='/prr']")

      // following a link back to `/` should close the modal
      await check(() => hasElement(browser, '#create-entry'), false)
      await check(() => readText(browser, 'body'), /Current Data/)
    })

    test('should handle a redirect action when called in a slot', async ({ browser }) => {
      await openPage(browser, next, '/prr')
      await check(() => hasElement(browser, '#redirect'), false)
      await click(browser, "[href='/prr/redirect-modal']")
      await check(() => hasElement(browser, '#redirect'), true)
      await click(browser, '#redirect')

      await check(() => hasElement(browser, '#redirect'), false)
      await check(() => readText(browser, 'body'), /Current Data/)
    })
  }

  if (includes('interception')) {
    test.each([
      { path: '/prr/detail-page' },
      { path: '/prr/dynamic/foobar', param: 'foobar' },
      { path: '/prr/catchall/foobar', param: 'foobar' },
    ])(
      'should not trigger interception when calling router.refresh() on an intercepted route ($path)',
      async (route, { browser }) => {
        await openPage(browser, next, route.path)

        // directly loaded the detail page, so it should not be intercepted.
        expect(await readText(browser, '#detail-title')).toBe('Detail Page (Non-Intercepted)')
        const randomNumber = await readText(browser, '#random-number')

        // confirm that if the route contained a dynamic parameter, that it's reflected in the UI
        if (route.param) {
          expect(await readText(browser, '#params')).toBe(route.param)
        }

        // click the refresh button
        await click(browser, 'button')

        await retry(async () => {
          const newRandomNumber = await readText(browser, '#random-number')

          // we should have received a new random number, indicating the non-intercepted page was refreshed
          expect(randomNumber).not.toBe(newRandomNumber)

          // confirm that the page is still not intercepted
          expect(await readText(browser, '#detail-title')).toBe('Detail Page (Non-Intercepted)')

          // confirm the params (if previously present) are still present
          if (route.param) {
            expect(await readText(browser, '#params')).toBe(route.param)
          }
        })
      }
    )

    test('should not trigger full page when calling router.refresh() on an intercepted route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prr/dynamic')
      await click(browser, 'a')

      // we soft-navigated to the route, so it should be intercepted
      expect(await readText(browser, '#detail-title')).toBe('Detail Page (Intercepted)')
      const randomNumber = await readText(browser, '#random-number')

      // confirm the dynamic param is reflected in the UI
      expect(await readText(browser, '#params')).toBe('foobar')

      // click the refresh button
      await click(browser, 'button')

      await retry(async () => {
        // confirm that the intercepted page data was refreshed
        const newRandomNumber = await readText(browser, '#random-number')

        // confirm that the page is still intercepted
        expect(randomNumber).not.toBe(newRandomNumber)

        expect(await readText(browser, '#detail-title')).toBe('Detail Page (Intercepted)')

        // confirm the paramsare still present
        expect(await readText(browser, '#params')).toBe('foobar')
      })
    })

    test('should not trigger the intercepted route when lazy-fetching missing data', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prr')

      // trigger the interception page
      await click(browser, "[href='/prr/detail-page']")

      // we should see the intercepted page
      expect(await readText(browser, '#detail-title')).toBe('Detail Page (Intercepted)')

      // refresh the page
      await browser.reload()

      // we should see the detail page
      expect(await readText(browser, '#detail-title')).toBe('Detail Page (Non-Intercepted)')

      // go back to the previous page
      await browser.back()

      // reload the page, which will cause the router to no longer have cache nodes
      await browser.reload()
      // The history listener must be hydrated before going forward. Background
      // requests in development can prevent the network from becoming idle.
      await retry(async () => {
        expect(
          await browser.evaluate(
            () => (window as { __NEXT_HYDRATED?: boolean }).__NEXT_HYDRATED === true
          )
        ).toBe(true)
      })

      // go forward, this will trigger a lazy fetch for the missing data, and should restore the detail page
      await browser.forward()

      expect(await readText(browser, '#detail-title')).toBe('Detail Page (Non-Intercepted)')
    })
  }

  // This test is skipped when deployed as it relies on a shared data store
  // For testing purposes we just use an in-memory object, but when deployed
  // this could hit a separate lambda instance that won't share the same reference
  if (!isNextDeploy && includes('revalidation')) {
    test('should refresh the correct page when a server action triggers a redirect', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prr/redirect')
      await click(browser, 'button')

      await click(browser, "[href='/prr/revalidate-modal']")

      await check(() => hasElement(browser, '#create-entry'), true)

      await click(browser, '#clear-entries')

      await retry(async () => {
        // confirm there aren't any entries yet
        expect(await browser.locator('#entries li').count()).toBe(0)
      })

      await click(browser, '#create-entry')

      await retry(async () => {
        // we created an entry and called revalidate, so we should have 1 entry
        expect(await browser.locator('#entries li').count()).toBe(1)
      })
    })
  }

  const refreshRoutes = [
    { basePath: '/prr/refreshing', label: 'regular', withSearchParams: false },
    { basePath: '/prr/refreshing', label: 'regular', withSearchParams: true },
    {
      basePath: '/prr/dynamic-refresh/foo',
      label: 'dynamic',
      withSearchParams: false,
    },
    {
      basePath: '/prr/dynamic-refresh/foo',
      label: 'dynamic',
      withSearchParams: true,
    },
  ] as const

  if (includes('regular') || includes('dynamic')) {
    for (const { basePath, label, withSearchParams } of refreshRoutes.filter((route) =>
      includes(route.label)
    )) {
      test.describe(`router.refresh (${label}) - searchParams: ${withSearchParams}`, () => {
        test('should correctly refresh data for the intercepted route and previously active page slot', async ({
          browser,
        }) => {
          await openPage(browser, next, basePath)
          let initialSearchParams: string | undefined

          if (withSearchParams) {
            // add some search params prior to proceeding
            await click(browser, '#update-search-params')

            await retry(async () => {
              initialSearchParams = await readText(browser, '#search-params')
              expect(initialSearchParams).toMatch(/^Params: "0\.\d+"$/)
            })
          }

          let initialRandomNumber = await readText(browser, '#random-number')
          await click(browser, `[href='${basePath}/login']`)

          // interception modal should be visible
          let initialModalRandomNumber = await readText(browser, '#modal-random')

          // trigger a refresh
          await click(browser, '#refresh-button')

          await retry(async () => {
            const newRandomNumber = await readText(browser, '#random-number')
            const newModalRandomNumber = await readText(browser, '#modal-random')
            expect(initialRandomNumber).not.toBe(newRandomNumber)
            expect(initialModalRandomNumber).not.toBe(newModalRandomNumber)

            // reset the initial values to be the new values, so that we can verify the revalidate case below.
            initialRandomNumber = newRandomNumber
            initialModalRandomNumber = newModalRandomNumber
          })

          // trigger a revalidate
          await click(browser, '#revalidate-button')

          await retry(async () => {
            const newRandomNumber = await readText(browser, '#random-number')
            const newModalRandomNumber = await readText(browser, '#modal-random')
            expect(initialRandomNumber).not.toBe(newRandomNumber)
            expect(initialModalRandomNumber).not.toBe(newModalRandomNumber)

            if (withSearchParams) {
              // add additional search params in the new modal
              await click(browser, '#update-search-params-modal')
              expect(await readText(browser, '#search-params-modal')).toMatch(/^Params: "0\.\d+"$/)

              // make sure the old params are still there too
              expect(await readText(browser, '#search-params')).toBe(initialSearchParams!)
            }
          })

          // reload the page, triggering which will remove the interception route and show the full page
          await browser.reload()

          const initialLoginPageRandomNumber = await readText(browser, '#login-page-random')

          // trigger a refresh
          await click(browser, '#refresh-button')

          await retry(async () => {
            const newLoginPageRandomNumber = await readText(browser, '#login-page-random')

            expect(newLoginPageRandomNumber).not.toBe(initialLoginPageRandomNumber)
          })
        })

        test('should correctly refresh data for previously intercepted modal and active page slot', async ({
          browser,
        }) => {
          await openPage(browser, next, basePath)

          await click(browser, `[href='${basePath}/login']`)

          // interception modal should be visible
          let initialModalRandomNumber = await readText(browser, '#modal-random')

          await click(browser, `[href='${basePath}/other']`)
          // data for the /other page should be visible

          let initialOtherPageRandomNumber = await readText(browser, '#other-page-random')

          // trigger a refresh
          await click(browser, '#refresh-button')

          await retry(async () => {
            const newModalRandomNumber = await readText(browser, '#modal-random')

            const newOtherPageRandomNumber = await readText(browser, '#other-page-random')
            expect(initialModalRandomNumber).not.toBe(newModalRandomNumber)
            expect(initialOtherPageRandomNumber).not.toBe(newOtherPageRandomNumber)
            // reset the initial values to be the new values, so that we can verify the revalidate case below.
            initialOtherPageRandomNumber = newOtherPageRandomNumber
            initialModalRandomNumber = newModalRandomNumber
          })

          // trigger a revalidate
          await click(browser, '#revalidate-button')

          await retry(async () => {
            const newModalRandomNumber = await readText(browser, '#modal-random')

            const newOtherPageRandomNumber = await readText(browser, '#other-page-random')
            expect(initialModalRandomNumber).not.toBe(newModalRandomNumber)
            expect(initialOtherPageRandomNumber).not.toBe(newOtherPageRandomNumber)
          })
        })
      })
    }
  }

  if (includes('revalidation')) {
    test.describe('server action revalidation', () => {
      test('handles refreshing when multiple parallel slots are active', async ({ browser }) => {
        await openPage(browser, next, '/prr/nested-revalidate')

        const currentPageTime = await readText(browser, '#page-now')

        expect(await hasElement(browser, '#modal')).toBe(false)
        expect(await hasElement(browser, '#drawer')).toBe(false)

        // renders the drawer parallel slot
        await click(browser, "[href='/prr/nested-revalidate/drawer']")
        await visible(browser, '#drawer', 10_000)

        // renders the modal slot
        await click(browser, "[href='/prr/nested-revalidate/modal']")
        await visible(browser, '#modal', 10_000)

        // Both should be visible, despite only one "matching"
        expect(await hasElement(browser, '#modal')).toBe(true)
        expect(await hasElement(browser, '#drawer')).toBe(true)

        // grab the current time of the drawer
        const currentDrawerTime = await readText(browser, '#drawer-now')

        // trigger the revalidation action in the modal.
        await click(browser, '#modal-submit-button')

        await retry(async () => {
          // Revalidation should close the modal
          expect(await hasElement(browser, '#modal')).toBe(false)

          // But the drawer should still be open
          expect(await hasElement(browser, '#drawer')).toBe(true)

          // And the drawer should have a new time
          expect(await readText(browser, '#drawer-now')).not.toEqual(currentDrawerTime)

          // And the underlying page should have a new time
          expect(await readText(browser, '#page-now')).not.toEqual(currentPageTime)
        })
      })

      // TODO(client-segment-cache): Refactor this test to not rely on prefetching implementation details
      test(
        'should not trigger a refresh for the page that is being redirected to',
        { skip: 'relies on prefetching implementation details' },
        async ({ browser }) => {
          const rscRequests: string[] = []
          const prefetchRequests: string[] = []
          await openPage(browser, next, '/prr/redirect', {
            beforePageLoad(page) {
              page.on('request', async (req) => {
                const headers = await req.allHeaders()
                if (headers['rsc']) {
                  const pathname = new URL(req.url()).pathname

                  if (headers['next-router-prefetch']) {
                    prefetchRequests.push(pathname)
                  } else {
                    rscRequests.push(pathname)
                  }
                }
              })
            },
          })

          await click(browser, 'button')
          await visible(browser, '#root-page', 10_000)
          await waitForIdleNetwork()

          await retry(async () => {
            if (!isNextDev) {
              expect(rscRequests.length).toBe(0)
            }

            if (isNextStart) {
              expect(prefetchRequests.length).toBe(4)
            }
          })
        }
      )
    })
  }
}
