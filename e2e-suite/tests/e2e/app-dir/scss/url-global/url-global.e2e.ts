// Ported from test/e2e/app-dir/scss/url-global/url-global.test.ts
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
  test.describe(`SCSS Support loader handling (${title})`, () => {
    test.describe('CSS URL via `file-loader`', () => {
      const next = createNextApp({
        source: 'test/e2e/app-dir/scss/url-global/url-global.test.ts',
        setup: { dependencies, nextConfig },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should render the page', async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect.poll(() => redTextCss(browser, 'color')).toBe('rgb(255, 0, 0)')

        const background = await redTextCss(browser, 'background-image')
        expect(background).toMatch(
          /url\(".*\/_next\/static\/(immutable\/)?media\/dark\..*\.svg(?:\?.*)?"\), url\(".*\/_next\/static\/(immutable\/)?media\/dark2\..*\.svg(?:\?.*)?"\)/
        )

        const urls = background.match(/url\("[^)]+"\)/g)!.map((match) => match.slice(5, -2))

        for (const url of urls) {
          const response = await fetch(new URL(url, next.url))
          expect(response.status).toBe(200)
        }
      })
    })
  })
}
