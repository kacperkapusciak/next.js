import type { Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import type { NextApp } from '../../../support/next-app.ts'
import { computedCss } from '../../../support/page.ts'

/** Mirrors `test/production/css-features/css-compilation.util.ts`. */
export const cssFixturesNextConfigBase = {
  onDemandEntries: {
    maxInactiveAge: 1000 * 60 * 60,
  },
  productionBrowserSourceMaps: true,
}

export const fetchText = async (next: NextApp, path: string) =>
  (await fetch(new URL(path, next.url))).text()

export const render$ = async (next: NextApp, path: string) =>
  cheerio.load(await fetchText(next, path))

/** `elementByCss(selector).getComputedCss(property)`: waits for the element, then reads once. */
export async function visibleCss(browser: Browser, selector: string, property: string) {
  await browser.locator(selector).first().waitFor({ timeout: 5_000 })
  return computedCss(browser, selector, property)
}
