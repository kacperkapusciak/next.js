// Ported from test/e2e/app-dir/rsc-webpack-loader/rsc-webpack-loader.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
const skip = process.env.IS_TURBOPACK_TEST
  ? "Turbopack doesn't support the `!=!` Webpack syntax"
  : false

test.describe('app dir - rsc webpack loader', { skip }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/rsc-webpack-loader/rsc-webpack-loader.test.ts',
    setup: {
      dependencies: {
        // TODO: Temporarily pinned due to https://github.com/styled-components/styled-components/issues/5667
        // which is breaking deployment tests
        'styled-components': '6.3.9',
        'server-only': 'latest',
      },
      resolutions: {
        '@babel/core': '7.22.18',
        '@babel/parser': '7.22.16',
        '@babel/types': '7.22.17',
        '@babel/traverse': '7.22.18',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support webpack loader rules', async ({ browser }) => {
    await openPage(browser, next, '/loader-rule')

    expect(await computedCss(browser, '#red', 'color')).toBe('rgb(255, 0, 0)')
  })
})
