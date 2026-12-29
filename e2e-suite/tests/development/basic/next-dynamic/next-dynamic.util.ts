import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import cheerio from 'cheerio'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { computedCss } from '../../../../support/page.ts'

const customDocumentGipContent = `\
import { Html, Main, NextScript, Head } from 'next/document'

export default function Document() {
  return (
    <Html>
      <Head />
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}

Document.getInitialProps = (ctx) => {
  return ctx.defaultGetInitialProps(ctx)
}
`

interface Options {
  source: string
  /** `TEST_BABEL` */
  babel?: boolean
  /** `TEST_SRC_DIR` */
  srcDir?: boolean
  /** `TEST_BASE_PATH` */
  basePath?: string
  /** `TEST_CUSTOMIZED_DOCUMENT` */
  customDocument?: boolean
}

export function registerNextDynamic({
  source,
  babel,
  srcDir,
  basePath = '',
  customDocument,
}: Options) {
  const srcPrefix = srcDir ? 'src/' : ''

  test.describe('next/dynamic', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          [`${srcPrefix}/components`]: fileRef('components'),
          [`${srcPrefix}/pages`]: fileRef('pages'),
          ...(customDocument && {
            [`${srcPrefix}/pages/_document.js`]: customDocumentGipContent,
          }),
          // When it's not turbopack and babel is enabled, we add a .babelrc file.
          ...(!isTurbopack &&
            babel && {
              '.babelrc': `{ "presets": ["next/babel"] }`,
            }),
        },
        nextConfig: {
          basePath,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function get$(path: string) {
      return cheerio.load(await (await fetch(next.url + path)).text())
    }

    // Turbopack doesn't support babel.
    test.describe(
      'Dynamic import',
      { skip: isTurbopack && babel && 'Turbopack does not support babel' },
      () => {
        test.describe('default behavior', () => {
          test('should render dynamic import components', async () => {
            const $ = await get$(basePath + '/dynamic/ssr')
            // Make sure the client side knows it has to wait for the bundle
            expect(JSON.parse($('#__NEXT_DATA__').html()!).dynamicIds).toContain(
              isTurbopack
                ? '[project]/components/hello1.js [client] (ecmascript, next/dynamic entry)'
                : 'pages/dynamic/ssr.js -> ../../components/hello1'
            )
            expect($('body').text()).toMatch(/Hello World 1/)
          })

          test('should render dynamic import components using a function as first parameter', async () => {
            const $ = await get$(basePath + '/dynamic/function')
            // Make sure the client side knows it has to wait for the bundle
            expect(JSON.parse($('#__NEXT_DATA__').html()!).dynamicIds).toContain(
              isTurbopack
                ? '[project]/components/hello1.js [client] (ecmascript, next/dynamic entry)'
                : 'pages/dynamic/function.js -> ../../components/hello1'
            )
            expect($('body').text()).toMatch(/Hello World 1/)
          })

          test('should render even there are no physical chunk exists', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/no-chunk')
            await expect(browser.locator('body').first()).toHaveText(/Welcome, normal/, {
              timeout: 30_000,
            })
            await expect(browser.locator('body').first()).toHaveText(/Welcome, dynamic/, {
              timeout: 30_000,
            })
          })

          test('should SSR nested dynamic components and skip nonSSR ones', async () => {
            const $ = await get$(basePath + '/dynamic/nested')
            const text = $('#__next').text()
            expect(text).toContain('Nested 1')
            expect(text).toContain('Nested 2')
            expect(text).not.toContain('Browser hydrated')
          })

          test('should hydrate nested chunks', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/nested', { recordLogs: true })
            await expect(browser.locator('body').first()).toHaveText(/Nested 1/, {
              timeout: 30_000,
            })
            await expect(browser.locator('body').first()).toHaveText(/Nested 2/, {
              timeout: 30_000,
            })
            await expect(browser.locator('body').first()).toHaveText(/Browser hydrated/, {
              timeout: 30_000,
            })

            if (browser.name === 'chromium') {
              const logs = await browserLogs(browser)

              logs.forEach((logItem) => {
                expect(logItem.message).not.toMatch(/Expected server HTML to contain/)
              })
            }
          })

          test('should render the component Head content', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/head')
            await expect(browser.locator('body').first()).toHaveText(/test/, { timeout: 30_000 })
            const backgroundColor = await computedCss(browser, '.dynamic-style', 'background-color')
            const height = await computedCss(browser, '.dynamic-style', 'height')
            expect(height).toBe('200px')
            expect(backgroundColor).toMatch(/rgba?\(0, 128, 0/)
          })
        })
        test.describe('ssr:false option', () => {
          test('should not render loading on the server side', async () => {
            const $ = await get$(basePath + '/dynamic/no-ssr')
            expect($('body').html()).not.toContain('"dynamicIds"')
            expect($('body').text()).not.toContain('loading...')
          })

          test('should render the component on client side', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/no-ssr')
            await expect(browser.locator('body').first()).toHaveText(/navigator/, {
              timeout: 30_000,
            })
            await overlay(browser).waitForNoRedbox()
          })

          test('should import and render the ESM module correctly on client side', async ({
            browser,
          }) => {
            await openPage(browser, next, basePath + '/dynamic/no-ssr-esm')
            await expect(browser.locator('body').first()).toHaveText(/esm.mjs/, { timeout: 30_000 })
            await overlay(browser).waitForNoRedbox()
          })
        })

        test.describe('ssr:true option', () => {
          test('Should render the component on the server side', async () => {
            const $ = await get$(basePath + '/dynamic/ssr-true')
            expect($('body').html()).toContain('"dynamicIds"')
            expect($('p').text()).toBe('Hello World 1')
          })

          test('should render the component on client side', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/ssr-true')
            await expect(browser.locator('body').first()).toHaveText(/Hello World 1/, {
              timeout: 30_000,
            })
          })

          if (!isNextDev) {
            test('should not include ssr:false imports to server trace', async () => {
              const trace = JSON.parse(
                await next.call<string>('readFile', '.next/server/pages/dynamic/no-ssr.js.nft.json')
              ) as { files: string[] }
              expect(trace).not.toContain('navigator')
            })
          }
        })
        // Turbopack doesn't have this feature.
        test.describe(
          'custom chunkfilename',
          { skip: isTurbopack && 'Turbopack does not have this feature' },
          () => {
            test('should render the correct filename', async () => {
              const $ = await get$(basePath + '/dynamic/chunkfilename')
              expect($('body').text()).toMatch(/test chunkfilename/)
              expect($('html').html()).toMatch(/hello-world\.js/)
            })

            test('should render the component on client side', async ({ browser }) => {
              await openPage(browser, next, basePath + '/dynamic/chunkfilename')
              await expect(browser.locator('body').first()).toHaveText(/test chunkfilename/, {
                timeout: 30_000,
              })
            })
          }
        )

        test.describe('custom loading', () => {
          test('should render custom loading on the server side when `ssr:false` and `loading` is provided', async () => {
            const $ = await get$(basePath + '/dynamic/no-ssr-custom-loading')
            expect($('p').text()).toBe('LOADING')
          })

          test('should render the component on client side', async ({ browser }) => {
            await openPage(browser, next, basePath + '/dynamic/no-ssr-custom-loading')
            await expect(browser.locator('body').first()).toHaveText(/Hello World 1/, {
              timeout: 30_000,
            })
          })
        })

        // TODO: Make this test work with Turbopack. Currently the test relies on `chunkFileName` which is not supported by Turbopack.
        test.describe(
          'Multiple modules',
          { skip: isTurbopack && 'relies on `chunkFileName`, which Turbopack does not support' },
          () => {
            test('should only include the rendered module script tag', async () => {
              const $ = await get$(basePath + '/dynamic/multiple-modules')
              const html = $('html').html()!
              expect(html).toMatch(/hello1\.js/)
              expect(html).not.toMatch(/hello2\.js/)
            })

            test('should only load the rendered module in the browser', async ({ browser }) => {
              await openPage(browser, next, basePath + '/dynamic/multiple-modules')
              const html = await browser.evaluate<string>('document.documentElement.innerHTML')
              expect(html).toMatch(/hello1\.js/)
              expect(html).not.toMatch(/hello2\.js/)
            })

            test('should only render one bundle if component is used multiple times', async () => {
              const $ = await get$(basePath + '/dynamic/multiple-modules')
              const html = $('html').html()!
              try {
                expect(html.match(/chunks[\\/]hello1\.js/g)!.length).toBe(1)
                expect(html).not.toMatch(/hello2\.js/)
              } catch (err) {
                console.error(html)
                throw err
              }
            })
          }
        )
      }
    )
  })
}
