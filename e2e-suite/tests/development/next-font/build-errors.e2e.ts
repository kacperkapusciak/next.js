// Ported from test/development/next-font/build-errors.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../support/overlay.ts'

test.describe(
  'next/font build-errors',
  { skip: 'TODO: The error overlay is not closed when restoring the working code.' },
  () => {
    const next = createNextApp({
      source: 'test/development/next-font/build-errors.test.ts',
      setup: { files: fileRef('build-errors') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show a next/font error when input is wrong', async ({ browser }) => {
      await openPage(browser, next, '/')
      const content = await next.call<string>('readFile', 'app/page.js')

      await next.patchFile(
        'app/page.js',
        `
import localFont from 'next/font/local'

const font = localFont()

export default function Page() {
  return <p className={font.className}>Hello world!</p>
}
`
      )

      await overlay(browser).waitForRedbox()
      await expectInlineSnapshot(
        await overlay(browser).getRedboxSource(),
        `
      "app/page.js
      \`next/font\` error:
      Missing required \`src\` property"
    `
      )

      await next.patchFile('app/page.js', content)
      await overlay(browser).waitForNoRedbox()
    })

    test("should show a module not found error if local font file can' be resolved", async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      const content = await next.call<string>('readFile', 'app/page.js')

      await next.patchFile(
        'app/page.js',
        `
import localFont from 'next/font/local'

const font = localFont({ src: './boom.woff2'})

export default function Page() {
  return <p className={font.className}>Hello world!</p>
}
`
      )

      await overlay(browser).waitForRedbox()
      const sourceLines = (await overlay(browser).getRedboxSource())!.split('\n')

      // Should display the file name correctly
      expect(sourceLines[0]).toEqual('app/page.js')
      // Should be module not found error
      expect(sourceLines[1]).toEqual("Module not found: Can't resolve './boom.woff2'")

      await next.patchFile('app/page.js', content)
      await overlay(browser).waitForNoRedbox()
    })
  }
)
