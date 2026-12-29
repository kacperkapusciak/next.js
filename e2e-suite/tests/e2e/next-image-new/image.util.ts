import type { Browser } from '@e2e-dev/web'
import { livePage } from '../../../support/live-page.ts'
import { isNextDev, type NextApp } from '../../../support/next-app.ts'
import { browserLogs } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getDeploymentId, listClientChunks } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

export { listClientChunks }

/** The `dpl` queries that image and asset URLs carry, read from the app's build. */
export function deploymentQueries(next: NextApp) {
  const { getDeploymentIdQuery, getAssetQuery } = getDeploymentId(next.testDir, isNextDev)
  return { dpl: getDeploymentIdQuery(true), assetDpl: getAssetQuery(true) }
}

/** `elementByCss()`: waits for the first match, and for the page's load event. */
export async function element(
  browser: Browser,
  selector: string,
  state: 'visible' | 'attached' = 'visible'
) {
  const locator = browser.locator(selector).first()
  await locator.waitFor({ state, timeout: 5_000 })
  await livePage().waitForLoadState()
  return locator
}

/** Reads once, without retrying the value, like `elementByCss().getAttribute()`. */
export async function attribute(browser: Browser, selector: string, name: string) {
  return (await element(browser, selector)).getAttribute(name)
}

/** The `src` of an image without its origin. */
export async function getSrc(browser: Browser, next: NextApp, id: string) {
  const src = await attribute(browser, `#${id}`, 'src')
  if (src) {
    const url = new URL(src, next.url)
    return url.href.slice(url.origin.length)
  }
}

/** `elementsByCss()` attributes, where a missing one reads as an empty string. */
export const attributesOfAll = (browser: Browser, selector: string, names: string[]) =>
  browser.evaluate(
    ({ selector, names }: { selector: string; names: string[] }) =>
      [...document.querySelectorAll(selector)].map((element) =>
        Object.fromEntries(names.map((name) => [name, element.getAttribute(name) || '']))
      ),
    { selector, names }
  )

export async function getImageUrls(browser: Browser, next: NextApp) {
  const images = await attributesOfAll(browser, 'img', ['src'])
  return images.map(({ src }) => new URL(src, next.url).toString())
}

/** A property of an element, as an integer when it starts with one. */
export async function getComputed(browser: Browser, id: string, prop: string) {
  const val = await browser.evaluate(`document.getElementById('${id}').${prop}`)
  if (typeof val === 'number') return val
  if (typeof val === 'string') {
    const v = parseInt(val, 10)
    return isNaN(v) ? val : v
  }
  return null
}

export const getComputedStyle = (browser: Browser, id: string, prop: string) =>
  browser.evaluate<string>(
    `window.getComputedStyle(document.getElementById('${id}')).getPropertyValue('${prop}')`
  )

export const getRatio = (width: unknown, height: unknown) => Number(height) / Number(width)

/** The text of every console message since the page opened with `recordLogs`. */
export const logMessages = async (browser: Browser) =>
  (await browserLogs(browser)).map((log) => log.message)

export async function renderHTML(next: NextApp, pathname: string) {
  return (await fetch(next.url + pathname)).text()
}
