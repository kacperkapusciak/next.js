// Ported from test/development/app-dir/ssr-in-rsc/ssr-in-rsc.test.ts
import { test } from '@e2e-dev/web'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'
import { isReact18, setupSsrInRsc } from './ssr-in-rsc.util.ts'

test.describe('react-dom/server in React Server environment', () => {
  const next = setupSsrInRsc('test/development/app-dir/ssr-in-rsc/ssr-in-rsc.test.ts')

  test('explicit react-dom/server.browser usage in app code', async ({ browser }) => {
    await openPage(browser, next, '/exports/app-code/react-dom-server-browser-explicit')

    await overlay(browser).waitForNoRedbox()
    await expectInlineSnapshot(
      await elementText(browser, 'main'),
      `
      "{
        "default": [
          "renderToReadableStream",
          "renderToStaticMarkup",
          "renderToString",
          "resume",
          "version"
        ],
        "named": [
          "default",
          "renderToReadableStream",
          "renderToStaticMarkup",
          "renderToString",
          "resume",
          "version"
        ]
      }"
    `
    )

    const redbox = {
      description: await overlay(browser).getRedboxDescription(),
      source: await overlay(browser).getRedboxSource(),
    }
    await expectInlineSnapshot(
      redbox,
      `
      {
        "description": null,
        "source": null,
      }
    `
    )
  })

  test('explicit react-dom/server.browser usage in library code', async ({ browser }) => {
    await openPage(browser, next, '/exports/library-code/react-dom-server-browser-explicit')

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
