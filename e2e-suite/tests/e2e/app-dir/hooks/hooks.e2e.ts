// Ported from test/e2e/app-dir/hooks/hooks.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('app dir - hooks', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/hooks/hooks.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test.describe('from pages', () => {
    const rows: Array<{ pathname: string; keyValue?: string }> = [
      { pathname: '/adapter-hooks/static' },
      { pathname: '/adapter-hooks/1' },
      { pathname: '/adapter-hooks/2' },
      { pathname: '/adapter-hooks/1/account' },
      { pathname: '/adapter-hooks/static', keyValue: 'value' },
      { pathname: '/adapter-hooks/1', keyValue: 'value' },
      { pathname: '/adapter-hooks/2', keyValue: 'value' },
      { pathname: '/adapter-hooks/1/account', keyValue: 'value' },
    ]
    // e2e needs unique titles, so the rows with a key name it too.
    test.each(
      rows.map((row) => ({
        ...row,
        url: row.pathname + (row.keyValue ? `?key=${row.keyValue}` : ''),
      }))
    )(
      'should have the correct hooks at $url',
      async ({ pathname, keyValue = '', url }, { browser }) => {
        await openPage(browser, next, url)

        await browser.locator('#router-ready').first().waitFor({ timeout: 10_000 })
        await expect(browser.locator('#key-value').first()).toHaveText(`Value:${keyValue}`)
        await expect(browser.locator('#pathname').first()).toHaveText(pathname)

        await browser.locator('button').first().click()
        await browser.locator('#pushed').first().waitFor({ state: 'attached', timeout: 10_000 })
      }
    )
  })

  test.describe('usePathname', () => {
    test('should have the correct pathname', async () => {
      const $ = await render$('/hooks/use-pathname')
      expect($('#pathname').attr('data-pathname')).toBe('/hooks/use-pathname')
    })

    test('should have the canonical url pathname on rewrite', async () => {
      const $ = await render$('/rewritten-use-pathname')
      expect($('#pathname').attr('data-pathname')).toBe('/rewritten-use-pathname')
    })
  })

  test.describe('useSearchParams', () => {
    test('should have the correct search params', async () => {
      const $ = await render$('/hooks/use-search-params?first=value&second=other%20value&third')
      expect($('#params-first').text()).toBe('value')
      expect($('#params-second').text()).toBe('other value')
      expect($('#params-third').text()).toBe('')
      expect($('#params-not-real').text()).toBe('N/A')
    })

    // TODO-APP: correct this behavior when deployed
    if (!isNextDeploy) {
      test('should have the canonical url search params on rewrite', async () => {
        const $ = await render$('/rewritten-use-search-params?first=a&second=b&third=c')
        expect($('#params-first').text()).toBe('a')
        expect($('#params-second').text()).toBe('b')
        expect($('#params-third').text()).toBe('c')
        expect($('#params-not-real').text()).toBe('N/A')
      })
    }

    test('should be able to use instanceof ReadonlyURLSearchParams', async ({ browser }) => {
      await openPage(browser, next, '/hooks/use-search-params/instanceof?foo=bar')

      const visibleText = async (selector: string) => {
        const element = browser.locator(selector).first()
        await element.waitFor({ timeout: 5_000 })
        return element.textContent()
      }
      const [server, client] = await Promise.all([
        visibleText('[data-testid="server"]'),
        visibleText('[data-testid="client"]'),
      ])

      expect({ client, server }).toEqual({
        server: 'PASS instanceof check',
        client: 'PASS instanceof check',
      })
    })
  })

  test.describe('useDraftMode', () => {
    let initialRand = 'unintialized'
    test('should use initial rand when draft mode be disabled', async () => {
      const $ = await render$('/hooks/use-draft-mode')
      expect($('#draft-mode-val').text()).toBe('DISABLED')
      expect($('#rand').text()).toBeDefined()
      initialRand = $('#rand').text()
    })

    test('should generate rand when draft mode enabled', async () => {
      const res = await fetch(next.url + '/enable')
      const h = res.headers.get('set-cookie') || ''
      const cookie = h.split(';').find((c) => c.startsWith('__prerender_bypass'))
      const $ = await render$('/hooks/use-draft-mode', {
        headers: {
          Cookie: cookie!,
        },
      })
      expect($('#draft-mode-val').text()).toBe('ENABLED')
      expect($('#rand').text()).not.toBe(initialRand)
    })
  })

  test.describe('useRouter', () => {
    test('should allow access to the router', async ({ browser }) => {
      await openPage(browser, next, '/hooks/use-router')

      // Wait for the page to load, click the button (which uses a method
      // on the router) and then wait for the correct page to load.
      await browser.locator('#router').first().waitFor({ timeout: 10_000 })
      await browser.locator('#button-push').first().click()
      await browser.locator('#router-sub-page').first().waitFor({ timeout: 10_000 })

      // Go back (confirming we did do a hard push), and wait for the
      // correct previous page.
      await browser.back()
      await browser.locator('#router').first().waitFor({ timeout: 10_000 })
    })
  })

  test.describe('useSelectedLayoutSegments', () => {
    test.each<{ path: string; outerLayout: unknown; innerLayout: unknown }>([
      { path: '/hooks/use-selected-layout-segment/first', outerLayout: ['first'], innerLayout: [] },
      {
        path: '/hooks/use-selected-layout-segment/first/slug1',
        outerLayout: ['first', 'slug1'],
        innerLayout: ['slug1'],
      },
      {
        path: '/hooks/use-selected-layout-segment/first/slug2/second',
        outerLayout: ['first', 'slug2', '(group)', 'second'],
        innerLayout: ['slug2', '(group)', 'second'],
      },
      {
        path: '/hooks/use-selected-layout-segment/first/slug2/second/a/b',
        outerLayout: ['first', 'slug2', '(group)', 'second', 'a/b'],
        innerLayout: ['slug2', '(group)', 'second', 'a/b'],
      },
      {
        path: '/hooks/use-selected-layout-segment/rewritten',
        outerLayout: ['first', 'slug3', '(group)', 'second', 'catch/all'],
        innerLayout: ['slug3', '(group)', 'second', 'catch/all'],
      },
      {
        path: '/hooks/use-selected-layout-segment/rewritten-middleware',
        outerLayout: ['first', 'slug3', '(group)', 'second', 'catch/all'],
        innerLayout: ['slug3', '(group)', 'second', 'catch/all'],
      },
    ])(
      'should have the correct layout segments at $path',
      async ({ path, outerLayout, innerLayout }) => {
        const $ = await render$(path)

        expect(JSON.parse($('#outer-layout').text())).toEqual(outerLayout)
        expect(JSON.parse($('#inner-layout').text())).toEqual(innerLayout)
      }
    )

    test('should return an empty array in pages', async () => {
      const $ = await render$('/hooks/use-selected-layout-segment/first/slug2/second/a/b')

      expect(JSON.parse($('#page-layout-segments').text())).toEqual([])
    })
  })

  test.describe('useSelectedLayoutSegment', () => {
    test.each<{ path: string; outerLayout: unknown; innerLayout: unknown }>([
      { path: '/hooks/use-selected-layout-segment/first', outerLayout: 'first', innerLayout: null },
      {
        path: '/hooks/use-selected-layout-segment/first/slug1',
        outerLayout: 'first',
        innerLayout: 'slug1',
      },
      {
        path: '/hooks/use-selected-layout-segment/first/slug2/second/a/b',
        outerLayout: 'first',
        innerLayout: 'slug2',
      },
    ])(
      'should have the correct layout segment at $path',
      async ({ path, outerLayout, innerLayout }) => {
        const $ = await render$(path)

        expect(JSON.parse($('#outer-layout-segment').text())).toEqual(outerLayout)
        expect(JSON.parse($('#inner-layout-segment').text())).toEqual(innerLayout)
      }
    )

    test('should return null in pages', async () => {
      const $ = await render$('/hooks/use-selected-layout-segment/first/slug2/second/a/b')

      expect(JSON.parse($('#page-layout-segment').text())).toEqual(null)
    })
  })
})
