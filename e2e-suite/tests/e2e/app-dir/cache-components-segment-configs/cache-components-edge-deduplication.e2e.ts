// Ported from test/e2e/app-dir/cache-components-segment-configs/cache-components-edge-deduplication.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../support/overlay.ts'

// Filter CLI output to only keep Turbopack error header lines (starting with ⨯ or
// standalone file:line:col) to accurately count error occurrences without counting
// console.error, stack traces, or forwarded browser logs.
function filterToErrorHeaders(output: string): string {
  return output
    .split('\n')
    .filter(
      (line) =>
        !line.includes('[browser]') &&
        !line.includes('console.error') &&
        !line.includes('at <unknown>') &&
        !line.includes('at Object.') &&
        !line.includes('at DevServer.') &&
        !line.includes('at DevBundlerService.') &&
        !line.includes('at async ')
    )
    .join('\n')
}

// Only Turbopack runs the transform on the layout once in edge and non-edge contexts
// so we only test this on Turbopack
test.describe('cache-components-edge-deduplication', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/cache-components-segment-configs/cache-components-edge-deduplication.test.ts',
    setup: { files: fileRef('fixtures/edge-deduplication'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not duplicate errors when layout is compiled for both edge and non-edge contexts', async ({
    browser,
  }) => {
    if (isNextDev) {
      await next.call('start')

      await openPage(browser, next, '/edge-with-layout/edge')
      await overlay(browser).waitForRedbox()
      await expectRedbox(
        browser,
        `
         {
           "description": "Route segment config "dynamic" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/edge-with-layout/layout.tsx (1:14)
         Error: Route segment config "dynamic" is not compatible with \`nextConfig.cacheComponents\`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components
         > 1 | export const dynamic = 'force-dynamic'
             |              ^^^^^^^",
           "stack": [],
         }
        `
      )

      // Count occurrences of the layout error at the specific location
      // Filter out browser logs to avoid counting forwarded browser errors
      const filteredOutput = filterToErrorHeaders(await next.get<string>('cliOutput'))
      const layoutErrorMatches = filteredOutput.match(
        /\.\/app\/edge-with-layout\/layout\.tsx:1:14/g
      )
      // We don't show an error stack, just the individual error messages at each location
      expect(layoutErrorMatches?.length).toBe(1)
    } else {
      const startError = await next.call('start').then(
        () => undefined,
        (error: Error) => error
      )
      expect(startError).toBeDefined()
      const cliOutput = await next.get<string>('cliOutput')

      // Check that both the layout and edge page errors appear
      expect(cliOutput).toContain('./app/edge-with-layout/layout.tsx')
      expect(cliOutput).toContain('./app/edge-with-layout/edge/page.tsx')
      expect(cliOutput).toContain(
        '"dynamic" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      expect(cliOutput).toContain(
        '"runtime" is not compatible with `nextConfig.cacheComponents`. Please remove it. Read more: https://nextjs.org/docs/app/guides/migrating-to-cache-components'
      )
      // Count occurrences of the layout error at the specific location
      const layoutErrorMatches = cliOutput.match(/\.\/app\/layout\.tsx:1:14/g)

      // The location appears once, in the formatted error message. The
      // stack of the build error holds framework frames only, and none of
      // them names the route.
      expect(layoutErrorMatches?.length).toBe(1)
    }
  })
})
