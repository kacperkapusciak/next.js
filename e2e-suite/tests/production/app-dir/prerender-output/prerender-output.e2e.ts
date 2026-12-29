// Ported from test/production/app-dir/prerender-output/prerender-output.test.ts
// Sandbox: fresh
import cheerio from 'cheerio'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

type LiveResponse = Awaited<ReturnType<LivePage['waitForResponse']>>

interface StoredEntry {
  status?: number
  headers?: Record<string, string>
}

test.describe('prerender-output', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/prerender-output/prerender-output.test.ts',
    setup: {
      env: {
        NEXT_PRIVATE_DEBUG_CACHE_ENTRY_HANDLERS: './cache-entry-handlers.js',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const readStored = (name: string) => next.call<StoredEntry>('readJSON', name + '.stored.json')

  async function restartWithState(slug: string, state: string, stale = true) {
    // Restart clears cached function results from memory and retains the disk
    // ISR entry. The foreground render can reuse its cached data while the
    // background prerender reads the updated state.
    await next.call('stop')
    await next.patchFile('states.json', JSON.stringify({ [slug]: state }))
    if (stale) {
      await next.patchFile(slug + '.stale', '')
    }
    await next.call('start', { skipBuild: true })
  }

  function fetchPage(pathname: string, testCase?: string) {
    return fetch(next.url + pathname, {
      redirect: 'manual',
      headers: {
        ...(testCase ? { 'x-prerender-output-case': testCase } : {}),
      },
    })
  }

  for (const { pathname, testCase, status } of [
    { pathname: '/does-not-exist', testCase: 'default-not-found', status: 404 },
    { pathname: '/500', testCase: 'error-page', status: 500 },
  ]) {
    test(`preserves the ${status} status when its prerender is missing`, async () => {
      await next.patchFile(testCase + '.miss', '')
      const response = await fetchPage(pathname, testCase)
      expect(response.status).toBe(status)
      const $ = cheerio.load(await response.text())
      expect($('meta[name="robots"][content="noindex"]').length).toBeGreaterThan(0)
      expect((await readStored(testCase)).status).toBe(status)
    })
  }

  test('caches background output independently of the stale response status', async () => {
    const slug = 'changing'
    const path = '/prerender-output/static/' + slug
    const initial = await fetchPage(path)
    expect(initial.status).toBe(200)
    await initial.text()

    for (const [state, status] of [
      ['not-found', 404],
      ['content', 200],
      ['/redirect-target', 308],
      ['content', 200],
    ] as const) {
      await restartWithState(slug, state)
      const stale = await fetchPage(path, slug)
      await stale.text()
      await expect(async () => {
        const stored = await readStored(slug)
        expect(stored.status ?? 200).toBe(status)
        expect(stored.headers?.location).toBe(status === 308 ? state : undefined)
      }).toPass({ timeout: 3_000 })
      const cached = await fetchPage(path)
      expect(cached.status).toBe(status)
      expect(cached.headers.get('location')).toBe(status === 308 ? state : null)
      const html = await cached.text()
      if (state === 'content') {
        const $ = cheerio.load(html)
        expect($('meta[name="robots"][content="noindex"]').length).toBe(0)
      }
      await next.call('deleteFile', slug + '.stored.json')
    }
  })

  test('does not cache the 304 status of a conditional stale response', async () => {
    const slug = 'conditional'
    const path = '/prerender-output/static/' + slug
    const initial = await fetchPage(path)
    expect(initial.headers.get('etag')).not.toBeNull()
    await initial.text()
    await restartWithState(slug, 'content')
    // An explicit cache mode prevents fetch from adding Cache-Control: no-cache
    // to the conditional request.
    const conditional = await fetch(next.url + path, {
      cache: 'force-cache',
      headers: {
        'if-none-match': '*',
        'x-prerender-output-case': slug,
      },
    })
    expect(conditional.status).toBe(304)
    await expect(async () => {
      const stored = await readStored(slug)
      expect(stored.status ?? 200).toBe(200)
    }).toPass({ timeout: 3_000 })
    expect((await fetchPage(path)).status).toBe(200)
  })

  test('keeps a background redirect out of Flight before its headers commit', async ({
    browser,
  }) => {
    const path = '/prerender-output/partial/background'
    const initial = await fetchPage(path)
    await initial.text()
    await restartWithState('background', '/redirect-target')

    const responses: LiveResponse[] = []
    await openPage(browser, next, '/', {
      async beforePageLoad(page) {
        page.on('response', (response) => {
          const request = response.request()
          if (new URL(request.url()).pathname === path && request.headers().rsc === '1') {
            responses.push(response)
          }
        })
        await page.setExtraHTTPHeaders({
          'x-prerender-output-case': 'background',
        })
      },
    })
    await browser.evaluate(() => {
      Object.assign(window, { __beforeNavigation: true })
      return null
    })
    await browser.locator('#target').click({ timeout: 5_000 })
    await expect.poll(() => responses.length, { timeout: 3_000 }).toBeGreaterThan(0)
    for (const response of responses) {
      expect(response.status()).toBe(200)
      expect(response.headers().location).toBeUndefined()
      expect(response.headers()['x-observed-status']).toBe('200')
      expect(response.headers()['x-observed-headers-sent']).toBe('false')
    }
    await browser.locator('#dynamic').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#dynamic')).toHaveText('Dynamic content')
    expect(
      await browser.evaluate(
        () => (window as unknown as { __beforeNavigation?: boolean }).__beforeNavigation === true
      )
    ).toBe(true)
    const stored = await readStored('background')
    expect(stored.status).toBe(308)
    expect(stored.headers!.location).toBe('/redirect-target')
    expect((await fetchPage(path)).status).toBe(308)
  })

  test('sets the selected document status before a callback handles delivery', async () => {
    const path = '/prerender-output/static/callback'
    await restartWithState('callback', '/callback-target', false)
    const response = await fetchPage(path)
    expect(response.status).toBe(308)
    expect(response.headers.get('location')).toBe('/callback-target')
    expect(response.headers.get('x-callback-status')).toBe('308')
    await response.text()
  })
})
