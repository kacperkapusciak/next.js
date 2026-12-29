// Ported from test/e2e/app-dir/fallback-shells/fallback-shells.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage, openPageWithResponse, browserLogs } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

// `assertNoConsoleErrors()`, for pages opened with `recordLogs`.
async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter(
    ({ source, message }) =>
      source === 'warning' ||
      (source === 'error' &&
        // These are expected when we visit 404 pages.
        !message.startsWith('Failed to load resource: the server responded with a status of 404'))
  )
  expect(warningsAndErrors).toEqual([])
}

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('fallback-shells', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/fallback-shells/fallback-shells.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('without IO', () => {
    test('should start and not postpone the response', async ({ browser }) => {
      const response = await openPageWithResponse(browser, next, '/without-io/world')

      await expect(browser.locator('#slug').first()).toHaveText('Hello /world')
      const headers = response.headers()

      // If we didn't use the fallback shell, then we didn't postpone the
      // response, and therefore shouldn't have sent the postponed header.
      expect(headers['x-nextjs-postponed']).not.toBe('1')
    })

    // Coverage for the head (metadata) surviving hydration of a fallback
    // shell page for an uncovered param: the title must be correct after
    // hydration, the head must be included in prefetched data, and a return
    // navigation must use the client cache. With onMiss, a prefetch fills
    // that cache after the initial dynamic response.
    //
    // NOTE: This does not exercise the client resume path
    // (createInitialRSCPayloadFromFallbackPrerender). In deployed
    // environments an uncovered param is rendered on demand, either blocking
    // or dynamically with onMiss. `next start` renders uncovered params on
    // demand as well. The resume script is only present in the build-time
    // fallback shell artifact.
    test.describe('with metadata', () => {
      if (isNextDev) {
        // Fallback shells (and prefetching) only exist in production builds.
        test('disabled in development', () => {})
        return
      }

      test('preserves metadata when hydrating a fallback shell page', async ({ browser }) => {
        const onMiss = await gate(next, 'vercel && adapter && onMiss')
        let act!: ReturnType<typeof createRouterAct>
        const response = await openPageWithResponse(
          browser,
          next,
          '/without-io/with-metadata/world',
          {
            recordLogs: true,
            beforePageLoad(page) {
              act = createRouterAct(page)
            },
          }
        )
        expect(response.headers()['x-nextjs-postponed']).not.toBe('1')
        await expect(browser.locator('#slug').first()).toHaveText('Hello /world')
        expect(await browser.evaluate('document.title')).toBe('Fallback Shell Metadata Title')

        // Prefetch the hub page. The head (title) should be included in the
        // prefetched data.
        await act(
          async () => {
            await browser
              .locator('input[data-link-accordion="/without-io/metadata-hub"]')
              .first()
              .click()
          },
          { includes: 'Metadata Hub Title' }
        )

        // Navigate to the hub. It was fully prefetched, so no additional
        // requests should be needed. This also proves hydration of the
        // initial page completed, since it requires the client router to
        // be interactive.
        await act(async () => {
          await browser.locator('a[href="/without-io/metadata-hub"]').first().click()
        }, 'no-requests')
        await expect(browser.locator('#hub').first()).toHaveText('Metadata hub page content')
        expect(await browser.evaluate('document.title')).toBe('Metadata Hub Title')

        // With onMiss, the initial response was dynamic, so revealing the
        // link prefetches the completed prerender, including its head.
        // Otherwise hydration already populated this segment cache entry.
        await act(
          async () => {
            await browser
              .locator('input[data-link-accordion="/without-io/with-metadata/world"]')
              .first()
              .click()
          },
          onMiss ? { includes: 'Fallback Shell Metadata Title' } : 'no-requests'
        )
        await act(async () => {
          await browser.locator('a[href="/without-io/with-metadata/world"]').first().click()
        }, 'no-requests')
        await expect(browser.locator('#slug').first()).toHaveText('Hello /world')
        expect(await browser.evaluate('document.title')).toBe('Fallback Shell Metadata Title')
        await assertNoConsoleErrors(browser)
      })
    })
  })

  test.describe('with cached IO', () => {
    test.describe('with generateStaticParams', () => {
      test.describe('and the page wrapped in Suspense', () => {
        test.describe('and the params accessed in the cached page', () => {
          test('resumes a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).toBe('1')
            }
          })

          test('does not produce hydration errors when resuming a fallback shell containing a layout with unused params', async ({
            browser,
          }) => {
            await openPage(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-in-page/bar',
              { pushErrorAsConsoleLog: true }
            )

            // There should also be no hydration errors due to a buildtime date
            // being replaced by a new runtime date.
            await assertNoConsoleErrors(browser)
          })

          // TODO: To be implemented in NAR-136.
          test.skip('includes a cached layout with unused params in the fallback shell', async ({
            browser,
          }) => {
            await openPage(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-in-page/bar'
            )

            await browser.locator('#layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#layout').first().textContent()

            // When prerendered, this should be restored from the RDC during the
            // resume of the fallback shell, so it should be "buildtime". If the
            // layout is unexpectedly a cache miss, then it will be "runtime".
            expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')
          })

          // TODO: Activate for deploy tests once background revalidation for
          // prerendered pages is not triggered anymore on the first visit.
          if (!isNextDeploy) {
            test('shares a cached parent layout between a prerendered route shell and the fallback shell', async ({
              browser,
            }) => {
              // `/foo` was prerendered
              await openPage(
                browser,
                next,
                '/with-cached-io/with-static-params/with-suspense/params-in-page/foo'
              )

              await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
              const layoutDateRouteShell = await browser
                .locator('#root-layout')
                .first()
                .textContent()

              expect(layoutDateRouteShell).toContain(isNextDev ? 'runtime' : 'buildtime')

              await openPage(
                browser,
                next,
                new URL(
                  // Use a unique slug so earlier tests don't upgrade this route.
                  `/with-cached-io/with-static-params/with-suspense/params-in-page/baz`,
                  next.url
                ).href
              )

              await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
              const layoutDateFallbackShell = await browser
                .locator('#root-layout')
                .first()
                .textContent()

              expect(layoutDateRouteShell).toContain(isNextDev ? 'runtime' : 'buildtime')

              expect(layoutDateFallbackShell).toBe(layoutDateRouteShell)
            })

            // TODO: To be implemented in NAR-136.
            test.skip('shares a cached layout with unused params between a prerendered route shell and the fallback shell', async ({
              browser,
            }) => {
              // `/foo` was prerendered
              await openPage(
                browser,
                next,
                '/with-cached-io/with-static-params/with-suspense/params-in-page/foo'
              )

              await browser.locator('#layout').first().waitFor({ timeout: 5_000 })
              const layoutDateRouteShell = await browser.locator('#layout').first().textContent()

              expect(layoutDateRouteShell).toContain(isNextDev ? 'runtime' : 'buildtime')

              // `/bar` was not prerendered, and thus resumes the fallback shell.
              await openPage(
                browser,
                next,
                new URL(
                  '/with-cached-io/with-static-params/with-suspense/params-in-page/bar',
                  next.url
                ).href
              )

              await browser.locator('#layout').first().waitFor({ timeout: 5_000 })
              const layoutDateFallbackShell = await browser.locator('#layout').first().textContent()

              expect(layoutDateRouteShell).toContain(isNextDev ? 'runtime' : 'buildtime')

              expect(layoutDateFallbackShell).toBe(layoutDateRouteShell)
            })
          }
        })

        test.describe('and the params accessed in cached non-page function', () => {
          test('resumes a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-not-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).toBe('1')
            }
          })
        })

        test.describe('and params.then/catch/finally passed to a cached function', () => {
          test('resumes a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-then-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).toBe('1')
            }
          })
        })

        test.describe('and the params transformed with an async function and then passed to a cached function', () => {
          test('resumes a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/with-suspense/params-transformed/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).toBe('1')
            }
          })
        })
      })

      test.describe('and the page not wrapped in Suspense', () => {
        test.describe('and the params accessed in the cached page', () => {
          test('does not resume a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/without-suspense/params-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain('runtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).not.toBe('1')
            }
          })

          // TODO: Re-enable as deploy test when (potential) infra issue is
          // resolved.
          if (!isNextDeploy) {
            test('does not render a fallback shell when using a params placeholder', async ({
              browser,
            }) => {
              // This should trigger a blocking prerender of the route shell.
              const response = await openPageWithResponse(
                browser,
                next,
                '/with-cached-io/with-static-params/without-suspense/params-in-page/[slug]'
              )

              expect(response.status()).toBe(200)

              // This should render the encoded param in the route shell, and not
              // interpret the param as a fallback param, and subsequently try to
              // render the fallback shell instead, which would fail because of the
              // missing parent suspense boundary.
              await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
              const lastModified = await browser.locator('#last-modified').first().textContent()
              expect(lastModified).toContain('Page /%5Bslug%5D')
              expect(lastModified).toContain('runtime')
            })
          }
        })

        test.describe('and the params accessed in a cached non-page function', () => {
          test('does not resume a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/without-suspense/params-not-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain('runtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).not.toBe('1')
            }
          })
        })

        test.describe('and params.then/catch/finally passed to a cached function', () => {
          test('does not resume a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/without-suspense/params-then-in-page/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain('runtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).not.toBe('1')
            }
          })
        })

        test.describe('and the params transformed with an async function and then passed to a cached function', () => {
          test('does not resume a postponed fallback shell', async ({ browser }) => {
            const response = await openPageWithResponse(
              browser,
              next,
              '/with-cached-io/with-static-params/without-suspense/params-transformed/bar'
            )

            await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
            const lastModified = await browser.locator('#last-modified').first().textContent()
            expect(lastModified).toContain('Page /bar')
            expect(lastModified).toContain('runtime')

            await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
            const layout = await browser.locator('#root-layout').first().textContent()
            expect(layout).toContain('runtime')

            const headers = response.headers()

            if (isNextStart) {
              expect(headers['x-nextjs-postponed']).not.toBe('1')
            }
          })
        })
      })
    })

    test.describe('without generateStaticParams', () => {
      test.describe('and the params accessed in the cached page', () => {
        test('resumes a postponed fallback shell', async ({ browser }) => {
          const response = await openPageWithResponse(
            browser,
            next,
            '/with-cached-io/without-static-params/params-in-page/foo'
          )

          await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
          const lastModified = await browser.locator('#last-modified').first().textContent()
          expect(lastModified).toContain('Page /foo')
          expect(lastModified).toContain('runtime')

          await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
          const layout = await browser.locator('#root-layout').first().textContent()
          expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

          const headers = response.headers()

          if (isNextStart) {
            expect(headers['x-nextjs-postponed']).toBe('1')
          }
        })

        // TODO: To be implemented in NAR-136.
        test.skip('does not produce hydration errors when resuming a fallback shell containing a layout with unused params', async ({
          browser,
        }) => {
          await openPage(
            browser,
            next,
            '/with-cached-io/without-static-params/params-in-page/bar',
            { pushErrorAsConsoleLog: true }
          )

          // There should also be no hydration errors due to a buildtime date
          // being replaced by a new runtime date.
          await assertNoConsoleErrors(browser)
        })

        // TODO: To be implemented in NAR-136.
        test.skip('includes a cached layout with unused params in the fallback shell', async ({
          browser,
        }) => {
          await openPage(browser, next, '/with-cached-io/without-static-params/params-in-page/bar')

          await browser.locator('#layout').first().waitFor({ timeout: 5_000 })
          const layout = await browser.locator('#layout').first().textContent()

          // When prerendered, this should be restored from the RDC during the
          // resume of the fallback shell, so it should be "buildtime". If the
          // layout is unexpectedly a cache miss, then it will be "runtime".
          expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')
        })
      })

      test.describe('and the params accessed in cached non-page function', () => {
        test('resumes a postponed fallback shell', async ({ browser }) => {
          const response = await openPageWithResponse(
            browser,
            next,
            '/with-cached-io/without-static-params/params-not-in-page/foo'
          )

          await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
          const lastModified = await browser.locator('#last-modified').first().textContent()
          expect(lastModified).toContain('Page /foo')
          expect(lastModified).toContain('runtime')

          await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
          const layout = await browser.locator('#root-layout').first().textContent()
          expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

          const headers = response.headers()

          if (isNextStart) {
            expect(headers['x-nextjs-postponed']).toBe('1')
          }
        })
      })

      test.describe('and params.then/catch/finally passed to a cached function', () => {
        test('resumes a postponed fallback shell', async ({ browser }) => {
          const response = await openPageWithResponse(
            browser,
            next,
            '/with-cached-io/without-static-params/params-then-in-page/foo'
          )

          await browser.locator('#last-modified').first().waitFor({ timeout: 5_000 })
          const lastModified = await browser.locator('#last-modified').first().textContent()
          expect(lastModified).toContain('Page /foo')
          expect(lastModified).toContain('runtime')

          await browser.locator('#root-layout').first().waitFor({ timeout: 5_000 })
          const layout = await browser.locator('#root-layout').first().textContent()
          expect(layout).toContain(isNextDev ? 'runtime' : 'buildtime')

          const headers = response.headers()

          if (isNextStart) {
            expect(headers['x-nextjs-postponed']).toBe('1')
          }
        })
      })
    })
  })

  if (isNextStart) {
    test('should not log a HANGING_PROMISE_REJECTION error', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('HANGING_PROMISE_REJECTION')
    })
  }
})
