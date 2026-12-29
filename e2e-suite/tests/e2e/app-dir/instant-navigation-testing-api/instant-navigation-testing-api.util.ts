import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage as openAppPage, type LivePage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

export const { instant } = await loadRepoHelper<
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

export function setupInstantNavigationTesting() {
  // The browser and full-document navigation requests for the currently running
  // test. openPage populates these so a shared afterEach can assert there were no
  // console errors (e.g. a failed hydration) and individual tests can assert that
  // releasing the instant lock resolves client-side instead of hard reloading.
  let checkConsole = false
  const navigationRequests: string[] = []

  /** Opens a page and returns the live Playwright page, which `instant()` takes. */
  async function openPage(
    browser: Browser,
    next: NextApp,
    url: string,
    options?: { cookies?: Array<{ name: string; value: string }> }
  ): Promise<LivePage> {
    let page!: LivePage
    navigationRequests.length = 0
    checkConsole = true
    await openAppPage(browser, next, url, {
      // Surface uncaught page errors (e.g. a failed hydration) as console logs so
      // assertNoConsoleErrors fails the test on them.
      pushErrorAsConsoleLog: true,
      async beforePageLoad(p) {
        page = p
        // Record full-document navigations so tests can assert that releasing the
        // instant lock does not trigger a hard reload.
        p.on('request', (request) => {
          if (request.isNavigationRequest()) {
            navigationRequests.push(new URL(request.url()).pathname)
          }
        })
        if (options?.cookies) {
          const { hostname } = new URL(next.url)
          await p.context().addCookies(
            options.cookies.map((c) => ({
              ...c,
              domain: hostname,
              path: '/',
            }))
          )
        }
      },
    })
    return page
  }

  test.afterEach(async ({ browser }) => {
    // Console-error checking targets production minified React errors (e.g. a
    // failed hydration on deploy, which is how the instant bootstrap regression
    // surfaced). Development legitimately logs warnings here (such as a
    // blocking-route prerender insight), so only assert in production.
    if (checkConsole && !isNextDev) await assertNoConsoleErrors(browser)
    checkConsole = false
  })

  return { openPage, navigationRequests }
}

/** The source's 20 s default timeout for every `waitFor`. */
export const visible = { state: 'visible', timeout: 20_000 } as const
