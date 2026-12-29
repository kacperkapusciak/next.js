// Ported from test/e2e/app-dir/metadata-icons/metadata-icons.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const iconInsertionScript = `document.querySelectorAll('body link[rel="icon"], body link[rel="apple-touch-icon"]').forEach(el => document.head.appendChild(el))`

test.describe('app-dir - metadata-icons', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-icons/metadata-icons.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()
  const render$ = async (path: string) => cheerio.load(await render(path))

  const headIconUrls = (browser: Browser) =>
    browser.evaluate(() =>
      Array.from(
        document.querySelectorAll('head link[rel="icon"]'),
        (el) => (el.getAttribute('href') ?? '').split('?')[0]
      )
    )

  // Pick last 2 icons
  // In non-headless mode, the icons are deduped;
  // In headless mode, the icons are not deduped
  const lastHeadIconUrls = async (browser: Browser) => {
    const iconUrls = await headIconUrls(browser)
    return iconUrls.length === 4 ? iconUrls.slice(2) : iconUrls
  }

  test('should only have 1 favicon link in root page', async () => {
    const $ = await render$('/')
    expect($('link[href^="/favicon.ico"]').length).toBe(1)
  })

  test('should only have 1 favicon link in nested page', async () => {
    const $ = await render$('/nested')
    expect($('link[href^="/favicon.ico"]').length).toBe(1)
  })

  test('should render custom icons along with favicon in root page', async () => {
    const $ = await render$('/')
    expect($('link[rel="shortcut icon"]').attr('href')).toBe('/shortcut-icon.png')
  })

  test('should render custom icons along with favicon in nested page', async () => {
    const $ = await render$('/nested')
    expect($('link[rel="shortcut icon"]').attr('href')).toBe('/shortcut-icon-nested.png')
  })

  test('should re-insert the body icons into the head', async ({ browser }) => {
    await openPage(browser, next, '/custom-icon')

    await expect
      .poll(
        () =>
          browser.evaluate(() => ({
            iconsInBody: document.querySelectorAll('body link[rel="icon"]').length,
            iconsInHead: document.querySelectorAll('head link[rel="icon"]').length,
          })),
        { timeout: 3000 }
      )
      // moved to head
      // re-inserted favicon.ico + /heart.png
      .toEqual({ iconsInBody: 0, iconsInHead: 2 })
  })

  test('should not contain icon insertion script when metadata is rendered in head', async () => {
    const suspendedHtml = await render('/custom-icon')
    expect(suspendedHtml).toContain(iconInsertionScript)
  })

  test('should not contain icon replacement mark in html or after hydration', async ({
    browser,
  }) => {
    const html = await render('/custom-icon')
    expect(html).not.toContain('<meta name="«nxt-icon»">')
    expect(html).not.toContain('«nxt-icon»')

    await openPage(browser, next, '/custom-icon')
    // none of them has [name="«nxt-icon»"]
    const names = await browser.evaluate(() =>
      Array.from(document.querySelectorAll('meta'), (el) => el.getAttribute('name') ?? '')
    )
    expect(names).not.toContain('«nxt-icon»')
  })

  test('should re-insert the apple icons into the head after navigation', async ({ browser }) => {
    await openPage(browser, next, '/custom-icon')
    await browser.locator('#custom-icon-sub-link').click()

    await expect(browser).toHaveURL(/\/custom-icon\/sub$/, { timeout: 3000 })

    await expect
      .poll(() => lastHeadIconUrls(browser), { timeout: 3000 })
      .toEqual(['/favicon.ico', '/star.png'])

    // navigate back
    await browser.locator('#custom-icon-link').click()
    await expect(browser).toHaveURL(/\/custom-icon$/, { timeout: 3000 })

    await expect
      .poll(() => lastHeadIconUrls(browser), { timeout: 3000 })
      .toEqual(['/favicon.ico', '/heart.png'])
  })

  test('should re-insert the icons into head when icons are inserted in body during initial chunk', async ({
    browser,
  }) => {
    const $ = await render$('/custom-icon/delay-icons')
    expect($('meta[name="«nxt-icon»"]').length).toBe(0)

    // body will contain the icons and the script to insert them into head
    const body = $('body')
    const icons = body.find('link[rel="icon"]')
    expect(icons.length).toBe(2)
    expect(icons.toArray().map((el) => $(el).attr('href'))).toContain('/heart.png')

    const bodyHtml = body.html()
    expect(bodyHtml).toContain(iconInsertionScript)

    // icons should be inserted into head after hydration
    await openPage(browser, next, '/custom-icon/delay-icons')
    await expect
      .poll(() => headIconUrls(browser), { timeout: 3000 })
      .toEqual(['/favicon.ico', '/heart.png'])
  })
})
