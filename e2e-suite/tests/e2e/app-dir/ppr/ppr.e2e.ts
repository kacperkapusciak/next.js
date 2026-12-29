// Ported from test/e2e/app-dir/ppr/ppr.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

// TODO(NAR-423): Migrate to Cache Components.
test.describe('ppr', { skip: forceGate('FIXME') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr/ppr.test.ts',
    setup: {
      env: {
        NEXT_TELEMETRY_DEBUG: '1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  if (isNextStart) {
    test.describe('build output', () => {
      test('correctly marks pages as being partially prerendered in the build output', async () => {
        const cliOutput = await next.get<string>('cliOutput')
        expect(cliOutput).toContain('◐ /loading/nested/[slug]')
        expect(cliOutput).toContain('◐ /suspense/node')
        expect(cliOutput).toContain(' /suspense/node/gsp/[slug]')
        expect(cliOutput).toContain(' /suspense/node/nested/[slug]')
      })
    })
  }

  for (const pathname of [
    '/suspense/node',
    '/suspense/node/nested/1',
    '/suspense/node/nested/2',
    '/suspense/node/nested/3',
    '/loading/nested/1',
    '/loading/nested/2',
    '/loading/nested/3',
  ]) {
    test.describe(`for ${pathname}`, () => {
      // When we're partially pre-rendering, we should get the static parts
      // immediately, and the dynamic parts after the page loads. So we should
      // see the static part in the output, but the dynamic part should be
      // missing.
      test('should serve the static part', async () => {
        const $ = await render$(pathname)
        expect($('#page').length).toBe(1)
      })

      if (isNextDev) {
        test('should have the dynamic part', async () => {
          let $ = await render$(pathname)
          // asserting this flushes in a single pass in dev is not reliable
          // so we just assert that the nodes are somewhere in the document
          // even if they aren't in position
          let dynamic = $('#dynamic > #state')

          expect(dynamic.length).toBe(1)
          expect(dynamic.text()).toBe('Not Signed In')

          $ = await render$(pathname, { headers: { cookie: 'session=1' } })
          dynamic = $('#dynamic > #state')
          expect(dynamic.length).toBe(1)
          expect(dynamic.text()).toBe('Signed In')
        })
      } else {
        test('should not have the dynamic part', async () => {
          const $ = await render$(pathname)
          expect($('#container > #dynamic > #state').length).toBe(0)
        })
      }
    })
  }

  for (const pathname of ['/suspense/node', '/suspense/edge']) {
    test.describe(`with suspense for ${pathname}`, () => {
      // When the browser loads the page, we expect that the dynamic part will
      // be rendered.
      test('should eventually render the dynamic part', async ({ browser }) => {
        await openPage(browser, next, pathname)

        // Wait for the page part to load.
        await browser.locator('#page').waitFor({ timeout: 10_000 })
        await waitForIdleNetwork()

        // Wait for the dynamic part to load.
        const dynamic = browser.locator('#container > #dynamic > #state')
        await dynamic.waitFor({ timeout: 10_000 })

        // Ensure we've got the right dynamic part.
        await expect(dynamic).toHaveText('Not Signed In')

        // Re-visit the page with the cookie.
        await browser.setCookies([{ url: next.url, name: 'session', value: '1' }])
        await browser.reload()

        // Wait for the page part to load.
        await browser.locator('#page').waitFor({ timeout: 10_000 })
        await waitForIdleNetwork()

        // Wait for the dynamic part to load.
        await dynamic.waitFor({ timeout: 10_000 })

        // Ensure we've got the right dynamic part.
        await expect(dynamic).toHaveText('Signed In')
      })
    })
  }

  test.describe('search parameters', () => {
    test('should render the page with the search parameters', async () => {
      const expected = `${Date.now()}:${Math.random()}`
      const res = await fetch(`${next.url}/search?query=${encodeURIComponent(expected)}`)
      expect(res.status).toBe(200)

      const html = await res.text()
      expect(html).toContain(expected)
    })
  })

  for (const pathname of ['/no-suspense']) {
    test.describe(`without suspense for ${pathname}`, () => {
      // When the browser loads the page, we expect that the dynamic part will
      // be rendered.
      test('should immediately render the dynamic part', async () => {
        let $ = await render$(pathname)

        let dynamic = $('#container > #dynamic > #state').text()
        expect(dynamic).toBe('Not Signed In')

        // Re-visit the page with the cookie.
        $ = await render$(pathname, { headers: { cookie: 'session=1' } })

        dynamic = $('#container > #dynamic > #state').text()
        expect(dynamic).toBe('Signed In')
      })
    })
  }

  test.describe('/no-suspense/node/gsp/[slug]', () => {
    test('should serve the static & dynamic parts', async () => {
      const $ = await render$('/no-suspense/node/gsp/foo')
      expect($('#page').length).toBe(1)
      expect($('#container > #dynamic > #state').length).toBe(1)
    })
  })

  test.describe('/suspense/node/gsp/[slug]', () => {
    test('should serve the static part first', async () => {
      const $ = await render$('/suspense/node/gsp/foo')
      expect($('#page').length).toBe(1)
    })

    test('should not have the dynamic part', async () => {
      const $ = await render$('/suspense/node/gsp/foo')
      expect($('#container > #dynamic > #state').length).toBe(0)
    })
  })
})
