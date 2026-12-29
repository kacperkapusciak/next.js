// Ported from test/e2e/app-dir/no-double-tailwind-execution/no-double-tailwind-execution.test.ts
// Sandbox: fresh
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('no-double-tailwind-execution', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/no-double-tailwind-execution/no-double-tailwind-execution.test.ts',
    setup: {
      dependencies: {
        // TODO: Restore "^4" once CI no longer runs Node.js 20.9.0 (#101084) or
        // Tailwind fixes 4.3.4. Its CommonJS build require()s the ESM-only
        // magic-string 1.x, which Node.js 20.9.0 can't load.
        '@tailwindcss/postcss': '4.3.3',
        tailwindcss: '4.3.3',
      },
      env: {
        DEBUG: 'tailwindcss',
        ...process.env,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should run tailwind only once initially and per change', async ({ browser }) => {
    await openPage(browser, next, '/')
    const text = browser.locator('p').first()
    await expect(text).toHaveText('hello world')

    async function getTailwindProcessingCount() {
      const cliOutput = await next.get<string>('cliOutput')
      return [...cliOutput.matchAll(/\[@tailwindcss\/postcss\] app\/globals.css/g)].length
    }

    await expect.poll(getTailwindProcessingCount, { timeout: 3_000 }).toBe(1) // initial

    if (isNextDev) {
      await next.patchFile(
        'app/page.tsx',
        (content) => content!.replace('hello world', 'hello hmr'),
        // The callback arrives over IPC, outside this test's async context.
        AsyncResource.bind(async () => {
          await expect(async () => {
            expect(await text.textContent()).toBe('hello hmr')
            expect(await getTailwindProcessingCount()).toBe(2) // dev: initial + hmr
          }).toPass({ timeout: 3_000 })
        })
      )
      // Wait for the patchFile revert and Tailwind stdout flush to settle
      await expect(async () => {
        expect(await text.textContent()).toBe('hello world')
        expect(await getTailwindProcessingCount()).toBe(3) // dev: initial + hmr + hmr (revert)
      }).toPass({ timeout: 3_000 })
    } else {
      expect(await getTailwindProcessingCount()).toBe(1) // build
    }
  })
})
