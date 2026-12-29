// Ported from test/development/acceptance-app/editor-links.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

async function clickSourceFile(browser: Browser) {
  const sourceFile = browser.locator('[data-with-open-in-editor-link-source-file]').first()
  await sourceFile.waitFor({ timeout: 10_000 })
  await sourceFile.click({ timeout: 5_000 })
}

async function clickImportTraceFiles(browser: Browser) {
  const editorButtons = browser.locator('[data-with-open-in-editor-link-import-trace] button')
  await editorButtons.first().waitFor({ timeout: 10_000 })
  for (const editorButton of await editorButtons.all()) {
    await editorButton.click()
  }
}

test.describe('Error overlay - editor links', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/editor-links.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be possible to open source file on build error', async ({ browser }) => {
    let editorRequestsCount = 0
    await using sandbox = await createSandbox(
      browser,
      next,
      new Map([
        [
          'app/page.js',
          outdent`
            import Component from '../index'
            export default function Page() {
              return <Component />
            }
            `,
        ],
      ]),
      undefined,
      {
        beforePageLoad(page) {
          page.route('**/__nextjs_launch-editor**', (route) => {
            editorRequestsCount += 1
            route.fulfill()
          })
        },
      }
    )
    const { session } = sandbox
    await session.patch(
      'index.js',
      outdent`
        import { useState } from 'react'
        export default () => 'hello world'
      `
    )

    // Ensure the Next Logo is not loading. This is to assert that the build did stop.
    await expect
      .poll(
        () =>
          browser.evaluate(() => {
            return Boolean(
              [...document.querySelectorAll('nextjs-portal')].find((p) => {
                const badge = p.shadowRoot!.querySelector('[data-next-badge]')
                // Check if badge exists and is not showing any loading status
                return (
                  badge &&
                  (badge.getAttribute('data-status') === 'none' ||
                    !badge.getAttribute('data-status'))
                )
              })
            )
          }),
        { timeout: 3_000 }
      )
      .toBe(true)

    await session.waitForRedbox()
    await clickSourceFile(browser)
    await expect.poll(() => String(editorRequestsCount), { timeout: 30_000 }).toMatch(/1/)
  })
  test.describe(
    'opening links in import traces',
    { skip: isTurbopack && 'skipped with Turbopack in the source' },
    () => {
      test('should be possible to open import trace files on RSC parse error', async ({
        browser,
      }) => {
        let editorRequestsCount = 0
        await using sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'app/page.js',
              outdent`
            import Component from '../index'
            export default function Page() {
              return <Component />
            }
          `,
            ],
            ['mod1.js', "import './mod2.js'"],
            ['mod2.js', '{{{{{'],
          ]),
          undefined,
          {
            beforePageLoad(page) {
              page.route('**/__nextjs_launch-editor**', (route) => {
                editorRequestsCount += 1
                route.fulfill()
              })
            },
          }
        )
        const { session } = sandbox
        await session.patch(
          'index.js',
          outdent`
        import './mod1' 
        export default () => 'hello world'
      `
        )

        await session.waitForRedbox()
        await clickImportTraceFiles(browser)
        await expect.poll(() => String(editorRequestsCount), { timeout: 30_000 }).toMatch(/4/)
      })

      test('should be possible to open import trace files on module not found error', async ({
        browser,
      }) => {
        let editorRequestsCount = 0
        await using sandbox = await createSandbox(
          browser,
          next,
          new Map([
            [
              'app/page.js',
              outdent`
            import Component from '../index'
            export default function Page() {
              return <Component />
            }
          `,
            ],
            ['mod1.js', "import './mod2.js'"],
            ['mod2.js', 'import "boom"'],
          ]),
          undefined,
          {
            beforePageLoad(page) {
              page.route('**/__nextjs_launch-editor**', (route) => {
                editorRequestsCount += 1
                route.fulfill()
              })
            },
          }
        )
        const { session } = sandbox
        await session.patch(
          'index.js',
          outdent`
        import './mod1' 
        export default () => 'hello world'
      `
        )

        await session.waitForRedbox()
        await clickImportTraceFiles(browser)
        await expect
          .poll(() => String(editorRequestsCount), { timeout: 30_000 })
          .toMatch(isRspack ? /4/ : /3/)
      })
    }
  )
})
