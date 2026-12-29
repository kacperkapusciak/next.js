// Ported from test/production/css-modules/css-modules-routes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { fetchText, render$, visibleCss } from '../css-features/css-features.util.ts'

const source = 'test/production/css-modules/css-modules-routes.test.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('CSS Modules Production', () => {
  test.describe('Dynamic Route CSS Module Usage', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/dynamic-route-module'),
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (!isNextStart) {
      test('skipped for non-start mode', () => {})
      return
    }

    test('should have compiled successfully', async () => {
      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)
    })

    test('should apply styles correctly', async ({ browser }) => {
      await openPage(browser, next, '/post-1')

      const background = await visibleCss(browser, '#my-div', 'background-color')

      expect(background).toMatch(/rgb(a|)\(255, 0, 0/)
    })

    test(`should've emitted a single CSS file`, async () => {
      const $ = await render$(next, '/post-1')

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      const stylesheet = cssSheet.attr('href')!

      const cssContent = await fetchText(next, stylesheet)
      if (isTurbopack) {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `"._9fTRMq_home{background:red}"`
        )
      } else {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `"._post__home__yRmHz{background:#f00}"`
        )
      }
    })
  })

  test.describe('Catch-all Route CSS Module Usage', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/catch-all-module'),
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (!isNextStart) {
      test('skipped for non-start mode', () => {})
      return
    }

    test('should have compiled successfully', async () => {
      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)
    })

    test('should apply styles correctly', async ({ browser }) => {
      await openPage(browser, next, '/post-1')

      const bg = await visibleCss(browser, '#my-div', 'background-color')
      expect(bg).toMatch(/rgb(a|)\(255, 0, 0/)

      const fg = await visibleCss(browser, '#my-div', 'color')
      expect(fg).toMatch(/rgb(a|)\(0, 128, 0/)
    })

    test(`should've emitted a single CSS file`, async () => {
      const $ = await render$(next, '/post-1')

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      const stylesheet = cssSheet.attr('href')!

      const cssContent = await fetchText(next, stylesheet)

      if (isTurbopack) {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\/\n?/g, '').trim(),
          `
         ".vy7_gG_home{background:red}
         .c9Qeqa_home{color:green}"
        `
        )
      } else {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `".___post__home__e4zfx{background:#f00}.__55css_home__r8Rnq{color:green}"`
        )
      }
    })
  })
})
