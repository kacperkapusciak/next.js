import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'

/** `elementByCss(selector).text()` with `toBeDateString()`: one read of a visible element. */
export async function readDateString(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  const text = (await element.textContent())!
  expect(Date.parse(text)).not.toBe(NaN)
  return text
}

/**
 * The text of the first element to show. It holds on to that element, like the
 * old wrapper, so a fallback that is replaced right away is still the one read.
 */
export async function firstShownText(selector: string) {
  const element = await livePage().waitForSelector(selector, { timeout: 5_000 })
  return element.innerText()
}

// Ported from test/development/app-dir/cache-components-dev-streaming-utils.ts
export function observeNodeAppearances(browser: Browser, ids: string[]) {
  // Record whether each Suspense fallback ever enters the DOM during the
  // upcoming navigation. We inspect added nodes rather than the live DOM, so
  // a fallback that's added and then quickly replaced is still caught.
  type SeenCounts = Record<string, number>
  type ObservedWindow = Window & { __seenNodes?: SeenCounts }

  const observe = () =>
    browser.evaluate((ids: string[]) => {
      const seen: SeenCounts = Object.fromEntries(ids.map((id) => [id, 0]))

      ;(window as ObservedWindow).__seenNodes = seen
      const check = (node: Node) => {
        if (!(node instanceof Element)) {
          return
        }
        for (const id of ids) {
          if (node.id === id || node.querySelector(`#${id}`)) {
            seen[id] += 1
          }
        }
      }
      new MutationObserver((records) => {
        records.forEach((record) => record.addedNodes.forEach(check))
      }).observe(document.body, { childList: true, subtree: true })
      return null
    }, ids)

  const getResult = async (): Promise<SeenCounts> => {
    const seen = await browser.evaluate(() => (window as ObservedWindow).__seenNodes ?? null)
    if (!seen) {
      throw new Error('Must call observe() before calling getResult()')
    }
    return seen
  }

  return { observe, getResult }
}
