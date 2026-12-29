// Ported from test/development/acceptance-app/ReactRefreshLogBox-import-traces.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('ReactRefreshLogBox app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshLogBox-import-traces.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
      patchFileDelay: 1000,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Import trace when module not found in layout', async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,

      new Map([['app/module.js', `import "non-existing-module"`]])
    )
    const { session } = sandbox

    await session.patch(
      'app/layout.js',
      outdent`
        import "./module"

        export default function RootLayout({ children }) {
          return (
            <html>
              <head></head>
              <body>{children}</body>
            </html>
          )
        }
      `
    )

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Module not found: Can't resolve 'non-existing-module'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/module.js (1:1)
       Error: Module not found: Can't resolve 'non-existing-module'
       > 1 | import "non-existing-module"
           | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
         "stack": [],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "  × Module not found: Can't resolve 'non-existing-module' in '<FIXME-project-root>/app'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/module.js
         × Module not found: Can't resolve 'non-existing-module' in '<FIXME-project-root>/app'
          ╭────
        1 │ import "non-existing-module";
          · ─────────────────────────────
          ╰────
       Import trace for requested module:
       ./app/module.js
       ./app/layout.js",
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
         "description": "Module not found: Can't resolve 'non-existing-module'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/module.js (1:1)
       Module not found: Can't resolve 'non-existing-module'
       > 1 | import "non-existing-module"
           | ^",
         "stack": [],
       }
      `
      )
    }
  })

  test("Can't resolve @import in CSS file", async ({ browser }) => {
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        ['app/styles1.css', '@import "./styles2.css"'],
        ['app/styles2.css', '@import "./boom.css"'],
      ])
    )
    const { session } = sandbox
    await session.patch(
      'app/layout.js',
      outdent`
        import "./styles1.css"

        export default function RootLayout({ children }) {
          return (
            <html>
              <head></head>
              <body>{children}</body>
            </html>
          )
        }
      `
    )

    // Wait for patch to apply and new error to show.
    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Module not found: Can't resolve './boom.css'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/styles2.css (1:1)
       Error: Module not found: Can't resolve './boom.css'
       > 1 | @import "./boom.css"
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
         "description": "Failed to compile",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "╰─▶ × Error: RspackResolver(NotFound("./boom.css"))",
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
         "description": "Module not found: Can't resolve './boom.css'",
         "environmentLabel": null,
         "label": "Build Error",
         "source": "./app/styles2.css
       Module not found: Can't resolve './boom.css'
       https://nextjs.org/docs/messages/module-not-found
       Import trace for requested module:
       ./app/styles1.css",
         "stack": [],
       }
      `
      )
    }
  })
})
