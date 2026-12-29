// Ported from test/development/middleware-errors/module-loading.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox, overlay } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('middleware - development errors', () => {
  const next = createNextApp({
    source: 'test/development/middleware-errors/module-loading.test.ts',
    setup: { patchFileDelay: 500 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = async () => stripAnsi(await next.get<string>('cliOutput'))

  test.beforeEach(async () => {
    await next.call('stop')
  })

  test.describe('when throwing while loading the module', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      import { NextResponse } from 'next/server'
      throw new Error('booooom!')
      export default function () {
        return NextResponse.next()
      }`
      )
      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')

      await expect.poll(cliOutput, { timeout: 3_000 }).toContain(`Error: booooom!`)
      expect(await cliOutput()).toContain(
        isTurbopack
          ? '\n⨯ Error: booooom!' +
              // TODO(veil): Should be sourcemapped
              '\n    at module evaluation (middleware.js:3:13)'
          : isRspack
            ? '\n⨯ Error: booooom!' +
              '\n    at eval (middleware.js:3:13)' +
              `\n    at (middleware)/./middleware.js (${next.distDir}/server/middleware.js:14:1)` +
              '\n    at __webpack_require__ '
            : '\n⨯ Error: booooom!' +
              // TODO: Should be anonymous method without a method name
              '\n    at eval (middleware.js:3:13)' +
              // TODO: Should be ignore-listed
              `\n    at (middleware)/./middleware.js (${next.distDir}/server/middleware.js:18:1)` +
              '\n    at __webpack_require__ '
      )
    })

    test('renders the error correctly and recovers', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "booooom!",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:13) @ module evaluation
         > 3 |       throw new Error('booooom!')
             |             ^",
           "stack": [
             "module evaluation middleware.js (3:13)",
           ],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "booooom!",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:13) @ eval
         > 3 |       throw new Error('booooom!')
             |             ^",
           "stack": [
             "eval middleware.js (3:13)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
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
           "description": "booooom!",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "middleware.js (3:13) @ eval
         > 3 |       throw new Error('booooom!')
             |             ^",
           "stack": [
             "eval middleware.js (3:13)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      }

      await next.patchFile('middleware.js', `export default function () {}`)

      await overlay(browser).waitForNoRedbox()
    })
  })

  test.describe('when there is an unhandled rejection while loading the module', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      import { NextResponse } from 'next/server'
      (async function(){
        throw new Error('you shall see me')
      })()

      export default function () {
        return NextResponse.next()
      }`
      )

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')
      await expect
        .poll(cliOutput, { timeout: 30_000 })
        .toMatch(new RegExp(`unhandledRejection: Error: you shall see me`, 'm'))
      // expect(output).not.toContain(
      //   'webpack-internal:///(middleware)/./middleware.js'
      // )
    })

    test('does not render the error', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()
      await browser.locator('#page-title').waitFor({ timeout: 5_000 })
    })
  })

  test.describe('when there is an unhandled rejection while loading a dependency', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        `
      import { NextResponse } from 'next/server'
      import './lib/unhandled'

      export default function () {
        return NextResponse.next()
      }`
      )

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')
      const output = await cliOutput()
      await expect
        .poll(cliOutput, { timeout: 30_000 })
        .toMatch(
          new RegExp(` uncaughtException: Error: This file asynchronously fails while loading`, 'm')
        )
      expect(output).not.toContain('webpack-internal:///(middleware)/./middleware.js')
    })

    test('does not render the error', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForNoRedbox()
      await browser.locator('#page-title').waitFor({ timeout: 5_000 })
    })
  })
})
