// Ported from test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { registerBundledAsyncImportTests } from './cache-components-dynamic-imports.util.ts'

const source =
  'test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports.test.ts'

test.describe('async imports in cacheComponents', () => {
  // Keep one fixture build or deployment for the bundled tests outside dev.
  registerBundledAsyncImportTests(source, isNextDev ? 'client-and-route-handler' : undefined)
})

// This block intentionally exercises a failed build, so there is no deployment to test.
test.describe(
  'async imports in cacheComponents - external packages',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source,
      setup: { files: fileRef('external'), skipStart: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // This is currently expected to fail because we can only track `import()` in bundled code,
    // and packages marked as external aren't bundled.
    test('does not instrument import() in external packages', async ({ browser }) => {
      const expectedError = 'https://nextjs.org/docs/messages/blocking-prerender-dynamic'
      if (!isNextDev) {
        // in prod, we fail during the build
        const startError = await next.call('start').then(
          () => undefined,
          (error: Error) => error
        )
        expect(startError).toBeDefined()
        expect(await next.get<string>('cliOutput')).toContain(expectedError)
      } else {
        // in dev, we fail when visiting the page
        await next.call('start')
        await openPage(browser, next, '/')
        await expect
          .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
          .toContain(expectedError)
      }
    })
  }
)
