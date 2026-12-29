// Ported from test/e2e/app-dir/use-cache-custom-handler/use-cache-custom-handler.test.ts
// Sandbox: fresh
import { randomUUID } from 'node:crypto'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// `toIncludeRepeated()` compiles its argument as a regular expression too.
const countMatches = (text: string, pattern: string) =>
  text.match(new RegExp(pattern, 'g'))?.length ?? 0

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

interface CacheWrite {
  cacheKey: string
  tags: string[]
  stale: number
  revalidate: number
  expire: number
}

const isoDateRegExp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// Skip deployment so we can test the custom cache handlers log output
test.describe('use-cache-custom-handler', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-custom-handler/use-cache-custom-handler.test.ts',
    setup: {
      env: { NEXT_PRIVATE_DEBUG_CACHE: '1' },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let outputIndex: number

  test.beforeEach(async () => {
    outputIndex = (await next.get<string>('cliOutput')).length
  })

  test('uses the custom handler for the first request during startup', async () => {
    const $ = await render$(next, '/registration')
    expect($('#data').text()).toBe('registration')

    await expect(async () => {
      const writes: CacheWrite[] = await fetch(next.url + '/cache-writes').then((response) =>
        response.json()
      )
      expect(writes).toContain(
        expect.objectContaining({
          tags: expect.arrayContaining(['registration']),
        })
      )
    }).toPass({ timeout: 3000 })
  })

  test('should use a modern custom cache handler if provided', async ({ browser }) => {
    await openPage(browser, next, `/`)
    const initialData = await browser.locator('#data').textContent()
    expect(initialData).toMatch(isoDateRegExp)

    const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)

    expect(cliOutput).toContain('ModernCustomCacheHandler::refreshTags')

    // The implementation parts contain either the code hash and version or the
    // build ID, followed by an optional HMR refresh hash in development.
    // Durable cache handler keys also have a trailing environment-state hash.
    expect((await next.get<string>('cliOutput')).slice(outputIndex)).toMatch(
      /ModernCustomCacheHandler::get \["([0-9a-f]{2})+",\[\],\["(development|[A-Za-z0-9_-]+)"(,"[^"]+")*\]\](?:[0-9a-f]{64})? \[ '_N_T_\/layout', '_N_T_\/page', '_N_T_\/', '_N_T_\/index' \]/
    )

    // Since no existing cache entry was retrieved, we don't need to call
    // getExpiration() to compare the cache entries timestamp with the
    // expiration of the implicit tags.
    expect(cliOutput).not.toContain(`ModernCustomCacheHandler::getExpiration`)

    // The data should be cached initially.

    outputIndex = (await next.get<string>('cliOutput')).length
    await browser.reload()
    let data = await browser.locator('#data').textContent()
    expect(data).toMatch(isoDateRegExp)
    expect(data).toEqual(initialData)

    // Now that a cache entry exists, we expect that getExpiration() is called
    // to compare the cache entries timestamp with the expiration of the
    // implicit tags.
    expect((await next.get<string>('cliOutput')).slice(outputIndex)).toContain(
      `ModernCustomCacheHandler::getExpiration ["_N_T_/layout","_N_T_/page","_N_T_/","_N_T_/index"]`
    )

    // Because we use a low `revalidate` value for the "use cache" function, new
    // data should be returned eventually.

    await expect(async () => {
      await browser.reload()
      data = await browser.locator('#data').textContent()
      expect(data).toMatch(isoDateRegExp)
      expect(data).not.toEqual(initialData)
    }).toPass({ timeout: 10_000, intervals: [2_000] })
  })

  test('calls neither refreshTags nor getExpiration if "use cache" is not used', async () => {
    await fetch(next.url + `/no-cache`)
    const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)

    expect(cliOutput).not.toContain('ModernCustomCacheHandler::refreshTags')
    expect(cliOutput).not.toContain(`ModernCustomCacheHandler::getExpiration`)
  })

  test('should revalidate after redirect using a modern custom cache handler', async ({
    browser,
  }) => {
    await openPage(browser, next, `/`)
    const initialData = await browser.locator('#data').textContent()
    expect(initialData).toMatch(isoDateRegExp)

    await browser.locator('#revalidate-redirect').click()

    await expect(async () => {
      expect((await next.get<string>('cliOutput')).slice(outputIndex)).toContain(
        'ModernCustomCacheHandler::updateTags ["use-cache-custom-handler:modern"]'
      )

      const data = await browser.locator('#data').textContent()
      expect(data).toMatch(isoDateRegExp)
      expect(data).not.toEqual(initialData)
    }).toPass({ timeout: 5000 })
  })

  test('should not call updateTags for a normal invocation', async () => {
    await fetch(next.url + `/`)

    await expect(async () => {
      const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(cliOutput).toContain('ModernCustomCacheHandler::refreshTags')
      expect(cliOutput).not.toContain('ModernCustomCacheHandler::updateTags')
    }).toPass({ timeout: 3_000 })
  })

  test('should not call getExpiration after an action', async ({ browser }) => {
    await openPage(browser, next, `/`)

    outputIndex = (await next.get<string>('cliOutput')).length

    await browser.locator('#revalidate-tag').click()

    await expect(async () => {
      const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(cliOutput).not.toContain('ModernCustomCacheHandler::getExpiration')
      expect(countMatches(cliOutput, `ModernCustomCacheHandler::updateTags`)).toBe(1)
    }).toPass({ timeout: 3_000 })
  })

  test('should call updateTags once per profile group', async ({ browser }) => {
    await openPage(browser, next, `/`)

    outputIndex = (await next.get<string>('cliOutput')).length

    await browser.locator('#revalidate-multiple-profiles').click()

    await expect(async () => {
      const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(cliOutput).toContain(
        'ModernCustomCacheHandler::updateTags ["use-cache-custom-handler:modern"]'
      )
      expect(cliOutput).toContain(
        'ModernCustomCacheHandler::updateTags ["use-cache-custom-handler:other"]'
      )
    }).toPass({ timeout: 3_000 })
  })

  if (isNextStart) {
    test('should save a short-lived cache during prerendering at buildtime', async () => {
      expect(await next.get<string>('cliOutput')).toMatch(
        /ModernCustomCacheHandler::set \["([0-9a-f]{2})+",\[{"id":"dynamic-cache"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")*\]\]/
      )
    })
  }

  test('should dedupe nested caches across different outer cache scopes, and still propagate cache life/tags correctly', async () => {
    const $ = await render$(next, '/nested')
    const values = $('p#inner')
      .map((_, element) => $(element).text())
      .get()
    expect(values).toHaveLength(2)
    expect(values[0]).toBeTruthy()
    expect(values[0]).toBe(values[1])

    await expect(async () => {
      const writes: CacheWrite[] = await fetch(next.url + '/cache-writes').then((response) =>
        response.json()
      )
      const nestedWrites = writes.filter(({ tags }) =>
        tags.some((tag) => ['inner', 'outer1', 'outer2'].includes(tag))
      )
      expect(new Set(nestedWrites.map(({ cacheKey }) => cacheKey)).size).toBe(3)
      expect(nestedWrites).toEqual([
        expect.objectContaining({
          revalidate: 180,
          expire: 300,
          tags: ['inner'],
        }),
        expect.objectContaining({
          revalidate: 180,
          expire: 300,
          tags: ['outer1', 'inner'],
        }),
        expect.objectContaining({
          revalidate: 180,
          expire: 300,
          tags: ['outer2', 'inner'],
        }),
      ])
    }).toPass({ timeout: 3_000 })
  })

  test('should reach the cache handler only once for sequential calls in a request', async () => {
    const $ = await render$(next, '/sequential-dedupe')

    expect($('#first').text()).toBe($('#second').text())

    await expect(async () => {
      const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)

      // The second call reuses the entry generated by the first call. Only one
      // handler `get()` is needed, even though the calls are sequential.
      expect(countMatches(cliOutput, `ModernCustomCacheHandler::get`)).toBe(1)

      // Matched up to the escaped opening bracket of the logged cache key,
      // since `::set-resolved-entry` would otherwise count as another `::set`.
      // The matcher compiles its argument as a regular expression.
      expect(countMatches(cliOutput, `ModernCustomCacheHandler::set \\[`)).toBe(1)
    }).toPass({ timeout: 3_000 })
  })

  // Development serves front-cache hits before reconciling the backing cache.
  // Its serialized backing reads cannot reach both held lookups concurrently.
  test(
    'currently shares a handler lookup across routes and serves old data after revalidatePath()',
    { skip: forceGate('start') },
    async () => {
      const control = (action: string) =>
        fetch(next.url + '/path-revalidation', { method: 'POST', body: action })
      const readLookupState = () =>
        fetch(next.url + '/path-revalidation').then(
          (response) =>
            response.json() as Promise<{
              softTags: string[][]
              startedRoutes: string[]
            }>
        )
      const initial = (await render$(next, '/path-revalidation/a'))('#data').text()

      await expect(async () => {
        const writes: CacheWrite[] = await fetch(next.url + '/cache-writes').then((response) =>
          response.json()
        )
        expect(writes).toContain(expect.objectContaining({ tags: ['path-revalidation'] }))
      }).toPass({ timeout: 3_000 })

      // Revalidate only route B, so route A can still use the existing entry.
      // Pause A's `get()` until B calls the same cached function.
      expect((await control('revalidate-route-b')).status).toBe(204)
      expect((await control('hold-entry-lookup')).status).toBe(204)
      const routeARendering = render$(next, '/path-revalidation/a')
      let routeBRendering: ReturnType<typeof render$> | undefined

      try {
        await expect(async () => {
          expect((await readLookupState()).softTags).toEqual([
            expect.arrayContaining(['_N_T_/path-revalidation/a/page']),
          ])
        }).toPass({ timeout: 3_000 })
        routeBRendering = render$(next, '/path-revalidation/b')
        await expect(async () => {
          expect((await readLookupState()).startedRoutes).toEqual(['a', 'b'])
        }).toPass({ timeout: 3_000 })

        expect((await control('release-entry-lookup')).status).toBe(204)
        const [routeAPage, routeBPage] = await Promise.all([routeARendering, routeBRendering])
        // B currently reuses A's handler result despite `revalidatePath()`. Only
        // A's implicit tags reach `get()`.
        expect(routeAPage('#data').text()).toBe(initial)
        expect(routeBPage('#data').text()).toBe(initial)
        expect(routeBPage('#data').text()).not.toBe('')
        expect((await readLookupState()).softTags).toEqual([
          expect.arrayContaining(['_N_T_/path-revalidation/a/page']),
        ])
      } finally {
        await control('release-entry-lookup')
        await Promise.allSettled([routeARendering, routeBRendering])
      }
    }
  )

  // The configured handler validates implicit tags before the test pauses it.
  // Development's front cache can serve the entry without that handler read.
  test(
    'currently shares a handler lookup between equal routes separated by path revalidation',
    { skip: forceGate('start') },
    async () => {
      const id = `same-route-${randomUUID()}`
      const pathname = `/path-revalidation/a?id=${id}`
      const control = (action: string) =>
        fetch(next.url + `/path-revalidation?id=${id}`, {
          method: 'POST',
          body: action,
        })
      const readState = () =>
        fetch(next.url + `/path-revalidation?id=${id}`).then(
          (response) =>
            response.json() as Promise<{
              selectedEntrySoftTags: string[][]
              startedRoutes: string[]
              writes: string[]
            }>
        )
      const initial = (await render$(next, pathname))('#data').text()
      await expect(async () => {
        expect((await readState()).writes).toHaveLength(1)
      }).toPass({ timeout: 3_000 })
      await control('hold-selected-entry')
      const beforeRevalidation = render$(next, pathname)
      let afterRevalidation: ReturnType<typeof render$> | undefined
      try {
        await expect(async () => {
          expect((await readState()).selectedEntrySoftTags).toHaveLength(1)
        }).toPass({ timeout: 3_000 })
        await control('revalidate-route-a')
        const outputIndex = (await next.get<string>('cliOutput')).length
        afterRevalidation = render$(next, pathname)
        await expect(async () => {
          expect(
            (await next.get<string>('cliOutput'))
              .slice(outputIndex)
              .split('\n')
              .some(
                (line) =>
                  line.includes('joining pending cross-request invocation') && line.includes(id)
              )
          ).toBe(true)
        }).toPass({ timeout: 3_000 })
        await control('release-selected-entry')
        const freshPage = await afterRevalidation
        expect(freshPage('#data').text()).toBe(initial)
        expect(freshPage('#data').text()).not.toBe('')
        expect((await beforeRevalidation)('#data').text()).toBe(initial)
      } finally {
        await control('release-selected-entry')
        await Promise.allSettled([beforeRevalidation, afterRevalidation])
      }
    }
  )

  // This test controls when the custom handler's `get()` returns. Development
  // can serve an entry from its in-memory handler before that call completes.
  test(
    'currently shares a pending fill without checking route-specific cache invalidation',
    { skip: forceGate('start') },
    async () => {
      const id = `observed-miss-${randomUUID()}`
      const pathname = `/path-revalidation?id=${id}`
      const control = (action: string) =>
        fetch(next.url + pathname, { method: 'POST', body: action })
      const readState = () =>
        fetch(next.url + pathname).then(
          (response) =>
            response.json() as Promise<{
              fills: string[]
              writes: string[]
              pausedLookupKeys: string[]
              startedRoutes: string[]
            }>
        )
      const initial = (await render$(next, `/path-revalidation/a?id=${id}`))('#data').text()
      await expect(async () => {
        expect((await readState()).writes).toHaveLength(1)
      }).toPass({ timeout: 3_000 })

      // Start generation for A, then revalidate B before that generation
      // completes. Configure B's `get()` to wait until A's handler write
      // completes.
      await control('hold-fill')
      await control('invalidate-entry')
      const routeARendering = render$(next, `/path-revalidation/a?id=${id}`)
      let routeBRendering: ReturnType<typeof render$> | undefined
      try {
        await expect(async () => {
          expect((await readState()).fills).toHaveLength(2)
        }).toPass({ timeout: 3_000 })
        await control('revalidate-route-b')
        await control('hold-route-lookup-result')
        routeBRendering = render$(next, `/path-revalidation/b?id=${id}`)
        await expect(async () => {
          expect((await readState()).startedRoutes).toContain(`b:${id}`)
        }).toPass({ timeout: 3_000 })

        await control('release-fill')
        const routeAPage = await routeARendering
        const refreshed = routeAPage('#data').text()
        expect(refreshed).not.toBe(initial)
        expect(refreshed).not.toBe('')
        await expect(async () => {
          expect((await readState()).writes).toHaveLength(2)
        }).toPass({ timeout: 3_000 })
        // B currently joins A's generated result without calling `get()`. The
        // empty `pausedLookupKeys` array confirms that B skipped its own lookup.
        await control('release-route-lookup-result')
        const routeBPage = await routeBRendering
        expect(routeBPage('#data').text()).toBe(refreshed)
        expect(routeBPage('#data').text()).not.toBe('')
        await expect(async () => {
          const state = await readState()
          expect(state.pausedLookupKeys).toHaveLength(0)
          expect(state.fills).toHaveLength(2)
          expect(state.writes).toHaveLength(2)
        }).toPass({ timeout: 3_000 })
      } finally {
        await control('release-fill')
        await control('release-route-lookup-result')
        await Promise.allSettled([routeARendering, routeBRendering])
      }
    }
  )

  if (isNextStart) {
    test('handles a failed handler preload without an unhandled rejection', async () => {
      await next.call('stop')
      await next.call('start', {
        skipBuild: true,
        env: { NEXT_TEST_FAIL_CUSTOM_CACHE_HANDLER: '1' },
      })

      await expect(async () => {
        expect(await next.get<string>('cliOutput')).toContain('Failed to preload entries:')
        expect(await next.get<string>('cliOutput')).toContain(
          'test custom cache handler failed to load'
        )
      }).toPass({ timeout: 3_000 })

      const response = await fetch(next.url + '/registration')
      expect(response.status).toBe(500)
      expect(await next.get<string>('cliOutput')).not.toContain('unhandledRejection:')
    })
  }
})
