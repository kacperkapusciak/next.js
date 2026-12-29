// Ported from test/e2e/repeated-slashes/repeated-slashes.test.ts
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { runTests, startStaticServer, stopApp } from './repeated-slashes.util.ts'

const source = 'test/e2e/repeated-slashes/repeated-slashes.test.ts'

test.describe('404 handling', () => {
  test.describe('custom _error', () => {
    // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
    // It likely mutates files in the isolated local fixture after setup.
    test.describe('server mode', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('app') } })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      runTests({ next, isDev: isNextDev, isPages404: false })
    })

    test.describe('export mode', { skip: forceGate('start') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('app'), skipStart: true } })

      let staticServer: Awaited<ReturnType<typeof startStaticServer>> | undefined
      let staticPort: number

      test.beforeAll(async () => {
        await next.start()
        if (isNextDev) return

        await next.patchFile('next.config.js', `module.exports = { output: 'export' }`)
        await next.call('build')
        staticServer = await startStaticServer(
          path.join(next.testDir, 'out'),
          path.join(next.testDir, 'out/404.html')
        )
        staticPort = (staticServer.address() as AddressInfo).port
      })
      test.afterAll(async () => {
        if (staticServer) await stopApp(staticServer)
        await next.stop()
      })

      if (isNextDev) {
        test('no-op in dev', () => {})
        return
      }

      runTests({
        next,
        isExport: true,
        isPages404: false,
        getPort: () => staticPort,
      })
    })
  })
})
