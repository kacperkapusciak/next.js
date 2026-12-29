import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { fileRef } from '../../../../support/next-app.ts'

export const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
export const isNextStart = process.env.NEXT_TEST_MODE === 'start'

export const GENERIC_RSC_ERROR =
  'Error: Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'

/** The options of `setupAppActionTest()` in test/e2e/app-dir/app-action-test-setup.ts. */
export const appActionSetup = {
  overrideFiles: process.env.TEST_NODE_MIDDLEWARE
    ? { 'middleware.js': fileRef('middleware-node.js') }
    : {},
  dependencies: {
    nanoid: '4.0.1',
    'server-only': 'latest',
  },
}

/** `elementByCss(selector).text()`: waits for the first match to be visible, then reads once. */
export async function text(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

/** `retry()` around a single `elementByCss(selector).text()` check. */
export async function expectText(
  browser: Browser,
  selector: string,
  expected: string | { contains: string }
) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  if (typeof expected === 'string') await expect(element).toHaveText(expected, { timeout: 3_000 })
  else await expect(element).toContainText(expected.contains, { timeout: 3_000 })
}

/** `hasElementByCssSelector()`. */
export const hasElement = (browser: Browser, selector: string) =>
  browser.evaluate<boolean, string>((target) => !!document.querySelector(target), selector)

/** test/e2e/app-dir/actions/account-for-overhead.js. */
export function accountForOverhead(megaBytes: number) {
  // We are sending {megaBytes} - 5% to account for encoding overhead
  return Math.floor(1024 * 1024 * megaBytes * 0.95)
}
