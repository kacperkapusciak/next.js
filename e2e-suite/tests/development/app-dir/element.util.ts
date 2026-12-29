import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { innerText } from '../../../support/page.ts'

const elementTimeout = 5_000

/** `browser.elementByCss(selector).text()`: a single read once the element is visible. */
export async function elementText(browser: Browser, selector: string) {
  await browser.locator(selector).first().waitFor({ timeout: elementTimeout })
  return innerText(browser, selector)
}

/**
 * `retry(async () => expect(await browser.elementByCss(selector).text()).toBe(text))`:
 * the element's own wait came on top of the retry's.
 */
export async function expectText(
  browser: Browser,
  selector: string,
  text: string,
  timeout = 3_000
) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: elementTimeout })
  await expect(element).toHaveText(text, { timeout })
}

/** `await retry(() => read())`: the first value `read` returns without throwing. */
export async function retryRead<T>(read: () => Promise<T>, timeout = 3_000) {
  let value!: T
  await expect(async () => {
    value = await read()
  }).toPass({ timeout })
  return value
}
