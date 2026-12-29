// Ported from test/e2e/postcss-config-package/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('postcss-config-json', () => {
  const next = createNextApp({
    source: 'test/e2e/postcss-config-package/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {
        autoprefixer: '10.4.19',
        postcss: '8.4.38',
        tailwindcss: '3.4.4',
      },
      packageJson: {
        postcss: {
          plugins: {
            tailwindcss: {},
            autoprefixer: {},
          },
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works with postcss config specified in package.json', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('.text-6xl')).toHaveText(/Welcome to/)
    await browser.locator('#test-link').waitFor()
    expect(
      await browser.evaluate(() => getComputedStyle(document.querySelector('#test-link')!).color)
    ).toBe('rgb(37, 99, 235)')
  })
})
