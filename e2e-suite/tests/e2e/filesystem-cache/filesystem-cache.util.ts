import { existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { readText } from '../element-reads.util.ts'

const { getPnpmRealpathWorkaround } = await loadRepoHelper<
  typeof import('../../../../test/lib/pnpm-realpath-workaround.ts')
>('test/lib/pnpm-realpath-workaround.ts')
const { parseTraceEvents } = await loadRepoHelper<
  typeof import('../../../../test/lib/parse-trace-file.ts')
>('test/lib/parse-trace-file.ts')

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

/** Jest gave every setup hook its own 120 s. Here `beforeEach` shares the test's timeout. */
const hookTimeout = 120_000

function getDirectorySize(dirPath: string): number {
  if (!existsSync(dirPath)) return 0
  let totalSize = 0
  for (const entry of readdirSync(dirPath, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      totalSize += statSync(path.join(entry.parentPath, entry.name)).size
    }
  }
  return totalSize
}

export const CHANGE_NAMES = [
  'RSC change',
  'RCC change',
  'Pages change',
  'rename app page',
  'loader change',
  'next config change',
  'env var change',
] as const

export type ChangeName = (typeof CHANGE_NAMES)[number]

interface Change {
  checkInitial(browser: Browser): Promise<void>
  withChange(previous: () => Promise<void>): Promise<void>
  checkChanged(browser: Browser): Promise<void>
  fullInvalidation?: boolean
  largeCacheIncrease?: boolean
}

interface FilesystemCacheOptions {
  source: string
  cacheEnabled: boolean
  reuseWarmupServer?: boolean
  buildOnlyWarmup?: boolean
  flushCacheOnTeardown?: boolean
}

/**
 * `setupFilesystemCacheTest()` in test/e2e/filesystem-cache/filesystem-cache-helpers.ts.
 * Must be called inside a `describe` block: it registers the app's hooks plus hooks that
 * give every test a freshly (re)started server.
 *
 * The source also turns off the dev instance's file watch delays. They stay on here, which
 * only adds 500 ms around each edit made while the server is stopped.
 */
export function setupFilesystemCacheTest({
  source,
  cacheEnabled,
  reuseWarmupServer = false,
  buildOnlyWarmup = false,
  flushCacheOnTeardown = true,
}: FilesystemCacheOptions) {
  const env = {
    ENABLE_CACHING: cacheEnabled ? '1' : '',
    // Make it easier to run in development, test directories are cleared between runs already so this is safe.
    TURBO_ENGINE_IGNORE_DIRTY: '1',
    // decrease the idle timeout to make the test more reliable
    TURBO_ENGINE_SNAPSHOT_IDLE_TIMEOUT_MILLIS: '1000',
    // persist even tiny snapshots so the test doesn't depend on the
    // minimum-compilation-time threshold
    TURBO_ENGINE_SNAPSHOT_MIN_ACTIVE_TIME_MILLIS: '0',
  }

  const warmupWithBuilds = isNextStart && buildOnlyWarmup
  const next = createNextApp({
    source,
    hostEnv: { NEXT_PUBLIC_ENV_VAR: 'hello world' },
    setup: {
      overrideFiles: getPnpmRealpathWorkaround(),
      // Defer starting the server when no requests are needed during setup.
      skipStart: !cacheEnabled || warmupWithBuilds,
      // Pass the cache setting through every harness-managed build and restart.
      env,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function restartCycle(): Promise<number> {
    await stop()
    const cacheSize = getCacheSize()
    await start()
    return cacheSize
  }

  async function stop() {
    if (cacheEnabled && isNextDev) {
      // Give FileSystem Cache time to write to disk
      // Turbopack is configured to wait 1s above.
      // Webpack has an idle timeout (after large changes) of 1s
      // and we give time a bit more to allow writing to disk
      await setTimeout(3000)
    }
    await next.call('stop')
  }

  // The source changes its own `process.env`, which the app's process inherits.
  let publicEnvVar = 'hello world'
  async function start() {
    await next.call('start', { env: { NEXT_PUBLIC_ENV_VAR: publicEnvVar } })
  }

  const getCacheSize = () =>
    getDirectorySize(path.join(next.testDir, '.next', 'cache', 'turbopack'))

  /** Opens a page, reads one element's text, and closes the page. */
  async function readPage(browser: Browser, url: string, selector: string) {
    await openPage(browser, next, url)
    const text = await readText(browser, selector)
    await browser.goto('about:blank')
    return text
  }

  let warmUpPending = false
  let reuseServerForNextTest = false
  // The source warms up in `beforeAll`, where e2e has no page to open.
  test.beforeEach(async ({ browser }) => {
    if (warmUpPending) {
      warmUpPending = false
      await warmUpCache(browser)
    }
    if (reuseServerForNextTest) {
      reuseServerForNextTest = false
      return
    }
    await stop()
    await start()
  })
  test.afterEach(async () => {
    if (flushCacheOnTeardown) await stop()
    else await next.call('stop')
  })

  const makeTextCheck = (url: string, text: string) => (browser: Browser) =>
    textCheck(browser, url, text)

  async function textCheck(browser: Browser, url: string, text: string) {
    expect(await readPage(browser, url, 'p')).toBe(text)
  }

  function makeFileEdit(file: string) {
    return async (inner: () => Promise<void>) => {
      await next.patchFile(
        file,
        (content) => content!.replace('hello world', 'hello filesystem cache'),
        inner
      )
    }
  }

  const POTENTIAL_CHANGES: Record<ChangeName, Change> = {
    'RSC change': {
      checkInitial: makeTextCheck('/', 'hello world'),
      withChange: makeFileEdit('app/page.tsx'),
      checkChanged: makeTextCheck('/', 'hello filesystem cache'),
    },
    'RCC change': {
      checkInitial: makeTextCheck('/client', 'hello world'),
      withChange: makeFileEdit('app/client/page.tsx'),
      checkChanged: makeTextCheck('/client', 'hello filesystem cache'),
    },
    'Pages change': {
      checkInitial: makeTextCheck('/pages', 'hello world'),
      withChange: makeFileEdit('pages/pages.tsx'),
      checkChanged: makeTextCheck('/pages', 'hello filesystem cache'),
    },
    'rename app page': {
      checkInitial: makeTextCheck('/remove-me', 'hello world'),
      async withChange(inner) {
        await next.call('renameFolder', 'app/remove-me', 'app/add-me')
        try {
          await inner()
        } finally {
          await next.call('renameFolder', 'app/add-me', 'app/remove-me')
        }
      },
      checkChanged: makeTextCheck('/add-me', 'hello world'),
      largeCacheIncrease: true,
    },
    'loader change': {
      async checkInitial(browser) {
        await textCheck(browser, '/loader', 'hello world')
        await textCheck(browser, '/loader/client', 'hello world')
      },
      withChange: makeFileEdit('my-loader.js'),
      async checkChanged(browser) {
        await textCheck(browser, '/loader', 'hello filesystem cache')
        await textCheck(browser, '/loader/client', 'hello filesystem cache')
      },
      fullInvalidation: !isTurbopack,
    },
    'next config change': {
      async checkInitial(browser) {
        await textCheck(browser, '/next-config', 'hello world')
        await textCheck(browser, '/next-config/client', 'hello world')
      },
      withChange: makeFileEdit('next.config.js'),
      async checkChanged(browser) {
        await textCheck(browser, '/next-config', 'hello filesystem cache')
        await textCheck(browser, '/next-config/client', 'hello filesystem cache')
      },
      fullInvalidation: !isTurbopack,
    },
    'env var change': {
      async checkInitial(browser) {
        await textCheck(browser, '/env', 'hello world')
        await textCheck(browser, '/env/client', 'hello world')
      },
      async withChange(inner) {
        publicEnvVar = 'hello filesystem cache'
        try {
          await inner()
        } finally {
          publicEnvVar = 'hello world'
        }
      },
      async checkChanged(browser) {
        await textCheck(browser, '/env', 'hello filesystem cache')
        await textCheck(browser, '/env/client', 'hello filesystem cache')
      },
    },
  }

  /**
   * The "change files while stopped" tests assert that the cache doesn't grow
   * much across restarts. The cache written by the very first builds is
   * noticeably smaller than its steady-state size, so warm it up with a few
   * build/restart cycles first. (When all of these tests lived in a single
   * file, the loader test that ran first in each suite did this implicitly.)
   */
  async function warmUpCache(browser: Browser) {
    if (warmupWithBuilds) {
      // Production builds already compile the warmup routes. Build twice
      // before starting the server used by the first test.
      for (let i = 0; i < 2; i++) {
        const { exitCode } = await next.call<{ exitCode: number | string | null }>('build')
        if (exitCode !== 0) {
          throw new Error(`next build failed with code/signal ${exitCode}`)
        }
      }
      await start()
    } else {
      for (const url of ['/', '/unchanged', '/client', '/pages']) {
        await readPage(browser, url, 'main')
      }
      for (let i = 0; i < 2; i++) {
        await stop()
        await start()
      }
    }
    // The last warmup already started a fresh server. Reuse it for the
    // first test to avoid another production build before its first request.
    reuseServerForNextTest = reuseWarmupServer && isNextStart
  }

  /**
   * Registers a test that applies all the given changes while the server is
   * stopped and checks that they are picked up after a restart (and reverted
   * correctly afterwards).
   */
  function testChangesWhileStopped(changeNames: readonly ChangeName[]) {
    if (cacheEnabled) warmUpPending = true

    // TODO fix loader changes with Turbopack. Exclude them from combined tests
    // as well as individual tests, without leaving undefined change entries.
    changeNames = changeNames.filter((changeName) => changeName !== 'loader change' || !isTurbopack)
    const name = changeNames.join(', ')
    const changes = changeNames.map((changeName) => POTENTIAL_CHANGES[changeName])

    test(
      `should allow to change files while stopped (${name})`,
      {
        skip: !isTurbopack && 'Very flakey with Webpack enabled',
        timeout: 200_000 + hookTimeout + (cacheEnabled ? hookTimeout : 0),
      },
      async ({ browser }) => {
        let fullInvalidation = !cacheEnabled
        let largeCacheIncrease = false
        for (const change of changes) {
          await change.checkInitial(browser)
          if (change.fullInvalidation) {
            fullInvalidation = true
          }
          if (change.largeCacheIncrease) {
            largeCacheIncrease = true
          }
        }

        let unchangedTimestamp: string
        if (!fullInvalidation) {
          unchangedTimestamp = await readPage(browser, '/unchanged', 'main')
          expect(unchangedTimestamp).toMatch(/Timestamp = \d+$/)
        }

        async function checkChanged() {
          for (const change of changes) {
            await change.checkChanged(browser)
          }

          if (!fullInvalidation) {
            const timestamp = await readPage(browser, '/unchanged', 'main')
            expect(unchangedTimestamp).toEqual(timestamp)
          }
        }

        await stop()
        const initialCacheSize = getCacheSize()

        async function inner() {
          await start()
          await checkChanged()
          // Some no-op change builds
          for (let i = 0; i < 2; i++) {
            await stop()
            await start()
            await checkChanged()
          }
          await stop()
        }

        let current = inner
        for (const change of changes) {
          const prev = current
          current = () => change.withChange(prev)
        }
        await current()

        if (cacheEnabled) {
          const finalCacheSize = getCacheSize()
          const maxIncrease = largeCacheIncrease ? 1.5 : 1.1
          const increasePercent = ((finalCacheSize / initialCacheSize - 1) * 100).toFixed(2)
          console.log(
            `Cache size (${name}): ${(initialCacheSize / 1024 / 1024).toFixed(2)} MB -> ${(finalCacheSize / 1024 / 1024).toFixed(2)} MB (${increasePercent}%)`
          )
          expect(finalCacheSize).toBeLessThanOrEqual(initialCacheSize * maxIncrease)
        }

        await start()
        for (const change of changes) {
          await change.checkInitial(browser)
        }

        if (!fullInvalidation) {
          const timestamp = await readPage(browser, '/unchanged', 'main')
          expect(unchangedTimestamp!).toEqual(timestamp)
        }
      }
    )
  }

  return { next, stop, restartCycle, readPage, testChangesWhileStopped }
}

/** `registerFilesystemCacheLoaderTests()` in test/e2e/filesystem-cache-loaders.util.ts. */
export function registerFilesystemCacheLoaderTests(source: string, cacheEnabled: boolean) {
  const { next, stop, restartCycle, readPage } = setupFilesystemCacheTest({ source, cacheEnabled })
  const skip = !isTurbopack && 'Very flakey with Webpack enabled'

  test('should cache or not cache loaders', { skip }, async ({ browser }) => {
    const appTimestamp = await readPage(browser, '/', 'main')
    expect(appTimestamp).toMatch(/Timestamp = \d+$/)
    const unchangedTimestamp = await readPage(browser, '/unchanged', 'main')
    expect(unchangedTimestamp).toMatch(/Timestamp = \d+$/)
    const appClientTimestamp = await readPage(browser, '/client', 'main')
    expect(appClientTimestamp).toMatch(/Timestamp = \d+$/)
    const pagesTimestamp = await readPage(browser, '/pages', 'main')
    expect(pagesTimestamp).toMatch(/Timestamp = \d+$/)

    const initialCacheSize = await restartCycle()

    for (const [url, timestamp] of [
      ['/', appTimestamp],
      ['/unchanged', unchangedTimestamp],
      ['/client', appClientTimestamp],
      ['/pages', pagesTimestamp],
    ]) {
      const newTimestamp = await readPage(browser, url, 'main')
      expect(newTimestamp).toMatch(/Timestamp = \d+$/)
      if (cacheEnabled) {
        expect(newTimestamp).toBe(timestamp)
      } else {
        expect(newTimestamp).not.toBe(timestamp)
      }
    }

    if (cacheEnabled) {
      const finalCacheSize = await restartCycle()
      const increasePercent = ((finalCacheSize / initialCacheSize - 1) * 100).toFixed(2)
      console.log(
        `Cache size: ${(initialCacheSize / 1024 / 1024).toFixed(2)} MB -> ${(finalCacheSize / 1024 / 1024).toFixed(2)} MB (${increasePercent}%)`
      )
      expect(finalCacheSize).toBeLessThanOrEqual(initialCacheSize * 1.1)
    }
  })

  if (cacheEnabled) {
    test('should emit turbopack-persistence trace spans', { skip }, async ({ browser }) => {
      // Trigger a page load so persistence has data to write
      expect(await readPage(browser, '/', 'main')).toMatch(/Timestamp = \d+$/)

      // Wait for persistence to write to disk
      await stop()

      const traceDir = isNextDev ? '.next/dev' : '.next'
      const tracePath = path.join(next.testDir, traceDir, 'trace')
      expect(existsSync(tracePath)).toBe(true)

      const events = parseTraceEvents(tracePath)
      const persistenceEvents = events.filter((e) => e.name === 'turbopack-persistence')

      expect(persistenceEvents.length).toBeGreaterThan(0)

      // Verify the persistence event has the expected attributes
      const event = persistenceEvents[0]
      expect(event.duration).toBeGreaterThanOrEqual(0)
      expect(event.tags).toBeDefined()
      const tags = event.tags as Record<string, unknown>
      expect(tags.reason).toBeDefined()
      expect(typeof tags.snapshot_duration_ms).toBe('number')
      expect(typeof tags.persist_duration_ms).toBe('number')
      expect(typeof tags.task_count).toBe('number')
    })
  }
}
