import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'

/** `setupProductionPages()` from the source's `fixture.ts`. */
export function setupProductionPages(source: string) {
  const next = createNextApp({
    source,
    setup: {
      files: fileRef('../fixture'),
      dependencies: {
        nanoid: '3.1.30',
        'es5-ext': '0.10.53',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  return next
}

/** `browser.waitForCondition()`, which waited for the old wrapper's 60 s. */
export const waitForCondition = (browser: Browser, snippet: string) =>
  expect.poll(() => browser.evaluate(`!!(${snippet})`), { timeout: 60_000 }).toBe(true)
