// Ported from test/e2e/app-dir/scss/data-url/data-url.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const redTextCss = (browser: Browser, property: string) =>
  browser.evaluate(
    (name: string) =>
      getComputedStyle(document.querySelector('.red-text')!).getPropertyValue(name),
    property
  )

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
  test.describe(`SCSS Support loader handling Data Urls (${title})`, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/data-url/data-url.test.ts',
      setup: { dependencies, nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should render the module', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect.poll(() => redTextCss(browser, 'color')).toBe('rgb(255, 0, 0)')
      expect(await redTextCss(browser, 'background-image')).toMatch(/url\("data:[^"]+"\)$/)
    })
  })
}
