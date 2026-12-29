// Ported from test/e2e/i18n-support-catchall/i18n-support-catchall.test.ts
import fs from 'node:fs'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('i18n Support Root Catch-all', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-support-catchall/i18n-support-catchall.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  const locales = ['en-US', 'nl-NL', 'nl-BE', 'nl', 'fr-BE', 'fr', 'en']

  test('should load the index route correctly SSR', async () => {
    const res = await fetch(next.url + '/', { redirect: 'manual' })
    expect(res.status).toBe(200)

    const $ = await render$('/')

    expect($('#router-locale').text()).toBe('en-US')
    expect($('#router-default-locale').text()).toBe('en-US')
    expect($('#router-pathname').text()).toBe('/[[...slug]]')
    expect($('#router-as-path').text()).toBe('/')
    expect(JSON.parse($('#props').text())).toEqual({
      params: {},
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
    expect(JSON.parse($('#router-locales').text())).toEqual(locales)
  })

  test('should load the index route correctly CSR', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#router-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-default-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-pathname')).toHaveText('/[[...slug]]')
    await expect(browser.locator('#router-as-path')).toHaveText('/')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: {},
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
  })

  test(
    'omits the optional catch-all in a non-prerendered locale data request',
    { skip: forceGate('!dev') },
    async () => {
      const res = await fetch(
        next.url + `/_next/data/${await next.get<string>('buildId')}/nl-NL.json`
      )
      expect(res.status).toBe(200)
      expect((await res.json()).pageProps.params).toEqual({})
    }
  )

  test('should navigate to other locale index and back', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#to-locale-index').click()

    await expect(async () => {
      expect(await browser.evaluate('window.location.pathname')).toBe('/nl-NL')
    }).toPass({ timeout: 3_000 })

    await expect(browser.locator('#router-locale')).toHaveText('nl-NL')
    await expect(browser.locator('#router-default-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-pathname')).toHaveText('/[[...slug]]')
    await expect(browser.locator('#router-as-path')).toHaveText('/')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: {},
      locale: 'nl-NL',
      locales,
      defaultLocale: 'en-US',
    })

    await browser.back()

    await browser.locator('#router-locale').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#router-locale')).toHaveText('en-US', { timeout: 3_000 })

    await expect(browser.locator('#router-default-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-pathname')).toHaveText('/[[...slug]]')
    await expect(browser.locator('#router-as-path')).toHaveText('/')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: {},
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
  })

  test('should navigate to other locale page and back', async ({ browser }) => {
    await openPage(browser, next, '/')

    await browser.locator('#to-locale-another').click()

    await expect(async () => {
      expect(await browser.evaluate('window.location.pathname')).toBe('/nl-NL/another')
    }).toPass({ timeout: 3_000 })

    // The URL can update before the component re-renders with the new locale
    // (observed with webpack production builds). Wait for the render to
    // reflect the new locale before asserting the rest of the router state.
    await browser.locator('#router-locale').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#router-locale')).toHaveText('nl-NL', { timeout: 3_000 })
    await expect(browser.locator('#router-default-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-pathname')).toHaveText('/[[...slug]]')
    await expect(browser.locator('#router-as-path')).toHaveText('/another')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: {
        slug: ['another'],
      },
      locale: 'nl-NL',
      locales,
      defaultLocale: 'en-US',
    })

    await browser.back()

    await browser.locator('#router-locale').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#router-locale')).toHaveText('en-US', { timeout: 3_000 })

    await expect(browser.locator('#router-default-locale')).toHaveText('en-US')
    await expect(browser.locator('#router-pathname')).toHaveText('/[[...slug]]')
    await expect(browser.locator('#router-as-path')).toHaveText('/')
    expect(JSON.parse(await readText(browser, '#router-locales'))).toEqual(locales)
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: {},
      locale: 'en-US',
      locales,
      defaultLocale: 'en-US',
    })
  })

  if (isNextStart) {
    test('should output prerendered index routes correctly', async () => {
      const buildPagesDir = join(next.testDir, '.next/server')
      expect(fs.existsSync(join(buildPagesDir, 'pages/en-US.html'))).toBe(true)
      expect(fs.existsSync(join(buildPagesDir, 'pages/en-US.json'))).toBe(true)
      expect(fs.existsSync(join(buildPagesDir, 'pages/fr.html'))).toBe(true)
      expect(fs.existsSync(join(buildPagesDir, 'pages/fr.json'))).toBe(true)
    })

    test('should preload data correctly', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.evaluate(`(function() {
        document.querySelector('#to-def-locale-index').scrollIntoView()
        document.querySelector('#to-def-locale-another').scrollIntoView()
        document.querySelector('#to-locale-index').scrollIntoView()
        document.querySelector('#to-locale-another').scrollIntoView()
        document.querySelector('#to-fr-locale-another').scrollIntoView()
        document.querySelector('#to-fr-locale-index').scrollIntoView()
      })()`)

      await expect(async () => {
        const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
        hrefs.sort()

        expect(
          hrefs.map((href) => new URL(href).pathname.replace(/^\/_next\/data\/[^/]+/, ''))
        ).toEqual([
          '/en-US.json',
          '/en-US/another.json',
          '/fr.json',
          '/fr/another.json',
          '/nl-NL.json',
          '/nl-NL/another.json',
        ])
      }).toPass({ timeout: 3_000 })
    })
  }
})
