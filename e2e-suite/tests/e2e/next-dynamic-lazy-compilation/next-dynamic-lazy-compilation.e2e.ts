// Ported from test/e2e/next-dynamic-lazy-compilation/next-dynamic-lazy-compilation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// `shouldUseTurbopack()` of `next-test-utils`.
const shouldUseTurbopack =
  !process.env.NEXT_TEST_WASM &&
  !process.env.NEXT_TEST_WASM_AFTER_JEST &&
  !!process.env.IS_TURBOPACK_TEST

// This test relies on an experimental webpack feature (lazyCompilation).
test.describe('next/dynamic lazy compilation', () => {
  if (shouldUseTurbopack) {
    test('skips in Turbopack tests', () => {})
    return
  }

  const next = createNextApp({
    source: 'test/e2e/next-dynamic-lazy-compilation/next-dynamic-lazy-compilation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render server value', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toMatch(/the-server-value/i)
    expect(html).toMatch(/the-second-server-value/i)
  })

  test('should render dynamic server rendered values before hydration', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#before-hydration')).toHaveText(
      /^Index<!--\/?(\$|\s)-->1(<!--\/?(\$|\s)-->)+2(<!--\/?(\$|\s)-->)+3(<!--\/?(\$|\s)-->)+4(<!--\/?(\$|\s)-->)+4$/
    )
    expect(await browser.evaluate('window.caughtErrors')).toBe('')
  })

  test('should render dynamic server rendered values on client mount', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#first-render')).toHaveText(
      /^Index<!--\/?(\$|\s)-->1(<!--\/?(\$|\s)-->)+2(<!--\/?(\$|\s)-->)+3(<!--\/?(\$|\s)-->)+4(<!--\/?(\$|\s)-->)+4$/
    )
    expect(await browser.evaluate('window.caughtErrors')).toBe('')
  })
})
