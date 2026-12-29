// Ported from test/development/css-modules/css-modules.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Has CSS Module in computed styles in Development', () => {
  const next = createNextApp({
    source: 'test/development/css-modules/css-modules.test.ts',
    setup: {
      files: fileRef('fixtures/dev-module'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have CSS for page', async ({ browser }) => {
    await openPage(browser, next, '/')

    const currentColor = await browser.evaluate(
      `window.getComputedStyle(document.querySelector('#verify-red')).color`
    )
    expect(currentColor).toBe('rgb(255, 0, 0)')
  })
})

test.describe('Can hot reload CSS Module without losing state', () => {
  const next = createNextApp({
    source: 'test/development/css-modules/css-modules.test.ts',
    setup: {
      files: fileRef('fixtures/hmr-module'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should update CSS color without remounting <input>', async ({ browser }) => {
    await openPage(browser, next, '/')

    const desiredText = 'hello world'
    await browser.locator('#text-input').first().pressSequentially(desiredText)
    expect(await browser.locator('#text-input').first().inputValue()).toBe(desiredText)

    const currentColor = await browser.evaluate(
      `window.getComputedStyle(document.querySelector('#verify-red')).color`
    )
    expect(currentColor).toBe('rgb(255, 0, 0)')

    const cssFilePath = 'pages/index.module.css'
    const originalContent = await next.call<string>('readFile', cssFilePath)
    try {
      await next.patchFile(cssFilePath, originalContent.replace('color: red', 'color: purple'))

      await expect
        .poll(
          () =>
            browser.evaluate(
              `window.getComputedStyle(document.querySelector('#verify-red')).color`
            ),
          { timeout: 3_000 }
        )
        .toBe('rgb(128, 0, 128)')

      expect(await browser.locator('#text-input').first().inputValue()).toBe(desiredText)
    } finally {
      await next.patchFile(cssFilePath, originalContent)
    }
  })
})
