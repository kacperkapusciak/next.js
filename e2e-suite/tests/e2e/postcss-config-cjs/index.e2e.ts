// Ported from test/e2e/postcss-config-cjs/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('postcss-config-cjs', () => {
  const next = createNextApp({
    source: 'test/e2e/postcss-config-cjs/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {
        tailwindcss: '2.2.19',
        postcss: '8.3.5',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works with postcss.config.cjs files', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('.text-6xl').first()).toHaveText(/Welcome to/)
    await browser.locator('#test-link').waitFor()
    expect(await computedCss(browser, '#test-link', 'color')).toBe('rgb(37, 99, 235)')
  })
})
