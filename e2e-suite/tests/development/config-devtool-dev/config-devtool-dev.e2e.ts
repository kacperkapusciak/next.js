// Ported from test/development/config-devtool-dev/config-devtool-dev.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../support/overlay.ts'

// Webpack specific config test.
test.describe(
  'devtool set in development mode in next config',
  { skip: isTurbopack && 'webpack only' },
  () => {
    const next = createNextApp({
      source: 'test/development/config-devtool-dev/config-devtool-dev.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should warn and revert when a devtool is set in development mode', async ({
      browser,
    }) => {
      await expect
        .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
        .toMatch(/Reverting webpack devtool to /)

      await openPage(browser, next, '/')
      await overlay(browser).waitForRedbox()
      if (process.platform !== 'win32') {
        await expectInlineSnapshot(
          await overlay(browser).getRedboxSource(),
          `
          "pages/index.js (5:11) @ Index.useEffect

            3 | export default function Index(props) {
            4 |   useEffect(() => {
          > 5 |     throw new Error('this should render')
              |           ^
            6 |   }, [])
            7 |   return <div>Index Page</div>
            8 | }"
        `
        )
      }
    })
  }
)
