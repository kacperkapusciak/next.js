// Ported from test/e2e/app-dir/scss/catch-all-module/catch-all-module.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// `test.describe` has no `each`. The labels are what Jest prints for `$dependencies`.
for (const { label, dependencies, nextConfig } of [
  {
    label: '{"sass": "1.54.0"}',
    dependencies: { sass: '1.54.0' },
    nextConfig: undefined,
  },
  {
    label: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`Catch-all Route CSS Module Usage (${label})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/catch-all-module/catch-all-module.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/post')
      await browser.locator('#my-div').waitFor()
      expect(
        await browser.evaluate(
          () => getComputedStyle(document.querySelector('#my-div')!).backgroundColor
        )
      ).toBe('rgb(255, 0, 0)')
    })
  })
}
