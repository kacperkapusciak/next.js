// Ported from test/development/next-font/font-loader-in-document-error.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../support/overlay.ts'

test.describe('font-loader-in-document-error', () => {
  const next = createNextApp({
    source: 'test/development/next-font/font-loader-in-document-error.test.ts',
    setup: { files: { pages: fileRef('font-loader-in-document/pages') } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('next/font inside _document', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForRedbox()
    const source = await overlay(browser).getRedboxSource()
    if (isTurbopack) {
      // TODO: Turbopack doesn't include pages/
      await expectInlineSnapshot(
        source,
        `
        "./_document.js
        Error: next/font: error:
        Cannot be used within _document.js"
      `
      )
    } else if (process.env.NEXT_RSPACK) {
      await expectInlineSnapshot(
        source,
        `
       "pages/_document.js
         × \`next/font\` error:
         │ Cannot be used within pages/_document.js."
      `
      )
    } else {
      await expectInlineSnapshot(
        source,
        `
              "pages/_document.js
              \`next/font\` error:
              Cannot be used within pages/_document.js."
          `
      )
    }
  })
})
