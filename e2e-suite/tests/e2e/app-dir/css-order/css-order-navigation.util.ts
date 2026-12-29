import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  allPairs,
  navigate,
  options,
  PAGES,
  shouldSkipConflict,
  visibleCss,
  type CssChunkingValue,
  type PageInfo,
} from './css-order.util.ts'

export function runCssOrderTests(
  source: string,
  value: CssChunkingValue,
  group: 'basic' | 'other' = 'other'
) {
  const next = createNextApp({ source, setup: options(value) })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Pairs never cross groups. Keep the largest group in its own dev worker.
  const split = isNextDev && !isTurbopack && !process.env.NEXT_RSPACK
  for (const ordering of allPairs) {
    if (split && (PAGES[ordering[0]].group === 'basic') !== (group === 'basic')) {
      continue
    }
    const name = `should load correct styles navigating ${ordering.join(' -> ')}`
    if (shouldSkipConflict(ordering)) {
      // Conflict scenarios won't support that case
      continue
    }
    // TODO fix this case
    const broken = ordering.some(
      (page) => PAGES[page].brokenLoading || (isNextDev && PAGES[page].brokenLoadingDev)
    )
    if (broken) {
      test.todo(name)
      continue
    }
    test(name, async ({ browser }) => {
      const start = PAGES[ordering[0]]
      await openPage(browser, next, start.url)
      const check = async (pageInfo: PageInfo) => {
        expect(await visibleCss(browser, pageInfo.selector, 'color')).toBe(pageInfo.color)
      }
      await check(start)
      for (const page of ordering.slice(1)) {
        await navigate(browser, page)
        await check(PAGES[page])
      }
    })
  }
}
