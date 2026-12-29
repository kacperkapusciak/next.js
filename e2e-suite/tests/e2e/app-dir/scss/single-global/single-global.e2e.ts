// Ported from test/e2e/app-dir/scss/single-global/single-global.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

// e2e has no `describe.each`; the titles are the ones Jest formats.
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
  test.describe(`Basic Global Support scss (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/single-global/single-global.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('.red-text').waitFor()
      expect(await computedCss(browser, '.red-text', 'color')).toBe('rgb(255, 0, 0)')
    })
  })
}
