// Ported from test/development/acceptance/hydration-error-invalid-html.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox, overlay } from '../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18

// https://github.com/facebook/react/blob/main/packages/react-dom/src/__tests__/ReactDOMHydrationDiff-test.js used as a reference

test.describe('Error overlay for hydration errors in Pages router', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/hydration-error-invalid-html.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should show correct hydration error when server renders an extra text node in an invalid place', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return (
                <table>
                  <tbody>
                    <tr>test</tr>
                  </tbody>
                </table>
              )
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(
        isReact18
          ? 3
          : // FIXME: Should be 2
            1
      )

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page>
       > <table>",
           "description": "Expected server HTML to contain a matching <table> in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Page>
       > <table>",
           "description": "Expected server HTML to contain a matching <table> in <div>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<tr>
       > test",
         "description": "In HTML, text nodes cannot be a child of <tr>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (3:5) @ Page
       > 3 |     <table>
           |     ^",
         "stack": [
           "table <anonymous>",
           "Page index.js (3:5)",
         ],
       }
      `
      )
    }
  })

  test('should show correct hydration error when server renders an extra whitespace in an invalid place', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return (
                <table>
                  {' 123'}
                  <tbody></tbody>
                </table>
              )
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(isReact18 ? 3 : 1)

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page>
       > <table>",
           "description": "Expected server HTML to contain a matching <table> in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Page>
       > <table>",
           "description": "Expected server HTML to contain a matching <table> in <div>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<Page>
       > <table>
       >   {" 123"}",
         "description": "In HTML, text nodes cannot be a child of <table>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (3:5) @ Page
       > 3 |     <table>
           |     ^",
         "stack": [
           "table <anonymous>",
           "Page index.js (3:5)",
         ],
       }
      `
      )
    }
  })

  test('should only show one hydration error when bad nesting happened - p under p', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return (
                <p>
                  <p>Nested p tags</p>
                </p>
              )
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(isReact18 ? 3 : 1)

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page>
       > <p>
       >   <p>",
           "description": "Expected server HTML to contain a matching <p> in <p>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Page>
       > <p>
       >   <p>",
           "description": "Expected server HTML to contain a matching <p> in <p>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<Page>
       > <p>
       >   <p>",
         "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (4:7) @ Page
       > 4 |       <p>Nested p tags</p>
           |       ^",
         "stack": [
           "p <anonymous>",
           "Page index.js (4:7)",
         ],
       }
      `
      )
    }
  })

  test('should only show one hydration error when bad nesting happened - div under p', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return (
                <div>
                  <div>
                    <p>
                      <div>Nested div under p tag</div>
                    </p>
                  </div>
                </div>
              )
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(isReact18 ? 3 : 1)

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<div>
       > <p>
       >   <div>",
           "description": "Expected server HTML to contain a matching <div> in <p>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<div>
       > <p>
       >   <div>",
           "description": "Expected server HTML to contain a matching <div> in <p>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<div>
       > <p>
       >   <div>",
         "description": "In HTML, <div> cannot be a descendant of <p>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (6:11) @ Page
       > 6 |           <div>Nested div under p tag</div>
           |           ^",
         "stack": [
           "div <anonymous>",
           "Page index.js (6:11)",
         ],
       }
      `
      )
    }
  })

  test('should only show one hydration error when bad nesting happened - div > tr', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return <div><tr></tr></div>
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(isReact18 ? 3 : 1)

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Page>
       > <div>
       >   <tr>",
           "description": "Expected server HTML to contain a matching <tr> in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Page>
       > <div>
       >   <tr>",
           "description": "Expected server HTML to contain a matching <tr> in <div>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<Page>
       > <div>
       >   <tr>",
         "description": "In HTML, <tr> cannot be a child of <div>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (2:15) @ Page
       > 2 |   return <div><tr></tr></div>
           |               ^",
         "stack": [
           "tr <anonymous>",
           "Page index.js (2:15)",
         ],
       }
      `
      )
    }
  })

  test('should show the highlighted bad nesting html snippet when bad nesting happened', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            export default function Page() {
              return (
                <p><span><span><span><span><p>hello world</p></span></span></span></span></p>
              )
            }
          `,
        ],
      ])
    )

    await expect
      .poll(() => overlay(browser).getRedboxTotalErrorCount(), { timeout: 3_000 })
      .toBe(isReact18 ? 3 : 1)

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<span>
       > <span>
       >   <p>",
           "description": "Expected server HTML to contain a matching <p> in <span>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<span>
       > <span>
       >   <p>",
           "description": "Expected server HTML to contain a matching <p> in <span>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating. Because the error happened outside of a Suspense boundary, the entire root will switch to client rendering.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
       ]
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "componentStack": "<Page>
       > <p>
       >           <p>",
         "description": "In HTML, <p> cannot be a descendant of <p>.
       This will cause a hydration error.",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (3:32) @ Page
       > 3 |     <p><span><span><span><span><p>hello world</p></span></span></span></span></p>
           |                                ^",
         "stack": [
           "p <anonymous>",
           "Page index.js (3:32)",
         ],
       }
      `
      )
    }
  })

  test('should show error if script is directly placed under html instead of body', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'pages/_document.js',
          outdent`
            import { Html, Head, Main, NextScript } from 'next/document'
            import Script from 'next/script'

            export default function Document() {
              return (
                <Html lang="en">
                  <Head />
                  <body>
                    <Main />
                    <NextScript />
                  </body>
                  <Script
                    src="https://example.com/script.js"
                    strategy="beforeInteractive"
                  />
                </Html>
              )
            }
          `,
        ],
        [
          'index.js',
          outdent`
            export default function Page() {
              return <div>Hello World</div>
            }
          `,
        ],
      ])
    )
    const { session } = sandbox
    // FIXME: Should have a redbox just like with App router
    await session.waitForNoRedbox()
  })
})
