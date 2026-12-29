// Ported from test/e2e/app-dir/scss/invalid-module-document/invalid-module-document.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

// Importing module CSS in _document is allowed in Turbopack
test.describe(
  'Invalid SCSS in _document',
  { skip: isTurbopack && 'importing module CSS in _document is allowed in Turbopack' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/scss/invalid-module-document/invalid-module-document.test.ts',
      setup: {
        skipStart: !isNextDev,
        dependencies: { sass: '1.54.0' },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (!isNextDev) {
      test('should fail to build', { timeout: 240_000 }, async () => {
        expect(
          await next.call('start').then(
            () => 'started',
            () => 'failed'
          )
        ).toBe('failed')
        const cliOutput = await next.get('cliOutput')

        expect(cliOutput).toContain('Failed to compile')
        expect(cliOutput).toContain('styles.module.scss')
        expect(cliOutput).toMatch(/CSS.*cannot.*be imported within.*pages[\\/]_document\.js/)
        // Skip: Rspack loaders cannot access module issuer info for location details
        if (!isRspack) {
          expect(cliOutput).toMatch(/Location:.*pages[\\/]_document\.js/)
        }
      })
    } else {
      test('should show a build error', async ({ browser }) => {
        await openPage(browser, next, '/')

        await overlay(browser).waitForRedbox()
        const errorSource = await overlay(browser).getRedboxSource()

        if (isRspack) {
          await expectInlineSnapshot(
            errorSource,
            `
           "./styles.module.scss
             │ CSS cannot be imported within pages/_document.js. Please move global styles to pages/_app.js."
          `
          )
        } else {
          await expectInlineSnapshot(
            errorSource,
            `
           "./styles.module.scss
           CSS cannot be imported within pages/_document.js. Please move global styles to pages/_app.js.
           Location: pages/_document.js"
          `
          )
        }
      })
    }
  }
)
