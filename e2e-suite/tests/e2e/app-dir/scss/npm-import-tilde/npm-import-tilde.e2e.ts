// Ported from test/e2e/app-dir/scss/npm-import-tilde/npm-import-tilde.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

const nextConfig = {
  turbopack: {
    resolveAlias: {
      '/*': './*',
      '~*': '*',
    },
  },
}

for (const { title, dependencies, nextConfig: config } of [
  { title: '{"sass": "1.54.0"}', dependencies: { sass: '1.54.0' }, nextConfig },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      ...nextConfig,
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`Good CSS Import from node_modules with tilde (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/npm-import-tilde/npm-import-tilde.test.ts',
      setup: {
        dependencies: {
          ...dependencies,
          nprogress: '0.2.0',
        },
        nextConfig: config,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#nprogress .bar').waitFor({ timeout: 5_000 })
      expect(await computedCss(browser, '#nprogress .bar', 'background-color')).toBe(
        'rgb(34, 153, 221)'
      )
    })
  })
}
