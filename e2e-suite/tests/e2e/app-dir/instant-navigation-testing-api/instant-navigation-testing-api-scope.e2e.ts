// Ported from test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-scope.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox, loadRepoHelper } from '../../../../support/overlay.ts'

const { instant } = await loadRepoHelper<
  typeof import('../../../../../packages/next-playwright/dist/index.js')
>('packages/next-playwright/dist/index.js')

/** `assertNoConsoleErrors()`: the repo's version calls Jest's `expect`. */
async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter(
    (log) =>
      log.source === 'warning' ||
      (log.source === 'error' &&
        // These are expected when we visit 404 pages.
        !log.message.startsWith(
          'Failed to load resource: the server responded with a status of 404'
        ))
  )

  expect(warningsAndErrors).toEqual([])
}

test.describe('instant-navigation-testing-api', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-scope.test.ts',
    setup: { files: fileRef('fixtures/default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let checkConsole = false

  async function openInstantPage(browser: Browser, url: string) {
    checkConsole = true
    // Surface uncaught page errors (e.g. a failed hydration) as console logs so
    // assertNoConsoleErrors fails the test on them.
    await openPage(browser, next, url, { pushErrorAsConsoleLog: true })
    return livePage()
  }

  test.afterEach(async ({ browser }) => {
    // Development legitimately logs warnings here (such as a blocking-route
    // prerender insight), so only assert in production.
    if (checkConsole && !isNextDev) await assertNoConsoleErrors(browser)
    checkConsole = false
  })

  test('throws when attempting to nest instant scopes', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    await instant(page, async () => {
      // Attempt to acquire the lock again by nesting instant() calls.
      // The inner call detects the cookie is already set and throws
      // before touching the browser state.
      let caughtError: Error | undefined
      try {
        await instant(page, async () => {})
      } catch (e) {
        caughtError = e as Error
      }
      expect(caughtError).toBeDefined()
      expect(caughtError!.message).toContain('already active')
    })
  })

  test('recovers from a stale instant cookie left by a prior scope', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    // Simulate a cookie leaked by a previous instant() scope. A locked MPA page
    // load re-writes the cookie asynchronously and can resurrect it right after
    // a prior scope's release deletes it, leaving a captured-state entry in the
    // shared browser context. Because the context is reused across tests, a new
    // instant() call must treat that residue as stale (clearing it) rather than
    // reporting an active scope, or every following test would cascade-fail.
    const { hostname } = new URL(next.url)
    await page.context().addCookies([
      {
        name: 'next-instant-navigation-testing',
        value: JSON.stringify([1, 'c-stale', null]),
        domain: hostname,
        path: '/',
      },
    ])

    let ranCallback = false
    await instant(page, async () => {
      ranCallback = true
      await browser.locator('#link-to-target').click()
      const loadingShell = browser.locator('[data-testid="loading-shell"]')
      await loadingShell.waitFor({ state: 'visible', timeout: 20_000 })
    })
    expect(ranCallback).toBe(true)

    // After exiting the scope the cookie is gone again, so a normal navigation
    // is not locked and dynamic content streams in.
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor({ state: 'visible', timeout: 20_000 })
  })

  test('clears a Domain-scoped instant cookie resurrected during unlock and streams dynamic content', async ({
    browser,
  }) => {
    const page = await openInstantPage(browser, '/')
    const playwright = page.context().browser()
    if (!playwright) {
      throw new Error('Expected the page context to expose a browser instance')
    }
    const otherContext = await playwright.newContext()
    try {
      const otherPage = await otherContext.newPage()
      otherPage.setDefaultTimeout(20_000)

      // Deterministically trigger the late-write resurrection race on a locked
      // MPA load: hold the second `cookieStore.get` (called by
      // `writeCookieValue()` with the real pre-deletion Domain/Path cookie)
      // until the external delete fires the `change` event, flush the held
      // write first so it resurrects the cookie while `lockState` is still
      // held, then forward the `deleted` event to Next.js's listener.
      await otherPage.addInitScript(() => {
        if (typeof cookieStore === 'undefined') {
          return
        }
        const COOKIE_NAME = 'next-instant-navigation-testing'
        const origGet = cookieStore.get.bind(cookieStore)
        const origAddEventListener = cookieStore.addEventListener.bind(cookieStore)
        let getCount = 0
        let releaseHeldWrite: (() => void) | null = null

        cookieStore.get = ((...args: Parameters<typeof cookieStore.get>) => {
          const promise = origGet(...args)
          const firstArg = args[0]
          const targetName =
            typeof firstArg === 'string' ? firstArg : firstArg ? firstArg.name : undefined
          if (
            targetName === COOKIE_NAME &&
            (self as { __next_instant_test?: unknown }).__next_instant_test
          ) {
            getCount++
            if (getCount === 2) {
              return promise.then(
                (existing) =>
                  new Promise((resolve) => {
                    releaseHeldWrite = () => resolve(existing)
                    ;(window as { __instantWriteHeld?: boolean }).__instantWriteHeld = true
                  })
              )
            }
          }
          return promise
        }) as typeof cookieStore.get

        cookieStore.addEventListener = ((
          type: string,
          listener: EventListenerOrEventListenerObject | null,
          options?: boolean | AddEventListenerOptions
        ) => {
          if (type === 'change' && typeof listener === 'function') {
            return origAddEventListener(
              type,
              (event: Event) => {
                const deletedList = (event as CookieChangeEvent).deleted
                const deleted =
                  Array.isArray(deletedList) && deletedList.some((c) => c.name === COOKIE_NAME)
                if (deleted && releaseHeldWrite) {
                  const flush = releaseHeldWrite
                  releaseHeldWrite = null
                  flush()
                  // Yield a macrotask so `writeCookieValue()`'s `.then()`
                  // resurrects the cookie via `document.cookie` before the
                  // deleted-event handler releases the lock and clears it.
                  setTimeout(() => listener(event), 0)
                  return
                }
                listener(event)
              },
              options
            )
          }
          return origAddEventListener(type, listener!, options)
        }) as typeof cookieStore.addEventListener
      })

      await instant(
        otherPage,
        async () => {
          await otherPage.goto(next.url + '/target-page')

          const loadingShell = otherPage.locator('[data-testid="loading-shell"]')
          await loadingShell.waitFor({ state: 'visible' })
          expect(await otherPage.locator('[data-testid="dynamic-content"]').count()).toBe(0)

          // Wait until `writeCookieValue()`'s `cookieStore.get` has resolved
          // and is parked, ready to resurrect the cookie on unlock.
          await otherPage.waitForFunction(() =>
            Boolean((window as { __instantWriteHeld?: boolean }).__instantWriteHeld)
          )
        },
        { baseURL: next.url }
      )

      // After exiting `instant()`, the deleted-cookie handler must expire the
      // resurrected Domain/Path-scoped cookie before refreshing so dynamic
      // content streams in and subsequent reloads are not re-locked.
      const dynamicContent = otherPage.locator('[data-testid="dynamic-content"]')
      await dynamicContent.waitFor({ state: 'visible' })
      expect(await dynamicContent.textContent()).toContain('Dynamic content loaded')

      const remainingCookies = await otherContext.cookies()
      expect(
        remainingCookies.find((c) => c.name === 'next-instant-navigation-testing')
      ).toBeUndefined()

      await otherPage.reload()
      await dynamicContent.waitFor({ state: 'visible' })
      expect(await dynamicContent.textContent()).toContain('Dynamic content loaded')
    } finally {
      await otherContext.close()
    }
  })

  test('allows concurrent instant scopes across separate browser contexts', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    // A second, independent browser context. Its cookie jar and its page's
    // navigation lock are separate from the first context's, so a concurrent
    // instant() scope here must not be reported as already active against the
    // first. This guards against tracking the active scope per-process instead
    // of per-context.
    const playwright = page.context().browser()
    if (!playwright) {
      throw new Error('Expected the page context to expose a browser instance')
    }
    const otherContext = await playwright.newContext()
    try {
      const otherPage = await otherContext.newPage()
      await otherPage.goto(next.url)

      let ranFirst = false
      let ranSecond = false
      await Promise.all([
        instant(page, async () => {
          ranFirst = true
          await browser.locator('#link-to-target').click()
          await browser
            .locator('[data-testid="loading-shell"]')
            .waitFor({ state: 'visible', timeout: 20_000 })
        }),
        instant(otherPage, async () => {
          ranSecond = true
          await otherPage.click('#link-to-target')
          await otherPage.locator('[data-testid="loading-shell"]').waitFor({ state: 'visible' })
        }),
      ])
      expect(ranFirst).toBe(true)
      expect(ranSecond).toBe(true)
    } finally {
      await otherContext.close()
    }
  })

  test('subsequent navigations after instant scope are not locked', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    // First, do an MPA navigation within an instant scope
    await instant(page, async () => {
      await browser.reload()
      const homeTitle = browser.locator('[data-testid="home-title"]')
      await homeTitle.waitFor({ state: 'visible', timeout: 20_000 })
    })

    // After exiting the instant scope, navigations work normally again
    // Client-side navigation should load dynamic content
    await browser.locator('#link-to-target').click()
    const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
    await dynamicContent.waitFor({ state: 'visible', timeout: 20_000 })
    await expect(dynamicContent).toContainText('Dynamic content loaded')

    // Navigate back to home
    await browser.back()
    const homeTitle = browser.locator('[data-testid="home-title"]')
    await homeTitle.waitFor({ state: 'visible', timeout: 20_000 })

    // Another MPA navigation (reload) should also work normally
    await browser.goto((await browser.url()).replace(/\/$/, '') + '/target-page')
    await dynamicContent.waitFor({ state: 'visible', timeout: 20_000 })
    await expect(dynamicContent).toContainText('Dynamic content loaded')
  })

  test('throws descriptive error on fresh page without baseURL', async ({ browser }) => {
    await openInstantPage(browser, '/')
    const freshTab = await browser.newTab()
    try {
      let caughtError: Error | undefined
      try {
        await instant(livePage(), async () => {})
      } catch (e) {
        caughtError = e as Error
      }
      // Snapshot the error message
      await expectInlineSnapshot(
        caughtError!.message,
        `
        "Could not infer the base URL of the application.

        instant() needs to know the base URL so it can configure the
        browser before the first page load. If the page is already
        loaded, the base URL is detected automatically.
        Otherwise, you can fix this in one of two ways:

        1. Pass a baseURL option:

          await instant(page, async () => {
            await page.goto('http://localhost:3000')
            // ...
          }, { baseURL: 'http://localhost:3000' })

          Tip: If you use baseURL in your Playwright config, you can
          get it from the test fixture:

            test('my test', async ({ page, baseURL }) => {
              await instant(page, async () => {
                // ...
              }, { baseURL })
            })

        2. Navigate to a page before calling instant():

          await page.goto('http://localhost:3000')
          await instant(page, async () => {
            // ...
          })"
      `
      )

      // Verify the stack trace points at the caller, not at the
      // internals of the instant() helper.
      const firstFrame = caughtError!
        .stack!.split('\n')
        .find((line) => line.trimStart().startsWith('at '))
      expect(firstFrame).not.toContain('resolveURL')
      expect(firstFrame).not.toContain('at instant ')
    } finally {
      await freshTab.close()
    }
  })

  test('sets cookie before first navigation when using baseURL', async ({ browser }) => {
    await openInstantPage(browser, '/')
    const freshTab = await browser.newTab()
    try {
      await instant(
        livePage(),
        async () => {
          // Navigate to a page for the first time within the instant scope.
          // The cookie was set via addCookies before this navigation, so
          // the server sees it on the initial request and blocks dynamic data.
          await browser.goto(next.url + '/target-page')

          // The loading shell appears immediately
          const loadingShell = browser.locator('[data-testid="loading-shell"]')
          await loadingShell.waitFor({ state: 'visible', timeout: 20_000 })
          await expect(loadingShell).toContainText('Loading target page...')

          // Dynamic content has not streamed in yet
          const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
          expect(await dynamicContent.count()).toBe(0)
        },
        { baseURL: next.url }
      )

      // After exiting the instant scope, dynamic content streams in
      const dynamicContent = browser.locator('[data-testid="dynamic-content"]')
      await dynamicContent.waitFor({ state: 'visible', timeout: 20_000 })
      await expect(dynamicContent).toContainText('Dynamic content loaded')
    } finally {
      await freshTab.close()
    }
  })

  test('clears cookie after instant scope exits', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    await instant(page, async () => {
      await browser.reload()
      const homeTitle = browser.locator('[data-testid="home-title"]')
      await homeTitle.waitFor({ state: 'visible', timeout: 20_000 })
    })

    // The instant cookie should be cleaned up
    const cookies = await page.context().cookies()
    const instantCookie = cookies.find((c) => c.name === 'next-instant-navigation-testing')
    expect(instantCookie).toBeUndefined()
  })

  test('blocks out-of-band client fetch during instant scope (SPA)', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-client-fetch').click()

      // The page title appears (it's a client component, rendered immediately)
      const title = browser.locator('[data-testid="client-fetch-title"]')
      await title.waitFor({ state: 'visible', timeout: 20_000 })

      // The fetch to /api/data is blocked, so the loading state persists
      const loading = browser.locator('[data-testid="fetched-data-loading"]')
      await loading.waitFor({ state: 'visible', timeout: 20_000 })

      // The fetched data has NOT arrived
      const fetchedData = browser.locator('[data-testid="fetched-data"]')
      expect(await fetchedData.count()).toBe(0)
    })

    // After exiting the instant scope, the fetch completes
    const fetchedData = browser.locator('[data-testid="fetched-data"]')
    await fetchedData.waitFor({ state: 'visible', timeout: 20_000 })
    await expect(fetchedData).toContainText('api response')
  })

  test('blocks out-of-band client fetch during instant scope (MPA)', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    await instant(page, async () => {
      await browser.locator('#plain-link-to-client-fetch').click()

      // The page title appears
      const title = browser.locator('[data-testid="client-fetch-title"]')
      await title.waitFor({ state: 'visible', timeout: 20_000 })

      // The fetch to /api/data is blocked, so the loading state persists
      const loading = browser.locator('[data-testid="fetched-data-loading"]')
      await loading.waitFor({ state: 'visible', timeout: 20_000 })

      // The fetched data has NOT arrived
      const fetchedData = browser.locator('[data-testid="fetched-data"]')
      expect(await fetchedData.count()).toBe(0)
    })

    // After exiting the instant scope, the fetch completes
    const fetchedData = browser.locator('[data-testid="fetched-data"]')
    await fetchedData.waitFor({ state: 'visible', timeout: 20_000 })
    await expect(fetchedData).toContainText('api response')
  })

  if (isNextDev) {
    test('lets dev-server requests through during instant scope', async ({ browser }) => {
      const page = await openInstantPage(browser, '/')

      await instant(page, async () => {
        await browser.locator('#link-to-client-fetch').click()

        // The out-of-band fetch to /api/data is blocked by the lock
        const loading = browser.locator('[data-testid="fetched-data-loading"]')
        await loading.waitFor({ state: 'visible', timeout: 20_000 })

        // But dev-server requests (hot-reloader middleware endpoints like the
        // error overlay and source maps) bypass the lock and resolve while the
        // scope is still active. Without the bypass this evaluate would hang
        // until the scope ends.
        const status = await browser.evaluate(() =>
          fetch('/__nextjs_server_status').then((res) => res.status)
        )
        expect(status).toBe(200)

        // The blocked fetch still hasn't resolved
        const fetchedData = browser.locator('[data-testid="fetched-data"]')
        expect(await fetchedData.count()).toBe(0)
      })
    })
  }

  test('clears cookie even when callback throws', async ({ browser }) => {
    const page = await openInstantPage(browser, '/')

    const error = await instant(page, async () => {
      throw new Error('test error')
    }).then(
      () => undefined,
      (reason: Error) => reason
    )
    expect(error?.message).toContain('test error')

    // The instant cookie should still be cleaned up
    const cookies = await page.context().cookies()
    const instantCookie = cookies.find((c) => c.name === 'next-instant-navigation-testing')
    expect(instantCookie).toBeUndefined()
  })

  // A page that reads a dynamic value (e.g. `await cookies()`) at the root with
  // no Suspense boundary above it produces an empty static shell. Serving that
  // shell under the instant lock would be a blank document with no way to
  // release the lock, so every reload would render the same empty shell and
  // leave the user stuck. The framework breaks that loop: it surfaces the error
  // and clears the instant cookie so the next reload renders the route
  // normally. We assert the user-facing outcome, not transport details (status
  // code, Set-Cookie) which legitimately differ across dev, `next start`, and
  // deploy.
  test('recovers on reload for a blocking route under the instant lock', async ({ browser }) => {
    await openPage(browser, next, '/root-blocking-page', {
      async beforePageLoad(page) {
        const { hostname } = new URL(next.url)
        await page.context().addCookies([
          {
            name: 'next-instant-navigation-testing',
            value: '[0]',
            domain: hostname,
            path: '/',
          },
        ])
      },
    })

    // In development the empty shell surfaces as an error overlay so the
    // developer sees why the route is blocking.
    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "This route has no static shell to display while navigations are paused. Next.js has released the pause.

       Reload the page without pausing navigations in the Navigation Inspector. In a Playwright test, open the route outside \`instant()\` from @next/playwright. Check the terminal or browser for details about what blocked the route.

       Learn more: https://nextjs.org/docs/app/guides/instant-navigation#fixing-a-navigation-that-blocks",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    }

    // The empty shell can render nothing useful, but the instant cookie is
    // cleared, so reloading renders the route normally instead of the blank
    // shell.
    await browser.reload()

    const content = browser.locator('[data-testid="root-blocking-content"]')
    await content.waitFor({ timeout: 5_000 })
    await expect(content).toContainText('testCookie:')
  })
})
