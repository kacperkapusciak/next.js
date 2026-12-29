import type { Browser } from '@e2e-dev/web'
import { loadRepoHelper } from '../../../../support/overlay.ts'

/** The old `elementByCss()`: the first match, once it is visible. */
export async function element(browser: Browser, selector: string, timeout = 5_000) {
  const locator = browser.locator(selector).first()
  await locator.waitFor({ timeout })
  return locator
}

const { findPort: findRepoPort } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

/** The repo's `findPort()`, for a proxy or a server in front of the app. */
export const findPort = findRepoPort
