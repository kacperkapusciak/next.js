// Ported from test/e2e/app-dir/dev-overlay/portal-not-affect-parent/portal-not-affect-parent.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('dev-overlay - portal-not-affect-parent', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/dev-overlay/portal-not-affect-parent/portal-not-affect-parent.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not affect parent display', async ({ browser }) => {
    await openPage(browser, next, '/')
    const x = await browser.evaluate(
      // https://developer.mozilla.org/en-US/docs/Web/API/Element/getBoundingClientRect
      () => document.querySelector('#div2')!.getBoundingClientRect().x
    )
    // Since the <body> has `space-between`, if the shadow root takes up
    // the space, the x of #div2 will be 100 as is the width of #div1.
    // If the shadow root does not take up the space, as the total width of
    // the <body> is 300 and as is a space-between, the #div2 will be placed
    // at the end of the <body> and the x will be 200.

    // Before: <#div1 100> <#div2 100> <nextjs-portal 100>
    // After: <#div1 100> [space-between 100] <#div2 100> <nextjs-portal 0>
    expect(x).toBe(200)
  })
})
