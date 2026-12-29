// Ported from test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, loadRepoHelper } from '../../../../support/overlay.ts'

const { normalizeCacheHandlerPaths } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/app-custom-cache-handler-errors-test-utils.ts')
>('test/e2e/app-dir/app-custom-cache-handler-errors-test-utils.ts')

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe(
  'app-custom-cache-handler-errors - get throws',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors.test.ts',
      setup: { env: { CACHE_HANDLER_THROW_ON: 'get' } },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('surfaces the cache handler error', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      const readOutput = async () => (await next.get<string>('cliOutput')).slice(outputIndex)
      await openPage(browser, next, '/?input=x')

      if (next.isNextDev) {
        if (next.isTurbopack) {
          await expectRedbox(
            browser,
            `
         {
           "description": "CustomCacheHandler.get failed",
           "environmentLabel": "Prefetch",
           "label": "Runtime Error",
           "source": "app/page.tsx (19:14) @ CachedData
         > 19 |   return <p>{await getCachedData(input)}</p>
              |              ^",
           "stack": [
             "Object.get throwing-cache-handler.js (24:13)",
             "CachedData app/page.tsx (19:14)",
           ],
         }
        `
          )
        } else {
          // TODO(veil): Webpack renders the cache handler frame as a file:// URL,
          // which the redbox matcher flags as unintended.
          await expectRedbox(
            browser,
            `
         {
           "description": "CustomCacheHandler.get failed",
           "environmentLabel": "Prefetch",
           "label": "Runtime Error",
           "source": "app/page.tsx (19:14) @ CachedData
         > 19 |   return <p>{await getCachedData(input)}</p>
              |              ^",
           "stack": [
             "<FIXME-file-protocol>",
             "CachedData app/page.tsx (19:14)",
           ],
         }
        `
          )
        }
      }

      await expect
        .poll(readOutput, { timeout: 3_000 })
        .toContain('⨯ Error: CustomCacheHandler.get failed')

      // Give a potential unhandled rejection a chance to be reported before
      // asserting its absence.
      await setTimeout(1000)

      const cliOutput = normalizeCacheHandlerPaths(stripAnsi(await readOutput()))

      const errorBlock = next.isNextDev
        ? 'Error: CustomCacheHandler.get failed' +
          '\n    at Object.get (throwing-cache-handler.js:24:13)' +
          '\n    at async CachedData (app/page.tsx:19:14)' +
          "\n  17 |   const { input = 'default' } = await searchParams" +
          '\n  18 |' +
          '\n> 19 |   return <p>{await getCachedData(input)}</p>' +
          '\n     |              ^' +
          '\n  20 | }' +
          '\n  21 |' +
          '\n  22 | export default function Page({ {' +
          "\n  digest: '"
        : // In production, the frames below the cache handler frame are bundled
          // code, and are therefore not stable across bundlers and builds.
          'Error: CustomCacheHandler.get failed' +
          '\n    at Object.get (throwing-cache-handler.js:24:13)' +
          '\n    at '

      expect(cliOutput).toContain('⨯ ' + errorBlock)

      if (!next.isNextDev) {
        expect(cliOutput).toContain("  digest: '")
      }

      // The error must be logged exactly once, as a rendering error, and in
      // particular not additionally as an unhandled rejection.
      expect(cliOutput).not.toContain('unhandledRejection')
      expect(cliOutput.split(errorBlock).length - 1).toBe(1)
    })
  }
)
