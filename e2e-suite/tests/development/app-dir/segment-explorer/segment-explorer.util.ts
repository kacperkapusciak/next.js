import type { Browser } from '@e2e-dev/web'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'

const utils = await loadRepoHelper<typeof import('../../../../../test/lib/next-test-utils.ts')>(
  'test/lib/next-test-utils.ts'
)

export const getSegmentExplorerContent = (browser: Browser) =>
  utils.getSegmentExplorerContent(overlayBrowser(browser))

export async function getSegmentExplorerRoute(browser: Browser) {
  const route = browser.locator('.segment-explorer-page-route-bar-path').first()
  try {
    await route.waitFor({ timeout: 5_000 })
    return await route.textContent()
  } catch {
    return '<empty>'
  }
}
