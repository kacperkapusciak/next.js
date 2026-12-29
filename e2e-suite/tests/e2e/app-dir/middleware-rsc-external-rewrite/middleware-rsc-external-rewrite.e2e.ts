// Ported from test/e2e/app-dir/middleware-rsc-external-rewrite/middleware-rsc-external-rewrite.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

interface ExternalServer {
  cleanup: () => Promise<void>
  getReceivedRequests: () => Array<{ url: string; method: string }>
}

const { findPort } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const { startExternalServer } = await loadRepoHelper<{
  startExternalServer: (port: number) => Promise<ExternalServer>
}>('test/e2e/app-dir/middleware-rsc-external-rewrite/external-server.mjs')

// This suite starts an external test server on a local port, which a deployed
// application could not reach, and owns its production build/start lifecycle.
test.describe('middleware RSC external rewrite', { skip: forceGate('start') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/middleware-rsc-external-rewrite/middleware-rsc-external-rewrite.test.ts',
    setup: { skipStart: true },
  })

  let externalServerManager: ExternalServer | undefined

  test.beforeAll(async () => {
    const externalPort = await findPort()
    externalServerManager = await startExternalServer(externalPort)
    await next.start()
    await next.call('start', { env: { EXTERNAL_SERVER_PORT: String(externalPort) } })
  })

  test.afterAll(async () => {
    await next.stop()
    await externalServerManager?.cleanup()
  })

  test('should forward _rsc parameter to external server on RSC navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.locator('#home-content').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#home-content')).toContainText('This is the home page')

    await browser.locator('#about-link').click({ timeout: 5_000 })

    await browser.locator('#external-response').waitFor({ timeout: 5_000 })

    const rscRequests = externalServerManager!
      .getReceivedRequests()
      .filter((req) => req.url.includes('_rsc='))

    expect(rscRequests.length).toBeGreaterThan(0)

    await expect(browser.locator('#external-response')).toHaveText(
      'External server handled the request'
    )
  })
})
