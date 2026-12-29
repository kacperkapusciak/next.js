import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { ErrorSnapshot, RedboxSnapshot } from '../../../../../test/lib/add-redbox-matchers.ts'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import type {
  ErrorPattern,
  ErrorPatternObject,
} from '../../../../../test/e2e/app-dir/ensure-static-navigation/error-pattern.util.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlay,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { flattenErrorPatternObject, literalError, samePatternInDevAndBuild } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/ensure-static-navigation/error-pattern.util.ts')
>('test/e2e/app-dir/ensure-static-navigation/error-pattern.util.ts')

const { getPrerenderOutput } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')

const { createRedboxSnapshot: createRepoRedboxSnapshot } = await loadRepoHelper<
  typeof import('../../../../../test/lib/add-redbox-matchers.ts')
>('test/lib/add-redbox-matchers.ts')

const createRedboxSnapshot = (browser: Browser, next: NextApp) =>
  createRepoRedboxSnapshot(overlayBrowser(browser), next as unknown as NextInstance)

interface BuildResult {
  exitCode: number | NodeJS.Signals
  cliOutput: string
}

const ERROR_PATTERNS = {
  body: {
    uncachedData: {
      dev: literalError('Next.js encountered uncached data on a route that must be fully static'),
      build: literalError(
        'Next.js encountered uncached or runtime data on a route that must be fully static'
      ),
    },
    runtimeData: {
      dev: literalError(`Next.js encountered runtime data on a route that must be fully static`),
      build: literalError(
        `Next.js encountered uncached or runtime data on a route that must be fully static`
      ),
    },
    /**
     * If a route has only client holes but is missing a suspense, the error message
     * is not specific to `ensureStatic = "navigation"`.
     */
    uncachedDataClientOnly: {
      dev: literalError(`Next.js encountered uncached data during prerendering`),
      build: literalError(`Next.js encountered uncached or runtime data during prerendering`),
    },
  },
  metadata: {
    uncachedData: {
      dev: literalError(
        `Next.js encountered uncached data in \`generateMetadata()\` on a route that must be fully static`
      ),
      build: literalError(
        `Next.js encountered uncached or runtime data in \`generateMetadata()\` on a route that must be fully static`
      ),
    },
  },
  viewport: {
    uncachedData: {
      dev: literalError(
        `Next.js encountered uncached data in \`generateViewport()\` on a route that must be fully static`
      ),
      build: literalError(
        `Next.js encountered uncached or runtime data in \`generateViewport()\` on a route that must be fully static`
      ),
    },
  },
  withoutLocation: samePatternInDevAndBuild(
    literalError(
      `Next.js encountered data that is not available during a static prerender, but is unable to provide a location`
    )
  ),
  missingGSP: samePatternInDevAndBuild(
    /Page ".*?": `ensureStatic = "navigation"` requires an exported `generateStaticParams\(\)` function/
  ),
  emptyGSP: samePatternInDevAndBuild(
    literalError(
      'When using Cache Components, all `generateStaticParams` functions must return at least one result'
    )
  ),
  incompleteGSP: samePatternInDevAndBuild(
    /Page ".*?": `generateStaticParams\(\)` returned incomplete params/
  ),
} satisfies ErrorPatternObject

const ERROR_PATTERNS_FLAT = flattenErrorPatternObject(ERROR_PATTERNS)

function isStaticRouteValidationError(mode: keyof ErrorPattern, text: string) {
  return ERROR_PATTERNS_FLAT.some((pattern) => pattern[mode].test(text))
}

/** The errors that `ensureStatic` validation reported. */
function staticRouteValidationErrors(errors: RedboxSnapshot) {
  return ensureArray(errors).filter(
    ({ description }) => description && isStaticRouteValidationError('dev', description)
  )
}

function matchErrorSnapshot(pattern: RegExp) {
  return expect.objectContaining({
    description: expect.stringMatching(pattern),
  })
}

function expectErrorSnapshotToMatchPattern(insights: RedboxSnapshot, pattern: RegExp) {
  const errorSnapshotMatcher = matchErrorSnapshot(pattern)
  if (!Array.isArray(insights)) {
    expect(insights).toEqual(errorSnapshotMatcher)
  } else {
    expect(insights).toEqual(expect.arrayContaining([errorSnapshotMatcher]))
  }
}

type TestGroup = 'data' | 'params' | 'client-holes'

export function registerEnsureStaticNavigationTests({
  source,
  group,
  partialPrefetching,
}: {
  source: string
  group: TestGroup
  /** `process.env.__NEXT_PARTIAL_PREFETCHING = 'true'` at the top of the source. */
  partialPrefetching?: boolean
}) {
  const describeGroup = (suiteGroup: TestGroup, title: string, registerCases: () => void) => {
    if (suiteGroup === group) {
      test.describe(title, () => {
        registerCases()
      })
    }
  }

  const next = createNextApp({
    source,
    setup: { skipStart: !isNextDev },
    hostEnv: partialPrefetching ? { __NEXT_PARTIAL_PREFETCHING: 'true' } : undefined,
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const debugPrerender = true

  test.beforeAll(async () => {
    if (!isNextDev) {
      const args = ['--experimental-build-mode', 'compile']
      if (debugPrerender) {
        args.push('--debug-prerender')
      }
      const result = await next.call<BuildResult>('build', { args })
      if (result.exitCode !== 0) {
        throw new Error('Failed to build. CLI Output:\n\n' + result.cliOutput)
      }
    }
  })

  const prerenderPattern = async (pattern: string) => {
    const args = ['--experimental-build-mode', 'generate', '--debug-build-paths', pattern]
    if (debugPrerender) {
      args.push('--debug-prerender')
    }
    const result = await next.call<BuildResult>('build', { args })
    if (result.cliOutput.includes(`Pattern "${pattern}" did not match any files`)) {
      throw new Error(`Pattern "${pattern}" did not match any files`)
    }
    return result
  }

  const prerenderPage = (route: string) => {
    return prerenderPattern(`app${route}/page.tsx`)
  }

  const expectPrerenderSuccess = (result: Awaited<ReturnType<typeof prerenderPattern>>) => {
    const output = getPrerenderOutput(result.cliOutput, { isMinified: true })
    expect({ output, exitCode: result.exitCode }).toEqual({
      output: '',
      exitCode: 0,
    })
  }

  const expectDevValidationSuccess = async (browser: Browser) => {
    // TODO(ensure-static): more reliable wait
    await overlay(browser).waitForNoRedbox()
  }

  const getRedboxErrors = async (browser: Browser, state: 'open' | 'collapsed') => {
    // TODO: wait for validation
    if (state === 'collapsed') {
      await overlay(browser).openRedbox()
    } else {
      await overlay(browser).waitForRedbox()
    }
    return createRedboxSnapshot(browser, next)
  }

  describeGroup('data', 'dynamic data', () => {
    test('does not allow using uncached data despite suspense', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/uncached-data'

      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/uncached-data/page.tsx (17:9) @ Inner
         > 17 |   await new Promise((resolve) => setTimeout(resolve))
              |         ^",
           "stack": [
             "Inner app/default/uncached-data/page.tsx (17:9)",
             "Page app/default/uncached-data/page.tsx (9:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        // TODO: why is the code-frame pointing at the enclosing component
        // instead of the actual await? seems like a React debugInfo limitation
        // during prerenders, because the await chain never finished
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/uncached-data": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/uncached-data/page.tsx:15:16)
             at Page (app/default/uncached-data/page.tsx:9:9)
           13 | }
           14 |
         > 15 | async function Inner() {
              |                ^
           16 |   // Simulate tasky IO
           17 |   await new Promise((resolve) => setTimeout(resolve))
           18 |   return <p>Uncached data</p>
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/uncached-data" in your browser to investigate the error.
         Error occurred prerendering page "/default/uncached-data". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/uncached-data/page: /default/uncached-data"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using `connection()` despite suspense', async ({ browser }) => {
      const route = '/default/connection'
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/connection/page.tsx (17:19) @ Inner
         > 17 |   await connection()
              |                   ^",
           "stack": [
             "Inner app/default/connection/page.tsx (17:19)",
             "Page app/default/connection/page.tsx (10:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/connection": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/connection/page.tsx:17:19)
             at Page (app/default/connection/page.tsx:10:9)
           15 |
           16 | async function Inner() {
         > 17 |   await connection()
              |                   ^
           18 |   return <p>Dynamic data</p>
           19 | }
           20 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/connection" in your browser to investigate the error.
         Error occurred prerendering page "/default/connection". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/connection/page: /default/connection"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using `connection()` despite `instant = false`', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/instant-false/connection-blocking'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/instant-false/connection-blocking/page.tsx (20:19) @ Inner
         > 20 |   await connection()
              |                   ^",
           "stack": [
             "Inner app/default/instant-false/connection-blocking/page.tsx (20:19)",
             "Page app/default/instant-false/connection-blocking/page.tsx (14:7)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/instant-false/connection-blocking": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/instant-false/connection-blocking/page.tsx:20:19)
             at Page (app/default/instant-false/connection-blocking/page.tsx:14:7)
           18 |
           19 | async function Inner() {
         > 20 |   await connection()
              |                   ^
           21 |   return <p>Dynamic data</p>
           22 | }
           23 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/instant-false/connection-blocking" in your browser to investigate the error.
         Error occurred prerendering page "/default/instant-false/connection-blocking". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/instant-false/connection-blocking/page: /default/instant-false/connection-blocking"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using `connection()` despite suspense-above-body', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/suspense-above-body/connection-blocking'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/suspense-above-body/connection-blocking/page.tsx (20:19) @ Inner
         > 20 |   await connection()
              |                   ^",
           "stack": [
             "Inner app/suspense-above-body/connection-blocking/page.tsx (20:19)",
             "Page app/suspense-above-body/connection-blocking/page.tsx (14:7)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/suspense-above-body/connection-blocking": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/suspense-above-body/connection-blocking/page.tsx:20:19)
             at Page (app/suspense-above-body/connection-blocking/page.tsx:14:7)
           18 |
           19 | async function Inner() {
         > 20 |   await connection()
              |                   ^
           21 |   return <p>Dynamic data</p>
           22 | }
           23 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/suspense-above-body/connection-blocking" in your browser to investigate the error.
         Error occurred prerendering page "/suspense-above-body/connection-blocking". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/suspense-above-body/connection-blocking/page: /suspense-above-body/connection-blocking"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow passing dynamic data to a client component that accesses it with `use()`', async ({
      browser,
    }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/dynamic-data-passed-to-client'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/dynamic-data-passed-to-client/client.tsx (6:19) @ UseServerData
         > 6 |   const data = use(serverData)
             |                   ^",
           "stack": [
             "UseServerData app/default/dynamic-data-passed-to-client/client.tsx (6:19)",
             "Page app/default/dynamic-data-passed-to-client/page.tsx (11:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/dynamic-data-passed-to-client": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at UseServerData (app/default/dynamic-data-passed-to-client/client.tsx:6:19)
             at Page (app/default/dynamic-data-passed-to-client/page.tsx:11:9)
           4 |
           5 | export function UseServerData({ serverData }: { serverData: Promise<string> }) {
         > 6 |   const data = use(serverData)
             |                   ^
           7 |   return <p>{\`Server data: \${data}\`}</p>
           8 | }
           9 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/dynamic-data-passed-to-client" in your browser to investigate the error.
         Error occurred prerendering page "/default/dynamic-data-passed-to-client". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/dynamic-data-passed-to-client/page: /default/dynamic-data-passed-to-client"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test("does not allow passing dynamic data to a client component, even if it's unused", async ({
      browser,
    }) => {
      // If the client doesn't use the promise during the prerender, then
      // it won't be reported as a dynamic hole, so we fall back to a generic
      // error message instead.
      const errorPattern = ERROR_PATTERNS.withoutLocation
      const route = '/default/dynamic-data-passed-to-client-unused'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Route "/default/dynamic-data-passed-to-client-unused": Next.js encountered data that is not available during a static prerender, but is unable to provide a location.",
           "environmentLabel": "Server",
           "label": "Console Error",
           "source": null,
           "stack": [],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/dynamic-data-passed-to-client-unused": Next.js encountered data that is not available during a static prerender, but is unable to provide a location.
             at ignore-listed frames
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/dynamic-data-passed-to-client-unused" in your browser to investigate the error.
         Error occurred prerendering page "/default/dynamic-data-passed-to-client-unused". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/dynamic-data-passed-to-client-unused/page: /default/dynamic-data-passed-to-client-unused"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  describeGroup('params', 'fallback params', () => {
    test('does not allow using fallback params despite suspense', async ({ browser }) => {
      // Fallback params cannot be statically prerendered (in a server segment)
      const errorPattern = ERROR_PATTERNS.missingGSP
      const routeInDev = '/default/fallback-params/123'
      const routeInBuild = '/default/fallback-params/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
{
  "description": "Page "/default/fallback-params/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.\nLearn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic",
  "environmentLabel": null,
  "label": "Runtime Error",
  "source": null,
  "stack": [],
}
`
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, {
          isMinified: true,
        })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Page "/default/fallback-params/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.
         Learn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic
             at ignore-listed frames

         > Build error occurred
         Error: Failed to collect page data for /default/fallback-params/[slug]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow passing fallback params to a client component despite suspense', async ({
      browser,
    }) => {
      // Params passed to a client component cannot be statically prerendered,
      // because the RSC payload is still partial.
      // (it's not the same as a client segment, where the RSC payload is complete)
      const errorPattern = ERROR_PATTERNS.missingGSP
      const routeInDev = '/default/fallback-params-passed-to-client/123'
      const routeInBuild = '/default/fallback-params-passed-to-client/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
{
  "description": "Page "/default/fallback-params-passed-to-client/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.\nLearn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic",
  "environmentLabel": null,
  "label": "Runtime Error",
  "source": null,
  "stack": [],
}
`
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, {
          isMinified: true,
        })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Page "/default/fallback-params-passed-to-client/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.
         Learn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic
             at ignore-listed frames

         > Build error occurred
         Error: Failed to collect page data for /default/fallback-params-passed-to-client/[slug]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using fallback params via `useParams()` in a client segment despite suspense', async ({
      browser,
    }) => {
      const errorPattern = ERROR_PATTERNS.missingGSP
      const routeInDev = '/default/fallback-params-client-segment/123'
      const routeInBuild = '/default/fallback-params-client-segment/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
{
  "description": "Page "/default/fallback-params-client-segment/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.\nLearn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic",
  "environmentLabel": null,
  "label": "Runtime Error",
  "source": null,
  "stack": [],
}
`
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, {
          isMinified: true,
        })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Page "/default/fallback-params-client-segment/[slug]": \`ensureStatic = "navigation"\` requires an exported \`generateStaticParams()\` function.
         Learn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic
             at ignore-listed frames

         > Build error occurred
         Error: Failed to collect page data for /default/fallback-params-client-segment/[slug]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  describeGroup('data', 'dynamic head', () => {
    test('does not allow dynamic metadata', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.metadata.uncachedData
      const route = '/default/dynamic-metadata'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data in \`generateMetadata()\` on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/dynamic-metadata/page.tsx (7:19) @ Module.generateMetadata
         >  7 |   await connection()
              |                   ^",
           "stack": [
             "Module.generateMetadata app/default/dynamic-metadata/page.tsx (7:19)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/dynamic-metadata": Next.js encountered uncached or runtime data in \`generateMetadata()\` on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data: cache the data used by \`generateMetadata()\` with \`"use cache"\` (does not apply to \`connection()\`)
           - [static] Replace the dynamic data used by \`generateMetadata()\` with static data

         Learn more: https://nextjs.org/docs/messages/static-metadata-dynamic
             at Module.generateMetadata (app/default/dynamic-metadata/page.tsx:7:19)
            5 |
            6 | export async function generateMetadata(): Promise<Metadata> {
         >  7 |   await connection()
              |                   ^
            8 |   return {
            9 |     title: 'Dynamic title',
           10 |   }
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/dynamic-metadata" in your browser to investigate the error.
         Error occurred prerendering page "/default/dynamic-metadata". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/dynamic-metadata/page: /default/dynamic-metadata"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow dynamic viewport', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.viewport.uncachedData
      const route = '/default/dynamic-viewport'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data in \`generateViewport()\` on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/dynamic-viewport/page.tsx (7:19) @ Module.generateViewport
         >  7 |   await connection()
              |                   ^",
           "stack": [
             "Module.generateViewport app/default/dynamic-viewport/page.tsx (7:19)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/dynamic-viewport": Next.js encountered uncached or runtime data in \`generateViewport()\` on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data: cache the data used by \`generateViewport()\` with \`"use cache"\` (does not apply to \`connection()\`)
           - [static] Replace the dynamic data used by \`generateViewport()\` with static data

         Learn more: https://nextjs.org/docs/messages/static-viewport-dynamic
             at Module.generateViewport (app/default/dynamic-viewport/page.tsx:7:19)
            5 |
            6 | export async function generateViewport(): Promise<Viewport> {
         >  7 |   await connection()
              |                   ^
            8 |   return {
            9 |     themeColor: '#d692b7',
           10 |   }
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/dynamic-viewport" in your browser to investigate the error.
         Error occurred prerendering page "/default/dynamic-viewport". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/dynamic-viewport/page: /default/dynamic-viewport"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  describeGroup('params', 'static params', () => {
    // Static params are statically prerenderable, so they're allowed.

    test('allows using static params with suspense', async ({ browser }) => {
      // TODO(ensure-static): test ISR fallback behavior, we should not do those
      const routeInDev = '/default/static-params/123'
      const routeInBuild = '/default/static-params/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(routeInBuild)
        expectPrerenderSuccess(result)
      }
    })

    test('allows using static params without suspense', async ({ browser }) => {
      const routeInDev = '/default/static-params-blocking/123'
      const routeInBuild = '/default/static-params-blocking/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(routeInBuild)
        expectPrerenderSuccess(result)
      }
    })

    test('allows using root params without suspense', async ({ browser }) => {
      const routeInDev = '/with-root-param/en'
      const routeInBuild = '/with-root-param/[lang]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(routeInBuild)
        expectPrerenderSuccess(result)
      }
    })

    test('does not allow empty static params', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.emptyGSP
      const routeInDev = '/default/static-params-empty/123'
      const routeInBuild = '/default/static-params-empty/[slug]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

         Learn more: https://nextjs.org/docs/messages/empty-generate-static-params",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/default/static-params-empty/[slug]/page.tsx (4:10) @ generateStaticParams
         > 4 |   return []
             |          ^",
           "stack": [
             "generateStaticParams app/default/static-params-empty/[slug]/page.tsx (4:10)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

         Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
             at generateStaticParams (app/default/static-params-empty/[slug]/page.tsx:4:10)
           2 |
           3 | export async function generateStaticParams() {
         > 4 |   return []
             |          ^
           5 | }
           6 |
           7 | export const ensureStatic = 'navigation'

         > Build error occurred
         Error: Failed to collect page data for /default/static-params-empty/[slug]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow incomplete static params', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.incompleteGSP
      const routeInDev = '/default/static-params-incomplete/123/foo'
      const routeInBuild = '/default/static-params-incomplete/[slug]/[snail]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
{
  "description": "Page "/default/static-params-incomplete/[slug]/[snail]": \`generateStaticParams()\` returned incomplete params. Routes using \`ensureStatic = "navigation"\` must return every dynamic route parameter. Missing: "snail".\nLearn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic",
  "environmentLabel": null,
  "label": "Runtime Error",
  "source": null,
  "stack": [],
}
`
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Page "/default/static-params-incomplete/[slug]/[snail]": \`generateStaticParams()\` returned incomplete params. Routes using \`ensureStatic = "navigation"\` must return every dynamic route parameter. Missing: "snail".
         Learn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic
             at ignore-listed frames

         > Build error occurred
         Error: Failed to collect page data for /default/static-params-incomplete/[slug]/[snail]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow incomplete static params even if unused', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.incompleteGSP
      const routeInDev = '/default/static-params-incomplete-unused/123/foo'
      const routeInBuild = '/default/static-params-incomplete-unused/[slug]/[snail]'
      if (isNextDev) {
        await openPage(browser, next, routeInDev)
        const error = await getRedboxErrors(browser, 'open')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
{
  "description": "Page "/default/static-params-incomplete-unused/[slug]/[snail]": \`generateStaticParams()\` returned incomplete params. Routes using \`ensureStatic = "navigation"\` must return every dynamic route parameter. Missing: "snail".\nLearn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic",
  "environmentLabel": null,
  "label": "Runtime Error",
  "source": null,
  "stack": [],
}
`
        )
      } else {
        const result = await prerenderPage(routeInBuild)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Page "/default/static-params-incomplete-unused/[slug]/[snail]": \`generateStaticParams()\` returned incomplete params. Routes using \`ensureStatic = "navigation"\` must return every dynamic route parameter. Missing: "snail".
         Learn more: https://nextjs.org/docs/messages/generate-static-params#with-ensurestatic
             at ignore-listed frames

         > Build error occurred
         Error: Failed to collect page data for /default/static-params-incomplete-unused/[slug]/[snail]
             at <next-internal> {
           type: 'Error'
         }"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  describeGroup('data', 'excluded caches', () => {
    test('does not allow using a non-prerenderable cache despite suspense', async ({ browser }) => {
      const errorPattern = ERROR_PATTERNS.body.runtimeData
      const route = '/default/excluded-caches/non-prerenderable-cache'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered runtime data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/excluded-caches/non-prerenderable-cache/page.tsx (17:9) @ Inner
         > 17 |   await nonPrerenderableCache()
              |         ^",
           "stack": [
             "Inner app/default/excluded-caches/non-prerenderable-cache/page.tsx (17:9)",
             "Page app/default/excluded-caches/non-prerenderable-cache/page.tsx (10:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/excluded-caches/non-prerenderable-cache": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/excluded-caches/non-prerenderable-cache/page.tsx:17:9)
             at Page (app/default/excluded-caches/non-prerenderable-cache/page.tsx:10:9)
           15 |
           16 | async function Inner() {
         > 17 |   await nonPrerenderableCache()
              |         ^
           18 |   return <p>Non-prerenderable data</p>
           19 | }
           20 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/excluded-caches/non-prerenderable-cache" in your browser to investigate the error.
         Error occurred prerendering page "/default/excluded-caches/non-prerenderable-cache". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/excluded-caches/non-prerenderable-cache/page: /default/excluded-caches/non-prerenderable-cache"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('allows using a non-shell cache with suspense', async ({ browser }) => {
      const route = '/default/excluded-caches/non-shell-cache'
      if (isNextDev) {
        await openPage(browser, next, route)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(route)
        expectPrerenderSuccess(result)
      }
    })
  })

  describeGroup('client-holes', 'browser bailout', () => {
    test('allows `use(browser())` with suspense', async ({ browser }) => {
      // Browser-only content does not require a resume render,
      // so it's allowed in a fully-static page. It still needs a
      // suspense to not block the root.
      const route = '/default/use-browser'
      if (isNextDev) {
        await openPage(browser, next, route)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(route)
        expectPrerenderSuccess(result)
      }
    })

    test('[FAILING] allows blocking `use(browser())` with `instant = false`', async ({
      browser,
    }) => {
      // Browser-only content does not require a resume render,
      // so it's allowed in a fully-static page.
      // Here, it blocks the root, but that should be allowed due to `instant = false`.
      const route = '/default/instant-false/use-browser-blocking'
      if (isNextDev) {
        await openPage(browser, next, route)

        // The redbox will be closed.
        await overlay(browser).openRedbox()
        let errors = await createRedboxSnapshot(browser, next)

        // We should not report any errors related to `ensureStatic`.
        expect(staticRouteValidationErrors(errors)).toEqual([])

        // FAILING: `instant = false` errors here even though it shouldn't
        errors = removeExpectedError(errors, (err) => {
          return (
            err.label === 'Runtime Error' &&
            err.description!.startsWith(
              'The server render could not complete because client rendering was requested outside a Suspense boundary'
            )
          )
        })
        // Instant validation will fail, because the root is blocked in SSR.
        errors = removeExpectedError(errors, (err) => {
          return err.description!.startsWith(
            `Route "${route}": Could not validate \`instant\` because an error prevented the target segment from rendering.`
          )
        })

        // There should be no other errors.
        expect(errors).toEqual([])
      } else {
        const result = await prerenderPage(route)

        // FAILING: `instant = false` should allow this
        // expectPrerenderSuccess(result)

        // We should not report any validation errors.
        expect(isStaticRouteValidationError('build', result.cliOutput)).toBe(false)

        await expectInlineSnapshot(
          getPrerenderOutput(result.cliOutput, { isMinified: true }),
          `
         "Error occurred prerendering page "/default/instant-false/use-browser-blocking". Read more: https://nextjs.org/docs/messages/prerender-error
         Error: The server render could not complete because client rendering was requested outside a Suspense boundary. See this error's cause for additional details.
             at BrowserOnly (app/default/instant-false/use-browser-blocking/client.tsx:7:6)
            5 |
            6 | export function BrowserOnly() {
         >  7 |   use(browser())
              |      ^
            8 |   return <p>Browser-only content</p>
            9 | }
           10 | {
           digest: '<error-digest>'
         }

         > Export encountered errors on 1 path:
         	/default/instant-false/use-browser-blocking/page: /default/instant-false/use-browser-blocking"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('allows blocking `use(browser())` with suspense-above-body', async ({ browser }) => {
      // Browser-only content does not require a resume render,
      // so it's allowed in a fully-static page.
      // Here, it blocks the root, which errors in dev, but we should not
      // show a validation error related to `ensureStatic`.
      const route = '/suspense-above-body/use-browser-blocking'
      if (isNextDev) {
        await openPage(browser, next, route)

        // In SSR, the redbox will be open due to the missing tags error.
        await overlay(browser).waitForRedbox()

        // The instant validation error is reported asynchronously, after the
        // missing tags error, so retry until both expected errors are present.
        let snapshot!: RedboxSnapshot
        let errors!: ErrorSnapshot[]
        await expect(async () => {
          // A previous attempt may have paginated past the first error.
          await goToFirstRedboxError(browser)
          snapshot = await createRedboxSnapshot(browser, next)

          // The root layout is blocked, which triggers the "missing tags" error
          // TODO: this seems like a false positive caused by react's "switched to client rendering" HTML?
          let remaining = removeExpectedError(snapshot, (err) => {
            return (
              err.label === 'Runtime Error' &&
              err.description!.startsWith('Missing <html> and <body> tags in the root layout.')
            )
          })
          // Instant validation will fail, because the root is blocked in SSR.
          remaining = removeExpectedError(remaining, (err) => {
            return err.description!.startsWith(
              `Route "${route}": Could not validate \`instant\` because an error prevented the target segment from rendering.`
            )
          })
          errors = remaining
        }).toPass({ timeout: 10_000, intervals: [500] })

        // We should not report any errors related to `ensureStatic`.
        expect(staticRouteValidationErrors(snapshot)).toEqual([])

        // There should be no other errors.
        expect(errors).toEqual([])
      } else {
        const result = await prerenderPage(route)
        expectPrerenderSuccess(result)
      }
    })
  })

  describeGroup('client-holes', 'client IO', () => {
    test('allows `use(io())` with suspense', async ({ browser }) => {
      // Browser-only content does not require a resume render,
      // so it's allowed in a fully-static page. It still needs a
      // suspense to not block the root.
      const route = '/default/use-io'
      if (isNextDev) {
        await openPage(browser, next, route)
        await expectDevValidationSuccess(browser)
      } else {
        const result = await prerenderPage(route)
        expectPrerenderSuccess(result)
      }
    })

    test('does not allow `use(io())` without suspense', async ({ browser }) => {
      // Browser-only content does not require a resume render,
      // so it's allowed in a fully-static page. It still needs a
      // suspense to not block the root.
      const errorPattern = ERROR_PATTERNS.body.uncachedDataClientOnly
      const route = '/default/blocking-use-io'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data during prerendering.",
           "environmentLabel": "Server",
           "label": "Blocking Route",
           "source": "app/default/blocking-use-io/client.tsx (6:6) @ ClientIO
         > 6 |   use(io())
             |      ^",
           "stack": [
             "ClientIO app/default/blocking-use-io/client.tsx (6:6)",
             "Page app/default/blocking-use-io/page.tsx (15:7)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, {
          isMinified: true,
        })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/blocking-use-io": Next.js encountered uncached or runtime data during prerendering.

         \`fetch(...)\`, \`cookies()\`, \`headers()\`, \`params\`, \`searchParams\`, or \`connection()\` accessed outside of \`<Suspense>\` prevents the route from being prerendered, blocking the page load and leading to a slower user experience.

         Ways to fix this:
           - [stream] Provide a placeholder with \`<Suspense fallback={...}>\` around the data access
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [block] Set \`export const instant = false\` to allow a blocking route

         Learn more: https://nextjs.org/docs/messages/blocking-prerender-dynamic
             at ClientIO (app/default/blocking-use-io/client.tsx:6:6)
             at Page (app/default/blocking-use-io/page.tsx:15:7)
           4 |
           5 | export function ClientIO() {
         > 6 |   use(io())
             |      ^
           7 |   return <p>{\`Client dynamic data\`}</p>
           8 | }
           9 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/blocking-use-io" in your browser to investigate the error.
         Error occurred prerendering page "/default/blocking-use-io". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/blocking-use-io/page: /default/blocking-use-io"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })

  describeGroup('client-holes', 'mixed server and client holes', () => {
    test('does not allow using `connection()` when the page also has an allowed browser bailout', async ({
      browser,
    }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/mixed-server-client/connection-and-browser'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/mixed-server-client/connection-and-browser/page.tsx (21:19) @ Inner
         > 21 |   await connection()
              |                   ^",
           "stack": [
             "Inner app/default/mixed-server-client/connection-and-browser/page.tsx (21:19)",
             "Page app/default/mixed-server-client/connection-and-browser/page.tsx (14:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/mixed-server-client/connection-and-browser": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/mixed-server-client/connection-and-browser/page.tsx:21:19)
             at Page (app/default/mixed-server-client/connection-and-browser/page.tsx:14:9)
           19 |
           20 | async function Inner() {
         > 21 |   await connection()
              |                   ^
           22 |   return <p>Dynamic data</p>
           23 | }
           24 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/mixed-server-client/connection-and-browser" in your browser to investigate the error.
         Error occurred prerendering page "/default/mixed-server-client/connection-and-browser". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/mixed-server-client/connection-and-browser/page: /default/mixed-server-client/connection-and-browser"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using `connection()` when the page also has an allowed `useSearchParams()`', async ({
      browser,
    }) => {
      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/mixed-server-client/connection-and-use-search-params'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')
        expectErrorSnapshotToMatchPattern(error, errorPattern.dev)
        await expectInlineSnapshot(
          error,
          `
         {
           "description": "Next.js encountered uncached data on a route that must be fully static.",
           "environmentLabel": "Server",
           "label": "Static Route",
           "source": "app/default/mixed-server-client/connection-and-use-search-params/page.tsx (21:19) @ Inner
         > 21 |   await connection()
              |                   ^",
           "stack": [
             "Inner app/default/mixed-server-client/connection-and-use-search-params/page.tsx (21:19)",
             "Page app/default/mixed-server-client/connection-and-use-search-params/page.tsx (14:9)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/mixed-server-client/connection-and-use-search-params": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/mixed-server-client/connection-and-use-search-params/page.tsx:21:19)
             at Page (app/default/mixed-server-client/connection-and-use-search-params/page.tsx:14:9)
           19 |
           20 | async function Inner() {
         > 21 |   await connection()
              |                   ^
           22 |   return <p>Dynamic data</p>
           23 | }
           24 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/mixed-server-client/connection-and-use-search-params" in your browser to investigate the error.
         Error occurred prerendering page "/default/mixed-server-client/connection-and-use-search-params". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/mixed-server-client/connection-and-use-search-params/page: /default/mixed-server-client/connection-and-use-search-params"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })

    test('does not allow using `connection()` when the page also has an allowed `use(io())`', async ({
      browser,
    }) => {
      // TODO(ensure-static): `use(io())` in the client segment is being
      // misreported as a server hole even though it's allowed, so we get
      // two errors instead of one.
      // This happens because `use(io())` is not filtered out by
      // `isClientHookDynamicError` like `useParams` is.

      const errorPattern = ERROR_PATTERNS.body.uncachedData
      const route = '/default/mixed-server-client/connection-and-use-io'
      if (isNextDev) {
        await openPage(browser, next, route)
        const error = await getRedboxErrors(browser, 'collapsed')

        // (deliberately not using `expectErrorSnapshotToMatchPattern`, which only
        // checks inclusion)
        expect(error).toEqual([
          matchErrorSnapshot(errorPattern.dev),
          matchErrorSnapshot(errorPattern.dev),
        ])

        await expectInlineSnapshot(
          error,
          `
         [
           {
             "description": "Next.js encountered uncached data on a route that must be fully static.",
             "environmentLabel": "Server",
             "label": "Static Route",
             "source": "app/default/mixed-server-client/connection-and-use-io/client.tsx (6:6) @ ClientIO
         > 6 |   use(io())
             |      ^",
             "stack": [
               "ClientIO app/default/mixed-server-client/connection-and-use-io/client.tsx (6:6)",
               "Page app/default/mixed-server-client/connection-and-use-io/page.tsx (11:9)",
             ],
           },
           {
             "description": "Next.js encountered uncached data on a route that must be fully static.",
             "environmentLabel": "Server",
             "label": "Static Route",
             "source": "app/default/mixed-server-client/connection-and-use-io/page.tsx (21:19) @ Inner
         > 21 |   await connection()
              |                   ^",
             "stack": [
               "Inner app/default/mixed-server-client/connection-and-use-io/page.tsx (21:19)",
               "Page app/default/mixed-server-client/connection-and-use-io/page.tsx (14:9)",
             ],
           },
         ]
        `
        )
      } else {
        const result = await prerenderPage(route)
        const error = getPrerenderOutput(result.cliOutput, { isMinified: true })
        expect(error).toMatch(errorPattern.build)
        await expectInlineSnapshot(
          error,
          `
         "Error: Route "/default/mixed-server-client/connection-and-use-io": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at Inner (app/default/mixed-server-client/connection-and-use-io/page.tsx:21:19)
             at Page (app/default/mixed-server-client/connection-and-use-io/page.tsx:14:9)
           19 |
           20 | async function Inner() {
         > 21 |   await connection()
              |                   ^
           22 |   return <p>Dynamic data</p>
           23 | }
           24 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/mixed-server-client/connection-and-use-io" in your browser to investigate the error.
         Error: Route "/default/mixed-server-client/connection-and-use-io": Next.js encountered uncached or runtime data on a route that must be fully static.

         This route is configured to be fully static, but some data requires rendering at request time.

         Ways to fix this:
           - [cache] For uncached data (\`fetch\`, database calls): cache the access with \`"use cache"\` (does not apply to \`connection()\`)
           - [remove] Remove the data access
           - [client] Read the data on the client

         Learn more: https://nextjs.org/docs/messages/static-route-dynamic
             at ClientIO (app/default/mixed-server-client/connection-and-use-io/client.tsx:6:6)
             at Page (app/default/mixed-server-client/connection-and-use-io/page.tsx:11:9)
           4 |
           5 | export function ClientIO() {
         > 6 |   use(io())
             |      ^
           7 |   return <p>{\`Client dynamic data\`}</p>
           8 | }
           9 |
         To debug the issue, start the app in development mode by running \`next dev\`, then open "/default/mixed-server-client/connection-and-use-io" in your browser to investigate the error.
         Error occurred prerendering page "/default/mixed-server-client/connection-and-use-io". Read more: https://nextjs.org/docs/messages/prerender-error

         > Export encountered errors on 1 path:
         	/default/mixed-server-client/connection-and-use-io/page: /default/mixed-server-client/connection-and-use-io"
        `
        )
        expect(result.exitCode).toBe(1)
      }
    })
  })
}

function ensureArray<T>(value: T | T[]): T[] {
  return Array.isArray(value) ? value : [value]
}

async function goToFirstRedboxError(browser: Browser) {
  const previous = browser.locator('[data-nextjs-dialog-error-previous]')
  while ((await previous.count()) > 0 && (await previous.isEnabled())) {
    await previous.click()
  }
}

function removeExpectedError(
  errors: RedboxSnapshot,
  shouldRemove: (error: ErrorSnapshot) => boolean
): ErrorSnapshot[] {
  if (!Array.isArray(errors)) {
    throw new Error('Expected to receive multiple errors to filter')
  }
  let found = false
  const result = errors.filter((err) => {
    if (shouldRemove(err)) {
      found = true
      return false
    } else {
      return true
    }
  })
  if (!found) {
    throw new Error(
      `Did not find expected error in errors array: ${JSON.stringify(errors, null, 2)}`
    )
  }
  return result
}
