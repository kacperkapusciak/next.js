// Ported from test/production/pages-dir/production/test/navigation.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { browserLogs, openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'
import { setupProductionPages, waitForCondition } from './fixture.util.ts'

/** `waitForElementByCss()`. */
const waitForElement = (browser: Browser, selector: string) =>
  browser.locator(selector).first().waitFor({ timeout: 10_000 })

/** `elementByCss().text()`, compared. */
async function expectText(browser: Browser, selector: string, text: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await expect(element).toHaveText(text)
}

const routerPush = (browser: Browser, target: string) =>
  browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push(${target})
    })()`)

test.describe('Production Usage', () => {
  const next = setupProductionPages('test/production/pages-dir/production/test/navigation.test.ts')
  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should navigate through history after query update', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.next.router.push("/about?a=b")')
    await waitForElement(browser, '.about-page')
    await waitForCondition(browser, `!!window.next.router.isReady`)

    await browser.reload()
    await waitForCondition(browser, `!!window.next.router.isReady`)
    await browser.back()
    await waitForElement(browser, '.index-page')
    await browser.forward()
    await waitForElement(browser, '.about-page')
    await browser.back()
    await waitForElement(browser, '.index-page')
    await browser.reload()
    await waitForCondition(browser, `!!window.next.router.isReady`)
    await browser.forward()
    await waitForElement(browser, '.about-page')
  })

  const updates: Array<{ hash: string; search?: string; query?: Record<string, string> }> = [
    { hash: '#hello?' },
    { hash: '#?' },
    { hash: '##' },
    { hash: '##?' },
    { hash: '##hello?' },
    { hash: '##hello' },
    { hash: '#hello?world' },
    { search: '?hello=world', hash: '#a', query: { hello: 'world' } },
    { search: '?hello', hash: '#a', query: { hello: '' } },
    { search: '?hello=', hash: '#a', query: { hello: '' } },
  ]
  for (const { hash, search, query } of updates) {
    // Jest leaves `$search` as it is in the rows that have no `search`.
    test(`should handle query/hash correctly during query updating ${hash} ${search ?? '$search'}`, async ({
      browser,
    }) => {
      await openPage(browser, next, `/${search || ''}${hash || ''}`)

      await expect
        .poll(() => browser.evaluate('window.next.router.isReady ? "ready" : "not ready"'), {
          timeout: 30_000,
        })
        .toBe('ready')
      expect(await browser.evaluate('window.location.pathname')).toBe('/')
      expect(await browser.evaluate('window.location.hash')).toBe(hash || '')
      expect(await browser.evaluate('window.location.search')).toBe(search || '')
      expect(await browser.evaluate('next.router.pathname')).toBe('/')
      expect(
        JSON.parse(await browser.evaluate<string>('JSON.stringify(next.router.query)'))
      ).toEqual(query || {})
    })
  }

  test.describe('With navigation', () => {
    test('should navigate via client side', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('a').first().click()
      await waitForElement(browser, '.about-page')
      await expectText(browser, '.about-page', 'About Page')
    })

    test('should navigate to nested index via client side', async ({ browser }) => {
      await openPage(browser, next, '/another')
      await browser.evaluate('window.beforeNav = 1')

      await browser.locator('a').first().click()
      await waitForElement(browser, '.index-page')
      await expectText(browser, 'p', 'Hello World')
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    })

    test('should reload page successfully (on bad link)', async ({ browser }) => {
      await openPage(browser, next, '/to-nonexistent')
      await browser.evaluate(`window.__DATA_BE_GONE = 'true'`)
      await browser.locator('#to-nonexistent-page').click()
      await waitForElement(browser, '.about-page')

      const oldData = await browser.evaluate(`window.__DATA_BE_GONE`)
      expect(oldData).toBeFalsy()
    })

    test('should reload page successfully (on bad data fetch)', async ({ browser }) => {
      await openPage(browser, next, '/to-shadowed-page')
      await browser.evaluate(`window.__DATA_BE_GONE = 'true'`)
      await browser.locator('#to-shadowed-page').click()
      await waitForElement(browser, '.about-page')

      const oldData = await browser.evaluate(`window.__DATA_BE_GONE`)
      expect(oldData).toBeFalsy()
    })
  })

  test('should navigate to external site and back', async ({ browser }) => {
    await openPage(browser, next, '/external-and-back')
    await expectText(browser, 'p', 'server')

    await browser.locator('a').first().click()
    // Just wait for google.com to be revealed. We can't control which input we get.
    await browser.locator('input').first().waitFor({ state: 'attached', timeout: 10_000 })
    await browser.back()
    await waitForElement(browser, 'p')

    await wait(1000)
    await expectText(browser, 'p', 'server')
  })

  test('should navigate to page with CSS and back', async ({ browser }) => {
    await openPage(browser, next, '/css-and-back')
    await expectText(browser, 'p', 'server')

    await browser.locator('a').first().click()
    await browser.locator('input').first().waitFor({ state: 'attached', timeout: 10_000 })
    await browser.back()
    await waitForElement(browser, 'p')

    await expect(browser.locator('p').first()).toHaveText('client', { timeout: 3_000 })
  })

  test('should navigate to external site and back (with query)', async ({ browser }) => {
    await openPage(browser, next, '/external-and-back?hello=world')
    await expectText(browser, 'p', 'server')

    await browser.locator('a').first().click()
    await browser.locator('input').first().waitFor({ state: 'attached', timeout: 10_000 })
    await browser.back()
    await waitForElement(browser, 'p')

    await wait(1000)
    await expectText(browser, 'p', 'server')
  })

  test('should change query correctly', async ({ browser }) => {
    await openPage(browser, next, '/query?id=0')
    await expectText(browser, '#q0', '0')

    await browser.locator('#first').click()
    await waitForElement(browser, '#q1')
    await expectText(browser, '#q1', '1')

    await browser.locator('#second').click()
    await waitForElement(browser, '#q2')
    await expectText(browser, '#q2', '2')
  })

  test.describe('Misc', () => {
    test('should handle already finished responses', async () => {
      expect(await render('/finish-response')).toBe('hi')
    })

    test('should allow to access /static/ and /_next/', async () => {
      // This is a test case which prevent the following issue happening again.
      // See: https://github.com/vercel/next.js/issues/2617
      await render('/_next/')
      await render('/static/')
      const data = await render('/static/data/item.txt')
      expect(data).toBe('item')
    })

    test('Should allow access to public files', async () => {
      const data = await render('/data/data.txt')
      const file = await render('/file')
      const legacy = await render('/static/legacy.txt')
      expect(data).toBe('data')
      expect(file).toBe('test')
      expect(legacy).toContain(`new static folder`)
    })

    test('should reload the page on page script error', async ({ browser }) => {
      await openPage(browser, next, '/counter')
      await browser.locator('#increase').click()
      await browser.locator('#increase').click()
      await expectText(browser, '#counter', 'Counter: 2')

      // When we go to the 404 page, it'll do a hard reload.
      // So, it's possible for the front proxy to load a page from another zone.
      // Since the page is reloaded, when we go back to the counter page again,
      // previous counter value should be gone.
      await browser.locator('#no-such-page').click()
      await waitForElement(browser, 'h1')
      await browser.back()
      await waitForElement(browser, '#counter-page')
      await expectText(browser, '#counter', 'Counter: 0')
    })

    test('should add autoExport for auto pre-rendered pages', async () => {
      for (const page of ['/about']) {
        const $ = cheerio.load(await render(page))
        const data = JSON.parse($('#__NEXT_DATA__').html()!)
        expect(data.autoExport).toBe(true)
      }
    })

    test('should not add autoExport for non pre-rendered pages', async () => {
      for (const page of ['/query']) {
        const $ = cheerio.load(await render(page))
        const data = JSON.parse($('#__NEXT_DATA__').html()!)
        expect(!!data.autoExport).toBe(false)
      }
    })

    test('should add prefetch tags when Link prefetch prop is used', async ({ browser }) => {
      await openPage(browser, next, '/prefetch')

      await expect(async () => {
        const elements = await browser.evaluate(() =>
          [...document.querySelectorAll('link[rel=prefetch]')].map((element) => ({
            rel: element.getAttribute('rel'),
            as: element.getAttribute('as'),
          }))
        )
        expect(elements.length).toBe(4)

        for (const { rel, as } of elements) {
          expect(rel).toBe('prefetch')
          expect(as).toBe('script')
        }
      }).toPass({ timeout: 3_000 })
    })

    // This is a workaround to fix https://github.com/vercel/next.js/issues/5860
    // TODO: remove this workaround when https://bugs.webkit.org/show_bug.cgi?id=187726 is fixed.
    test('It does not add a timestamp to link tags with prefetch attribute', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prefetch')
      const attributes = (selector: string, name: string) =>
        browser.evaluate(
          ([selector, name]: string[]) =>
            [...document.querySelectorAll(selector)].map((element) => element.getAttribute(name)),
          [selector, name]
        )

      for (const href of await attributes('link[rel=prefetch]', 'href')) {
        expect(href).not.toMatch(/\?ts=/)
      }

      for (const src of await attributes('script[src]', 'src')) {
        expect(src).not.toMatch(/\?ts=/)
      }
    })

    test('should reload the page on page script error with prefetch', async ({ browser }) => {
      await openPage(browser, next, '/counter')
      await browser.locator('#increase').click()
      await browser.locator('#increase').click()
      await expectText(browser, '#counter', 'Counter: 2')

      // Let the browser to prefetch the page and error it on the console.
      await wait(3000)

      // When we go to the 404 page, it'll do a hard reload.
      // So, it's possible for the front proxy to load a page from another zone.
      // Since the page is reloaded, when we go back to the counter page again,
      // previous counter value should be gone.
      await browser.locator('#no-such-page-prefetch').click()
      await waitForElement(browser, 'h1')
      await browser.back()
      await waitForElement(browser, '#counter-page')
      await expectText(browser, '#counter', 'Counter: 0')
    })
  })

  test('should warn when prefetch is true', async ({ browser }) => {
    await openPage(browser, next, '/development-logs', { recordLogs: true })
    const logs = await browserLogs(browser)
    const found = logs.some((log) => log.message.includes('Next.js auto-prefetches automatically'))
    expect(found).toBe(false)
  })

  test('should preserve query when hard navigating from page 404', async ({ browser }) => {
    await openPage(browser, next, '/')
    await routerPush(browser, `{ pathname: '/non-existent', query: { hello: 'world' } }`)

    await expect
      .poll(() => browser.evaluate('document.documentElement.innerHTML'), { timeout: 30_000 })
      .toMatch(/page could not be found/)

    expect(await browser.evaluate('window.beforeNav')).toBeFalsy()
    expect(await browser.evaluate('window.location.hash')).toBe('')
    expect(await browser.evaluate('window.location.search')).toBe('?hello=world')
    expect(await browser.evaluate('window.location.pathname')).toBe('/non-existent')
  })

  test('should remove placeholder for next/image correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await routerPush(browser, `'/static-image'`)
    await waitForElement(browser, '#static-image')

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await expect
      .poll(() => computedCss(browser, 'img', 'background-image'), { timeout: 30_000 })
      .toBe('none')

    await routerPush(browser, `'/'`)
    await waitForElement(browser, '.index-page')
    await wait(1000)

    await routerPush(browser, `'/static-image'`)
    await waitForElement(browser, '#static-image')

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    await expect
      .poll(() => computedCss(browser, '#static-image', 'background-image'), { timeout: 30_000 })
      .toBe('none')

    for (let i = 0; i < 5; i++) {
      expect(await computedCss(browser, '#static-image', 'background-image')).toBe('none')
      await wait(500)
    }
  })
})
