// Ported from test/e2e/node-fetch-keep-alive/node-fetch-keep-alive.test.ts
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText } from '../element-reads.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// Vercel deployment fails to build/deploy this fixture in CI; skip in deploy mode.
test.describe('fetch-keep-alive', { skip: forceGate('!deploy') }, () => {
  let mockServer: Server

  const env: Record<string, string> = {}
  const next = createNextApp({
    source: 'test/e2e/node-fetch-keep-alive/node-fetch-keep-alive.test.ts',
    setup: { env },
  })

  test.beforeAll(async () => {
    mockServer = createServer((req, res) => {
      const { connection } = req.headers
      res.end(JSON.stringify({ connection }))
    })
    await new Promise<void>((resolve, reject) => {
      mockServer.once('error', reject)
      mockServer.listen(0, '127.0.0.1', resolve)
    })
    env.TEST_SERVER_URL = `http://127.0.0.1:${(mockServer.address() as AddressInfo).port}`
    await next.start()
  })

  test.afterAll(async () => {
    await next.stop()
    if (mockServer) {
      await new Promise<void>((resolve, reject) => {
        mockServer.close((error) => (error ? reject(error) : resolve()))
      })
    }
  })

  test('should send keep-alive for json API', async () => {
    const res = await fetch(next.url + '/api/json')
    const obj = await res.json()
    expect(obj).toEqual({ connection: 'keep-alive' })
  })

  test('should send keep-alive for getStaticProps', async ({ browser }) => {
    await openPage(browser, next, '/ssg')
    const props = await readText(browser, '#props')
    const obj = JSON.parse(props)
    expect(obj).toEqual({ connection: 'keep-alive' })
  })

  test('should send keep-alive for getStaticPaths', async ({ browser }) => {
    await openPage(browser, next, '/blog/first')
    const props = await readText(browser, '#props')
    const obj = JSON.parse(props)
    expect(obj).toEqual({ slug: 'first' })
  })

  test('should send keep-alive for getServerSideProps', async ({ browser }) => {
    await openPage(browser, next, '/ssr')
    const props = await readText(browser, '#props')
    const obj = JSON.parse(props)
    expect(obj).toEqual({ connection: 'keep-alive' })
  })
})
