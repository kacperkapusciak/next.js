// Ported from test/development/app-dir/ssr-in-rsc/ssr-in-rsc-node.test.ts
import { test } from '@e2e-dev/web'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import { isReact18, setupSsrInRsc } from './ssr-in-rsc.util.ts'

const isRspack = process.env.NEXT_RSPACK !== undefined

test.describe('react-dom/server in React Server environment', () => {
  const next = setupSsrInRsc('test/development/app-dir/ssr-in-rsc/ssr-in-rsc-node.test.ts')

  test('explicit react-dom/server.node usage in app code', async ({ browser }) => {
    await openPage(browser, next, '/exports/app-code/react-dom-server-node-explicit')

    await overlay(browser).waitForRedbox()
    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }
    if (isTurbopack) {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
            "source": "app/exports/app-code/react-dom-server-node-explicit/page.js (1:1) @ module evaluation

          > 1 | import * as ReactDOMServerNode from 'react-dom/server.node'
              | ^
            2 | // Fine to drop once React is on ESM
            3 | import ReactDOMServerNodeDefault from 'react-dom/server.node'
            4 |",
          }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
         {
           "description": "react-dom/server is not supported in React Server Components.",
           "source": "app/exports/app-code/react-dom-server-node-explicit/page.js (1:1) @ module evaluation

         > 1 | import * as ReactDOMServerNode from 'react-dom/server.node'
             | ^
           2 | // Fine to drop once React is on ESM
           3 | import ReactDOMServerNodeDefault from 'react-dom/server.node'
           4 |",
         }
        `
        )
      }
    } else {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
            "source": null,
          }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "react-dom/server is not supported in React Server Components.",
            "source": null,
          }
        `
        )
      }
    }
  })

  test('implicit react-dom/server.node usage in app code', async ({ browser }) => {
    await openPage(browser, next, '/exports/app-code/react-dom-server-node-implicit')

    await overlay(browser).waitForRedbox()
    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }
    if (isTurbopack) {
      await expectInlineSnapshot(
        redbox,
        `
       {
         "description": "You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "source": "./app/exports/app-code/react-dom-server-node-implicit/page.js (3:1)
       Error: You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering
         1 | import * as ReactDOMServerNode from 'react-dom/server'
         2 | // Fine to drop once React is on ESM
       > 3 | import ReactDOMServerNodeDefault from 'react-dom/server'
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
         4 |
         5 | export const runtime = 'nodejs'
         6 |

       Ecmascript file had an error",
       }
      `
      )
    } else if (isRspack) {
      await expectInlineSnapshot(
        redbox,
        `
       {
         "description": "  ╰─▶   × Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "source": "./app/exports/app-code/react-dom-server-node-implicit/page.js
         ╰─▶   × Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
               │    ,-[1:1]
               │  1 | import * as ReactDOMServerNode from 'react-dom/server'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  2 | // Fine to drop once React is on ESM
               │  3 | import ReactDOMServerNodeDefault from 'react-dom/server'
               │    \`----
               │   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
               │    ,-[3:1]
               │  1 | import * as ReactDOMServerNode from 'react-dom/server'
               │  2 | // Fine to drop once React is on ESM
               │  3 | import ReactDOMServerNodeDefault from 'react-dom/server'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  4 |
               │  5 | export const runtime = 'nodejs'
               │    \`----
               │",
       }
      `
      )
    } else {
      await expectInlineSnapshot(
        redbox,
        `
       {
         "description": "  x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "source": "./app/exports/app-code/react-dom-server-node-implicit/page.js
       Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
          ,-[1:1]
        1 | import * as ReactDOMServerNode from 'react-dom/server'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        2 | // Fine to drop once React is on ESM
        3 | import ReactDOMServerNodeDefault from 'react-dom/server'
          \`----
         x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
          ,-[3:1]
        1 | import * as ReactDOMServerNode from 'react-dom/server'
        2 | // Fine to drop once React is on ESM
        3 | import ReactDOMServerNodeDefault from 'react-dom/server'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        4 | 
        5 | export const runtime = 'nodejs'
          \`----",
       }
      `
      )
    }
  })

  test('explicit react-dom/server.node usage in library code', async ({ browser }) => {
    await openPage(browser, next, '/exports/library-code/react-dom-server-node-explicit')

    await overlay(browser).waitForRedbox()
    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }
    if (isTurbopack) {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
         {
           "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
           "source": "internal-pkg/server.node.js (1:1) @ module evaluation

         > 1 | import * as ReactDOMServerEdge from 'react-dom/server.node'
             | ^
           2 | // Fine to drop once React is on ESM
           3 | import ReactDOMServerEdgeDefault from 'react-dom/server.node'
           4 |",
         }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
         {
           "description": "react-dom/server is not supported in React Server Components.",
           "source": "internal-pkg/server.node.js (1:1) @ module evaluation

         > 1 | import * as ReactDOMServerEdge from 'react-dom/server.node'
             | ^
           2 | // Fine to drop once React is on ESM
           3 | import ReactDOMServerEdgeDefault from 'react-dom/server.node'
           4 |",
         }
        `
        )
      }
    } else {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
            "source": null,
          }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "react-dom/server is not supported in React Server Components.",
            "source": null,
          }
        `
        )
      }
    }
  })

  test('implicit react-dom/server.node usage in library code', async ({ browser }) => {
    await openPage(browser, next, '/exports/library-code/react-dom-server-node-implicit')

    await overlay(browser).waitForRedbox()
    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }

    if (isTurbopack) {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
            "source": "internal-pkg/server.node.js (1:1) @ module evaluation

          > 1 | import * as ReactDOMServerEdge from 'react-dom/server.node'
              | ^
            2 | // Fine to drop once React is on ESM
            3 | import ReactDOMServerEdgeDefault from 'react-dom/server.node'
            4 |",
          }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
         {
           "description": "react-dom/server is not supported in React Server Components.",
           "source": "internal-pkg/server.node.js (1:1) @ module evaluation

         > 1 | import * as ReactDOMServerEdge from 'react-dom/server.node'
             | ^
           2 | // Fine to drop once React is on ESM
           3 | import ReactDOMServerEdgeDefault from 'react-dom/server.node'
           4 |",
         }
        `
        )
      }
    } else {
      if (isReact18) {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "Cannot read properties of undefined (reading 'ReactCurrentDispatcher')",
            "source": null,
          }
        `
        )
      } else {
        await expectInlineSnapshot(
          redbox,
          `
          {
            "description": "react-dom/server is not supported in React Server Components.",
            "source": null,
          }
        `
        )
      }
    }
  })
})
