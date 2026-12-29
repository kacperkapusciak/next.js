// Ported from test/e2e/app-dir/navigation/navigation-redirects-and-errors.test.ts
// Inlines registerNavigationRedirects() from test/e2e/app-dir/navigation-redirects-utils.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/** `waitForElementByCss(selector).text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string, timeout = 10_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  await expect(element).toHaveText(text)
}

async function expectNotFound(browser: Browser) {
  await expectText(browser, '#not-found-component', 'Not Found!')
  await expect(browser.locator('meta[name="robots"]').first()).toHaveAttribute(
    'content',
    'noindex',
    { timeout: 10_000 }
  )
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/navigation/navigation-redirects-and-errors.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test.describe('not-found', () => {
    test('should trigger not-found in a server component', async ({ browser }) => {
      await openPage(browser, next, '/not-found/servercomponent')

      await expectNotFound(browser)
    })

    test('should trigger not-found in a client component', async ({ browser }) => {
      await openPage(browser, next, '/not-found/clientcomponent')
      await expectNotFound(browser)
    })
    test('should trigger not-found client-side', async ({ browser }) => {
      await openPage(browser, next, '/not-found/client-side')
      await browser.locator('button').first().click({ timeout: 5_000 })
      await expectNotFound(browser)
    })
    test('should trigger not-found while streaming', async ({ browser }) => {
      await openPage(browser, next, '/not-found/suspense')
      await expectNotFound(browser)
    })
  })

  // Dev runs these separately; start and deploy reuse the existing build.
  if (!isNextDev) {
    test.describe('redirect', () => {
      test.describe('components', () => {
        test('should redirect in a server component', async ({ browser }) => {
          await openPage(browser, next, '/redirect/servercomponent')
          await expectText(browser, '#result-page', 'Result Page')
        })

        test('should redirect in a client component', async ({ browser }) => {
          await openPage(browser, next, '/redirect/clientcomponent')
          await expectText(browser, '#result-page', 'Result Page')
        })

        test('should redirect client-side', async ({ browser }) => {
          await openPage(browser, next, '/redirect/client-side')
          await browser.locator('button').first().click({ timeout: 5_000 })
          await expectText(browser, '#result-page', 'Result Page')
        })

        test('should redirect to external url', async ({ browser }) => {
          await openPage(browser, next, '/redirect/external')
          await expectText(browser, 'h1', 'Example Domain')
        })

        test('should redirect to external url, initiating only once', async ({ browser }) => {
          const storageKey = Math.random()
          await openPage(browser, next, `/redirect/external-log/${storageKey}`)
          await expectText(browser, 'h1', 'Example Domain')

          // Now check the logs...
          // The same tab, which keeps the page's sessionStorage.
          await browser.goto(`${next.url}/redirect/external-log/${storageKey}?read=1`)
          await browser.locator('pre').waitFor({ timeout: 5_000 })
          const stored = JSON.parse((await browser.locator('pre').textContent())!)

          if (stored['navigation-supported'] === 'false') {
            // Old browser. Can't know how many times we navigated. Oh well.
            return
          }

          expect(stored['navigation-supported']).toEqual('true')

          expect(stored['navigate-https://example.vercel.sh/']).toBe('1')
        })

        test.each(['/redirect/servercomponent', 'redirect/redirect-with-loading'])(
          'should only trigger the redirect once (%s)',
          async (path, { browser }) => {
            const requestedPathnames: string[] = []

            await openPage(browser, next, new URL(path, next.url).pathname, {
              beforePageLoad(page) {
                page.on('request', (req) => {
                  requestedPathnames.push(new URL(req.url()).pathname)
                })
              },
            })

            const timestamp = browser.locator('#timestamp')
            await timestamp.waitFor({ timeout: 10_000 })
            const initialTimestamp = await timestamp.textContent()

            // this ensures the timestamp remains "stable" (ie, we didn't trigger another redirect)
            for (let attempt = 1; attempt <= 5; attempt++) {
              if (attempt > 1) await setTimeout(500)
              expect(await timestamp.textContent()).toBe(initialTimestamp)
            }

            // Ensure the redirect target page was only requested once.
            expect(
              requestedPathnames.filter((pathname) => pathname === '/redirect/result')
            ).toHaveLength(1)
          }
        )
      })

      test.describe('next.config.js redirects', () => {
        test('should redirect from next.config.js', async ({ browser }) => {
          await openPage(browser, next, '/redirect/a')
          await expectText(browser, 'h1', 'redirect-dest', 5_000)
          await expect(browser).toHaveURL(next.url + '/redirect-dest')
        })

        test('should redirect from next.config.js with link navigation', async ({ browser }) => {
          await openPage(browser, next, '/redirect/next-config-redirect')
          await browser.locator('#redirect-a').click({ timeout: 5_000 })
          await expectText(browser, 'h1', 'redirect-dest')
          await expect(browser).toHaveURL(next.url + '/redirect-dest')
        })
      })

      test.describe('middleware redirects', () => {
        test('should redirect from middleware', async ({ browser }) => {
          await openPage(browser, next, '/redirect-middleware-to-dashboard')
          await expectText(browser, 'h1', 'redirect-dest', 5_000)
          await expect(browser).toHaveURL(next.url + '/redirect-dest')
        })

        test('should redirect from middleware with link navigation', async ({ browser }) => {
          await openPage(browser, next, '/redirect/next-middleware-redirect')
          await browser.locator('#redirect-middleware').click({ timeout: 5_000 })
          await expectText(browser, 'h1', 'redirect-dest')
          await expect(browser).toHaveURL(next.url + '/redirect-dest')
        })
      })
    })
  }

  test.describe('external push', () => {
    test('should push external url without affecting hooks', async ({ browser }) => {
      // Log with sessionStorage to persist across navigations
      const storageKey = Math.random()
      await openPage(browser, next, `/external-push/${storageKey}`)
      await browser.locator('#go').click({ timeout: 5_000 })
      // `waitForCondition()` waited for the wrapper's default 60 s.
      await browser.waitForURL(/^https:\/\/example\.vercel\.sh\//, { timeout: 60_000 })

      // Now check the logs...
      // The same tab, which keeps the page's sessionStorage.
      await browser.goto(`${next.url}/external-push/${storageKey}`)
      await browser.locator('pre').waitFor({ timeout: 5_000 })
      const stored = JSON.parse((await browser.locator('pre').textContent())!)
      const expected: Record<string, string> = {
        // Only one navigation
        'navigate-https://example.vercel.sh/stuff?abc=123': '1',
        'navigation-supported': 'true',
        // Make sure /stuff?abc=123 is not logged here
        [`path-/external-push/${storageKey}`]: 'true',
        // isPending should have been true until the page unloads
        lastIsPending: 'true',
      }

      if (stored['navigation-supported'] !== 'true') {
        // Old browser. Can't know how many times we navigated. Oh well.
        expected['navigation-supported'] = 'false'
        for (const key in expected) {
          if (key.startsWith('navigate-')) {
            delete expected[key]
          }
        }
      }

      expect(stored).toEqual(expected)
    })
  })

  test.describe('SEO', () => {
    test('should emit noindex meta tag for not found page when streaming', async () => {
      const noIndexTag = '<meta name="robots" content="noindex"/>'
      const defaultViewportTag =
        '<meta name="viewport" content="width=device-width, initial-scale=1"/>'
      const devErrorMetadataTag = '<meta name="next-error" content="not-found"/>'
      const html = await render('/not-found/suspense')

      expect(html).toContain(noIndexTag)
      // only contain once
      expect(html.split(noIndexTag).length).toBe(2)
      expect(html.split(defaultViewportTag).length).toBe(2)
      if (isNextDev) {
        // only contain dev error tag once
        expect(html.split(devErrorMetadataTag).length).toBe(2)
      }
    })

    test('should emit refresh meta tag for redirect page when streaming', async () => {
      const html = await render('/redirect/suspense')
      expect(html).toContain(
        '<meta id="__next-page-redirect" http-equiv="refresh" content="1;url=/redirect/result"/>'
      )
    })

    test('should emit refresh meta tag (permanent) for redirect page when streaming', async () => {
      const html = await render('/redirect/suspense-2')
      expect(html).toContain(
        '<meta id="__next-page-redirect" http-equiv="refresh" content="0;url=/redirect/result"/>'
      )
    })

    test('should contain default meta tags in error page', async () => {
      const html = await render('/not-found/servercomponent')
      expect(html).toContain('<meta name="robots" content="noindex"/>')
      expect(html).toContain(
        '<meta name="viewport" content="width=device-width, initial-scale=1"/>'
      )
    })

    test('should not log 404 errors in ipc server', async () => {
      await fetch(next.url + '/this-path-does-not-exist')
      expect(await next.get<string>('cliOutput')).not.toContain(
        'PageNotFoundError: Cannot find module for page'
      )
    })
  })

  test.describe('navigating to a page with async metadata', () => {
    test('shows a fallback when prefetch was pending', async ({ browser }) => {
      const resolveMetadataDuration = 5000
      await openPage(browser, next, '/metadata-await-promise')

      // Hopefully this click happened before the prefetch was completed.
      // TODO: Programmatically trigger prefetch e.g. by mounting the link later.
      await browser.locator("[href='/metadata-await-promise/nested']").click({ timeout: 5_000 })

      await expect(async () => {
        await expect(browser.locator('#page-content')).toHaveText('Content')
        await expect(browser.locator('title').first()).toHaveText('Async Title')
      }).toPass({ timeout: resolveMetadataDuration + 5000 })
    })

    test('shows a fallback when prefetch completed', async ({ browser }) => {
      const resolveMetadataDuration = 5000
      let prefetchCompletedPromise: Promise<unknown> | undefined
      await openPage(browser, next, '/metadata-await-promise', {
        beforePageLoad(page) {
          if (!isNextDev) {
            prefetchCompletedPromise = page.waitForResponse(
              (res) =>
                new URL(res.url()).pathname === '/metadata-await-promise/nested' &&
                res.request().headers()['rsc'] === '1',
              { timeout: resolveMetadataDuration + 10_000 }
            )
          }
        },
      })

      if (!isNextDev) {
        await prefetchCompletedPromise
        await waitForIdleNetwork()
      }

      await browser.locator("[href='/metadata-await-promise/nested']").click({ timeout: 5_000 })

      if (!isNextDev) {
        await expect(browser.locator('title').first()).toHaveText('Async Title', {
          timeout: resolveMetadataDuration + 500,
        })
      }

      await expectText(browser, '#page-content', 'Content', 5_000)
    })
  })

  test.describe('middleware redirect', () => {
    test('should change browser location when router.refresh() gets a redirect response', async ({
      browser,
    }) => {
      if (isNextDev) {
        // The browser location only changes at the end of a chain of requests:
        // the page posts to `/api/set-token`, calls `router.refresh()`, and the
        // refresh gets a middleware redirect to the dashboard. In dev the first
        // request to each of those routes compiles it on demand, which costs
        // seconds on a CI runner. Hit them here so the chain below does not pay
        // for it.
        await fetch(next.url + '/api/set-token', { method: 'POST' })
        await fetch(next.url + '/redirect-on-refresh/dashboard')
      }

      await openPage(browser, next, '/redirect-on-refresh/auth')
      await expect
        .poll(() => browser.url(), { timeout: 3_000 })
        .toBe(next.url + '/redirect-on-refresh/dashboard')
    })
  })
})
