// Ported from test/e2e/app-dir/segment-cache/deployment-skew-helpers.ts
import { spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import treeKill from 'tree-kill'
// @ts-expect-error The fixture's script has no types.
import * as servers from '../../../../../../test/e2e/app-dir/segment-cache/deployment-skew/servers.mjs'
import { forceGate } from '../../../../../support/gate.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, type NextApp } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { element, findPort } from '../segment-cache.util.ts'

type Mode = 'BUILD_ID' | 'DEPLOYMENT_ID'
type StaleWindow = Window & { __STALE_TAB_MARKER?: boolean }

// Simulates deployment skew across two local production builds behind a local
// HTTP proxy; deploy mode covers single-deployment headers in deployment-skew.test.ts.
// @force-gate start
export function registerDeploymentSkewTests({
  source,
  title,
  mode,
}: {
  source: string
  title: string
  mode: Mode
}) {
  test.describe('segment cache (deployment skew)', { skip: forceGate('start') }, () => {
    const next = createNextApp({
      source,
      setup: {
        skipStart: true,
        env: {
          // rely on skew protection when deployed
          NEXT_DEPLOYMENT_ID:
            process.env.NEXT_TEST_MODE === 'deploy' ? undefined : 'test-deployment-id',
        },
        disableAutoSkewProtection: true,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
    let cleanup: () => Promise<void>
    let port: number
    let nextPorts: number[] = []

    test.describe(title, () => {
      test.beforeAll(async () => {
        servers.build(mode, next.testDir)
        const proxyPort = (port = await findPort())
        const nextPort1 = await findPort()
        const nextPort2 = await findPort()
        nextPorts = [nextPort1, nextPort2]
        cleanup = await servers.start(proxyPort, nextPort1, nextPort2, mode, next.testDir)
      })

      test.afterAll(async () => {
        // The script's cleanup only signals the `pnpm` wrapper, which can leave its
        // server running. A server left behind keeps the runner's stderr open.
        for (const nextPort of nextPorts) {
          const { stdout } = spawnSync('pgrep', ['-f', `next start -p ${nextPort} `], {
            encoding: 'utf8',
          })
          for (const pid of stdout.split('\n').filter(Boolean)) {
            await promisify<number, string>(treeKill)(Number(pid), 'SIGTERM').catch(() => {})
          }
        }
        await cleanup()
      })

      runTests(next, mode, () => `http://localhost:${port}`)
    })
  })
}

function runTests(next: NextApp, mode: Mode, getBaseUrl: () => string) {
  test(
    'does not crash when prefetching a dynamic, non-PPR page on a different deployment',
    { timeout: 60 * 1000 },
    async ({ browser }) => {
      // Reproduces a bug that occurred when prefetching a dynamic page
      // from a different deployment, when PPR is disabled. Once PPR is the
      // default, it's OK to rewrite this to use the latest APIs.
      let page!: LivePage
      await openPage(browser, next, '/', {
        baseUrl: getBaseUrl(),
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page)

      // Initiate a prefetch of link to a different deployment
      await act(async () => {
        const checkbox = await element(
          browser,
          '[data-link-accordion="/dynamic-page?deployment=2"]'
        )
        await checkbox.click()
      })

      // Navigate to the target page
      const link = await element(browser, 'a[href="/dynamic-page?deployment=2"]')
      await link.click()

      // Should have performed a full-page navigation to the new deployment.
      const buildId = await element(browser, '#build-id')
      await expect(buildId).toHaveText('Build ID: 2')
    }
  )

  test(
    'does not crash when prefetching a static page on a different deployment',
    { timeout: 60 * 1000 },
    async ({ browser }) => {
      // Same as the previous test, but for a static page
      let page!: LivePage
      await openPage(browser, next, '/', {
        baseUrl: getBaseUrl(),
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page)

      // Initiate a prefetch of link to a different deployment
      await act(async () => {
        const checkbox = await element(browser, '[data-link-accordion="/static-page?deployment=2"]')
        await checkbox.click()
      })

      // Navigate to the target page
      const link = await element(browser, 'a[href="/static-page?deployment=2"]')
      await link.click()

      // Should have performed a full-page navigation to the new deployment.
      const buildId = await element(browser, '#build-id')
      await expect(buildId).toHaveText('Build ID: 2')
    }
  )

  test(
    'triggers MPA navigation when a server action redirects to a different deployment',
    { timeout: 60 * 1000 },
    async ({ browser }) => {
      // Verify that when a server action calls redirect() and the redirect
      // target is served by a different deployment (different build ID), the
      // client falls back to an MPA navigation instead of attempting to apply
      // the foreign RSC payload.
      await openPage(browser, next, '/', { baseUrl: getBaseUrl() })
      await browser.evaluate(() => {
        const { next } = window as unknown as {
          next: { router: { push(href: string): void } }
        }
        next.router.push('/action-redirect')
        return null
      })
      await element(browser, '#action-page', 10_000)
      let sawActionRequest = false
      let sawRedirectActionResponse = false
      let actionResponseDeploymentId: string | undefined
      livePage().on('request', (request) => {
        const headers = request.headers()
        if (request.method() === 'POST' && headers['next-action']) {
          sawActionRequest = true
        }
      })
      livePage().on('response', (response) => {
        const request = response.request()
        if (request.method() !== 'POST') {
          return
        }

        const headers = response.headers()
        if (headers['x-action-redirect']) {
          sawRedirectActionResponse = true
          actionResponseDeploymentId = headers['x-nextjs-deployment-id']
        }
      })

      // Verify we're on the action redirect page
      const heading = await element(browser, '#action-page')
      await expect(heading).toHaveText('Action Redirect Page')

      // Click the button that triggers the server action redirect.
      // In deployment ID mode, the action response carries the
      // x-nextjs-deployment-id header of the pre-fetched redirect target,
      // which is served by deployment 2. It must not be overwritten by the ID
      // of deployment 1, which handled the action. In build ID mode, the
      // response omits that header so the client falls back to the build ID
      // carried in the action Flight payload.
      const button = await element(browser, '#redirect-action-button')
      await button.click()

      await expect.poll(() => sawActionRequest, { timeout: 3_000 }).toBe(true)

      await expect.poll(() => sawRedirectActionResponse, { timeout: 3_000 }).toBe(true)

      if (mode === 'DEPLOYMENT_ID') {
        expect(actionResponseDeploymentId).toBe('2')
      } else {
        expect(actionResponseDeploymentId).toBeUndefined()
      }

      // Wait for the navigation to complete.
      // The client detects the mismatch in either the response header or
      // the fallback build ID field and discards the flight data,
      // triggering an MPA navigation (full page load) to the redirect
      // target. The redirect URL (/dynamic-page?deployment=2) goes through
      // the proxy to deployment 2.
      const buildId = await element(browser, '#build-id', 10_000)
      await expect(buildId).toHaveText('Build ID: 2')
    }
  )

  test(
    'triggers MPA navigation when a server action is handled by a different deployment',
    { timeout: 60 * 1000 },
    async ({ browser }) => {
      // Simulates a stale tab whose deployment is no longer reachable: the
      // page is loaded from deployment 1, then every following request
      // (including the server action) is answered by deployment 2. The client
      // must detect the mismatch and reload the page instead of applying the
      // foreign RSC payload, which can reference client modules that don't
      // exist in the stale tab's bundle.
      await openPage(browser, next, '/action-refresh', { baseUrl: getBaseUrl() })
      await expect(await element(browser, '#action-refresh-build-id')).toHaveText('Build ID: 1')

      // Detects whether the page was reloaded.
      await browser.evaluate(() => ((window as StaleWindow).__STALE_TAB_MARKER = true))

      let actionRequestCount = 0
      let actionResponse: { status: number; deploymentId: string | undefined } | undefined
      livePage().on('request', (request) => {
        if (request.method() === 'POST' && request.headers()['next-action']) {
          actionRequestCount++
        }
      })
      livePage().on('response', (response) => {
        const request = response.request()
        if (request.method() === 'POST' && request.headers()['next-action']) {
          actionResponse = {
            status: response.status(),
            deploymentId: response.headers()['x-nextjs-deployment-id'],
          }
        }
      })

      // Every test gets a fresh browser context, so the cookie can't leak.
      await browser.evaluate(() => (document.cookie = 'deployment=2; path=/'))
      await (await element(browser, '#refresh-action-button')).click()

      await expect.poll(() => actionResponse, { timeout: 3_000 }).toBeDefined()
      expect(actionResponse!.status).toBe(200)
      if (mode === 'DEPLOYMENT_ID') {
        // With a deployment ID, the build ID is omitted from the Flight
        // payload, so the header is the only way to detect the mismatch.
        expect(actionResponse!.deploymentId).toBe('2')
      }

      await expect(async () => {
        expect(await (await element(browser, '#action-refresh-build-id')).textContent()).toBe(
          'Build ID: 2'
        )
        expect(
          await browser.evaluate(() => (window as StaleWindow).__STALE_TAB_MARKER ?? null)
        ).toBe(null)
      }).toPass({ timeout: 3_000 })
      expect(actionRequestCount).toBe(1)
    }
  )
}
