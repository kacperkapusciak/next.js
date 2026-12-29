import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

// Ports the source folder's `../vary-params-base-dynamic-test-utils.ts`.

type LiveResponse = Awaited<ReturnType<LivePage['waitForResponse']>>

type RevalidateMode =
  | 'tag-layout-expireNow'
  | 'tag-layout-max'
  | 'tag-layout-legacy'
  | 'path-root-layout'
  | 'path-team-layout'
  | 'path-team-page'
type BrowserRevalidateMode =
  | 'tag-layout-expireNow'
  | 'tag-layout-max'
  | 'tag-layout-legacy'
  | 'server-action-tag-layout-expireNow'
  | 'server-action-tag-layout-max'
  | 'server-action-tag-layout-legacy'

type SegmentPrefetchResponse = {
  body: string
  requestPathname: string
  requestSegmentPath: string
  segmentPrefetchPath: string
  status: number
}

type CaseGroup = 'time-based' | 'api' | 'browser' | 'production-shape'

/** `retry()`: a try every 500 ms for 3 s. */
function retry(block: () => Promise<void>) {
  return expect(block).toPass({ timeout: 3_000, intervals: [500] })
}

export function registerVaryParamsTests(next: NextApp, groups: readonly CaseGroup[]) {
  const expectedTextByHref: Record<string, string> = {
    '/acme/dashboard': 'Team project content - team: acme, project: dashboard',
    '/globex/portal': 'Team project content - team: globex, project: portal',
    '/acme/dashboard/settings':
      'Project settings overview content - team: acme, project: dashboard',
    '/globex/portal/settings': 'Project settings overview content - team: globex, project: portal',
    '/acme/dashboard/settings/domains':
      'Project domains settings content - team: acme, project: dashboard',
    '/globex/portal/settings/domains':
      'Project domains settings content - team: globex, project: portal',
  }

  const toSegmentPrefetchResponse = (
    response: LiveResponse
  ): Promise<SegmentPrefetchResponse> | null => {
    const request = response.request()
    const segmentPath = request.headers()['next-router-segment-prefetch']

    if (!segmentPath) {
      return null
    }

    const pathname = new URL(request.url()).pathname
    const segmentPrefetchPath = pathname.endsWith('.rsc')
      ? `${pathname.slice(0, -'.rsc'.length)}.segments${segmentPath}.segment.rsc`
      : `${pathname}.segments${segmentPath}.segment.rsc`

    return response
      .text()
      .then((body) => ({
        body,
        requestPathname: pathname,
        requestSegmentPath: segmentPath,
        segmentPrefetchPath,
        status: response.status(),
      }))
      .catch(() => ({
        body: '',
        requestPathname: pathname,
        requestSegmentPath: segmentPath,
        segmentPrefetchPath,
        status: response.status(),
      }))
  }

  const collectSegmentPrefetchResponses = async (browser: Browser, href: string) => {
    let act!: RouterAct
    const segmentPrefetchResponses: Array<Promise<SegmentPrefetchResponse>> = []

    // Start from a page without any visible <Link>. Visible links (like the
    // ones on `/`) prefetch on page load, outside of the `act` scope below. If
    // those uncontrolled prefetches for the target route are already in flight
    // when the accordion is toggled, the router dedupes against them and no
    // new request is initiated within `act`.
    await openPage(browser, next, '/prefetch-hub', {
      beforePageLoad(p) {
        act = createRouterAct(p)
        p.on('response', (response) => {
          const prefetchResponse = toSegmentPrefetchResponse(response)
          if (prefetchResponse !== null) {
            segmentPrefetchResponses.push(prefetchResponse)
          }
        })
      },
    })

    await act(async () => {
      const toggle = await element(browser, `input[data-link-accordion="${href}"]`)
      await toggle.click()
    })

    const settledResponses = await Promise.all(segmentPrefetchResponses)

    return settledResponses
  }

  const collectSegmentPrefetchResponsesFromBackForwardNavigation = async (
    browser: Browser,
    browserRevalidateMode?: BrowserRevalidateMode
  ) => {
    const segmentPrefetchResponses: Array<Promise<SegmentPrefetchResponse>> = []
    const pageErrors: Array<string> = []

    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        p.on('response', (response) => {
          const prefetchResponse = toSegmentPrefetchResponse(response)
          if (prefetchResponse !== null) {
            segmentPrefetchResponses.push(prefetchResponse)
          }
        })
        p.on('pageerror', (error) => {
          pageErrors.push(error.message)
        })
      },
    })

    const expectHomePage = async () => {
      const content = await element(browser, '#home-page')
      await expect(content).toContainText('Root Dynamic Route Vary Params', { timeout: 3_000 })
    }

    const expectTeamPage = async (href: '/acme/dashboard' | '/globex/portal') => {
      const expectedText = expectedTextByHref[href]

      const content = await element(browser, '[data-team-project-content]')
      await expect(content).toContainText(expectedText, { timeout: 3_000 })
    }

    const clickVisibleLink = async (href: string) => {
      const link = await element(browser, `a[data-nav-link="${href}"]`)
      await link.click()
    }

    await expectHomePage()

    if (browserRevalidateMode) {
      const button = await element(browser, `#revalidate-in-browser-${browserRevalidateMode}`)
      await button.click()

      const revalidateResult = await element(browser, '#revalidate-result')
      await retry(async () => {
        const result = await revalidateResult.textContent()
        expect(result).toContain('"revalidated":true')
        expect(result).toContain(`"mode":"${browserRevalidateMode}"`)
      })

      await setTimeout(500)
    }

    await setTimeout(300)

    await clickVisibleLink('/acme/dashboard')
    await expectTeamPage('/acme/dashboard')

    for (let cycle = 0; cycle < 3; cycle++) {
      await browser.back()
      await expectHomePage()
      await setTimeout(250)

      await browser.forward()
      await expectTeamPage('/acme/dashboard')
      await setTimeout(250)
    }

    await clickVisibleLink('/globex/portal')
    await expectTeamPage('/globex/portal')

    for (let cycle = 0; cycle < 2; cycle++) {
      await browser.back()
      await expectTeamPage('/acme/dashboard')
      await setTimeout(250)

      await browser.forward()
      await expectTeamPage('/globex/portal')
      await setTimeout(250)
    }

    await browser.back()
    await expectTeamPage('/acme/dashboard')
    await browser.back()
    await expectHomePage()
    await setTimeout(500)

    const settledResponses = await Promise.all(segmentPrefetchResponses)

    return {
      pageErrors,
      responses: settledResponses,
    }
  }

  const collectSegmentPrefetchResponsesFromProductionShapeNavigation = async (browser: Browser) => {
    const segmentPrefetchResponses: Array<Promise<SegmentPrefetchResponse>> = []
    const pageErrors: Array<string> = []

    await openPage(browser, next, '/acme/dashboard/settings', {
      beforePageLoad(p) {
        p.on('response', (response) => {
          const prefetchResponse = toSegmentPrefetchResponse(response)
          if (prefetchResponse !== null) {
            segmentPrefetchResponses.push(prefetchResponse)
          }
        })
        p.on('pageerror', (error) => {
          pageErrors.push(error.message)
        })
      },
    })

    const clickVisibleLink = async (href: string) => {
      const link = await element(browser, `a[data-nav-link="${href}"]`)
      await link.click()
    }

    const expectProjectSettingsPage = async (
      team: 'acme' | 'globex',
      project: 'dashboard' | 'portal'
    ) => {
      const expectedText = expectedTextByHref[`/${team}/${project}/settings`]
      const content = await element(browser, '[data-team-project-settings-content]')
      await expect(content).toContainText(expectedText, { timeout: 3_000 })
    }

    const expectProjectDomainsPage = async (
      team: 'acme' | 'globex',
      project: 'dashboard' | 'portal'
    ) => {
      const expectedText = expectedTextByHref[`/${team}/${project}/settings/domains`]
      const content = await element(browser, '[data-team-project-settings-domains-content]')
      await expect(content).toContainText(expectedText, { timeout: 3_000 })
    }

    await expectProjectSettingsPage('acme', 'dashboard')
    await setTimeout(300)

    await clickVisibleLink('/acme/dashboard/settings/domains')
    await expectProjectDomainsPage('acme', 'dashboard')

    for (let cycle = 0; cycle < 3; cycle++) {
      await browser.back()
      await expectProjectSettingsPage('acme', 'dashboard')
      await setTimeout(250)

      await browser.forward()
      await expectProjectDomainsPage('acme', 'dashboard')
      await setTimeout(250)
    }

    await clickVisibleLink('/globex/portal/settings/domains')
    await expectProjectDomainsPage('globex', 'portal')

    for (let cycle = 0; cycle < 2; cycle++) {
      await browser.back()
      await expectProjectDomainsPage('acme', 'dashboard')
      await setTimeout(250)

      await browser.forward()
      await expectProjectDomainsPage('globex', 'portal')
      await setTimeout(250)
    }

    await browser.back()
    await expectProjectDomainsPage('acme', 'dashboard')
    await browser.back()
    await expectProjectSettingsPage('acme', 'dashboard')
    await setTimeout(500)

    const settledResponses = await Promise.all(segmentPrefetchResponses)

    return {
      pageErrors,
      responses: settledResponses,
    }
  }

  const assertNoEncodedDynamicPlaceholders = (value: string) => {
    expect(value.includes('%5BteamSlug%5D')).toBe(false)
    expect(value.includes('%5Bproject%5D')).toBe(false)
    expect(value.includes('%255BteamSlug%255D')).toBe(false)
    expect(value.includes('%255Bproject%255D')).toBe(false)
    expect(value.includes('[teamSlug]')).toBe(false)
    expect(value.includes('[project]')).toBe(false)
  }

  const assertValidSegmentResponses = (
    responses: Array<SegmentPrefetchResponse>,
    expectedRoutePrefixes: Array<string> = ['/acme/dashboard', '/globex/portal']
  ) => {
    const bodies = responses.map((response) => response.body)
    const requestPathnames = responses.map((response) => response.requestPathname)
    const requestSegmentPaths = responses.map((response) => response.requestSegmentPath)

    // Webpack flight payloads can include module chunk references like:
    // `static/chunks/app/%5Bslug%5D/page-*.js`. These are build artifact paths,
    // not route params, so strip them before placeholder assertions.
    const cleanedBodies = bodies.map((body) =>
      body.replace(/static\/chunks\/app\/[^"'\n]+\.js/g, '')
    )
    const allBodies = cleanedBodies.join('\n')
    const allRequestPathnames = requestPathnames.join('\n')
    const allRequestSegmentPaths = requestSegmentPaths.join('\n')
    const segmentPrefetchPaths = [
      ...new Set(responses.map((response) => response.segmentPrefetchPath)),
    ]

    expect(bodies.length).toBeGreaterThan(0)
    expect(responses.some((response) => response.status >= 400)).toBe(false)

    assertNoEncodedDynamicPlaceholders(allBodies)
    assertNoEncodedDynamicPlaceholders(allRequestPathnames)
    assertNoEncodedDynamicPlaceholders(allRequestSegmentPaths)

    expect(segmentPrefetchPaths.some((path) => path.includes('%5B'))).toBe(false)
    expect(segmentPrefetchPaths.some((path) => path.includes('%255B'))).toBe(false)
    expect(segmentPrefetchPaths.some((path) => path.includes('[teamSlug]'))).toBe(false)
    expect(segmentPrefetchPaths.some((path) => path.includes('[project]'))).toBe(false)
    for (const routePrefix of expectedRoutePrefixes) {
      expect(segmentPrefetchPaths.some((path) => path.startsWith(`${routePrefix}.segments/`))).toBe(
        true
      )
    }
    expect(
      segmentPrefetchPaths.every(
        (path) => path.includes('.segments/') && path.endsWith('.segment.rsc')
      )
    ).toBe(true)
  }

  const warmSegmentCache = async (browser: Browser) => {
    const warmedResponses = [
      ...(await collectSegmentPrefetchResponses(browser, '/acme/dashboard')),
      ...(await collectSegmentPrefetchResponses(browser, '/globex/portal')),
    ]
    assertValidSegmentResponses(warmedResponses)
  }

  const primeProductionShapeRouteCache = async () => {
    const acmeDomains = await fetch(next.url + '/acme/dashboard/settings/domains')
    const globexDomains = await fetch(next.url + '/globex/portal/settings/domains')

    expect(acmeDomains.status).toBe(200)
    expect(globexDomains.status).toBe(200)
  }

  const triggerRevalidation = async (mode: RevalidateMode) => {
    const revalidateResponse = await fetch(next.url + `/api/revalidate-layout?mode=${mode}`)
    expect(revalidateResponse.status).toBe(200)
    expect(await revalidateResponse.json()).toEqual({
      revalidated: true,
      mode,
    })
  }

  if (groups.includes('time-based')) {
    test('keeps dynamic segment params valid before and after time-based revalidation', async ({
      browser,
    }) => {
      const readRouteMarker = async (path: string, expectedText: string) => {
        await openPage(browser, next, path)
        const content = await element(browser, '[data-team-project-content]')
        const text = (await content.textContent()) ?? ''

        expect(text).toContain(expectedText)
        const markerMatch = text.match(/marker: (\d+)/)
        expect(markerMatch).not.toBe(null)
        return Number(markerMatch![1])
      }

      const initialAcmeMarker = await readRouteMarker(
        '/acme/dashboard',
        'Team project content - team: acme, project: dashboard'
      )
      const initialGlobexMarker = await readRouteMarker(
        '/globex/portal',
        'Team project content - team: globex, project: portal'
      )

      const initialResponses = [
        ...(await collectSegmentPrefetchResponses(browser, '/acme/dashboard')),
        ...(await collectSegmentPrefetchResponses(browser, '/globex/portal')),
      ]
      assertValidSegmentResponses(initialResponses)

      let lastAcmeMarker = initialAcmeMarker
      let lastGlobexMarker = initialGlobexMarker

      for (let checkIndex = 0; checkIndex < 5; checkIndex++) {
        await setTimeout(2_000)

        const revalidatedResponses = [
          ...(await collectSegmentPrefetchResponses(browser, '/acme/dashboard')),
          ...(await collectSegmentPrefetchResponses(browser, '/globex/portal')),
        ]
        assertValidSegmentResponses(revalidatedResponses)

        const revalidatedAcmeMarker = await readRouteMarker(
          '/acme/dashboard',
          'Team project content - team: acme, project: dashboard'
        )
        const revalidatedGlobexMarker = await readRouteMarker(
          '/globex/portal',
          'Team project content - team: globex, project: portal'
        )

        expect(revalidatedAcmeMarker).not.toBe(lastAcmeMarker)
        expect(revalidatedGlobexMarker).not.toBe(lastGlobexMarker)

        lastAcmeMarker = revalidatedAcmeMarker
        lastGlobexMarker = revalidatedGlobexMarker
      }
    })
  }

  if (groups.includes('api')) {
    test.each<RevalidateMode>([
      'tag-layout-expireNow',
      'tag-layout-max',
      'tag-layout-legacy',
      'path-root-layout',
      'path-team-layout',
      'path-team-page',
    ])(
      'keeps dynamic segment params valid after %s with in-view Link back/forward navigations',
      async (mode, { browser }) => {
        await warmSegmentCache(browser)
        await triggerRevalidation(mode)

        const navigationResult =
          await collectSegmentPrefetchResponsesFromBackForwardNavigation(browser)

        assertValidSegmentResponses(navigationResult.responses)

        expect(
          navigationResult.pageErrors.some(
            (error) =>
              error.includes('Minified React error') ||
              error.includes('not-found') ||
              error.includes('Invariant')
          )
        ).toBe(false)
      }
    )
  }

  if (groups.includes('browser')) {
    test.each<BrowserRevalidateMode>([
      'tag-layout-expireNow',
      'tag-layout-max',
      'tag-layout-legacy',
      'server-action-tag-layout-expireNow',
      'server-action-tag-layout-max',
      'server-action-tag-layout-legacy',
    ])(
      'keeps dynamic segment params valid when browser-triggered revalidation uses %s',
      async (mode, { browser }) => {
        await warmSegmentCache(browser)

        const navigationResult = await collectSegmentPrefetchResponsesFromBackForwardNavigation(
          browser,
          mode
        )

        assertValidSegmentResponses(navigationResult.responses)

        expect(
          navigationResult.pageErrors.some(
            (error) =>
              error.includes('Minified React error') ||
              error.includes('not-found') ||
              error.includes('Invariant')
          )
        ).toBe(false)
      }
    )
  }

  if (groups.includes('production-shape')) {
    test.each<RevalidateMode>(['tag-layout-expireNow', 'tag-layout-legacy'])(
      'keeps params valid for production route shape /[team]/[project]/settings/domains after %s',
      async (mode, { browser }) => {
        await primeProductionShapeRouteCache()
        await triggerRevalidation(mode)

        const navigationResult =
          await collectSegmentPrefetchResponsesFromProductionShapeNavigation(browser)

        assertValidSegmentResponses(navigationResult.responses, [
          '/acme/dashboard/settings/domains',
          '/globex/portal/settings/domains',
        ])

        expect(
          navigationResult.pageErrors.some(
            (error) =>
              error.includes('Minified React error') ||
              error.includes('not-found') ||
              error.includes('Invariant')
          )
        ).toBe(false)
      }
    )
  }
}
