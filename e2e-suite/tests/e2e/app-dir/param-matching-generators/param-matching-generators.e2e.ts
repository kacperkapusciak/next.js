// Ported from test/e2e/app-dir/param-matching-generators/param-matching-generators.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { FlightRouterState } from 'next/dist/shared/lib/app-router-types.js'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

// `PrefetchHint` in packages/next/src/shared/lib/app-router-types.ts, a `const enum`.
const IS_CLOSED_PARAM = 0b100000000000000000
const SUBTREE_HAS_CLOSED_PARAMS = 0b1000000000000000000

async function render$(next: NextApp, path: string) {
  return cheerio.load(await (await fetch(next.url + path)).text())
}

test.describe('param-matching-generators', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/param-matching-generators/param-matching-generators.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function getClosedSegments(browser: Browser) {
    // Reconstruct the regression if this private representation changes;
    // do not preserve or expose router internals just for this assertion.
    return browser.evaluate((isClosedParamHint) => {
      const closedSegments: string[] = []
      function visit(tree: FlightRouterState) {
        if (((tree[4] ?? 0) & isClosedParamHint) !== 0) {
          const segment = tree[0]
          closedSegments.push(typeof segment === 'string' ? segment : `[${segment[0]}]`)
        }
        for (const child of Object.values(tree[1])) visit(child)
      }
      visit(window.history.state.__PRIVATE_NEXTJS_INTERNALS_TREE.tree)
      return closedSegments
    }, IS_CLOSED_PARAM)
  }

  async function hasClosedParamDescendants(browser: Browser) {
    return browser.evaluate((subtreeHasClosedParamsHint) => {
      const tree: FlightRouterState = window.history.state.__PRIVATE_NEXTJS_INTERNALS_TREE.tree
      // PrefetchHint.SubtreeHasClosedParams summarizes descendants at the root.
      return ((tree[4] ?? 0) & subtreeHasClosedParamsHint) !== 0
    }, SUBTREE_HAS_CLOSED_PARAMS)
  }

  test('allows public cached configuration in a matching generator', async () => {
    for (const slug of ['first', 'novel']) {
      const $ = await render$(next, `/cached/${slug}`)
      expect($('#cached-matcher').text()).toBe(`Cached matcher: ${slug}`)
    }
  })

  test('validates the effective policy after the page overrides its layout', async () => {
    for (const top of ['t1', 'novel']) {
      const response = await fetch(`${next.url}/composed/en/${top}`)
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('Composed policy')
    }
    expect((await fetch(next.url + '/composed/fr/t1')).status).toBe(404)
  })

  test.each(['document', 'navigation'])(
    'advertises closed parameters for an allowed %s, including in dev',
    async (requestKind, { browser }) => {
      await openPage(browser, next, requestKind === 'document' ? '/closed/allowed' : '/')
      if (requestKind === 'navigation') {
        await browser.locator('a[href="/closed/allowed"]').first().click({ timeout: 5_000 })
      }
      await browser.locator('#closed-page').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#closed-page')).toHaveText('Allowed page')
      expect(await getClosedSegments(browser)).toEqual(['[slug]'])
      expect(await hasClosedParamDescendants(browser)).toBe(true)
    }
  )

  test('does not mark open routes as closed', async ({ browser }) => {
    await openPage(browser, next, '/')
    expect(await getClosedSegments(browser)).toEqual([])
    expect(await hasClosedParamDescendants(browser)).toBe(false)
  })

  test.each(['document', 'navigation'])(
    'marks only the closed prefix for a %s to a mixed-policy route',
    async (requestKind, { browser }) => {
      await openPage(browser, next, requestKind === 'document' ? '/mixed/en/allowed' : '/')
      if (requestKind === 'navigation') {
        await browser.locator('a[href="/mixed/en/allowed"]').first().click({ timeout: 5_000 })
      }
      await browser.locator('#mixed-params').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#mixed-params')).toHaveText('en/allowed')
      expect(await getClosedSegments(browser)).toEqual(['[lang]'])
      expect(await hasClosedParamDescendants(browser)).toBe(true)
    }
  )

  test(
    'preserves closed-parameter hints on a prefetched navigation without inlining',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      let act!: ReturnType<typeof createRouterAct>
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page, { includeAppShellRequests: true })
        },
      })

      await act(
        async () => {
          await browser
            .locator('input[data-link-accordion="/mixed/en/allowed"]')
            .first()
            .click({ timeout: 5_000 })
        },
        { includes: 'en/allowed' }
      )
      await act(async () => {
        await browser.locator('#mixed-prefetch a').click({ timeout: 5_000 })
      }, 'no-requests')

      await browser.locator('#mixed-params').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#mixed-params')).toHaveText('en/allowed')
      expect(await getClosedSegments(browser)).toEqual(['[lang]'])
      expect(await hasClosedParamDescendants(browser)).toBe(true)
    }
  )

  test('keeps the suffix open without inlining', async ({ browser }) => {
    await openPage(browser, next, '/mixed/en/novel')
    await browser.locator('#mixed-params').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#mixed-params')).toHaveText('en/novel')
    expect(await getClosedSegments(browser)).toEqual(['[lang]'])
    expect(await hasClosedParamDescendants(browser)).toBe(true)
    expect((await fetch(next.url + '/mixed/es/allowed')).status).toBe(404)

    // Build artifacts are only available locally; the browser and routing
    // assertions above also run in dev and against deployments.
    if (isNextStart) {
      const manifest = await next.call<any>('readJSON', '.next/prerender-manifest.json')
      expect(manifest.dynamicRoutes['/mixed/[lang]/[slug]'].notFoundParams).toEqual(['lang'])
    }
  })
})
