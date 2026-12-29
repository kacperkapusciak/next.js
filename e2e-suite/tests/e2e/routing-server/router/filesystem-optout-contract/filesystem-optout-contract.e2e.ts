// Ported from test/e2e/routing-server/router/filesystem-optout-contract/filesystem-optout-contract.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, isNextDev, regExp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// A custom Node server owns this listener; deployed Next.js applications cannot
// run this custom entry point.
test.describe('documented filesystem routing opt-out', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/routing-server/router/filesystem-optout-contract/filesystem-optout-contract.test.ts',
    setup: {
      startCommand: 'node server.js',
      serverReadyPattern: regExp(/- Local:/),
      env: {
        NODE_ENV: isNextDev ? 'development' : 'production',
        ROUTING_TEST_WEBPACK: process.env.IS_WEBPACK_TEST ? 'true' : 'false',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.each(['/', '/secret'])('does not expose the filename route %s over HTTP', async (path) => {
    const response = await fetch(next.url + path)
    expect(response.status).toBe(404)
    expect(await response.text()).not.toContain('custom server destination')
  })

  test('renders a custom destination with its original query and working client assets', async ({
    browser,
  }) => {
    await openPage(browser, next, '/mapped?source=custom-server&value=one&value=two')
    await expect(browser.locator('#destination')).toHaveText('custom server destination')
    expect(JSON.parse((await browser.locator('#query').textContent())!)).toEqual({
      source: 'custom-server',
      value: ['one', 'two'],
    })
    await browser.locator('#counter').click()
    await expect(browser.locator('#counter')).toHaveText('1', { timeout: 3_000 })
  })

  test('continues to serve public files', async () => {
    const response = await fetch(next.url + '/hello.txt')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('public asset remains routable\n')
  })

  const catalogs: Array<[string, string, Record<string, string | string[]>]> = [
    ['fixed', 'static catalog', {}],
    ['one', 'dynamic catalog', { id: 'one' }],
    ['one/two', 'catch-all catalog', { slug: ['one', 'two'] }],
  ]
  for (const [pathname, marker, params] of catalogs) {
    test(`agrees on route priority and repeated query values for direct/outer ${pathname}`, async () => {
      for (const [prefix, host] of [
        ['/mapped-catalog/', 'outer-router'],
        ['/direct/catalog/', isNextDev ? 'custom-render-forwarding' : 'inner-render'],
      ]) {
        const response = await fetch(next.url + prefix + pathname + '?value=one&value=two')
        expect({ host, status: response.status }).toEqual({ host, status: 200 })
        expect(response.headers.get('x-routing-host')).toBe(host)
        const $ = await render$(prefix + pathname + '?value=one&value=two')
        expect(JSON.parse($('#catalog').text())).toEqual({
          marker,
          query: { value: ['one', 'two'], ...params },
        })
      }
    })
  }

  // Route mutation belongs only to the dev generation contract.
  test(
    'refreshes direct and outer lookups after a route generation changes',
    { skip: forceGate('dev') },
    async () => {
      const filename = 'pages/catalog/fixed.tsx'
      const original = await next.call<string>('readFile', filename)
      async function expectBoth(marker: string) {
        await expect(async () => {
          for (const prefix of ['/mapped-catalog/', '/direct/catalog/']) {
            const $ = await render$(prefix + 'fixed')
            expect(JSON.parse($('#catalog').text()).marker).toBe(marker)
          }
        }).toPass({ timeout: 3_000 })
      }
      try {
        await expectBoth('static catalog')
        await next.patchFile(filename, original.replace('static catalog', 'updated static catalog'))
        await expectBoth('updated static catalog')
        await next.call('deleteFile', filename)
        await expectBoth('dynamic catalog')
      } finally {
        await next.patchFile(filename, original)
      }
      await expectBoth('static catalog')
    }
  )
})
