// Ported from test/e2e/app-dir/metadata-streaming/metadata-streaming.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - metadata-streaming', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-streaming/metadata-streaming.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + path, init)).text())

  test('should delay the metadata render to body', async () => {
    const $ = await render$('/')
    expect($('head title').length).toBe(0)
    expect($('body title').length).toBe(1)
  })

  test('should still load viewport meta tags even if metadata is delayed', async () => {
    const $ = await render$('/slow')

    expect($('meta[name="viewport"]').attr('content')).toBe('width=device-width, initial-scale=1')
    expect($('meta[charset]').attr('charset')).toBe('utf-8')
  })

  test('should render the metadata in the browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser).toHaveTitle('index page', { timeout: 3000 })
  })

  test('should load the initial html without slow metadata during navigation', async ({
    browser,
  }) => {
    // navigate from / to /slow, the metadata should be empty first, e.g. no title.
    // then the metadata should be loaded after few seconds.
    await openPage(browser, next, '/')
    await browser.locator('#to-slow').click()

    const expected: Record<string, string | string[]> = {
      description: 'slow page description',
      generator: 'next.js',
      'application-name': 'test',
      referrer: 'origin-when-cross-origin',
      keywords: 'next.js,react,javascript',
      author: ['huozhi'],
      viewport: 'width=device-width, initial-scale=1',
      creator: 'huozhi',
      publisher: 'vercel',
      robots: 'index, follow',
    }

    // The source retries for 3 s, and a try that finds no title waits up to 5 s
    // for one. The metadata itself takes 3 s.
    await expect(async () => {
      expect(await browser.title()).toBe('slow page')
      const contents = await browser.evaluate(
        (names: string[]) =>
          names.map((name) =>
            Array.from(document.querySelectorAll(`meta[name="${name}"]`), (el) =>
              el.getAttribute('content')
            )
          ),
        Object.keys(expected)
      )
      Object.values(expected).forEach((value, index) => {
        if (Array.isArray(value)) {
          expect(contents[index]).toEqual(value)
        } else {
          expect(contents[index]).toContain(value)
        }
      })
    }).toPass({ timeout: 8000 })
  })

  test('should send the blocking response for html limited bots', async () => {
    const $ = await render$('/', {
      headers: {
        'user-agent': 'Twitterbot',
      },
    })
    expect($('title').text()).toBe('index page')
  })

  test('should send streaming response for headless browser bots', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser).toHaveTitle('index page', { timeout: 3000 })
  })

  test('should only insert metadata once into head or body', async () => {
    // After hydration, React would hoist all metadata.
    const $ = await render$('/slow')

    // each metadata should be inserted only once

    expect($('head title').length).toBe(0)

    // only charset and viewport are hoisted into head during SSR
    expect($('head meta').length).toBe(2)
    expect($('body title').length).toBe(1)

    // all metadata should be rendered in body
    expect($('body meta').length).toBe(9)
  })

  test.describe('dynamic api', () => {
    test('should render metadata to body', async () => {
      const $ = await render$('/dynamic-api')
      expect($('head title').length).toBe(0)
      expect($('body title').length).toBe(1)
    })

    test('should load the metadata in browser', async () => {
      // After hydration, React would hoist all metadata.
      const $ = await render$('/dynamic-api')

      expect($('body title').text()).toMatch(/Dynamic api \d+/)
    })
  })

  test.describe('navigation API', () => {
    test('should trigger not-found boundary when call notFound', async ({ browser }) => {
      await openPage(browser, next, '/notfound')

      // Show 404 page
      await expect(browser.locator('h1').first()).toHaveText('404', { timeout: 3000 })
    })

    test('should trigger redirection when call redirect', async ({ browser }) => {
      await openPage(browser, next, '/redirect')
      // Redirect to home page
      await expect(browser.locator('p').first()).toHaveText('index page')
    })

    test('should trigger custom not-found in the boundary', async ({ browser }) => {
      await openPage(browser, next, '/notfound/boundary')

      await expect(browser.locator('h1').first()).toHaveText('Custom Not Found')
    })

    test('should not duplicate metadata with navigation API', async ({ browser }) => {
      await openPage(browser, next, '/notfound/boundary')

      expect(await browser.locator('title').count()).toBe(1)
    })

    test('should render blocking 404 response status when html limited bots access notFound', async () => {
      const { status } = await fetch(next.url + '/notfound', {
        headers: {
          'user-agent': 'Twitterbot',
        },
      })
      expect(status).toBe(404)
    })

    test('should render blocking 307 response status when html limited bots access redirect', async () => {
      const { status } = await fetch(next.url + '/redirect', {
        headers: {
          'user-agent': 'Twitterbot',
        },
        redirect: 'manual',
      })
      expect(status).toBe(307)
    })
  })

  test.describe('static', () => {
    test('should render static metadata in the head', async () => {
      const $ = await render$('/static/full')
      // We can't ensure if it's inserted into  head or body since it's a race condition,
      // where sometimes the metadata can be suspended.
      expect($('title').length).toBe(1)
      expect($('title').text()).toBe('static page')
    })

    test('should determine dynamic metadata in build and render in the body', async () => {
      const $ = await render$('/static/partial')
      expect($('title').length).toBe(1)
      expect($('body title').text()).toBe('partial static page')
    })

    test('should still render dynamic metadata in the head for html bots', async () => {
      const $ = await render$('/static/partial', {
        headers: {
          'user-agent': 'Twitterbot',
        },
      })
      expect($('title').length).toBe(1)
      expect($('head title').text()).toBe('partial static page')
    })

    test('should still render blocking metadata for Google speed insights bot (special case)', async () => {
      const $ = await render$('/static/partial', {
        headers: {
          'user-agent':
            'UA Mozilla/5.0 (Linux; Android 7.0; Moto G (4)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4590.2 Mobile Safari/537.36 Chrome-Lighthouse',
        },
      })
      expect($('title').length).toBe(1)
      expect($('head title').text()).toBe('partial static page')
    })
  })
})
