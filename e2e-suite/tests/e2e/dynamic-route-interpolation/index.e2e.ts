// Ported from test/e2e/dynamic-route-interpolation/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Dynamic Route Interpolation', () => {
  const next = createNextApp({
    source: 'test/e2e/dynamic-route-interpolation/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()
  const render$ = async (path: string) => cheerio.load(await render(path))

  test('should work', async () => {
    const $ = await render$('/blog/a')
    expect($('#slug').text()).toBe('a')
  })

  test('should work with parameter itself', async () => {
    const $ = await render$('/blog/[slug]')
    expect($('#slug').text()).toBe('[slug]')
  })

  test('should work with brackets', async () => {
    const $ = await render$('/blog/[abc]')
    expect($('#slug').text()).toBe('[abc]')
  })

  test('should work with parameter itself in API routes', async () => {
    const text = await render('/api/dynamic/[slug]')
    expect(text).toBe('slug: [slug]')
  })

  test('should work with brackets in API routes', async () => {
    const text = await render('/api/dynamic/[abc]')
    expect(text).toBe('slug: [abc]')
  })

  test('should bust data cache', async ({ browser }) => {
    await openPage(browser, next, '/blog/login')
    await browser.locator('#now').click() // fetch data once
    const text = await browser.locator('#now').textContent()
    await browser.locator('#now').click() // fetch data again
    await browser.locator(`#now:not(:text("${text}"))`).waitFor({ timeout: 10_000 })
  })

  test('should bust data cache with symbol', async ({ browser }) => {
    await openPage(browser, next, '/blog/@login')
    await browser.locator('#now').click() // fetch data once
    const text = await browser.locator('#now').textContent()
    await browser.locator('#now').click() // fetch data again
    await browser.locator(`#now:not(:text("${text}"))`).waitFor({ timeout: 10_000 })
  })

  if (!isNextDev) {
    test('should support both encoded and decoded nextjs reserved path convention characters in path', async () => {
      const $ = await render$('/blog/123')
      const scripts: string[] = []
      for (const script of $('script').toArray()) {
        const src = $(script).attr('src')
        if (src) {
          scripts.push(src)
        }
      }

      expect(scripts.length).toBeGreaterThan(0)

      for (const encodedPath of scripts) {
        // e.g. /_next/static/chunks/pages/blog/%5Bslug%5D-3d2fedc300f04305.js
        const { status: encodedPathReqStatus } = await fetch(next.url + encodedPath)

        // e.g. /_next/static/chunks/pages/blog/[slug]-3d2fedc300f04305.js
        const decodedPath = decodeURI(encodedPath)
        const { status: decodedPathReqStatus } = await fetch(next.url + decodedPath)

        expect({
          encodedPath,
          encodedStatus: encodedPathReqStatus,
          decodedPath,
          decodedStatus: decodedPathReqStatus,
        }).toMatchObject({
          encodedPath,
          decodedPath,
          encodedStatus: 200,
          decodedStatus: 200,
        })
      }
    })
  }
})
