import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectedRequests,
  isStrictMode,
  options,
  PAGES,
  visibleCss,
  type CssChunkingValue,
} from './css-order.util.ts'

export function runCssOrderInitialLoadTests(
  source: string,
  value: CssChunkingValue,
  router?: 'app' | 'pages'
) {
  const next = createNextApp({ source, setup: options(value) })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const [page, pageInfo] of Object.entries(PAGES)) {
    if (router && pageInfo.group.startsWith('pages-') !== (router === 'pages')) {
      continue
    }
    const name = `should load correct styles on ${page}`
    if (
      // `strict` preserves ordering for conflict scenarios; loose/turbo/graph do not.
      // `conflictTurbo` applies to any Turbopack mode.
      (!isStrictMode(value) && pageInfo.conflict) ||
      (isTurbopack && pageInfo.conflictTurbo)
    ) {
      // Conflict scenarios won't support that case
      continue
    }
    test(name, async ({ browser }) => {
      await openPage(browser, next, pageInfo.url)
      expect(await visibleCss(browser, pageInfo.selector, 'color')).toBe(pageInfo.color)
      if (!isNextDev) {
        const stylesheets = await browser.locator("link[rel='stylesheet']").all()
        const files = await Promise.all(stylesheets.map((e) => e.getAttribute('href')))
        expect(files).toHaveLength(expectedRequests(value, pageInfo)!)
      }
    })
  }
}
