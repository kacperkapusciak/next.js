// Ported from test/e2e/next-script/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('beforeInteractive in document Head', () => {
  const next = createNextApp({
    source: 'test/e2e/next-script/index.test.ts',
    setup: {
      files: {
        'pages/_document.js': `
        import { Html, Head, Main, NextScript } from 'next/document'
        import Script from 'next/script'

        export default function Document() {
          return (
            <Html>
              <Head>
                <Script
                  src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.20/lodash.min.js"
                  strategy="beforeInteractive"
                ></Script>
              </Head>
              <body>
                <Main />
                <NextScript />
              </body>
            </Html>
          )
        }
      `,
        'pages/index.js': `
        export default function Home() {
          return (
            <>
              <p>Home page</p>
            </>
          )
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Script is injected server-side', async ({ browser }) => {
    await openPage(browser, next, '/')

    const hasScript = await browser.evaluate(
      () => document.querySelector('script[data-nscript="beforeInteractive"]') !== null
    )
    expect(hasScript).toBe(true)
  })
})

test.describe('beforeInteractive in document body', () => {
  const next = createNextApp({
    source: 'test/e2e/next-script/index.test.ts',
    setup: {
      files: {
        'pages/_document.js': `
        import { Html, Head, Main, NextScript } from 'next/document'
        import Script from 'next/script'

        export default function Document() {
          return (
            <Html>
              <Head />
              <body>
                <Main />
                <NextScript />
                <Script
                  src="https://www.google-analytics.com/analytics.js"
                  strategy="beforeInteractive"
                />
              </body>
            </Html>
          )
        }
      `,
        'pages/index.js': `
        export default function Home() {
          return (
            <>
              <p>Home page</p>
            </>
          )
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Script is injected server-side', async ({ browser }) => {
    await openPage(browser, next, '/')

    const hasScript = await browser.evaluate(
      () => document.querySelector('script[data-nscript="beforeInteractive"]') !== null
    )
    expect(hasScript).toBe(true)
  })
})

test.describe('empty strategy in document Head', () => {
  const next = createNextApp({
    source: 'test/e2e/next-script/index.test.ts',
    setup: {
      files: {
        'pages/_document.js': `
        import { Html, Head, Main, NextScript } from 'next/document'
        import Script from 'next/script'

        export default function Document() {
          return (
            <Html>
              <Head>
                <Script
                  src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.20/lodash.min.js"
                ></Script>
              </Head>
              <body>
                <Main />
                <NextScript />
              </body>
            </Html>
          )
        }
      `,
        'pages/index.js': `
        export default function Home() {
          return (
            <>
              <p>Home page</p>
            </>
          )
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Script is injected server-side', async ({ browser }) => {
    await openPage(browser, next, '/')

    const hasScript = await browser.evaluate(
      () => document.querySelector('script[data-nscript="afterInteractive"]') !== null
    )
    expect(hasScript).toBe(true)
  })
})

test.describe('empty strategy in document body', () => {
  const next = createNextApp({
    source: 'test/e2e/next-script/index.test.ts',
    setup: {
      files: {
        'pages/_document.js': `
        import { Html, Head, Main, NextScript } from 'next/document'
        import Script from 'next/script'

        export default function Document() {
          return (
            <Html>
              <Head/>
              <body>
                <Main />
                <NextScript />
                <Script
                  src="https://cdnjs.cloudflare.com/ajax/libs/lodash.js/4.17.20/lodash.min.js"
                />
              </body>
            </Html>
          )
        }
      `,
        'pages/index.js': `
        export default function Home() {
          return (
            <>
              <p>Home page</p>
            </>
          )
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Script is injected server-side', async ({ browser }) => {
    await openPage(browser, next, '/')

    const hasScript = await browser.evaluate(
      () => document.querySelector('script[data-nscript="afterInteractive"]') !== null
    )
    expect(hasScript).toBe(true)
  })
})
