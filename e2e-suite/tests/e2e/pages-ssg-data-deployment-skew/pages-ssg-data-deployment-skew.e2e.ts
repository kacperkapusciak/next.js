// Ported from test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew.test.ts
import type { Server } from 'node:http'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import httpProxy from 'http-proxy'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import {
  findPort,
  launchChildServer,
  runTests,
  startProxy,
  stopChildServers,
  type ChildServer,
} from './pages-ssg-data-deployment-skew.util.ts'

const source = 'test/e2e/pages-ssg-data-deployment-skew/pages-ssg-data-deployment-skew.test.ts'

test.describe('pages ssg data deployment skew - hard navigate when a new deployment occurs', () => {
  if (process.platform === 'win32') {
    test('should skip this suite on Windows', () => {})
    return
  }

  if (isNextDev) {
    test.describe('development mode', () => {
      const next = createNextApp({ source, setup: { skipStart: true } })

      let proxyPort: number
      let should404Data = false
      let proxyServer: Server | undefined
      const running: ChildServer[] = []

      test.beforeAll(async () => {
        await next.start()
        const appPort = await findPort()
        running.push(await launchChildServer(next, ['dev', '-p', String(appPort)]))

        const target = httpProxy.createProxyServer({
          target: `http://localhost:${appPort}`,
        })
        const proxy = await startProxy((req, res) => {
          if (should404Data && req.url!.match(/\/_next\/data/)) {
            res.statusCode = 404
            res.end('not found')
            return
          }
          target.web(req, res)
        })
        proxyPort = proxy.port
        proxyServer = proxy.server
      })
      test.afterAll(async () => {
        await stopChildServers(running)
        proxyServer?.close()
        await next.stop()
      })

      runTests(
        next,
        () => proxyPort,
        (value) => {
          should404Data = value
        }
      )
    })
  }

  test.describe('header with deployment id', () => {
    const next = createNextApp({
      source,
      setup: {
        env: {
          // rely on skew protection when deployed
          NEXT_DEPLOYMENT_ID:
            process.env.NEXT_TEST_MODE === 'deploy' ? undefined : 'test-deployment-id',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // Deployment skew is hard to properly e2e deploy test, so this just checks for the header.
    test('header is set on data routes', async () => {
      const buildId = await next.get<string>('buildId')
      for (const route of ['/gsp', '/gssp']) {
        await fetch(next.url + route)
        const res = await fetch(`${next.url}/_next/data/${buildId}${route}.json`)

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toMatch(/^application\/json/)
        expect(res.headers.get('x-nextjs-deployment-id')).toBeTruthy()
      }
    })
  })
})
