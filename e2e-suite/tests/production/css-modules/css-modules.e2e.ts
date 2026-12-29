// Ported from test/production/css-modules/css-modules.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { computedCss } from '../../../support/page.ts'
import { fetchText, render$ } from '../css-features/css-features.util.ts'

const source = 'test/production/css-modules/css-modules.test.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('CSS Modules Production', () => {
  test.describe('Basic CSS Module Support', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/basic-module'),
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
          `".KWKY6G_redText{color:red}"`
        )
      } else {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `".index_redText__honUV{color:red}"`
        )
      }
    })

    test(`should've injected the CSS on server render`, async () => {
      const $ = await render$(next, '/')

      const cssPreload = $('link[rel="preload"][as="style"]')
      expect(cssPreload.length).toBe(1)
      expect(cssPreload.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      expect(cssSheet.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

      if (isTurbopack) {
        await expectInlineSnapshot($('#verify-red').attr('class'), `"KWKY6G_redText"`)
      } else {
        await expectInlineSnapshot($('#verify-red').attr('class'), `"index_redText__honUV"`)
      }
    })
  })

  test.describe('3rd Party CSS Module Support', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/3rd-party-module'),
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
          `".KWKY6G_foo{position:relative}:is(.KWKY6G_foo .bar,.KWKY6G_foo .baz){height:100%;overflow:hidden}.KWKY6G_foo .lol{width:80%}.KWKY6G_foo>.lel{width:80%}"`
        )
      } else {
        await expectInlineSnapshot(
          cssContent.replace(/\/\*.*?\*\//g, '').trim(),
          `".index_foo__6TgnK{position:relative}.index_foo__6TgnK .bar,.index_foo__6TgnK .baz{height:100%;overflow:hidden}.index_foo__6TgnK .lol,.index_foo__6TgnK>.lel{width:80%}"`
        )
      }
    })

    test(`should've injected the CSS on server render`, async () => {
      const $ = await render$(next, '/')

      const cssPreload = $('link[rel="preload"][as="style"]')
      expect(cssPreload.length).toBe(1)
      expect(cssPreload.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

      const cssSheet = $('link[rel="stylesheet"]')
      expect(cssSheet.length).toBe(1)
      expect(cssSheet.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

      if (isTurbopack) {
        await expectInlineSnapshot($('#verify-div').attr('class'), `"KWKY6G_foo"`)
      } else {
        await expectInlineSnapshot($('#verify-div').attr('class'), `"index_foo__6TgnK"`)
      }
    })
  })

  test.describe('Has CSS Module in computed styles in Production', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/prod-module'),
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

    test('should have CSS for page', async ({ browser }) => {
      await openPage(browser, next, '/')

      const currentColor = await computedCss(browser, '#verify-red', 'color')
      await expectInlineSnapshot(currentColor, `"rgb(255, 0, 0)"`)
    })
  })
})
