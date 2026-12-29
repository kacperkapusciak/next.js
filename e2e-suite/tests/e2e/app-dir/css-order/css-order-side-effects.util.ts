import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { options, SIDE_EFFECTS_PAGES, visibleCss, type CssChunkingValue } from './css-order.util.ts'

export function runCssOrderSideEffectsTests(source: string, value: CssChunkingValue) {
  const next = createNextApp({ source, setup: options(value) })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Webpack currently applies the client child's CSS module after the parent module in
  // App Router server-component-with-client-child cases. Gate only those known divergences;
  // the other package sideEffects scenarios share expectations across both bundlers.
  const pages = [
    ...SIDE_EFFECTS_PAGES.filter((page) => !page.turbopackOnly),
    ...SIDE_EFFECTS_PAGES.filter((page) => page.turbopackOnly),
  ]
  for (const page of pages) {
    test(
      `should load correct styles for ${page.name}`,
      { fail: page.turbopackOnly && expectGate('turbopack') },
      async ({ browser }) => {
        await openPage(browser, next, page.url)

        expect(await visibleCss(browser, page.selector, 'color')).toBe(page.color)
        expect(await visibleCss(browser, page.selector, 'background-color')).toBe(page.background)
      }
    )
  }
}
