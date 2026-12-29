// Ported from test/e2e/routing-server/router/app-i18n-contract/app-i18n-contract.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// internationalization.mdx#routing-overview: Proxy selects the locale and
// app/[lang] forwards it to the layout and page. Negotiation is fixture logic.
test.describe('documented App locale routing pattern', () => {
  const next = createNextApp({
    source: 'test/e2e/routing-server/router/app-i18n-contract/app-i18n-contract.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  for (const [language, locale] of [
    ['nl-NL,nl;q=0.9,en-US;q=0.8', 'nl-NL'],
    ['nl,en;q=0.5', 'nl'],
    ['fr-FR,fr;q=0.9', 'en-US'],
  ]) {
    test(`redirects an unprefixed path to ${locale} while retaining the query`, async () => {
      const response = await fetch(next.url + '/products?tag=one&tag=two', {
        headers: { 'accept-language': language },
        redirect: 'manual',
      })
      expect(response.status).toBe(307)
      const location = new URL(response.headers.get('location')!, next.url)
      expect(location.pathname).toBe(`/${locale}/products`)
      expect(location.searchParams.getAll('tag')).toEqual(['one', 'two'])
      const $ = await render$(location.pathname + location.search)
      expect($('html').attr('lang')).toBe(locale)
      expect($('#layout-language').text()).toBe(locale)
      expect($('#page-language').text()).toBe(locale)
      expect(JSON.parse($('#query').text())).toEqual({ tag: ['one', 'two'] })
    })
  }

  test('does not redirect an already localized URL for another Accept-Language', async () => {
    const response = await fetch(next.url + '/nl/products', {
      headers: { 'accept-language': 'en-US' },
      redirect: 'manual',
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    const $ = await render$('/nl/products')
    expect($('#layout-language').text()).toBe('nl')
    expect($('#page-language').text()).toBe('nl')
  })

  test('retains the locale and shared layout during client navigation and refresh', async ({
    browser,
  }) => {
    const layoutLanguage = browser.locator('#layout-language')
    const detailLanguage = browser.locator('#detail-language')

    await openPage(browser, next, '/nl-NL/products')
    await expect(layoutLanguage).toHaveText('nl-NL')
    await browser.evaluate('window.__routingLocaleMarker = "retained"')
    await browser.locator('#details').click()
    await detailLanguage.waitFor({ timeout: 5_000 })
    await expect(async () => {
      expect(await detailLanguage.textContent()).toBe('nl-NL')
      expect(await layoutLanguage.textContent()).toBe('nl-NL')
    }).toPass({ timeout: 3_000 })
    expect(new URL(await browser.url()).pathname).toBe('/nl-NL/products/details')
    expect(await browser.evaluate('window.__routingLocaleMarker')).toBe('retained')
    await browser.reload()
    await expect(detailLanguage).toHaveText('nl-NL')
    await expect(layoutLanguage).toHaveText('nl-NL')
  })
})
