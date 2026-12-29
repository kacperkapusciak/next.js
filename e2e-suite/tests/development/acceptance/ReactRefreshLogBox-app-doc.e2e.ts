// Ported from test/development/acceptance/ReactRefreshLogBox-app-doc.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('ReactRefreshLogBox _app _document', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/ReactRefreshLogBox-app-doc.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('empty _app shows logbox', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, new Map([['pages/_app.js', ``]]))
    const { session } = sandbox
    await expectRedbox(
      browser,
      `
     {
       "description": "The default export is not a React Component in page: "/_app"",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )

    await session.patch(
      'pages/_app.js',
      outdent`
        function MyApp({ Component, pageProps }) {
          return <Component {...pageProps} />;
        }
        export default MyApp
      `
    )
    await session.waitForNoRedbox()
  })

  test('empty _document shows logbox', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next, new Map([['pages/_document.js', ``]]))
    const { session } = sandbox

    await expectRedbox(
      browser,
      `
     {
       "description": "The default export is not a React Component in page: "/_document"",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": null,
       "stack": [],
     }
    `
    )

    await session.patch(
      'pages/_document.js',
      outdent`
        import Document, { Html, Head, Main, NextScript } from 'next/document'

        class MyDocument extends Document {
          static async getInitialProps(ctx) {
            const initialProps = await Document.getInitialProps(ctx)
            return { ...initialProps }
          }

          render() {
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
        }

        export default MyDocument
      `
    )
    await session.waitForNoRedbox()
  })

  test('_app syntax error shows logbox', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/_app.js',
          outdent`
            function MyApp({ Component, pageProps }) {
              return <<Component {...pageProps} />;
            }
            export default MyApp
          `,
        ],
      ])
    )
    const { session } = sandbox

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Expression expected",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_app.js (2:10)
       Error: Expression expected
       > 2 |   return <<Component {...pageProps} />;
           |          ^^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Expression expected",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_app.js
         ╰─▶   × Error:   x Expression expected
               │    ,-[2:1]
               │  1 | function MyApp({ Component, pageProps }) {
               │  2 |   return <<Component {...pageProps} />;
               │    :          ^^
               │  3 | }
               │  4 | export default MyApp
               │    \`----
               │   x Expected ';', got '{'
               │    ,-[2:1]
               │  1 | function MyApp({ Component, pageProps }) {
               │  2 |   return <<Component {...pageProps} />;
               │    :                      ^
               │  3 | }
               │  4 | export default MyApp
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error",
         "stack": [],
       }
      `,
        { next }
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x Expression expected",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_app.js
       Error:   x Expression expected
          ,-[2:1]
        1 | function MyApp({ Component, pageProps }) {
        2 |   return <<Component {...pageProps} />;
          :          ^^
        3 | }
        4 | export default MyApp
          \`----
         x Expected ';', got '{'
          ,-[2:1]
        1 | function MyApp({ Component, pageProps }) {
        2 |   return <<Component {...pageProps} />;
          :                      ^
        3 | }
        4 | export default MyApp
          \`----
       Caused by:
           Syntax Error",
         "stack": [],
       }
      `
      )
    }

    await session.patch(
      'pages/_app.js',
      outdent`
        function MyApp({ Component, pageProps }) {
          return <Component {...pageProps} />;
        }
        export default MyApp
      `
    )
    await session.waitForNoRedbox()
  })

  test('_document syntax error shows logbox', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/_document.js',
          outdent`
            import Document, { Html, Head, Main, NextScript } from 'next/document'

            class MyDocument extends Document {{
              static async getInitialProps(ctx) {
                const initialProps = await Document.getInitialProps(ctx)
                return { ...initialProps }
              }

              render() {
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
            }

            export default MyDocument
          `,
        ],
      ])
    )
    const { session } = sandbox
    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_document.js (3:36)
       Error: Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key
       > 3 | class MyDocument extends Document {{
           |                                    ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_document.js
         ╰─▶   × Error:   x Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key
               │    ,-[3:1]
               │  1 | import Document, { Html, Head, Main, NextScript } from 'next/document'
               │  2 |
               │  3 | class MyDocument extends Document {{
               │    :                                    ^
               │  4 |   static async getInitialProps(ctx) {
               │  5 |     const initialProps = await Document.getInitialProps(ctx)
               │  6 |     return { ...initialProps }
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error",
         "stack": [],
       }
      `,
        { next }
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./pages/_document.js
       Error:   x Unexpected token \`{\`. Expected identifier, string literal, numeric literal or [ for the computed key
          ,-[3:1]
        1 | import Document, { Html, Head, Main, NextScript } from 'next/document'
        2 |
        3 | class MyDocument extends Document {{
          :                                    ^
        4 |   static async getInitialProps(ctx) {
        5 |     const initialProps = await Document.getInitialProps(ctx)
        6 |     return { ...initialProps }
          \`----
       Caused by:
           Syntax Error",
         "stack": [],
       }
      `
      )
    }

    await session.patch(
      'pages/_document.js',
      outdent`
        import Document, { Html, Head, Main, NextScript } from 'next/document'

        class MyDocument extends Document {
          static async getInitialProps(ctx) {
            const initialProps = await Document.getInitialProps(ctx)
            return { ...initialProps }
          }

          render() {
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
        }

        export default MyDocument
      `
    )
    await session.waitForNoRedbox()
  })
})
