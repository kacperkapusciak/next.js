// Ported from test/e2e/app-dir/scss/npm-import/npm-import.test.ts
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
  test.describe(`Good CSS Import from node_modules (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/npm-import/npm-import.test.ts',
      setup: {
        dependencies: {
          ...dependencies,
          nprogress: '0.2.0',
        },
        nextConfig,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#nprogress .bar').waitFor()
      expect(await computedCss(browser, '#nprogress .bar', 'background-color')).toBe(
        'rgb(34, 153, 221)'
      )
    })
  })
}
