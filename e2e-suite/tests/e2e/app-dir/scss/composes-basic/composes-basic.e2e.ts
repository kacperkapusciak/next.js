// Ported from test/e2e/app-dir/scss/composes-basic/composes-basic.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const verifyYellowCss = (browser: Browser, property: string) =>
  browser.evaluate(
    (name: string) =>
      getComputedStyle(document.querySelector('#verify-yellow')!).getPropertyValue(name),
    property
  )

for (const { title, dependencies, nextConfig } of [
  { title: '{"sass": "1.54.0"}', dependencies: { sass: '1.54.0' }, nextConfig: undefined },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`CSS Module Composes Usage (Basic) (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/composes-basic/composes-basic.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#verify-yellow').waitFor({ timeout: 5_000 })
      await expect.poll(() => verifyYellowCss(browser, 'color')).toBe('rgb(255, 255, 0)')
      await expect
        .poll(() => verifyYellowCss(browser, 'background-color'))
        .toBe('rgb(0, 0, 255)')
    })
  })
}
