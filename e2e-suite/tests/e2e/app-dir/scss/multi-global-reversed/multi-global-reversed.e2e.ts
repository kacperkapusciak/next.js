// Ported from test/e2e/app-dir/scss/multi-global-reversed/multi-global-reversed.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// `test.describe` has no `each`; the titles are the ones Jest formats.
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
  test.describe(`(SCSS) Multi Global Support (reversed) (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/multi-global-reversed/multi-global-reversed.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#verify-blue').waitFor()
      expect(
        await browser.evaluate(
          () => getComputedStyle(document.querySelector('#verify-blue')!).color
        )
      ).toBe('rgb(0, 0, 255)')
    })
  })
}
