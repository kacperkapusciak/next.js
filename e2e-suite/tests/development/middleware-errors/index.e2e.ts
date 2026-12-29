// Ported from test/development/middleware-errors/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox, overlay } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('middleware - development errors', () => {
  const next = createNextApp({
    source: 'test/development/middleware-errors/index.test.ts',
    setup: { patchFileDelay: 500 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = async () => stripAnsi(await next.get<string>('cliOutput'))

  test.beforeEach(async () => {
    await next.call('stop')
  })

  test.describe('when middleware throws synchronously', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      export default function () {
        throw new Error('boom')
      }`
      )

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')

      await expect.poll(cliOutput, { timeout: 3_000 }).toContain('boom')
      expect(await cliOutput()).toContain(
        isTurbopack
          ? '\n⨯ Error: boom' +
              // TODO(veil): Sourcemap to original name i.e. "default"
              '\n    at __TURBOPACK__default__export__ (middleware.js:3:15)' +
              '\n  1 |'
          : isRspack
            ? '\n⨯ Error: boom' +
              '\n    at __rspack_default_export (middleware.js:3:15)' +
              '\n  1 |'
            : '\n⨯ Error: boom' + '\n    at default (middleware.js:3:15)' + '\n  1 |'
      )
      expect(await cliOutput()).toContain(
        '' + "\n> 3 |         throw new Error('boom')" + '\n    |               ^'
      )
    })

    test('renders the error correctly and recovers', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "boom",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:15) @ {default export}
         > 3 |         throw new Error('boom')
             |               ^",
           "stack": [
             "{default export} middleware.js (3:15)",
           ],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "boom",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:15) @ __rspack_default_export
         > 3 |         throw new Error('boom')
             |               ^",
           "stack": [
             "__rspack_default_export middleware.js (3:15)",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "boom",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:15) @ default
         > 3 |         throw new Error('boom')
             |               ^",
           "stack": [
             "default middleware.js (3:15)",
           ],
         }
        `
        )
      }

      await next.patchFile('middleware.js', `export default function () {}`)

      await overlay(browser).waitForNoRedbox()
    })
  })

  test.describe('when middleware contains an unhandled rejection', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      import { NextResponse } from 'next/server'
      async function throwError() {
        throw new Error('async boom!')
      }
      export default function () {
        throwError()
        return NextResponse.next()
      }`
      )

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')

      await expect
        .poll(cliOutput, { timeout: 3_000 })
        .toContain('unhandledRejection: Error: async boom!')
      expect(await cliOutput()).toContain(
        isTurbopack
          ? '⨯ unhandledRejection: Error: async boom!' +
              '\n    at throwError (middleware.js:4:15)' +
              // TODO(veil): Sourcemap to original name i.e. "default"
              '\n    at __TURBOPACK__default__export__ (middleware.js:7:9)' +
              "\n  2 |       import { NextResponse } from 'next/server'"
          : isRspack
            ? '\n⨯ unhandledRejection: Error: async boom!' +
              '\n    at throwError (middleware.js:4:15)' +
              '\n    at __rspack_default_export (middleware.js:7:9)' +
              "\n  2 |       import { NextResponse } from 'next/server'"
            : '\n⨯ unhandledRejection: Error: async boom!' +
              '\n    at throwError (middleware.js:4:15)' +
              '\n    at default (middleware.js:7:9)' +
              "\n  2 |       import { NextResponse } from 'next/server'"
      )
      expect(await cliOutput()).toContain(
        '' + "\n> 4 |         throw new Error('async boom!')" + '\n    |               ^'
      )
    })

    test('does not render the error', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()
      await browser.locator('#page-title').waitFor({ timeout: 5_000 })
    })
  })

  test.describe('when running invalid dynamic code with eval', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      import { NextResponse } from 'next/server'
      export default function () {
        eval('test')
        return NextResponse.next()
      }`
      )

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')

      await expect.poll(cliOutput, { timeout: 3_000 }).toContain('Dynamic Code Evaluation')
      if (isTurbopack) {
        // Locally, prefixes the "test is not defined".
        // In CI, it prefixes "Dynamic Code Evaluation".
        expect(await cliOutput()).toContain(
          // TODO(veil): Should be sourcemapped
          '\n    at __TURBOPACK__default__export__ (.next/'
        )
      }
      expect(await cliOutput()).toContain(
        isTurbopack
          ? '\n⨯ Error [ReferenceError]: test is not defined' +
              '\n    at eval (middleware.js:4:9)' +
              '\n    at <unknown> (middleware.js:4:9)' +
              // TODO(veil): Should be sourcemapped
              '\n    at __TURBOPACK__default__export__ ('
          : '\n⨯ Error [ReferenceError]: test is not defined' +
              // TODO(veil): Redundant and not clickable
              '\n    at eval (file://webpack-internal:///(middleware)/./middleware.js)' +
              '\n    at eval (middleware.js:4:9)' +
              '\n    at default (middleware.js:4:9)' +
              "\n  2 |       import { NextResponse } from 'next/server'"
      )
      expect(await cliOutput()).toContain(
        isTurbopack
          ? "\n⚠ DynamicCodeEvaluationWarning: Dynamic Code Evaluation (e. g. 'eval', 'new Function') not allowed in Edge Runtime" +
              '\nLearn More: https://nextjs.org/docs/messages/edge-dynamic-code-evaluation' +
              // TODO(veil): Should be sourcemapped
              '\n    at __TURBOPACK__default__export__ ('
          : "\n⚠ DynamicCodeEvaluationWarning: Dynamic Code Evaluation (e. g. 'eval', 'new Function') not allowed in Edge Runtime" +
              '\nLearn More: https://nextjs.org/docs/messages/edge-dynamic-code-evaluation' +
              '\n    at default (middleware.js:4:9)' +
              "\n  2 |       import { NextResponse } from 'next/server'"
      )
    })

    test('renders the error correctly and recovers', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "test is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "middleware.js (4:9) @ eval
         > 4 |         eval('test')
             |         ^",
           "stack": [
             "eval middleware.js (4:9)",
             "<unknown> middleware.js (4:9)",
             "{default export} middleware.js (3:22)",
           ],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "test is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "middleware.js (4:9) @ __rspack_default_export
         > 4 |         eval('test')
             |         ^",
           "stack": [
             "<FIXME-file-protocol>",
             "__rspack_default_export middleware.js (4:9)",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "test is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "middleware.js (4:9) @ eval
         > 4 |         eval('test')
             |         ^",
           "stack": [
             "<FIXME-file-protocol>",
             "eval middleware.js (4:9)",
             "default middleware.js (4:9)",
           ],
         }
        `
        )
      }

      const readOutput = () => next.get<string>('cliOutput')
      const lengthOfLogs = (await readOutput()).length
      await next.patchFile('middleware.js', `export default function () {}`)

      await Promise.all([
        // middleware rebuild takes a while in CI
        expect
          .poll(async () => (await readOutput()).slice(lengthOfLogs), { timeout: 10_000 })
          .toContain('GET / 200'),
        overlay(browser).waitForNoRedbox(),
      ])
    })
  })
})
