// Ported from test/e2e/app-dir/available-chunk-groups/available-chunk-groups.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { browserLogs, openPage as openNextPage } from '../../../../support/open.ts'

/**
 * Runs in the browser before any page script. Records the module factories of
 * every chunk registration pushed to the Turbopack chunk loading global, as
 * delivered by the server, before the runtime skips factories it already has.
 *
 * Chunks register with `(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push(registration)`.
 * The runtime later replaces the global with `{ push: registerChunk }` and
 * registers the queued array itself, so wrapping `push` on every value assigned
 * to the global records each registration exactly once.
 */
function captureChunkRegistrations() {
  type Registration = { chunk: string; factories: string[] }
  const registrations: Registration[] = []
  Reflect.set(globalThis, '__acgRegistrations', registrations)

  const record = (registration: unknown) => {
    // Inlined entry-only registrations are a bare params object without
    // factories.
    if (!Array.isArray(registration)) return
    const factories: string[] = []
    const collect = (items: unknown[], start: number) => {
      for (let i = start; i < items.length; i++) {
        const item = items[i]
        if (typeof item === 'function') {
          factories.push(item.toString())
        } else if (Array.isArray(item)) {
          // Strict factories are prepended as a nested array.
          collect(item, 0)
        }
      }
    }
    collect(registration, 1)
    // A chunk path in production, the current `<script>` element in development.
    const chunk: unknown = registration[0]
    registrations.push({
      chunk:
        typeof chunk === 'string'
          ? chunk
          : chunk instanceof HTMLScriptElement
            ? chunk.src
            : String(chunk),
      factories,
    })
  }

  const wrap = (value: unknown) => {
    if (typeof value !== 'object' || value === null) return value
    const push: unknown = Reflect.get(value, 'push')
    if (typeof push === 'function') {
      Reflect.set(value, 'push', function (this: unknown, ...items: unknown[]) {
        items.forEach(record)
        return push.apply(this, items)
      })
    }
    return value
  }

  let current: unknown
  Object.defineProperty(globalThis, 'TURBOPACK', {
    configurable: true,
    get: () => current,
    set: (value) => {
      current = wrap(value)
    },
  })
}

/**
 * For each marker, the chunk registrations whose module factories contain it.
 * Every tracked module of the fixture exports a unique `acg:<name>` string.
 */
async function chunksByMarker(
  browser: Browser,
  markers: string[]
): Promise<Record<string, string[]>> {
  return browser.evaluate((markers: string[]) => {
    const registrations: { chunk: string; factories: string[] }[] =
      Reflect.get(globalThis, '__acgRegistrations') ?? []
    const result: Record<string, string[]> = {}
    for (const marker of markers) {
      // Match the string literal, not other occurrences of the name.
      const literals = [`'${marker}'`, `"${marker}"`]
      result[marker] = registrations
        .filter(({ factories }) =>
          factories.some((source) => literals.some((literal) => source.includes(literal)))
        )
        .map(({ chunk }) => chunk)
    }
    return result
  }, markers)
}

test.describe('available-chunk-groups', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/available-chunk-groups/available-chunk-groups.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  async function openPage(browser: Browser, pathname: string) {
    await openNextPage(browser, next, pathname, {
      // Also report uncaught exceptions through `browserLogs()`.
      pushErrorAsConsoleLog: true,
      beforePageLoad: async (page) => {
        await page.addInitScript(captureChunkRegistrations)
      },
    })
  }

  /**
   * Asserts in how many chunks each tracked module of the page was delivered.
   * The tracked modules are shared along one availability chain (layout → page
   * → dynamic import → nested dynamic import), so more than one chunk means
   * that a chunk group re-shipped a module a parent chunk group already loaded.
   * No chunk means the capture missed the module, which must not pass either.
   */
  async function expectTrackedModuleChunkCounts(
    browser: Browser,
    expectedCounts: Record<string, number>
  ) {
    // The duplicate check reads the Turbopack chunk format.
    if (!isTurbopack) return

    const chunks = await chunksByMarker(browser, Object.keys(expectedCounts))
    // Compare the chunk lists rather than their lengths, so a failure shows
    // which chunks delivered the module.
    expect(chunks).toEqual(
      Object.fromEntries(
        Object.entries(expectedCounts).map(([marker, count]) => [
          marker,
          Array.from({ length: count }, () => expect.any(String)),
        ])
      )
    )
  }

  async function expectEachTrackedModuleOnce(browser: Browser, markers: string[]) {
    await expectTrackedModuleChunkCounts(
      browser,
      Object.fromEntries(markers.map((marker) => [marker, 1]))
    )
  }

  /**
   * No errors in the browser, including uncaught exceptions such as a missing
   * module factory or a failed chunk load.
   */
  async function expectNoBrowserErrors(browser: Browser) {
    const logs = await browserLogs(browser)
    expect(logs.filter(({ source }) => source === 'error')).toEqual([])
  }

  test('skips modules of parent chunk groups in nested dynamic imports on the client', async ({
    browser,
  }) => {
    const $ = await render$('/client-dynamic')
    expect($('#page-values').text()).toBe('acg:layout-shared,acg:page-shared')

    await openPage(browser, '/client-dynamic')
    await expect(browser.locator('#async-b-values')).toHaveText(
      'acg:layout-shared,acg:page-shared,acg:async-shared,acg:async-b',
      { timeout: 3_000 }
    )
    await expect(browser.locator('#async-a-values')).toHaveText(
      'acg:page-shared,acg:async-shared,acg:async-a'
    )

    await expectTrackedModuleChunkCounts(browser, {
      'acg:layout-shared': 1,
      'acg:page-shared': 1,
      // `next dev` disables nested async chunking by default
      // (`experimental.turbopackClientSideNestedAsyncChunking`) to compile
      // faster: a nested dynamic import only skips the modules of the page,
      // not those of the dynamic import that loads it. So `async-b` ships
      // `async-shared` again in dev.
      'acg:async-shared': isNextDev ? 2 : 1,
      'acg:async-a': 1,
      'acg:async-b': 1,
    })
    await expectNoBrowserErrors(browser)
  })

  test('does not load layout modules again in page client references', async ({ browser }) => {
    const $ = await render$('/client-references')
    expect($('#layout-values').text()).toBe('acg:layout-shared')
    expect($('#segment-layout-values').text()).toBe('acg:layout-shared,acg:segment-layout-shared')
    expect($('#page-values').text()).toBe('acg:layout-shared,acg:segment-layout-shared,acg:ref-own')

    await openPage(browser, '/client-references')
    await expect(browser.locator('#hydrated')).toHaveText('yes', { timeout: 3_000 })

    await expectEachTrackedModuleOnce(browser, [
      'acg:layout-shared',
      'acg:segment-layout-shared',
      'acg:ref-own',
    ])
    await expectNoBrowserErrors(browser)
  })

  test('renders next/dynamic during SSR and does not load its modules again on the client', async ({
    browser,
  }) => {
    const $ = await render$('/ssr-dynamic')
    expect($('#page-values').text()).toBe('acg:ssr-shared')
    expect($('#ssr-dynamic-values').text()).toBe(
      'acg:layout-shared,acg:ssr-shared,acg:ssr-dynamic-component'
    )

    await openPage(browser, '/ssr-dynamic')
    await expect(browser.locator('#ssr-dynamic-hydrated')).toHaveText('yes', { timeout: 3_000 })
    await expect(browser.locator('#ssr-dynamic-values')).toHaveText(
      'acg:layout-shared,acg:ssr-shared,acg:ssr-dynamic-component'
    )

    await expectEachTrackedModuleOnce(browser, [
      'acg:layout-shared',
      'acg:ssr-shared',
      'acg:ssr-dynamic-component',
    ])
    await expectNoBrowserErrors(browser)
  })

  test('renders a dynamic import of a server component that shares modules with the page', async ({
    browser,
  }) => {
    const $ = await render$('/server-dynamic')
    expect($('#page-values').text()).toBe('acg:server-shared')
    expect($('#server-async-values').text()).toBe('acg:server-shared,acg:server-async')

    await openPage(browser, '/server-dynamic')
    await expect(browser.locator('#server-async-values')).toHaveText(
      'acg:server-shared,acg:server-async'
    )
    await expectNoBrowserErrors(browser)
  })

  test('does not load _app and page modules again in a dynamic import of a Pages Router page', async ({
    browser,
  }) => {
    const $ = await render$('/pages-dynamic')
    expect($('#app-values').text()).toBe('acg:pages-app-shared')
    expect($('#page-values').text()).toBe('acg:pages-app-shared,acg:pages-page-shared')

    await openPage(browser, '/pages-dynamic')
    await expect(browser.locator('#async-values')).toHaveText(
      'acg:pages-app-shared,acg:pages-page-shared,acg:pages-async',
      { timeout: 3_000 }
    )

    await expectEachTrackedModuleOnce(browser, [
      'acg:pages-app-shared',
      'acg:pages-page-shared',
      'acg:pages-async',
    ])
    await expectNoBrowserErrors(browser)
  })
})
