// Ported from test/e2e/app-dir/scss/loader-order/loader-order.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

for (const { dependencies, nextConfig } of [
  { dependencies: { sass: '1.54.0' }, nextConfig: undefined },
  {
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`SCSS Support loader handling Preprocessor loader order (${JSON.stringify(dependencies)})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/loader-order/loader-order.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('.red-text').waitFor()
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('.red-text')!).color)
      ).toBe('rgb(255, 0, 0)')
    })
  })
}
