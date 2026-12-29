import type { Browser } from '@e2e-dev/web'

/**
 * `elementByCss()`: the first match, once it is visible. Pass 10 s for
 * `waitForElementByCss()`.
 */
export async function element(browser: Browser, selector: string, timeout = 5_000) {
  const locator = browser.locator(selector).first()
  await locator.waitFor({ timeout })
  return locator
}
