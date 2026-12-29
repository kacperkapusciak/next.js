// Ported from test/development/hmr-data-change-before-hydration/hmr-data-change-before-hydration.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// The text of an element that is not rendered yet: the body stays hidden until
// the held entry script runs, and e2e's text reads leave hidden text out.
const readText = (browser: Browser, selector: string) =>
  browser.evaluate(
    (target: string) => document.querySelector(target)?.textContent ?? null,
    selector
  )

test.describe('hmr-data-change-before-hydration', () => {
  const next = createNextApp({
    source:
      'test/development/hmr-data-change-before-hydration/hmr-data-change-before-hydration.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("refreshes a page's data when a server-only change arrives before hydration", async ({
    browser,
  }) => {
    // Compile / first so its server-side data is watched for changes.
    expect(await (await fetch(next.url + '/')).text()).toContain('one')

    let connected = false
    let announced = false
    let holdScript = true
    let release!: () => void
    const released = new Promise<void>((resolve) => {
      release = resolve
    })

    await openPage(browser, next, '/', {
      waitHydration: false,
      waitUntil: 'commit',
      beforePageLoad(p) {
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'sync' || message.type === 'turbopack-connected') {
              connected = true
            }
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/')) {
              announced = true
            }
          })
        })
        p.route(
          (url) =>
            url.pathname.includes('/_next/static/chunks/') &&
            /pages[/_]index[._]/.test(url.pathname),
          async (route) => {
            if (holdScript) {
              await released
            }
            await route.continue()
          }
        )
      },
    })

    const isHydrated = () =>
      browser.evaluate(() =>
        Boolean((window as Window & { next?: { router?: unknown } }).next?.router)
      )

    const original = await next.call<string>('readFile', 'lib/data.ts')
    try {
      await expect(async () => {
        expect(await readText(browser, '#data')).toBe('one')
        expect(connected).toBe(true)
      }).toPass({ timeout: 3_000 })
      // Confirm the page has not hydrated while its entry script is held.
      expect(await isHydrated()).toBe(false)

      await next.patchFile('lib/data.ts', `export const data = 'two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      holdScript = false
      release()

      await expect(async () => {
        expect(await isHydrated()).toBe(true)
        expect(await readText(browser, '#data')).toBe('two')
      }).toPass({ timeout: 3_000 })
    } finally {
      holdScript = false
      release()
      await next.patchFile('lib/data.ts', original)
    }
  })

  test('reloads a page when a middleware change arrives before hydration', async ({ browser }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/')).text(), { timeout: 3_000 })
      .toContain('mw one')

    let connected = false
    let announced = false
    let holdScript = true
    let release!: () => void
    const released = new Promise<void>((resolve) => {
      release = resolve
    })

    await openPage(browser, next, '/', {
      waitHydration: false,
      waitUntil: 'commit',
      beforePageLoad(p) {
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'sync' || message.type === 'turbopack-connected') {
              connected = true
            }
            if (message.type === 'middlewareChanges') {
              announced = true
            }
          })
        })
        p.route(
          (url) =>
            url.pathname.includes('/_next/static/chunks/') &&
            /pages[/_]index[._]/.test(url.pathname),
          async (route) => {
            if (holdScript) {
              await released
            }
            await route.continue()
          }
        )
      },
    })

    const original = await next.call<string>('readFile', 'proxy.ts')
    try {
      await expect(async () => {
        expect(await readText(browser, '#mw')).toBe('mw one')
        expect(connected).toBe(true)
      }).toPass({ timeout: 3_000 })
      expect(
        await browser.evaluate(() =>
          Boolean((window as Window & { next?: { router?: unknown } }).next?.router)
        )
      ).toBe(false)

      await next.patchFile('proxy.ts', original.replace('mw one', 'mw two'))
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      holdScript = false
      release()

      await expect.poll(() => readText(browser, '#mw'), { timeout: 3_000 }).toBe('mw two')
    } finally {
      holdScript = false
      release()
      await next.patchFile('proxy.ts', original)
    }
  })
})
