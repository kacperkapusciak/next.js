// Ported from test/e2e/repeated-slashes/repeated-slashes-pages-404.test.ts
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { runTests, startStaticServer, stopApp } from './repeated-slashes.util.ts'

const source = 'test/e2e/repeated-slashes/repeated-slashes-pages-404.test.ts'

const custom404 = `
  if (typeof window !== 'undefined') {
    window.errorLoad = true
  }
  export default function Page() {
    return <p id='error'>custom 404</p>
  }
`

test.describe('404 handling', () => {
  test.describe('pages/404', () => {
    // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
    // It likely mutates files in the isolated local fixture after setup.
    test.describe('server mode', { skip: forceGate('!deploy') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('app'), skipStart: true } })
      test.beforeAll(async () => {
        await next.start()
        await next.call('deleteFile', 'pages/_error.js')
        await next.patchFile('pages/404.js', custom404)

        if (!isNextDev) {
          await next.call('build')
        }
        await next.call('start')
      })
      test.afterAll(() => next.stop())

      runTests({ next, isDev: isNextDev, isPages404: true })
    })

    test.describe('pages/404 export mode', { skip: forceGate('start') }, () => {
      const next = createNextApp({ source, setup: { files: fileRef('app'), skipStart: true } })

      let staticServer: Awaited<ReturnType<typeof startStaticServer>> | undefined
      let staticPort: number

      test.beforeAll(async () => {
        await next.start()
        if (isNextDev) return

        await next.call('deleteFile', 'pages/_error.js')
        await next.patchFile('pages/404.js', custom404)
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
        isPages404: true,
        getPort: () => staticPort,
      })
    })
  })
})
