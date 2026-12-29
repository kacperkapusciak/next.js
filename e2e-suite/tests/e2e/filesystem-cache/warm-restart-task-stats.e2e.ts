// Ported from test/e2e/filesystem-cache/warm-restart-task-stats.test.ts
// Sandbox: fresh
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../support/overlay.ts'

const { getPnpmRealpathWorkaround } = await loadRepoHelper<
  typeof import('../../../../test/lib/pnpm-realpath-workaround.ts')
>('test/lib/pnpm-realpath-workaround.ts')

// Regression guard for warm-cache work: after one cold cycle, run a warm
// cycle and snapshot the set of turbo-tasks functions that had any cache
// miss. If a task previously cached (e.g. via a persistable entries map)
// regresses to recomputing on warm restart, this snapshot will change and
// fail the test.
//
// When the snapshot moves:
//   - FEWER entries → that's a win. Run with `-u` and commit the new snapshot.
//   - MORE entries → something is recomputing on warm start. Investigate
//                    before updating.
//
// Dev and start (build) snapshots are kept separate because the warm graphs
// differ: dev brings up HMR/Fast Refresh infra that build doesn't.

interface TaskFunctionStatistics {
  cache_hit: number
  cache_miss: number
}
type TaskStats = Record<string, TaskFunctionStatistics>

const STATS_RELATIVE_PATH = '.next/warm-restart-task-stats.json'

test.describe(
  'warm-restart task statistics',
  { skip: forceGate('!deploy') || forceGate('turbopack') },
  () => {
    const env = {
      ENABLE_CACHING: '1',
      TURBO_ENGINE_IGNORE_DIRTY: '1',
      TURBO_ENGINE_SNAPSHOT_IDLE_TIMEOUT_MILLIS: '1000',
      // Persist even tiny snapshots so the test doesn't depend on the
      // minimum-compilation-time threshold.
      TURBO_ENGINE_SNAPSHOT_MIN_ACTIVE_TIME_MILLIS: '0',
      NEXT_TURBOPACK_TASK_STATISTICS: STATS_RELATIVE_PATH,
      // Wait for turbo-tasks to persist the cache before the dev process exits.
      __NEXT_DEV_WAIT_FOR_TURBOPACK_SHUTDOWN: '1',
    }

    const next = createNextApp({
      source: 'test/e2e/filesystem-cache/warm-restart-task-stats.test.ts',
      setup: {
        overrideFiles: getPnpmRealpathWorkaround(),
        env,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function stop() {
      if (isNextDev) {
        // SIGTERM (not the harness default SIGKILL) so the dev server gets
        // to run its cleanup and settle the Turbopack cache.
        await next.call('stop', 'SIGTERM')
      } else {
        await next.call('stop')
      }
    }

    async function readMissedTaskNames(): Promise<string[]> {
      const absPath = path.join(next.testDir, STATS_RELATIVE_PATH)
      const raw = await readFile(absPath, 'utf8')
      const stats = JSON.parse(raw) as TaskStats
      const misses: string[] = []
      for (const [name, s] of Object.entries(stats)) {
        if (s.cache_miss > 0) misses.push(name)
      }
      // Turbopack sorts on the Rust side, but sort again here to be robust
      // against the JSON parser's object iteration order.
      misses.sort()
      return misses
    }

    test(
      'snapshot of tasks with cache misses on warm dev restart',
      { skip: forceGate('dev'), timeout: 180_000 },
      async ({ browser }) => {
        // Cycle 1: the harness already auto-started; perform a request so the
        // SSR/Node chunk work runs and gets persisted on shutdown.
        async function runDevCycle() {
          await openPage(browser, next, '/')
          // Wait for actual rendered content before declaring "ready".
          await browser.locator('p').first().waitFor({ timeout: 5_000 })
          // Settle: the dev server keeps doing background work after first
          // paint (HMR socket handshake, tail compilation). A fixed sleep
          // is the least-bad option here since next.js doesn't expose
          // turbopack's internal idle signal. If this proves flaky in CI,
          // raise the value.
          await setTimeout(2000)
          // The old test closed the page here.
          await browser.goto('about:blank')
        }
        await runDevCycle()
        await stop()

        // Cycle 2: warm.
        await next.call('start')
        await runDevCycle()
        await stop()

        const missed = await readMissedTaskNames()
        await expectInlineSnapshot(
          missed,
          `
         [
           "<turbopack_browser::ecmascript::list::content::EcmascriptDevChunkListContent as dyn turbopack_core::version::VersionedContent>::update",
           "next_api::project::Project::hmr_update",
           "next_api::project::Project::hmr_version_state",
           "next_napi_bindings::next_api::project::hmr_update_with_issues_operation",
           "next_napi_bindings::next_api::project::project_hmr_update_operation",
           "turbopack_core::version::VersionState::get",
         ]
        `
        )
      }
    )

    test(
      'snapshot of tasks with cache misses on warm build',
      { skip: forceGate('start'), timeout: 240_000 },
      async () => {
        // In start mode the harness auto-runs `next build` then `next start`.
        // The build is cycle 1. We stop the server (we don't care about it)
        // and run a second build manually for the warm measurement.
        await stop()
        const result = await next.call<{ exitCode: number | string | null }>('build')
        if (result.exitCode !== 0) {
          throw new Error(`next build exited with ${result.exitCode}`)
        }

        const missed = await readMissedTaskNames()
        await expectInlineSnapshot(missed, `[]`)
      }
    )
  }
)
