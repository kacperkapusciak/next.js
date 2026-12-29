// Ported from test/e2e/app-dir/parallel-routes-pruned-matchers/parallel-routes-pruned-matchers.test.ts
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

async function render$(next: NextApp, path: string) {
  return cheerio.load(await (await fetch(next.url + path)).text())
}

const prunedRoutes: Array<[path: string, layoutId: string]> = [
  ['/named-catchall/anything', 'named-catchall-layout'],
  ['/split-matcher/anything', 'split-matcher-layout'],
]

function getAppRoutes(cliOutput: string): string[] {
  const routes: string[] = []
  let inAppRoutes = false

  for (const line of stripVTControlCharacters(cliOutput).split('\n')) {
    if (line.startsWith('Route (app)')) {
      inAppRoutes = true
      continue
    }
    if (!inAppRoutes) continue

    const match = line.match(/^[┌├└] +(?:\S+ +)?(\/\S+)/)
    if (match) routes.push(match[1])
    if (line.startsWith('└')) break
  }

  return routes
}

test.describe('parallel-routes-pruned-matchers', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-pruned-matchers/parallel-routes-pruned-matchers.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each(prunedRoutes)(
    'omits the permanently-not-found matcher for %s',
    async (path, layoutId) => {
      const response = await fetch(next.url + path)
      const $ = cheerio.load(await response.text())

      expect(response.status).toBe(404)
      expect($.root().text()).toContain('root not found')
      expect($(`#${layoutId}`).length).toBe(0)
    }
  )

  test.each(prunedRoutes)(
    'renders the same 404 after client navigation to %s',
    async (path, layoutId, { browser }) => {
      let act!: ReturnType<typeof createRouterAct>
      const responseStatuses: number[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('response', (response) => {
            if (new URL(response.url()).pathname === path) {
              responseStatuses.push(response.status())
            }
          })
          act = createRouterAct(page, { allowErrorStatusCodes: [404] })
        },
      })

      await act(async () => {
        await browser
          .locator(`button[data-router-push="${path}"]`)
          .first()
          .click({ timeout: 5_000 })
      })

      // The 404 can fall back to a document navigation. Wait for the
      // destination UI, not the load event for all of its resources.
      await browser.locator('#root-not-found').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#root-not-found')).toHaveText('root not found')
      expect(new URL(await browser.url()).pathname).toBe(path)
      expect(await browser.locator(`#${layoutId}`).isVisible()).toBe(false)
      expect(responseStatuses).toContain(404)
    }
  )

  test('keeps a named-only matcher when every declared slot matches', async () => {
    const $ = await render$(next, '/named-catchall/foo')

    expect($('#named-catchall-page').text()).toBe('named catch-all')
    expect($('#named-specific-page').text()).toBe('named specific page')
  })

  test('keeps a broad matcher composed entirely from named slots', async ({ browser }) => {
    await openPage(browser, next, '/named-only-catchalls/anything')

    await expect(browser.locator('#named-only-left-catchall')).toHaveText('left catch-all')
    await expect(browser.locator('#named-only-right-catchall')).toHaveText('right catch-all')
  })

  test('renders a route with only named slots after client navigation', async ({ browser }) => {
    let act!: ReturnType<typeof createRouterAct>
    const path = '/named-only-catchalls/anything'
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        act = createRouterAct(page)
      },
    })

    await act(async () => {
      await browser.locator(`button[data-router-push="${path}"]`).first().click({ timeout: 5_000 })
    })

    await browser.locator('#named-only-catchalls-layout').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#named-only-left-catchall')).toHaveText('left catch-all')
    await expect(browser.locator('#named-only-right-catchall')).toHaveText('right catch-all')
  })

  test('keeps a named catch-all when children has an explicit default', async () => {
    const $ = await render$(next, '/children-default/anything')

    expect($('#children-default').text()).toBe('children default')
    expect($('#children-default-slot-catchall').text()).toBe('slot catch-all')
  })

  test('keeps a catch-all matcher when every slot has catch-all coverage', async () => {
    const $ = await render$(next, '/complete-catchalls/anything')

    expect($('#complete-children-catchall').text()).toBe('children catch-all')
    expect($('#complete-slot-catchall').text()).toBe('slot catch-all')
  })

  test('keeps a catch-all matcher when the sibling slot has a default', async () => {
    const $ = await render$(next, '/valid/foo')

    expect($('#valid-catchall-page').text()).toBe('valid catch-all')
    expect($('#valid-slot-default').text()).toBe('valid slot default')
  })

  test('keeps a catch-all matcher when every sibling slot matches', async () => {
    const $ = await render$(next, '/valid/special')

    expect($('#valid-catchall-page').text()).toBe('valid catch-all')
    expect($('#valid-slot-page').text()).toBe('valid slot page')
  })

  test('keeps a complete specific matcher', async () => {
    const $ = await render$(next, '/optional-children-catchall/specific')

    expect($('#optional-specific-page').text()).toBe('optional specific page')
    expect($('#optional-slot-page').text()).toBe('optional slot page')
  })

  test.each(['foo', 'bar'])(
    'keeps /split-matcher/%s while pruning the broader matcher',
    async (segment) => {
      const $ = await render$(next, `/split-matcher/${segment}`)

      expect($(`#split-${segment}-page`).text()).toBe(`${segment} page`)
      expect($('#split-slot-catchall').text()).toBe('split slot catch-all')
    }
  )

  test('keeps a matcher when an explicit default calls notFound', async () => {
    const response = await fetch(next.url + '/default-not-found/anything')

    expect(response.status).toBe(404)
  })

  test('keeps a complete nested parallel route matcher', async () => {
    const $ = await render$(next, '/nested-parallel/specific')

    expect($('#nested-specific-page').text()).toBe('nested specific page')
    expect($('#nested-outer-specific-page').text()).toBe('nested outer specific page')
    expect($('#nested-inner-specific-page').text()).toBe('nested inner specific page')
  })

  test('keeps a complete matcher through a route group', async () => {
    const $ = await render$(next, '/grouped/specific')

    expect($('#grouped-specific-page').text()).toBe('grouped specific page')
    expect($('#grouped-slot-page').text()).toBe('grouped slot page')
  })

  if (isNextStart) {
    test('lists only retained routes in the build output', async () => {
      const appRoutes = getAppRoutes(await next.get<string>('cliOutput'))
      const omittedRoutes = ['/named-catchall/[...slug]', '/split-matcher/[...parts]']

      expect(appRoutes.filter((route) => omittedRoutes.includes(route))).toEqual([])
      expect(appRoutes).toEqual(
        expect.arrayContaining([
          '/named-catchall/foo',
          '/named-only-catchalls/[...slug]',
          '/children-default/[...slug]',
          '/complete-catchalls/[...slug]',
          '/valid/[...slug]',
          '/valid/special',
          '/optional-children-catchall/specific',
          '/split-matcher/foo',
          '/split-matcher/bar',
          '/default-not-found/[...slug]',
          '/nested-parallel/specific',
          '/grouped/specific',
        ])
      )
    })
  }
})
