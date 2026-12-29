// Ported from test/development/middleware-errors/compilation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox, overlay } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('middleware - development errors', () => {
  const next = createNextApp({
    source: 'test/development/middleware-errors/compilation.test.ts',
    setup: { patchFileDelay: 500 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeEach(async () => {
    await next.call('stop')
  })

  test.describe('when there is a compilation error from boot', () => {
    test.beforeEach(async () => {
      await next.patchFile('middleware.js', `export default function () }`)

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await fetch(next.url + '/')
      await expect(async () => {
        const cliOutput = await next.get<string>('cliOutput')
        expect(cliOutput).toContain(`Expected '{', got '}'`)
        expect(cliOutput.split(`Expected '{', got '}'`).length).toBeGreaterThanOrEqual(2)
      }).toPass({ timeout: 30_000 })
    })

    test('renders the error correctly and recovers', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js (1:28)
         Error: Expected '{', got '}'
         > 1 | export default function () }
             |                            ^",
           "stack": [],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "  ╰─▶   × Error:   x Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js
           ╰─▶   × Error:   x Expected '{', got '}'
                 │    ,----
                 │  1 | export default function () }
                 │    :                            ^
                 │    \`----
                 │
                 │
                 │ Caused by:
                 │     Syntax Error",
           "stack": [],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "  x Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js
         Error:   x Expected '{', got '}'
            ,----
          1 | export default function () }
            :                            ^
            \`----
         Caused by:
             Syntax Error",
           "stack": [],
         }
        `
        )
      }

      await next.patchFile('middleware.js', `export default function () {}`)

      await overlay(browser).waitForNoRedbox()
      await browser.locator('#page-title').waitFor({ timeout: 5_000 })
    })
  })

  test.describe('when there is a compilation error after boot', () => {
    test.beforeEach(async () => {
      await next.patchFile('middleware.js', `export default function () {}`)

      await next.call('start')
    })

    test('logs the error correctly', async () => {
      await next.patchFile('middleware.js', `export default function () }`)
      await fetch(next.url + '/')

      await expect(async () => {
        const cliOutput = await next.get<string>('cliOutput')
        expect(cliOutput).toContain(`Expected '{', got '}'`)
        expect(cliOutput.split(`Expected '{', got '}'`).length).toBeGreaterThanOrEqual(2)
      }).toPass({ timeout: 30_000 })
    })

    test('renders the error correctly and recovers', async ({ browser }) => {
      await openPage(browser, next, '/')

      await overlay(browser).waitForNoRedbox()

      await next.patchFile('middleware.js', `export default function () }`)

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js (1:28)
         Error: Expected '{', got '}'
         > 1 | export default function () }
             |                            ^",
           "stack": [],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "  ╰─▶   × Error:   x Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js
           ╰─▶   × Error:   x Expected '{', got '}'
                 │    ,----
                 │  1 | export default function () }
                 │    :                            ^
                 │    \`----
                 │
                 │
                 │ Caused by:
                 │     Syntax Error",
           "stack": [],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "  x Expected '{', got '}'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./middleware.js
         Error:   x Expected '{', got '}'
            ,----
          1 | export default function () }
            :                            ^
            \`----
         Caused by:
             Syntax Error",
           "stack": [],
         }
        `
        )
      }

      await next.patchFile('middleware.js', `export default function () {}`)

      await overlay(browser).waitForNoRedbox()
      await browser.locator('#page-title').waitFor({ timeout: 5_000 })
    })
  })
})
