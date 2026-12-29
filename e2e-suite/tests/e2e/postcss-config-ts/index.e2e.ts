// Ported from test/e2e/postcss-config-ts/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText } from '../element-reads.util.ts'
import { computedCss } from '../../../support/page.ts'

// Not supported when using webpack.
test.describe('postcss-config-ts', { skip: forceGate('turbopack') }, () => {
  test.describe('postcss.config.ts', () => {
    const next = createNextApp({
      source: 'test/e2e/postcss-config-ts/index.test.ts',
      setup: { files: fileRef('postcss-config') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works with postcss.config.ts files', async ({ browser }) => {
      await openPage(browser, next, '/')
      const text = await readText(browser, '#test')
      expect(text).toBe('Hello World')
      // The CSS has `color: red` but the PostCSS plugin transforms it to green.
      // If this is green, it proves the TypeScript PostCSS config was loaded and applied.
      const color = await computedCss(browser, '#test', 'color')
      expect(color).toBe('rgb(0, 128, 0)')
    })
  })

  test.describe('.postcssrc.ts', () => {
    const next = createNextApp({
      source: 'test/e2e/postcss-config-ts/index.test.ts',
      setup: { files: fileRef('postcssrc') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works with .postcssrc.ts files', async ({ browser }) => {
      await openPage(browser, next, '/')
      const text = await readText(browser, '#test')
      expect(text).toBe('Hello World')
      // The CSS has `color: red` but the PostCSS plugin transforms it to green.
      // If this is green, it proves the TypeScript PostCSS config was loaded and applied.
      const color = await computedCss(browser, '#test', 'color')
      expect(color).toBe('rgb(0, 128, 0)')
    })
  })

  test.describe('postcss.config.mts', () => {
    const next = createNextApp({
      source: 'test/e2e/postcss-config-ts/index.test.ts',
      setup: { files: fileRef('postcss-config-mts') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works with postcss.config.mts files', async ({ browser }) => {
      await openPage(browser, next, '/')
      const text = await readText(browser, '#test')
      expect(text).toBe('Hello World')
      // The CSS has `color: red` but the PostCSS plugin transforms it to green.
      // If this is green, it proves the TypeScript PostCSS config was loaded and applied.
      const color = await computedCss(browser, '#test', 'color')
      expect(color).toBe('rgb(0, 128, 0)')
    })
  })

  test.describe('postcss.config.cts', () => {
    const next = createNextApp({
      source: 'test/e2e/postcss-config-ts/index.test.ts',
      setup: { files: fileRef('postcss-config-cts') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works with postcss.config.cts files', async ({ browser }) => {
      await openPage(browser, next, '/')
      const text = await readText(browser, '#test')
      expect(text).toBe('Hello World')
      // The CSS has `color: red` but the PostCSS plugin transforms it to green.
      // If this is green, it proves the TypeScript PostCSS config was loaded and applied.
      const color = await computedCss(browser, '#test', 'color')
      expect(color).toBe('rgb(0, 128, 0)')
    })
  })
})
