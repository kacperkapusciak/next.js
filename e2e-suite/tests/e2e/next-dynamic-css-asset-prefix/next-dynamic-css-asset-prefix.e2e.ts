// Ported from test/e2e/next-dynamic-css-asset-prefix/next-dynamic-css-asset-prefix.test.ts
import { createServer, request, type Server } from 'node:http'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { computedCss } from '../../../support/page.ts'

const { findPort } = await loadRepoHelper<typeof import('../../../../test/lib/next-test-utils.ts')>(
  'test/lib/next-test-utils.ts'
)

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('next/dynamic with assetPrefix', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-dynamic-css-asset-prefix/next-dynamic-css-asset-prefix.test.ts',
    setup: {
      skipStart: true,
      dependencies: {
        sass: '1.54.0',
      },
    },
  })

  let cdnPort: number
  let cdn: Server

  function createCdnProxy(targetPort: number) {
    return createServer((clientReq, clientRes) => {
      const proxyPath = clientReq.url!.slice('/path-prefix'.length)
      const proxyReq = request(
        {
          hostname: 'localhost',
          port: targetPort,
          path: proxyPath,
          method: clientReq.method,
          headers: clientReq.headers,
        },
        (proxyRes) => {
          proxyRes.headers['Access-Control-Allow-Origin'] = `http://localhost:${targetPort}`
          clientRes.writeHead(proxyRes.statusCode!, proxyRes.headers)
          proxyRes.on('error', (e) => {
            console.error(e)
          })
          clientRes.on('error', (e) => {
            console.error(e)
          })
          proxyRes.pipe(clientRes, { end: true })
        }
      )

      proxyReq.on('error', (e) => {
        console.error(e)
      })
      clientReq.on('error', (e) => {
        console.error(e)
      })
      clientReq.pipe(proxyReq, { end: true })
    })
  }

  test.beforeAll(async () => {
    await next.start()

    cdnPort = await findPort()

    await next.patchFile('next.config.js', (content) =>
      content!.replace('__CDN_PORT__', String(cdnPort))
    )

    if (!isNextDev) {
      await next.call('build')
    }
    await next.call('start')

    const nextPort = Number(new URL(next.url).port)
    cdn = createCdnProxy(nextPort)
    await new Promise<void>((resolve) => cdn.listen(cdnPort, resolve))
  })

  test.afterAll(async () => {
    if (cdn) {
      cdn.close()
    }
    await next.stop()
  })

  test('should load a Pages Router page correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#__next div:nth-child(2)').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#__next div:nth-child(2)', 'background-color')).toContain(
      '221, 221, 221'
    )

    expect(await browser.evaluate('document.documentElement.innerHTML')).toContain(
      'Where does it come from?'
    )
  })

  test('should load a App Router page correctly', async ({ browser }) => {
    await openPage(browser, next, '/test-app')

    await browser.locator('#dynamic-scss-content').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#dynamic-scss-content', 'background-color')).toContain(
      '221, 221, 221'
    )

    await expect(browser.locator('#dynamic-scss-content h1').first()).toHaveText(
      'Where does it come from?'
    )
  })
})
