// Ported from test/development/acceptance-app/ReactRefreshLogBoxMisc.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('ReactRefreshLogBox app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshLogBoxMisc.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('server-side only compilation errors', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      outdent`
        'use client'
        import myLibrary from 'my-non-existent-library'
        export async function getStaticProps() {
          return {
            props: {
              result: myLibrary()
            }
          }
        }
        export default function Hello(props) {
          return <h1>{props.result}</h1>
        }
      `
    )

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": ""getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js (3:23)
       Error: "getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching
       > 3 | export async function getStaticProps() {
           |                       ^^^^^^^^^^^^^^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x "getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js
         ╰─▶   × Error:   x "getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching
               │   |
               │
               │    ,-[3:1]
               │  1 | 'use client'
               │  2 | import myLibrary from 'my-non-existent-library'
               │  3 | export async function getStaticProps() {
               │    :                       ^^^^^^^^^^^^^^
               │  4 |   return {
               │  5 |     props: {
               │  6 |       result: myLibrary()
               │    \`----
               │
       Import trace for requested module:
       ./app/page.js",
         "stack": [],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x "getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js
       Error:   x "getStaticProps" is not supported in app/. Read more: https://nextjs.org/docs/app/building-your-application/data-fetching
         |
          ,-[3:1]
        1 | 'use client'
        2 | import myLibrary from 'my-non-existent-library'
        3 | export async function getStaticProps() {
          :                       ^^^^^^^^^^^^^^
        4 |   return {
        5 |     props: {
        6 |       result: myLibrary()
          \`----
       Import trace for requested module:
       ./app/page.js",
         "stack": [],
       }
      `
      )
    }
  })
})
