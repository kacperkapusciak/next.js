// Ported from test/development/acceptance/error-recovery-overlay.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox, overlay } from '../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18
const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('pages/ error recovery', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/error-recovery-overlay.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // https://github.com/pmmmwh/react-refresh-webpack-plugin/pull/3#issuecomment-554144016
  test('stuck error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    // We start here.
    await session.patch(
      'index.js',
      outdent`
        import * as React from 'react';

        function FunctionDefault() {
          return <h1>Default Export Function</h1>;
        }

        export default FunctionDefault;
      `
    )

    // We add a new file. Let's call it Foo.js.
    await session.write(
      'Foo.js',
      outdent`
        // intentionally skips export
        export default function Foo() {
          return React.createElement('h1', null, 'Foo');
        }
      `
    )

    // We edit our first file to use it.
    await session.patch(
      'index.js',
      outdent`
        import * as React from 'react';
        import Foo from './Foo';
        function FunctionDefault() {
          return <Foo />;
        }
        export default FunctionDefault;
      `
    )

    if (isReact18 && (isRspack || isTurbopack)) {
      await expectRedbox(
        browser,
        `
       [
         {
           "description": "React is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "Foo.js (3:3) @ Foo
       > 3 |   return React.createElement('h1', null, 'Foo');
           |   ^",
           "stack": [
             "Foo Foo.js (3:3)",
           ],
         },
         {
           "description": "React is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "Foo.js (3:3) @ Foo
       > 3 |   return React.createElement('h1', null, 'Foo');
           |   ^",
           "stack": [
             "Foo Foo.js (3:3)",
           ],
         },
       ]
      `
      )
    } else {
      if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "React is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "Foo.js (3:3) @ Foo
         > 3 |   return React.createElement('h1', null, 'Foo');
             |   ^",
           "stack": [
             "Foo Foo.js (3:3)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "React is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "Foo.js (3:3) @ Foo
         > 3 |   return React.createElement('h1', null, 'Foo');
             |   ^",
           "stack": [
             "Foo Foo.js (3:3)",
           ],
         }
        `
        )
      }
    }

    // Let's add that to Foo.
    await session.patch(
      'Foo.js',
      outdent`
        import * as React from 'react';
        export default function Foo() {
          return React.createElement('h1', null, 'Foo');
        }
      `
    )

    // Expected: this fixes the problem
    await session.waitForNoRedbox()
  })

  // https://github.com/pmmmwh/react-refresh-webpack-plugin/pull/3#issuecomment-554150098
  test('syntax > runtime error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    // Start here.
    await session.patch(
      'index.js',
      outdent`
        import * as React from 'react';

        export default function FunctionNamed() {
          return <div />
        }
      `
    )
    // TODO: this acts weird without above step
    // Leave enough time to snapshot the first error before the interval repeats.
    await session.patch(
      'index.js',
      outdent`
        import * as React from 'react';
        let i = 0
        setInterval(() => {
          i++
          throw Error('no ' + i)
        }, 3000)
        export default function FunctionNamed() {
          return <div />
        }
      `
    )

    if (isRspack) {
      await expectRedbox(
        browser,
        `
            {
              "description": "no 1",
              "environmentLabel": null,
              "label": "Runtime Error",
              "source": "index.js (5:9) @ eval
            > 5 |   throw Error('no ' + i)
                |         ^",
              "stack": [
                "eval index.js (5:9)",
              ],
            }
          `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "no 1",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "index.js (5:9) @ eval
       > 5 |   throw Error('no ' + i)
           |         ^",
         "stack": [
           "eval index.js (5:9)",
         ],
       }
      `
      )
    }

    // Make a syntax error.
    await session.patch(
      'index.js',
      outdent`
        import * as React from 'react';
        let i = 0
        setInterval(() => {
          i++
          throw Error('no ' + i)
        }, 3000)
        export default function FunctionNamed() {`
    )

    await new Promise((resolve) => setTimeout(resolve, 1000))

    if (isTurbopack) {
      // TODO: Remove this branching once import traces are implemented in Turbopack

      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js (7:42)
       Error: Expected '}', got '<eof>'
       > 7 | export default function FunctionNamed() {
           |                                          ^",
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
         "source": "./index.js
         ╰─▶   × Error:   x Expected '}', got '<eof>'
               │    ,-[7:1]
               │  4 |   i++
               │  5 |   throw Error('no ' + i)
               │  6 | }, 3000)
               │  7 | export default function FunctionNamed() {
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error
       Import trace for requested module:
       ./index.js
       ./pages/index.js",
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
         "description": "  x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
       Error:   x Expected '}', got '<eof>'
          ,-[7:1]
        4 |   i++
        5 |   throw Error('no ' + i)
        6 | }, 3000)
        7 | export default function FunctionNamed() {
          \`----
       Caused by:
           Syntax Error
       Import trace for requested module:
       ./index.js
       ./pages/index.js",
         "stack": [],
       }
      `
      )
    }

    // Test that runtime error does not take over:
    await new Promise((resolve) => setTimeout(resolve, 3500))

    if (isTurbopack) {
      // TODO: Remove this branching once import traces are implemented in Turbopack
      await expectRedbox(
        browser,
        `
       {
         "description": "Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js (7:42)
       Error: Expected '}', got '<eof>'
       > 7 | export default function FunctionNamed() {
           |                                          ^",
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
         "source": "./index.js
         ╰─▶   × Error:   x Expected '}', got '<eof>'
               │    ,-[7:1]
               │  4 |   i++
               │  5 |   throw Error('no ' + i)
               │  6 | }, 3000)
               │  7 | export default function FunctionNamed() {
               │    \`----
               │
               │
               │ Caused by:
               │     Syntax Error
       Import trace for requested module:
       ./index.js
       ./pages/index.js",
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
         "description": "  x Expected '}', got '<eof>'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./index.js
       Error:   x Expected '}', got '<eof>'
          ,-[7:1]
        4 |   i++
        5 |   throw Error('no ' + i)
        6 | }, 3000)
        7 | export default function FunctionNamed() {
          \`----
       Caused by:
           Syntax Error
       Import trace for requested module:
       ./index.js
       ./pages/index.js",
         "stack": [],
       }
      `,
        { next }
      )
    }
  })
})
