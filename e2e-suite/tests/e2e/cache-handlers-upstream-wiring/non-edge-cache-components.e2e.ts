// Ported from test/e2e/cache-handlers-upstream-wiring/non-edge-cache-components.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('cache-handlers-upstream-wiring', () => {
  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // It likely asserts local CLI or runtime output that deploy tests do not expose.
  test.describe(
    'cacheComponents enabled, non-edge app router',
    { skip: forceGate('!deploy') },
    () => {
      const next = createNextApp({
        source: 'test/e2e/cache-handlers-upstream-wiring/non-edge-cache-components.test.ts',
        setup: { files: fileRef('fixtures/non-edge-cache-components') },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      const cliOutput = () => next.get<string>('cliOutput')
      let outputIndex = 0

      test.beforeEach(async () => {
        outputIndex = (await cliOutput()).length
      })

      test('uses configured cacheHandlers for custom app-router cache kind', async () => {
        const pageResponse = await fetch(next.url + '/')
        expect(pageResponse.status).toBe(200)

        await expect(async () => {
          const output = isNextDev ? (await cliOutput()).slice(outputIndex) : await cliOutput()
          expect(output).toContain('WiringModernCacheHandler::set')
          expect(output).toContain('WiringModernCacheHandler::get')
        }).toPass({ timeout: 3_000 })
      })

      test('wires revalidateTag and revalidatePath to the custom cache handler', async ({
        browser,
      }) => {
        const seedResponse = await fetch(next.url + '/revalidate-target')
        expect(seedResponse.status).toBe(200)

        await openPage(browser, next, '/revalidate-actions')
        await browser.locator('#revalidate-tag').click()
        await browser.locator('#revalidate-path').click()

        await expect(async () => {
          const output = (await cliOutput()).slice(outputIndex)
          const updateTagLogs = output.match(/WiringModernCacheHandler::updateTags/g) ?? []

          expect(updateTagLogs.length).toBeGreaterThanOrEqual(2)
          expect(output).toContain('custom-tag')
        }).toPass({ timeout: 3_000 })
      })
    }
  )
})
