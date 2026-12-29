// Ported from test/development/css-features/dev-css-handling.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Can hot reload CSS without losing state', () => {
  const next = createNextApp({
    source: 'test/development/css-features/dev-css-handling.test.ts',
    setup: {
      files: fileRef('fixtures/multi-page'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should update CSS color without remounting <input>', async ({ browser }) => {
    await openPage(browser, next, '/page1')

    const desiredText = 'hello world'
    await browser.locator('#text-input').first().pressSequentially(desiredText)
    expect(await browser.locator('#text-input').first().inputValue()).toBe(desiredText)

    const currentColor = await browser.evaluate(
      `window.getComputedStyle(document.querySelector('.red-text')).color`
    )
    expect(currentColor).toBe('rgb(255, 0, 0)')

    const cssPath = 'styles/global1.css'
    const originalCss = await next.call<string>('readFile', cssPath)
    await next.patchFile(cssPath, originalCss.replace('color: red', 'color: purple'))

    try {
      await expect
        .poll(
          () =>
            browser.evaluate(`window.getComputedStyle(document.querySelector('.red-text')).color`),
          { timeout: 3_000 }
        )
        .toBe('rgb(128, 0, 128)')

      expect(await browser.locator('#text-input').first().inputValue()).toBe(desiredText)
    } finally {
      await next.patchFile(cssPath, originalCss)
    }
  })
})

test.describe('Has CSS in computed styles in Development', () => {
  const next = createNextApp({
    source: 'test/development/css-features/dev-css-handling.test.ts',
    setup: {
      files: fileRef('fixtures/multi-page'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have CSS for page', async ({ browser }) => {
    await openPage(browser, next, '/page2')

    const currentColor = await browser.evaluate(
      `window.getComputedStyle(document.querySelector('.blue-text')).color`
    )
    expect(currentColor).toBe('rgb(0, 0, 255)')
  })
})

test.describe('Body is not hidden when unused in Development', () => {
  const next = createNextApp({
    source: 'test/development/css-features/dev-css-handling.test.ts',
    setup: {
      files: fileRef('fixtures/unused'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have body visible', async ({ browser }) => {
    await openPage(browser, next, '/')
    const currentDisplay = await browser.evaluate(
      `window.getComputedStyle(document.querySelector('body')).display`
    )
    expect(currentDisplay).toBe('block')
  })
})

test.describe('Body is not hidden when broken in Development', () => {
  const next = createNextApp({
    source: 'test/development/css-features/dev-css-handling.test.ts',
    setup: {
      files: fileRef('fixtures/unused'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have body visible', async ({ browser }) => {
    await next.patchFile(
      'pages/index.js',
      (content) => content!.replace('<div />', '<div>'),
      async () => {
        await openPage(browser, next, '/')
        await expect
          .poll(
            () =>
              browser.evaluate(`window.getComputedStyle(document.querySelector('body')).display`),
            { timeout: 3_000 }
          )
          .toBe('block')
      }
    )
  })
})

test.describe('React Lifecyce Order (dev)', () => {
  const next = createNextApp({
    source: 'test/development/css-features/dev-css-handling.test.ts',
    setup: {
      files: fileRef('fixtures/transition-react'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have the correct color on mount after navigation', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#link-other').first().click()
    await browser.locator('#red-title').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#red-title').first()).toHaveText('rgb(255, 0, 0)', {
      timeout: 3_000,
    })
  })
})
