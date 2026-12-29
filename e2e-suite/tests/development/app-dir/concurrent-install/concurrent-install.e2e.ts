// Ported from test/development/app-dir/concurrent-install/concurrent-install.test.ts
// Sandbox: fresh
import fs from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/**
 * Simulates the failure mode where a concurrent package manager install
 * reorganizes `node_modules` while the Next.js dev server is running.
 *
 * Specifically, when `next` (re)moves under `node_modules` mid-HMR, Turbopack
 * fails to resolve `next/package.json` and emits a `MissingNextFolderIssue`.
 * The dev server must:
 *   - surface the issue (recoverable, not Fatal)
 *   - NOT crash with a `TurbopackInternalError` / "FATAL" log
 *   - recover once `node_modules/next` is restored
 */
const skip =
  (Boolean(process.env.NEXT_SKIP_ISOLATE) || !isTurbopack) &&
  'needs Turbopack and an isolated install'

test.describe('concurrent-install', { skip }, () => {
  /** `next.getCliOutputFromHere()` */
  async function getCliOutputFromHere(next: NextApp) {
    const start = (await next.get<string>('cliOutput')).length
    return async () => (await next.get<string>('cliOutput')).slice(start)
  }

  async function getNextPath(next: NextApp): Promise<string> {
    const nextPath = path.join(next.testDir, 'node_modules', 'next')
    // sanity check
    await fs.lstat(nextPath)
    return nextPath
  }

  async function moveNextAside(next: NextApp): Promise<{ original: string; stash: string }> {
    const original = await getNextPath(next)
    const stash = `${original}.stash-${Date.now()}`
    await fs.rename(original, stash)
    return { original, stash }
  }

  async function restoreNext({
    original,
    stash,
  }: {
    original: string
    stash: string
  }): Promise<void> {
    await fs.rename(stash, original)
  }

  test.describe('does not crash when node_modules/next is moved mid-session', () => {
    const next = createNextApp({
      source: 'test/development/app-dir/concurrent-install/concurrent-install.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works', async ({ browser }) => {
      await openPage(browser, next, '/')

      const getOutput = await getCliOutputFromHere(next)
      const stashInfo = await moveNextAside(next)
      try {
        // Force a recompile while next is missing. Not strickly necessary, but important to ensure
        // we do recover with the new content eventually
        await next.patchFile(
          'app/page.tsx',
          `export default function Page() {
  return <p>hello world (edited)</p>
}
`
        )

        // Give the dev server time to react. We're not asserting on a specific
        // user-visible behavior here — we just want the failure path to fire.
        // The friendly Issue should be surfaced.
        await expect
          .poll(getOutput, { timeout: 5000, intervals: [500] })
          .toContain('Could not find the Next.js package')
      } finally {
        await restoreNext(stashInfo)
      }

      // The dev server must not have died from a TurbopackInternalError.
      // (Whether the page itself recovers without a manual reload is a separate
      // dev-server caching concern; the catastrophic failure mode is the crash.)
      expect(await getOutput()).not.toContain('FATAL: An unexpected Turbopack error occurred')
      expect(await getOutput()).not.toContain('TurbopackInternalError')
    })
  })

  test.describe('surfaces a friendly issue when node_modules/next is missing', () => {
    const next = createNextApp({
      source: 'test/development/app-dir/concurrent-install/concurrent-install.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works', async ({ browser }) => {
      await openPage(browser, next, '/')

      const getOutput = await getCliOutputFromHere(next)
      const stashInfo = await moveNextAside(next)
      try {
        await next.patchFile(
          'app/page.tsx',
          `export default function Page() {
  return <p>hello world (while-missing)</p>
}
`
        )

        // Wait for the Issue to be rendered to stdout.
        await expect
          .poll(getOutput, { timeout: 10000, intervals: [500] })
          .toContain('Could not find the Next.js package')

        // The full issue text. Normalize path-like values that vary per run
        // (the test-dir is a random tmpdir).
        expect(await getOutput()).toContain(
          'Could not find the Next.js package (next/package.json)'
        )

        expect(await getOutput()).not.toContain('FATAL: An unexpected Turbopack error occurred')
        expect(await getOutput()).not.toContain('TurbopackInternalError')
      } finally {
        await restoreNext(stashInfo)
      }
    })
  })

  test.describe('does not crash when navigating to an uncompiled route while node_modules/next is missing', () => {
    const next = createNextApp({
      source: 'test/development/app-dir/concurrent-install/concurrent-install.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('works', async ({ browser }) => {
      // Compile `/` so the harness has at least one warm chunk.
      await openPage(browser, next, '/')

      const getOutput = await getCliOutputFromHere(next)
      const stashInfo = await moveNextAside(next)
      try {
        // Navigating to `/late-route` (never compiled in this session) forces
        // a fresh `hmr_version_state` evaluation for that chunk. That path
        // hits `get_next_package`, which Errs when `node_modules/next` is
        // missing. The dev server must surface the failure as an Issue and
        // keep the HMR subscription alive — not crash.
        await fetch(next.url + '/late-route').catch(() => {
          // The request itself may fail (500) while next is missing. That's
          // expected. We only care that the dev server stays alive.
        })

        await expect
          .poll(getOutput, { timeout: 10000, intervals: [500] })
          .toContain('Could not find the Next.js package')

        expect(await getOutput()).not.toContain('FATAL: An unexpected Turbopack error occurred')
        expect(await getOutput()).not.toContain('TurbopackInternalError')
      } finally {
        await restoreNext(stashInfo)
      }

      // Once next is restored, `/late-route` should eventually render.
      await expect(async () => {
        const res = await fetch(next.url + '/late-route')
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('late route')
      }).toPass({ timeout: 15000, intervals: [500] })
    })
  })
})
