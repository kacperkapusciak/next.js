// Ported from test/development/app-document-add-hmr/app-document-add-hmr.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('_app/_document add HMR', () => {
  const next = createNextApp({
    source: 'test/development/app-document-add-hmr/app-document-add-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test(
    'should HMR when _app is added',
    { skip: 'TODO: figure out why test fails.' },
    async ({ browser }) => {
      await openPage(browser, next, '/')
      try {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).not.toContain('custom _app')
        expect(html).toContain('index page')

        await next.patchFile(
          'pages/_app.js',
          `
        export default function MyApp({ Component, pageProps }) {
          return (
            <>
              <p>custom _app</p>
              <Component {...pageProps} />
            </>
          )
        }
      `
        )

        await expect(async () => {
          const html = await browser.evaluate<string>('document.documentElement.innerHTML')
          expect(html).toContain('custom _app')
          expect(html).toContain('index page')
        }).toPass({ timeout: 3_000 })
      } finally {
        await next.call('deleteFile', 'pages/_app.js')
        await expect(async () => {
          const html = await browser.evaluate<string>('document.documentElement.innerHTML')
          expect(html).not.toContain('custom _app')
          expect(html).toContain('index page')
        }).toPass({ timeout: 3_000 })
      }
    }
  )

  test(
    'should HMR when _document is added',
    { skip: 'TODO: Figure out why test fails.' },
    async ({ browser }) => {
      await openPage(browser, next, '/')
      try {
        const html = await browser.evaluate<string>('document.documentElement.innerHTML')
        expect(html).not.toContain('custom _document')
        expect(html).toContain('index page')

        await next.patchFile(
          'pages/_document.js',
          `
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
                  <p>custom _document</p>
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

        await expect(async () => {
          const html = await browser.evaluate<string>('document.documentElement.innerHTML')
          expect(html).toContain('custom _document')
          expect(html).toContain('index page')
        }).toPass({ timeout: 3_000 })
      } finally {
        await next.call('deleteFile', 'pages/_document.js')
        await expect(async () => {
          const html = await browser.evaluate<string>('document.documentElement.innerHTML')
          expect(html).not.toContain('custom _document')
          expect(html).toContain('index page')
        }).toPass({ timeout: 3_000 })
      }
    }
  )
})
