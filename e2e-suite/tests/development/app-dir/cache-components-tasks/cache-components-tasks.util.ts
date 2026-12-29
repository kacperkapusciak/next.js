import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, type NextAppOptions } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

/** The body of cache-components-tasks.test.ts, for the variants that set `process.env` first. */
export function registerCacheComponentsTasks({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  for (const { description, fixturePath } of [
    {
      description: 'without runtime prefetch configs',
      fixturePath: 'fixtures/without-prefetch-config',
    },
    {
      description: 'with runtime prefetch configs',
      fixturePath: 'fixtures/with-prefetch-config',
    },
  ]) {
    test.describe(`cache-components-tasks - ${description}`, () => {
      const next = createNextApp({
        source,
        hostEnv,
        setup: { files: fileRef(fixturePath) },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      function assertLog(
        logs: Array<{ source: string; message: string }>,
        message: string,
        expectedEnvironment: string
      ) {
        // Match logs that contain the message, with any environment.
        const logPattern = new RegExp(
          `^(?=.*\\b${message}\\b)(?=.*\\b(Cache|Prerender|Prefetch|Server)\\b).*`
        )
        const logMessages = logs.map((log) => log.message)
        const messages = logMessages.filter((message) => logPattern.test(message))

        // If there's zero or more than one logs that match, the test is not set up correctly.
        if (messages.length === 0) {
          throw new Error(
            `Found no logs matching '${message}':\n\n${logMessages.map((s, i) => `${i}. ${s}`).join('\n')}}`
          )
        }
        if (messages.length > 1) {
          throw new Error(
            `Found multiple logs matching '${message}':\n\n${messages.map((s, i) => `${i}. ${s}`).join('\n')}`
          )
        }

        // The message should have the expected environment.
        const actualMessageText = messages[0]
        const [, actualEnvironment] = actualMessageText.match(logPattern)!
        expect([actualEnvironment, actualMessageText]).toEqual([
          expectedEnvironment,
          expect.stringContaining(message),
        ])
      }

      async function assertNoUnexpectedErrorsInCli() {
        const cliOutput = await next.get<string>('cliOutput')
        // We should not see any errors related to the aborted render.
        expect(cliOutput).not.toContain('AbortError: This operation was aborted')
        // We should not see warnings related to setTimeout.
        expect(cliOutput).not.toContain(
          'Next.js cannot guarantee that Cache Components will run as expected'
        )
      }

      async function testInitialLoad(
        browser: Browser,
        path: string,
        assertLogs: () => Promise<void>
      ) {
        await openPage(browser, next, path, { recordLogs: true })

        // Initial load.
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()

        // After another load (with warm caches) the logs should be the same.
        await openPage(browser, next, path, { recordLogs: true, waitHydration: false }) // clears old logs
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()

        // After a revalidation the subsequent warmup render must discard stale
        // cache entries.
        // This should not affect the environment labels.
        await revalidatePath(path)

        await openPage(browser, next, path, { recordLogs: true, waitHydration: false }) // clears old logs
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()
      }

      async function testNavigation(
        browser: Browser,
        path: string,
        assertLogs: () => Promise<void>
      ) {
        await openPage(browser, next, '/', { recordLogs: true })

        // Initial nav (first time loading the page)
        await browser.locator(`a[href="${path}"]`).first().click()
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()

        // Reload, and perform another nav (with warm caches). the logs should be the same.
        await openPage(browser, next, '/', { recordLogs: true, waitHydration: false }) // clears old logs
        await browser.locator(`a[href="${path}"]`).first().click()
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()

        // After a revalidation the subsequent warmup render must discard stale
        // cache entries.
        // This should not affect the environment labels.
        await revalidatePath(path)

        await openPage(browser, next, '/', { recordLogs: true, waitHydration: false }) // clears old logs
        await browser.locator(`a[href="${path}"]`).first().click()
        await expect(assertLogs).toPass({ timeout: 3000 })
        await assertNoUnexpectedErrorsInCli()
      }

      async function revalidatePath(path: string) {
        const response = await fetch(`${next.url}/revalidate?path=${encodeURIComponent(path)}`)
        if (!response.ok) {
          throw new Error(
            `Failed to revalidate path: '${path}' - server responded with status ${response.status}`
          )
        }
      }

      for (const { description, isInitialLoad } of [
        { description: 'initial load', isInitialLoad: true },
        { description: 'navigation', isInitialLoad: false },
      ]) {
        test.describe(description, () => {
          test('setImmediate resolves between tasks', async ({ browser }) => {
            const path = '/simple'
            const assertLogs = async () => {
              const logs = await browserLogs(browser)
              assertLog(logs, 'after immediate - static - layout', 'Prerender')
              assertLog(logs, 'after immediate - static - page', 'Prerender')

              assertLog(logs, 'after cookies - layout', 'Prefetch')
              assertLog(logs, 'after cookies - page', 'Prefetch')
              assertLog(logs, 'after immediate - runtime - layout', 'Prefetch')
              assertLog(logs, 'after immediate - runtime - page', 'Prefetch')

              assertLog(logs, 'after connection - layout', 'Server')
              assertLog(logs, 'after connection - page', 'Server')
              assertLog(logs, 'after immediate - dynamic - layout', 'Server')
              assertLog(logs, 'after immediate - dynamic - page', 'Server')
            }

            if (isInitialLoad) {
              await testInitialLoad(browser, path, assertLogs)
            } else {
              await testNavigation(browser, path, assertLogs)
            }
          })
        })
      }
    })
  }
}
