// Ported from test/development/basic/tailwind-jit.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

// [TODO]: It is unclear why turbopack takes longer to run this test
// remove once it's fixed
const options = isTurbopack ? { timeout: 1000 * 60 * 5 } : {}

test.describe('TailwindCSS JIT', options, () => {
  const next = createNextApp({
    source: 'test/development/basic/tailwind-jit.test.ts',
    setup: {
      files: {
        'postcss.config.js': fileRef('tailwind-jit/postcss.config.js'),
        'tailwind.config.js': fileRef('tailwind-jit/tailwind.config.js'),
        pages: fileRef('tailwind-jit/pages'),
      },
      dependencies: {
        tailwindcss: '2.2.19',
        postcss: '8.3.5',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works with JIT enabled', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('.text-6xl').first()).toHaveText(/Welcome to/)
    await browser.locator('#test-link').first().waitFor({ timeout: 5_000 })
    const cssBlue = await computedCss(browser, '#test-link', 'color')
    expect(cssBlue).toBe('rgb(37, 99, 235)')

    const aboutPagePath = 'pages/index.js'

    const originalContent = await next.call<string>('readFile', aboutPagePath)
    const editedContent = originalContent.replace(
      '<a className="text-blue-600" href="https://nextjs.org" id="test-link">',
      '<a className="text-red-600" href="https://nextjs.org" id="test-link">'
    )
    await browser.evaluate('window.REAL_HMR = 1')

    // change the content
    try {
      await next.patchFile(aboutPagePath, editedContent)
      await expect
        .poll(() => computedCss(browser, '#test-link', 'color'), { timeout: 30_000 })
        .toMatch(/rgb\(220, 38, 38\)/)
      expect(await browser.evaluate('window.REAL_HMR')).toBe(1)
    } finally {
      // add the original content
      await next.patchFile(aboutPagePath, originalContent)
    }
  })
})
