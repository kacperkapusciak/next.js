// Ported from test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-set.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { normalizeCacheHandlerPaths } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/app-custom-cache-handler-errors-test-utils.ts')
>('test/e2e/app-dir/app-custom-cache-handler-errors-test-utils.ts')

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe(
  'app-custom-cache-handler-errors - set throws',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-set.test.ts',
      setup: { env: { CACHE_HANDLER_THROW_ON: 'set' } },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('logs the cache write error without failing the render', async ({ browser }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      const readOutput = async () =>
        normalizeCacheHandlerPaths(
          stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        )
      await openPage(browser, next, '/?input=x')

      const text = browser.locator('p').first()
      await text.waitFor({ timeout: 5_000 })
      await expect(text).toHaveText('cached data for input: x')

      if (next.isNextDev) {
        await overlay(browser).waitForNoRedbox()
        expect(await overlay(browser).hasErrorToast()).toBe(false)
      }

      const errorBlock =
        'Error: CustomCacheHandler.set failed' +
        '\n    at Object.set (throwing-cache-handler.js:50:13)'

      await expect.poll(readOutput, { timeout: 3_000 }).toContain(errorBlock)

      const cliOutput = await readOutput()
      expect(cliOutput).not.toContain('unhandledRejection')
      expect(cliOutput.split(errorBlock).length - 1).toBe(1)
    })
  }
)
