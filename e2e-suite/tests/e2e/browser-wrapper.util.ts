import type { Browser } from '@e2e-dev/web'
import { livePage } from '../../support/live-page.ts'

/**
 * `browser.eval()`: null when the page throws or leaves, then the page's load event.
 * For code that can navigate, such as a router push to a page that is missing.
 */
export async function evaluate<T>(browser: Browser, code: string) {
  try {
    return (await browser.evaluate(code)) as T
  } catch {
    return null
  } finally {
    await livePage().waitForLoadState()
  }
}

/** `waitForElementByCss()`: the first match, then the page's load event. */
export async function waitForElement(
  browser: Browser,
  selector: string,
  { timeout = 10_000, state }: { timeout?: number; state?: 'attached' | 'visible' } = {}
) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout, state })
  await livePage().waitForLoadState()
  return element
}

/** The page's HTML. */
export const pageHTML = (browser: Browser) =>
  browser.evaluate<string>('document.documentElement.innerHTML')
