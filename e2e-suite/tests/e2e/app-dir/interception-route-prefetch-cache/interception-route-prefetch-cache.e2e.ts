// Ported from test/e2e/app-dir/interception-route-prefetch-cache/interception-route-prefetch-cache.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const source =
  'test/e2e/app-dir/interception-route-prefetch-cache/interception-route-prefetch-cache.test.ts'

function readRootPayload(flight: string) {
  const root = flight.split('\n').find((line) => line.startsWith('0:'))
  expect(root).toBeDefined()
  return JSON.parse(root!.slice(2))
}

test.describe('interception-route-prefetch-cache', () => {
  function runTests(next: NextApp) {
    test('should render the correct interception when two distinct layouts share the same path structure', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      // `openPage` cannot wait for an idle network, so load the page again.
      await browser.goto(`${next.url}/`, { waitUntil: 'networkidle' })

      await browser.locator('[href="/foo"]').click()

      await expect(browser.locator('#children')).toHaveText(/Foo Page/, { timeout: 3000 })

      await browser.locator('[href="/post/1"]').click()

      await expect(async () => {
        // Ensure the existing page content is still the same
        expect(await browser.locator('#children').textContent()).toMatch(/Foo Page/)

        // Verify we got the right interception
        expect(await browser.locator('#slot').textContent()).toMatch(/Intercepted on Foo Page/)
      }).toPass({ timeout: 3000 })

      // Go back home. At this point, the router cache should have content from /foo
      // Now we want to ensure that /bar doesn't share that same prefetch cache entry
      await browser.locator('[href="/"]').click()

      await browser.locator('#home').waitFor({ timeout: 10_000 })

      await browser.locator('[href="/bar"]').click()

      await expect(browser.locator('#children')).toHaveText(/Bar Page/, { timeout: 3000 })

      await browser.locator('[href="/post/1"]').click()

      // Ensure the existing page content is still the same. If the prefetch cache resolved the wrong cache node
      // then we'd see the content from /foo
      await expect(async () => {
        expect(await browser.locator('#children').textContent()).toMatch(/Bar Page/)
        expect(await browser.locator('#slot').textContent()).toMatch(/Intercepted on Bar Page/)
      }).toPass({ timeout: 3000 })
    })
  }

  test.describe('runtime = nodejs', () => {
    const next = createNextApp({ source })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
    runTests(next)

    test.each([
      { pathname: '/post/1', interceptable: true },
      { pathname: '/foo', interceptable: false },
    ])(
      'should report interception capability in Flight for $pathname',
      async ({ pathname, interceptable }) => {
        const res = await fetch(next.url + pathname, { headers: { RSC: '1' } })
        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toContain('text/x-component')
        expect(readRootPayload(await res.text()).i).toBe(isNextDev || interceptable)
      }
    )

    test('should report interception capability in the initial HTML payload', async () => {
      const res = await fetch(`${next.url}/post/1`)
      const $ = cheerio.load(await res.text())
      let flight = ''
      for (const el of $('script').toArray()) {
        const script = $(el).text()
        const prefix = 'self.__next_f.push('
        if (script.startsWith(prefix)) {
          const chunk = JSON.parse(script.slice(prefix.length, -1))
          if (chunk[0] === 1) flight += chunk[1]
        }
      }
      expect(readRootPayload(flight).i).toBe(true)
    })
  })

  test.describe('runtime = edge', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          app: fileRef('app'),
          'app/layout.tsx': fileRef('app/layout-edge.tsx'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
    runTests(next)
  })
})
