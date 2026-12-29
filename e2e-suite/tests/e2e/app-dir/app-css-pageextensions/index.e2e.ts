// Ported from test/e2e/app-dir/app-css-pageextensions/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - css with pageextensions', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-css-pageextensions/index.test.ts',
    setup: {
      dependencies: {
        '@picocss/pico': '1.5.7',
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('css support with pageextensions', () => {
    test.describe('page in app directory with pageextention, css should work', () => {
      test('should support global css inside layout', async ({ browser }) => {
        await openPage(browser, next, '/css-pageextensions')
        expect(
          await browser.evaluate(`window.getComputedStyle(document.querySelector('h1')).color`)
        ).toBe('rgb(255, 0, 0)')
      })
    })
  })
})
