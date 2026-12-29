import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { browserLogs } from '../../../support/open.ts'

/** `assertNoConsoleErrors()`: needs `recordLogs` or `pushErrorAsConsoleLog` on `openPage`. */
export async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter(
    ({ source, message }) =>
      source === 'warning' ||
      (source === 'error' &&
        // These are expected when we visit 404 pages.
        !message.startsWith('Failed to load resource: the server responded with a status of 404'))
  )
  expect(warningsAndErrors).toEqual([])
}
