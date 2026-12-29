import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import http from 'node:http'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import httpProxy from 'http-proxy'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { evaluate, waitForElement } from '../browser-wrapper.util.ts'

// Ported from test/e2e/pages-ssg-data-deployment-skew-test-utils.ts

const { findPort, killApp } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

export { findPort }

export function runTests(
  next: NextApp,
  getProxyPort: () => number,
  switchDeployment: (value: boolean) => void
) {
  for (const [from, to] of [
    ['index', 'gsp'],
    ['gsp', 'gssp'],
  ]) {
    test(`${from} to ${to}`, async ({ browser }) => {
      switchDeployment(false)
      await openPage(browser, next, from === 'index' ? '/' : `/${from}`, {
        baseUrl: `http://localhost:${getProxyPort()}`,
      })

      await browser.evaluate('window.beforeNav = 1')
      await waitForElement(browser, `#${from}`)

      switchDeployment(true)

      await evaluate(browser, `void window.next.router.push('/${to}')`)
      await waitForElement(browser, `#${to}`)

      expect(await browser.evaluate('window.beforeNav ?? null')).toBeFalsy()
    })
  }
}

export interface ChildServer {
  child: ChildProcess
  exit: Promise<unknown>
}

/**
 * `next.runCommand()` hands its child process to a callback, which cannot cross
 * to the host, so this spawns the same command here.
 */
export async function launchChildServer(
  next: NextApp,
  args: string[],
  env: Record<string, string> = {}
): Promise<ChildServer> {
  const child = spawn(
    'node',
    ['--no-deprecation', path.join(next.testDir, 'node_modules/next/dist/bin/next'), ...args],
    {
      cwd: next.testDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(await next.get<Record<string, string>>('env')),
        ...env,
        NODE_ENV: '' as 'test',
        __NEXT_TEST_MODE: 'e2e',
      },
    }
  )
  const exit = once(child, 'close')
  await new Promise<void>((resolve) => {
    const onOutput = (chunk: Buffer) => {
      if (/- Local:|✓ Ready|Ready in/i.test(chunk.toString())) resolve()
    }
    child.stdout.on('data', onOutput)
    child.stderr.on('data', onOutput)
    child.on('close', () => resolve())
  })
  return { child, exit }
}

export async function stopChildServers(servers: ChildServer[]) {
  for (const { child } of servers) {
    await killApp(child).catch(() => {})
  }
  await Promise.all(servers.map(({ exit }) => exit.catch(() => {})))
}

/** Starts a proxy on a free port that logs request and response errors. */
export async function startProxy(handle: http.RequestListener) {
  const port = await findPort()
  const server = http.createServer((req, res) => {
    req.on('error', (error) => console.error(error))
    res.on('error', (error) => console.error(error))
    handle(req, res)
  })
  await new Promise<void>((resolve) => {
    server.listen(port, () => resolve())
  })
  return { port, server }
}

interface ProductionOptions {
  source: string
  name: string
  NEXT_DEPLOYMENT_ID1?: string
  NEXT_DEPLOYMENT_ID2?: string
  OUTPUT_MODE?: string
}

export function registerProductionTests({
  source,
  name,
  NEXT_DEPLOYMENT_ID1,
  NEXT_DEPLOYMENT_ID2,
  OUTPUT_MODE,
}: ProductionOptions) {
  // This case switches between two local production builds.
  test.describe(
    'pages ssg data deployment skew - hard navigate when a new deployment occurs',
    { skip: forceGate('start && !windows') },
    () => {
      test.describe(`production mode ${name}`, () => {
        const next = createNextApp({
          source,
          setup: { skipStart: true, disableAutoSkewProtection: true },
        })

        let proxyPort: number
        let shouldSwitchDeployment = false
        let proxyServer: http.Server | undefined
        const running: ChildServer[] = []

        /** Builds one deployment and returns a proxy to its server. */
        async function deploy(distDir: string, deploymentId?: string) {
          const env: Record<string, string> = { DIST_DIR: distDir }
          if (deploymentId) env.NEXT_DEPLOYMENT_ID = deploymentId
          if (OUTPUT_MODE) env.OUTPUT_MODE = OUTPUT_MODE

          await next.call('build', { env })
          const appPort = await findPort()
          running.push(await launchChildServer(next, ['start', '-p', String(appPort)], env))
          return httpProxy.createProxyServer({ target: `http://localhost:${appPort}` })
        }

        test.beforeAll(async () => {
          await next.start()
          const proxy1 = await deploy('1', NEXT_DEPLOYMENT_ID1)
          const proxy2 = await deploy('2', NEXT_DEPLOYMENT_ID2)

          const proxy = await startProxy((req, res) => {
            const target = shouldSwitchDeployment ? proxy2 : proxy1
            target.web(req, res, undefined, (error) => console.error(error))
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
            shouldSwitchDeployment = value
          }
        )
      })
    }
  )
}
