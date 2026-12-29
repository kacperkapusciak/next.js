import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'

/** `browser.elementByCss(selector)`: the first match, once it is visible. */
async function visibleElement(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}

/** `await browser.elementByCss(selector).text()`. */
export async function readText(browser: Browser, selector: string) {
  return (await (await visibleElement(browser, selector)).textContent()) ?? ''
}

/** `expect(await browser.elementByCss(selector).text()).toBe(text)`. */
export async function expectText(browser: Browser, selector: string, text: string | RegExp) {
  await expect(await visibleElement(browser, selector)).toHaveText(text)
}

/** `expect(await browser.elementByCss(selector).text()).toContain(text)`. */
export async function expectTextToContain(browser: Browser, selector: string, text: string) {
  await expect(await visibleElement(browser, selector)).toContainText(text)
}

/** `expect(await (await browser.elementByCss(selector)).isVisible()).toBe(true)`. */
export async function expectVisible(browser: Browser, selector: string) {
  expect(await (await visibleElement(browser, selector)).isVisible()).toBe(true)
}
