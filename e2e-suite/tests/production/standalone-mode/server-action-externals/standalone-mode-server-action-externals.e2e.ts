// Ported from test/production/standalone-mode/server-action-externals/standalone-mode-server-action-externals.test.ts
import type { ChildProcess } from 'node:child_process'
import { cp, readdir, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { findPort, initNextServerScript, killApp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const { dependencies } = JSON.parse(
  await readFile(
    path.join(
      import.meta.dirname,
      '../../../../../test/production/standalone-mode/server-action-externals/package.json'
    ),
    'utf8'
  )
)

// The external packages are only imported by a server action, so the
// standalone output only contains them if the route's trace includes them.
test.describe('standalone mode: server action externals', () => {
  let server: ChildProcess | undefined
  let appPort: number

  const next = createNextApp({
    source:
      'test/production/standalone-mode/server-action-externals/standalone-mode-server-action-externals.test.ts',
    setup: { dependencies, skipStart: true },
  })

  test.beforeAll(async () => {
    await next.start()
    await next.call('build')

    await rename(path.join(next.testDir, '.next/standalone'), path.join(next.testDir, 'standalone'))

    await cp(
      path.join(next.testDir, '.next/static'),
      path.join(next.testDir, 'standalone/.next/static'),
      { recursive: true }
    )

    // Remove everything else (including node_modules) so that the server can
    // only load what the file traces brought into the standalone output.
    for (const file of await readdir(next.testDir)) {
      if (file !== 'standalone') {
        await rm(path.join(next.testDir, file), { recursive: true, force: true })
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

  test('should execute a server action that uses external packages', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl: `http://localhost:${appPort}` })
    await browser.locator('button').click()

    const result = browser.locator('#result')
    await result.waitFor({ timeout: 5_000 })
    await expect(result).toHaveText('helloWorld', { timeout: 3_000 })
  })
})
