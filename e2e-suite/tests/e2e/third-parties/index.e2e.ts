// Ported from test/e2e/third-parties/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// Serve a stub for Google's tag scripts instead of hitting googletagmanager.com.
// These tests cover what @next/third-parties renders and pushes to the
// dataLayer, not Google's CDN. Google's response for the fake IDs used here
// has flipped between a 200 script and a 404 HTML page, and Chrome blocks the
// 404 page (net::ERR_BLOCKED_BY_ORB), so the real script never runs.
// The stub registers the container the same way the real script does, so
// waiting for `window.google_tag_manager[id]` still proves the script loaded.
async function stubGoogleTagScripts(browser: Browser) {
  await browser.route(/^https:\/\/www\.googletagmanager\.com\//, async (route) => {
    const id = new URL(route.request.url).searchParams.get('id')
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `window.google_tag_manager = window.google_tag_manager || {}; window.google_tag_manager[${JSON.stringify(
        id
      )}] = {};`,
    })
  })
}

// gtag() pushes `arguments` objects and a Date, which `evaluate` refuses to return.
const readGtagCalls = (browser: Browser) =>
  browser.evaluate('JSON.parse(JSON.stringify(window.dataLayer))')

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('@next/third-parties basic usage', () => {
  const next = createNextApp({
    source: 'test/e2e/third-parties/index.test.ts',
    setup: {
      dependencies: {
        '@next/third-parties': 'workspace:*',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('renders YoutubeEmbed', async () => {
    const $ = await render$('/youtube-embed')

    const baseContainer = $('[data-ntpc="YouTubeEmbed"]')
    const youtubeContainer = $('lite-youtube')
    expect(baseContainer.length).toBe(1)
    expect(youtubeContainer.length).toBe(1)
  })

  test('renders GoogleMapsEmbed', async () => {
    const $ = await render$('/google-maps-embed')

    const baseContainer = $('[data-ntpc="GoogleMapsEmbed"]')
    const mapContainer = $('[src^="https://www.google.com/maps/embed/v1/place?key=XYZ"]')
    expect(baseContainer.length).toBe(1)
    expect(mapContainer.length).toBe(1)
  })

  test('renders GTM', async ({ browser }) => {
    await stubGoogleTagScripts(browser)
    await openPage(browser, next, '/gtm')

    await browser
      .locator('script#_next-gtm')
      .first()
      .waitFor({ state: 'attached', timeout: 10_000 })
    await expect
      .poll(() => browser.evaluate('!!window.google_tag_manager?.["GTM-XYZ"]'), {
        timeout: 3_000,
      })
      .toBe(true)

    expect(await browser.locator('#_next-gtm-init').count()).toBe(1)

    expect(
      await browser.locator('[src^="https://www.googletagmanager.com/gtm.js?id=GTM-XYZ"]').count()
    ).toBe(1)

    const dataLayer = await browser.evaluate('window.dataLayer')
    expect(dataLayer).toContain(
      expect.objectContaining({
        event: 'gtm.js',
        'gtm.start': expect.any(Number),
      })
    )

    await browser.locator('#gtm-send').click()

    const dataLayer2 = await browser.evaluate('window.dataLayer')
    expect(dataLayer2).toContain(expect.objectContaining({ event: 'buttonClicked', value: 'xyz' }))
  })

  test('renders GA', async ({ browser }) => {
    await stubGoogleTagScripts(browser)
    await openPage(browser, next, '/ga')

    await browser.locator('script#_next-ga').first().waitFor({ state: 'attached', timeout: 10_000 })
    await expect
      .poll(() => browser.evaluate('!!window.google_tag_manager?.["GA-XYZ"]'), {
        timeout: 3_000,
      })
      .toBe(true)

    expect(await browser.locator('#_next-ga-init').count()).toBe(1)

    expect(
      await browser.locator('[src^="https://www.googletagmanager.com/gtag/js?id=GA-XYZ"]').count()
    ).toBe(1)
    const dataLayer = await readGtagCalls(browser)
    expect(dataLayer).toContain(expect.objectContaining({ 0: 'js' }))
    expect(dataLayer).toContain(expect.objectContaining({ 0: 'config', 1: 'GA-XYZ' }))

    await browser.locator('#ga-send').click()

    const dataLayer2 = await readGtagCalls(browser)
    expect(dataLayer2).toContain(
      expect.objectContaining({
        0: expect.objectContaining({ event: 'buttonClicked', value: 'xyz' }),
      })
    )
  })
})
