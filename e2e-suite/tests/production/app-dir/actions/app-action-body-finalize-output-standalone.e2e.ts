// Ported from test/production/app-dir/actions/app-action-body-finalize-output-standalone.test.ts
import type { ChildProcess } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import fs from 'fs-extra'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { findPort, initNextServerScript, killApp } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('app-dir action body finalize with nodejs middleware and output-standalone', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/actions/app-action-body-finalize-output-standalone.test.ts',
    setup: { skipStart: true },
  })

  let server: ChildProcess | undefined
  let appPort: number
  let tmpFolder: string

  test.beforeAll(async () => {
    await next.start()
    tmpFolder = path.join(os.tmpdir(), 'next-standalone-' + Date.now())
    await fs.mkdirp(tmpFolder)

    await next.call('build')
    await next.patchFile(
      '.next/standalone/node_modules/next/dist/server/body-streams.js',
      (content) => {
        return content!.replace(
          'async finalize () {',
          'async finalize () { \nawait new Promise((resolve) => setTimeout(resolve, (Math.random() * 1000) + 1000));\n'
        )
      }
    )

    const distFolder = path.join(tmpFolder, 'test')
    await fs.move(path.join(next.testDir, '.next/standalone'), distFolder)
    await fs.move(path.join(next.testDir, '.next/static'), path.join(distFolder, '.next/static'))

    const testServer = path.join(distFolder, 'server.js')
    appPort = await findPort()
    server = await initNextServerScript(
      testServer,
      /- Local:/,
      {
        ...process.env,
        PORT: appPort.toString(),
      },
      undefined,
      {
        cwd: distFolder,
      }
    )
  })

  test.afterAll(async () => {
    if (server) await killApp(server)
    if (!process.env.NEXT_TEST_SKIP_CLEANUP) {
      await fs.remove(tmpFolder).catch(console.error)
    }
    await next.stop()
  })

  test('should handle large payload through server action after nodejs middleware with delayed body finalize', async ({
    browser,
  }) => {
    await openPage(browser, next, '/body-finalize', { baseUrl: `http://localhost:${appPort}` })

    await browser.locator('#submit-large').click({ timeout: 5_000 })
    await browser.locator('#result').waitFor({ timeout: 5_000 })
    await expect(async () => {
      const resultText = await browser.locator('#result').textContent()
      const result = JSON.parse(resultText!)

      expect(result.success).toBe(true)
      expect(result.count).toBe(10 * 1024)
      expect(result.firstId).toBe(0)
      expect(result.lastId).toBe(10 * 1024 - 1)
    }).toPass({ timeout: 3_000 })
  })
})
