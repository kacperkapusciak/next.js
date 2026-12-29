// Ported from test/e2e/app-dir/use-cache-search-params/use-cache-search-params.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, expectRedbox, overlay } from '../../../../support/overlay.ts'

interface BuildResult {
  exitCode: number
  cliOutput: string
}

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

async function assertNoConsoleErrors(browser: Browser) {
  const warningsAndErrors = (await browserLogs(browser)).filter(
    ({ source, message }) =>
      source === 'warning' ||
      (source === 'error' &&
        // These are expected when we visit 404 pages.
        !message.startsWith('Failed to load resource: the server responded with a status of 404'))
  )
  expect(warningsAndErrors).toEqual([])
}

const getExpectedErrorMessage = (route: string) =>
  `Route "${route}": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache`

// We use separate per-page prerenders for CLI output, which we cannot do in deploy.
test.describe('use-cache-search-params', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-search-params/use-cache-search-params.test.ts',
    setup: {
      skipStart: isNextStart,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeAll(async () => {
    if (isNextStart) {
      const args = ['--experimental-build-mode', 'compile']
      const result = await next.call<BuildResult>('build', { args })
      if (result.exitCode !== 0) {
        throw new Error('Failed to build. CLI Output:\n\n' + result.cliOutput)
      }
    }
  })

  const prerenderPattern = async (pattern: string) => {
    const args = ['--experimental-build-mode', 'generate', '--debug-build-paths', pattern]
    const result = await next.call<BuildResult>('build', { args })
    if (result.cliOutput.includes(`Pattern "${pattern}" did not match any files`)) {
      throw new Error(`Pattern "${pattern}" did not match any files`)
    }
    return result
  }

  const prerenderPage = (route: string) => {
    return prerenderPattern(`app${route}/page.tsx`)
  }

  test.describe('when searchParams are used inside of "use cache"', () => {
    test('should show an error', async ({ browser }) => {
      const route = '/search-params-used'
      if (isNextDev) {
        await openPage(browser, next, `${route}?foo=1`)
        await expectRedbox(
          browser,
          `
         {
           "description": "Route "/search-params-used": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.
         Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
           "environmentLabel": "Cache",
           "label": "Runtime Error",
           "source": "app/search-params-used/page.tsx (8:17) @ Page
         >  8 |   const param = (await searchParams).foo
              |                 ^",
           "stack": [
             "Page app/search-params-used/page.tsx (8:17)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        expect(result.cliOutput).toContain(getExpectedErrorMessage(route))
        expect(result.exitCode).toBe(1)
      }
    })
  })

  test.describe('when searchParams are caught inside of "use cache"', () => {
    const route = '/search-params-caught'
    test('should show an error', async ({ browser }) => {
      if (isNextDev) {
        await openPage(browser, next, `${route}?foo=1`)
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "Route "/search-params-caught": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.
         Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
           "environmentLabel": "Server",
           "label": "Console Error",
           "source": "app/search-params-caught/page.tsx (11:5) @ Page
         > 11 |     param = (await searchParams).foo
              |     ^",
           "stack": [
             "Page app/search-params-caught/page.tsx (11:5)",
           ],
         }
        `
        )
      } else {
        const result = await prerenderPage(route)
        expect(result.cliOutput).toContain(getExpectedErrorMessage(route))
        expect(result.exitCode).toBe(1)
      }
    })

    test(
      'should also show an error after the second reload',
      { skip: forceGate('dev') },
      async ({ browser }) => {
        // There was an obscure bug that lead to the error not being triggered
        // anymore starting with the third request. We test this scenario
        // explicitly to ensure we won't regress.
        await openPage(browser, next, `${route}?foo=1`)
        await browser.reload()
        await browser.reload()

        await expectCollapsedRedbox(
          browser,
          `
       {
         "description": "Route "/search-params-caught": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.
       Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Server",
         "label": "Console Error",
         "source": "app/search-params-caught/page.tsx (11:5) @ Page
       > 11 |     param = (await searchParams).foo
            |     ^",
         "stack": [
           "Page app/search-params-caught/page.tsx (11:5)",
         ],
       }
      `
        )
      }
    )
  })

  test.describe('when searchParams are unused inside of "use cache"', () => {
    const route = '/search-params-unused'
    test('should not show an error', async ({ browser }) => {
      if (isNextDev) {
        const outputIndex = (await next.get<string>('cliOutput')).length
        await openPage(browser, next, `${route}?foo=1`)

        await overlay(browser).waitForNoRedbox()

        const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(cliOutput).not.toContain(getExpectedErrorMessage(route))
      } else {
        const result = await prerenderPage(route)
        expect(result.cliOutput).not.toContain(getExpectedErrorMessage(route))
        expect(result.exitCode).toBe(0)
      }
    })
  })

  test('should show an error when searchParams are used inside of a cached generateMetadata', async ({
    browser,
  }) => {
    const route = '/search-params-used-generate-metadata'
    if (isNextDev) {
      await openPage(browser, next, `${route}?title=foo`)
      await expectRedbox(
        browser,
        `
       {
         "description": "Route "/search-params-used-generate-metadata": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.
       Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": "app/search-params-used-generate-metadata/page.tsx (9:17) @ generateMetadata
       >  9 |   const title = (await searchParams).title
            |                 ^",
         "stack": [
           "generateMetadata app/search-params-used-generate-metadata/page.tsx (9:17)",
         ],
       }
      `
      )
    } else {
      const result = await prerenderPage(route)
      expect(result.cliOutput).toContain(getExpectedErrorMessage(route))
      expect(result.exitCode).toBe(1)
    }
  })

  test('should show an error when searchParams are used inside of a cached generateViewport', async ({
    browser,
  }) => {
    const route = '/search-params-used-generate-viewport'
    if (isNextDev) {
      await openPage(browser, next, `${route}?color=red`)
      await expectRedbox(
        browser,
        `
       {
         "description": "Route "/search-params-used-generate-viewport": \`searchParams\` can't be read inside \`"use cache"\`. Await it outside the cached function and pass what you need as an argument.
       Learn more: https://nextjs.org/docs/messages/next-request-in-use-cache",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": "app/search-params-used-generate-viewport/page.tsx (9:17) @ generateViewport
       >  9 |   const color = (await searchParams).color
            |                 ^",
         "stack": [
           "generateViewport app/search-params-used-generate-viewport/page.tsx (9:17)",
         ],
       }
      `
      )
    } else {
      const result = await prerenderPage(route)
      expect(result.cliOutput).toContain(getExpectedErrorMessage(route))
      expect(result.exitCode).toBe(1)
    }
  })

  test.describe('runtime behavior', { skip: forceGate('start') }, () => {
    test.afterEach(() => next.call('stop'))
    test('should resume a cached page that does not access search params without hydration errors', async ({
      browser,
    }) => {
      const result = await next.call<BuildResult>('build', {
        args: ['--debug-build-paths', 'app/search-params-unused/page.tsx'],
      })
      if (result.exitCode !== 0) {
        throw new Error('Failed to build. CLI Output:\n\n' + result.cliOutput)
      }

      await next.call('start', { skipBuild: true })

      await openPage(browser, next, '/search-params-unused', {
        disableJavaScript: true,
      })

      const prerenderedPageDate = await browser.locator('#page-date').textContent()

      await openPage(browser, next, '/search-params-unused', {
        pushErrorAsConsoleLog: true,
      })

      // After hydration, the resumed page date should be the prerendered date.
      // Note: When cacheComponents is not enabled, the page is not actually
      // prerendered, but because the page is cached on the first page load, the
      // date should still be the same for the second page load.
      await browser.locator('#page-date').waitFor({ timeout: 5_000 })
      expect(await browser.locator('#page-date').textContent()).toBe(prerenderedPageDate)

      // There should also be no hydration errors due to a buildtime date being
      // replaced by a new runtime date.
      await assertNoConsoleErrors(browser)
    })
  })
})
