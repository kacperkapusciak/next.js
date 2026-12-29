import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextInstance } from '../../../../test/lib/e2e-utils/index.ts'
import type { NextApp } from '../../../support/next-app.ts'
import { openPage, type OpenOptions } from '../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../support/overlay.ts'

const { assertCssHmrStartupRecovery: assertRecovery } = await loadRepoHelper<
  typeof import('../../../../test/lib/css-hmr-initial-load-race.ts')
>('test/lib/css-hmr-initial-load-race.ts')

/** `browser.close()`, for tests that need the page's HMR subscriptions gone. */
export async function closePage(browser: Browser) {
  const open = await browser.tabs()
  await browser.newTab()
  for (const tab of open) await tab.close()
}

/** The repo's `assertCssHmrStartupRecovery()`, driving this test's browser. */
export async function assertCssHmrStartupRecovery(
  browser: Browser,
  next: NextApp,
  pathname: string,
  stylesheet: string,
  options?: Parameters<typeof assertRecovery>[3]
) {
  const target = {
    readFile: (file: string) => next.call<string>('readFile', file),
    patchFile: next.patchFile,
    fetch: (path: string) => fetch(next.url + path),
    async browser(path: string, openOptions: OpenOptions) {
      await openPage(browser, next, path, openOptions)
      return Object.assign(overlayBrowser(browser), {
        close: () => closePage(browser),
        elementByCss(selector: string) {
          const element = browser.locator(selector).first()
          return {
            click: () => element.click(),
            async text() {
              await element.waitFor({ timeout: 5_000 })
              return element.textContent()
            },
          }
        },
      })
    },
  }

  // The helper asserts with the global `expect`, and Jest's own does not work
  // while a test runs: it shares its matcher registry with e2e's.
  const globals = globalThis as { expect?: unknown }
  const jestExpect = globals.expect
  globals.expect = expect
  try {
    await assertRecovery(target as unknown as NextInstance, pathname, stylesheet, options)
  } finally {
    globals.expect = jestExpect
  }
}
