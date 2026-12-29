// Ported from test/development/app-dir/cache-components-spurious-cache-invalidation/cache-values.ts
import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

export async function readCachedValue(browser: Browser) {
  const value = browser.locator('#cached-value').first()
  await value.waitFor({ timeout: 5_000 })
  return (await value.textContent())!
}

// Right after the dev server starts, it may still be settling (e.g.
// finishing startup compiles), so wait until the cached value is stable
// across reloads before asserting anything about invalidation.
export async function waitForStableCachedValue(next: NextApp, browser: Browser) {
  let stableValue = ''
  await expect(async () => {
    await openPage(browser, next, '/', { waitHydration: false })
    const first = await readCachedValue(browser)
    await openPage(browser, next, '/', { waitHydration: false })
    const second = await readCachedValue(browser)
    expect(second).toBe(first)
    stableValue = second
  }).toPass({ timeout: 15_000 })
  return stableValue
}
