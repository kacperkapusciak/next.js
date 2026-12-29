import type { Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { NextApp } from '../../support/next-app.ts'

/** `elementByCss(selector)`: the first match, once it is visible within 5 s. */
async function visible(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}

/** `elementByCss(selector).text()`: one read. */
export async function readText(browser: Browser, selector: string) {
  return (await (await visible(browser, selector)).textContent())!
}

/** `elementByCss(selector).getAttribute(name)`: one read. */
export async function readAttribute(browser: Browser, selector: string, name: string) {
  return (await visible(browser, selector)).getAttribute(name)
}

/** `retry()` with its defaults: a try every 500 ms for 3 s. */
export function retry(block: () => Promise<void>, timeout = 3_000) {
  return expect(block).toPass({ timeout, intervals: [500] })
}

/** `next.render$()`. */
export async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}
