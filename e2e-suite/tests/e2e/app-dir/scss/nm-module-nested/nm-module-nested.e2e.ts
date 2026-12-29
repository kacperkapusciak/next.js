// Ported from test/e2e/app-dir/scss/nm-module-nested/nm-module-nested.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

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
  test.describe(`Valid Nested CSS Module Usage from within node_modules (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/nm-module-nested/nm-module-nested.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#other2').first().waitFor()
      expect(await computedCss(browser, '#other2', 'color')).toBe('rgb(255, 0, 0)')
      await browser.locator('#other3').first().waitFor()
      expect(await computedCss(browser, '#other3', 'color')).toBe('rgb(0, 0, 0)')
      await browser.locator('#subclass').first().waitFor()
      expect(await computedCss(browser, '#subclass', 'color')).toBe('rgb(255, 255, 0)')
      expect(await computedCss(browser, '#subclass', 'background-color')).toBe('rgb(0, 0, 255)')
    })
  })
}
