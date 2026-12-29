// Ported from test/development/browser-logs/browser-logs.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, fileRef, isTurbopack, type NextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'

const bundlerName = isTurbopack ? 'Turbopack' : 'Webpack'

/** The app's own output since the last `clear()`, which is all the source reads from stdout. */
function captureLogs(next: NextApp) {
  let start = 0
  const output = () => next.get<string>('cliOutput')
  return {
    clear: async () => {
      start = (await output()).length
    },
    read: async () => stripAnsi((await output()).slice(start)),
  }
}

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe(`Terminal Logging (${bundlerName})`, () => {
  test.describe('Pages Router', () => {
    const next = createNextApp({
      source: 'test/development/browser-logs/browser-logs.test.ts',
      setup: {
        files: {
          pages: fileRef('fixtures/pages'),
          'next.config.js': fileRef('fixtures/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const logs = captureLogs(next)
    test.beforeEach(() => logs.clear())

    test('should forward client component logs', async ({ browser }) => {
      await openPage(browser, next, '/pages-client-log')
      await browser.locator('#log-button').first().waitFor()
      await browser.locator('#log-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        expect(logOutput).toContain('[browser] Log from pages router client component')
      }).toPass({ timeout: 3_000 })
    })

    test('should handle circular references safely', async ({ browser }) => {
      await openPage(browser, next, '/circular-refs')
      await browser.locator('#circular-button').first().waitFor()
      await browser.locator('#circular-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        expect(logOutput).toContain('[browser] Circular object:')
        expect(logOutput).toContain('[Circular]')
      }).toPass({ timeout: 3_000 })
    })

    test('should respect default depth limit', async ({ browser }) => {
      await openPage(browser, next, '/deep-objects')
      await browser.locator('#deep-button').first().waitFor()
      await browser.locator('#deep-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        expect(logOutput).toContain('[browser] Deep object: {')
        expect(logOutput).toContain('level1: {')
        expect(logOutput).toContain('level2: { level3: { level4: { level5:')
        expect(logOutput).toContain("'[Object]'")
      }).toPass({ timeout: 3_000 })
    })

    test('should show source-mapped errors in pages router', async ({ browser }) => {
      await openPage(browser, next, '/pages-client-error')
      await browser.locator('#error-button').first().waitFor()

      await logs.clear()

      await browser.locator('#error-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        const browserErrorPattern =
          /\[browser\] Uncaught Error: Client error in pages router\n\s+at throwClientError \(pages\/pages-client-error\.js:2:\d+\)\n\s+at callClientError \(pages\/pages-client-error\.js:6:\d+\)/
        expect(logOutput).toMatch(browserErrorPattern)
      }).toPass({ timeout: 3_000 })
    })

    test('should show source-mapped errors for server errors from pages router ', async ({
      browser,
    }) => {
      await openPage(browser, next, '/pages-server-error')

      await expect(async () => {
        const newLogs = await logs.read()

        const browserErrorPattern =
          /\[browser\] Uncaught Error: Server error in pages router\n\s+at throwPagesServerError \(pages\/pages-server-error\.js:2:\d+\)\n\s+at callPagesServerError \(pages\/pages-server-error\.js:6:\d+\)/
        expect(newLogs).toMatch(browserErrorPattern)
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('App Router - Server Components', () => {
    const next = createNextApp({
      source: 'test/development/browser-logs/browser-logs.test.ts',
      setup: {
        files: {
          app: fileRef('fixtures/app'),
          'next.config.js': fileRef('fixtures/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const logs = captureLogs(next)
    test.beforeEach(() => logs.clear())

    test('should not re-log server component logs', async () => {
      await (await fetch(next.url + '/server-log')).text()

      await expect(async () => {
        const newLogs = await logs.read()
        expect(newLogs).toContain('Server component console.log')
      }).toPass({ timeout: 2_000 })

      const newLogs = await logs.read()

      expect(newLogs).not.toContain('[browser] Server component console.log')
      expect(newLogs).not.toContain('[browser] Server component console.error')
    })

    test('should show source-mapped errors for server components', async ({ browser }) => {
      await openPage(browser, next, '/server-error')

      await expect(async () => {
        const newLogs = await logs.read()

        const browserErrorPattern =
          /\[browser\] Uncaught Error: Server component error in app router\n\s+at throwServerError \(app\/server-error\/page\.js:2:\d+\)\n\s+at callServerError \(app\/server-error\/page\.js:6:\d+\)\n\s+at ServerErrorPage \(app\/server-error\/page\.js:10:\d+\)/
        expect(newLogs).toMatch(browserErrorPattern)
      }).toPass({ timeout: 3_000 })
    })

    // Cache Components validation errors are logged on the server during the
    // dev render and are also sent to the browser to show in the dev overlay.
    // The browser then logs them to its own console, which the
    // browser-to-terminal log forwarding would otherwise replay back to the
    // CLI, duplicating the error. Only applies with Cache Components enabled.
    if (isCacheComponentsEnabled) {
      test('logs the validation error on the server without re-logging the forwarded browser copy', async ({
        browser,
      }) => {
        await openPage(browser, next, '/cache-components-error', { recordLogs: true })

        // Wait until the browser has logged the validation error to its own
        // console. This is the same console.error that schedules the log
        // forwarding, so once it appears any forwarded copy has been queued.
        await expect(async () => {
          expect(await browserLogs(browser)).toContain(
            expect.objectContaining({
              source: 'error',
              message: expect.stringContaining(
                'Route "/cache-components-error": Next.js encountered the unstable value'
              ),
            })
          )
        }).toPass({ timeout: 3_000 })

        // Emit a marker afterwards. The forwarding queue preserves order, so
        // once the marker reaches the terminal we know a forwarded copy of the
        // error would already be there too.
        await browser.evaluate(`console.log('forward-flush-marker')`)
        await expect
          .poll(() => logs.read(), { timeout: 3_000 })
          .toContain('[browser] forward-flush-marker')

        const output = await logs.read()

        // The validation error is logged directly by the dev server. It is also
        // sent to the browser, which logs it to its own console, but the
        // browser-to-terminal log forwarding skips it since it already
        // originated on the server. It should therefore appear exactly once.
        const validationError =
          'Route "/cache-components-error": Next.js encountered the unstable value'
        expect(output.split(validationError)).toHaveLength(2)
      })
    }
  })

  test.describe('App Router - Client Components', () => {
    const next = createNextApp({
      source: 'test/development/browser-logs/browser-logs.test.ts',
      setup: {
        files: {
          app: fileRef('fixtures/app'),
          'next.config.js': fileRef('fixtures/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const logs = captureLogs(next)
    test.beforeEach(() => logs.clear())

    test('should forward client component logs in app router', async ({ browser }) => {
      await openPage(browser, next, '/client-log')
      await browser.locator('#log-button').first().waitFor()
      await browser.locator('#log-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        expect(logOutput).toContain('[browser] Client component log from app router')
      }).toPass({ timeout: 3_000 })
    })

    test('should show source-mapped errors for client components', async ({ browser }) => {
      await openPage(browser, next, '/client-error')
      await browser.locator('#error-button').first().waitFor()

      await logs.clear()

      await browser.locator('#error-button').first().click()

      await expect(async () => {
        const logOutput = await logs.read()
        const browserErrorPattern =
          /\[browser\] Uncaught Error: Client component error in app router\n\s+at throwError \(app\/client-error\/page\.js:4:\d+\)\n\s+at callError \(app\/client-error\/page\.js:8:\d+\)/
        expect(logOutput).toMatch(browserErrorPattern)
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('App Router - Hydration Errors', () => {
    const next = createNextApp({
      source: 'test/development/browser-logs/browser-logs.test.ts',
      setup: {
        files: {
          app: fileRef('fixtures/app'),
          'next.config.js': fileRef('fixtures/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show hydration errors with owner stack trace', async ({ browser }) => {
      const logs = captureLogs(next)
      await logs.clear()
      await openPage(browser, next, '/hydration-error')

      let hydrationErrorLog = ''
      await expect(async () => {
        const hydrationMatch = (await logs.read()).match(
          /\[browser\].*Hydration[\s\S]*?\n(?=\[browser\]| *○| *⨯|$)/
        )
        expect(hydrationMatch).not.toBeNull()
        const log = hydrationMatch![0]
        expect(log).toMatch(/Page/)
        expect(log).toMatch(/app\/hydration-error\/page/)
        hydrationErrorLog = log
      }).toPass({ timeout: 3_000 })

      // Assert the entire hydration error message including owner stack trace
      await expectInlineSnapshot(
        hydrationErrorLog,
        `
       "[browser] Uncaught Error: Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:

       - A server/client branch \`if (typeof window !== 'undefined')\`.
       - Variable input such as \`Date.now()\` or \`Math.random()\` which changes each time it's called.
       - Date formatting in a user's locale which doesn't match the server.
       - External changing data without sending a snapshot of it along with the HTML.
       - Invalid HTML tag nesting.

       It can also happen if the client has a browser extension installed which messes with the HTML before React loaded.

       https://react.dev/link/hydration-mismatch

         ...
           <ScrollHandler renderTree={{...}}>
             <InnerScrollHandler scrollRef={{scrollRef:null, ...}} renderTree={{...}}>
               <ErrorBoundary errorComponent={undefined} errorStyles={undefined} errorScripts={undefined}>
                 <LoadingBoundary name="hydration-..." loading={null}>
                   <HTTPAccessFallbackBoundary notFound={undefined} forbidden={undefined} unauthorized={undefined}>
                     <RedirectBoundary isActive={true}>
                       <RedirectErrorBoundary router={{...}} isActive={true}>
                         <InnerLayoutRouter url="/hydration..." tree={[...]} params={{}} renderTree={{...}} segmentPath={[...]} ...>
                           <SegmentViewNode type="page" pagePath="hydration-...">
                             <SegmentTrieNode>
                             <ClientPageRoot Component={function Page} serverProvidedParams={{...}}>
                               <Page params={Promise} searchParams={Promise}>
                                 <div>
                                   <p>
       +                             client
       -                             server
                           ...
                         ...
               ...

           at <unknown> (https://react.dev/link/hydration-mismatch)
           at p (<anonymous>)
           at Page (app/hydration-error/page.js:7:7)
          5 |   return (
          6 |     <div>
       >  7 |       <p>{isClient ? 'client' : 'server'}</p>
            |       ^
          8 |     </div>
          9 |   )
         10 | }
       "
      `
      )
    })
  })

  test.describe('App Router - Edge Runtime', () => {
    const next = createNextApp({
      source: 'test/development/browser-logs/browser-logs.test.ts',
      setup: {
        files: {
          app: fileRef('fixtures/app'),
          'next.config.js': fileRef('fixtures/next.config.js'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const logs = captureLogs(next)
    test.beforeEach(() => logs.clear())

    test('should handle edge runtime errors with source mapping', async ({ browser }) => {
      await openPage(browser, next, '/edge-deep-stack')

      await expect(async () => {
        const logOutput = await logs.read()

        const browserErrorPattern =
          /\[browser\] Uncaught Error: Deep stack error during render\n\s+at functionA \(app\/edge-deep-stack\/page\.js:6:\d+\)\n\s+at functionB \(app\/edge-deep-stack\/page\.js:10:\d+\)\n\s+at functionC \(app\/edge-deep-stack\/page\.js:14:\d+\)\n\s+at EdgeDeepStackPage \(app\/edge-deep-stack\/page\.js:18:\d+\)/
        expect(logOutput).toMatch(browserErrorPattern)
      }).toPass({ timeout: 3_000 })
    })
  })
})
