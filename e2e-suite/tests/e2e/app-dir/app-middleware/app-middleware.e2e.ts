// Ported from test/e2e/app-dir/app-middleware/app-middleware.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const withQuery = (pathname: string, query: Record<string, string>) =>
  `${pathname}?${new URLSearchParams(query)}`

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

async function click(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await element.click()
}

test.describe('app-dir with middleware', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/app-middleware/app-middleware.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should warn when deprecated middleware file is used', async () => {
    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toContain('The "middleware" file convention is deprecated. Please use "proxy" instead.')
  })

  test('should filter correctly after middleware rewrite', async ({ browser }) => {
    await openPage(browser, next, '/start')

    await browser.evaluate('window.beforeNav = 1')
    // The push loads another document, so there is no result to wait for.
    await browser.evaluate('void window.next.router.push("/rewrite-to-app")')

    await expect
      .poll(() => browser.evaluate(() => document.documentElement.innerHTML), { timeout: 30_000 })
      .toMatch(/app-dir/)
  })

  for (const { title, path, toJson } of [
    {
      title: 'Serverless Functions',
      path: '/api/dump-headers-serverless',
      toJson: (res: Response) => res.json(),
    },
    {
      title: 'Edge Functions',
      path: '/api/dump-headers-edge',
      toJson: (res: Response) => res.json(),
    },
    {
      title: 'next/headers',
      path: '/headers',
      toJson: async (res: Response) => {
        const $ = cheerio.load(await res.text())
        return JSON.parse($('#headers').text())
      },
    },
  ]) {
    test.describe(`Mutate request headers for ${title}`, () => {
      test(`Adds new headers`, async () => {
        const res = await fetch(next.url + path, {
          headers: {
            'x-from-client': 'hello-from-client',
          },
        })
        expect(await toJson(res)).toMatchObject({
          'x-from-client': 'hello-from-client',
          'x-from-middleware': 'hello-from-middleware',
        })
      })

      test(`Deletes headers`, async () => {
        const res = await fetch(
          next.url +
            withQuery(path, {
              'remove-headers': 'x-from-client1,x-from-client2',
            }),
          {
            headers: {
              'x-from-client1': 'hello-from-client',
              'X-From-Client2': 'hello-from-client',
            },
          }
        )

        const json = await toJson(res)
        expect(json).not.toHaveProperty('x-from-client1')
        expect(json).not.toHaveProperty('X-From-Client2')
        expect(json).toMatchObject({
          'x-from-middleware': 'hello-from-middleware',
        })

        // Should not be included in response headers.
        expect(res.headers.get('x-middleware-override-headers')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-middleware')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-client1')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-client2')).toBeNull()
      })

      test(`Updates headers`, async () => {
        const res = await fetch(
          next.url +
            withQuery(path, {
              'update-headers': 'x-from-client1=new-value1,x-from-client2=new-value2',
            }),
          {
            headers: {
              'x-from-client1': 'old-value1',
              'X-From-Client2': 'old-value2',
              'x-from-client3': 'old-value3',
            },
          }
        )
        expect(await toJson(res)).toMatchObject({
          'x-from-client1': 'new-value1',
          'x-from-client2': 'new-value2',
          'x-from-client3': 'old-value3',
          'x-from-middleware': 'hello-from-middleware',
        })

        // Should not be included in response headers.
        expect(res.headers.get('x-middleware-override-headers')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-middleware')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-client1')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-client2')).toBeNull()
        expect(res.headers.get('x-middleware-request-x-from-client3')).toBeNull()
      })

      test(`Supports draft mode`, async () => {
        const res = await fetch(`${next.url}${path}?draft=true`)
        const headers: string = res.headers.get('set-cookie') || ''
        const bypassCookie = headers.split(';').find((c) => c.startsWith('__prerender_bypass'))
        expect(bypassCookie).toBeDefined()
      })
    })
  }

  test('retains a link response header from the middleware', async () => {
    const res = await fetch(next.url + '/preloads')
    expect(res.headers.get('link')).toContain(
      '<https://example.com/page>; rel="alternate"; hreflang="en"'
    )
  })

  test('should support unstable_cache in middleware', async () => {
    const res = await fetch(next.url + '/unstable-cache')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      value: expect.any(String),
    })
  })

  test('should be possible to modify cookies & read them in an RSC in a single request', async ({
    browser,
  }) => {
    await openPage(browser, next, '/rsc-cookies')

    const initialRandom1 = await readText(browser, '#rsc-cookie-1')
    const initialRandom2 = await readText(browser, '#rsc-cookie-2')
    const totalCookies = await readText(browser, '#total-cookies')

    // cookies were set in middleware, assert they are present and match the Math.random() pattern
    expect(initialRandom1).toMatch(/Cookie 1: \d+\.\d+/)
    expect(initialRandom2).toMatch(/Cookie 2: \d+\.\d+/)
    expect(totalCookies).toBe('Total Cookie Length: 2')

    await browser.reload()

    const refreshedRandom1 = await readText(browser, '#rsc-cookie-1')
    const refreshedRandom2 = await readText(browser, '#rsc-cookie-2')

    // the cookies should be refreshed and have new values
    expect(refreshedRandom1).toMatch(/Cookie 1: \d+\.\d+/)
    expect(refreshedRandom2).toMatch(/Cookie 2: \d+\.\d+/)
    expect(refreshedRandom1).not.toBe(initialRandom1)
    expect(refreshedRandom2).not.toBe(initialRandom2)

    // navigate to delete cookies route
    await click(browser, '[href="/rsc-cookies-delete"]')
    await expect(async () => {
      // only the first cookie should be deleted
      expect(await readText(browser, '#rsc-cookie-1')).toBe('Cookie 1:')

      expect(await readText(browser, '#rsc-cookie-2')).toMatch(/Cookie 2: \d+\.\d+/)
    }).toPass({ timeout: 3_000 })

    // Cleanup
    await browser.clearCookies()
  })

  for (const pathname of ['/rsc-cookies', '/rsc-cookies-edge']) {
    test(`should prefer middleware cookies over request cookies in ${pathname}`, async () => {
      const res = await fetch(next.url + pathname, {
        headers: {
          cookie: 'rsc-cookie-value-1=from-request; other-cookie=preserved',
        },
      })
      expect(res.status).toBe(200)

      const $ = cheerio.load(await res.text())
      const setCookie = res.headers.get('set-cookie')!
      const cookie1 = setCookie.match(/rsc-cookie-value-1=([^;]+)/)![1]
      const cookie2 = setCookie.match(/rsc-cookie-value-2=([^;]+)/)![1]
      expect(cookie1).toMatch(/^\d+\.\d+$/)
      expect(cookie2).toMatch(/^\d+\.\d+$/)
      expect($('#rsc-cookie-1').text()).toBe(`Cookie 1: ${cookie1}`)
      expect($('#rsc-cookie-2').text()).toBe(`Cookie 2: ${cookie2}`)
      expect($('#total-cookies').text()).toBe('Total Cookie Length: 3')
    })
  }

  test('should respect cookie options of merged middleware cookies', async ({ browser }) => {
    await openPage(browser, next, '/rsc-cookies/cookie-options')

    const totalCookies = await readText(browser, '#total-cookies')

    // a secure cookie was set in middleware
    expect(totalCookies).toBe('Total Cookie Length: 1')

    // we don't expect to be able to read it
    expect(await browser.evaluate(() => document.cookie)).toBeFalsy()

    await click(browser, '#submit-server-action')

    const actionResult = browser.locator('#action-result').first()
    await actionResult.waitFor({ timeout: 5_000 })
    await expect(actionResult).toHaveText(/Action Result: \d+\.\d+/, { timeout: 3_000 })

    // ensure that we still can't read the secure cookie
    expect(await browser.evaluate(() => document.cookie)).toBeFalsy()

    // Cleanup
    await browser.clearCookies()
  })

  test('should omit internal headers for middleware cookies', async () => {
    const response = await fetch(next.url + '/rsc-cookies/cookie-options')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-set-cookie')).toBeNull()

    const response2 = await fetch(next.url + '/cookies/api')
    expect(response2.status).toBe(200)
    expect(response2.headers.get('x-middleware-set-cookie')).toBeNull()
    expect(response2.headers.get('set-cookie')).toBeDefined()
    expect(response2.headers.get('set-cookie')).toContain('example')
  })

  test('should ignore x-middleware-set-cookie as a request header', async () => {
    const response = await fetch(next.url + '/cookies', {
      headers: {
        'x-middleware-set-cookie': 'test',
      },
    })
    const $ = cheerio.load(await response.text())

    expect($('#cookies').text()).toBe('cookies: 0')
  })

  test('should be possible to read cookies that are set during the middleware handling of a server action', async ({
    browser,
  }) => {
    await openPage(browser, next, '/rsc-cookies')
    const initialRandom1 = await readText(browser, '#rsc-cookie-1')
    const initialRandom2 = await readText(browser, '#rsc-cookie-2')
    const totalCookies = await readText(browser, '#total-cookies')

    // cookies were set in middleware, assert they are present and match the Math.random() pattern
    expect(initialRandom1).toMatch(/Cookie 1: \d+\.\d+/)
    expect(initialRandom2).toMatch(/Cookie 2: \d+\.\d+/)
    expect(totalCookies).toBe('Total Cookie Length: 2')

    expect(await browser.evaluate(() => document.cookie)).toBeTruthy()

    await browser.clearCookies()

    // assert that document.cookie is empty
    expect(await browser.evaluate(() => document.cookie)).toBeFalsy()

    await click(browser, '#submit-server-action')

    const actionResult = browser.locator('#action-result').first()
    await actionResult.waitFor({ timeout: 5_000 })
    await expect(actionResult).toHaveText(/Action Result: \d+\.\d+/, { timeout: 3_000 })

    await browser.clearCookies()
  })

  // TODO: This consistently 404s on Vercel deployments. It technically
  // doesn't repro the bug we're trying to fix but we need to figure out
  // why the handling is different.
  if (process.env.NEXT_TEST_MODE !== 'deploy') {
    test('should not incorrectly treat a Location header as a rewrite', async () => {
      const res = await fetch(next.url + '/test-location-header')

      // Should get status 200 (not a redirect status)
      expect(res.status).toBe(200)

      // Should get the JSON response associated with the route,
      // and not follow the redirect
      const json = await res.json()
      expect(json).toEqual({ foo: 'bar' })

      // Ensure the provided location is still on the response
      const locationHeader = res.headers.get('location')
      expect(locationHeader).toBe('https://next-data-api-endpoint.vercel.app/api/random')
    })
  }
})
