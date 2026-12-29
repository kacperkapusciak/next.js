// Ported from test/e2e/app-dir/use-cache-swr/use-cache-swr.test.ts
// Sandbox: fresh
import { randomUUID } from 'node:crypto'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import escapeStringRegexp from 'escape-string-regexp'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { findPort } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const { createTestDataServer } = await loadRepoHelper<
  typeof import('../../../../../test/lib/test-data-service/writer.ts')
>('test/lib/test-data-service/writer.ts')

function getCacheOutput(output: string) {
  return stripAnsi(output)
    .split('\n')
    .filter((line) => !line.includes(' Cache '))
    .join('\n')
}

// `toIncludeRepeated()` compiles its argument as a regular expression too.
const countMatches = (text: string, pattern: string) =>
  text.match(new RegExp(pattern, 'g'))?.length ?? 0

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('use-cache-swr', { skip: forceGate('!deploy') }, () => {
  const env: Record<string, string> = { NEXT_PRIVATE_DEBUG_CACHE: '1' }
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-swr/use-cache-swr.test.ts',
    setup: { skipStart: true, env },
  })

  // `setupUseCacheSWR()`, without the held responses that only its other tests use.
  const dataRequestCountsByKey = new Map<string, number>()
  let dataServer: ReturnType<typeof createTestDataServer>

  test.beforeAll(async () => {
    dataServer = createTestDataServer((key, response) => {
      const requestCount = (dataRequestCountsByKey.get(key) ?? 0) + 1
      dataRequestCountsByKey.set(key, requestCount)
      response.resolve(`${key}-v${requestCount}`)
    })
    const port = await findPort()
    dataServer.listen(port)
    env.TEST_DATA_SERVICE_URL = `http://localhost:${port}`
    await next.start()
    await next.call('start')
    if (isNextDev) {
      // Compile both pages before `warmData()` creates the entries under test.
      // Neither request has an `id`, so both pages skip their cached functions.
      await next.call('render', '/caller-context')
      await next.call('render', '/caller-context/foreground-first')
    }
  })
  test.afterAll(async () => {
    dataServer?.close()
    await next.stop()
  })

  let outputIndex: number

  test.beforeEach(async () => {
    outputIndex = (await next.get<string>('cliOutput')).length
  })

  async function getOutput() {
    return getCacheOutput((await next.get<string>('cliOutput')).slice(outputIndex))
  }

  test('should serve stale data and then refreshed data on a subsequent request', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const initialOuter = await browser.locator('#outer-data').textContent()
    expect(Date.parse(initialOuter ?? '')).not.toBe(NaN)

    // Wait for the outer cache to go stale (revalidate: 5).
    await new Promise((resolve) => setTimeout(resolve, 6000))

    // Reset output index so the regen set we poll for below can't be satisfied
    // by the initial cold-fill set from the first fetch.
    outputIndex = (await next.get<string>('cliOutput')).length

    // This request should trigger SWR: the handler returns the stale entry,
    // the framework serves it to the client, and kicks off a background regen.
    await browser.reload()
    const afterStale = await browser.locator('#outer-data').textContent()

    // The stale data should be the same as the initial data.
    expect(afterStale).toBe(initialOuter)

    // Wait for the background regen to complete by polling for its set log.
    await expect(async () => {
      const regenOutput = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(regenOutput).toMatch(/PersistentCacheHandler::set.*"outer"/)
    }).toPass({ timeout: 3_000 })

    // Reset output index to capture only the next request's handler logs.
    outputIndex = (await next.get<string>('cliOutput')).length

    // Refresh again. The pre-warmed entry from the SWR regen should be served.
    await browser.reload()
    const afterRegen = await browser.locator('#outer-data').textContent()

    // The data should now be fresh (different from the stale data).
    expect(afterRegen).not.toBe(initialOuter)

    // Verify this was served from the pre-warmed cache (get hit, no regen set).
    // In production the backing `get` hit is logged synchronously during the
    // request. In dev the warm read is served from the built-in front handler
    // in a microtask and the backing `get` runs in the background reconcile, so
    // we poll for it. Either way, no regeneration `set` should occur.
    await expect(async () => {
      const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(cliOutput).toMatch(/PersistentCacheHandler::get.*"outer".*-> hit/)
      expect(cliOutput).not.toMatch(/PersistentCacheHandler::set.*"outer"/)
    }).toPass({ timeout: 3_000 })
  })

  test('should serve stale data without blocking on the background regeneration', async () => {
    // Fetch 1: cold cache. The cached component blocks for ~1s.
    const $1 = await render$(next, '/delayed')
    const cached1 = $1('#cached').text()
    const dynamic1 = $1('#dynamic').text()
    expect(Date.parse(cached1 ?? '')).not.toBe(NaN)
    expect(Date.parse(dynamic1 ?? '')).not.toBe(NaN)

    // Wait past the 1s revalidate window (cacheLife('seconds')).
    await new Promise((resolve) => setTimeout(resolve, 1200))

    outputIndex = (await next.get<string>('cliOutput')).length

    // Fetch 2: stale hit. Should return the stale entry immediately and kick
    // off the regeneration in the background, rather than blocking on the 1s
    // delay in the cached component.
    const start2 = Date.now()
    const $2 = await render$(next, '/delayed')
    const duration2 = Date.now() - start2
    const cached2 = $2('#cached').text()
    const dynamic2 = $2('#dynamic').text()

    expect(cached2).toBe(cached1)
    expect(dynamic2).not.toBe(dynamic1)
    expect(duration2).toBeLessThan(1000)

    // Wait for the background regen to finish writing the fresh entry.
    await expect(async () => {
      expect((await next.get<string>('cliOutput')).slice(outputIndex)).toMatch(
        /PersistentCacheHandler::set/
      )
    }).toPass({ timeout: 3_000 })

    // Fetch 3: should serve the pre-warmed fresh entry from the background
    // regen, not a new stale value.
    const start3 = Date.now()
    const $3 = await render$(next, '/delayed')
    const duration3 = Date.now() - start3
    const cached3 = $3('#cached').text()
    const dynamic3 = $3('#dynamic').text()

    expect(cached3).not.toBe(cached1)
    expect(dynamic3).not.toBe(dynamic2)
    expect(duration3).toBeLessThan(1000)
  })

  test('should serve stale data without blocking on the background regeneration (route handler)', async () => {
    // Fetch 1: cold cache. The cached function blocks for ~1s.
    const res1 = await fetch(next.url + '/delayed-route')
    const { cached: cached1, dynamic: dynamic1 } = await res1.json()
    expect(Date.parse(cached1 ?? '')).not.toBe(NaN)
    expect(Date.parse(dynamic1 ?? '')).not.toBe(NaN)

    // Wait past the 1s revalidate window (cacheLife('seconds')).
    await new Promise((resolve) => setTimeout(resolve, 1200))

    outputIndex = (await next.get<string>('cliOutput')).length

    // Fetch 2: stale hit. Should return the stale entry immediately and kick
    // off the regeneration in the background, rather than blocking on the 1s
    // delay in the cached function.
    const start2 = Date.now()
    const res2 = await fetch(next.url + '/delayed-route')
    const { cached: cached2, dynamic: dynamic2 } = await res2.json()
    const duration2 = Date.now() - start2

    expect(cached2).toBe(cached1)
    expect(dynamic2).not.toBe(dynamic1)
    expect(duration2).toBeLessThan(1000)

    // Wait for the background regen to finish writing the fresh entry.
    await expect(async () => {
      expect((await next.get<string>('cliOutput')).slice(outputIndex)).toMatch(
        /PersistentCacheHandler::set/
      )
    }).toPass({ timeout: 3_000 })

    // Fetch 3: should serve the pre-warmed fresh entry from the background
    // regen, not a new stale value.
    const start3 = Date.now()
    const res3 = await fetch(next.url + '/delayed-route')
    const { cached: cached3, dynamic: dynamic3 } = await res3.json()
    const duration3 = Date.now() - start3

    expect(cached3).not.toBe(cached1)
    expect(dynamic3).not.toBe(dynamic2)
    expect(duration3).toBeLessThan(1000)
  })

  test('should pass implicit tags to cache handler get() for nested caches during SWR', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#outer-data').textContent()

    // Wait for the outer cache to go stale (revalidate: 5).
    await new Promise((resolve) => setTimeout(resolve, 6000))

    // Reset output index to capture only the SWR-related logs.
    outputIndex = (await next.get<string>('cliOutput')).length

    // This triggers SWR: stale outer is served, background regen starts.
    // During regen, the outer fn re-executes and calls the inner "use cache".
    // The inner cache's get() should receive the page's implicit tags.
    await browser.reload()

    // Wait for the background regen to complete.
    await new Promise((resolve) => setTimeout(resolve, 1000))

    const cliOutput = (await next.get<string>('cliOutput')).slice(outputIndex)

    // The inner cache's get() during SWR regen should include the page's
    // implicit tags (softTags), not an empty array. We identify the inner
    // cache by its "inner" sentinel argument in the key.
    expect(cliOutput).toMatch(/PersistentCacheHandler::get.*"inner".*_N_T_\//)
  })

  test.each([
    { mode: 'concurrent', scenario: 'across concurrent requests' },
    {
      mode: 'slow-read',
      scenario: 'when a cache handler read returns stale data after revalidation completes',
    },
  ])('deduplicates background revalidations $scenario', async ({ mode }) => {
    const id = `${mode}-${randomUUID()}`
    const pathname = `/delayed-route?id=${id}`
    const initial = await (await fetch(next.url + pathname)).json()
    expect(Date.parse(initial.cached ?? '')).not.toBe(NaN)
    outputIndex = (await next.get<string>('cliOutput')).length

    // The simulated I/O takes as long as this entry's revalidate interval.
    // Complete one stale read before starting another to avoid sharing only the
    // lookup.
    expect((await (await fetch(next.url + pathname)).json()).cached).toBe(initial.cached)
    expect((await (await fetch(next.url + pathname)).json()).cached).toBe(initial.cached)

    await expect(async () => {
      const output = await getOutput()
      expect(
        countMatches(output, escapeStringRegexp(`use-cache-swr: generating delayed data ${id}`))
      ).toBe(1)
      expect(
        countMatches(output, escapeStringRegexp(`use-cache-swr: generated delayed data ${id}`))
      ).toBe(1)
    }).toPass({ timeout: 3_000 })

    const fresh = await (await fetch(next.url + pathname)).json()
    expect(Date.parse(fresh.cached ?? '')).not.toBe(NaN)
    expect(fresh.cached).not.toBe(initial.cached)
  })

  test('should not start another regeneration for a read during a background cache write', async () => {
    const id = `write-completion-${randomUUID()}`
    const pathname = `/delayed-route?id=${id}`
    const initial = await (await fetch(next.url + `${pathname}&request=warm`)).json()
    expect(Date.parse(initial.cached ?? '')).not.toBe(NaN)
    const writeFinished = `PersistentCacheHandler::set [^\\r\\n]*${escapeStringRegexp(id)}`
    await expect(async () => {
      expect(await getOutput()).toMatch(new RegExp(writeFinished))
    }).toPass({ timeout: 3_000 })
    outputIndex = (await next.get<string>('cliOutput')).length

    expect((await (await fetch(next.url + `${pathname}&request=trigger`)).json()).cached).toBe(
      initial.cached
    )
    await expect(async () => {
      expect(await getOutput()).toMatch(
        new RegExp(`PersistentCacheHandler::set-start [^\\r\\n]*${escapeStringRegexp(id)}`)
      )
    }).toPass({ timeout: 3_000 })
    const fresh = await (await fetch(next.url + `${pathname}&request=during-write`)).json()
    expect(Date.parse(fresh.cached ?? '')).not.toBe(NaN)
    expect(fresh.cached).not.toBe(initial.cached)
    const completion = `pending revalidates promise finished for: ${pathname}&request=trigger`
    await expect(async () => {
      const output = await getOutput()
      expect(countMatches(output, escapeStringRegexp(completion))).toBe(1)
      expect(output).toMatch(
        new RegExp(`${writeFinished}[^\\r\\n]*\\r?\\n[\\s\\S]*${escapeStringRegexp(completion)}`)
      )
    }).toPass({ timeout: 3_000 })
    expect(await getOutput()).toMatch(
      new RegExp(`PersistentCacheHandler::get-pending [^\\r\\n]*${escapeStringRegexp(id)}`)
    )
    expect(
      countMatches(
        await getOutput(),
        escapeStringRegexp(`use-cache-swr: generating delayed data ${id}`)
      )
    ).toBe(1)
  })
})
