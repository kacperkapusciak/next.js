// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  cliOutputFromHere,
  execute,
  seedDurableCache,
  setupDurableCacheFixture,
  textOf,
} from './durable-cache.util.ts'

// durableUseCacheEntries is only supported in Turbopack
test.describe(
  'use-cache-cross-deployment with durableUseCacheEntries',
  { skip: !isTurbopack && 'Turbopack only' },
  () => {
    const next = setupDurableCacheFixture(
      'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env.test.ts'
    )
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // The source seeds in `beforeAll`, which has no browser here. The first test
    // gets that hook's 240 s on top of its own.
    let seeded = false
    test.beforeEach(async ({ browser }) => {
      if (seeded) return
      test.setTimeout(480_000)
      await seedDurableCache(browser, next)
      seeded = true
    })

    test('should not miss when an env var changes during cache generation', async ({ browser }) => {
      // Regression test for mutating env vars which changes the cache key mid-rendering and breaks
      // the multi-phase rendering process (be it within the next build prerendering, or in the
      // resume case at runtime).
      // RDC stores cache entries, and we should use those entries regardless of whether env vars
      // changed in the meantime (among other things, to prevent tearing).
      //
      // Error: Route "foo": Unexpected cache miss after cache warming phase during prerendering.
      // This is likely caused by non-deterministic arguments that differ between the cache warming
      // phase and the final prerender phase (e.g. unstable array order). Ensure that arguments
      // passed to cached functions are deterministic.
      //
      // Error: Route "foo": Next.js encountered uncached or runtime data during prerendering.
      await next.call('stop')

      try {
        // `MUTATED_DURING_CACHE_GENERATION` is unset, as in the source.
        await next.call('start')
        const output = await cliOutputFromHere(next)
        await openPage(browser, next, '/env-mutation/test')

        expect(await output()).not.toContain('Error')
        expect(await output()).not.toContain(
          'Unexpected cache miss after cache warming phase during prerendering'
        )
        expect(await textOf(browser, 'data')).toBe('test:unset')
      } finally {
        await next.call('stop')
      }
    })

    test('should recompute when runtime env var changes', async ({ browser }) => {
      const foobar1 = String(Math.random())
      const foobar2 = String(Math.random())
      const key1 = await execute(browser, next, 'dpl-id-1', { env: { FOOBAR: foobar1 } })
      const key2 = await execute(browser, next, 'dpl-id-2', { env: { FOOBAR: foobar2 } })

      const expectRecomputed = (
        [cacheKey1, data1]: [string, string],
        [cacheKey2, data2]: [string, string]
      ) => {
        // Should not be the same key (because process.env.FOOBAR is read at runtime and changed)
        expect(cacheKey1).not.toBe(cacheKey2)
        expect(data1.slice(data1.lastIndexOf(':'))).toBe(`:${foobar1}`)
        expect(data2.slice(data2.lastIndexOf(':'))).toBe(`:${foobar2}`)
        // The env var value should not be leaked into the cache key, only hashes of it.
        expect(cacheKey1).not.toContain(foobar1)
        expect(cacheKey2).not.toContain(foobar2)
      }

      expectRecomputed([key1.keyRoot, key1.dataRoot], [key2.keyRoot, key2.dataRoot])
      expectRecomputed([key1.keyNested, key1.dataNested], [key2.keyNested, key2.dataNested])
      expectRecomputed(
        [key1.keyPrerender, key1.dataPrerender],
        [key2.keyPrerender, key2.dataPrerender]
      )
      expectRecomputed(
        [key1.keyImportUseClient, key1.dataImportUseClient],
        [key2.keyImportUseClient, key2.dataImportUseClient]
      )
      expectRecomputed(
        [key1.keyImportUseClientNested, key1.dataImportUseClientNested],
        [key2.keyImportUseClientNested, key2.dataImportUseClientNested]
      )
      expectRecomputed([key1.keyRoute, key1.dataRoute], [key2.keyRoute, key2.dataRoute])
    })
  }
)
