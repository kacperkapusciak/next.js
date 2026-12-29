// Ported from test/development/acceptance/hydration-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs } from '../../../support/open.ts'
import { createSandbox, expectRedbox, overlay } from '../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18

// https://github.com/facebook/react/blob/main/packages/react-dom/src/__tests__/ReactDOMHydrationDiff-test.js used as a reference

test.describe('Error overlay for hydration errors in Pages router', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/hydration-error.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('includes a React docs link when hydration error does occur', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
              const isClient = typeof window !== 'undefined'
              export default function Mismatch() {
                  return (
                    <div className="parent">
                      <main className="child">{isClient ? "client" : "server"}</main>
                    </div>
                  );
                }
            `,
        ],
      ]),
      '/',
      { pushErrorAsConsoleLog: true }
    )
    const logs = await browserLogs(browser)
    expect(logs).toEqual(
      expect.arrayContaining([
        {
          message: isReact18
            ? // React 18 has no link in the hydration message
              expect.stringContaining('Warning: Text content did not match.')
            : // TODO: Should probably link to https://nextjs.org/docs/messages/react-hydration-error instead.
              expect.stringContaining('https://react.dev/link/hydration-mismatch'),
          source: 'error',
        },
      ])
    )
  })

  test('should show correct hydration error when client and server render different text', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
              const isClient = typeof window !== 'undefined'
              export default function Mismatch() {
                  return (
                    <div className="parent">
                      <main className="child">{isClient ? "client" : "server"}</main>
                    </div>
                  );
                }
            `,
        ],
      ])
    )
    const { session } = sandbox

    // Pages Router uses React version without Owner Stacks hence the empty `stack`
    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Mismatch>
         <div>
           <main>
       +     "server"
       -     "client"",
           "description": "Text content did not match. Server: "server" Client: "client"",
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
         "componentStack": "<Mismatch>
         <div className="parent">
           <main className="child">
       +     client
       -     server",
         "description": "Hydration failed because the server rendered text didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (5:9) @ Mismatch
       > 5 |         <main className="child">{isClient ? "client" : "server"}</main>
           |         ^",
         "stack": [
           "main <anonymous>",
           "Mismatch index.js (5:9)",
         ],
       }
      `
      )
    }

    await session.patch(
      'index.js',
      outdent`
      export default function Mismatch() {
        return (
          <div className="parent">
            <main className="child">Value</main>
          </div>
        );
      }
    `
    )

    await session.waitForNoRedbox()

    await browser.locator('.child').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('.child').first()).toHaveText('Value')
  })

  test('should show correct hydration error when client renders an extra element', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            const isClient = typeof window !== 'undefined'
            export default function Mismatch() {
              return (
                <div className="parent">
                  {isClient && <main className="only" />}
                </div>
              );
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
           "componentStack": "<Mismatch>
       > <div>
       >   <main>",
           "description": "Expected server HTML to contain a matching <main> in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Mismatch>
       > <div>
       >   <main>",
           "description": "Expected server HTML to contain a matching <main> in <div>.",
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
         "componentStack": "<Mismatch>
         <div className="parent">
       +   <main className="only">",
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (5:20) @ Mismatch
       > 5 |       {isClient && <main className="only" />}
           |                    ^",
         "stack": [
           "main <anonymous>",
           "Mismatch index.js (5:20)",
         ],
       }
      `
      )
    }
  })

  test('should show correct hydration error when client renders an extra text node', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            const isClient = typeof window !== 'undefined'
            export default function Mismatch() {
              return (
                <div className="parent">
                  <header className="1" />
                  {isClient && "second"}
                  <footer className="3" />
                </div>
              );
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
       > <div>
       >   "second"",
           "description": "Expected server HTML to contain a matching text node for "second" in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<div>
       > <div>
       >   "second"",
           "description": "Expected server HTML to contain a matching text node for "second" in <div>.",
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
         "componentStack": "<Mismatch>
         <div className="parent">
           <header>
       +   second
       -   <footer className="3">",
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (4:5) @ Mismatch
       > 4 |     <div className="parent">
           |     ^",
         "stack": [
           "div <anonymous>",
           "Mismatch index.js (4:5)",
         ],
       }
      `
      )
    }
  })

  test('should show correct hydration error when server renders an extra element', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            const isClient = typeof window !== 'undefined'
            export default function Mismatch() {
              return (
                <div className="parent">
                  {!isClient && <main className="only" />}
                </div>
              );
            }
          `,
        ],
      ])
    )

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<Mismatch>
       > <div>",
           "description": "Did not expect server HTML to contain a <main> in <div>.",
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
         "componentStack": "<Mismatch>
         <div className="parent">
       -   <main className="only">",
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (4:5) @ Mismatch
       > 4 |     <div className="parent">
           |     ^",
         "stack": [
           "div <anonymous>",
           "Mismatch index.js (4:5)",
         ],
       }
      `
      )
    }
  })

  test('should show correct hydration error when server renders an extra text node', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            const isClient = typeof window !== 'undefined'
            export default function Mismatch() {
              return <div className="parent">{!isClient && "only"}</div>;
            }
          `,
        ],
      ])
    )

    if (isReact18) {
      await expectRedbox(
        browser,
        `
       [
         {
           "componentStack": "<div>
       > <div>
       >   "only"",
           "description": "Did not expect server HTML to contain the text node "only" in <div>.",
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
         "componentStack": "<Mismatch>
         <div className="parent">
       -   only",
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (3:10) @ Mismatch
       > 3 |   return <div className="parent">{!isClient && "only"}</div>;
           |          ^",
         "stack": [
           "div <anonymous>",
           "Mismatch index.js (3:10)",
         ],
       }
      `
      )
    }
  })

  test('should show correct hydration error when client renders an extra node inside Suspense content', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            import React from "react"
            const isClient = typeof window !== 'undefined'
            export default function Mismatch() {
              return (
                <div className="parent">
                  <React.Suspense fallback={<p>Loading...</p>}>
                    <header className="1" />
                    {isClient && <main className="second" />}
                    <footer className="3" />
                  </React.Suspense>
                </div>
              );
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
           "componentStack": "<Mismatch>
       > <div>
       >     <main>",
           "description": "Expected server HTML to contain a matching <main> in <div>.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         },
         {
           "componentStack": "<Mismatch>
       > <div>
       >     <main>",
           "description": "Expected server HTML to contain a matching <main> in <div>.",
           "environmentLabel": null,
           "label": "Recoverable Error",
           "source": null,
           "stack": [],
         },
         {
           "description": "There was an error while hydrating this Suspense boundary. Switched to client rendering.",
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
         "componentStack": "<Suspense fallback={<p>}>
         <header>
       + <main className="second">
       - <footer className="3">",
         "description": "Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Component used:",
         "environmentLabel": null,
         "label": "Recoverable Error",
         "source": "index.js (8:22) @ Mismatch
       >  8 |         {isClient && <main className="second" />}
            |                      ^",
         "stack": [
           "main <anonymous>",
           "Mismatch index.js (8:22)",
         ],
       }
      `
      )
    }
  })

  test('should not show a hydration error when using `useId` in a client component', async ({
    browser,
  }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'index.js',
          outdent`
            import { useId } from "react"

            export default function Page() {
              let id = useId();
              return (
                <div className="parent" data-id={id}>
                  Hello World
                </div>
              );
            }
          `,
        ],
      ]),
      '/',
      { recordLogs: true }
    )
    const logs = await browserLogs(browser)
    const errors = logs
      .filter((x) => x.source === 'error')
      .map((x) => x.message)
      .join('\n')

    expect(errors).not.toContain('Warning: Prop `%s` did not match. Server: %s Client: %s')
  })
})
