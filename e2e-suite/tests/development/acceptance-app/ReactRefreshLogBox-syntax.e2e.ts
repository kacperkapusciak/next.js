// Ported from test/development/acceptance-app/ReactRefreshLogBox-syntax.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('ReactRefreshLogBox app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshLogBox-syntax.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
      patchFileDelay: 1000,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: investigate why this fails when running outside of the Next.js
  // monorepo e.g. fails when using pnpm create next-app
  // https://github.com/vercel/next.js/pull/23203
  // The source checks for a redbox without a snapshot.
  test(
    'internal package errors',
    { skip: 'TODO: fails when running outside of the Next.js monorepo' },
    async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next)
      const { session } = sandbox

      // Make a react build-time error.
      await session.patch(
        'index.js',
        outdent`
        export default function FunctionNamed() {
          return <div>{{}}</div>
        }
      `
      )

      await expectRedbox(browser, '')
    }
  )

  test('unterminated JSX', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'index.js',
      outdent`
        export default () => {
          return (
            <div>
              <p>lol</p>
            </div>
          )
        }
      `
    )

    await session.waitForNoRedbox()

    await session.patch(
      'index.js',
      outdent`
        export default () => {
          return (
            <div>
              <p>lol</p>
            div
          )
        }
      `
    )

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js (7:1)
       Error: Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
       > 7 | }
           | ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
         ╰─▶   × Error:   x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
               │    ,-[7:1]
               │  4 |       <p>lol</p>
               │  5 |     div
               │  6 |   )
               │  7 | }
               │    : ^
               │    \`----
               │   x Expected '</', got '<eof>'
               │    ,-[7:1]
               │  4 |       <p>lol</p>
               │  5 |     div
               │  6 |   )
               │  7 | }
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
         "description": "  x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
       Error:   x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
          ,-[7:1]
        4 |       <p>lol</p>
        5 |     div
        6 |   )
        7 | }
          : ^
          \`----
         x Expected '</', got '<eof>'
          ,-[7:1]
        4 |       <p>lol</p>
        5 |     div
        6 |   )
        7 | }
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
  })

  test('css syntax errors', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.write('index.module.css', `.button {}`)
    await session.patch(
      'index.js',
      outdent`
        import './index.module.css';
        export default () => {
          return (
            <div>
              <p>lol</p>
            </div>
          )
        }
      `
    )

    await session.waitForNoRedbox()

    await session.patch('index.module.css', `.button`)

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Parsing CSS source code failed",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css (1:8)
       Error: Parsing CSS source code failed
       > 1 | .button
           |        ^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × SyntaxError",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css
         ╰─▶   × SyntaxError
               │
               │ (1:1) <FIXME-project-root>/index.module.css Unknown word .button
               │
               │ > 1 | .button
               │     | ^
               │
       Import trace for requested module:
       ./index.module.css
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
         "description": "Syntax error: <FIXME-project-root>/index.module.css Unknown word .button",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css (1:1)
       Syntax error: <FIXME-project-root>/index.module.css Unknown word .button
       > 1 | .button
           | ^",
         "stack": [],
       }
      `,
        { next }
      )
    }

    // Checks for selectors that can't be prefixed.
    // Selector "button" is not pure (pure selectors must contain at least one local class or id)
    await session.patch('index.module.css', `button {}`)

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Transforming CSS failed",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css
       Error: Transforming CSS failed
       Selector "button" is not pure. Pure selectors must contain at least one local class or id.
       Import traces:
         Client Component Browser:
           ./index.module.css [Client Component Browser]
           ./index.js [Client Component Browser]
           ./app/page.js [Client Component Browser]
           ./app/page.js [Server Component]
         Client Component SSR:
           ./index.module.css [Client Component SSR]
           ./index.js [Client Component SSR]
           ./app/page.js [Client Component SSR]
           ./app/page.js [Server Component]",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × CssSyntaxError",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css
         ╰─▶   × CssSyntaxError
               │
               │ (1:1) Selector "button" is not pure (pure selectors must contain at least one local class or id)
               │
               │ > 1 | button {}
               │     | ^
               │
       Import trace for requested module:
       ./index.module.css
       ./index.js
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
         "description": "Syntax error: Selector "button" is not pure (pure selectors must contain at least one local class or id)",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.module.css (1:1)
       Syntax error: Selector "button" is not pure (pure selectors must contain at least one local class or id)
       > 1 | button {}
           | ^",
         "stack": [],
       }
      `
      )
    }
  })
})
