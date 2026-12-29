// Ported from test/e2e/app-dir/scss/url-global-asset-prefix-1/url-global-asset-prefix-1.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// e2e has no `describe.each`; the titles are the ones Jest formats.
const variants = [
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
]

const redTextCss = (browser: Browser, property: string) =>
  browser.evaluate(
    (name: string) => getComputedStyle(document.querySelector('.red-text')!).getPropertyValue(name),
    property
  )

test.describe(
  'SCSS Support loader handling',
  {
    skip: 'TODO: Skipped as this test should set up the server to handle assetPrefix which it currently does not do.',
  },
  () => {
    for (const { title, dependencies, nextConfig } of variants) {
      test.describe(`CSS URL via \`file-loader\` and asset prefix (1) (${title})`, () => {
        const next = createNextApp({
          source:
            'test/e2e/app-dir/scss/url-global-asset-prefix-1/url-global-asset-prefix-1.test.ts',
          setup: { dependencies, nextConfig },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('should render the page', async ({ browser }) => {
          await openPage(browser, next, '/')
          await expect.poll(() => redTextCss(browser, 'color')).toBe('rgb(255, 0, 0)')

          const background = await redTextCss(browser, 'background-image')
          expect(background).toMatch(
            /url\(".*\/foo\/_next\/static\/(immutable\/)?media\/dark\..*\.svg(?:\?.*)?"\), url\(".*\/foo\/_next\/static\/(immutable\/)?media\/dark2\..*\.svg(?:\?.*)?"\)/
          )

          const urls = background.match(/url\("[^)]+"\)/g)!.map((match) => match.slice(5, -2))

          for (const url of urls) {
            const response = await fetch(new URL(url, next.url))
            expect(response.status).toBe(200)
          }
        })
      })
    }
  }
)
