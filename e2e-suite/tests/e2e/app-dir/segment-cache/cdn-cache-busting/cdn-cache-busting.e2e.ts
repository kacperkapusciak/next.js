// Ported from test/e2e/app-dir/segment-cache/cdn-cache-busting/cdn-cache-busting.test.ts
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import type { Server } from 'node:http'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
// @ts-expect-error The fixture's script has no types.
import { createFakeCDN } from '../../../../../../test/e2e/app-dir/segment-cache/cdn-cache-busting/server.mjs'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element, findPort } from '../segment-cache.util.ts'

// This suite runs Next.js behind an in-process fake CDN on local ports.
// @force-gate !deploy
// @force-gate prefetching
test.describe(
  'segment cache (CDN cache busting)',
  { skip: forceGate('!deploy') || forceGate('prefetching') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/segment-cache/cdn-cache-busting/cdn-cache-busting.test.ts',
      setup: { skipStart: true },
    })

    // TODO(runtime-ppr): add tests for runtime prefetches

    // To debug these tests locally, run:
    //   node start.mjs
    //
    // This will start the Next app and also a proxy server that simulates a CDN.
    // Like certain real-world CDNs, our fake CDN doesn't respect the Vary header.
    // It only uses the URL.
    let nextChild: ChildProcess | undefined
    let nextExit: Promise<unknown> | undefined
    let cdnServer: Server | undefined
    let port: number

    test.beforeAll(async () => {
      await next.start()
      await next.call('build')
      const nextPort = await findPort()
      const proxyPort = (port = await findPort())

      // `next.runCommand()` hands its child process to a callback, which cannot
      // cross to the host, so this spawns the same command here.
      const child = (nextChild = spawn(
        'node',
        [
          '--no-deprecation',
          path.join(next.testDir, 'node_modules/next/dist/bin/next'),
          'start',
          '-p',
          String(nextPort),
        ],
        {
          cwd: next.testDir,
          stdio: ['ignore', 'pipe', 'inherit'],
          env: { ...process.env, NODE_ENV: '' as 'test', __NEXT_TEST_MODE: 'e2e' },
        }
      ))
      nextExit = once(child, 'close')
      await new Promise<void>((resolve) => {
        child.stdout.on('data', (chunk: Buffer) => {
          if (/Ready/.test(chunk.toString())) resolve()
        })
        child.on('close', () => resolve())
      })

      const server = (cdnServer = await createFakeCDN(nextPort))
      await new Promise<void>((resolve, reject) => {
        server.on('error', reject)
        server.listen(proxyPort, () => resolve())
      })
    })

    test.afterAll(async () => {
      if (cdnServer) {
        const server = cdnServer
        await new Promise<void>((resolve) => server.close(() => resolve()))
      }
      nextChild?.kill()
      await nextExit?.catch(() => {})
      await next.stop()
    })

    test(
      "perform fully prefetched navigation with a CDN that doesn't respect " + 'the Vary header',
      async ({ browser }) => {
        let act!: RouterAct
        await openPage(browser, next, '/', {
          baseUrl: `http://localhost:${port}`,
          beforePageLoad(p) {
            act = createRouterAct(p)
          },
        })

        await act(
          async () => {
            const linkToggle = await element(browser, '[data-link-accordion="/target-page"]')
            await linkToggle.click()
          },
          {
            includes: 'Target page',
          }
        )

        await act(async () => {
          const link = await element(browser, 'a[href="/target-page"]')
          await link.click()

          const div = await element(browser, '#target-page')
          await expect(div).toHaveText('Target page')
        }, 'no-requests')
      }
    )

    test(
      'prevent cache poisoning attacks by responding with a redirect to correct ' +
        'cache busting query param if a custom header is sent during a prefetch ' +
        'without a corresponding cache-busting search param',
      async ({ browser }) => {
        await openPage(browser, next, '/', { baseUrl: `http://localhost:${port}` })
        const { status, responseUrl, redirected } = await browser.evaluate(async () => {
          const res = await fetch('/target-page', {
            headers: {
              rsc: '1',
              'next-router-prefetch': '1',
              'next-router-segment-prefetch': '/_tree',
            },
          })
          return {
            status: res.status,
            responseUrl: res.url,
            redirected: res.redirected,
          }
        })
        expect(status).toBe(200)
        expect(responseUrl).toContain('_rsc=')
        expect(redirected).toBe(true)
      }
    )

    test('ignores invalid RSC header values when serving a document request', async () => {
      const url = new URL(`http://localhost:${port}/target-page`)
      url.searchParams.set('test', 'invalid-rsc-header')

      const invalidHeaderRes = await fetch(url, {
        headers: {
          rsc: '0',
        },
      })

      expect(invalidHeaderRes.status).toBe(200)
      expect(invalidHeaderRes.headers.get('content-type')).toContain('text/html')
      expect(await invalidHeaderRes.text()).toContain('<div id="target-page">Target page</div>')

      const htmlRes = await fetch(url)

      expect(htmlRes.status).toBe(200)
      expect(htmlRes.headers.get('content-type')).toContain('text/html')
      expect(await htmlRes.text()).toContain('<div id="target-page">Target page</div>')
    })

    test(
      'perform fully prefetched navigation when a third-party proxy ' + 'performs a redirect',
      async ({ browser }) => {
        let act!: RouterAct
        await openPage(browser, next, '/', {
          baseUrl: `http://localhost:${port}`,
          beforePageLoad(p) {
            act = createRouterAct(p)
          },
        })

        await act(
          async () => {
            const linkToggle = await element(
              browser,
              '[data-link-accordion="/redirect-to-target-page"]'
            )
            await linkToggle.click()
          },
          {
            includes: 'Target page',
          }
        )

        await act(async () => {
          const link = await element(browser, 'a[href="/redirect-to-target-page"]')
          await link.click()

          const div = await element(browser, '#target-page')
          await expect(div).toHaveText('Target page')
        }, 'no-requests')
      }
    )
  }
)
