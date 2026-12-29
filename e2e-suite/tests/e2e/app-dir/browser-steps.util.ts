import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'

/** `elementByCss(selector)`: the first match, once it is visible. */
export async function visible(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return element
}

/** `elementByCss(selector).click()`. */
export async function click(browser: Browser, selector: string) {
  await (await visible(browser, selector)).click()
}

/** `elementByCss(selector).text()`: one read. Pass 10 s for `waitForElementByCss`. */
export async function readText(browser: Browser, selector: string, timeout?: number) {
  return (await (await visible(browser, selector, timeout)).textContent())!
}

/** `waitForElementByCss(selector).text()`. */
export const waitForText = (browser: Browser, selector: string) =>
  readText(browser, selector, 10_000)

/** `elementByCss(link).click().waitForElementByCss(selector).text()`. */
export async function clickForText(browser: Browser, link: string, selector: string) {
  await click(browser, link)
  return waitForText(browser, selector)
}

/** `refresh().waitForElementByCss(selector).text()`. */
export async function reloadForText(browser: Browser, selector: string) {
  await browser.reload()
  return waitForText(browser, selector)
}

/** `hasElementByCssSelector(selector)`. */
export const hasElement = (browser: Browser, selector: string) =>
  browser.evaluate<boolean, string>((target) => !!document.querySelector(target), selector)

/** `check()`: a try every second for 30 s. */
export async function check(
  read: () => unknown | Promise<unknown>,
  expected: boolean | number | string | RegExp
) {
  const options = { timeout: 30_000, intervals: [1_000] }
  if (expected instanceof RegExp) {
    await expect.poll(async () => String(await read()), options).toMatch(expected)
  } else {
    await expect.poll(read, options).toBe(expected)
  }
}
