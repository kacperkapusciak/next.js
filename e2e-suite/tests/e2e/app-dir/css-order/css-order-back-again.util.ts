import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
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

export function runCssOrderBackAgainTests(source: string, value: CssChunkingValue) {
  const next = createNextApp({ source, setup: options(value) })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const ordering of allPairs) {
    const name = `should load correct styles navigating back again ${ordering.join(
      ' -> '
    )} -> ${ordering.join(' -> ')}`
    if (shouldSkipConflict(ordering)) {
      // Conflict scenarios won't support that case
      continue
    }
    // TODO fix this case
    const broken = isNextDev || ordering.some((page) => PAGES[page].brokenLoading)
    if (broken) {
      test.todo(name)
      continue
    }
    test(name, async ({ browser }) => {
      const start = PAGES[ordering[0]]
      await openPage(browser, next, start.url)
      const check = async (pageInfo: PageInfo) => {
        expect(await visibleCss(browser, pageInfo.selector, 'color')).toBe(pageInfo.color)
        if (pageInfo.background) {
          expect(await visibleCss(browser, pageInfo.selector, 'background-color')).toBe(
            pageInfo.background
          )
        }
      }
      await check(start)
      for (const page of ordering.slice(1)) {
        await navigate(browser, page)
        await check(PAGES[page])
      }
      for (const page of ordering) {
        await navigate(browser, page)
        await check(PAGES[page])
      }
    })
  }
}
