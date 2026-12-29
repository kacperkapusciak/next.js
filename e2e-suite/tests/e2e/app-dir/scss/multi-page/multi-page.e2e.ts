// Ported from test/e2e/app-dir/scss/multi-page/multi-page.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'
import { element } from '../../element.util.ts'

// e2e has no `describe.each`; the titles are the ones Jest formats.
for (const { title, dependencies, nextConfig } of [
  { title: '{"sass": "1.54.0"}', dependencies: { sass: '1.54.0' }, nextConfig: undefined },
  {
    title: '{"sass-embedded": "1.75.0"}',
    dependencies: { 'sass-embedded': '1.75.0' },
    nextConfig: {
      sassOptions: {
        implementation: 'sass-embedded',
      },
    },
  },
]) {
  test.describe(`SCSS Support (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/multi-page/multi-page.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test.describe('Has CSS in computed styles in Production', () => {
      test('should have CSS for page', async ({ browser }) => {
        await openPage(browser, next, '/page2')

        await element(browser, '.blue-text')
        expect(await computedCss(browser, '.blue-text', 'color')).toBe('rgb(0, 0, 255)')
      })
    })

    if (isNextDev) {
      test.describe('Can hot reload CSS without losing state', () => {
        test('should update CSS color without remounting <input>', async ({ browser }) => {
          await openPage(browser, next, '/page1')

          const desiredText = 'hello world'
          await (await element(browser, '#text-input')).pressSequentially(desiredText)
          await expect(await element(browser, '#text-input')).toHaveValue(desiredText)

          await element(browser, '.red-text')
          expect(await computedCss(browser, '.red-text', 'color')).toBe('rgb(255, 0, 0)')

          await next.patchFile('styles/global1.scss', (contents) =>
            contents!.replace('$var: red', '$var: purple')
          )

          await element(browser, '.red-text')
          await expect
            .poll(() => computedCss(browser, '.red-text', 'color'), { timeout: 3_000 })
            .toBe('rgb(128, 0, 128)')

          // ensure text remained
          await expect(await element(browser, '#text-input')).toHaveValue(desiredText)
        })
      })
    }

    test.describe('Has CSS in computed styles in Development', () => {
      test('should have CSS for page', async ({ browser }) => {
        await openPage(browser, next, '/page2')

        await element(browser, '.blue-text')
        expect(await computedCss(browser, '.blue-text', 'color')).toBe('rgb(0, 0, 255)')
      })
    })
  })
}
