// Ported from test/e2e/turbopack-css-node-process-no-loopback/index.test.ts
// Sandbox: fresh
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// Turbopack runs PostCSS in Node.js side processes. They talk to the Rust
// process over a channel they inherit as their stdin rather than over a local
// TCP connection, so that this works in sandboxes that block local networking.
// The preload denies connections to local ports in every Node.js process of the
// build. It runs in a local child process, not a deployment.
test.describe(
  'turbopack css node process without loopback',
  { skip: forceGate('!deploy') || forceGate('turbopack') },
  () => {
    const next = createNextApp({
      source: 'test/e2e/turbopack-css-node-process-no-loopback/index.test.ts',
      setup: { files: fileRef('fixture'), skipStart: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('runs PostCSS when the side process cannot connect to a local port', async ({
      browser,
    }) => {
      const env = {
        NODE_OPTIONS: `--require "${path.join(next.testDir, 'deny-local-port-connect.js')}"`,
      }

      if (next.isNextDev) {
        await next.call('start', { env })
      } else {
        const result = await next.call<{ exitCode: number }>('build', { env })
        expect(result.exitCode).toBe(0)
        // Serving the build doesn't run PostCSS, so it doesn't need the preload.
        await next.call('start', { skipBuild: true })
      }

      await openPage(browser, next, '/')
      expect(
        await browser.evaluate(() =>
          getComputedStyle(document.querySelector('.hello')!)
            .getPropertyValue('--postcss-ran')
            .trim()
        )
      ).toBe('yes')
      expect(await next.get<string>('cliOutput')).not.toContain('ENETUNREACH')
    })
  }
)
