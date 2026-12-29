// Ported from test/development/app-dir/ssr-in-rsc/ssr-in-rsc-edge.test.ts
import { test } from '@e2e-dev/web'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox, overlay } from '../../../../support/overlay.ts'
import { elementText } from '../element.util.ts'
import { setupSsrInRsc } from './ssr-in-rsc.util.ts'

const isRspack = process.env.NEXT_RSPACK !== undefined

test.describe('react-dom/server in React Server environment', () => {
  const next = setupSsrInRsc('test/development/app-dir/ssr-in-rsc/ssr-in-rsc-edge.test.ts')

  test('explicit react-dom/server.edge usage in app code', async ({ browser }) => {
    await openPage(browser, next, '/exports/app-code/react-dom-server-edge-explicit')

    await overlay(browser).waitForNoRedbox()
    if (isTurbopack) {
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
    } else {
      await expectInlineSnapshot(
        await elementText(browser, 'main'),
        `
       "{
         "default": [
           "renderToPipeableStream",
           "renderToReadableStream",
           "renderToStaticMarkup",
           "renderToString",
           "resume",
           "resumeToPipeableStream",
           "version"
         ],
         "named": [
           "default",
           "renderToPipeableStream",
           "renderToReadableStream",
           "renderToStaticMarkup",
           "renderToString",
           "resume",
           "resumeToPipeableStream",
           "version"
         ]
       }"
      `
      )
    }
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

  test('implicit react-dom/server.edge usage in app code', async ({ browser }) => {
    await openPage(browser, next, '/exports/app-code/react-dom-server-edge-implicit')

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/exports/app-code/react-dom-server-edge-implicit/page.js (3:1)
       Error: You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
           Learn more: https://nextjs.org/docs/app/building-your-application/rendering
       > 3 | import ReactDOMServerEdgeDefault from 'react-dom/server'
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  ╰─▶   × Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "<FIXME-nextjs-internal-source>
         ╰─▶   × Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
               │    ,-[1:1]
               │  1 | import * as ReactDOMServerEdge from 'react-dom/server'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  2 | // Fine to drop once React is on ESM
               │  3 | import ReactDOMServerEdgeDefault from 'react-dom/server'
               │    \`----
               │   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
               │   | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
               │    ,-[3:1]
               │  1 | import * as ReactDOMServerEdge from 'react-dom/server'
               │  2 | // Fine to drop once React is on ESM
               │  3 | import ReactDOMServerEdgeDefault from 'react-dom/server'
               │    : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
               │  4 |
               │  5 | export const runtime = 'edge'
               │    \`----
               │",
         "stack": [],
       }
      `
      )
    } else {
      // FIXME: the source map of source file path is not correct
      // Expected: `./app/exports/app-code/react-dom-server-edge-implicit/page.js`
      // Observed: `./node_modules/.pnpm/next@file+..+next-repo.../page.js?__next_edge_ssr_entry__
      await expectRedbox(
        browser,
        `
       {
         "description": "  x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "<FIXME-nextjs-internal-source>
       Error:   x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
          ,-[1:1]
        1 | import * as ReactDOMServerEdge from 'react-dom/server'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        2 | // Fine to drop once React is on ESM
        3 | import ReactDOMServerEdgeDefault from 'react-dom/server'
          \`----
         x You're importing a component that imports react-dom/server. To fix it, render or return the content directly as a Server Component instead for perf and security.
         | Learn more: https://nextjs.org/docs/app/building-your-application/rendering
          ,-[3:1]
        1 | import * as ReactDOMServerEdge from 'react-dom/server'
        2 | // Fine to drop once React is on ESM
        3 | import ReactDOMServerEdgeDefault from 'react-dom/server'
          : ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
        4 |
        5 | export const runtime = 'edge'
          \`----",
         "stack": [],
       }
      `
      )
    }
  })

  test('explicit react-dom/server.edge usage in library code', async ({ browser }) => {
    await openPage(browser, next, '/exports/library-code/react-dom-server-edge-explicit')

    await overlay(browser).waitForNoRedbox()
    if (isTurbopack) {
      await expectInlineSnapshot(
        await elementText(browser, 'main'),
        `
        "{
          "default": {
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
          }
        }"
      `
      )
    } else {
      await expectInlineSnapshot(
        await elementText(browser, 'main'),
        `
       "{
         "default": {
           "default": [
             "renderToPipeableStream",
             "renderToReadableStream",
             "renderToStaticMarkup",
             "renderToString",
             "resume",
             "resumeToPipeableStream",
             "version"
           ],
           "named": [
             "default",
             "renderToPipeableStream",
             "renderToReadableStream",
             "renderToStaticMarkup",
             "renderToString",
             "resume",
             "resumeToPipeableStream",
             "version"
           ]
         }
       }"
      `
      )
    }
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

  test('implicit react-dom/server.edge usage in library code', async ({ browser }) => {
    await openPage(browser, next, '/exports/library-code/react-dom-server-edge-implicit')

    await overlay(browser).waitForNoRedbox()
    await expectInlineSnapshot(
      await elementText(browser, 'main'),
      `
      "{
        "default": {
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
        }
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
})
