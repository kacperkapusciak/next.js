// Ported from test/development/app-dir/use-cache-dev/use-cache-dev.test.ts
import { AsyncResource } from 'node:async_hooks'
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementText, expectText } from '../element.util.ts'

test.describe('use-cache-dev', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/use-cache-dev/use-cache-dev.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await fetch(next.url + pathname, init).then((res) => res.text()))

  test('should update cached data after editing a file', async ({ browser }) => {
    await openPage(browser, next, '/')

    const [initialFetchedRandom, initialText, initialMathRandom] = await Promise.all([
      elementText(browser, '#fetchedRandom'),
      elementText(browser, '#text'),
      elementText(browser, '#mathRandom'),
    ])

    expect(initialFetchedRandom).toMatch(/[0,1]\.\d+/)
    expect(initialText).toBe('foo')
    expect(initialMathRandom).toMatch(/[0,1]\.\d+/)

    // Edit something inside of "use cache" in the page.tsx file.
    await next.patchFile('app/page.tsx', (content) => content!.replace('foo', 'bar'))

    let newFetchedRandom!: string
    let newText!: string
    let newMathRandom!: string

    await expect(async () => {
      ;[newFetchedRandom, newText, newMathRandom] = await Promise.all([
        elementText(browser, '#fetchedRandom'),
        elementText(browser, '#text'),
        elementText(browser, '#mathRandom'),
      ])

      // Cached via server components HMR cache:
      expect(newFetchedRandom).toBe(initialFetchedRandom)

      // Edited value:
      expect(newText).toBe('bar')

      // Newly computed value due to cache miss.
      expect(newMathRandom).not.toBe(initialMathRandom)
      expect(newMathRandom).toMatch(/[0,1]\.\d+/)
    }).toPass({ timeout: 3_000 })

    // Now revert the edit.
    await next.patchFile('app/page.tsx', (content) => content!.replace('bar', 'foo'))

    await expect(async () => {
      const [fetchedRandom, text, mathRandom] = await Promise.all([
        elementText(browser, '#fetchedRandom'),
        elementText(browser, '#text'),
        elementText(browser, '#mathRandom'),
      ])

      // Cached via server components HMR cache:
      expect(fetchedRandom).toBe(initialFetchedRandom)

      // Edited value:
      expect(text).toBe(initialText)

      // Newly computed value due to cache miss, because the initial request did
      // not use an HMR hash for the cache key.
      // TODO: Can we get a cache hit here? It's a micro optimization though.
      expect(mathRandom).not.toBe(initialFetchedRandom)
      expect(mathRandom).not.toBe(newMathRandom)
      expect(mathRandom).toMatch(/[0,1]\.\d+/)
    }).toPass({ timeout: 3_000 })

    // Apply the initial edit again.
    await next.patchFile(
      'app/page.tsx',
      (content) => content!.replace('foo', 'bar'),
      AsyncResource.bind(() =>
        expect(async () => {
          const [fetchedRandom, text, mathRandom] = await Promise.all([
            elementText(browser, '#fetchedRandom'),
            elementText(browser, '#text'),
            elementText(browser, '#mathRandom'),
          ])

          // This should be a full cache hit now:
          expect(fetchedRandom).toBe(newFetchedRandom)
          expect(text).toBe(newText)

          if (isTurbopack) {
            // TODO: Turbopack does not provide content hashes during HMR, so we
            // actually get a cache miss. However, fetchedRandom is still cached
            // because of the server components HMR cache.
            expect(mathRandom).not.toBe(newMathRandom)
            expect(mathRandom).toMatch(/[0,1]\.\d+/)
          } else {
            expect(mathRandom).toBe(newMathRandom)
          }
        }).toPass({ timeout: 3_000 })
      )
    )
  })

  test('should update cached data used by a route handler after editing a file', async () => {
    const initialData = await fetch(next.url + '/api/cached').then((res) => res.json())

    expect(initialData.text).toBe('foo')
    expect(initialData.uncachedText).toBe('foo')
    expect(initialData.mathRandom).toEqual(expect.any(Number))

    // A subsequent fetch returns the same cached value.
    const cachedData = await fetch(next.url + '/api/cached').then((res) => res.json())

    expect(cachedData.text).toBe('foo')
    expect(cachedData.mathRandom).toBe(initialData.mathRandom)

    // Edit the source literals inside and outside of "use cache".
    await next.patchFile('app/api/cached/route.ts', (content) => content!.replaceAll('foo', 'bar'))

    // Wait until the route handler module has recompiled. The uncached value
    // is read outside of "use cache", so it reflects the edited source. This
    // ensures we then assert the cached value against the post-edit module,
    // not a request that raced the recompilation.
    await expect(async () => {
      const recompiledData = await fetch(next.url + '/api/cached').then((res) => res.json())

      expect(recompiledData.uncachedText).toBe('bar')
    }).toPass({ timeout: 3_000 })

    const newData = await fetch(next.url + '/api/cached').then((res) => res.json())

    // The cached function should return the edited value and recompute its
    // random value due to a cache miss.
    expect(newData.text).toBe('bar')
    expect(newData.mathRandom).not.toBe(initialData.mathRandom)
  })

  test('should update cached data used by a page fetched without a cookie after editing a file', async () => {
    // `next.render$` fetches directly, without the browser HMR client. The
    // edit is still reflected because the HMR refresh hash is sourced on the
    // server, not from a client-set cookie.
    let $ = await render$('/cached-page')
    const initialText = $('#text').text()
    const initialMathRandom = $('#mathRandom').text()

    expect(initialText).toBe('foo')
    expect($('#uncachedText').text()).toBe('foo')

    // A subsequent fetch returns the same cached value.
    $ = await render$('/cached-page')

    expect($('#text').text()).toBe('foo')
    expect($('#mathRandom').text()).toBe(initialMathRandom)

    // Edit the source literals inside and outside of "use cache".
    await next.patchFile('app/cached-page/page.tsx', (content) => content!.replaceAll('foo', 'bar'))

    // Wait until the page module has recompiled. The uncached value is read
    // outside of "use cache", so it reflects the edited source. This ensures
    // we then assert the cached value against the post-edit module, not a
    // request that raced the recompilation.
    await expect(async () => {
      const $$ = await render$('/cached-page')

      expect($$('#uncachedText').text()).toBe('bar')
    }).toPass({ timeout: 3_000 })

    $ = await render$('/cached-page')

    // The cached function should return the edited value and recompute its
    // random value due to a cache miss.
    expect($('#text').text()).toBe('bar')
    expect($('#mathRandom').text()).not.toBe(initialMathRandom)
  })

  test('should return cached data after reload', async () => {
    let $ = await render$('/')
    const initialContent = $('#container').text()
    $ = await render$('/')
    const content = $('#container').text()

    expect(content).toEqual(initialContent)
  })

  test('should return fresh data after hard reload', async () => {
    let $ = await render$('/')
    const initialContent = $('#container').text()

    $ = await render$('/', { headers: { 'cache-control': 'no-cache' } })

    const hardReloadContent = $('#container').text()

    expect(hardReloadContent).not.toEqual(initialContent)

    // After a subsequent soft reload, cached data from the hard reload should
    // be returned.

    const softReloadContent = $('#container').text()

    expect(softReloadContent).toEqual(hardReloadContent)
  })

  test('should successfully finish compilation when "use cache" directive is added/removed', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    let cliOutputLength = (await next.get<string>('cliOutput')).length

    // Disable "use cache" directive
    await next.patchFile('app/page.tsx', (content) =>
      content!.replace(`'use cache'`, `// 'use cache'`)
    )

    await expect(async () => {
      expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).toContain('GET / 200')
    }).toPass({ timeout: 10_000 })

    cliOutputLength = (await next.get<string>('cliOutput')).length

    // Re-enable "use cache" directive
    await next.patchFile('app/page.tsx', (content) =>
      content!.replace(`// 'use cache'`, `'use cache'`)
    )

    await expect(async () => {
      expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).toContain('GET / 200')
    }).toPass({ timeout: 10_000 })
  })

  test('should handle edits on nested pages', async ({ browser }) => {
    // Regression test: the HMR refresh hash was previously transported in a
    // cookie that was scoped per path, so the hash set while on one route
    // wasn't sent for a different (nested) route, and an edit there was
    // masked by a stale hash. The hash is now sourced server-side and is
    // path-independent, so this can't recur; the test still guards that an
    // edit to a nested page is reflected after navigating to it.
    await openPage(browser, next, '/')

    // Edit something in the root page.tsx file.
    await next.patchFile('app/page.tsx', (content) => content!.replace('foo', 'bar'))

    // Navigate to the nested page. This an explicit hard navigation. A soft
    // navigation plus refresh would also reproduce the issue.
    await openPage(browser, next, '/some/path', { waitHydration: false })

    expect(await elementText(browser, '#greeting')).toBe('Hi')

    // Edit something in the nested page.tsx file.
    await next.patchFile('app/some/path/page.tsx', (content) => content!.replace('Hi', 'Hello'))

    await expectText(browser, '#greeting', 'Hello')
  })
})
