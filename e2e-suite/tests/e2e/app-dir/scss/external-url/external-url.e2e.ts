// Ported from test/e2e/app-dir/scss/external-url/external-url.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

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
  test.describe(`SCSS Support loader handling External imports (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/external-url/external-url.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should include font on the page', async ({ browser }) => {
      await openPage(browser, next, '/')
      const result = await browser.evaluate(async () => {
        const fonts = await document.fonts.ready
        return Array.from(fonts.values(), (font) => font.family)
      })
      expect(result).toContain('Poppins')
    })
  })
}
