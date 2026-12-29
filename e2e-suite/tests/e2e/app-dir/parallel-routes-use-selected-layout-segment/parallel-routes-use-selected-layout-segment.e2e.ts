// Ported from test/e2e/app-dir/parallel-routes-use-selected-layout-segment/parallel-routes-use-selected-layout-segment.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function checkSegments(
  browser: Browser,
  segments: { nav: string; auth: string; route: string }
) {
  await expect(browser.locator('#navSegment')).toHaveText(segments.nav, { timeout: 30_000 })
  await expect(browser.locator('#authSegment')).toHaveText(segments.auth, { timeout: 30_000 })
  await expect(browser.locator('#routeSegment')).toHaveText(segments.route, { timeout: 30_000 })
}

test.describe('parallel-routes-use-selected-layout-segment', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-use-selected-layout-segment/parallel-routes-use-selected-layout-segment.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('hard nav to router page and soft nav around other router pages', async ({ browser }) => {
    await openPage(browser, next, '/')
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route):',
      route: 'routeSegment (app route):',
    })

    await browser.locator('[href="/foo"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route):',
      route: 'routeSegment (app route): foo',
    })
  })

  test('hard nav to router page and soft nav to parallel routes', async ({ browser }) => {
    await openPage(browser, next, '/')
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route):',
      route: 'routeSegment (app route):',
    })

    // soft nav to /login, since both @nav and @auth has /login defined, we expect both navSegment and authSegment to be 'login'
    await browser.locator('[href="/login"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route): login',
      auth: 'authSegment (parallel route): login',
      route: 'routeSegment (app route):',
    })

    // when navigating to /reset, the @auth slot will render the /reset page ('reset') while maintaining the currently active page for the @nav slot ('login') since /reset is only defined in @auth
    await browser.locator('[href="/reset"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route): login',
      auth: 'authSegment (parallel route): reset',
      route: 'routeSegment (app route):',
    })

    // when navigating to nested path /reset/withEmail, the @auth slot will render the nested /reset/withEmail page ('reset') while maintaining the currently active page for the @nav slot ('login') since /reset/withEmail is only defined in @auth
    await browser.locator('[href="/reset/withEmail"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route): login',
      auth: 'authSegment (parallel route): withEmail',
      route: 'routeSegment (app route):',
    })
  })

  test('hard nav to router page and soft nav to parallel route and soft nav back to another router page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route):',
      route: 'routeSegment (app route):',
    })

    // when navigating to /reset, the @auth slot will render the /reset page ('reset') while maintaining the currently active page for the @nav slot ('null') since /reset is only defined in @auth
    await browser.locator('[href="/reset"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route): reset',
      route: 'routeSegment (app route):',
    })

    // when soft navigate to /foo, the @auth and @nav slot will maintain their the currently active states since they do not have /foo defined
    await browser.locator('[href="/foo"]').first().click()
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route): reset',
      route: 'routeSegment (app route): foo',
    })
  })

  test('hard nav to parallel route', async ({ browser }) => {
    await openPage(browser, next, '/reset/withMobile')
    // the /app/default.tsx is rendered since /reset/withMobile is only defined in @auth
    await checkSegments(browser, {
      nav: 'navSegment (parallel route):',
      auth: 'authSegment (parallel route): withMobile',
      route: 'routeSegment (app route):',
    })
  })
})
