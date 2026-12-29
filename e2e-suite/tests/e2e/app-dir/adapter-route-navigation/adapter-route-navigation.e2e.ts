// Ported from test/e2e/app-dir/adapter-route-navigation/adapter-route-navigation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

const basePath = '/base'
const routePath = '/many/one/two/three/four/five/six/seven/eight'
const rootParameters = [
  { team: 'acme', region: 'east' },
  { team: 'cash$2', region: 'east' },
  { team: 'cash$3', region: 'east' },
  { team: 'sparse', region: 'west' },
]
const parameters = {
  first: 'one',
  second: 'two',
  third: 'three',
  fourth: 'four',
  fifth: 'five',
  sixth: 'six',
  seventh: 'seven',
  eighth: 'eight',
  ninth: 'nine',
}

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

const readJson = async (browser: Browser, selector: string) =>
  JSON.parse((await readText(browser, selector)) ?? '')

async function click(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await element.click()
}

test.describe('adapter route navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/adapter-route-navigation/adapter-route-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function startBrowser(browser: Browser, pathname: string) {
    let act: RouterAct | undefined
    await openPage(browser, next, `${basePath}${pathname}`, {
      permissions: [],
      beforePageLoad(page) {
        act = createRouterAct(page, { includeAppShellRequests: true })
      },
    })
    if (act === undefined) {
      throw new Error('Router act was not initialized')
    }
    await browser.evaluate('window.__testDocument = "retained"')
    return { act }
  }

  for (const { team, region } of rootParameters) {
    test(`renders every parameter on a direct visit within ${team}/${region}`, async ({
      browser,
    }) => {
      await startBrowser(browser, `/${team}/${region}${routePath}/nine?term=kept`)
      expect(await readJson(browser, '#parameters')).toEqual({
        team: encodeURIComponent(team),
        region: encodeURIComponent(region),
        ...parameters,
      })
      expect(await readJson(browser, '#query')).toEqual({
        term: 'kept',
      })
    })
  }

  for (const { team, region } of rootParameters) {
    test(`navigates within ${team}/${region} without prefetching`, async ({ browser }) => {
      const prefix = `/${team}/${region}`
      // App Router passes encoded parameter values to components.
      const expectedParameters = {
        team: encodeURIComponent(team),
        region: encodeURIComponent(region),
        ...parameters,
      }
      const { act } = await startBrowser(browser, `${prefix}/hub`)
      expect(await readText(browser, '#root-params')).toBe(
        `${expectedParameters.team}:${expectedParameters.region}`
      )
      const href = `/${expectedParameters.team}/${expectedParameters.region}${routePath}/nine?term=kept`
      await act(
        async () => {
          await click(browser, `a[href="${basePath}${href}"]`)
        },
        { includes: 'Article nine' }
      )
      expect(await readJson(browser, '#parameters')).toEqual(expectedParameters)
      expect(await readJson(browser, '#query')).toEqual({
        term: 'kept',
      })
      expect(decodeURIComponent(new URL(await browser.url()).pathname)).toBe(
        `${basePath}${prefix}${routePath}/nine`
      )
      expect(await browser.evaluate('window.__testDocument')).toBe('retained')
    })
  }

  test(
    'prefetches page content before navigation',
    { skip: forceGate('prefetching') },
    async ({ browser }) => {
      const { act } = await startBrowser(browser, '/acme/east/hub')
      const href = `/acme/east${routePath}/prefetched?term=kept`
      await act(
        async () => {
          await click(browser, `input[data-link-accordion="${href}"]`)
        },
        { includes: 'Many parameters' }
      )
      await act(
        async () => {
          await click(browser, `a[href="${basePath}${href}"]`)
        },
        { includes: 'Article prefetched' }
      )
      expect(await readJson(browser, '#parameters')).toEqual({
        team: 'acme',
        region: 'east',
        ...parameters,
        ninth: 'prefetched',
      })
      expect(await readJson(browser, '#query')).toEqual({
        term: 'kept',
      })
      expect(await browser.evaluate('window.__testDocument')).toBe('retained')
    }
  )

  test('returns 404 outside the base path', async () => {
    for (const invalidBasePath of ['/base-other', '/bas', '/baseX']) {
      const response = await fetch(`${next.url}${invalidBasePath}/acme/east/hub`)
      expect(response.status).toBe(404)
    }
  })
})
