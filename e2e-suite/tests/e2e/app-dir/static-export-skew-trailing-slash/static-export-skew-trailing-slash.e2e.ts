// Ported from test/e2e/app-dir/static-export-skew-trailing-slash/static-export-skew-trailing-slash.test.ts
// Sandbox: fresh
import { readFileSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
// @ts-expect-error: the fixture has no types
import { createExportServer } from '../../../../../test/e2e/app-dir/static-export-skew-trailing-slash/server.mjs'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

test.describe('static-export-skew-trailing-slash', { skip: forceGate('start') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/static-export-skew-trailing-slash/static-export-skew-trailing-slash.test.ts',
    setup: {
      skipStart: true,
      disableAutoSkewProtection: true,
    },
  })

  let port: number
  let server: Server | undefined
  const requests: string[] = []

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')

    const targetFlightPath = join(next.testDir, 'out/target/index.txt')
    const targetFlight = readFileSync(targetFlightPath, 'utf8')
    const currentBuildId = '"b":"current-build-id"'
    if (!targetFlight.includes(currentBuildId)) {
      throw new Error('Could not find the current build ID in target RSC data')
    }
    writeFileSync(targetFlightPath, targetFlight.replace(currentBuildId, '"b":"foreign-build-id"'))

    const exportServer: Server = createExportServer(join(next.testDir, 'out'), requests)
    server = exportServer
    await new Promise<void>((resolve) => exportServer.listen(0, resolve))
    port = (exportServer.address() as AddressInfo).port
  })

  test.afterAll(async () => {
    server?.close()
    await next.stop()
  })

  test('preserves the trailing slash during an MPA fallback', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl: `http://localhost:${port}` })

    await (await element(browser, '#target-link')).click()
    await element(browser, '#target-page', 10_000)

    await expect
      .poll(async () => new URL(await browser.url()).pathname, { timeout: 3_000 })
      .toBe('/target/')

    expect(requests).toContain('/target/index.txt')
    expect(
      requests.filter((pathname) => pathname === '/target' || pathname === '/target/')
    ).toEqual(['/target/'])
  })
})
