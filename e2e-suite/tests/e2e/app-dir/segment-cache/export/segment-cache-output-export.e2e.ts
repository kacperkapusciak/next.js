// Ported from test/e2e/app-dir/segment-cache/export/segment-cache-output-export.test.ts
import type { Server } from 'node:http'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
// @ts-expect-error The fixture's script has no types.
import { createExportServer } from '../../../../../../test/e2e/app-dir/segment-cache/export/server.mjs'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element, findPort } from '../segment-cache.util.ts'

// Builds and serves the local static export with a custom server-side rewrite.
// @force-gate start
test.describe('segment cache (output: "export")', { skip: forceGate('start') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/export/segment-cache-output-export.test.ts',
    setup: { skipStart: true, disableAutoSkewProtection: true },
  })

  // To debug these tests locally, first build the app, then run:
  //
  // node start.mjs
  //
  // This will serve the static `/out` directory, and also set up a server-side
  // rewrite, which some of the tests below rely on.

  let port: number
  let server: Server | undefined

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')
    port = await findPort()
    server = createExportServer(path.join(next.testDir, 'out')) as Server
    server.listen(port)
  })

  test.afterAll(async () => {
    server?.close()
    await next.stop()
  })

  test('basic prefetch in output: "export" mode', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      baseUrl: `http://localhost:${port}`,
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    await act(
      async () => {
        const checkbox = await element(browser, '[data-link-accordion="/target-page"]')
        await checkbox.click()
      },
      {
        includes: 'Target page',
      }
    )

    await act(
      async () => {
        const link = await element(browser, 'a[href="/target-page"]')
        await link.click()

        const div = await element(browser, '#target-page')
        await expect(div).toHaveText('Target page')

        await element(browser, 'a[href="/"]')
      },
      {
        includes: 'Demonstrates that per-segment prefetching works',
      }
    )
  })

  test('prefetch a link to a page that is rewritten server side', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      baseUrl: `http://localhost:${port}`,
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    await act(
      async () => {
        const checkbox = await element(browser, '[data-link-accordion="/rewrite-to-target-page"]')
        await checkbox.click()
      },
      {
        includes: 'Target page',
      }
    )

    await act(
      async () => {
        const link = await element(browser, 'a[href="/rewrite-to-target-page"]')
        await link.click()

        const div = await element(browser, '#target-page')
        await expect(div).toHaveText('Target page')

        await element(browser, 'a[href="/"]')
      },
      {
        includes: 'Demonstrates that per-segment prefetching works',
      }
    )
  })

  test('prefetch a link to a page that is redirected server side', async ({ browser }) => {
    let act!: RouterAct
    await openPage(browser, next, '/', {
      baseUrl: `http://localhost:${port}`,
      beforePageLoad(p) {
        act = createRouterAct(p)
      },
    })

    await act(
      async () => {
        const checkbox = await element(browser, '[data-link-accordion="/redirect-to-target-page"]')
        await checkbox.click()
      },
      {
        includes: 'Target page',
      }
    )

    await act(
      async () => {
        const link = await element(browser, 'a[href="/redirect-to-target-page"]')
        await link.click()

        const div = await element(browser, '#target-page')
        await expect(div).toHaveText('Target page')

        await element(browser, 'a[href="/"]')
      },
      {
        includes: 'Demonstrates that per-segment prefetching works',
      }
    )
  })
})
