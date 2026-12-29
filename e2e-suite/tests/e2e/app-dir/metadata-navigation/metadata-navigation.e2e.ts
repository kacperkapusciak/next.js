// Ported from test/e2e/app-dir/metadata-navigation/metadata-navigation.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/** `createMultiHtmlMatcher()`, without Jest's `expect`. */
function matchHtml($: ReturnType<typeof cheerio.load>, expected: Record<string, string>) {
  const actual: Record<string, string | string[] | undefined> = {}
  for (const name of Object.keys(expected)) {
    const elements = $(`meta[name="${name}"]`)
    actual[name] =
      elements.length > 1
        ? elements.toArray().map((element) => $(element).attr('content')!)
        : elements.attr('content')
  }
  expect(actual).toEqual(expected)
}

/** `createMultiDomMatcher()`, without Jest's `expect`. */
async function matchDom(browser: Browser, expected: Record<string, string>) {
  for (const [name, content] of Object.entries(expected)) {
    const values = await browser.evaluate(
      (selector: string) =>
        [...document.querySelectorAll(selector)].map((element) => element.getAttribute('content')),
      `meta[name="${name}"]`
    )
    expect(values).toContain(content)
  }
}

test.describe('app dir - metadata navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-navigation/metadata-navigation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.describe('navigation', () => {
    test('should render root not-found with default metadata', async () => {
      const $ = await render('/does-not-exist')

      // Should contain default metadata and noindex tag
      expect($('meta[charset="utf-8"]').length).toBe(1)
      matchHtml($, {
        viewport: 'width=device-width, initial-scale=1',
        robots: 'noindex',
        // not found metadata
        description: 'Root not found description',
      })
      expect(await $('title').text()).toBe('Root not found')
    })

    test('should support notFound in generateMetadata', async ({ browser }) => {
      const res = await fetch(next.url + '/async/not-found')
      // metadata is suspended in SSR, it won't affect the response status
      expect(res.status).toBe(200)
      const $ = await render('/async/not-found')

      // TODO-APP: support render custom not-found in SSR for generateMetadata.
      // Check contains root not-found payload in flight response for now.
      const flightDataPrefix = 'self.__next_f.push([1,"'
      const flightDataSuffix = '"])'
      let flightText = ''
      for (const el of $('script').toArray()) {
        const text = $(el).text()
        if (text.startsWith(flightDataPrefix)) {
          flightText += text.slice(flightDataPrefix.length, -flightDataSuffix.length)
        }
      }
      expect(flightText).toContain('Local found boundary')

      // Should contain default metadata and noindex tag
      expect($('meta[charset="utf-8"]').length).toBe(1)
      matchHtml($, {
        viewport: 'width=device-width, initial-scale=1',
        robots: 'noindex',
      })

      await openPage(browser, next, '/async/not-found')
      await browser.locator('h2').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('h2').first()).toHaveText('Local found boundary')

      await matchDom(browser, {
        viewport: 'width=device-width, initial-scale=1',
        keywords: 'parent',
        robots: 'noindex',
        // not found metadata
        description: 'Local not found description',
      })
      await expect(browser).toHaveTitle('Local not found')
    })

    test('should support redirect in generateMetadata', async ({ browser }) => {
      const res = await fetch(next.url + '/async/redirect', {
        redirect: 'manual',
      })
      // metadata is suspended in SSR, it won't affect the response status
      expect(res.status).toBe(200)
      await openPage(browser, next, '/async/redirect')
      const paragraph = browser.locator('p').first()
      await paragraph.waitFor({ timeout: 5_000 })
      await expect(paragraph).toHaveText('redirect dest page', { timeout: 3_000 })
    })

    test('should show the index title', async ({ browser }) => {
      await openPage(browser, next, '/parallel-route')
      await expect(browser).toHaveTitle('Home Layout')
    })

    test('should show target page metadata after navigation', async ({ browser }) => {
      await openPage(browser, next, '/parallel-route')
      await browser.locator('#product-link').click()
      await browser.locator('#product-title').waitFor({ timeout: 10_000 })
      await expect(browser).toHaveTitle('Product Layout')
    })

    test('should show target page metadata after navigation with back', async ({ browser }) => {
      await openPage(browser, next, '/parallel-route')
      await browser.locator('#product-link').click()
      await browser.locator('#product-title').waitFor({ timeout: 10_000 })
      await browser.locator('#home-link').click()
      await browser.locator('#home-title').waitFor({ timeout: 10_000 })
      await expect(browser).toHaveTitle('Home Layout')
    })
  })

  test.describe('server action', () => {
    test('should not render fallback noindex metadata if request is initiated from server action', async ({
      browser,
    }) => {
      await openPage(browser, next, '/server-action/not-found')
      // collect server action requests
      let isActionSent = false
      livePage().on('request', (req) => {
        if (req.method() === 'POST' && req.url().endsWith('/server-action/not-found')) {
          isActionSent = true
        }
      })

      // trigger not-found action and wait until the server action is performed
      await browser.locator('#trigger-not-found').click()
      await expect.poll(() => isActionSent, { timeout: 3_000 }).toBe(true)

      expect(await browser.locator('meta[name="robots"]').count()).toBe(1)
      await expect(browser.locator('meta[name="robots"]')).toHaveAttribute(
        'content',
        'noindex, nofollow'
      )
    })
  })
})
