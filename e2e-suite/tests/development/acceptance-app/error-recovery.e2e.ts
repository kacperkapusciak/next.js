// Ported from test/development/acceptance-app/error-recovery.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('Error recovery app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/error-recovery.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('can recover from a syntax error without losing state', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'index.js',
      outdent`
        import { useCallback, useState } from 'react'

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>{count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    await browser.locator('button').first().click({ timeout: 5_000 })
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('1')

    await session.patch('index.js', `export default () => <div/`)

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '>', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js (1:27)
       Error: Expected '>', got '<eof>'
       > 1 | export default () => <div/
           |                           ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Expected '>', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
         ╰─▶   × Error:   x Expected '>', got '<eof>'
               │    ,----
               │  1 | export default () => <div/
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error
       Import trace for requested module:
       ./index.js
       ./app/page.js",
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
         "description": "  x Expected '>', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
       Error:   x Expected '>', got '<eof>'
          ,----
        1 | export default () => <div/
          \`----
       Caused by:
           Syntax Error
       Import trace for requested module:
       ./index.js
       ./app/page.js",
         "stack": [],
       }
      `
      )
    }

    await session.patch(
      'index.js',
      outdent`
        import { useCallback, useState } from 'react'

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>Count: {count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    await session.waitForNoRedbox()

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toMatch(/Count: 1/)
  })

  test('server component can recover from syntax error', async ({ browser }) => {
    const type = 'server'
    await using sandbox = await createSandbox(browser, next, undefined, '/' + type)
    const { session } = sandbox
    // Add syntax error
    await session.patch(
      `app/${type}/page.js`,
      outdent`
          export default function Page() {
            return <p>Hello world</p>
        `
    )
    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/server/page.js (2:28)
       Error: Expected '}', got '<eof>'
       > 2 |   return <p>Hello world</p>
           |                            ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/server/page.js
         ╰─▶   × Error:   x Expected '}', got '<eof>'
               │    ,-[2:1]
               │  1 | export default function Page() {
               │  2 |   return <p>Hello world</p>
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error
       Import trace for requested module:
       ./app/server/page.js",
         "stack": [],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/server/page.js
       Error:   x Expected '}', got '<eof>'
          ,-[2:1]
        1 | export default function Page() {
        2 |   return <p>Hello world</p>
          \`----
       Caused by:
           Syntax Error
       Import trace for requested module:
       ./app/server/page.js",
         "stack": [],
       }
      `
      )
    }

    // Fix syntax error
    await session.patch(
      `app/${type}/page.js`,
      outdent`
          export default function Page() {
            return <p>Hello world 2</p>
          }
        `
    )

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('Hello world 2')
  })

  test('client component can recover from syntax error', async ({ browser }) => {
    const type = 'client'
    await using sandbox = await createSandbox(browser, next, undefined, '/' + type)
    const { session } = sandbox
    // Add syntax error
    await session.patch(
      `app/${type}/page.js`,
      outdent`
          export default function Page() {
            return <p>Hello world</p>
        `
    )

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/client/page.js (2:28)
       Error: Expected '}', got '<eof>'
       > 2 |   return <p>Hello world</p>
           |                            ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/client/page.js
         ╰─▶   × Error:   x Expected '}', got '<eof>'
               │    ,-[2:1]
               │  1 | export default function Page() {
               │  2 |   return <p>Hello world</p>
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error
       Import trace for requested module:
       ./app/client/page.js",
         "stack": [],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/client/page.js
       Error:   x Expected '}', got '<eof>'
          ,-[2:1]
        1 | export default function Page() {
        2 |   return <p>Hello world</p>
          \`----
       Caused by:
           Syntax Error
       Import trace for requested module:
       ./app/client/page.js",
         "stack": [],
       }
      `
      )
    }

    // Fix syntax error
    await session.patch(
      `app/${type}/page.js`,
      outdent`
          export default function Page() {
            return <p>Hello world 2</p>
          }
        `
    )

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('Hello world 2')
  })

  test('displays build error on initial page load', async ({ browser }) => {
    await using _sandbox = await createSandbox(browser, next, new Map([['app/page.js', '{{{']]))

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js (1:4)
       Error: Expected '}', got '<eof>'
       > 1 | {{{
           |    ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js
         ╰─▶   × Error:   x Expected '}', got '<eof>'
               │    ,----
               │  1 | {{{
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error",
         "stack": [],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "  x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/page.js
       Error:   x Expected '}', got '<eof>'
          ,----
        1 | {{{
          \`----
       Caused by:
           Syntax Error",
         "stack": [],
       }
      `
      )
    }
  })
})
