// Ported from test/e2e/next-image-svgo-webpack/svgo-webpack.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('svgo-webpack loader', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-svgo-webpack/svgo-webpack.test.ts',
    setup: {
      dependencies: {
        '@svgr/webpack': '8.1.0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render an SVG that is transformed by @svgr/webpack into a React component (pages router)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/pages')
    await expect(browser.locator('svg').first()).toBeVisible()
  })

  test('should render an SVG that is transformed by @svgr/webpack into a React component (app router)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('svg').first()).toBeVisible()
  })
})
