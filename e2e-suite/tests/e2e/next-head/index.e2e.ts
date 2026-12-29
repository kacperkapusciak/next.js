// Ported from test/e2e/next-head/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `elementByCss().getAttribute()`: waits for the first match, then reads it once. */
async function attribute(browser: Browser, selector: string, name: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000, state: 'attached' })
  return element.getAttribute(name)
}

test.describe('next/head', () => {
  const next = createNextApp({
    source: 'test/e2e/next-head/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        components: fileRef('app/components'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test(`should place charset element at the top of <head>`, async ({ browser }) => {
    await openPage(browser, next, '/')

    const html = await browser.evaluate(() => {
      const head = document.querySelector('head')!
      return head.innerHTML
    })

    expect(html).toContain(
      `<meta charset="utf-8" data-next-head=""><meta name="viewport" content="width=device-width" data-next-head=""><meta name="test-head-1" content="hello" data-next-head="">`
    )
  })

  test('should have correct head tags in initial document', async () => {
    const html = await (await fetch(next.url + '/')).text()
    const $ = cheerio.load(html)

    for (let i = 1; i < 5; i++) {
      expect($(`meta[name="test-head-${i}"]`).attr()!['content']).toBe('hello')
    }
  })

  test('should have correct head tags from a fragment', async () => {
    const html = await (await fetch(next.url + '/')).text()
    const $ = cheerio.load(html)

    expect($(`meta[name="test-in-fragment"]`).attr()!['content']).toBe('hello')
  })

  test('should have correct head tags after hydration', async ({ browser }) => {
    await openPage(browser, next, '/')

    for (let i = 1; i < 5; i++) {
      expect(await attribute(browser, `meta[name="test-head-${i}"]`, 'content')).toBe('hello')
    }
  })

  test('should have current head tags from a _document getInitialProps', async () => {
    const html = await (await fetch(next.url + '/')).text()
    const $ = cheerio.load(html)

    expect($(`meta[name="test-head-initial-props"]`).attr()!['content']).toBe('hello')
  })
})

if (isNextDev) {
  test.describe('next/head dev route discovery', () => {
    const next = createNextApp({
      source: 'test/e2e/next-head/index.test.ts',
      setup: {
        files: {
          pages: fileRef('app/pages'),
          components: fileRef('app/components'),
          'inject-readdir-delay.cjs': fileRef('app/inject-readdir-delay.cjs'),
        },
        env: { NODE_OPTIONS: '--require ./inject-readdir-delay.cjs' },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('waits for the initial route scan before serving pages', async () => {
      const response = await fetch(next.url + '/')

      expect(response.status).toBe(200)
      expect(await response.text()).toContain('index page')
      expect(await next.get<string>('cliOutput')).toContain(
        '[next-head] delaying initial Watchpack pages scan'
      )
    })
  })
}
