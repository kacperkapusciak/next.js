// Ported from test/e2e/getserversideprops/test/index.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import escapeRegex from 'escape-string-regexp'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

const { fetchViaHTTP, normalizeRegEx, renderViaHTTP } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const bodyText = (browser: Browser) => browser.evaluate(() => document.body.innerText)

function expectDirectives(header: string | null, directives: string[]) {
  const split = (header ?? '').split(',').map((directive) => directive.trim())
  expect(split).toEqual(expect.arrayContaining(directives))
  expect(split).toHaveLength(directives.length)
}

let buildId: string

const expectedManifestRoutes = () => [
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/index\\.json$`),
    page: '/',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/another\\.json$`),
    page: '/another',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/blog\\.json$`),
    page: '/blog',
  },
  {
    namedDataRouteRegex: `^/_next/data/${escapeRegex(buildId)}/blog/(?<nxtPpost>[^/]+?)\\.json$`,
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/blog\\/([^\\/]+?)\\.json$`
    ),
    page: '/blog/[post]',
    routeKeys: {
      nxtPpost: 'nxtPpost',
    },
  },
  {
    namedDataRouteRegex: `^/_next/data/${escapeRegex(
      buildId
    )}/blog/(?<nxtPpost>[^/]+?)/(?<nxtPcomment>[^/]+?)\\.json$`,
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/blog\\/([^\\/]+?)\\/([^\\/]+?)\\.json$`
    ),
    page: '/blog/[post]/[comment]',
    routeKeys: {
      nxtPpost: 'nxtPpost',
      nxtPcomment: 'nxtPcomment',
    },
  },
  {
    namedDataRouteRegex: `^/_next/data/${escapeRegex(buildId)}/catchall/(?<nxtPpath>.+?)\\.json$`,
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/catchall\\/(.+?)\\.json$`
    ),
    page: '/catchall/[...path]',
    routeKeys: {
      nxtPpath: 'nxtPpath',
    },
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/custom-cache\\.json$`
    ),
    page: '/custom-cache',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/default-revalidate\\.json$`
    ),
    page: '/default-revalidate',
  },
  {
    dataRouteRegex: `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/early-request-end\\.json$`,
    page: '/early-request-end',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/enoent\\.json$`),
    page: '/enoent',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/invalid-keys\\.json$`
    ),
    page: '/invalid-keys',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/non-json\\.json$`),
    page: '/non-json',
  },
  {
    dataRouteRegex: `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/not-found\\.json$`,
    page: '/not-found',
  },
  {
    dataRouteRegex: `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/not\\-found\\/([^\\/]+?)\\.json$`,
    namedDataRouteRegex: `^/_next/data/${escapeRegex(
      buildId
    )}/not\\-found/(?<nxtPslug>[^/]+?)\\.json$`,
    page: '/not-found/[slug]',
    routeKeys: {
      nxtPslug: 'nxtPslug',
    },
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/promise\\.json$`),
    page: '/promise',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/promise\\/mutate-res\\.json$`
    ),
    page: '/promise/mutate-res',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/promise\\/mutate-res-no-streaming\\.json$`
    ),
    page: '/promise/mutate-res-no-streaming',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/promise\\/mutate-res-props\\.json$`
    ),
    page: '/promise/mutate-res-props',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/refresh\\.json$`),
    page: '/refresh',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/rewrite-target\\.json$`
    ),
    page: '/rewrite-target',
  },
  {
    dataRouteRegex: normalizeRegEx(`^\\/_next\\/data\\/${escapeRegex(buildId)}\\/slow\\.json$`),
    page: '/slow',
  },
  {
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/something\\.json$`
    ),
    page: '/something',
  },
  {
    namedDataRouteRegex: `^/_next/data/${escapeRegex(
      buildId
    )}/user/(?<nxtPuser>[^/]+?)/profile\\.json$`,
    dataRouteRegex: normalizeRegEx(
      `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/user\\/([^\\/]+?)\\/profile\\.json$`
    ),
    page: '/user/[user]/profile',
    routeKeys: {
      nxtPuser: 'nxtPuser',
    },
  },
]

const navigateTest = (next: NextApp) => {
  test('should navigate between pages successfully', async ({ browser }) => {
    const toBuild = [
      '/',
      '/another',
      '/something',
      '/normal',
      '/blog/post-1',
      '/blog/post-1/comment-1',
    ]

    await Promise.all(toBuild.map((pg) => renderViaHTTP(next.url, pg)))

    await openPage(browser, next, '/')
    let text = await readText(browser, 'p')
    expect(text).toMatch(/hello.*?world/)

    // go to /another
    async function goFromHomeToAnother() {
      await browser.locator('#another').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/hello.*?world/)
    }
    await goFromHomeToAnother()

    // go to /
    async function goFromAnotherToHome() {
      await browser.evaluate('window.didTransition = 1')
      await browser.locator('#home').click()
      await browser.locator('#another').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/hello.*?world/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)
    }
    await goFromAnotherToHome()

    await goFromHomeToAnother()
    const snapTime = await readText(browser, '#anotherTime')

    // Re-visit page
    await goFromAnotherToHome()
    await goFromHomeToAnother()

    const nextTime = await readText(browser, '#anotherTime')
    expect(snapTime).not.toMatch(nextTime)

    // Reset to Home for next test
    await goFromAnotherToHome()

    // go to /something
    await browser.locator('#something').click()
    await browser.locator('#home').waitFor({ timeout: 10_000 })
    text = await readText(browser, 'p')
    expect(text).toMatch(/hello.*?world/)
    expect(await browser.evaluate('window.didTransition')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await browser.locator('#post-1').waitFor({ timeout: 10_000 })

    // go to /blog/post-1
    await browser.locator('#post-1').click()
    await browser.locator('#home').waitFor({ timeout: 10_000 })
    text = await readText(browser, 'p')
    expect(text).toMatch(/Post:.*?post-1/)
    expect(await browser.evaluate('window.didTransition')).toBe(1)

    // go to /
    await browser.locator('#home').click()
    await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

    // go to /blog/post-1/comment-1
    await browser.locator('#comment-1').click()
    await browser.locator('#home').waitFor({ timeout: 10_000 })
    text = await readText(browser, 'p:nth-child(2)')
    expect(text).toMatch(/Comment:.*?comment-1/)
    expect(await browser.evaluate('window.didTransition')).toBe(1)
  })
}

const runTests = (next: NextApp, isDev = false, isDeploy = false) => {
  navigateTest(next)

  test('should work with early request ending', async () => {
    const res = await fetchViaHTTP(next.url, '/early-request-end')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('hello from gssp')
  })

  test('should allow POST request for getServerSideProps page', async () => {
    const res = await fetchViaHTTP(next.url, '/', undefined, {
      method: 'POST',
    })
    expect(res.status).toBe(200)
    expect(await res.text()).toMatch(/hello.*?world/)
  })

  test('should render correctly when notFound is false (non-dynamic)', async () => {
    const res = await fetchViaHTTP(next.url, '/not-found')

    expect(res.status).toBe(200)
  })

  test('should render 404 correctly when notFound is returned (non-dynamic)', async () => {
    const res = await fetchViaHTTP(next.url, '/not-found', { hiding: true })

    expect(res.status).toBe(404)
    expect(await res.text()).toContain('Custom 404 page')
  })

  test('should render 404 correctly when notFound is returned client-transition (non-dynamic)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/not-found?hiding=true')
    })()`)

    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    expect(await readText(browser, 'html')).toContain('Custom 404 page')
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should render correctly when notFound is false (dynamic)', async () => {
    const res = await fetchViaHTTP(next.url, '/not-found/first')

    expect(res.status).toBe(200)
  })

  test('should render 404 correctly when notFound is returned (dynamic)', async () => {
    const res = await fetchViaHTTP(next.url, '/not-found/first', {
      hiding: true,
    })

    expect(res.status).toBe(404)
    expect(await res.text()).toContain('Custom 404 page')
  })

  test('should render 404 correctly when notFound is returned client-transition (dynamic)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/not-found/first?hiding=true')
    })()`)

    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    expect(await readText(browser, 'html')).toContain('Custom 404 page')
    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should SSR normal page correctly', async () => {
    const html = await renderViaHTTP(next.url, '/')
    expect(html).toMatch(/hello.*?world/)
  })

  test('should SSR getServerSideProps page correctly', async () => {
    const html = await renderViaHTTP(next.url, '/blog/post-1')
    expect(html).toMatch(/Post:.*?post-1/)
  })

  test('should handle throw ENOENT correctly', async () => {
    const res = await fetchViaHTTP(next.url, '/enoent')
    const html = await res.text()

    if (isDev) {
      expect(html).toContain('oof')
    } else {
      expect(res.status).toBe(500)
      expect(html).toContain('custom pages/500')
      expect(html).not.toContain('Custom 404 page')
    }
  })

  test('should have gssp in __NEXT_DATA__', async () => {
    const html = await renderViaHTTP(next.url, '/')
    const $ = cheerio.load(html)
    expect(JSON.parse($('#__NEXT_DATA__').text()).gssp).toBe(true)
  })

  test('should not have gssp in __NEXT_DATA__ for non-GSSP page', async () => {
    const html = await renderViaHTTP(next.url, '/normal')
    const $ = cheerio.load(html)
    expect('gssp' in JSON.parse($('#__NEXT_DATA__').text())).toBe(false)
  })

  test('should supply query values SSR', async () => {
    const html = await renderViaHTTP(next.url, '/blog/post-1?hello=world')
    const $ = cheerio.load(html)
    const params = $('#params').text()
    expect(JSON.parse(params)).toEqual({ post: 'post-1' })
    const query = $('#query').text()
    expect(JSON.parse(query)).toEqual({ hello: 'world', post: 'post-1' })
  })

  test('should supply params values for catchall correctly', async () => {
    const html = await renderViaHTTP(next.url, '/catchall/first')
    const $ = cheerio.load(html)
    const params = $('#params').text()
    expect(JSON.parse(params)).toEqual({ path: ['first'] })
    const query = $('#query').text()
    expect(JSON.parse(query)).toEqual({ path: ['first'] })

    const data = JSON.parse(
      await renderViaHTTP(next.url, `/_next/data/${buildId}/catchall/first.json`)
    )

    expect(data.pageProps.params).toEqual({ path: ['first'] })
  })

  test('should have original req.url for /_next/data request dynamic page', async () => {
    const curUrl = `/_next/data/${buildId}/blog/post-1.json`
    const data = await renderViaHTTP(next.url, curUrl)
    const { appProps, pageProps } = JSON.parse(data)

    expect(pageProps.resolvedUrl).toEqual('/blog/post-1')

    expect(appProps).toEqual({
      url: curUrl,
      query: { post: 'post-1' },
      asPath: '/blog/post-1',
      pathname: '/blog/[post]',
    })
  })

  test('should have original req.url for /_next/data request dynamic page with query', async () => {
    const curUrl = `/_next/data/${buildId}/blog/post-1.json`
    const data = await renderViaHTTP(next.url, curUrl, { hello: 'world' })
    const { appProps, pageProps } = JSON.parse(data)

    expect(pageProps.resolvedUrl).toEqual('/blog/post-1?hello=world')

    expect(appProps).toEqual({
      url: curUrl + '?hello=world',
      query: { post: 'post-1', hello: 'world' },
      asPath: '/blog/post-1?hello=world',
      pathname: '/blog/[post]',
    })
  })

  test('should have original req.url for /_next/data request', async () => {
    const curUrl = `/_next/data/${buildId}/something.json`
    const data = await renderViaHTTP(next.url, curUrl)
    const { appProps, pageProps } = JSON.parse(data)

    expect(pageProps.resolvedUrl).toEqual('/something')

    expect(appProps).toEqual({
      url: curUrl,
      query: {},
      asPath: '/something',
      pathname: '/something',
    })
  })

  test('should have original req.url for /_next/data request with query', async () => {
    const curUrl = `/_next/data/${buildId}/something.json`
    const data = await renderViaHTTP(next.url, curUrl, { hello: 'world' })
    const { appProps, pageProps } = JSON.parse(data)

    expect(pageProps.resolvedUrl).toEqual('/something?hello=world')

    expect(appProps).toEqual({
      url: curUrl + '?hello=world',
      query: { hello: 'world' },
      asPath: '/something?hello=world',
      pathname: '/something',
    })
  })

  test('should have correct req.url and query for direct visit dynamic page', async () => {
    const html = await renderViaHTTP(next.url, '/blog/post-1')
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/blog/post-1')
    expect(JSON.parse($('#app-query').text())).toEqual({ post: 'post-1' })
    expect($('#resolved-url').text()).toBe('/blog/post-1')
    expect($('#as-path').text()).toBe('/blog/post-1')
  })

  test('should have correct req.url and query for direct visit dynamic page rewrite direct', async () => {
    const html = await renderViaHTTP(next.url, '/blog-post-1')
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/blog-post-1')
    expect(JSON.parse($('#app-query').text())).toEqual({ post: 'post-1' })
    expect($('#resolved-url').text()).toBe('/blog/post-1')
    expect($('#as-path').text()).toBe('/blog-post-1')
  })

  test('should have correct req.url and query for direct visit dynamic page rewrite direct with internal query', async () => {
    const html = await renderViaHTTP(next.url, '/blog-post-2')
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/blog-post-2')
    expect(JSON.parse($('#app-query').text())).toEqual({
      post: 'post-2',
      hello: 'world',
    })
    expect($('#resolved-url').text()).toBe('/blog/post-2')
    expect($('#as-path').text()).toBe('/blog-post-2')
  })

  test('should have correct req.url and query for direct visit dynamic page rewrite param', async () => {
    const html = await renderViaHTTP(next.url, '/blog-post-3')
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/blog-post-3')
    expect(JSON.parse($('#app-query').text())).toEqual({
      post: 'post-3',
      param: 'post-3',
    })
    expect($('#resolved-url').text()).toBe('/blog/post-3')
    expect($('#as-path').text()).toBe('/blog-post-3')
  })

  test('should have correct req.url and query for direct visit dynamic page with query', async () => {
    const html = await renderViaHTTP(next.url, '/blog/post-1', {
      hello: 'world',
    })
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/blog/post-1?hello=world')
    expect(JSON.parse($('#app-query').text())).toEqual({
      post: 'post-1',
      hello: 'world',
    })
    expect($('#resolved-url').text()).toBe('/blog/post-1?hello=world')
    expect($('#as-path').text()).toBe('/blog/post-1?hello=world')
  })

  test('should have correct req.url and query for direct visit', async () => {
    const html = await renderViaHTTP(next.url, '/something')
    const $ = cheerio.load(html)
    expect($('#app-url').text()).toContain('/something')
    expect(JSON.parse($('#app-query').text())).toEqual({})
    expect($('#resolved-url').text()).toBe('/something')
    expect($('#as-path').text()).toBe('/something')
  })

  test('should not include rewrite query params in `asPath` and `req.url`', async () => {
    const $ = cheerio.load(await renderViaHTTP(next.url, '/rewrite-source/foo'))
    expect($('h1').text()).toBe('rewrite-target')
    expect($('#as-path').text()).toBe('/rewrite-source/foo')
    expect($('#req-url').text()).toBe('/rewrite-source/foo')
  })

  test('should return data correctly', async () => {
    const data = JSON.parse(await renderViaHTTP(next.url, `/_next/data/${buildId}/something.json`))
    expect(data.pageProps.world).toBe('world')
  })

  test('should pass query for data request', async () => {
    const data = JSON.parse(
      await renderViaHTTP(next.url, `/_next/data/${buildId}/something.json?another=thing`)
    )
    expect(data.pageProps.query.another).toBe('thing')
  })

  test('should return data correctly for dynamic page', async () => {
    const data = JSON.parse(
      await renderViaHTTP(next.url, `/_next/data/${buildId}/blog/post-1.json`)
    )
    expect(data.pageProps.post).toBe('post-1')
  })

  test('should return data correctly when props is a promise', async () => {
    const html = await renderViaHTTP(next.url, `/promise`)
    expect(html).toMatch(/hello.*?promise/)
  })

  test('should navigate to a normal page and back', async ({ browser }) => {
    await openPage(browser, next, '/')
    let text = await readText(browser, 'p')
    expect(text).toMatch(/hello.*?world/)

    await browser.locator('#normal').click()
    await browser.locator('#normal-text').waitFor({ timeout: 10_000 })
    text = await readText(browser, '#normal-text')
    expect(text).toMatch(/a normal page/)
  })

  test('should load a fast refresh page', async ({ browser }) => {
    await openPage(browser, next, '/refresh')
    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('p').first()).toHaveText(/client loaded/, { timeout: 3_000 })
  })

  test('should provide correct query value for dynamic page', async () => {
    const html = await renderViaHTTP(next.url, '/blog/post-1?post=something-else')
    const $ = cheerio.load(html)
    const query = JSON.parse($('#query').text())
    expect(query.post).toBe('post-1')
  })

  test('should parse query values on mount correctly', async ({ browser }) => {
    await openPage(browser, next, '/blog/post-1?another=value')
    await expect(async () => {
      const text = await readText(browser, '#query')
      expect(text).toMatch(/another.*?value/)
      expect(text).toMatch(/post.*?post-1/)
    }).toPass({ timeout: 3_000 })
  })

  test('should pass query for data request on navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = true')
    await browser.locator('#something-query').click()
    await browser.locator('#initial-query').waitFor({ timeout: 10_000 })
    const query = JSON.parse(await readText(browser, '#initial-query'))
    expect(await browser.evaluate('window.beforeNav')).toBe(true)
    expect(query.another).toBe('thing')
  })

  test('should reload page on failed data request', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeClick = "abc"')
    await browser.locator('#broken-post').click()
    await expect(async () => {
      expect(await browser.evaluate('window.beforeClick')).not.toEqual('abc')
    }).toPass({ timeout: 3_000 })
  })

  test('should always call getServerSideProps without caching', async () => {
    const initialRes = await fetchViaHTTP(next.url, '/something')
    const initialHtml = await initialRes.text()
    expect(initialHtml).toMatch(/hello.*?world/)

    const newRes = await fetchViaHTTP(next.url, '/something')
    const newHtml = await newRes.text()
    expect(newHtml).toMatch(/hello.*?world/)
    expect(initialHtml !== newHtml).toBe(true)

    const newerRes = await fetchViaHTTP(next.url, '/something')
    const newerHtml = await newerRes.text()
    expect(newerHtml).toMatch(/hello.*?world/)
    expect(newHtml !== newerHtml).toBe(true)
  })

  test('should not re-call getServerSideProps when updating query', async ({ browser }) => {
    await openPage(browser, next, '/something?hello=world')
    await setTimeout(2000)

    const query = await readText(browser, '#query')
    expect(JSON.parse(query)).toEqual({ hello: 'world' })

    const initialRandom = await browser.evaluate<number>(
      'window.__NEXT_DATA__.props.pageProps.random'
    )

    const curRandom = await readText(browser, '#random')
    expect(curRandom).toBe(initialRandom + '')
  })

  test('should not trigger an error when a data request is cancelled due to another navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    await browser.locator("[href='/redirect-page']").first().click()

    // redirect-page will redirect to /normal
    await expect(async () => {
      expect(await bodyText(browser)).toContain('a normal page')
    }).toPass({ timeout: 3_000 })

    // there should not be any console errors
    const logs = await browserLogs(browser)
    expect(logs.filter((log) => log.source === 'error').length).toBe(0)
  })

  test('should dedupe server data requests', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Keep the first data request in flight until all four clicks have run.
    // Otherwise the navigation can unmount the link between clicks.
    const slowData = /\/_next\/data\/(?:.*\/)?slow\.json[^/]*$/
    let release!: () => void
    const clicksDone = new Promise<void>((resolve) => {
      release = resolve
    })
    let requests = 0
    await browser.route(slowData, async (route) => {
      requests++
      await clicksDone
      await route.continue()
    })

    try {
      await Promise.all([browser.waitForRequest(slowData), browser.locator('#slow').click()])
      await browser.locator('#slow').click()
      await browser.locator('#slow').click()
      await browser.locator('#slow').click()
    } finally {
      release()
    }

    await expect(browser.locator('#hit')).toHaveText('hit: 1', { timeout: 10_000 })
    expect(await bodyText(browser)).toContain('a slow page')
    expect(requests).toBe(1)

    // Should send request again
    await browser.locator('#home').click()
    await browser.locator('#slow').waitFor({ timeout: 10_000 })
    await browser.locator('#slow').click()
    await expect(browser.locator('#hit')).toHaveText('hit: 2', { timeout: 10_000 })
    expect(await bodyText(browser)).toContain('a slow page')
    expect(requests).toBe(2)
  })

  if (isDev) {
    test('should not show warning from url prop being returned', async () => {
      const urlPropPage = 'pages/url-prop.js'
      await next.patchFile(
        urlPropPage,
        `
        export async function getServerSideProps() {
          return {
            props: {
              url: 'something'
            }
          }
        }

        export default ({ url }) => <p>url: {url}</p>
      `
      )

      const html = await renderViaHTTP(next.url, '/url-prop')
      await next.call('deleteFile', urlPropPage)
      expect(await next.get<string>('cliOutput')).not.toMatch(
        /The prop `url` is a reserved prop in Next.js for legacy reasons and will be overridden on page \/url-prop/
      )
      expect(html).toMatch(/url:.*?something/)
    })

    test('should show error for extra keys returned from getServerSideProps', async () => {
      const html = await renderViaHTTP(next.url, '/invalid-keys')
      expect(html).toContain(
        `Additional keys were returned from \`getServerSideProps\`. Properties intended for your component must be nested under the \`props\` key, e.g.:`
      )
      expect(html).toContain(`Keys that need to be moved: world, query, params, time, random`)
    })

    test('should show error for invalid JSON returned from getServerSideProps', async () => {
      const html = await renderViaHTTP(next.url, '/non-json')
      expect(html).toContain('Error serializing `.time` returned from `getServerSideProps`')
    })

    test('should show error for invalid JSON returned from getStaticProps on CST', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#non-json').click()

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toMatch(
        /Error serializing `.time` returned from `getServerSideProps`/
      )
    })

    test('should show error for accessing res after gssp returns', async () => {
      const html = await renderViaHTTP(next.url, '/promise/mutate-res')
      expect(html).toContain(`You should not access 'res' after getServerSideProps resolves`)
    })

    test('should show error for accessing res through props promise after gssp returns', async () => {
      const html = await renderViaHTTP(next.url, '/promise/mutate-res-props')
      expect(html).toContain(`You should not access 'res' after getServerSideProps resolves`)
    })

    test('should only warn for accessing res if not streaming', async () => {
      const html = await renderViaHTTP(next.url, '/promise/mutate-res-no-streaming')
      expect(html).not.toContain(`You should not access 'res' after getServerSideProps resolves`)
      expect(await next.get<string>('cliOutput')).toContain(
        `You should not access 'res' after getServerSideProps resolves`
      )
    })
  } else {
    test('should not fetch data on mount', async ({ browser }) => {
      await openPage(browser, next, '/blog/post-100')
      await browser.evaluate('window.thisShouldStay = true')
      await setTimeout(2 * 1000)
      const val = await browser.evaluate('window.thisShouldStay')
      expect(val).toBe(true)
    })

    if (!isDeploy) {
      test('should output routes-manifest correctly', async () => {
        const { dataRoutes } = JSON.parse(
          await next.call<string>('readFile', '.next/routes-manifest.json')
        )
        for (const route of dataRoutes) {
          route.dataRouteRegex = normalizeRegEx(route.dataRouteRegex)
        }

        expect(dataRoutes).toEqual(expectedManifestRoutes())
      })
    }

    test('should set default caching header', async () => {
      const resPage = await fetchViaHTTP(next.url, `/something`)
      expectDirectives(resPage.headers.get('cache-control'), [
        'private',
        'no-cache',
        'no-store',
        'max-age=0',
        'must-revalidate',
      ])

      const resData = await fetchViaHTTP(next.url, `/_next/data/${buildId}/something.json`)
      expectDirectives(resData.headers.get('cache-control'), [
        'private',
        'no-cache',
        'no-store',
        'max-age=0',
        'must-revalidate',
      ])
    })

    test('should respect custom caching header', async () => {
      const resPage = await fetchViaHTTP(next.url, `/custom-cache`)
      expectDirectives(resPage.headers.get('cache-control'), ['public', 'max-age=3600'])

      const resData = await fetchViaHTTP(next.url, `/_next/data/${buildId}/custom-cache.json`)
      expectDirectives(resData.headers.get('cache-control'), ['public', 'max-age=3600'])
    })

    test('should not show error for invalid JSON returned from getServerSideProps', async () => {
      const html = await renderViaHTTP(next.url, '/non-json')
      expect(html).not.toContain('Error serializing')
      expect(html).toContain('hello ')
    })

    test('should not show error for invalid JSON returned from getStaticProps on CST', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#non-json').click()
      await expect.poll(() => bodyText(browser), { timeout: 30_000 }).toMatch(/hello /)
    })

    test('should not show error for accessing res after gssp returns', async () => {
      const html = await renderViaHTTP(next.url, '/promise/mutate-res')
      expect(html).toMatch(/hello.*?res/)
    })

    test('should not warn for accessing res after gssp returns', async () => {
      const html = await renderViaHTTP(next.url, '/promise/mutate-res')
      expect(html).toMatch(/hello.*?res/)
    })
  }
}

test.describe('getServerSideProps', () => {
  const next = createNextApp({
    source: 'test/e2e/getserversideprops/test/index.test.ts',
    setup: {
      files: {
        pages: fileRef('../app/pages'),
        public: fileRef('../app/public'),
        'world.txt': fileRef('../app/world.txt'),
        'next.config.js': fileRef('../app/next.config.js'),
      },
      patchFileDelay: 500,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  test.beforeAll(async () => {
    buildId = await next.get<string>('buildId')
  })

  runTests(next, isNextDev, process.env.NEXT_TEST_MODE === 'deploy')
})
