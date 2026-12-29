// Ported from test/e2e/app-dir/scss/with-styled-jsx/with-styled-jsx.test.ts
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
  test.describe(`Ordering with styled-jsx (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/with-styled-jsx/with-styled-jsx.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should have the correct color (css ordering)', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('.my-text').waitFor({ timeout: 5_000 })
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('.my-text')!).color)
      ).toBe('rgb(0, 128, 0)')
    })
  })
}
