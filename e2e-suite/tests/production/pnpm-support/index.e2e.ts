// Ported from test/production/pnpm-support/index.test.ts
// Sandbox: fresh
import type { ChildProcess } from 'node:child_process'
import { cp, rm } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { findPort, initNextServerScript, killApp } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const source = 'test/production/pnpm-support/index.test.ts'

test.describe('pnpm support', () => {
  test.describe('build with dependencies installed via pnpm', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          pages: fileRef('app/pages'),
          'next.config.js': fileRef('app/next.config.js'),
        },
        packageJson: {
          scripts: {
            build: 'next build',
            start: 'next start',
          },
        },
        buildCommand: 'pnpm run build',
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should build with dependencies installed via pnpm', async () => {
      expect(await next.call<string>('readFile', 'pnpm-lock.yaml')).toBeTruthy()

      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)

      const html = await (await fetch(next.url + '/')).text()
      expect(html).toContain('Hello World')

      const manifest: { files: string[] } = JSON.parse(
        await next.call<string>('readFile', '.next/next-server.js.nft.json')
      )
      for (const ignore of ['next/dist/pages', '.wasm', 'compiled/@ampproject']) {
        expect(
          manifest.files.some((file) => file.includes(ignore)),
          `no file in the manifest matches ${ignore}`
        ).toBe(false)
      }
    })
  })

  test.describe('standalone mode with client-side JS', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          pages: fileRef('app-multi-page/pages'),
          'pnpm-workspace.yaml': fileRef('app-multi-page/pnpm-workspace.yaml'),
          'next.config.js': fileRef('app-multi-page/next.config.js'),
        },
        packageJson: {
          scripts: {
            dev: 'next dev',
            build: 'next build',
            start: 'next start',
          },
        },
        buildCommand: 'pnpm run build',
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should execute client-side JS on each page in output: "standalone"', async ({
      browser,
    }) => {
      await next.call('stop')
      expect(await next.get<string>('cliOutput')).toMatch(/Compiled successfully/)

      let server: ChildProcess | undefined
      try {
        const appPort = await findPort()
        const standaloneDir = path.join(
          next.testDir,
          '.next/standalone/',
          path.basename(next.testDir)
        )

        // simulate what happens in a Dockerfile
        await rm(path.join(next.testDir, 'node_modules'), { recursive: true, force: true })
        await cp(
          path.join(next.testDir, './.next/static'),
          path.join(standaloneDir, './.next/static'),
          { recursive: true, force: true }
        )
        server = await initNextServerScript(
          path.join(standaloneDir, 'server.js'),
          /- Local:/,
          {
            ...process.env,
            PORT: String(appPort),
          },
          undefined,
          {
            cwd: standaloneDir,
          }
        )

        const baseUrl = `http://localhost:${appPort}`
        await (await fetch(baseUrl + '/')).text()

        await openPage(browser, next, '/', { baseUrl, waitHydration: false })
        await browser.locator('#world').waitFor({ timeout: 10_000 })
        await expect(browser.locator('#world')).toHaveText('World')

        await openPage(browser, next, '/about', { baseUrl, waitHydration: false })
        await browser.locator('#world').waitFor({ timeout: 10_000 })
        await expect(browser.locator('#world')).toHaveText('World')
      } finally {
        if (server) {
          await killApp(server)
        }
      }
    })
  })
})
