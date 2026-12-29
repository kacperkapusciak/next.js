// Ported from test/e2e/app-dir/dynamic-data/dynamic-data.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev, isTurbopack, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const hostEnv = { __TEST_SENTINEL: 'at buildtime' }

test.describe('dynamic-data', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/dynamic-data/dynamic-data.test.ts',
    hostEnv,
    setup: { files: fileRef('fixtures/main') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test('should render the dynamic apis dynamically when used in a top-level scope', async () => {
    const $ = await render$('/top-level?foo=foosearch', {
      headers: {
        fooheader: 'foo header value',
        cookie: 'foocookie=foo cookie value',
      },
    })
    if (isNextDev) {
      // in dev we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else if (process.env.__NEXT_CACHE_COMPONENTS) {
      // in PPR we expect the shell to be rendered at build and the page to be rendered at runtime
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      // in static generation we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    }

    expect($('#headers .fooheader').text()).toBe('foo header value')
    expect($('#cookies .foocookie').text()).toBe('foo cookie value')
    expect($('#searchparams .foo').text()).toBe('foosearch')
  })

  test('should render the dynamic apis dynamically when used in a top-level scope with force dynamic', async () => {
    const $ = await render$('/force-dynamic?foo=foosearch', {
      headers: {
        fooheader: 'foo header value',
        cookie: 'foocookie=foo cookie value',
      },
    })
    if (isNextDev) {
      // in dev we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else if (process.env.__NEXT_CACHE_COMPONENTS) {
      // @TODO this should actually be build but there is a bug in how we do segment level dynamic in PPR at the moment
      // see note in create-component-tree
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      // in static generation we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    }

    expect($('#headers .fooheader').text()).toBe('foo header value')
    expect($('#cookies .foocookie').text()).toBe('foo cookie value')
    expect($('#searchparams .foo').text()).toBe('foosearch')
  })

  test('should render empty objects for dynamic APIs when rendering with force-static', async () => {
    const $ = await render$('/force-static?foo=foosearch', {
      headers: {
        fooheader: 'foo header value',
        cookie: 'foocookie=foo cookie value',
      },
    })
    if (isNextDev) {
      // in dev we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else if (process.env.__NEXT_CACHE_COMPONENTS) {
      // in PPR we expect the shell to be rendered at build and the page to be rendered at runtime
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      // we expect there to be a suspense boundary in fallback state
      expect($('#boundary').html()).toBeNull()
    } else {
      // in static generation we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      // we expect there to be no suspense boundary in fallback state
      expect($('#boundary').html()).toBeNull()
    }

    expect($('#headers .fooheader').html()).toBeNull()
    expect($('#cookies .foocookie').html()).toBeNull()
    expect($('#searchparams .foo').html()).toBeNull()
  })

  test('should track searchParams access as dynamic when the Page is a client component', async () => {
    const $ = await render$('/client-page?foo=foosearch', {
      headers: {
        fooheader: 'foo header value',
        cookie: 'foocookie=foo cookie value',
      },
    })
    if (isNextDev) {
      // in dev we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      // we don't assert the state of the fallback because it can depend on the timing
      // of when streaming starts and how fast the client references resolve
    } else if (process.env.__NEXT_CACHE_COMPONENTS) {
      // in PPR we expect the shell to be rendered at build and the page to be rendered at runtime
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at runtime')
      // we expect there to be a suspense boundary in fallback state
      expect($('#boundary').html()).not.toBeNull()
    } else {
      // in static generation we expect the entire page to be rendered at runtime
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      // we don't assert the state of the fallback because it can depend on the timing
      // of when streaming starts and how fast the client references resolve
    }

    expect($('#searchparams .foo').text()).toBe('foosearch')
  })

  if (!isNextDev) {
    test('should track dynamic apis when rendering app routes', async () => {
      expect(await next.get<string>('cliOutput')).toContain(
        `Caught Error: Dynamic server usage: Route /routes/url couldn't be rendered statically because it used \`request.url\`.`
      )
      expect(await next.get<string>('cliOutput')).toContain(
        `Caught Error: Dynamic server usage: Route /routes/next-url couldn't be rendered statically because it used \`nextUrl.toString\`.`
      )
    })
  }
})

test.describe('dynamic-data with dynamic = "error"', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/dynamic-data/dynamic-data.test.ts',
    hostEnv,
    setup: { files: fileRef('fixtures/require-static'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDeploy) {
    test.skip('should not run in next deploy.', () => {})
    return
  }

  if (isNextDev) {
    test.beforeAll(async () => {
      await next.call('start')
    })

    test('displays redbox when `dynamic = "error"` and dynamic data is read in dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/cookies?foo=foosearch')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route /cookies with \`dynamic = "error"\` couldn't be rendered statically because it used \`cookies()\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/cookies/page.js (14:24) @ Page
         > 14 |         {(await cookies()).getAll().map((cookie) => {
              |                        ^",
           "stack": [
             "Page app/cookies/page.js (14:24)",
           ],
         }
        `
      )

      await openPage(browser, next, '/connection')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route /connection with \`dynamic = "error"\` couldn't be rendered statically because it used \`connection()\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/connection/page.js (6:19) @ Page
         > 6 |   await connection()
             |                   ^",
           "stack": [
             "Page app/connection/page.js (6:19)",
           ],
         }
        `
      )

      await openPage(browser, next, '/headers?foo=foosearch')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route /headers with \`dynamic = "error"\` couldn't be rendered statically because it used \`headers()\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/headers/page.js (14:35) @ Page
         > 14 |         {Array.from((await headers()).entries()).map(([key, value]) => {
              |                                   ^",
           "stack": [
             "Page app/headers/page.js (14:35)",
           ],
         }
        `
      )

      await openPage(browser, next, '/search?foo=foosearch')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route /search with \`dynamic = "error"\` couldn't be rendered statically because it used \`searchParams.then\`. See more info here: https://nextjs.org/docs/app/building-your-application/rendering/static-and-dynamic#dynamic-rendering",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/search/page.js (12:31) @ Page
         > 12 |         {Object.entries(await searchParams).map(([key, value]) => {
              |                               ^",
           "stack": [
             "Page app/search/page.js (12:31)",
           ],
         }
        `
      )
    })
  } else {
    test('error when the build when `dynamic = "error"` and dynamic data is read', async () => {
      try {
        await next.call('start')
      } catch (err) {
        // We expect this to fail
      }
      // Error: Page with `dynamic = "error"` couldn't be rendered statically because it used `headers`
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /cookies with `dynamic = "error"` couldn\'t be rendered statically because it used `cookies()`'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /connection with `dynamic = "error"` couldn\'t be rendered statically because it used `connection()`'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /headers with `dynamic = "error"` couldn\'t be rendered statically because it used `headers()`'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /search with `dynamic = "error"` couldn\'t be rendered statically because it used `await searchParams`, `searchParams.then`, or similar'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /routes/form-data/error with `dynamic = "error"` couldn\'t be rendered statically because it used `request.formData`'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route /routes/next-url/error with `dynamic = "error"` couldn\'t be rendered statically because it used `nextUrl.toString`'
      )
    })
  }
})

test.describe('dynamic-data inside cache scope', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/dynamic-data/dynamic-data.test.ts',
    hostEnv,
    setup: { files: fileRef('fixtures/cache-scoped'), skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDeploy) {
    test.skip('should not run in next deploy..', () => {})
    return
  }

  if (isNextDev) {
    test.beforeAll(async () => {
      await next.call('start')
    })

    test('displays redbox when accessing dynamic data inside a cache scope', async ({
      browser,
    }) => {
      await openPage(browser, next, '/cookies')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route "/cookies": \`cookies()\` can't be read inside \`unstable_cache()\`. Read it outside the cached function and pass what you need as an argument.
         Learn more: https://nextjs.org/docs/app/api-reference/functions/unstable_cache",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/cookies/page.js (4:40) @ ${isTurbopack ? '<anonymous>' : 'eval'}
         > 4 | const cookies = cache(() => nextCookies())
             |                                        ^",
           "stack": [
             "${isTurbopack ? '<anonymous>' : 'eval'} app/cookies/page.js (4:40)",
             "Page app/cookies/page.js (15:11)",
           ],
         }
        `
      )

      await openPage(browser, next, '/connection')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route "/connection": \`connection()\` can't be called inside \`unstable_cache()\` because cached functions may run during prerendering, without an incoming request. Call it outside the cached function.
         Learn more: https://nextjs.org/docs/app/api-reference/functions/unstable_cache",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/connection/page.js (4:54) @ ${isTurbopack ? '<anonymous>' : 'eval'}
         > 4 | const cachedConnection = cache(async () => connection())
             |                                                      ^",
           "stack": [
             "${isTurbopack ? '<anonymous>' : 'eval'} app/connection/page.js (4:54)",
             "Page app/connection/page.js (7:3)",
           ],
         }
        `
      )

      await openPage(browser, next, '/headers')
      await expectRedbox(
        browser,
        `
         {
           "description": "Route "/headers": \`headers()\` can't be read inside \`unstable_cache()\`. Read it outside the cached function and pass what you need as an argument.
         Learn more: https://nextjs.org/docs/app/api-reference/functions/unstable_cache",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/headers/page.js (4:40) @ ${isTurbopack ? '<anonymous>' : 'eval'}
         > 4 | const headers = cache(() => nextHeaders())
             |                                        ^",
           "stack": [
             "${isTurbopack ? '<anonymous>' : 'eval'} app/headers/page.js (4:40)",
             "Page app/headers/page.js (15:21)",
           ],
         }
        `
      )
    })
  } else {
    test('error when the build when accessing dynamic data inside a cache scope', async () => {
      try {
        await next.call('start')
      } catch (err) {
        // We expect this to fail
      }
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route "/cookies": `cookies()` can\'t be read inside `unstable_cache()`. Read it outside the cached function and pass what you need as an argument.'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route "/connection": `connection()` can\'t be called inside `unstable_cache()` because cached functions may run during prerendering, without an incoming request. Call it outside the cached function.'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'Error: Route "/headers": `headers()` can\'t be read inside `unstable_cache()`. Read it outside the cached function and pass what you need as an argument.'
      )
    })
  }
})
