// Ported from test/development/app-dir/experimental-lightningcss/experimental-lightningcss.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('experimental-lightningcss with default mode', () => {
  test.describe('in dev server', () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/experimental-lightningcss/experimental-lightningcss.test.ts',
      setup: {
        dependencies: { lightningcss: '^1.23.0' },
        packageJson: {
          browserslist: ['chrome 100'],
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should support css modules', async () => {
      // Recommended for tests that check HTML. Cheerio is a HTML parser that has a jQuery like API.
      const $ = cheerio.load(await (await fetch(next.url + '/')).text())
      expect($('p').text()).toBe('hello world')

      // lightningcss produces different class names in turbo mode
      if (next.isTurbopack) {
        // Turbopack keeps the filename in CSS Module class names during development.
        expect($('p').attr('class')).toBe('search-keyword style-module__hlQ3RG__blue')
      } else {
        // We remove hash from the class name in test mode using env var because it is not deterministic.
        expect($('p').attr('class')).toBe('search-keyword style-module__blue')
      }
    })

    test('should support browserslist', async ({ browser }) => {
      await openPage(browser, next, '/')

      await expect(browser.locator('.nested')).toHaveText('Red due to nesting')
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('.nested')!).color)
      ).toBe('rgb(255, 0, 0)')
    })
  })
})
