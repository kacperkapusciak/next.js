// Ported from test/e2e/app-dir/scss/npm-import-nested/npm-import-nested.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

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
  test.describe(`Good Nested CSS Import from node_modules (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/npm-import-nested/npm-import-nested.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('.red-text').waitFor({ timeout: 5000 })
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('.red-text')!).color)
      ).toBe('rgb(255, 0, 0)')
      await browser.locator('.blue-text').waitFor({ timeout: 5000 })
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('.blue-text')!).color)
      ).toBe('rgb(0, 0, 255)')
    })
  })
}
