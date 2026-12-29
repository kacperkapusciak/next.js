// Ported from test/e2e/app-dir/next-after-app-api-usage/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { REQUEST_API_NAMES } = await loadRepoHelper<{ REQUEST_API_NAMES: string[] }>(
  'test/e2e/app-dir/next-after-app-api-usage/app/request-apis-in-promise/common.ts'
)

// Deploy mode exclusion: This suite asserts local CLI or runtime logs that deployments do not expose.
// reading runtime logs is not supported in deploy tests
test.describe('nextjs APIs in after()', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-after-app-api-usage/index.test.ts',
    setup: { skipStart: true },
  })

  let currentCliOutputIndex = 0

  const getCliOutput = () => next.get<string>('cliOutput')

  const ignorePreviousLogs = async () => {
    currentCliOutputIndex = (await getCliOutput()).length
  }

  const getLogs = async () => (await getCliOutput()).slice(currentCliOutputIndex)

  test.beforeEach(() => ignorePreviousLogs())

  let buildLogs: string
  test.beforeAll(async () => {
    await next.start()
    if (!isNextDev) {
      await next.call('build')
      buildLogs = await getCliOutput()
    } else {
      buildLogs = '(no build logs in dev)'
    }
    await next.call('start', { skipBuild: true })
  })
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test.describe('request APIs inside after()', () => {
    test('cannot be called in a dynamic page', async () => {
      const path = '/request-apis/page-dynamic'
      await render(path)
      await expect(async () => {
        const logs = await getLogs()

        expect(logs).not.toContain(`[${path}] headers(): ok`)
        expect(logs).toContain(
          `[${path}] headers(): error: Error: Route ${path} used \`headers()\` inside \`after()\` while rendering. This is not supported.`
        )

        expect(logs).not.toContain(`[${path}] cookies(): ok`)
        expect(logs).toContain(
          `[${path}] cookies(): error: Error: Route ${path} used \`cookies()\` inside \`after()\` while rendering. This is not supported.`
        )

        expect(logs).not.toContain(`[${path}] connection(): ok`)
        expect(logs).toContain(
          `[${path}] connection(): error: Error: Route ${path} used \`connection()\` inside \`after()\` while rendering.`
        )
      }).toPass({ timeout: 3_000 })
      await expect(async () => {
        const logs = await getLogs()

        expect(logs).not.toContain(`[${path}] nested headers(): ok`)
        expect(logs).toContain(
          `[${path}] nested headers(): error: Error: Route ${path} used \`headers()\` inside \`after()\` while rendering. This is not supported.`
        )

        expect(logs).not.toContain(`[${path}] nested cookies(): ok`)
        expect(logs).toContain(
          `[${path}] nested cookies(): error: Error: Route ${path} used \`cookies()\` inside \`after()\` while rendering. This is not supported.`
        )

        expect(logs).not.toContain(`[${path}] nested connection(): ok`)
        expect(logs).toContain(
          `[${path}] nested connection(): error: Error: Route ${path} used \`connection()\` inside \`after()\` while rendering.`
        )
      }).toPass({ timeout: 3_000 })
    })

    test.describe('cannot be called in a prerendered page', () => {
      test.each([
        {
          title: 'with `dynamic = "error"`',
          path: '/request-apis/page-dynamic-error',
        },
        {
          title: 'with `dynamic = "force-static"`',
          path: '/request-apis/page-force-static',
        },
      ])('$title', async ({ path }) => {
        await render(path)
        await expect(async () => {
          const logs = isNextDev ? await getLogs() : buildLogs // in `next start` the error was logged at build time

          expect(logs).not.toContain(`[${path}] headers(): ok`)
          expect(logs).toContain(
            `[${path}] headers(): error: Error: Route ${path} used \`headers()\` inside \`after()\` while rendering. This is not supported.`
          )

          expect(logs).not.toContain(`[${path}] cookies(): ok`)
          expect(logs).toContain(
            `[${path}] cookies(): error: Error: Route ${path} used \`cookies()\` inside \`after()\` while rendering. This is not supported.`
          )

          expect(logs).not.toContain(`[${path}] connection(): ok`)
          expect(logs).toContain(
            `[${path}] connection(): error: Error: Route ${path} used \`connection()\` inside \`after()\` while rendering.`
          )
        }).toPass({ timeout: 3_000 })
        await expect(async () => {
          const logs = isNextDev ? await getLogs() : buildLogs // in `next start` the error was logged at build time

          expect(logs).not.toContain(`[${path}] nested headers(): ok`)
          expect(logs).toContain(
            `[${path}] nested headers(): error: Error: Route ${path} used \`headers()\` inside \`after()\` while rendering. This is not supported.`
          )

          expect(logs).not.toContain(`[${path}] nested cookies(): ok`)
          expect(logs).toContain(
            `[${path}] nested cookies(): error: Error: Route ${path} used \`cookies()\` inside \`after()\` while rendering. This is not supported.`
          )

          expect(logs).not.toContain(`[${path}] nested connection(): ok`)
          expect(logs).toContain(
            `[${path}] nested connection(): error: Error: Route ${path} used \`connection()\` inside \`after()\` while rendering.`
          )
        }).toPass({ timeout: 3_000 })
      })
    })

    test('can be called in a server action', async ({ browser }) => {
      const path = '/request-apis/server-action'
      await openPage(browser, next, path)
      await browser.locator('button[type="submit"]').click({ timeout: 5_000 })
      await expect(async () => {
        const logs = await getLogs()
        expect(logs).toContain(`[${path}] headers(): ok`)
        expect(logs).toContain(`[${path}] nested headers(): ok`)

        expect(logs).toContain(`[${path}] cookies(): ok`)
        expect(logs).toContain(`[${path}] nested cookies(): ok`)

        expect(logs).toContain(`[${path}] connection(): ok`)
        expect(logs).toContain(`[${path}] nested connection(): ok`)
      }).toPass({ timeout: 3_000 })
    })

    test('can be called in a dynamic route handler', async () => {
      const path = '/request-apis/route-handler-dynamic'
      await render(path)
      await expect(async () => {
        const logs = await getLogs()
        expect(logs).toContain(`[${path}] headers(): ok`)
        expect(logs).toContain(`[${path}] nested headers(): ok`)

        expect(logs).toContain(`[${path}] cookies(): ok`)
        expect(logs).toContain(`[${path}] nested cookies(): ok`)

        expect(logs).toContain(`[${path}] connection(): ok`)
        expect(logs).toContain(`[${path}] nested connection(): ok`)
      }).toPass({ timeout: 3_000 })
    })

    test('can be called in a prerendered route handler with `dynamic = "force-static"`', async () => {
      const path = '/request-apis/route-handler-force-static'
      await render(path)
      await expect(async () => {
        const logs = isNextDev ? await getLogs() : buildLogs // in `next start` the error was logged at build time
        expect(logs).toContain(`[${path}] headers(): ok`)
        expect(logs).toContain(`[${path}] nested headers(): ok`)

        expect(logs).toContain(`[${path}] cookies(): ok`)
        expect(logs).toContain(`[${path}] nested cookies(): ok`)

        expect(logs).toContain(`[${path}] connection(): ok`)
        expect(logs).toContain(`[${path}] nested connection(): ok`)
      }).toPass({ timeout: 3_000 })
    })

    test('can be called in a prerendered route handler with `dynamic = "error" (but throw, because dynamic should error)`', async () => {
      const path = '/request-apis/route-handler-dynamic-error'
      await render(path)
      await expect(async () => {
        const logs = isNextDev ? await getLogs() : buildLogs // in `next start` the error was logged at build time

        expect(logs).not.toContain(`[${path}] headers(): ok`)
        expect(logs).toContain(
          `[${path}] headers(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`headers()\`.`
        )

        expect(logs).not.toContain(`[${path}] nested headers(): ok`)
        expect(logs).toContain(
          `[${path}] nested headers(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`headers()\`.`
        )

        expect(logs).not.toContain(`[${path}] cookies(): ok`)
        expect(logs).toContain(
          `[${path}] cookies(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`cookies()\`.`
        )

        expect(logs).not.toContain(`[${path}] nested cookies(): ok`)
        expect(logs).toContain(
          `[${path}] nested cookies(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`cookies()\`.`
        )

        expect(logs).not.toContain(`[${path}] connection(): ok`)
        expect(logs).toContain(
          `[${path}] connection(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`connection()\`.`
        )

        expect(logs).not.toContain(`[${path}] nested connection(): ok`)
        expect(logs).toContain(
          `[${path}] nested connection(): error: Error: Route ${path} with \`dynamic = "error"\` couldn't be rendered statically because it used \`connection()\`.`
        )
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('draftMode status is readable, but cannot be changed', () => {
    test.each([
      {
        title: 'dynamic page',
        path: '/draft-mode/page-dynamic',
        isDynamic: true,
      },
      {
        title: 'static page',
        path: '/draft-mode/page-static',
        isDynamic: false,
      },
      {
        title: 'dynamic route handler',
        path: '/draft-mode/route-handler-dynamic',
        isDynamic: true,
      },
      {
        title: 'static route handler',
        path: '/draft-mode/route-handler-static',
        isDynamic: false,
      },
    ])('$title', async ({ path, isDynamic }) => {
      await render(path)
      await expect(async () => {
        // in `next start`, static routes log the error at build time
        const logs = isDynamic || isNextDev ? await getLogs() : buildLogs
        expect(logs).toContain(`[${path}] draft.isEnabled: false`)
        expect(logs).toContain(
          `Route ${path} used "draftMode().enable()" inside \`after()\``
        )
        expect(logs).toContain(
          `Route ${path} used "draftMode().disable()" inside \`after()\``
        )
      }).toPass({ timeout: 3_000 })
    })

    test('server action', async ({ browser }) => {
      const path = '/draft-mode/server-action'
      await openPage(browser, next, path)
      await browser.locator('button[type="submit"]').click({ timeout: 5_000 })
      await expect(async () => {
        const logs = await getLogs()
        expect(logs).toContain(`[${path}] draft.isEnabled: false`)
        expect(logs).toContain(
          `Route ${path} used "draftMode().enable()" inside \`after()\``
        )
        expect(logs).toContain(
          `Route ${path} used "draftMode().disable()" inside \`after()\``
        )
      }).toPass({ timeout: 3_000 })
    })
  })

  test.describe('async APIs in promises passed to after', () => {
    test.describe('in route handlers', () => {
      test.each(REQUEST_API_NAMES)(
        'does not error - %s',
        async (apiName) => {
          const cliOutputIndex = (await getCliOutput()).length

          await fetch(`${next.url}/request-apis-in-promise/route-handler?api=${apiName}`)

          let cliOutput = ''
          await expect(async () => {
            cliOutput = (await getCliOutput()).slice(cliOutputIndex)
            expect(cliOutput).toContain(`route :: ${apiName} :: finished`)
          }).toPass({ timeout: 3_000 })

          expect(cliOutput).toContain(`route :: ${apiName} :: promise :: ok`)
          expect(cliOutput).not.toContain(
            `route :: ${apiName} :: promise :: error`
          )

          expect(cliOutput).toContain(
            `route :: ${apiName} :: nested after :: ok`
          )
          expect(cliOutput).not.toContain(
            `route :: ${apiName} :: nested after :: error`
          )
        }
      )
    })

    test.describe('in server actions', () => {
      test.each(REQUEST_API_NAMES)(
        'does not error - %s',
        async (apiName, { browser }) => {
          await openPage(browser, next, '/request-apis-in-promise/server-action')

          const cliOutputIndex = (await getCliOutput()).length
          await browser
            .locator(`form[data-api-name="${apiName}"] button[type="submit"]`)
            .click({ timeout: 5_000 })

          let cliOutput = ''
          await expect(async () => {
            cliOutput = (await getCliOutput()).slice(cliOutputIndex)
            expect(cliOutput).toContain(`action :: ${apiName} :: finished`)
          }).toPass({ timeout: 3_000 })

          expect(cliOutput).toContain(`action :: ${apiName} :: promise :: ok`)
          expect(cliOutput).not.toContain(
            `action :: ${apiName} :: promise :: error`
          )

          expect(cliOutput).toContain(
            `action :: ${apiName} :: nested after :: ok`
          )
          expect(cliOutput).not.toContain(
            `action :: ${apiName} :: nested after :: error`
          )
        }
      )
    })

    test.describe('in renders', () => {
      test.each(REQUEST_API_NAMES)(
        'throws an error - %s',
        async (apiName) => {
          const route = `/request-apis-in-promise/render`
          const path = `${route}?apiName=${apiName}`

          const cliOutputIndex = (await getCliOutput()).length

          await fetch(next.url + path)

          let cliOutput = ''
          await expect(async () => {
            cliOutput = (await getCliOutput()).slice(cliOutputIndex)
            expect(cliOutput).toContain(`render :: ${apiName} :: finished`)
          }).toPass({ timeout: 3_000 })
          const message = `Error: Route ${route} used \`${apiName}()\` inside \`after()\` while rendering.`

          expect(cliOutput).toContain(
            `render :: ${apiName} :: promise :: error: ${message}`
          )
          expect(cliOutput).not.toContain(
            `render :: ${apiName} :: promise :: ok`
          )

          expect(cliOutput).toContain(
            `render :: ${apiName} :: nested after :: error: ${message}`
          )
          expect(cliOutput).not.toContain(
            `render :: ${apiName} :: nested after :: ok`
          )
        }
      )
    })

    test.describe('in renders after server actions', () => {
      test.each(REQUEST_API_NAMES)(
        'throws an error - %s',
        async (apiName, { browser }) => {
          const route = '/request-apis-in-promise/render-after-action'
          const initialCliOutputIndex = (await getCliOutput()).length
          await openPage(browser, next, route)

          // Sanity check: we should not be running any of the APIs now,
          // only when a server action causes a rerender
          expect((await getCliOutput()).slice(initialCliOutputIndex)).not.toContain(
            `render after action :: ${apiName} :: starting`
          )

          const cliOutputIndex = (await getCliOutput()).length
          await browser
            .locator(`form[data-api-name="${apiName}"] button[type="submit"]`)
            .click({ timeout: 5_000 })

          let cliOutput = ''
          await expect(async () => {
            cliOutput = (await getCliOutput()).slice(cliOutputIndex)
            expect(cliOutput).toContain(
              `render after action :: ${apiName} :: finished`
            )
          }).toPass({ timeout: 3_000 })
          const message = `Error: Route ${route} used \`${apiName}()\` inside \`after()\` while rendering.`

          expect(cliOutput).toContain(
            `render after action :: ${apiName} :: promise :: error: ${message}`
          )
          expect(cliOutput).not.toContain(
            `render after action :: ${apiName} :: promise :: ok`
          )

          expect(cliOutput).toContain(
            `render after action :: ${apiName} :: nested after :: error: ${message}`
          )
          expect(cliOutput).not.toContain(
            `render after action :: ${apiName} :: nested after :: ok`
          )
        }
      )
    })
  })
})
