// Ported from test/e2e/app-dir/proxy-runtime/proxy-runtime.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'

test.describe('proxy-runtime', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/proxy-runtime/proxy-runtime.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // `getBuildError()` stops capturing at Vercel's
  // `Error: Command "..." exited with N` line. Other hosts don't print it, so
  // anything they log after the build error would end up in the snapshot.
  test(
    'should error when proxy file has runtime config export',
    { skip: forceGate('!deploy || vercel'), timeout: 240_000 },
    async ({ browser }) => {
      if (isNextDev) {
        await next.call('start').catch(() => {})
        // Use .catch() because Turbopack errors during compile and exits before runtime.
        await openPage(browser, next, '/').catch(() => {})
      } else {
        const error = await next.call('start').then(
          () => undefined,
          (reason: unknown) => reason
        )
        expect(error).toBeDefined()
      }
      const cliOutput = await next.get<string>('cliOutput')

      // TODO: Investigate why in dev-turbo, the error is shown in the browser console, not CLI output.
      if (isTurbopack && !isNextDev) {
        await expectInlineSnapshot(
          getBuildError(cliOutput),
          `
       "Error: Turbopack build failed with 1 error:
       ./proxy.ts:3:14
       Error: Next.js can't recognize the exported \`config\` field in route. Proxy does not support Edge runtime.
       1 | export default function () {}
       2 |
       > 3 | export const config = { runtime: 'edge' }
       |              ^^^^^^
       4 |
       The exported configuration object in a source file needs to have a very specific format from which some properties can be statically parsed at compiled-time.
       https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config
       at printBuildErrors (<next-internal>)"
      `
        )
      } else {
        expect(cliOutput).toContain(
          `Route segment config is not allowed in Proxy file at "./proxy.ts". Proxy always runs on Node.js runtime. Learn more: https://nextjs.org/docs/messages/middleware-to-proxy`
        )
      }

      if (isNextDev) await next.call('stop')
    }
  )
})

// Deployment logs prefix every line with a timestamp, drop code-frame
// indentation, and can omit blank lines, so the same normalization is applied
// in all modes to keep a single snapshot.
function getBuildError(cliOutput: string): string {
  const lines: string[] = []
  let capturing = false

  for (const rawLine of stripAnsi(cliOutput).split('\n')) {
    const line = rawLine
      .replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z {2}/, '')
      .trim()

    // Package-manager and Vercel command failures are not compiler output.
    if (
      /^(?:\[ELIFECYCLE\]\s|Error: (?:\[BUILD_UTILS_SPAWN_\d+\] )?Command .* exited with \d+$)/.test(
        line
      )
    ) {
      break
    }

    if (capturing) {
      if (line.includes('at turbopackBuild')) {
        break
      }

      if (line) {
        lines.push(
          // Framework frames are intentionally printed unsourcemapped (the
          // build process has no source maps); their install-specific paths
          // are not stable.
          line.replace(
            /(at (?:async )?[\w$.]+) \([^)]*node_modules\/next\/dist[^)]*\)/,
            '$1 (<next-internal>)'
          )
        )
      }
    } else if (line.includes('Build error occurred')) {
      capturing = true
    }
  }

  return lines.join('\n')
}
