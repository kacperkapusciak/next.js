// Ported from test/production/segment-config-precedence/segment-config-precedence.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { expectGate, forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('segment-config-precedence', () => {
  const next = createNextApp({
    source: 'test/production/segment-config-precedence/segment-config-precedence.test.ts',
    setup: {
      // Turbopack validates this collision before applying --debug-build-paths.
      overrideFiles: !isTurbopack
        ? {
            'app/explicit-children': fileRef('fixtures/explicit-children'),
          }
        : undefined,
      // TODO: Include these routes once Turbopack accepts conflicting sibling
      // deployment configs. Their individual tests are excluded below.
      buildArgs: isTurbopack
        ? [
            '--debug-build-paths',
            [
              'app/**',
              'pages/**',
              ...[
                'slot-only',
                'sibling-layout',
                'default-config',
                '(config-group)',
                'complex-catchall',
                'nested-slots',
                'intercept',
                'slot-edge-runtime',
                'entry-config',
                'sibling-dynamic',
                'sibling-dynamic-layout',
                'sibling-revalidate',
                'sibling-fetch-cache',
                'sibling-dynamic-params',
              ].map((route) => `!app/${route}/**`),
            ].join(','),
          ]
        : undefined,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const request = (pathname: string) => fetch(next.url + pathname)
  const render = async (pathname: string) => cheerio.load(await (await request(pathname)).text())
  const readJSON = (filename: string) => next.call<any>('readJSON', filename)

  test('accepts an undefined maxDuration export', async () => {
    const $ = await render('/')
    expect($('p').text()).toBe('hello world')

    const manifest = await readJSON('.next/server/functions-config-manifest.json')
    expect(manifest.functions['/']).toBeUndefined()
  })

  test.each(['region-string-first', 'region-array-first'])(
    'accepts equivalent preferredRegion values in parallel routes: %s',
    async (route) => {
      const $ = await render(`/${route}`)
      expect($('#children').text()).toBe('children')
      expect($('#slot').text()).toBe('slot')

      const manifest = await readJSON('.next/server/functions-config-manifest.json')
      expect(manifest.functions[`/${route}`]).toEqual({ regions: ['iad1'] })
    }
  )

  test.each([
    // TODO: Fix Turbopack rejecting conflicting sibling deployment configs.
    ...(!isTurbopack
      ? [
          {
            pathname: '/slot-only/only',
            request: '/slot-only/only',
            appPath: '/slot-only/@slot/only/page',
            runtime: 'nodejs',
            config: { regions: ['sfo1'], maxDuration: 0 },
          },
          {
            pathname: '/sibling-layout',
            request: '/sibling-layout',
            appPath: '/sibling-layout/page',
            runtime: 'nodejs',
            config: { regions: ['sfo1'], maxDuration: 20 },
          },
          {
            pathname: '/default-config',
            request: '/default-config',
            appPath: '/default-config/page',
            runtime: 'nodejs',
            config: {},
          },
        ]
      : []),
    {
      pathname: '/inheritance/nested',
      request: '/inheritance/nested',
      appPath: '/inheritance/nested/page',
      runtime: 'nodejs',
      config: { regions: ['fra1', 'iad1'], maxDuration: 20 },
    },
    {
      pathname: '/inheritance/nested/partial',
      request: '/inheritance/nested/partial',
      appPath: '/inheritance/nested/partial/page',
      runtime: 'nodejs',
      config: { regions: ['sfo1'], maxDuration: 0 },
    },
    // TODO: Fix Turbopack rejecting conflicting sibling deployment configs.
    ...(!isTurbopack
      ? [
          {
            pathname: '/grouped/[id]',
            request: '/grouped/value',
            appPath: '/(config-group)/grouped/[id]/page',
            runtime: 'edge',
            config: { regions: ['sfo1'], maxDuration: 20 },
          },
          {
            pathname: '/complex-catchall/[...slug]',
            request: '/complex-catchall/one/two',
            appPath: '/complex-catchall/[...slug]/page',
            runtime: 'nodejs',
            config: { regions: ['fra1'], maxDuration: 20 },
          },
          {
            pathname: '/nested-slots',
            request: '/nested-slots',
            appPath: '/nested-slots/page',
            runtime: 'nodejs',
            config: { regions: ['sfo1'], maxDuration: 20 },
          },
        ]
      : []),
  ])(
    'resolves static info through complex loader trees: $pathname',
    async ({ pathname, request, appPath, runtime, config }) => {
      const $ = await render(request)
      expect($('#runtime').text()).toBe(runtime)

      const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
      expect(functionsConfig.functions[pathname]).toEqual(config)

      const manifest = await readJSON('.next/server/middleware-manifest.json')
      if (runtime === 'edge') {
        expect(manifest.functions[appPath]).toMatchObject({
          page: appPath,
          regions: config.regions,
        })
      } else {
        expect(manifest.functions[appPath]).toBeUndefined()
      }

      if (pathname === '/slot-only/only') {
        expect($('#default').text()).toBe('default')
        expect($('#other').text()).toBe('other default')
      } else if (pathname === '/default-config') {
        expect($('#slot').text()).toBe('slot default')
      } else if (pathname === '/nested-slots') {
        expect($('#slot').text()).toBe('slot')
        expect($('#other').text()).toBe('nested slot')
      }
    }
  )

  // TODO: Fix Turbopack rejecting conflicting intercepted entry configs at build time.
  test(
    'keeps intercepted entry config separate from the direct target',
    { skip: forceGate('!turbopack') },
    async ({ browser }) => {
      const $ = await render('/intercept/target')
      expect($('#runtime').text()).toBe('nodejs')

      await openPage(browser, next, '/intercept')
      await expect(browser.locator('#runtime')).toHaveText('nodejs')
      await browser.locator('#target').click()
      const intercepted = browser.locator('#intercepted')
      await intercepted.waitFor({ timeout: 5_000 })
      await expect(intercepted).toHaveText('edge', { timeout: 3_000 })

      const appPath = '/intercept/@slot/(.)target/page'
      const middleware = await readJSON('.next/server/middleware-manifest.json')
      expect(middleware.functions[appPath]).toMatchObject({
        page: appPath,
        regions: ['iad1'],
      })
      expect(middleware.functions['/intercept/target/page']).toBeUndefined()

      const appPathRoutes = await readJSON('.next/app-path-routes-manifest.json')
      const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
      expect(functionsConfig.functions['/intercept/target']).toEqual({
        regions: ['fra1'],
        maxDuration: 30,
      })
      expect(functionsConfig.functions[appPathRoutes[appPath]]).toEqual({
        regions: ['iad1'],
        maxDuration: 10,
      })
    }
  )

  test('preserves dynamic config from a parallel slot', async () => {
    const first = await render('/parallel-dynamic')
    const second = await render('/parallel-dynamic')
    expect(first('#render').text()).not.toBe(second('#render').text())
    expect(first('#slot').text()).toBe('slot')

    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes['/parallel-dynamic']).toBeUndefined()
  })

  test('preserves revalidate config from a parallel slot', async () => {
    const $ = await render('/parallel-revalidate')
    expect($('#slot').text()).toBe('slot')

    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes['/parallel-revalidate'].initialRevalidateSeconds).toBe(60)
  })

  test('preserves fetchCache config from a parallel slot', async () => {
    const $ = await render('/parallel-fetch-cache')
    expect($('#slot').text()).toBe('slot')

    const manifest = await readJSON('.next/prerender-manifest.json')
    expect(manifest.routes['/parallel-fetch-cache']).toBeUndefined()
  })

  test.each([
    ['/duration-zero', 0],
    ['/duration-upper-bound', 4294967295],
  ])('accepts maxDuration boundaries: %s', async (route, maxDuration) => {
    const response = await request(route)
    expect(response.status).toBe(200)
    const manifest = await readJSON('.next/server/functions-config-manifest.json')
    expect(manifest.functions[route]).toEqual({ maxDuration })
  })

  test.each([
    {
      route: '/config-handler',
      runtime: 'nodejs',
      config: { regions: ['sfo1'], maxDuration: 0 },
    },
    {
      route: '/config-handler/undefined',
      runtime: 'nodejs',
      config: undefined,
    },
    {
      route: '/config-handler/implicit',
      runtime: 'nodejs',
      config: undefined,
    },
    {
      route: '/config-handler/edge',
      runtime: 'edge',
      config: {},
    },
  ])(
    'uses route handler exports without inheriting page layouts: $route',
    async ({ route, runtime, config }) => {
      const response = await request(route)
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ runtime })
      const manifest = await readJSON('.next/server/functions-config-manifest.json')
      expect(manifest.functions[route]).toEqual(config)

      const middleware = await readJSON('.next/server/middleware-manifest.json')
      if (runtime === 'edge') {
        expect(middleware.functions[`${route}/route`]).toMatchObject({
          page: `${route}/route`,
        })
        expect(middleware.functions[`${route}/route`].regions).toBeUndefined()
      } else {
        expect(middleware.functions[`${route}/route`]).toBeUndefined()
      }
    }
  )

  test.each([
    ['/config-page', 0],
    ['/undefined-config-page', 20],
  ])('resolves config precedence for Pages Router pages: %s', async (route, maxDuration) => {
    const $ = await render(route)
    expect($('#runtime').text()).toBe('nodejs')
    const manifest = await readJSON('.next/server/functions-config-manifest.json')
    expect(manifest.functions[route]).toEqual({ maxDuration })
    const middleware = await readJSON('.next/server/middleware-manifest.json')
    expect(middleware.functions[route]).toBeUndefined()
  })

  test('does not inherit static info from a sibling parallel slot', async () => {
    const $ = await render('/slot-config-only')
    expect($('#children').text()).toBe('children')
    expect($('#slot').text()).toBe('slot')

    const manifest = await readJSON('.next/server/functions-config-manifest.json')
    expect(manifest.functions['/slot-config-only']).toBeUndefined()
  })

  // TODO: Fix Turbopack rejecting conflicting sibling runtime configs at build time.
  test(
    'does not select the Edge runtime from a sibling parallel slot',
    { skip: forceGate('!turbopack') },
    async () => {
      const $ = await render('/slot-edge-runtime')
      expect($('#runtime').text()).toBe('nodejs')
      expect($('#slot').text()).toBe('slot')

      const manifest = await readJSON('.next/server/middleware-manifest.json')
      expect(manifest.functions['/slot-edge-runtime/page']).toBeUndefined()
    }
  )

  // TODO: Stop Turbopack inheriting Edge regions from sibling parallel slots.
  test(
    'does not inherit Edge manifest regions from a sibling parallel slot',
    { fail: expectGate('!turbopack') },
    async () => {
      const $ = await render('/slot-edge-region')
      expect($('#runtime').text()).toBe('edge')
      expect($('#slot').text()).toBe('slot')

      const manifest = await readJSON('.next/server/middleware-manifest.json')
      expect(manifest.functions['/slot-edge-region/page']).toMatchObject({
        page: '/slot-edge-region/page',
      })
      expect(manifest.functions['/slot-edge-region/page'].regions).toBeUndefined()

      const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
      expect(functionsConfig.functions['/slot-edge-region']).toEqual({})
    }
  )

  for (const [route, runtime, region, maxDuration] of [
    ['/entry-config', 'nodejs', 'sfo1', 20],
    ['/entry-config/inherited', 'edge', 'fra1', 30],
  ] as const) {
    // TODO: Fix Turbopack rejecting conflicting entry and parallel slot configs.
    test(
      `uses the entry page and ancestor layouts for static info: ${route}`,
      { skip: forceGate('!turbopack') },
      async () => {
        const $ = await render(route)
        expect($('#runtime').text()).toBe(runtime)
        expect($('#slot').text()).toBe('slot')

        const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
        expect(functionsConfig.functions[route]).toEqual({
          maxDuration,
          regions: [region],
        })

        const manifest = await readJSON('.next/server/middleware-manifest.json')
        if (runtime === 'edge') {
          expect(manifest.functions[`${route}/page`]).toMatchObject({
            regions: [region],
          })
        } else {
          expect(manifest.functions[`${route}/page`]).toBeUndefined()
        }
      }
    )
  }

  test.each([
    ['export-first', 'nodejs'],
    ['config-first', 'nodejs'],
    ['undefined-export-first', 'edge'],
    ['undefined-config-first', 'edge'],
  ])('resolves runtime independently of export order: %s', async (route, runtime) => {
    const res = await request(`/api/${route}`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ runtime })

    const manifest = await readJSON('.next/server/middleware-manifest.json')
    if (runtime === 'edge') {
      expect(manifest.functions[`/api/${route}`]).toMatchObject({
        page: `/api/${route}`,
      })
    } else {
      expect(manifest.functions[`/api/${route}`]).toBeUndefined()
    }
  })

  test('gives top-level maxDuration precedence and falls back for undefined exports', async () => {
    const manifest = await readJSON('.next/server/functions-config-manifest.json')
    expect(manifest.functions['/api/export-first']).toEqual({ maxDuration: 10 })
    expect(manifest.functions['/api/config-first']).toEqual({ maxDuration: 10 })
    expect(manifest.functions['/api/undefined-export-first']).toEqual({
      maxDuration: 20,
    })
    expect(manifest.functions['/api/undefined-config-first']).toEqual({
      maxDuration: 20,
    })
  })

  test('preserves the synthetic Node.js not-found entry configuration', async () => {
    const response = await request('/missing')
    expect(response.status).toBe(404)
    expect(await response.text()).toContain('<p id="not-found-runtime">nodejs</p>')

    // The functions manifest omits this synthetic entry, so maxDuration and
    // preferredRegion are not directly tested here; only non-leakage is checked.
    const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
    expect(functionsConfig.functions['/_not-found']).toBeUndefined()
    expect(functionsConfig.functions['/']).toBeUndefined()

    const middleware = await readJSON('.next/server/middleware-manifest.json')
    expect(middleware.functions['/_not-found/page']).toBeUndefined()
  })

  for (const config of ['dynamic', 'dynamic-layout', 'revalidate', 'fetch-cache']) {
    // TODO: Fix Turbopack rejecting unequal sibling rendering configs at build time.
    test(
      `resolves unequal sibling rendering config: ${config}`,
      { skip: forceGate('!turbopack') },
      async () => {
        const route = `/sibling-${config}`
        const $ = await render(route)
        expect($('#children').text()).toBe('children')
        expect($('#slot').text()).toBe('slot')

        if (config === 'dynamic' || config === 'dynamic-layout') {
          const second = await render(route)
          expect($('#render').text()).not.toBe('')
          expect(second('#render').text()).not.toBe($('#render').text())
          const prerender = await readJSON('.next/prerender-manifest.json')
          expect(prerender.routes[route]).toBeUndefined()
        } else if (config === 'revalidate') {
          const prerender = await readJSON('.next/prerender-manifest.json')
          expect(prerender.routes[route].initialRevalidateSeconds).toBe(60)
        }
      }
    )
  }

  // TODO: Fix Turbopack rejecting unequal sibling dynamicParams at build time.
  test(
    'renders generated params and rejects ungenerated ones with unequal sibling dynamicParams',
    { skip: forceGate('!turbopack') },
    async () => {
      const $ = await render('/sibling-dynamic-params/known')
      expect($('#children').text()).toBe('known')
      expect($('#slot').text()).toBe('slot')
      expect((await request('/sibling-dynamic-params/unknown')).status).toBe(404)
    }
  )

  // TODO: Fix Turbopack matching an explicit @children page alongside an ordinary page.
  test(
    'accepts an ordinary page alongside an explicit @children page',
    { skip: forceGate('!turbopack') },
    async () => {
      const response = await request('/explicit-children')
      expect(response.status).toBe(200)
      const $ = cheerio.load(await response.text())
      expect($('#which').text()).toBe('main')
      expect($('#runtime').text()).toBe('edge')

      const middleware = await readJSON('.next/server/middleware-manifest.json')
      expect(middleware.functions['/explicit-children/page']).toBeDefined()
      expect(middleware.functions['/explicit-children/@children/page']).toBeDefined()
    }
  )

  test('accepts maxDuration above the u32 boundary and preserves its manifest value', async () => {
    const $ = await render('/duration-above-u32')
    expect($('#children').text()).toBe('children')
    const functionsConfig = await readJSON('.next/server/functions-config-manifest.json')
    expect(functionsConfig.functions['/duration-above-u32']).toEqual({
      maxDuration: 4294967296,
    })
  })

  test('uses the first page extension for both the layout and its runtime', async () => {
    const $ = await render('/layout-extensions')
    expect($('#layout').text()).toBe('jsx')
    expect($('#runtime').text()).toBe('edge')
    const middleware = await readJSON('.next/server/middleware-manifest.json')
    expect(middleware.functions['/layout-extensions/page']).toBeDefined()
  })
})
