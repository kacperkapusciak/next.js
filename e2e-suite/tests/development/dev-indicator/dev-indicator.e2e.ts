// Ported from test/development/dev-indicator/dev-indicator.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { gate } from '../../../support/gate.ts'
import { createNextApp, regExp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../support/overlay.ts'

const utils = await loadRepoHelper<typeof import('../../../../test/lib/next-test-utils.ts')>(
  'test/lib/next-test-utils.ts'
)

const waitForStaticIndicator = (browser: Browser, routeType: 'Static' | 'Dynamic' | undefined) =>
  utils.waitForStaticIndicator(overlayBrowser(browser), routeType)

const withCacheComponents = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('dev indicator - route type', () => {
  const next = createNextApp({ source: 'test/development/dev-indicator/dev-indicator.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('getServerSideProps', () => {
    test('should update when going from dynamic -> static', async ({ browser }) => {
      await openPage(browser, next, '/pages/gssp')

      await waitForStaticIndicator(browser, 'Dynamic')

      // validate static -> dynamic updates
      await browser.locator("[href='/pages']").first().click()

      await waitForStaticIndicator(browser, 'Static')
    })

    test('should update when going from static -> dynamic', async ({ browser }) => {
      await openPage(browser, next, '/pages')

      await waitForStaticIndicator(browser, 'Static')

      // validate static -> dynamic updates
      await browser.locator("[href='/pages/gssp']").first().click()

      await waitForStaticIndicator(browser, 'Dynamic')
    })

    test('should be marked dynamic on first load', async ({ browser }) => {
      await openPage(browser, next, '/pages/gssp')

      await waitForStaticIndicator(browser, 'Dynamic')
    })
  })

  test.describe('getInitialProps', () => {
    test('should be marked dynamic on first load', async ({ browser }) => {
      await openPage(browser, next, '/pages/gip')

      await waitForStaticIndicator(browser, 'Dynamic')
    })

    test('should update when going from dynamic -> static', async ({ browser }) => {
      await openPage(browser, next, '/pages/gip')

      await waitForStaticIndicator(browser, 'Dynamic')

      await browser.locator("[href='/pages']").first().click()

      await waitForStaticIndicator(browser, 'Static')
    })

    test('should update when going from static -> dynamic', async ({ browser }) => {
      await openPage(browser, next, '/pages')

      await waitForStaticIndicator(browser, 'Static')

      await browser.locator("[href='/pages/gip']").first().click()

      await waitForStaticIndicator(browser, 'Dynamic')
    })
  })

  test.describe('getStaticPaths', () => {
    test('should be marked static on first load', async ({ browser }) => {
      await openPage(browser, next, '/pages/pregenerated')

      await waitForStaticIndicator(browser, 'Static')
    })

    test('should update when going from dynamic -> static', async ({ browser }) => {
      await openPage(browser, next, '/pages/gssp')

      await waitForStaticIndicator(browser, 'Dynamic')

      await browser.locator("[href='/pages/pregenerated']").first().click()

      await waitForStaticIndicator(browser, 'Static')
    })
  })

  test('should have route type as static by default for static page', async ({ browser }) => {
    await openPage(browser, next, '/pages')

    await waitForStaticIndicator(browser, 'Static')
  })

  test.describe('with App Router', () => {
    test('classifies a completed static not-found page', async ({ browser }) => {
      const path = '/app/no-such-page'
      const response = await fetch(next.url + path)
      expect(response.status).toBe(404)

      await openPage(browser, next, path)
      const hasCacheComponents = await gate(next, 'cacheComponents')

      await expect(browser.locator('#not-found-page').first()).toHaveText(
        'This static page was not found.'
      )
      await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Static')
    })

    test.each([
      ['static', 'Static'],
      ['dynamic', 'Dynamic'],
    ] as const)(
      'preserves the %s route indicator after a Server Action',
      async (route, routeType, { browser }) => {
        await openPage(browser, next, `/app/static-indicator/${route}`)
        const hasCacheComponents = await gate(next, 'cacheComponents')
        const expected = hasCacheComponents ? undefined : routeType
        await waitForStaticIndicator(browser, expected)

        await browser.locator('main button').first().click()
        await browser.locator('#action-result').first().waitFor({ timeout: 5_000 })
        await expect(browser.locator('#action-result').first()).toHaveText('Action complete', {
          timeout: 3_000,
        })
        await waitForStaticIndicator(browser, expected)
      }
    )

    test.describe('when loading a dynamic page', () => {
      if (withCacheComponents) {
        test.describe('with Cache Components enabled', () => {
          test('should not show a static indicator', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/dynamic')
            await waitForStaticIndicator(browser, undefined)
          })

          test('should still show a static indicator when navigating to a Pages Router page', async ({
            browser,
          }) => {
            await openPage(browser, next, '/app/static-indicator/dynamic')
            await waitForStaticIndicator(browser, undefined)

            await browser.locator("[href='/pages']").first().click()

            await browser.locator('main > p').first().waitFor({ timeout: 5_000 })
            await expect(browser.locator('main > p').first()).toHaveText('hello world', {
              timeout: 3_000,
            })

            await waitForStaticIndicator(browser, 'Static')
          })
        })
      } else {
        test.describe('with Cache Components disabled', () => {
          test('should be marked dynamic on first load', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/dynamic')

            await waitForStaticIndicator(browser, 'Dynamic')
          })

          test('should update when going from dynamic -> static', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/dynamic')

            await waitForStaticIndicator(browser, 'Dynamic')

            await browser.locator("[href='/app/static-indicator/static']").first().click()

            await waitForStaticIndicator(browser, 'Static')
          })
        })
      }
    })

    test.describe('when loading a static page', () => {
      if (withCacheComponents) {
        test.describe('with Cache Components enabled', () => {
          test('should not show a static indicator', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/static')
            await waitForStaticIndicator(browser, undefined)
          })

          test('should still show a static indicator when navigating to a Pages Router page', async ({
            browser,
          }) => {
            await openPage(browser, next, '/app/static-indicator/static')
            await waitForStaticIndicator(browser, undefined)

            await browser.locator("[href='/pages/gssp']").first().click()

            await browser.locator('main > p').first().waitFor({ timeout: 5_000 })
            await expect(browser.locator('main > p').first()).toHaveText('hello world', {
              timeout: 3_000,
            })

            await waitForStaticIndicator(browser, 'Dynamic')
          })
        })
      } else {
        test.describe('with Cache Components disabled', () => {
          test('should be marked static on first load', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/static')

            await waitForStaticIndicator(browser, 'Static')
          })

          test('should update when going from static -> dynamic', async ({ browser }) => {
            await openPage(browser, next, '/app/static-indicator/static')

            await waitForStaticIndicator(browser, 'Static')

            await browser.locator("[href='/app/static-indicator/dynamic']").first().click()

            await waitForStaticIndicator(browser, 'Dynamic')
          })
        })
      }
    })
  })
})

test.describe('dev indicator after a custom server consumes the request', () => {
  const next = createNextApp({
    source: 'test/development/dev-indicator/dev-indicator.test.ts',
    setup: {
      startCommand: 'node server.js',
      serverReadyPattern: regExp(/- Local:/),
      skipDeployment: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectPendingRoute(browser: Browser, hasCacheComponents: boolean) {
    // The old wrapper's locators waited 60 s.
    await browser
      .locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
      .click({ timeout: 60_000 })
    await expect(async () => {
      const pendingRoute = browser.locator(
        'nextjs-portal .dev-tools-indicator-item[title="Loading..."]'
      )
      const routeType = browser.locator('nextjs-portal [data-nextjs-route-type]')
      if (hasCacheComponents) {
        expect(await pendingRoute.count()).toBe(0)
      } else {
        expect(await pendingRoute.count()).toBe(1)
        await expect(pendingRoute).toContainText('Route', { timeout: 500 })
      }
      expect(await routeType.count()).toBe(0)
    }).toPass({ timeout: 3_000 })
  }

  test('keeps a dynamic document Pending until its output finishes', async ({ browser }) => {
    const hasCacheComponents = await gate(next, 'cacheComponents')
    try {
      await openPage(browser, next, '/app/static-indicator/gated', {
        waitUntil: 'commit',
        waitHydration: false,
      })

      await expect(async () => {
        expect((await fetch(next.url + '/__gate-arrived')).status).toBe(200)
        await expect(browser.locator('main > p')).toHaveText('Loading...', { timeout: 500 })
      }).toPass({ timeout: 3_000 })
      await expectPendingRoute(browser, hasCacheComponents)
    } finally {
      expect((await fetch(next.url + '/__release-gate')).status).toBe(200)
    }

    await browser.locator('#gate-released').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#gate-released').first()).toHaveText('The gate was released.', {
      timeout: 3_000,
    })
    if (!hasCacheComponents) {
      await expect(browser.locator('nextjs-portal [data-nextjs-route-type]')).toContainText(
        'Dynamic',
        { timeout: 3_000 }
      )
    }
  })

  test('keeps a static document Pending until its output finishes', async ({ browser }) => {
    const hasCacheComponents = await gate(next, 'cacheComponents')
    try {
      await openPage(browser, next, '/app/static-indicator/gated-static', {
        waitUntil: 'commit',
        waitHydration: false,
      })
      await expect(async () => {
        expect((await fetch(next.url + '/__gate-arrived')).status).toBe(200)
        await expect(browser.locator('main > p')).toHaveText('Loading...', { timeout: 500 })
      }).toPass({ timeout: 3_000 })
      await expectPendingRoute(browser, hasCacheComponents)
    } finally {
      expect((await fetch(next.url + '/__release-gate')).status).toBe(200)
    }

    await expect(browser.locator('#static-gate-released').first()).toHaveText(
      'The static gate was released.'
    )
    if (!hasCacheComponents) {
      await expect(browser.locator('nextjs-portal [data-nextjs-route-type]')).toContainText(
        'Static',
        { timeout: 3_000 }
      )
    }
  })

  test('waits for Client Component SSR usage before classifying', async ({ browser }) => {
    const hasCacheComponents = await gate(next, 'cacheComponents')
    try {
      await openPage(browser, next, '/app/static-indicator/gated-client', {
        waitUntil: 'commit',
        waitHydration: false,
      })
      await expect(async () => {
        expect((await fetch(next.url + '/__gate-arrived')).status).toBe(200)
        await expect(browser.locator('#client-gate-pending')).toHaveText('Loading client gate...', {
          timeout: 500,
        })
        expect(await browser.locator('#client-dynamic').count()).toBe(0)
      }).toPass({ timeout: 3_000 })
      await expectPendingRoute(browser, hasCacheComponents)
    } finally {
      expect((await fetch(next.url + '/__release-gate')).status).toBe(200)
    }

    await expect(browser.locator('#client-dynamic').first()).toHaveText('Client SSR used noStore.')
    if (!hasCacheComponents) {
      await expect(browser.locator('nextjs-portal [data-nextjs-route-type]')).toContainText(
        'Dynamic',
        { timeout: 3_000 }
      )
    }
  })

  test('classifies App Router document loads and navigation after request-body consumption', async ({
    browser,
  }) => {
    await openPage(browser, next, '/app/static-indicator/dynamic')
    const hasCacheComponents = await gate(next, 'cacheComponents')
    await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Dynamic')

    await browser.locator("[href='/app/static-indicator/static']").first().click()
    await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Static')
  })

  test('reclassifies an App Router page after HMR and restores Static', async ({ browser }) => {
    await openPage(browser, next, '/app/static-indicator/static')
    const hasCacheComponents = await gate(next, 'cacheComponents')
    await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Static')

    const original = await next.call<string>('readFile', 'app/app/static-indicator/static/page.tsx')
    await next.patchFile(
      'app/app/static-indicator/static/page.tsx',
      original
        .replace('// await connection()', 'await connection()')
        .replace('This is a static app router page.', 'This page used connection().')
    )

    try {
      await browser.locator('main > p').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('main > p').first()).toHaveText('This page used connection().', {
        timeout: 3_000,
      })
      await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Dynamic')
    } finally {
      await next.patchFile('app/app/static-indicator/static/page.tsx', original)
    }

    await browser.locator('main > p').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('main > p').first()).toHaveText(
      'This is a static app router page.',
      { timeout: 3_000 }
    )
    await waitForStaticIndicator(browser, hasCacheComponents ? undefined : 'Static')

    if (!hasCacheComponents) {
      await next.patchFile(
        'app/app/static-indicator/static/page.tsx',
        `export const dynamic = 'force-dynamic'\n${original.replace('This is a static app router page.', 'This page is forced dynamic.')}`
      )
      try {
        await browser.locator('main > p').first().waitFor({ timeout: 5_000 })
        await expect(browser.locator('main > p').first()).toHaveText(
          'This page is forced dynamic.',
          { timeout: 3_000 }
        )
        await waitForStaticIndicator(browser, 'Dynamic')
      } finally {
        await next.patchFile('app/app/static-indicator/static/page.tsx', original)
      }
    }
  })
})
