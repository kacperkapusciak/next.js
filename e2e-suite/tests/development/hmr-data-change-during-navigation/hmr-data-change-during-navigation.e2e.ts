// Ported from test/development/hmr-data-change-during-navigation/hmr-data-change-during-navigation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../support/open.ts'

test.describe('hmr-data-change-during-navigation', () => {
  const next = createNextApp({
    source:
      'test/development/hmr-data-change-during-navigation/hmr-data-change-during-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test("refreshes a page's data when it changes while navigating to it", async ({ browser }) => {
    // Compile /p first so its server-side data is watched for changes.
    expect(await (await fetch(next.url + '/p')).text()).toContain('p one')

    let page!: LivePage
    let announced = false
    let held: (() => Promise<void>) | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/p')) {
              announced = true
            }
          })
        })
      },
    })

    await page.route(/\/_next\/data\/.*\/p\.json/, async (route) => {
      if (held) return route.continue()
      // Fetch the pre-edit response now, then hold delivery until after the edit.
      const response = await route.fetch()
      held = () => route.fulfill({ response })
    })

    const original = await next.call<string>('readFile', 'lib/p-data.ts')
    try {
      await browser.locator('#to-p').first().click()
      await expect.poll(() => held !== undefined, { timeout: 3_000 }).toBe(true)

      await next.patchFile('lib/p-data.ts', `export const data = 'p two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      await held!()
      await browser.locator('#p-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#p-data').first()).toHaveText('p two', { timeout: 3_000 })
    } finally {
      await next.patchFile('lib/p-data.ts', original)
    }
  })

  test("refreshes the current page's data when a change arrives during a canceled navigation", async ({
    browser,
  }) => {
    expect(await (await fetch(next.url + '/b')).text()).toContain('b')

    let page!: LivePage
    let announced = false
    let held: (() => Promise<void>) | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/')) {
              announced = true
            }
          })
        })
      },
    })

    await expect(browser.locator('#a-data').first()).toHaveText('a one')
    await browser.evaluate('window.__noReload = true')

    await page.route(/\/_next\/data\/.*\/b\.json/, async (route) => {
      const response = await route.fetch()
      held = () => route.fulfill({ response })
    })

    const original = await next.call<string>('readFile', 'lib/a-data.ts')
    try {
      await browser.locator('#to-b').first().click()
      await expect.poll(() => held !== undefined, { timeout: 3_000 }).toBe(true)

      await next.patchFile('lib/a-data.ts', `export const data = 'a two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      // Cancel the in-flight navigation to /b with a replacement navigation
      // that aborts in routeChangeStart, leaving / displayed.
      await browser.locator('#cancel-via-abort').first().click()

      await browser.locator('#a-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#a-data').first()).toHaveText('a two', { timeout: 3_000 })
      expect(await browser.evaluate('window.__noReload')).toBe(true)
    } finally {
      await held?.().catch(() => {})
      await next.patchFile('lib/a-data.ts', original)
    }
  })

  test("refreshes the current page's data after a shallow navigation cancels a pending navigation", async ({
    browser,
  }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/')).text(), { timeout: 3_000 })
      .toContain('a one')
    expect(await (await fetch(next.url + '/b')).text()).toContain('b')

    let page!: LivePage
    let announced = false
    let held: (() => Promise<void>) | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/')) {
              announced = true
            }
          })
        })
      },
    })

    await expect(browser.locator('#a-data').first()).toHaveText('a one')
    await browser.evaluate('window.__noReload = true')

    await page.route(/\/_next\/data\/.*\/b\.json/, async (route) => {
      const response = await route.fetch()
      held = () => route.fulfill({ response })
    })

    const original = await next.call<string>('readFile', 'lib/a-data.ts')
    try {
      await browser.locator('#to-b').first().click()
      await expect.poll(() => held !== undefined, { timeout: 3_000 }).toBe(true)

      await next.patchFile('lib/a-data.ts', `export const data = 'a two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      // A shallow navigation cancels /b and completes on / without fetching data.
      await browser.locator('#shallow').first().click()

      await browser.locator('#a-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#a-data').first()).toHaveText('a two', { timeout: 3_000 })
      expect(await browser.evaluate('window.__noReload')).toBe(true)
    } finally {
      await held?.().catch(() => {})
      await next.patchFile('lib/a-data.ts', original)
    }
  })

  test('does not trigger a spurious refresh on a cross-route shallow navigation', async ({
    browser,
  }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/p')).text(), { timeout: 3_000 })
      .toContain('p one')

    let page!: LivePage
    let announced = false
    let pDataRequests = 0
    const refreshLogs: string[] = []

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('console', (msg) => {
          if (msg.text().includes('Refreshing page data')) {
            refreshLogs.push(msg.text())
          }
        })
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/p')) {
              announced = true
            }
          })
        })
      },
    })

    await page.route(/\/_next\/data\/.*\/p\.json/, async (route) => {
      pDataRequests++
      return route.continue()
    })

    const original = await next.call<string>('readFile', 'lib/p-data.ts')
    try {
      await next.patchFile('lib/p-data.ts', `export const data = 'p two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      // Cross-route navigation with `{ shallow: true }` still fetches `/p`'s
      // fresh data, so it should not schedule a redundant HMR refresh.
      await browser.locator('#to-p-shallow').first().click()
      await browser.locator('#p-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#p-data').first()).toHaveText('p two', { timeout: 3_000 })

      // Flush macrotasks / frames so any spurious refresh would have started.
      await browser.evaluate(
        'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))'
      )

      expect(pDataRequests).toBe(1)
      expect(refreshLogs).toEqual([])
    } finally {
      await next.patchFile('lib/p-data.ts', original)
    }
  })

  test('still refreshes data after a hard navigation that does not unload the page', async ({
    browser,
  }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/')).text(), { timeout: 3_000 })
      .toContain('a one')

    let apiStatus: number | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        p.on('response', (res) => {
          if (res.url().endsWith('/api/no-content')) {
            apiStatus = res.status()
          }
        })
      },
    })

    await expect(browser.locator('#a-data').first()).toHaveText('a one')
    await browser.evaluate('window.__noReload = true')

    const original = await next.call<string>('readFile', 'lib/a-data.ts')
    try {
      // Navigating to an API route triggers a hard navigation whose promise
      // never settles; a 204 response leaves the current document loaded.
      await browser.locator('#to-api-204').first().click()
      await expect.poll(() => apiStatus, { timeout: 3_000 }).toBe(204)

      await next.patchFile('lib/a-data.ts', `export const data = 'a two'\n`)
      await browser.locator('#a-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#a-data').first()).toHaveText('a two', { timeout: 3_000 })
      expect(await browser.evaluate('window.__noReload')).toBe(true)
    } finally {
      await next.patchFile('lib/a-data.ts', original)
    }
  })

  test("refreshes the current page's data when a change arrives during a non-unloading hard navigation", async ({
    browser,
  }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/')).text(), { timeout: 3_000 })
      .toContain('a one')

    let page!: LivePage
    let announced = false
    let apiStatus: number | undefined
    let held: (() => Promise<void>) | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('response', (res) => {
          if (res.url().endsWith('/api/no-content')) {
            apiStatus = res.status()
          }
        })
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/')) {
              announced = true
            }
          })
        })
      },
    })

    await expect(browser.locator('#a-data').first()).toHaveText('a one')
    await browser.evaluate('window.__noReload = true')

    await page.route(/\/_next\/static\/development\/_devPagesManifest\.json/, async (route) => {
      if (held) return route.continue()
      const response = await route.fetch()
      held = () => route.fulfill({ response })
    })

    const original = await next.call<string>('readFile', 'lib/a-data.ts')
    try {
      await browser.locator('#to-api-204').first().click()
      await expect.poll(() => held !== undefined, { timeout: 3_000 }).toBe(true)

      await next.patchFile('lib/a-data.ts', `export const data = 'a two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      await held!()
      await expect(async () => {
        expect(apiStatus).toBe(204)
        await expect(browser.locator('#a-data').first()).toHaveText('a two', { timeout: 500 })
      }).toPass({ timeout: 3_000 })
      expect(await browser.evaluate('window.__noReload')).toBe(true)
    } finally {
      await held?.().catch(() => {})
      await next.patchFile('lib/a-data.ts', original)
    }
  })

  test('fetches fresh data when re-navigating to a page after a server-side change', async ({
    browser,
  }) => {
    await expect
      .poll(async () => (await fetch(next.url + '/p')).text(), { timeout: 3_000 })
      .toContain('p one')

    let page!: LivePage
    let announced = false
    let held: (() => Promise<void>) | undefined

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
        p.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'serverOnlyChanges' && message.pages.includes('/p')) {
              announced = true
            }
          })
        })
      },
    })

    await page.route(/\/_next\/data\/.*\/p\.json/, async (route) => {
      if (held) return route.continue()
      // Hold the first pre-edit fetch while a second navigation to `/p` starts.
      const response = await route.fetch()
      held = () => route.fulfill({ response })
    })

    const original = await next.call<string>('readFile', 'lib/p-data.ts')
    try {
      await browser.locator('#to-p').first().click()
      await expect.poll(() => held !== undefined, { timeout: 3_000 }).toBe(true)

      await next.patchFile('lib/p-data.ts', `export const data = 'p two'\n`)
      await expect.poll(() => announced, { timeout: 3_000 }).toBe(true)

      // Re-navigate to `/p` while the first fetch is still in flight; it must
      // not reuse the pre-edit `sdc` promise and mark stale data as fresh.
      await browser.locator('#to-p').first().click()
      await browser.locator('#p-data').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#p-data').first()).toHaveText('p two', { timeout: 3_000 })
    } finally {
      await held?.().catch(() => {})
      await next.patchFile('lib/p-data.ts', original)
    }
  })
})
