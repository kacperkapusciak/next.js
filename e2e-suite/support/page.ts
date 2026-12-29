import { setTimeout } from 'node:timers/promises'
import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'

const redbox = 'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'

/**
 * `waitForNoRedbox()`: gives the error overlay time to appear, then checks once.
 * A retrying `toBeHidden()` would pass before the overlay had a chance to open.
 */
export async function expectNoRedbox(browser: Browser, { waitInMs = 5000 } = {}) {
  await setTimeout(waitInMs)
  expect(await browser.locator(redbox).count()).toBe(0)
}

/** `getComputedCss()`: a computed style of the first match, by CSS property name. */
export function computedCss(browser: Browser, selector: string, property: string) {
  return browser.evaluate(
    ([target, name]: string[]) => {
      const element = document.querySelector(target)
      if (!element) throw new Error(`no element matches ${target}`)
      return getComputedStyle(element).getPropertyValue(name)
    },
    [selector, property]
  )
}

/** `text()` with its line breaks, which `toHaveText` collapses. */
export function innerText(browser: Browser, selector: string) {
  return browser.evaluate((target: string) => {
    const element = document.querySelector<HTMLElement>(target)
    if (!element) throw new Error(`no element matches ${target}`)
    return element.innerText
  }, selector)
}
