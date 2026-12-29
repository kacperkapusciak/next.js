// Ported from test/development/app-dir/dev-restart-warm-cache-reload/dev-restart-warm-cache-reload.test.ts
// Sandbox: fresh
import fs from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/** The fields this test reads of `BuildManifest` in `next/dist/server/get-page-files`. */
interface BuildManifest {
  rootMainFiles: string[]
  rootMainFilesTree?: Record<string, string[]>
  chunkLoadingGlobal?: string
}

// Regression test for a Turbopack dev reload loop: after restarting `next dev` on
// a warm persistent dev cache, the first HMR update for the client entry chunk
// list was `restart` on every new subscription, so the page full-reloaded
// forever. Reported in https://github.com/vercel/next.js/issues/100251 and
// https://github.com/vercel/next.js/issues/100267; the steps below are adapted
// from the public reproductions linked there.
//
// The loop was timing dependent and did not start on every restart, so the
// restart cycle is repeated. Each cycle exercises the steps known to reproduce
// it: a persisted session with client-side navigations, a restart with a
// different inlined `NEXT_PUBLIC_` value, and a route handler compiled before
// the page loads.
//
// The persistent dev cache and the HMR protocol under test are Turbopack's.
test.describe('dev restart on a warm Turbopack dev cache', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/dev-restart-warm-cache-reload/dev-restart-warm-cache-reload.test.ts',
    setup: {
      forcedPort: 'random',
      env: {
        // Test directories are fresh, so a dirty git checkout must not disable
        // the persistent cache.
        TURBO_ENGINE_IGNORE_DIRTY: '1',
        // Persist quickly and even for tiny sessions.
        TURBO_ENGINE_SNAPSHOT_IDLE_TIMEOUT_MILLIS: '1000',
        TURBO_ENGINE_SNAPSHOT_MIN_ACTIVE_TIME_MILLIS: '0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const RESTART_CYCLES = 6

  /**
   * Latest modification time of a non-empty committed table in the Turbopack
   * dev cache, or 0 if there is none. Turbopack publishes CURRENT only after
   * the table contents are complete, so a new table alone isn't sufficient.
   */
  async function latestCommittedTableWrite(
    dir = path.join(next.testDir, '.next', 'dev', 'cache', 'turbopack')
  ): Promise<number> {
    // Walk the tree manually: `Dirent.parentPath` is missing on some of the
    // Node.js versions the tests run on.
    let latest = 0
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    const current = entries.find((entry) => entry.isFile() && entry.name === 'CURRENT')
    const committedSequence: number = current
      ? JSON.parse(await fs.readFile(path.join(dir, current.name), 'utf8')).max_sequence_number
      : 0
    for (const entry of entries) {
      const entryPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        latest = Math.max(latest, await latestCommittedTableWrite(entryPath))
      } else if (entry.isFile() && entry.name.endsWith('.sst')) {
        const sequence = Number(entry.name.slice(0, -4))
        if (!(sequence > 0 && sequence <= committedSequence)) continue
        const stat = await fs.stat(entryPath).catch(() => null)
        if (stat && stat.size > 0) {
          latest = Math.max(latest, stat.mtimeMs)
        }
      }
    }
    return latest
  }

  async function getEntryChunkLists(): Promise<string[]> {
    const {
      rootMainFiles,
      rootMainFilesTree,
      chunkLoadingGlobal = 'TURBOPACK',
    } = await next.call<BuildManifest>(
      'readJSON',
      path.join(next.distDir, 'server/app/page/build-manifest.json')
    )
    const sharedScripts = rootMainFiles.map(decodeURIComponent)
    const scripts = new Set([
      ...sharedScripts,
      ...(rootMainFilesTree?.['/page'] ?? []).map(decodeURIComponent),
    ])
    const registration = `(globalThis[${JSON.stringify(`${chunkLoadingGlobal}_CHUNK_LISTS`)}]`
    const entryChunkLists = (
      await Promise.all(
        Array.from(scripts, async (script) => {
          const source = await next.call<string>('readFile', path.join(next.distDir, script))
          return source.startsWith(registration) && source.includes('source: "entry"')
            ? script
            : null
        })
      )
    ).filter((script) => script !== null)

    // The shared bootstrap list is where the reload loop was triggered. The
    // route's list can finish with no updates even when the bootstrap restarts.
    expect(entryChunkLists.some((script) => sharedScripts.includes(script))).toBe(true)
    expect(entryChunkLists.some((script) => !sharedScripts.includes(script))).toBe(true)
    return entryChunkLists
  }

  test('loads the page once after each restart instead of reloading in a loop', async ({
    browser,
  }) => {
    for (let cycle = 1; cycle <= RESTART_CYCLES; cycle++) {
      // Build up the cached session: a full load, client-side navigations,
      // then another full load.
      const sessionStart = Date.now()
      await openPage(browser, next, '/')
      // Wait for hydration, so the links below navigate client-side.
      const counter = browser.locator('#counter').first()
      await counter.click()
      await expect(counter).toHaveText(/: 1$/, { timeout: 3000 })
      await browser.evaluate('window.__clientSession = true')
      await browser.locator('#to-other').first().click()
      await browser.locator('#other').first().waitFor({ timeout: 10_000 })
      await browser.locator('#to-third').first().click()
      await browser.locator('#third').first().waitFor({ timeout: 10_000 })
      expect(await browser.evaluate('window.__clientSession')).toBe(true)
      await browser.goto(next.url + '/')
      await browser.locator('#home').first().waitFor({ timeout: 10_000 })
      // The source closes the page here. An open one would reconnect to the
      // restarted server and reload.
      await browser.goto('about:blank')

      // Wait for an idle snapshot to commit a table from this session before
      // stopping the server.
      await expect
        .poll(() => latestCommittedTableWrite(), { timeout: 15_000, intervals: [250] })
        .toBeGreaterThan(sessionStart)
      await next.call('stop', 'SIGTERM')
      await next.call('start', {
        env: {
          NEXT_PUBLIC_RESTART_VALUE: `restart-${cycle}`,
          NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --require ./observe-hmr.cjs`.trim(),
        },
      })

      // A route handler is compiled by the restarted server first.
      const ping = await fetch(next.url + '/api/ping')
      expect(await ping.text()).toBe('pong')

      const documentRequests: string[] = []
      const subscribedChunks = new Set<string>()
      const websocketFrames: string[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('request', (request) => {
            if (request.resourceType() === 'document' && request.frame() === page.mainFrame()) {
              documentRequests.push(request.url())
            }
          })
          page.on('websocket', (socket) => {
            socket.on('framereceived', ({ payload }) => {
              websocketFrames.push(String(payload))
            })
            if (new URL(socket.url()).pathname !== '/_next/hmr') return
            socket.on('framesent', ({ payload }) => {
              const message = JSON.parse(String(payload))
              if (message.type === 'turbopack-subscribe') {
                subscribedChunks.add(message.path)
              }
            })
          })
        },
      })
      // The page connected to the restarted server's HMR endpoint.
      await expect
        .poll(() => websocketFrames.some((payload) => payload.includes('turbopack-connected')), {
          timeout: 3000,
        })
        .toBe(true)
      const observeUntil = performance.now() + 8_000

      // The HMR greeting precedes the native subscriptions. Wait for the
      // browser to subscribe to each entry list and for each initial update.
      // The server normally consumes an issues-only update without emitting
      // a WebSocket frame, so the fixture preload observes that result.
      const entryChunkLists = await getEntryChunkLists()
      let initialUpdates: Array<{ chunk: string; type: string | undefined }> = []
      await expect(async () => {
        expect([...subscribedChunks]).toEqual(expect.arrayContaining(entryChunkLists))
        const updates = new Map<string, string>()
        const cliOutput = await next.get<string>('cliOutput')
        for (const [, data] of cliOutput.matchAll(/\[warm-cache-hmr\] (.+)\n/g)) {
          const { chunk, type }: { chunk: string; type: string } = JSON.parse(data)
          if (!updates.has(chunk)) updates.set(chunk, type)
        }
        expect([...updates.keys()]).toEqual(expect.arrayContaining(entryChunkLists))
        initialUpdates = entryChunkLists.map((chunk) => ({ chunk, type: updates.get(chunk) }))
      }).toPass({ timeout: 15_000, intervals: [100] })

      // A native restart fails even if its browser frame is still in flight.
      expect(initialUpdates.filter(({ type }) => type !== 'issues' && type !== 'partial')).toEqual(
        []
      )

      // Observe for eight seconds after the HMR greeting, including at
      // least 1.5 seconds after the initial updates to catch delayed reloads.
      await waitFor(Math.max(1_500, observeUntil - performance.now()))

      // A looping page reloads many times per second. A healthy page only
      // has its initial document request.
      expect({ cycle, documentRequests: documentRequests.length }).toEqual({
        cycle,
        documentRequests: 1,
      })
      const restartFrames = websocketFrames.filter((payload) =>
        payload.includes('"type":"restart"')
      )
      expect({ cycle, restartFrames: restartFrames.length }).toEqual({
        cycle,
        restartFrames: 0,
      })
      // The page renders the restarted server's inlined value.
      await expect(counter).toContainText(`restart-${cycle}`)
      await browser.goto('about:blank')
    }
  })
})
