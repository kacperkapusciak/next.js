// Ported from test/e2e/new-link-behavior/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

async function matchLogs(browser: Browser, includes: string) {
  const logs = await browserLogs(browser)
  return logs.some((log) => log.message.includes(includes))
}

test.describe('New Link Behavior', () => {
  const next = createNextApp({
    source: 'test/e2e/new-link-behavior/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'next.config.js': fileRef('app/next.config.js'),
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render link with <a>', async () => {
    const html = await (await fetch(next.url + '/')).text()
    const $ = cheerio.load(html)
    const $a = $('a')
    expect($a.text()).toBe('About')
    expect($a.attr('href')).toBe('/about')
  })

  test('should navigate to /about', async ({ browser }) => {
    await openPage(browser, next, `/`)
    await browser.locator('a').first().click()
    await browser.locator('#about-page').waitFor({ timeout: 10_000 })
    await expect(browser.locator('h1').first()).toHaveText('About Page')
  })

  test('should handle onclick', async ({ browser }) => {
    await openPage(browser, next, `/onclick`, { recordLogs: true })
    await browser.locator('a').first().click()
    await browser.locator('h1').first().waitFor({ timeout: 10_000 })
    await expect(browser.locator('h1').first()).toHaveText('Home Page')

    expect(await matchLogs(browser, 'link to home clicked')).toBe(true)
  })

  test('should handle preventdefault', async ({ browser }) => {
    await openPage(browser, next, `/onclick-prevent-default`, { recordLogs: true })
    await browser.locator('a').first().click()
    await expect(browser.locator('h1').first()).toHaveText('Onclick prevent default')

    expect(await matchLogs(browser, 'link to home clicked but prevented')).toBe(true)
  })

  test('should render link with id', async () => {
    const html = await (await fetch(next.url + '/id-pass-through')).text()
    const $ = cheerio.load(html)
    const $a = $('a')
    expect($a.attr('id')).toBe('home-link')
  })

  test('should render link with classname', async () => {
    const html = await (await fetch(next.url + '/classname-pass-through')).text()
    const $ = cheerio.load(html)
    const $a = $('a')
    expect($a.attr('class')).toBe('home-link')
  })

  test('should render link with multiple children', async () => {
    const html = await (await fetch(next.url + '/multiple-children')).text()
    const $ = cheerio.load(html)
    const $a = $('a')
    expect($a.text()).toBe('About Additional Children')
    expect($a.find('strong').text()).toBe('Additional Children')
  })
})
