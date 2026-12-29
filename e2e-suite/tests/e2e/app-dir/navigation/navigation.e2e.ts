// Ported from test/e2e/app-dir/navigation/navigation.test.ts
// Inlines registerNestedNavigationTests() from test/e2e/app-dir/navigation-nested-utils.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

/** `click().waitForElementByCss(selector)` */
async function clickAndWaitFor(browser: Browser, link: string, selector: string) {
  await browser.locator(link).click({ timeout: 5_000 })
  await browser.locator(selector).waitFor({ timeout: 10_000 })
}

/** `elementByCss(selector).text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string) {
  await browser.locator(selector).waitFor({ timeout: 5_000 })
  await expect(browser.locator(selector)).toHaveText(text)
}

async function navigateCategories(
  browser: Browser,
  pages: ReadonlyArray<readonly [string, readonly string[]]>
) {
  for (const [category, subCategories] of pages) {
    const categoryPath = `/nested-navigation/${category.toLowerCase()}`
    const heading = `#all-${category.toLowerCase()}`
    await clickAndWaitFor(browser, `a[href="${categoryPath}"]`, heading)
    await expect(browser.locator(heading)).toHaveText(`All ${category}`)

    for (const subcategory of subCategories) {
      const id = subcategory.toLowerCase()
      await clickAndWaitFor(browser, `a[href="${categoryPath}/${id}"]`, `#${id}`)
      await expect(browser.locator(`#${id}`)).toHaveText(subcategory)
    }
  }
}

test.describe('app dir - navigation', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/navigation/navigation.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('query string', () => {
    test('should set query correctly', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expectText(browser, '#query', '<empty-query>')

      await browser.locator('#set-query').click({ timeout: 5_000 })

      await expect(browser.locator('#query')).toHaveText('a=b&c=d', { timeout: 3_000 })

      const url = new URL(await browser.url())
      expect(url.searchParams.toString()).toBe('a=b&c=d')
    })

    test('should set query with semicolon correctly', async ({ browser }) => {
      await openPage(browser, next, '/redirect/semicolon')

      await browser.locator('#query').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#query')).toHaveText('a=b%3Bc', { timeout: 3_000 })

      const url = new URL(await browser.url())
      expect(url.searchParams.toString()).toBe('a=b%3Bc')
    })

    test('should handle unicode search params', async ({ browser }) => {
      const requests: Array<{
        pathname: string
        ok: boolean
        headers: Record<string, string>
      }> = []

      await openPage(browser, next, '/search-params?name=名', {
        beforePageLoad(page) {
          page.on('response', (res) => {
            requests.push({
              pathname: new URL(res.url()).pathname,
              ok: res.ok(),
              headers: res.headers(),
            })
          })
        },
      })

      await expectText(browser, '#name', '名')
      await clickAndWaitFor(browser, '#link', '#set-query')

      await expect(() => {
        expect(requests).toContain({
          pathname: '/',
          ok: true,
          headers: expect.objectContaining({
            'content-type': 'text/x-component',
          }),
        } as unknown as (typeof requests)[number])
      }).toPass({ timeout: 3_000 })
    })

    test('should not reset shallow url updates on prefetch', async ({ browser }) => {
      await openPage(browser, next, '/search-params/shallow')
      await browser.locator('button').first().click({ timeout: 5_000 })
      await expect(browser).toHaveURL(/\?foo=bar$/)
      await browser.locator('a').first().hover({ timeout: 5_000 })
      // Hovering a prefetch link should keep the URL intact
      expect(await browser.url()).toMatch(/\?foo=bar$/)
    })

    test.describe('useParams identity between renders', () => {
      test.each([
        {
          router: 'app',
          pathname: '/search-params/foo',
          // App Router doesn't re-render on initial load (the params are baked
          // server side).
          waitForNEffects: 1,
        },
        {
          router: 'pages',
          pathname: '/search-params-pages/foo',
          // Pages Router re-renders on initial load and after hydration, the
          // params when initially loaded are null.
          waitForNEffects: 2,
        },
      ])('should be stable in $router', async ({ pathname, waitForNEffects }, { browser }) => {
        await openPage(browser, next, pathname, { recordLogs: true })

        // Expect to see the params changed message at least twice.
        let lastLogIndex = 0
        await expect(async () => {
          const logs = await browserLogs(browser)

          expect(logs.filter(({ message }) => message === 'params changed')).toHaveLength(
            waitForNEffects
          )

          lastLogIndex = logs.length
        }).toPass({ timeout: 3_000 })

        const rerenderButton = browser.locator('#rerender-button')
        await rerenderButton.click({ timeout: 5_000 })
        await rerenderButton.click({ timeout: 5_000 })
        await rerenderButton.click({ timeout: 5_000 })

        await expect(rerenderButton).toHaveText('Re-Render 3', { timeout: 3_000 })

        const logs = await browserLogs(browser)
        expect(logs.slice(lastLogIndex)).not.toContain(
          expect.objectContaining({
            message: 'params changed',
          })
        )

        lastLogIndex = logs.length

        await browser.locator('#change-params-button').click({ timeout: 5_000 })

        await expect(async () => {
          expect((await browserLogs(browser)).slice(lastLogIndex)).toContain(
            expect.objectContaining({
              message: 'params changed',
            })
          )
        }).toPass({ timeout: 3_000 })
      })
    })
  })

  test.describe('navigation between pages and app', () => {
    test('should not contain _rsc query while navigating from app to pages', async ({
      browser,
    }) => {
      // Initiate with app
      await openPage(browser, next, '/assertion/page')
      await clickAndWaitFor(browser, '#link-to-pages', '#link-to-app')
      expect(await browser.url()).toBe(next.url + '/some')
      await clickAndWaitFor(browser, '#link-to-app', '#link-to-pages')
      expect(await browser.url()).toBe(next.url + '/assertion/page')
    })

    test('should not contain _rsc query while navigating from pages to app', async ({
      browser,
    }) => {
      // Initiate with pages
      await openPage(browser, next, '/some')
      await clickAndWaitFor(browser, '#link-to-app', '#link-to-pages')
      expect(await browser.url()).toBe(next.url + '/assertion/page')
      await clickAndWaitFor(browser, '#link-to-pages', '#link-to-app')
      expect(await browser.url()).toBe(next.url + '/some')
    })

    test('should not omit the hash while navigating from app to pages', async ({ browser }) => {
      await openPage(browser, next, '/hash-link-to-pages-router')
      await clickAndWaitFor(browser, '#link-to-pages-router', '#link-to-app')
      await expect
        .poll(() => browser.url(), { timeout: 3_000 })
        .toEqual(next.url + '/some#non-existent')
    })

    if (!isNextDev) {
      // this test is pretty hard to test in playwright, so most of the heavy lifting is in the page component itself
      // it triggers a hover on a link to initiate a prefetch request every second, and so we check that
      // it doesn't repeatedly initiate the mpa navigation request
      test('should not continously initiate a mpa navigation to the same URL when router state changes', async ({
        browser,
      }) => {
        let requestCount = 0
        await openPage(browser, next, '/mpa-nav-test', {
          // The page immediately clicks a link to `/slow-page` (which stalls for
          // 100s) inside useEffect, which can block Playwright's hydration eval.
          waitHydration: false,
          beforePageLoad(page) {
            page.on('request', (request) => {
              const url = new URL(request.url())
              // skip rsc prefetches
              if (url.pathname === '/slow-page' && !url.search) {
                requestCount++
              }
            })
          },
        })

        await expect.poll(() => requestCount, { timeout: 3_000 }).toBeGreaterThanOrEqual(1)

        // wait a few seconds since prefetches are triggered in 1s intervals in the page component
        await setTimeout(5000)

        expect(requestCount).toBe(1)
      })
    }
  })

  if (isNextDev) {
    test.describe('locale warnings', () => {
      test('should warn about using the `locale` prop with `next/link` in app router', async ({
        browser,
      }) => {
        await openPage(browser, next, '/locale-app', { recordLogs: true })

        await expect(async () => {
          expect(await browserLogs(browser)).toContain(
            expect.objectContaining({
              message: expect.stringContaining(
                'The `locale` prop is not supported in `next/link` while using the `app` router.'
              ),
              source: 'warning',
            })
          )
        }).toPass({ timeout: 3_000 })
      })

      test('should have no warnings in pages router', async ({ browser }) => {
        await openPage(browser, next, '/locale-pages', { recordLogs: true })
        const logs = await browserLogs(browser)
        expect(logs.filter((log) => log.source === 'warning')).toHaveLength(0)
      })
    })
    return
  }

  // Dev runs these in a separate shard; keep one build for start and deploy.
  test.describe('nested navigation', () => {
    test('should navigate to nested pages', async ({ browser }) => {
      await openPage(browser, next, '/nested-navigation')
      await expectText(browser, 'h1', 'Home')

      await navigateCategories(browser, [
        ['Electronics', ['Phones', 'Tablets', 'Laptops']],
        ['Clothing', ['Tops', 'Shorts', 'Shoes']],
        ['Books', ['Fiction', 'Biography', 'Education']],
      ])
    })

    test('should load chunks correctly without double encoding of url', async ({ browser }) => {
      await openPage(browser, next, '/router')

      await clickAndWaitFor(browser, '#dynamic-link', '#dynamic-gsp-content')

      await expect(browser.locator('#dynamic-gsp-content')).toHaveText('slug:1')
    })
  })

  test.describe('navigations when attaching a Proxy to `window.Promise`', () => {
    test('should navigate without issue', async ({ browser }) => {
      await openPage(browser, next, '/nested-navigation')
      await browser.evaluate(() => {
        window.Promise = new Proxy(window.Promise, {})
        return null
      })

      await expectText(browser, 'h1', 'Home')

      await navigateCategories(browser, [
        ['Electronics', ['Phones', 'Tablets', 'Laptops']],
        ['Clothing', ['Tops', 'Shorts', 'Shoes']],
        ['Books', ['Fiction', 'Biography', 'Education']],
        ['Shoes', []],
      ])
    })
  })

  test.describe('navigating to dynamic params & changing the casing', () => {
    test('should load the page correctly', async ({ browser }) => {
      await openPage(browser, next, '/dynamic-param-casing-change')

      // note the casing here capitalizes `ParamA`
      await browser
        .locator("[href='/dynamic-param-casing-change/ParamA']")
        .click({ timeout: 5_000 })

      // Dev compiles each target route on demand. Wait for the destination to
      // render, because a slow compile can exceed retry()'s 3s default.

      // note the `paramA` casing has now changed
      await browser
        .locator("[href='/dynamic-param-casing-change/paramA/noParam']")
        .click({ timeout: 10_000 })

      await browser.locator('#no-param-page').waitFor({ timeout: 10_000 })
      await expect(browser.locator('body')).toContainText('noParam page')

      await browser.back()

      await browser
        .locator("[href='/dynamic-param-casing-change/paramA/paramB']")
        .click({ timeout: 5_000 })

      await browser.locator('#param-b-page').waitFor({ timeout: 10_000 })
      await expect(browser.locator('body')).toContainText('[paramB] page')
    })
  })

  test.describe('useRouter identity between navigations', () => {
    test('should preserve identity when navigating to the same page', async ({ browser }) => {
      await openPage(browser, next, '/use-router/same-page')

      await expectText(browser, '#count-from-server', '0')
      await expectText(browser, '#count-from-client-state', '0')
      await expectText(browser, '#router-change-count', '0')

      for (let i = 1; i <= 3; i++) {
        await browser.locator('#trigger-push').click({ timeout: 5_000 })
        await expect(async () => {
          expect(await browser.locator('#count-from-server').textContent()).toBe(`${i}`)
          // the client state is independent from the count we keep in the queryparam.
          // we expect it to stay mounted and thus keep its own count.
          // if it was getting unmounted, then its count of router changes would always stay at 0.
          expect(await browser.locator('#count-from-client-state').textContent()).toBe(`${i}`)
          expect(await browser.locator('#router-change-count').textContent()).toBe('0')
        }).toPass({ timeout: 3_000 })
      }
    })

    test('should preserve identity when navigating between different pages', async ({
      browser,
    }) => {
      await openPage(browser, next, '/use-router/shared-layout/one')

      await expectText(browser, 'h1', 'One')
      await expectText(browser, '#count-from-client-state', '0')
      await expectText(browser, '#router-change-count', '0')

      for (let i = 1; i <= 3; i++) {
        await browser.locator('#trigger-push').click({ timeout: 5_000 })
        await expect(async () => {
          expect(await browser.locator('h1').textContent()).toBe(i % 2 === 0 ? 'One' : 'Two')
          // we expect the client part to stay mounted and thus keep its own count.
          // if it was getting unmounted, then its count of router changes would always be 0.
          expect(await browser.locator('#count-from-client-state').textContent()).toBe(`${i}`)
          expect(await browser.locator('#router-change-count').textContent()).toBe('0')
        }).toPass({ timeout: 3_000 })
      }
    })
  })
})
