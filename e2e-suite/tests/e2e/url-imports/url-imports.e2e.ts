// Ported from test/e2e/url-imports/url-imports.test.ts
// Sandbox: webpack
import type { Server } from 'node:http'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { computedCss } from '../../../support/page.ts'

const { startStaticServer, stopApp } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// experimental.urlImports is not implemented in Turbopack
// Deploy mode exclusion: This suite controls a local server or proxy process.
// The staticServer above doesn't work when deployed
test.describe(
  `Handle url imports`,
  { skip: forceGate('!deploy') || forceGate('!turbopack') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/url-imports/url-imports.test.ts',
      setup: isNextDev
        ? {
            files: {
              // exclude next.lock here, should be generated automatically in dev
              'next.config.js': fileRef('next.config.js'),
              pages: fileRef('pages'),
              public: fileRef('public'),
            },
          }
        : {},
    })

    let staticServer: Server | undefined
    test.beforeAll(async () => {
      const staticServerPort = 12345
      staticServer = await startStaticServer(
        path.resolve(import.meta.dirname, '../../../../test/e2e/url-imports/source'),
        undefined,
        staticServerPort
      )
      await next.start()
    })
    test.afterAll(async () => {
      await stopApp(staticServer)
      await next.stop()
    })

    const expectedServer =
      /Hello <!-- -->42<!-- -->\+<!-- -->42<!-- -->\+<!-- -->\/_next\/static\/(immutable\/)?media\/vercel\.[0-9a-z_-]+\.png<!-- -->\+<!-- -->\/_next\/static\/(immutable\/)?media\/vercel\.[0-9a-z_-]+\.png/
    const expectedClient = new RegExp(expectedServer.source.replace(/<!-- -->/g, ''))

    for (const page of ['/static', '/ssr', '/ssg']) {
      test(`should render the ${page} page`, async () => {
        const html = await (await fetch(next.url + page)).text()
        expect(html).toMatch(expectedServer)
      })

      test(`should client-render the ${page} page`, async ({ browser }) => {
        await openPage(browser, next, page)
        await expect
          .poll(
            () => browser.evaluate<string>('document.getElementsByTagName("body")[0].innerText'),
            { timeout: 3_000 }
          )
          .toMatch(expectedClient)
      })
    }

    test(`should render a static url image import`, async ({ browser }) => {
      await openPage(browser, next, '/image')
      const image = browser.locator('#static-image')
      await image.waitFor({ timeout: 10_000 })
      await expect(image).toHaveAttribute(
        'src',
        /^\/_next\/image\?url=%2F_next%2Fstatic%2F(immutable%2F)?media%2Fvercel\.[0-9a-z_-]+\.png&/,
        { timeout: 3_000 }
      )
    })

    test(`should allow url import in css`, async ({ browser }) => {
      await openPage(browser, next, '/css')

      await browser.locator('#static-css').waitFor({ timeout: 10_000 })
      await expect
        .poll(() => computedCss(browser, '#static-css', 'background-image'), { timeout: 3_000 })
        .toMatch(
          /^url\("http(s)?:\/\/.+\/_next\/static\/(immutable\/)?media\/vercel\.[0-9a-z_-]+\.png(?:\?.*)?"\)$/
        )
    })

    test('should respond on value api', async () => {
      const data = await fetch(next.url + '/api/value').then((res) => res.ok && res.json())

      expect(data).toEqual({ value: 42 })
    })
  }
)
