// Ported from test/e2e/app-dir/explicit-parallel-route-children-known-limitations/explicit-parallel-route-children-known-limitations.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('explicit-parallel-route-children-known-limitations', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/explicit-parallel-route-children-known-limitations/explicit-parallel-route-children-known-limitations.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  const usesFullTreeForNavigation = isNextDev && process.env.__NEXT_CACHE_COMPONENTS === 'true'

  async function createBrowserWithAct(browser: Browser, pathname: string) {
    let act!: RouterAct
    await openPage(browser, next, pathname, {
      beforePageLoad(page) {
        act = createRouterAct(page, {
          allowErrorStatusCodes: [401, 403, 404, 500],
        })
      },
    })

    return act
  }

  async function navigate(browser: Browser, act: RouterAct, pathname: string) {
    await act(async () => {
      await browser.locator(`input[data-link-accordion="${pathname}"]`).first().click()
      await browser.locator(`a[href="${pathname}"]`).first().click()
    })
  }

  test('renders metadata and CSS for a route with only named slots', async ({ browser }) => {
    await openPage(browser, next, '/success')

    await expect(browser.locator('#named-slot-page').first()).toHaveText('Named slot page: success')
    expect(await browser.evaluate('document.title')).toBe('Named slot: success')
    expect(await computedCss(browser, '#named-slot-page', 'color')).toBe('rgb(12, 34, 56)')
  })

  test('still attaches a regular error boundary to a named slot', async ({ browser }) => {
    await openPage(browser, next, '/render-error')

    await expect(browser.locator('#root-error').first()).toContainText('Root error:')

    const act = await createBrowserWithAct(browser, '/success')
    await navigate(browser, act, '/render-error')
    await expect(browser.locator('#root-error').first()).toContainText('Root error:')
  })

  test.describe('HTTP access fallbacks', () => {
    const cases = [
      {
        route: 'not-found',
        status: 200,
        boundaryId: 'root-not-found',
        boundaryText: 'Root not found',
      },
      {
        route: 'forbidden',
        status: 200,
        boundaryId: 'root-forbidden',
        boundaryText: 'Root forbidden',
      },
      {
        route: 'unauthorized',
        status: 200,
        boundaryId: 'root-unauthorized',
        boundaryText: 'Root unauthorized',
      },
      {
        route: 'metadata-not-found',
        status: 200,
        boundaryId: 'root-not-found',
        boundaryText: 'Root not found',
      },
      {
        route: 'metadata-forbidden',
        status: 200,
        boundaryId: 'root-forbidden',
        boundaryText: 'Root forbidden',
      },
      {
        route: 'metadata-unauthorized',
        status: 200,
        boundaryId: 'root-unauthorized',
        boundaryText: 'Root unauthorized',
      },
    ]

    test.each(cases)(
      'documents that $route does not render the root boundary',
      async ({ route, status, boundaryId, boundaryText }, { browser }) => {
        const response = await fetch(next.url + `/${route}`)
        // The access error is streamed after the Suspense shell has committed
        // a successful response.
        expect(response.status).toBe(status)

        // TODO(explicit-parallel-route-children): This intentionally asserts the current
        // broken behavior. HTTP access boundaries are only assigned to the
        // `children` LayoutRouter, so a named-only root cannot render its own
        // boundary. Flip this assertion once boundaries belong to the layout
        // instead of one particular slot.
        expect(await response.text()).not.toContain(boundaryText)

        const act = await createBrowserWithAct(browser, '/success')
        await navigate(browser, act, `/${route}`)
        expect(await browser.locator(`#${boundaryId}`).first().isVisible()).toBe(false)
      }
    )
  })

  test.describe('metadata error delivery', () => {
    test('documents metadata error delivery without children', async ({ browser }) => {
      const route = 'metadata-error'
      const response = await fetch(next.url + `/${route}`, {
        redirect: 'manual',
      })

      // TODO(explicit-parallel-route-children): This intentionally asserts the current
      // broken behavior. The MetadataOutlet that rethrows metadata and
      // viewport errors is only attached to a `children` page. With no
      // children branch, errors and redirects are swallowed and the page is
      // served as a successful response. Flip these assertions when the
      // outlet is owned by the route tree rather than the children slot.
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()

      await openPage(browser, next, `/${route}`)
      await expect(browser.locator('#named-slot-page').first()).toHaveText(
        `Named slot page: ${route}`
      )

      const act = await createBrowserWithAct(browser, '/success')
      await navigate(browser, act, `/${route}`)
      if (usesFullTreeForNavigation) {
        // Cache Components dev performs instant validation by rendering the
        // full tree. That makes the soft navigation reproduce the initial
        // load limitation instead of accidentally attaching MetadataOutlet
        // below the skipped named-slot owner.
        expect(await browser.locator('#root-error').first().isVisible()).toBe(false)
        await expect(browser.locator('#named-slot-page').first()).toHaveText(
          `Named slot page: ${route}`
        )
      } else {
        await expect(browser.locator('#root-error').first()).toContainText('Root error:')
      }
    })

    test('documents metadata redirect delivery without children', async ({ browser }) => {
      const response = await fetch(next.url + '/metadata-redirect', {
        redirect: 'manual',
      })

      // TODO(explicit-parallel-route-children): This is the same missing MetadataOutlet
      // limitation as the error cases above. The initial request should
      // redirect. Most soft navigations already do, but Cache Components dev
      // reproduces the same limitation while validating the full route tree.
      expect(response.status).toBe(200)
      expect(response.headers.get('location')).toBeNull()

      await openPage(browser, next, '/metadata-redirect')
      await expect(browser.locator('#named-slot-page').first()).toHaveText(
        'Named slot page: metadata-redirect'
      )

      const act = await createBrowserWithAct(browser, '/other')
      await navigate(browser, act, '/metadata-redirect')
      // The redirect runs in an effect. Wait for the destination to render,
      // not just the router response or the slot shared with /other.
      const destination = usesFullTreeForNavigation ? 'metadata-redirect' : 'success'
      await expect(
        browser.locator(`#named-slot-page:has-text("${destination}")`).first()
      ).toHaveText(`Named slot page: ${destination}`)
      expect(new URL(await browser.url()).pathname).toBe(`/${destination}`)
    })
  })
})
