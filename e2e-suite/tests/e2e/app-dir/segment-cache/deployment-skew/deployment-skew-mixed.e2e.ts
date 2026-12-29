// Ported from test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-mixed.test.ts
import { spawnSync } from 'node:child_process'
import { promisify } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import treeKill from 'tree-kill'
// @ts-expect-error The fixture's script has no types.
import * as servers from '../../../../../../test/e2e/app-dir/segment-cache/deployment-skew/servers.mjs'
import { forceGate } from '../../../../../support/gate.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element, findPort } from '../segment-cache.util.ts'

// Simulates deployment skew across two local production builds behind a local
// HTTP proxy; deploy mode covers single-deployment headers in deployment-skew.test.ts.
// @force-gate start
test.describe('segment cache (deployment skew)', { skip: forceGate('start') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew-mixed.test.ts',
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
  type MarkedWindow = Window & { __beforeActionRedirect?: boolean }

  let cleanup: () => Promise<void>
  let port: number
  let nextPorts: number[] = []

  test.describe('with a redirect target without NEXT_DEPLOYMENT_ID', () => {
    test.beforeAll(async () => {
      servers.build('MIXED', next.testDir)
      const proxyPort = (port = await findPort())
      const nextPort1 = await findPort()
      const nextPort2 = await findPort()
      nextPorts = [nextPort1, nextPort2]
      cleanup = await servers.start(proxyPort, nextPort1, nextPort2, 'MIXED', next.testDir)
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

    test(
      'triggers MPA navigation when a server action redirects to it',
      { timeout: 60 * 1000 },
      async ({ browser }) => {
        // Deployment 1 uses a deployment ID and handles the action.
        // Deployment 2 serves the redirect target and only has a build ID,
        // like a zone without skew protection, so its RSC response has no
        // x-nextjs-deployment-id header. The action response must not get
        // deployment 1's ID either: the client then falls back to the
        // foreign build ID in the payload and reloads the page.
        await openPage(browser, next, '/action-redirect', {
          baseUrl: `http://localhost:${port}`,
        })
        await element(browser, '#action-page', 10_000)
        await browser.evaluate(() => ((window as MarkedWindow).__beforeActionRedirect = true))

        let sawRedirectActionResponse = false
        let actionResponseDeploymentId: string | undefined
        livePage().on('response', (response) => {
          const request = response.request()
          if (request.method() === 'POST' && response.headers()['x-action-redirect']) {
            sawRedirectActionResponse = true
            actionResponseDeploymentId = response.headers()['x-nextjs-deployment-id']
          }
        })

        await (await element(browser, '#redirect-action-button')).click()

        await expect.poll(() => sawRedirectActionResponse, { timeout: 3_000 }).toBe(true)
        expect(actionResponseDeploymentId).toBeUndefined()

        const buildId = await element(browser, '#build-id', 10_000)
        await expect(buildId).toHaveText('Build ID: 2')
        // A full page load clears the marker. Applying the foreign payload
        // client-side would keep it.
        expect(
          await browser.evaluate(() => (window as MarkedWindow).__beforeActionRedirect ?? null)
        ).toBe(null)
      }
    )
  })
})
