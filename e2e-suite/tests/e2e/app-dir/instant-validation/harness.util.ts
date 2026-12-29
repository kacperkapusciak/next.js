import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import { forceGateLazy } from '../../../../support/gate.ts'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay, overlayBrowser } from '../../../../support/overlay.ts'
import {
  createGetInstantInsight,
  extractBuildValidationError,
  waitForValidation,
} from '../instant-validation-level-default/instant-validation-level.util.ts'

export {
  expectBuildValidationSkipped,
  extractBuildValidationError,
  waitForValidation,
} from '../instant-validation-level-default/instant-validation-level.util.ts'

export const { getDevCliValidationOutput } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

export const { getPrerenderOutput } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')

const { createRedboxSnapshot: createRepoRedboxSnapshot } = await loadRepoHelper<
  typeof import('../../../../../test/lib/add-redbox-matchers.ts')
>('test/lib/add-redbox-matchers.ts')

export const createRedboxSnapshot = (browser: Browser, next: NextApp) =>
  createRepoRedboxSnapshot(overlayBrowser(browser), next as unknown as NextInstance)

interface BuildResult {
  exitCode: number | NodeJS.Signals
  cliOutput: string
}

export interface InstantValidationCaseContext {
  next: NextApp
  isNextDev: boolean
  /** Whether the app runs with `__NEXT_PARTIAL_PREFETCHING`. */
  partialPrefetching: boolean
  /** Whether this case navigates via soft navigation instead of initial load */
  isClientNav: boolean
  /**
   * Navigate to a page either via initial load or soft navigation.
   * For soft nav, navigates to the index page first, then clicks the link.
   */
  navigateTo: (browser: Browser, href: string) => Promise<void>
  warmCachesAndNavigateTo: (browser: Browser, href: string) => Promise<void>
  restartDevServerToEnsureColdCaches(): Promise<void>
  expectNoDevValidationErrors: (browser: Browser, url: string) => Promise<void>
  getInstantInsight: (browser: Browser) => ReturnType<ReturnType<typeof createGetInstantInsight>>
  getCliOutputSinceMark: () => string
  /** Prerender a single page with `--experimental-build-mode generate` */
  prerender: (pathname: string) => Promise<BuildResult>
}

export const NO_VALIDATION_ERRORS_WAIT = { waitInMs: 500 }

// The repo's version calls Jest's `expect`, which has no matchers during an e2e test.
export function expectNoBuildValidationErrors(result: BuildResult) {
  // Check the logs before checking the error code.
  // If it fails, the logs are more likely to show a useful reason than an error code.
  expect(result.cliOutput).not.toContain('Build-time instant validation failed')
  // As a sanity check, parse the log and make sure that instant validation actually ran.
  expect(extractBuildValidationError(result.cliOutput)).not.toContain(
    'Build-time instant validation failed'
  )
  expect(result.exitCode).toBe(0)
}

export const instantValidationCases = isNextDev
  ? [
      { isClientNav: false, description: 'dev - initial load' },
      { isClientNav: true, description: 'dev - client navigation' },
    ]
  : [{ isClientNav: false, description: 'build' }]

interface InstantValidationOptions {
  source: string
  /** `process.env.__NEXT_PARTIAL_PREFETCHING = 'true'` at the top of the source. */
  partialPrefetching?: boolean
  /** A `@force-gate` on the app's config. */
  gate?: string
}

/** The app and helpers every entry of this suite shares. Call it inside a `describe`. */
export function setupInstantValidation({
  source,
  partialPrefetching,
  gate,
}: InstantValidationOptions) {
  const next = createNextApp({
    source,
    setup: {
      skipStart: true, // for `prerender`
      env: { NEXT_TEST_LOG_VALIDATION: '1' },
    },
    hostEnv: partialPrefetching ? { __NEXT_PARTIAL_PREFETCHING: 'true' } : undefined,
  })

  test.beforeAll(async () => {
    await next.start()
    if (isNextDev) {
      // We set `skipStart` for prerender, so in dev we have to start the server manually.
      await next.call('start')
      return
    }
    // Compile the app first so that `prerender` can run individual prerenders.
    const result = await next.call<BuildResult>('build', {
      args: ['--experimental-build-mode', 'compile'],
    })
    if (result.exitCode !== 0) {
      throw new Error(
        `Build exited with exit code ${result.exitCode}. CLI Output:\n\n${result.cliOutput}`
      )
    }
  })
  test.afterAll(() => next.stop())
  if (!isNextDev) {
    test.afterEach(async () => {
      await next.call('stop')
    })
  }

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    if (gate) await forceGateLazy(next, gate)
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  })

  function getCliOutputSinceMark(): string {
    if (next.cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return next.cliOutput.slice(currentCliOutputIndex)
  }

  const readInsight = createGetInstantInsight(
    getCliOutputSinceMark,
    next as unknown as NextInstance
  )

  return {
    next,
    getCliOutputSinceMark,
    getInstantInsight: (browser: Browser) => readInsight(overlayBrowser(browser)),
    async restartDevServerToEnsureColdCaches() {
      if (isNextDev) {
        // Ensure caches are cold.
        await next.call('stop')
        await next.call('start')
        // Restarting the server resets `next.cliOutput`.
        currentCliOutputIndex = 0
      }
    },
    async prerender(pathname: string) {
      if (isNextDev) {
        throw new Error('prerender() can only be used in `next start`')
      }
      return next.call<BuildResult>('build', {
        args: [
          '--experimental-build-mode',
          'generate',
          '--debug-build-paths',
          `app${pathname}/page.tsx`,
        ],
      })
    },
  }
}

// This suite is far too slow to run as a single CI test file, so it's split
// into one entry file per group of sections (each with a
// `.partial-prefetching` variant), all sharing this wrapper.
// Every entry boots its own server (and, in `next start` mode, runs its own
// `--experimental-build-mode compile` build plus a `generate` build per
// test). All entries use the same describe title so test full names stay
// stable across the split.
export function runInstantValidationTests(
  options: InstantValidationOptions,
  registerTests: (ctx: InstantValidationCaseContext) => void
) {
  if (!isNextDev && !isTurbopack) {
    // TODO(instant-validation-build): snapshot tests for webpack
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const setup = setupInstantValidation(options)
  const { next, getCliOutputSinceMark } = setup

  async function expectNoDevValidationErrors(browser: Browser, url: string) {
    const { start } = await waitForValidation(url, getCliOutputSinceMark)
    if (start.responseFinished !== undefined) {
      expect(start.responseFinished).toBe(true)
    }
    await overlay(browser).waitForNoErrorToast(NO_VALIDATION_ERRORS_WAIT)
  }

  for (const { isClientNav, description } of instantValidationCases) {
    test.describe(description, () => {
      // `existingBrowser.get()` in the source: a plain navigation of the open page.
      const visit = (browser: Browser, href: string, reusePage: boolean) =>
        reusePage ? browser.goto(new URL(href, next.url).href) : openPage(browser, next, href)

      /**
       * Navigate to a page either via initial load or soft navigation.
       * For soft nav, navigates to the index page first, then clicks the link.
       */
      async function navigateTo(browser: Browser, href: string, reusePage = false) {
        if (!isClientNav) {
          // Initial load - navigate directly
          await visit(browser, href, reusePage)
          await browser.locator('main').first().waitFor({ timeout: 5_000 })
          return
        }

        // Soft nav - go to index page first, then click link.
        // We have multiple root layouts, so each needs a separate index page
        // because navigating between root layouts would be an MPA nav,
        // and we want to test soft navs.
        const indexPage = ((): string => {
          if (href.startsWith('/shells/')) {
            // If this is the root params page, use the same root param value
            const match = href.match(/^\/shells\/with-root-param\/(?<lang>[^/]+)\/.*/)
            return match ? `/shells/with-root-param/${match.groups!.lang}` : '/shells'
          }
          for (const prefix of ['/default', '/suspense-in-root']) {
            if (href.startsWith(prefix + '/')) {
              return prefix
            }
          }
          throw new Error(`Could not find index page for ${href}`)
        })()

        await visit(browser, indexPage, reusePage)

        const readRootLayoutTimestamp = async () => {
          const timestamp = browser.locator('#root-layout-timestamp').first()
          await timestamp.waitFor({ timeout: 5_000 })
          return timestamp.textContent()
        }
        const initialRootLayoutTimestamp = await readRootLayoutTimestamp()

        await browser.locator(`[data-link-type="soft"][href="${href}"]`).first().click()

        await expect
          .poll(() => browser.url(), {
            // Webpack can be slow to compile new routes in CI, which blocks the
            // navigation. Instant Validation itself is non-blocking and does not
            // affect this, so this is only covering for compilation speed.
            timeout: isTurbopack ? 5_000 : 10_000,
            intervals: [100],
            message: 'wait for url to change',
          })
          .toContain(href)

        // Sanity check: we shouldn't have switched or otherwise refetched the root layout
        const finalRootLayoutTimestamp = await readRootLayoutTimestamp()
        expect(initialRootLayoutTimestamp).toBe(finalRootLayoutTimestamp)
      }

      async function warmCachesAndNavigateTo(browser: Browser, href: string) {
        // First, visit the page once to warm any caches it contains.
        // We add a dummy query param to differentiate validation logs
        // from the two visits.
        const warmingUrl = new URL(href, 'http://__n')
        warmingUrl.searchParams.append('__warming_caches__', Date.now() + '')
        const warmingHref = warmingUrl.pathname + warmingUrl.search

        await openPage(browser, next, warmingHref)
        // We wait for the validation to finish. This is longer than
        // strictly necessary, we only need to wait for the initial render to finish,
        // but this makes the output predictable.
        await waitForValidation(warmingHref, getCliOutputSinceMark)

        // Then, test either hard or client nav as usual.
        await navigateTo(browser, href, true)
      }

      registerTests({
        ...setup,
        isNextDev,
        partialPrefetching:
          Boolean(options.partialPrefetching) || !!process.env.__NEXT_PARTIAL_PREFETCHING,
        isClientNav,
        navigateTo,
        warmCachesAndNavigateTo,
        expectNoDevValidationErrors,
      })
    })
  }
}
