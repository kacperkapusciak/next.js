// Ported from test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-shared-write-failure.test.ts
import { randomUUID } from 'node:crypto'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

// The handler and control route share process-local state. Development's
// in-memory front handler does not exercise the configured write failure.
test.describe(
  'app-custom-cache-handler-errors - shared write failure',
  { skip: forceGate('start') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/app-custom-cache-handler-errors/app-custom-cache-handler-errors-shared-write-failure.test.ts',
      setup: { env: { CACHE_HANDLER_THROW_ON: 'shared-write-failure' } },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test("completes a joining server action and its re-render when the producer's cache write fails", async ({
      browser,
    }) => {
      const id = randomUUID()
      const control = (action: string) =>
        fetch(`${next.url}/shared-write-control?id=${id}`, {
          method: 'POST',
          body: action,
        })
      const readState = () =>
        fetch(`${next.url}/shared-write-control`).then(
          (response) =>
            response.json() as Promise<{
              generatedValues: string[]
              writeStarted: boolean
              writeFailed: boolean
              joinerStarted: boolean
              joinerReadCompleted: boolean
            }>
        )
      await openPage(browser, next, `/shared-write-failure?id=${id}`)
      const initialRender = await readText(browser, '#shared-write-render')

      // The held write keeps the producer's fill available for the action to
      // join.
      await control('hold-write')
      const producer = fetch(`${next.url}/shared-write-failure/producer?id=${id}`).then(
        async (response) => cheerio.load(await response.text())
      )
      try {
        await expect
          .poll(async () => (await readState()).writeStarted, { timeout: 3_000 })
          .toBe(true)

        const joinFill = browser.locator('#join-fill').first()
        await joinFill.waitFor({ timeout: 5_000 })
        await joinFill.click()
        await expect
          .poll(async () => (await readState()).joinerStarted, { timeout: 3_000 })
          .toBe(true)
        await control('release-write')
        const producerPage = await producer
        const value = producerPage('#shared-write-producer').text()

        const result = browser.locator('#shared-write-result').first()
        await result.waitFor({ timeout: 5_000 })
        await expect.poll(() => result.textContent(), { timeout: 3_000 }).not.toBe('')
        expect(await result.textContent()).toBe(value)

        // The shared read can succeed before the action fails while awaiting
        // writes. The action must also complete the re-render it requests with
        // refresh().
        expect(await readText(browser, '#shared-write-render')).not.toBe(initialRender)
        const state = await readState()
        expect(state.generatedValues).toEqual([value])
        expect(state.writeFailed).toBe(true)
        expect(state.joinerReadCompleted).toBe(true)
      } finally {
        await control('release-write')
        await Promise.allSettled([producer])
      }
    })
  }
)
