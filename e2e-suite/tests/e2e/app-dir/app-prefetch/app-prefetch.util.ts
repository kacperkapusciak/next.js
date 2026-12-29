import type { Browser } from '@e2e-dev/web'
import { loadRepoHelper } from '../../../../support/overlay.ts'

/** Pass its methods `overlayBrowser(browser)`. */
export const { createTimeController } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/app-prefetch/test-utils.ts')
>('test/e2e/app-dir/app-prefetch/test-utils.ts')

export async function waitForElement(browser: Browser, selector: string, timeout = 10_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return element
}

export async function click(browser: Browser, selector: string) {
  const element = await waitForElement(browser, selector, 5_000)
  await element.click()
}

export async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = await waitForElement(browser, selector, timeout)
  return element.textContent()
}
