// Ported from test/e2e/next-script/workers.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source = 'test/e2e/next-script/workers.test.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe(
  'experimental.nextScriptWorkers',
  { skip: process.env.IS_TURBOPACK_TEST ? 'Not run with Turbopack' : false },
  () => {
    test.describe('experimental.nextScriptWorkers: false with no Partytown dependency', () => {
      const next = createNextApp({
        source,
        setup: {
          files: {
            'pages/index.js': `
          import Script from 'next/script'

          export default function Page() {
            return (
              <>
                <Script
                  src="https://cdn.jsdelivr.net/npm/cookieconsent@3/build/cookieconsent.min.js"
                  strategy="worker"
                />
              </>
            )
          }
        `,
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('Partytown snippet is not injected to head if not enabled in configuration', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        const snippetScript = await browser.evaluate(
          `document.querySelector('script[data-partytown]')`
        )

        expect(snippetScript).toEqual(null)
      })
    })

    test.describe('experimental.nextScriptWorkers: true with required Partytown dependency for external script', () => {
      const next = createNextApp({
        source,
        setup: {
          nextConfig: {
            experimental: {
              nextScriptWorkers: true,
            },
          },
          files: {
            'pages/index.js': `
          import Script from 'next/script'

          export default function Page() {
            return (
              <>
                <Script
                  src="https://cdn.jsdelivr.net/npm/cookieconsent@3/build/cookieconsent.min.js"
                  strategy="worker"
                />
              </>
            )
          }
        `,
          },
          dependencies: {
            '@builder.io/partytown': '0.4.2',
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('Partytown snippets are injected to head if enabled in configuration', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        const snippetScript = await browser.evaluate(
          `document.querySelector('script[data-partytown]').innerHTML`
        )
        const configScript = await browser.evaluate<string>(
          `document.querySelector('script[data-partytown-config]').innerHTML`
        )

        expect(snippetScript).not.toEqual(null)

        // A default config is included that points to the correct folder that hosts partytown's static files
        expect(configScript).not.toEqual(null)
        expect(configScript.replace(/(?: *[\n\r])+ */g, '')).toEqual(
          'partytown = {lib: "/_next/static/~partytown/"};'
        )
      })

      test('Worker scripts are modified by Partytown to execute on a worker thread', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        // Partytown modifies type to "text/partytown-x" after it has been executed in the web worker
        await expect
          .poll(
            () =>
              browser.evaluate<number>(
                `document.querySelectorAll('script[type="text/partytown-x"]').length`
              ),
            { timeout: 30_000 }
          )
          .toBeGreaterThan(0)
      })
    })

    function buildInlineScriptPage(script: string) {
      return `
        import Script from 'next/script'

        export default function Page() {
          return (
            <>
              ${script}
              <div id="text" />
            </>
          )
        }
      `
    }

    test.describe('experimental.nextScriptWorkers: true with required Partytown dependency for inline script (children)', () => {
      const next = createNextApp({
        source,
        setup: {
          nextConfig: {
            experimental: {
              nextScriptWorkers: true,
            },
          },
          files: {
            'pages/index.js': buildInlineScriptPage(
              `<Script id="inline-script" strategy="worker">{"document.getElementById('text').textContent += 'abc'"}</Script>`
            ),
          },
          dependencies: {
            '@builder.io/partytown': '0.4.2',
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('Inline worker script through children is modified by Partytown to execute on a worker thread', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        // Partytown modifies type to "text/partytown-x" after it has been executed in the web worker
        await expect
          .poll(
            () =>
              browser.evaluate<number>(
                `document.querySelectorAll('script[type="text/partytown-x"]').length`
              ),
            { timeout: 30_000 }
          )
          .toBe(1)

        await expect(browser.locator('#text')).toHaveText('abc')
      })
    })

    test.describe('experimental.nextScriptWorkers: true with required Partytown dependency for inline script (dangerouslySetInnerHTML)', () => {
      const next = createNextApp({
        source,
        setup: {
          nextConfig: {
            experimental: {
              nextScriptWorkers: true,
            },
          },
          files: {
            'pages/index.js': buildInlineScriptPage(
              `<Script id="inline-script" strategy="worker" dangerouslySetInnerHTML={{__html: "document.getElementById('text').textContent += 'abcd'"}}/>`
            ),
          },
          dependencies: {
            '@builder.io/partytown': '0.4.2',
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('Inline worker script through dangerouslySetInnerHtml is modified by Partytown to execute on a worker thread', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')

        // Partytown modifies type to "text/partytown-x" after it has been executed in the web worker
        await expect
          .poll(
            () =>
              browser.evaluate<number>(
                `document.querySelectorAll('script[type="text/partytown-x"]').length`
              ),
            { timeout: 30_000 }
          )
          .toBe(1)

        await expect(browser.locator('#text')).toHaveText('abcd')
      })
    })

    test.describe('experimental.nextScriptWorkers: true with config override', () => {
      const next = createNextApp({
        source,
        setup: {
          nextConfig: {
            experimental: {
              nextScriptWorkers: true,
            },
          },
          files: {
            'pages/_document.js': `
        import Document, { Html, Head, Main, NextScript } from "next/document";

        class MyDocument extends Document {
          render() {
            return (
              <Html>
                <Head>
                  <script
                    data-partytown-config
                    dangerouslySetInnerHTML={{
                      __html: \`
                      partytown = {
                        lib: "/_next/static/~partytown/",
                        debug: true
                      };
                    \`,
                    }}
                  />
                </Head>
                <body>
                  <Main />
                  <NextScript />
                </body>
              </Html>
            );
          }
        }

        export default MyDocument;
        `,
            'pages/index.js': `
          import Script from 'next/script'

          export default function Page() {
            return (
              <>
                <Script
                  src="https://cdn.jsdelivr.net/npm/cookieconsent@3/build/cookieconsent.min.js"
                  strategy="worker"
                />
              </>
            )
          }
        `,
          },
          dependencies: {
            '@builder.io/partytown': '0.4.2',
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('Partytown config script is overwritten', async ({ browser }) => {
        await openPage(browser, next, '/')

        const configScript = await browser.evaluate<string>(
          `document.querySelector('script[data-partytown-config]').innerHTML`
        )

        expect(configScript).not.toEqual(null)
        expect(configScript.replace(/(?: *[\n\r])+ */g, '')).toEqual(
          'partytown = {lib: "/_next/static/~partytown/",debug: true};'
        )
      })
    })
  }
)
