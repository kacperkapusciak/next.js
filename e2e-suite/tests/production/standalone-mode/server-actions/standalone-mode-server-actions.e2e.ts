// Ported from test/production/standalone-mode/server-actions/standalone-mode-server-actions.test.ts
import type { ChildProcess } from 'node:child_process'
import { cp, readdir, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { findPort, initNextServerScript, killApp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('standalone mode: server actions', () => {
  let server: ChildProcess | undefined
  let appPort: number

  const next = createNextApp({
    source: 'test/production/standalone-mode/server-actions/standalone-mode-server-actions.test.ts',
    setup: { skipStart: true },
  })

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')

    await rename(path.join(next.testDir, '.next/standalone'), path.join(next.testDir, 'standalone'))

    await cp(path.join(next.testDir, 'public'), path.join(next.testDir, 'standalone/public'), {
      recursive: true,
    })

    await cp(
      path.join(next.testDir, '.next/static'),
      path.join(next.testDir, 'standalone/.next/static'),
      { recursive: true }
    )

    for (const file of await readdir(next.testDir)) {
      if (file !== 'standalone') {
        await rm(path.join(next.testDir, file), { recursive: true, force: true })
        console.log('removed', file)
      }
    }

    const testServer = path.join(next.testDir, 'standalone/server.js')
    appPort = await findPort()
    server = await initNextServerScript(testServer, /- Local:/, {
      ...process.env,
      ...(await next.get<Record<string, string>>('env')),
      HOSTNAME: '::',
      PORT: '' + appPort,
    })
  })

  test.afterAll(async () => {
    if (server) {
      await killApp(server)
    }
    await next.stop()
  })

  test('should be able to execute server actions', async ({ browser }) => {
    await openPage(browser, next, '/world', { baseUrl: `http://localhost:${appPort}` })
    await browser.locator('button').click()

    await expect(browser.locator('#result')).toHaveText('hello world')
  })

  test('should be able to execute MPA server actions', async ({ browser }) => {
    await openPage(browser, next, '/world', {
      baseUrl: `http://localhost:${appPort}`,
      disableJavaScript: true,
    })

    await browser.locator('button').click()

    await expect(browser.locator('#result')).toHaveText('hello world')
  })
})
