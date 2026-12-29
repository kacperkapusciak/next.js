// Ported from test/production/css-modules/css-modules-directives.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { fetchText, render$, visibleCss } from '../css-features/css-features.util.ts'

const source = 'test/production/css-modules/css-modules-directives.test.ts'
const webpackOnly = 'webpack only'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('CSS Modules Production', () => {
  test.describe('CSS Module Composes Usage (Basic)', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/composes-basic'),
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

    test(`should've emitted a single CSS file`, async () => {
      const $ = await render$(next, '/')

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      const stylesheet = cssSheet.attr('href')!

      const cssContent = await fetchText(next, stylesheet)

      if (isTurbopack) {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `".KWKY6G_className{color:#ff0;background:red}.KWKY6G_subClass{background:#00f;}"`
        )
      } else {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `".index_className__jjcZ1{background:red;color:yellow}.index_subClass__eDzaW{background:blue}"`
        )
      }
    })
  })

  // Disabled with Turbopack because `composes` from `.css` files in `.module.css` files is not supported.
  test.describe(
    'CSS Module Composes Usage (External)',
    { skip: isTurbopack && webpackOnly },
    () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/composes-external'),
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      if (!isNextStart) {
        test('skipped for non-start mode', () => {})
        return
      }

      test(`should've emitted a single CSS file`, async () => {
        const $ = await render$(next, '/')

        const cssSheet = $('link[rel="stylesheet"]')
        expect(cssSheet.length).toBe(1)
        const stylesheet = cssSheet.attr('href')!

        const cssContent = await fetchText(next, stylesheet)

        if (isTurbopack) {
          await expectInlineSnapshot(
            cssContent.replace(/\/\*.*?\*\//g, '').trim(),
            `".other_className__eZV4M{background:red;color:#ff0}.index_subClass__eDzaW{background:blue}"`
          )
        } else {
          await expectInlineSnapshot(
            cssContent.replace(/\/\*.*?\*\//g, '').trim(),
            `".other_className__eZV4M{background:red;color:yellow}.index_subClass__eDzaW{background:blue}"`
          )
        }
      })
    }
  )

  test.describe('cssmodules-pure-no-check usage', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/cssmodules-pure-no-check'),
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
      await openPage(browser, next, '/')

      const elementWithGlobalStyles = await visibleCss(browser, '#my-div', 'font-weight')

      expect(elementWithGlobalStyles).toBe('700')
    })

    test(`should've emitted a CSS file`, async () => {
      const $ = await render$(next, '/')

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      const stylesheet = cssSheet.attr('href')!

      const cssContent = await fetchText(next, stylesheet)

      const cssCode = cssContent.replace(/\/\*.*?\*\//g, '').trim()

      expect(cssCode).toContain(`.global{font-weight:700}`)
      expect(cssCode).toContain(`::view-transition-old(root){animation-duration:.3s}`)
    })
  })
})
