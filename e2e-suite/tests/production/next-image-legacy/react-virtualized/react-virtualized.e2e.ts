// Ported from test/production/next-image-legacy/react-virtualized/react-virtualized.test.ts
// Sandbox: fresh
import { spawn, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// This suite controls the local build lifecycle directly, which deployment tests cannot reproduce.
test.describe(
  'react-virtualized wrapping next/legacy/image',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source: 'test/production/next-image-legacy/react-virtualized/react-virtualized.test.ts',
      setup: {
        skipStart: true,
        dependencies: {
          'react-virtualized': '9.22.6',
          'http-proxy': '1.18.1',
        },
      },
    })

    let proxyChild: ChildProcess | undefined
    let proxyPort: number

    async function getCancelCount() {
      const res = await fetch(`http://localhost:${proxyPort}/_test/cancel-count`)
      const data = (await res.json()) as { cancelCount: number }
      return data.cancelCount
    }

    test.beforeAll(async () => {
      await next.start()
      await next.call('build')
      await next.call('start')

      const child = spawn(
        process.execPath,
        [join(next.testDir, 'server.js'), next.url, '0', '3000'],
        { stdio: ['ignore', 'pipe', 'inherit'] }
      )
      proxyChild = child

      proxyPort = await new Promise<number>((resolve, reject) => {
        let buf = ''
        const onData = (chunk: Buffer) => {
          buf += chunk.toString()
          const m = buf.match(/__PORT__:(\d+)/)
          if (m) {
            child.stdout.off('data', onData)
            resolve(Number(m[1]))
          }
        }
        child.stdout.on('data', onData)
        child.once('exit', (code) => {
          reject(new Error(`proxy server exited early with code ${code}`))
        })
      })
    })

    test.afterAll(async () => {
      proxyChild?.kill()
      await next.stop()
    })

    test('should not cancel requests for images', async ({ browser }) => {
      // TODO: this test doesnt work unless we can set `disableCache: true`
      await openPage(browser, next, '/', {
        baseUrl: `http://localhost:${proxyPort}`,
        disableCache: true,
      })
      expect(await getCancelCount()).toBe(0)
      await browser.evaluate('window.scrollTo({ top: 100, behavior: "smooth" })')
      await wait(100)
      expect(await getCancelCount()).toBe(0)
      await browser.evaluate('window.scrollTo({ top: 200, behavior: "smooth" })')
      await wait(200)
      expect(await getCancelCount()).toBe(0)
      await browser.evaluate('window.scrollTo({ top: 300, behavior: "smooth" })')
      await wait(300)
      expect(await getCancelCount()).toBe(0)
    })
  }
)
