// Ported from test/production/css-features/css-compilation-rendering.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { computedCss } from '../../../support/page.ts'
import { cssFixturesNextConfigBase, render$ } from './css-features.util.ts'

const source = 'test/production/css-features/css-compilation-rendering.test.ts'

test.describe('CSS Support', () => {
  test.describe('React Lifecyce Order (production)', () => {
    test.describe('without lightningcss', () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/transition-react'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: false,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have the correct color on mount after navigation', async ({ browser }) => {
        await openPage(browser, next, '/')

        // Navigate to other:
        await browser.locator('#link-other').click()
        await expect(browser.locator('#red-title')).toHaveText('rgb(255, 0, 0)', {
          timeout: 10_000,
        })
      })
    })

    test.describe('with lightningcss', () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/transition-react'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: true,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have the correct color on mount after navigation', async ({ browser }) => {
        await openPage(browser, next, '/')

        // Navigate to other:
        await browser.locator('#link-other').click()
        await expect(browser.locator('#red-title')).toHaveText('rgb(255, 0, 0)', {
          timeout: 10_000,
        })
      })
    })
  })

  test.describe('Has CSS in computed styles in Production', () => {
    test.describe('without lightningcss', () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/multi-page'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: false,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have CSS for page', async ({ browser }) => {
        await openPage(browser, next, '/page2')
        const currentColor = await computedCss(browser, '.blue-text', 'color')
        await expectInlineSnapshot(currentColor, `"rgb(0, 0, 255)"`)
      })

      test(`should've preloaded the CSS file and injected it in <head>`, async () => {
        const $ = await render$(next, '/page2')

        const cssPreload = $('link[rel="preload"][as="style"]')
        expect(cssPreload.length).toBe(1)
        expect(cssPreload.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

        const cssSheet = $('link[rel="stylesheet"]')
        expect(cssSheet.length).toBe(1)
        expect(cssSheet.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

        /* ensure CSS preloaded first */
        const allPreloads = $('link[rel="preload"]').toArray()
        const styleIndexes = allPreloads.flatMap((p, i) => (p.attribs.as === 'style' ? i : []))
        expect(styleIndexes).toEqual([0])
      })
    })

    test.describe('with lightningcss', () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/multi-page'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: true,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have CSS for page', async ({ browser }) => {
        await openPage(browser, next, '/page2')
        const currentColor = await computedCss(browser, '.blue-text', 'color')
        await expectInlineSnapshot(currentColor, `"rgb(0, 0, 255)"`)
      })

      test(`should've preloaded the CSS file and injected it in <head>`, async () => {
        const $ = await render$(next, '/page2')

        const cssPreload = $('link[rel="preload"][as="style"]')
        expect(cssPreload.length).toBe(1)
        expect(cssPreload.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

        const cssSheet = $('link[rel="stylesheet"]')
        expect(cssSheet.length).toBe(1)
        expect(cssSheet.attr('href')).toMatch(/^\/_next\/static\/.*\.css(\?dpl=.*)?$/)

        /* ensure CSS preloaded first */
        const allPreloads = $('link[rel="preload"]').toArray()
        const styleIndexes = allPreloads.flatMap((p, i) => (p.attribs.as === 'style' ? i : []))
        expect(styleIndexes).toEqual([0])
      })
    })
  })
})
