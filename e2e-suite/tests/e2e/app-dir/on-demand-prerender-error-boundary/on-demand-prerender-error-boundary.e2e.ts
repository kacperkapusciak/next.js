// Ported from test/e2e/app-dir/on-demand-prerender-error-boundary/on-demand-prerender-error-boundary.test.ts
// Sandbox: fresh
import { randomUUID } from 'node:crypto'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate, forceGateLazy, gate } from '../../../../support/gate.ts'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, openPageWithResponse } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

function expectDirectives(header: string | null, directives: string[]) {
  const split = (header ?? '').split(',').map((directive) => directive.trim())
  expect(split).toEqual(expect.arrayContaining(directives))
  expect(split).toHaveLength(directives.length)
}

test.describe('on-demand-prerender-error-boundary', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/on-demand-prerender-error-boundary/on-demand-prerender-error-boundary.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    ['/prerendered', 'prerendered'],
    ['/on-demand', 'on-demand'],
    ['/global/prerendered', 'prerendered'],
    ['/global/on-demand', 'on-demand'],
  ])('renders %s', async (pathname, slug, { browser }) => {
    const response = await openPageWithResponse(browser, next, pathname)

    expect(response.status()).toBe(200)
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText(slug)
  })

  test.describe('partial prerender recovery', () => {
    test.beforeEach(() => forceGateLazy(next, 'prod && cacheComponents'))

    for (const withSuspense of [false, true]) {
      test(`recovers during the same request after a transient prerender error with Suspense=${withSuspense}`, async ({
        browser,
      }) => {
        const slug = `transient-${randomUUID()}`
        const pathname = `/partial/${withSuspense ? 'suspense-' : ''}${slug}`
        const message = `Transient prerender error: ${pathname}`
        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')
        let documentRequests = 0
        const response = await openPageWithResponse(browser, next, pathname, {
          extraHTTPHeaders: { 'accept-language': 'en-GB' },
          beforePageLoad(page) {
            page.on('request', (request) => {
              if (request.isNavigationRequest() && new URL(request.url()).pathname === pathname) {
                documentRequests++
              }
            })
          },
        })
        expect(response.status()).toBe(500)
        expectDirectives(
          response.headers()['cache-control'],
          usesGenericErrorPage
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['private', 'no-cache', 'no-store', 'max-age=0', 'must-revalidate']
        )

        if (!usesGenericErrorPage) {
          expect(await response.text()).toContain('Recovered during resume')
        }

        await expect(async () => {
          const body = await browser.locator('body').first().textContent()
          expect(body).not.toContain(message)
          if (usesGenericErrorPage) {
            expect(body).toContain('A server error occurred. Reload to try again.')
          } else {
            await browser.locator('#content').waitFor({ timeout: 5_000 })
            await expect(browser.locator('#content')).toHaveText('Recovered during resume')
            await browser.locator('#request-content').waitFor({ timeout: 5_000 })
            await expect(browser.locator('#request-content')).toHaveText('en-GB')
            expect(body).not.toContain('Partial prerender error boundary')
          }
        }).toPass({ timeout: 3_000 })
        expect(documentRequests).toBe(1)

        await expect(async () => {
          const report = await fetch(
            `${next.url}/test-data?key=${encodeURIComponent(`report-${pathname}`)}`
          )
          expect(report.status).toBe(200)
          expect(await report.json()).toMatchObject({
            message,
            request: { path: pathname, method: 'GET' },
            context: {
              routerKind: 'App Router',
              routeType: 'render',
              routePath: expect.stringMatching(/^\/partial\/\[slug\](?:\/page)?$/),
            },
          })
        }).toPass({ timeout: 30_000 })
      })

      test(`recovers at the same URL and retains the successful page with Suspense=${withSuspense}`, async ({
        browser,
      }) => {
        const key = `recovery-${randomUUID()}`
        const pathname = `/partial/${withSuspense ? 'suspense-' : ''}${key}`
        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')

        for (const [value, status, language] of [
          ['error', 500, 'en-GB'],
          ['ready', 200, 'de-DE'],
          ['error', 200, 'fr-FR'],
        ] as const) {
          await setData(key, value)
          const response = await openPageWithResponse(browser, next, pathname, {
            extraHTTPHeaders: { 'accept-language': language },
          })
          expect(response.status()).toBe(status)
          if (status === 500 && !usesGenericErrorPage) {
            expectDirectives(response.headers()['cache-control'], [
              'private',
              'no-cache',
              'no-store',
              'max-age=0',
              'must-revalidate',
            ])
          }
          await expect(async () => {
            if (status === 500) {
              await expect(browser.locator('body').first()).toContainText(
                usesGenericErrorPage
                  ? 'A server error occurred. Reload to try again.'
                  : 'Partial prerender error boundary'
              )
            } else {
              await browser.locator('#content').waitFor({ timeout: 5_000 })
              await expect(browser.locator('#content')).toHaveText('ready')
            }
            if (status !== 500 || !usesGenericErrorPage) {
              await browser.locator('#request-content').waitFor({ timeout: 5_000 })
              await expect(browser.locator('#request-content')).toHaveText(language)
            }
          }).toPass({ timeout: 3_000 })
        }
      })

      test(`reports the original partial prerender error and route context with Suspense=${withSuspense}`, async ({
        browser,
      }) => {
        const slug = `reported-${randomUUID()}`
        const pathname = `/partial/${withSuspense ? 'suspense-' : ''}${slug}`
        const message = `Reported partial prerender error: ${slug}`
        const response = await openPageWithResponse(browser, next, pathname, {
          extraHTTPHeaders: { 'accept-language': 'en-GB' },
        })
        expect(response.status()).toBe(500)
        expect(await browser.locator('body').first().textContent()).not.toContain(message)
        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')
        if (!usesGenericErrorPage) {
          await expect(async () => {
            await expect(browser.locator('body').first()).toContainText(
              'Partial prerender error boundary'
            )
            await browser.locator('#request-content').waitFor({ timeout: 5_000 })
            await expect(browser.locator('#request-content')).toHaveText('en-GB')
          }).toPass({ timeout: 3_000 })
        }

        await expect(async () => {
          const report = await fetch(
            `${next.url}/test-data?key=${encodeURIComponent(`report-${pathname}`)}`
          )
          expect(report.status).toBe(200)
          expect(await report.json()).toMatchObject({
            message,
            request: { path: pathname, method: 'GET' },
            context: {
              routerKind: 'App Router',
              routeType: 'render',
              routePath: expect.stringMatching(/^\/partial\/\[slug\](?:\/page)?$/),
            },
          })
        }).toPass({ timeout: 30_000 })
      })
    }

    for (const slug of ['suspense-error', 'error']) {
      test(`renders ${slug} and its dynamic sibling after a failed prefetch`, async ({
        browser,
      }) => {
        const pathname = `/partial/${slug}`
        await openPage(browser, next, '/partial', {
          extraHTTPHeaders: { 'accept-language': 'en-GB' },
        })
        const page = livePage()
        const act = createRouterAct(page, { allowErrorStatusCodes: [500] })
        await act(async () => {
          await browser
            .locator(`input[data-link-accordion="${pathname}"]`)
            .first()
            .click({ timeout: 5_000 })
        })

        // Failed Flight responses cause an MPA navigation, outside act.
        await browser.locator(`a[href="${pathname}"]`).first().click({ timeout: 5_000 })
        await page.waitForURL((url) => url.pathname === pathname, {
          timeout: 30_000,
        })
        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')
        await expect(async () => {
          await expect(browser.locator('body').first()).toContainText(
            usesGenericErrorPage
              ? 'A server error occurred. Reload to try again.'
              : 'Partial prerender error boundary'
          )
          if (!usesGenericErrorPage) {
            await browser.locator('#request-content').waitFor({ timeout: 5_000 })
            await expect(browser.locator('#request-content')).toHaveText('en-GB')
          }
        }).toPass({ timeout: 3_000 })
      })
    }

    for (const [slug, status, expectedText] of [
      ['healthy', 200, 'Healthy page'],
      ['suspense-error', 500, 'Partial prerender error boundary'],
      ['error', 500, 'Partial prerender error boundary'],
      ['suspense-missing', 404, 'Partial prerender not-found boundary'],
      ['missing', 404, 'Partial prerender not-found boundary'],
    ] as const) {
      test(`resumes ${slug} with the current request outside the page boundary`, async ({
        browser,
      }) => {
        const usesGenericErrorPage = status === 500 && (await gate(next, 'deploy && !adapter'))

        for (const language of ['en-GB', 'de-DE']) {
          const response = await openPageWithResponse(browser, next, `/partial/${slug}`, {
            extraHTTPHeaders: { 'accept-language': language },
          })
          expect(response.status()).toBe(status)
          if (status === 500 && !usesGenericErrorPage) {
            expectDirectives(response.headers()['cache-control'], [
              'private',
              'no-cache',
              'no-store',
              'max-age=0',
              'must-revalidate',
            ])
          }

          await expect(async () => {
            await expect(browser.locator('body').first()).toContainText(
              usesGenericErrorPage ? 'A server error occurred. Reload to try again.' : expectedText
            )
            if (!usesGenericErrorPage) {
              await browser.locator('#request-content').waitFor({ timeout: 5_000 })
              await expect(browser.locator('#request-content')).toHaveText(language)
            }
          }).toPass({ timeout: 3_000 })
        }
      })
    }
  })

  async function setData(key: string, value: string) {
    const pathname = `/test-data?key=${encodeURIComponent(key)}`
    const invalidation = await fetch(next.url + pathname, { method: 'DELETE' })
    expect(invalidation.status).toBe(204)

    // The platform can finish invalidation and cache writes after the response.
    await expect(async () => {
      const fill = await fetch(next.url + pathname, { method: 'POST', body: value })
      expect(fill.status).toBe(200)
      expect(await fill.text()).toBe(value)

      const read = await fetch(next.url + pathname)
      expect(read.status).toBe(200)
      expect(await read.text()).toBe(value)
    }).toPass({ timeout: 30_000 })
  }

  test(
    'recovers at the same URL without invalidating the failed page',
    { skip: forceGate('prod') },
    async ({ browser }) => {
      const key = `recovery-${randomUUID()}`
      const pathname = `/${key}`
      await setData(key, 'error')

      const response = await openPageWithResponse(browser, next, pathname)
      expect(response.status()).toBe(500)
      const expectedText = (await gate(next, 'deploy && !adapter'))
        ? 'A server error occurred. Reload to try again.'
        : 'Custom error boundary'
      await expect(browser.locator('body').first()).toContainText(expectedText)

      await setData(key, 'ready')
      const recovered = await openPageWithResponse(browser, next, pathname)
      expect(recovered.status()).toBe(200)
      await browser.locator('#content').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#content')).toHaveText('ready')

      await setData(key, 'error')
      const cached = await openPageWithResponse(browser, next, pathname)
      expect(cached.status()).toBe(200)
      await browser.locator('#content').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#content')).toHaveText('ready')
    }
  )

  test(
    'reports a failed background prerender while retaining the stale page',
    { skip: forceGate('prod') },
    async () => {
      const slug = `reported-revalidate-${randomUUID()}`
      const pathname = `/${slug}`
      await setData(slug, 'ready')

      const initial = await fetch(next.url + pathname)
      expect(initial.status).toBe(200)
      expect(await initial.text()).toContain('<p id="content">ready</p>')

      await setData(slug, 'error')
      await expect(async () => {
        const response = await fetch(next.url + pathname)
        expect(response.status).toBe(200)
        expect(await response.text()).toContain('<p id="content">ready</p>')

        const report = await fetch(
          `${next.url}/test-data?key=${encodeURIComponent(`report-${pathname}`)}`
        )
        expect(report.status).toBe(200)
        expect(await report.json()).toMatchObject({
          message: `Reported revalidation error: ${slug}`,
          request: { path: pathname, method: 'GET' },
          context: {
            routerKind: 'App Router',
            routeType: 'render',
            routePath: expect.stringMatching(/^\/\[slug\](?:\/page)?$/),
            revalidateReason: expect.stringMatching(/^(stale|on-demand)$/),
          },
        })
      }).toPass({ timeout: 30_000 })
    }
  )

  test(
    'delivers recovery without waiting for onRequestError to finish',
    { skip: forceGate('prod') },
    async () => {
      const slug = `reported-blocked-${randomUUID()}`
      const pathname = `/${slug}`
      const releaseKey = `release-${pathname}`
      await setData(releaseKey, 'pending')

      try {
        const response = await fetch(next.url + pathname, {
          signal: AbortSignal.timeout(30_000),
        })
        expect(response.status).toBe(500)
        expect(await response.text()).not.toBe('')

        await expect(async () => {
          const started = await fetch(
            `${next.url}/test-data?key=${encodeURIComponent(`started-${pathname}`)}`
          )
          expect(started.status).toBe(200)
          expect(await started.text()).toBe('started')
        }).toPass({ timeout: 30_000 })
      } finally {
        await setData(releaseKey, 'released')
      }

      await expect(async () => {
        const report = await fetch(
          `${next.url}/test-data?key=${encodeURIComponent(`report-${pathname}`)}`
        )
        expect(report.status).toBe(200)
        expect(await report.json()).toMatchObject({
          message: `Reported prerender error: ${slug}`,
          request: { path: pathname, method: 'GET' },
        })
      }).toPass({ timeout: 30_000 })
    }
  )

  test(
    'reports the original prerender error and route context to onRequestError',
    { skip: forceGate('prod') },
    async ({ browser }) => {
      const slug = `reported-${randomUUID()}`
      const pathname = `/${slug}`
      const message = `Reported prerender error: ${slug}`
      const response = await openPageWithResponse(browser, next, pathname)
      expect(response.status()).toBe(500)
      expect(await browser.locator('body').first().textContent()).not.toContain(message)

      await expect(async () => {
        const report = await fetch(
          `${next.url}/test-data?key=${encodeURIComponent(`report-${pathname}`)}`
        )
        expect(report.status).toBe(200)
        expect(await report.json()).toMatchObject({
          message,
          request: { path: pathname, method: 'GET' },
          context: {
            routerKind: 'App Router',
            routeType: 'render',
            // The renderer uses the route pattern; the handler uses its page
            // file.
            routePath: expect.stringMatching(/^\/\[slug\](?:\/page)?$/),
          },
        })
      }).toPass({ timeout: 30_000 })
    }
  )

  for (const [pathname, expected] of [
    ['/error', 'Custom error boundary'],
    ['/global/error', 'Custom global error boundary'],
  ]) {
    test(`renders an error response for ${pathname} when an on-demand prerender throws`, async ({
      browser,
    }) => {
      const response = await openPageWithResponse(browser, next, pathname)

      expect(response.status()).toBe(500)

      // The legacy builder replaces the error response with the generic error
      // page.
      const expectedText = (await gate(next, 'deploy && !adapter'))
        ? 'A server error occurred. Reload to try again.'
        : expected

      await expect(browser.locator('body').first()).toContainText(expectedText, { timeout: 3_000 })
    })
  }

  test.each([
    { api: 'headers', withSuspense: false },
    { api: 'headers', withSuspense: true },
    { api: 'no-store', withSuspense: false },
    { api: 'no-store', withSuspense: true },
  ])(
    'handles $api with Suspense=$withSuspense during on-demand prerendering',
    async ({ api, withSuspense }, { browser }) => {
      const pathname = `/${api}${withSuspense ? '-suspense' : ''}`
      const response = await openPageWithResponse(browser, next, pathname, {
        extraHTTPHeaders: { 'accept-language': 'en-GB' },
      })

      // `unstable_noStore()` is a no-op during Cache Components prerenders.
      const shouldSucceed = await gate(
        next,
        api === 'no-store' || withSuspense ? 'dev || cacheComponents' : 'dev'
      )

      expect(response.status()).toBe(shouldSucceed ? 200 : 500)

      if (shouldSucceed) {
        await browser.locator('#content').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#content')).toHaveText(
          api === 'headers' ? 'en-GB' : 'No-store content',
          { timeout: 3_000 }
        )
      } else {
        const expectedText = (await gate(next, 'deploy && !adapter'))
          ? 'A server error occurred. Reload to try again.'
          : 'Custom error boundary'

        await expect(browser.locator('body').first()).toContainText(expectedText, {
          timeout: 3_000,
        })
      }
    }
  )

  test.each([false, true])(
    'handles pending IO inside Suspense with a prerender bailout=%s',
    async (withBailout, { browser }) => {
      const pathname = `/io-suspense${withBailout ? '-error' : ''}`
      const response = await openPageWithResponse(browser, next, pathname)
      const shouldSucceed = await gate(next, withBailout ? 'dev' : 'dev || cacheComponents')
      expect(response.status()).toBe(shouldSucceed ? 200 : 500)

      if (shouldSucceed) {
        await browser.locator('#io-content').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#io-content')).toHaveText('Fetched content', {
          timeout: 3_000,
        })
      } else {
        const expectedText = (await gate(next, 'deploy && !adapter'))
          ? 'A server error occurred. Reload to try again.'
          : 'Custom error boundary'
        await expect(browser.locator('body').first()).toContainText(expectedText, {
          timeout: 3_000,
        })
      }
    }
  )

  for (const value of ['zero', 'false', 'empty-string', 'null', 'undefined']) {
    test(
      `returns an error response when a Client Component throws ${value} during SSR`,
      { skip: forceGate('prod') },
      async ({ browser }) => {
        const response = await openPageWithResponse(browser, next, `/ssr-${value}`)

        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')
        expect(response.status()).toBe(500)
        expectDirectives(
          response.headers()['cache-control'],
          usesGenericErrorPage
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['private', 'no-cache', 'no-store', 'max-age=0', 'must-revalidate']
        )

        const expectedText = usesGenericErrorPage
          ? 'A server error occurred. Reload to try again.'
          : 'Recovered in browser'

        await expect(browser.locator('body').first()).toContainText(expectedText, {
          timeout: 3_000,
        })
      }
    )
  }

  for (const order of [
    ['prefetch', 'document'],
    ['document', 'prefetch'],
  ]) {
    test(
      `renders the error boundary on navigation and document load when ${order[0]} is requested first`,
      { skip: forceGate('prefetching') },
      async ({ browser }) => {
        const pathname = `/error-${randomUUID()}`
        const usesGenericErrorPage = await gate(next, 'deploy && !adapter')
        const expectedText = usesGenericErrorPage
          ? 'A server error occurred. Reload to try again.'
          : 'Custom error boundary'

        for (const request of order) {
          if (request === 'document') {
            const response = await openPageWithResponse(browser, next, pathname)
            expect(response.status()).toBe(500)
            expectDirectives(
              response.headers()['cache-control'],
              usesGenericErrorPage
                ? ['public', 'max-age=0', 'must-revalidate']
                : ['private', 'no-cache', 'no-store', 'max-age=0', 'must-revalidate']
            )
            await expect(browser.locator('body').first()).toContainText(expectedText, {
              timeout: 3_000,
            })
          } else {
            await openPage(browser, next, `/global${pathname}`)
            const page = livePage()
            const act = createRouterAct(page, { allowErrorStatusCodes: [500] })
            await act(async () => {
              await browser
                .locator(`input[data-link-accordion="${pathname}"]`)
                .first()
                .click({ timeout: 5_000 })
            })

            // A failed prefetch can cause an MPA navigation, which act does not
            // support.
            await browser.locator(`a[href="${pathname}"]`).first().click({ timeout: 5_000 })
            await page.waitForURL((url) => url.pathname === pathname, {
              timeout: 30_000,
            })
            await expect(browser.locator('body').first()).toContainText(expectedText, {
              timeout: 3_000,
            })
          }
        }
      }
    )
  }
})
