// Ported from test/development/lockfile/lockfile.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import execa from 'execa'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('lockfile', () => {
  const next = createNextApp({
    source: 'test/development/lockfile/lockfile.test.ts',
    setup: { nextConfig: { experimental: { requestInsights: true } } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const portMode of ['default', 'explicit', 'fallback'] as const) {
    test(`rejects a second dev server without announcing its ${portMode} port`, async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('p').first()).toHaveText('Page')

      // Verify lockfile was created with server info inside it
      // With isolatedDevBuild (default), distDir is .next/dev
      const distDir = path.join(next.testDir, '.next', 'dev')
      const lockfilePath = path.join(distDir, 'lock')
      expect(fs.existsSync(lockfilePath)).toBe(true)

      // Read server info from the lockfile itself
      const serverInfo = JSON.parse(fs.readFileSync(lockfilePath, 'utf-8'))
      expect(serverInfo).toMatchObject({
        pid: expect.any(Number),
        port: expect.any(Number),
        hostname: expect.any(String),
        appUrl: expect.any(String),
        startedAt: expect.any(Number),
      })

      // Try to start another dev server - should fail with helpful error
      const { stdout, stderr, exitCode } = await execa(
        portMode === 'fallback' ? process.execPath : 'pnpm',
        portMode === 'fallback'
          ? [
              '-e',
              // Exercise automatic port retry without depending on port 3000
              // being available for the first server in the test environment.
              `require('next/dist/server/lib/start-server').startServer({
              dir: process.cwd(),
              port: ${await next.get<string>('appPort')},
              isDev: true,
              allowRetry: true,
            })`,
            ]
          : [
              'next',
              'dev',
              ...(isRspack ? [] : [isTurbopack ? '--turbopack' : '--webpack']),
              ...(portMode === 'explicit' ? ['--port', '0'] : []),
            ],
        {
          cwd: next.testDir,
          env: {
            ...(await next.get<Record<string, string>>('env')),
            NODE_ENV: 'development',
            TURBOPACK: isTurbopack ? '1' : undefined,
          },
          reject: false,
        }
      )

      const output = stripAnsi(stdout + stderr)

      // Match the whole error message pattern with fuzzy matching for dynamic parts
      // The kill command varies by platform: `kill <pid>` on Unix, `taskkill /PID <pid> /F` on Windows
      const killPattern =
        process.platform === 'win32'
          ? 'or run taskkill /PID \\d+ /F to stop it and start a new one\\.'
          : 'or run kill \\d+ to stop it and start a new one\\.'
      const errorPattern = new RegExp(
        'Another next dev server is already running\\.\\s*' +
          '- Local:\\s+http://[^\\s]+\\s+' +
          '- PID:\\s+\\d+\\s+' +
          '- Dir:\\s+[^\\s]+\\s+' +
          '- Log:\\s+\\.next/dev/logs/next-development\\.log\\s+' +
          'You can access the existing server at http://[^\\s]+,\\s+' +
          killPattern
      )
      expect(output).toMatch(errorPattern)
      expect(output).not.toContain('Ready in')
      expect(output).not.toContain('using available port')
      expect(output.match(/- Local:/g)).toHaveLength(1)
      expect(exitCode).toBe(1)

      // Make sure the other instance of `next dev` didn't mess anything up
      await browser.reload()
      await expect(browser.locator('p').first()).toHaveText('Page')
    })
  }

  test('names the process that holds an explicitly chosen port', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('Page')

    // The port is taken before the build directory lock is checked, so this
    // server never reaches the "already running" message above.
    const appPort = await next.get<string>('appPort')
    const { stdout, stderr, exitCode } = await execa(
      'pnpm',
      [
        'next',
        'dev',
        ...(isRspack ? [] : [isTurbopack ? '--turbopack' : '--webpack']),
        '--port',
        String(appPort),
      ],
      {
        cwd: next.testDir,
        env: {
          ...(await next.get<Record<string, string>>('env')),
          NODE_ENV: 'development',
          TURBOPACK: isTurbopack ? '1' : undefined,
        },
        reject: false,
      }
    )

    const output = stripAnsi(stdout + stderr)

    // The process lookup can come back empty, for example without `lsof`.
    expect(output).toMatch(
      new RegExp(`Port ${appPort} is already in use by (process \\d+|another process)\\.`)
    )
    expect(output).toContain('--port')
    expect(output).not.toContain('Failed to start server')
    expect(output).not.toContain('Ready in')
    expect(output).not.toContain('- Local:')
    expect(exitCode).toBe(1)

    await browser.reload()
    await expect(browser.locator('p').first()).toHaveText('Page')
  })
})
