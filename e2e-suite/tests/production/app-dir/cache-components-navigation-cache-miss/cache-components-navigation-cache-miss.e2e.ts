// Ported from test/production/app-dir/cache-components-navigation-cache-miss/cache-components-navigation-cache-miss.test.ts
// Sandbox: fresh
import cheerio from 'cheerio'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

type LiveResponse = Awaited<ReturnType<LivePage['waitForResponse']>>
type LiveBrowser = NonNullable<ReturnType<ReturnType<LivePage['context']>['browser']>>

test.describe('cache-components-navigation-cache-miss', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/cache-components-navigation-cache-miss/cache-components-navigation-cache-miss.test.ts',
  })
  let liveBrowser: LiveBrowser

  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  test.beforeEach(async ({ browser }) => {
    await openPage(browser, next, '/?target=/items/static')
    liveBrowser = livePage().context().browser()!
  })

  const readFile = (file: string) => next.call<string>('readFile', file)
  const readJSON = (file: string) => next.call<any>('readJSON', file)
  const waitForFile = (file: string) =>
    expect(async () => {
      await readFile(file)
    }).toPass({ timeout: 3_000 })

  async function expectMissing(file: string) {
    const error = await readFile(file).then(
      () => undefined,
      (reason: Error) => reason
    )
    // The rest of the message is the host's output.
    expect(error?.message.split('\n')[0]).toMatch(/ENOENT/)
  }

  async function client(pathname: string, testCase: string, caller = 'one') {
    const responses: LiveResponse[] = []
    // Each caller needs its own cookies and router cache, at the same time as
    // the others. e2e gives a test one context, so these are plain live pages.
    const context = await liveBrowser.newContext()
    await context.addCookies([
      { name: 'caller', value: caller, url: next.url },
      { name: 'test-case', value: testCase, url: next.url },
    ])
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const act = createRouterAct(page)
    page.on('response', (response) => {
      if (
        new URL(response.url()).pathname === pathname &&
        response.request().headers().rsc === '1'
      ) {
        responses.push(response)
      }
    })
    await page.goto(next.url + '/?target=' + encodeURIComponent(pathname))
    await page.waitForFunction('window.__NEXT_HYDRATED')
    await page.evaluate('window.__beforeNavigation = true')
    return {
      caller,
      page,
      close: () => context.close(),
      responses,
      navigate: (responseText: string) =>
        act(
          async () => {
            await page.locator('#show-target').click()
            await page.locator('#target').click()
          },
          { includes: responseText }
        ),
    }
  }

  type Client = Awaited<ReturnType<typeof client>>

  function expectFlight(responses: LiveResponse[], dynamic: boolean) {
    expect(responses.length).toBeGreaterThan(0)
    for (const response of responses) {
      expect(response.status()).toBe(200)
      expect(response.headers()['x-nextjs-postponed']).toBeUndefined()
      if (dynamic) {
        expect(response.headers()['cache-control']).toContain('no-store')
        expect(response.headers()['x-nextjs-prerender']).toBeUndefined()
      }
    }
  }

  function expectSucceeded(results: PromiseSettledResult<unknown>[]) {
    for (const result of results) {
      if (result.status === 'rejected') {
        throw result.reason
      }
    }
  }

  async function expectRequestSpecificFlight(current: Client) {
    expectFlight(current.responses, true)
    expect(await current.page.locator('#caller').innerText()).toBe('Caller: ' + current.caller)
    expect(await current.page.evaluate('window.__beforeNavigation')).toBe(true)
  }

  for (const { path, testCase, text, html } of [
    {
      path: '/items/static',
      testCase: 'static',
      text: 'Item: static',
      html: 'complete',
    },
    {
      path: '/client-hole/known',
      testCase: 'client-hole',
      text: 'Client-hole page',
      html: 'initial',
    },
  ]) {
    test(`coalesces blocking misses for complete RSC at ${path}`, async () => {
      const manifest = await readJSON('.next/prerender-manifest.json')
      expect(manifest.routes[path].response).toBe(html)
      expect(manifest.routes[path].prefetchDataRoute).toBeTruthy()
      await next.patchFile(testCase + '.hold', '')
      const first = await client(path, testCase, 'one')
      const second = await client(path, testCase, 'two')
      const navigations = Promise.allSettled([first.navigate(text), second.navigate(text)])
      try {
        await waitForFile(testCase + '.held')
        await waitForFile(testCase + '.requested-one')
        await waitForFile(testCase + '.requested-two')
        expect(first.responses).toHaveLength(0)
        expect(second.responses).toHaveLength(0)
        await next.patchFile(testCase + '.release', '')
        expectSucceeded(await navigations)
        for (const current of [first, second]) {
          expectFlight(current.responses, false)
          expect(await current.page.evaluate('window.__beforeNavigation')).toBe(true)
        }
        const stored = await readJSON(testCase + '.stored.json')
        expect(stored).toEqual({ writes: 1, hasPostponed: false })
        const document = await fetch(next.url + path)
        expect(document.headers.get('x-nextjs-cache')).toBe('HIT')
        await document.text()
      } finally {
        await next.patchFile(testCase + '.release', '')
        await navigations
        await first.close()
        await second.close()
      }
    })
  }

  test('waits for a prerender for an unknown explicitly blocking value', async () => {
    const path = '/blocking/unbuilt'
    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes[path]).toBeUndefined()
    expect(manifest.dynamicRoutes['/blocking/[slug]'].compute).toBe('blocking')
    expect(manifest.dynamicRoutes['/blocking/[slug]'].isExplicitlyBlocking).toBe(true)
    await next.patchFile('unbuilt.cookies', '')
    await next.patchFile('unbuilt.hold', '')
    const current = await client(path, 'unbuilt')
    const navigation = Promise.allSettled([current.navigate('Caller: one')])
    try {
      await waitForFile('unbuilt.held')
      expect(current.responses).toHaveLength(0)
      await next.patchFile('unbuilt.release', '')
      expectSucceeded(await navigation)
      await expectRequestSpecificFlight(current)
      expect(await readJSON('unbuilt.stored.json')).toEqual({
        writes: 1,
        hasPostponed: true,
      })
    } finally {
      await next.patchFile('unbuilt.release', '')
      await navigation
      await current.close()
    }
  })

  test('waits for regeneration after an on-demand blocking prerender expires', async () => {
    const path = '/blocking/expiration'
    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes[path]).toBeUndefined()
    expect(manifest.dynamicRoutes['/blocking/[slug]'].compute).toBe('blocking')
    await next.patchFile('expiration.cookies', '')
    const initial = await client(path, 'expiration', 'one')
    try {
      await initial.navigate('Caller: one')
      await expectRequestSpecificFlight(initial)
      expect(await readJSON('expiration.stored.json')).toEqual({
        writes: 1,
        hasPostponed: true,
      })
    } finally {
      await initial.close()
    }

    await next.patchFile('expiration.expired', '')
    await next.patchFile('expiration.hold', '')
    const current = await client(path, 'expiration', 'two')
    const navigation = Promise.allSettled([current.navigate('Caller: two')])
    try {
      await waitForFile('expiration.held')
      expect(await readFile('expiration.lookup-two')).toBe('expired')
      expect(current.responses).toHaveLength(0)
      await next.patchFile('expiration.release', '')
      expectSucceeded(await navigation)
      await expectRequestSpecificFlight(current)
      await expectMissing('expiration.rendered-before-release')
      expect(await readJSON('expiration.stored.json')).toEqual({
        writes: 2,
        hasPostponed: true,
      })
    } finally {
      await next.patchFile('expiration.release', '')
      await next.call('deleteFile', 'expiration.expired')
      await navigation
      await current.close()
    }
  })

  test('uses the concrete classification for a built partial path under a blocking matcher', async () => {
    const path = '/blocking/required'
    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes[path]).toMatchObject({
      response: 'initial',
      compute: 'resuming',
    })
    expect(manifest.routes[path].prefetchDataRoute).toBeUndefined()
    expect(manifest.dynamicRoutes['/blocking/[slug]'].compute).toBe('blocking')
    await next.patchFile('required.hold', '')
    const current = await client(path, 'required')
    const navigation = Promise.allSettled([current.navigate('Caller: one')])
    try {
      await waitForFile('required.held')
      expectSucceeded(await navigation)
      await expectRequestSpecificFlight(current)
      await expectMissing('required.stored.json')
    } finally {
      await next.patchFile('required.release', '')
      await navigation
      await current.close()
    }
    await expect(async () => {
      expect(await readJSON('required.stored.json')).toEqual({
        writes: 1,
        hasPostponed: true,
      })
    }).toPass({ timeout: 3_000 })
  })

  test('serves concurrent incomplete misses while one background prerender is held', async () => {
    const path = '/items/async'
    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes[path].prefetchDataRoute).toBeUndefined()
    await next.patchFile('async.hold', '')
    const first = await client(path, 'async', 'one')
    const second = await client(path, 'async', 'two')
    const navigations = Promise.allSettled([
      first.navigate('Caller: one'),
      second.navigate('Caller: two'),
    ])
    try {
      await waitForFile('async.held')
      await expect(async () => {
        expect(first.responses.length).toBeGreaterThan(0)
        expect(second.responses.length).toBeGreaterThan(0)
      }).toPass({ timeout: 3_000 })
      expectSucceeded(await navigations)
      for (const current of [first, second]) {
        await expectRequestSpecificFlight(current)
      }
    } finally {
      await next.patchFile('async.release', '')
      await navigations
      await first.close()
      await second.close()
    }
    await expect(async () => {
      expect(await readJSON('async.stored.json')).toEqual({
        writes: 1,
        hasPostponed: true,
      })
    }).toPass({ timeout: 3_000 })
    const cached = await client(path, 'async', 'three')
    try {
      await cached.navigate('Caller: three')
      await expectRequestSpecificFlight(cached)
      expect((await readJSON('async.stored.json')).writes).toBe(1)
    } finally {
      await cached.close()
    }
  })

  test('renders request-specific Flight when a built static path becomes partial', async () => {
    const path = '/items/becomes-partial'
    const testCase = 'becomes-partial'
    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes[path].prefetchDataRoute).toBeTruthy()
    await next.patchFile('becomes-partial.cookies', '')
    await next.patchFile('becomes-partial.hold', '')
    const first = await client(path, testCase, 'one')
    const second = await client(path, testCase, 'two')
    const firstNavigation = Promise.allSettled([first.navigate('Caller: one')])
    let secondNavigation: Promise<PromiseSettledResult<void>[]> | undefined
    try {
      await waitForFile('becomes-partial.held')
      secondNavigation = Promise.allSettled([second.navigate('Caller: two')])
      await waitForFile('becomes-partial.requested-two')
      expect(first.responses).toHaveLength(0)
      expect(second.responses).toHaveLength(0)
      await next.patchFile('becomes-partial.release', '')
      expectSucceeded(await firstNavigation)
      expectSucceeded(await secondNavigation)
      for (const current of [first, second]) {
        await expectRequestSpecificFlight(current)
      }
      expect(await readFile('becomes-partial.lookup-one')).toBe('miss')
      // The second caller must join the pending render. A later cache lookup
      // would not exercise the shared response cache result.
      await expectMissing('becomes-partial.lookup-two')
      expect(await readJSON('becomes-partial.stored.json')).toEqual({
        writes: 1,
        hasPostponed: true,
      })
    } finally {
      await next.patchFile('becomes-partial.release', '')
      await firstNavigation
      await secondNavigation
      await first.close()
      await second.close()
    }
    const cached = await client(path, testCase, 'three')
    try {
      await cached.navigate('Caller: three')
      await expectRequestSpecificFlight(cached)
      expect(await readFile('becomes-partial.lookup-three')).toBe('hit')
      expect((await readJSON('becomes-partial.stored.json')).writes).toBe(1)
    } finally {
      await cached.close()
    }
  })

  for (const { path, testCase, text, cookies } of [
    {
      path: '/items/concurrent',
      testCase: 'concurrent',
      text: 'Item: concurrent',
      cookies: true,
    },
    {
      path: '/complete-shell/known',
      testCase: 'complete-shell',
      text: 'Complete generic shell',
      cookies: false,
    },
  ]) {
    test(`renders Flight when joining a document fallback at ${path}`, async () => {
      if (cookies) {
        await next.patchFile(testCase + '.cookies', '')
      }
      const current = await client(path, testCase, 'navigation')
      const document = fetch(next.url + path, {
        headers: { 'x-hold-shell': testCase, cookie: 'caller=document' },
      })
      const documentSettled = Promise.allSettled([document])
      let navigation: Promise<PromiseSettledResult<void>[]> | undefined
      try {
        await waitForFile(testCase + '.shell-held')
        navigation = Promise.allSettled([current.navigate(text)])
        await waitForFile(testCase + '.requested-navigation')
        await next.patchFile(testCase + '.shell-release', '')
        expectSucceeded(await navigation)
        await expectMissing(testCase + '.lookup-navigation')
        expectFlight(current.responses, true)
        expect(await current.page.evaluate('window.__beforeNavigation')).toBe(true)
        const response = await document
        expect(response.status).toBe(200)
        const html = await response.text()
        if (cookies) {
          expect(await current.page.locator('#caller').innerText()).toBe('Caller: navigation')
          expect(cheerio.load(html)('#caller').text()).toBe('Caller: document')
        } else {
          expect(await readJSON(testCase + '.shell.json')).toEqual({
            hasPostponed: false,
            hasRscData: true,
          })
          expect(html).toContain(text)
        }
      } finally {
        await next.patchFile(testCase + '.shell-release', '')
        await navigation
        await documentSettled
        await current.close()
      }
    })
  }

  for (const { slug, marker, text, responseText, selector } of [
    {
      slug: 'not-found',
      marker: '.not-found',
      text: 'Item not found',
      responseText: 'Item not found',
      selector: 'not-found',
    },
    {
      slug: 'redirect',
      marker: '.redirect',
      text: 'Item: static',
      responseText: 'NEXT_REDIRECT;replace;/items/static;307;',
      selector: 'slug',
    },
  ]) {
    test(`keeps a cold ${slug} prerender out of Flight status`, async () => {
      await next.patchFile(slug + marker, '')
      const current = await client('/items/' + slug, slug)
      try {
        // The expectation matches this route's RSC response. React follows a
        // redirect from an effect, so the target request may start after the
        // scope ends.
        await current.navigate(responseText)
        expectFlight(current.responses, false)
        expect(await current.page.locator('#' + selector).innerText()).toBe(text)
        expect(await current.page.evaluate('window.__beforeNavigation')).toBe(true)
      } finally {
        await current.close()
      }
    })
  }
})
