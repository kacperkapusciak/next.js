// Ported from test/e2e/children-page/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('children-page', () => {
  const next = createNextApp({
    source: 'test/e2e/children-page/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('with app dir', () => {
    test('should show the content if you have a page named children', async ({ browser }) => {
      await openPage(browser, next, '/children')

      await expect(browser.locator('#children-page')).toHaveText('children - app', {
        timeout: 10_000,
      })

      const currentDisplay = await browser.evaluate(
        `window.getComputedStyle(document.querySelector('body')).display`
      )

      expect(currentDisplay).toBe('block')
    })
  })

  test.describe('with pages dir', () => {
    test('should show the content if you have a page named children', async ({ browser }) => {
      await openPage(browser, next, '/other/children')

      await expect(browser.locator('#children-page')).toHaveText('children - pages', {
        timeout: 10_000,
      })

      const currentDisplay = await browser.evaluate(
        `window.getComputedStyle(document.querySelector('body')).display`
      )

      expect(currentDisplay).toBe('block')
    })
  })
})
