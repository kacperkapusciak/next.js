// Ported from test/development/app-dir/special-project-paths/special-project-paths.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, fileRef, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

function setup(subDir: string) {
  const next = createNextApp({
    source: 'test/development/app-dir/special-project-paths/special-project-paths.test.ts',
    setup: { files: fileRef('fixtures'), subDir },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  return next
}

async function assertSymbolicatedSSRError(browser: Browser, next: NextApp) {
  const outputIndex = (await next.get<string>('cliOutput')).length
  await openPage(browser, next, '/ssr-throw')

  await expect(async () => {
    expect((await next.get<string>('cliOutput')).slice(outputIndex)).toContain('Error: ssr-throw')
  }).toPass({ timeout: 3_000 })

  const cliOutput = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
  expect(cliOutput).toContain(
    '⨯ Error: ssr-throw' +
      '\n    at throwError (app/ssr-throw/Thrower.js:4:9)' +
      '\n    at Thrower (app/ssr-throw/Thrower.js:8:3)'
  )

  let redboxSource: string | null = null
  await expect(async () => {
    redboxSource = await overlay(browser).getRedboxSource()
    expect(redboxSource).not.toBeNull()
  }).toPass({ timeout: 3_000 })
  expect(redboxSource).toContain('app/ssr-throw/Thrower.js (4:9) @ throwError')
  expect(redboxSource).toContain("throw new Error('ssr-throw')")
}

// Symbolication must work in project directories whose absolute path
// contains characters that need percent-encoding in URLs.
test.describe('special project paths', () => {
  test.describe('in "space dir"', () => {
    const next = setup('space dir')

    test('symbolicates thrown SSR errors', async ({ browser }) => {
      await assertSymbolicatedSSRError(browser, next)
    })
  })

  test.describe('in "ünïcode-dir"', () => {
    const next = setup('ünïcode-dir')

    test('symbolicates thrown SSR errors', async ({ browser }) => {
      await assertSymbolicatedSSRError(browser, next)
    })
  })

  test.describe('in "bracket [dir]"', () => {
    const next = setup('bracket [dir]')

    test('symbolicates thrown SSR errors', async ({ browser }) => {
      await assertSymbolicatedSSRError(browser, next)
    })
  })

  // TODO(veil): The remaining directory names need React's fake stack frame
  // filename virtualization to round-trip losslessly. When they start
  // passing, `test.fail` will fail and remind us to promote them.

  test.describe('in "percent%20dir"', () => {
    const next = setup('percent%20dir')

    test.fail('symbolicates thrown SSR errors', async ({ browser }) => {
      await assertSymbolicatedSSRError(browser, next)
    })
  })

  test.describe('in "hash#dir"', () => {
    const next = setup('hash#dir')

    test.fail('symbolicates thrown SSR errors', async ({ browser }) => {
      await assertSymbolicatedSSRError(browser, next)
    })
  })
})
