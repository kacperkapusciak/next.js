// Ported from test/e2e/app-dir/use-cache-swr/use-cache-swr-rendering.test.ts
// Sandbox: fresh
import { randomUUID } from 'node:crypto'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import escapeStringRegexp from 'escape-string-regexp'
import { forceGate } from '../../../../support/gate.ts'
import { openPageWithResponse, type LivePage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { readText, render$ } from '../../element-reads.util.ts'
import { countMatches, getCacheOutput, setupUseCacheSWR } from './use-cache-swr.util.ts'

/** `retry()`: 3 s and a try every 500 ms unless the source says otherwise. */
function retry(block: () => Promise<void>, timeout = 3_000, interval = 500) {
  return expect(block).toPass({ timeout, intervals: [interval] })
}

function defer(callback: () => Promise<void>) {
  return {
    [Symbol.asyncDispose]: callback,
  }
}

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('use-cache-swr', { skip: forceGate('!deploy') }, () => {
  const { next, dataRequestCountsByKey, heldResponseKeys, releaseDataResponses } = setupUseCacheSWR(
    'test/e2e/app-dir/use-cache-swr/use-cache-swr-rendering.test.ts'
  )

  async function warmData(id: string) {
    const initial: { value: string; createdAt: number } = await fetch(
      next.url + `/caller-context/warm?id=${id}`
    ).then((response) => response.json())
    await retry(
      async () => {
        expect(Date.now() - initial.createdAt).toBeGreaterThan(1100)
      },
      5000,
      100
    )
    outputIndex = (await next.get<string>('cliOutput')).length
    return initial
  }

  async function expectOneWrite(id: string) {
    expect(
      countMatches(
        await getOutput(),
        `PersistentCacheHandler::set [^\\r\\n]*${escapeStringRegexp(JSON.stringify([id]))}`
      )
    ).toBe(1)
  }

  let outputIndex: number

  test.beforeEach(async () => {
    outputIndex = (await next.get<string>('cliOutput')).length
  })

  async function getOutput() {
    return getCacheOutput((await next.get<string>('cliOutput')).slice(outputIndex))
  }

  async function fetchRdcDocument(key: string, foregroundCacheKey: string) {
    const response = await fetch(next.url + '/rdc', {
      headers: {
        cookie: `key=${key}; foregroundCacheKey=${foregroundCacheKey}`,
      },
    })
    expect(response.status).toBe(200)
    return response.text()
  }

  function expectConsistentCacheValue(response: string, key: string, version: number) {
    const values = response.match(new RegExp(`${escapeStringRegexp(key)}-v\\d+`, 'g')) ?? []
    expect([...new Set(values)]).toEqual([`${key}-v${version}`])
  }

  async function prepareStaleCacheEntry(key: string) {
    // The warmup request uses a separate foreground key so the next request
    // starts a new cache fill that the test can hold.
    expectConsistentCacheValue(await fetchRdcDocument(key, `${key}:warmup`), key, 1)
    const warmedAt = Date.now()
    await retry(async () => {
      expect(Date.now() - warmedAt).toBeGreaterThan(1100)
    })
    outputIndex = (await next.get<string>('cliOutput')).length
  }

  async function waitForRevalidationAndForegroundRead(key: string, foregroundCacheKey: string) {
    await retry(async () => {
      expect(dataRequestCountsByKey.get(key)).toBe(2)
      expect(dataRequestCountsByKey.get(foregroundCacheKey)).toBe(1)
    })
  }

  async function waitForCacheHandlerWrite(key: string) {
    const keyPattern = escapeStringRegexp(JSON.stringify(key))
    await retry(async () => {
      expect(await getOutput()).toMatch(
        new RegExp(`PersistentCacheHandler::set[^\\r\\n]*${keyPattern}`)
      )
    })
  }

  async function expectRevalidatedCacheEntry(key: string) {
    await waitForCacheHandlerWrite(key)
    expectConsistentCacheValue(await fetchRdcDocument(key, `${key}:warmup`), key, 2)
  }

  async function createRdcBrowser(
    browser: Browser,
    key: string,
    foregroundCacheKey: string,
    pathname = '/rdc/links'
  ) {
    let page!: LivePage
    const response = await openPageWithResponse(browser, next, pathname, {
      async beforePageLoad(browserPage) {
        page = browserPage
        await browser.setCookies([
          { name: 'key', value: key, url: next.url },
          {
            name: 'foregroundCacheKey',
            value: foregroundCacheKey,
            url: next.url,
          },
        ])
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })
    return { act, response }
  }

  async function expectCachedRdcNavigation(browser: Browser, act: RouterAct, key: string) {
    // The embedded runtime prerender must cache the page for a return
    // navigation without a server request.
    await act(
      async () => {
        await browser.locator('input[data-link-accordion="/rdc/return"]').first().click()
        await browser.locator('a[href="/rdc/return"]').first().click()
      },
      { includes: 'Return to cached page' }
    )
    await act(async () => {
      await browser.locator('input[data-link-accordion="/rdc"]').first().click()
      await browser.locator('a[href="/rdc"]').first().click()
    }, 'no-requests')
    expect(await readText(browser, '#rdc-value')).toBe(`${key}-v1`)
  }

  test(
    'serves the same stale value in HTML, hydration data, and the embedded runtime prefetch while revalidation is pending',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      const key = `rdc-document-${randomUUID()}`
      const foregroundCacheKey = `${key}:foreground`
      await prepareStaleCacheEntry(key)
      heldResponseKeys.add(key)
      heldResponseKeys.add(foregroundCacheKey)
      const pendingDocument = createRdcBrowser(browser, key, foregroundCacheKey, '/rdc')
      try {
        await waitForRevalidationAndForegroundRead(key, foregroundCacheKey)
        // Finish the foreground fill while revalidation stays pending. The
        // document and its embedded runtime prerender must both use the stale
        // entry.
        releaseDataResponses(foregroundCacheKey)
        const { response, act } = await pendingDocument
        await using _ = defer(() => browser.clearCookies())
        expect(await readText(browser, '#rdc-value')).toBe(`${key}-v1`)
        expectConsistentCacheValue(await response.text(), key, 1)
        await expectCachedRdcNavigation(browser, act, key)
      } finally {
        releaseDataResponses(foregroundCacheKey)
        releaseDataResponses(key)
        await pendingDocument
      }
      await expectRevalidatedCacheEntry(key)
    }
  )

  test(
    'serves the same stale value in navigation data and the embedded runtime prefetch while revalidation is pending',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      const key = `rdc-navigation-${randomUUID()}`
      const foregroundCacheKey = `${key}:foreground`
      await prepareStaleCacheEntry(key)
      const { act } = await createRdcBrowser(browser, key, foregroundCacheKey)
      await using _ = defer(() => browser.clearCookies())
      heldResponseKeys.add(key)
      heldResponseKeys.add(foregroundCacheKey)
      const pendingNavigation = act(
        async () => {
          await browser
            .locator('input[data-link-accordion="/rdc"][data-prefetch="false"]')
            .first()
            .click()
          await browser.locator('a[href="/rdc"]').first().click()
        },
        { includes: `${key}-v1` }
      )
      try {
        await waitForRevalidationAndForegroundRead(key, foregroundCacheKey)
        // The navigation and its embedded runtime prerender must finish before
        // background revalidation completes.
        releaseDataResponses(foregroundCacheKey)
        await pendingNavigation
        expect(await readText(browser, '#rdc-value')).toBe(`${key}-v1`)
        await expectCachedRdcNavigation(browser, act, key)
      } finally {
        releaseDataResponses(foregroundCacheKey)
        releaseDataResponses(key)
        await pendingNavigation
      }
      await expectRevalidatedCacheEntry(key)
    }
  )

  test(
    "reuses the prospective prerender's stale value in the final runtime prerender after background revalidation completes",
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      const key = `rdc-prefetch-${randomUUID()}`
      const foregroundCacheKey = `${key}:foreground`
      await prepareStaleCacheEntry(key)
      const { act } = await createRdcBrowser(browser, key, foregroundCacheKey)
      await using _ = defer(() => browser.clearCookies())
      heldResponseKeys.add(key)
      heldResponseKeys.add(foregroundCacheKey)
      const pendingPrefetch = act(
        async () => {
          await browser
            .locator('input[data-link-accordion="/rdc"][data-prefetch="true"]')
            .first()
            .click()
        },
        { includes: `${key}-v1`, kind: 'runtime' }
      )
      try {
        await waitForRevalidationAndForegroundRead(key, foregroundCacheKey)
        // Complete revalidation while the foreground fill still holds the
        // prospective prerender open. The final prerender must reuse the stale
        // RDC entry despite the new handler value.
        releaseDataResponses(key)
        await waitForCacheHandlerWrite(key)
        releaseDataResponses(foregroundCacheKey)
        await pendingPrefetch
        await act(async () => {
          await browser.locator('a[href="/rdc"]').first().click()
        }, 'no-requests')
        expect(await readText(browser, '#rdc-value')).toBe(`${key}-v1`)
      } finally {
        releaseDataResponses(foregroundCacheKey)
        releaseDataResponses(key)
        await pendingPrefetch
      }
      await expectRevalidatedCacheEntry(key)
    }
  )

  test(
    'completes dev validation with stale cached data without reporting uncached data while revalidation is pending',
    { skip: forceGate('dev') },
    async () => {
      const key = 'rdc-validation'
      await next.call('render', '/rdc/first')
      const warmedAt = Date.now()
      await retry(async () => {
        expect(Date.now() - warmedAt).toBeGreaterThan(1100)
      })

      outputIndex = (await next.get<string>('cliOutput')).length
      heldResponseKeys.add(key)
      heldResponseKeys.add('rdc-second')
      const rendering = render$(next, '/rdc/second')
      try {
        await retry(async () => {
          expect(dataRequestCountsByKey.get(key)).toBe(2)
          expect(dataRequestCountsByKey.get('rdc-second')).toBe(1)
        }, 10_000)
        // Finish the cold fill to allow validation to start. Revalidation remains
        // held, so validation must reuse the stale RDC entry.
        releaseDataResponses('rdc-second')
        const $ = await rendering
        expect($('#rdc-value').text()).toBe(`${key}-v1`)

        // The uncached page logs after both reads in each render. Its second log
        // confirms validation consumed the entry before regeneration was
        // released.
        await retry(async () => {
          expect(
            (await getOutput()).match(/RDC validation second: rdc-validation-v1/g)?.length ?? 0
          ).toBeGreaterThanOrEqual(2)
        })
        expect(await getOutput()).not.toContain('encountered uncached data')
      } finally {
        releaseDataResponses('rdc-second')
        releaseDataResponses(key)
        await rendering
      }
    }
  )

  test('currently gives nested callers stale data after background revalidation completes', async () => {
    const id = `caller-context-${randomUUID()}`
    const initial = await warmData(id)
    // Pause the page after its direct `readData()` call returns stale data. The
    // nested `readOuter()` calls start after the `outer:<id>` response
    // completes.
    heldResponseKeys.add(`outer:${id}`)
    const rendering = render$(next, `/caller-context?id=${id}`)
    try {
      await retry(async () => {
        expect(dataRequestCountsByKey.get(`outer:${id}`)).toBeGreaterThan(0)
        await expectOneWrite(id)
      })
      // Both nested calls currently reuse the direct call's stale value,
      // although the handler already contains the revalidated entry.
      releaseDataResponses(`outer:${id}`)
      const $ = await rendering
      expect($('#direct').text()).toBe(initial.value)
      expect($('#first').text()).toBe(initial.value)
      expect($('#first').text()).not.toBe('')
      expect($('#second').text()).toBe($('#first').text())
      expect(dataRequestCountsByKey.get(`fill:${id}`)).toBe(2)
      await expectOneWrite(id)
    } finally {
      releaseDataResponses(`outer:${id}`)
      await rendering
    }
  })

  test('currently delays a direct stale read behind a nested foreground fill', async () => {
    const id = `caller-context-${randomUUID()}`
    const initial = await warmData(id)
    // Pause the nested `readData()` call at `fill:<id>`, then start the direct
    // call. The nested call requires fresh data. The direct call can use the
    // stale entry.
    heldResponseKeys.add(`fill:${id}`)
    heldResponseKeys.add(`direct-ready:${id}`)
    const rendering = render$(next, `/caller-context/foreground-first?id=${id}`)
    try {
      await retry(async () => {
        expect(dataRequestCountsByKey.get(`fill:${id}`)).toBe(2)
        expect(dataRequestCountsByKey.get(`direct-ready:${id}`)).toBeGreaterThan(0)
      })
      releaseDataResponses(`direct-ready:${id}`)
      releaseDataResponses(`fill:${id}`)
      const $ = await rendering
      expect($('#direct').text()).not.toBe(initial.value)
      expect($('#direct').text()).toBe($('#outer').text())
      expect($('#outer').text()).not.toBe(initial.value)
      expect($('#outer').text()).not.toBe('')
      expect(dataRequestCountsByKey.get(`fill:${id}`)).toBe(2)
      await expectOneWrite(id)
    } finally {
      releaseDataResponses(`direct-ready:${id}`)
      releaseDataResponses(`fill:${id}`)
      await rendering
    }
  })

  // Development persists into its front cache before the configured write
  // fails, so that failure does not leave the same stale entry to retry.
  test(
    'retries background revalidation after its handler write fails',
    { skip: forceGate('start') },
    async () => {
      const id = `failed-refresh-${randomUUID()}`
      const initial = await warmData(id)
      const pathname = `/caller-context/warm?id=${id}`
      const stale = await fetch(next.url + pathname).then((response) => response.json())
      expect(stale.value).toBe(initial.value)
      await retry(async () => {
        expect(await getOutput()).toContain(
          `PersistentCacheHandler::write-failed caller-context:${id}`
        )
      })
      expect(dataRequestCountsByKey.get(`fill:${id}`)).toBe(2)
      const retried = await fetch(next.url + pathname).then((response) => response.json())
      expect(retried.value).toBe(initial.value)
      await retry(async () => {
        expect(dataRequestCountsByKey.get(`fill:${id}`)).toBe(3)
        expect(await getOutput()).toContain(
          `PersistentCacheHandler::write-completed caller-context:${id}`
        )
      })
      const refreshed = await fetch(next.url + pathname).then((response) => response.json())
      expect(refreshed.value).not.toBe(initial.value)
    }
  )
})
