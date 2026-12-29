// Ported from test/e2e/instrumentation-client-hook/instrumentation-client-hook.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('Instrumentation Client Hook', () => {
  for (const { name, appDir, shouldLog } of [
    {
      name: 'With src folder',
      appDir: 'app-with-src',
      shouldLog: false,
    },
    {
      name: 'App Router',
      appDir: 'app-router',
      shouldLog: true,
    },
    {
      name: 'Pages Router',
      appDir: 'pages-router',
      shouldLog: false,
    },
  ]) {
    test.describe(name, () => {
      test.describe(name, () => {
        const next = createNextApp({
          source: 'test/e2e/instrumentation-client-hook/instrumentation-client-hook.test.ts',
          setup: {
            files: fileRef(appDir),
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test(`should execute instrumentation-client from ${name.toLowerCase()} before hydration`, async ({
          browser,
        }) => {
          await openPage(browser, next, '/', { recordLogs: true })

          const instrumentationTime = await browser.evaluate<number>(
            `window.__INSTRUMENTATION_CLIENT_EXECUTED_AT`
          )
          const hydrationTime = await browser.evaluate<number>(`window.__NEXT_HYDRATED_AT`)

          expect(instrumentationTime).toBeDefined()
          expect(hydrationTime).toBeDefined()
          expect(instrumentationTime).toBeLessThan(hydrationTime)
          expect(
            (await browserLogs(browser)).some((log) =>
              log.message.startsWith('[Client Instrumentation Hook] Slow execution detected')
            )
          ).toBe(isNextDev && shouldLog)
        })
      })
    })
  }

  if (isNextDev) {
    test.describe('HMR in development mode', () => {
      const next = createNextApp({
        source: 'test/e2e/instrumentation-client-hook/instrumentation-client-hook.test.ts',
        setup: {
          files: fileRef('app-router'),
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should reload instrumentation-client when modified', async ({ browser }) => {
        await openPage(browser, next, '/')
        const initialTime = await browser.evaluate<number>(
          `window.__INSTRUMENTATION_CLIENT_EXECUTED_AT`
        )
        expect(initialTime).toBeDefined()

        // Modify the instrumentation-client.ts file
        const instrumentationPath = 'instrumentation-client.ts'

        const originalContent = await next.call<string>('readFile', instrumentationPath)

        await next.patchFile(
          instrumentationPath,
          `
          window.__INSTRUMENTATION_CLIENT_EXECUTED_AT = Date.now();
          window.__INSTRUMENTATION_CLIENT_UPDATED = true;
          `
        )

        await expect(async () => {
          // Check if the updated instrumentation client was executed
          const updatedFlag = await browser.evaluate(`window.__INSTRUMENTATION_CLIENT_UPDATED`)
          expect(updatedFlag).toBe(true)

          // Verify new execution time
          const newTime = await browser.evaluate<number>(
            `window.__INSTRUMENTATION_CLIENT_EXECUTED_AT`
          )
          expect(newTime).toBeDefined()
          expect(newTime).toBeGreaterThan(initialTime)
        }).toPass({ timeout: 3_000 })

        // Restore the original file
        await next.patchFile(instrumentationPath, originalContent)
      })
    })
  }
})
