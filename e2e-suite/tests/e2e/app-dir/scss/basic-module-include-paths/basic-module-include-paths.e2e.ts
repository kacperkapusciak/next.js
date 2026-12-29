// Ported from test/e2e/app-dir/scss/basic-module-include-paths/basic-module-include-paths.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

const sassOptions = {
  loadPaths: ['./styles'],
}

for (const { title, dependencies, nextConfig } of [
  {
    title: '{"sass": "1.54.0"}',
    dependencies: { sass: '1.54.0' },
    nextConfig: { sassOptions },
  },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        ...sassOptions,
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`Basic Module Include Paths Support (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/basic-module-include-paths/basic-module-include-paths.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#verify-red').waitFor()
      expect(await computedCss(browser, '#verify-red', 'color')).toBe('rgb(255, 0, 0)')
    })
  })
}
