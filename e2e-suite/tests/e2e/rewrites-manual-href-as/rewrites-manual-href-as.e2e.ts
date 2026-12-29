// Ported from test/e2e/rewrites-manual-href-as/rewrites-manual-href-as.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const text = (browser: Browser, selector: string) => browser.locator(selector).textContent()

const query = async (browser: Browser) => JSON.parse((await text(browser, '#query'))!)

const hasModal = (browser: Browser) => browser.evaluate(() => !!document.querySelector('#modal'))

const pathname = (browser: Browser) => browser.evaluate<string>('window.location.pathname')

const expectNoReload = async (browser: Browser) =>
  expect(await browser.evaluate('window.beforeNav')).toBe(1)

async function clickAndWaitFor(browser: Browser, link: string, selector: string) {
  await browser.locator(link).click()
  await browser.locator(selector).waitFor({ timeout: 10_000 })
}

async function backTo(browser: Browser, selector: string) {
  await browser.back()
  await browser.locator(selector).waitFor({ timeout: 10_000 })
}

test.describe('rewrites manual href/as', () => {
  const next = createNextApp({
    source: 'test/e2e/rewrites-manual-href-as/rewrites-manual-href-as.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should allow manual href/as on index page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#index')).toHaveText('index page')
    expect(await hasModal(browser)).toBeFalsy()
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-modal').click()

    await expect(async () => {
      expect(await text(browser, '#index')).toBe('index page')
      expect(await hasModal(browser)).toBeTruthy()
      expect(await query(browser)).toEqual({ imageId: '123' })
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await clickAndWaitFor(browser, '#to-preview', '#preview')

    await expect(async () => {
      expect(await text(browser, '#preview')).toBe('preview page')
      expect(await query(browser)).toEqual({ slug: '123' })
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#index')

    await clickAndWaitFor(browser, '#to-another', '#another')

    await expect(async () => {
      expect(await text(browser, '#another')).toBe('another page')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#index')

    await clickAndWaitFor(browser, '#to-rewrite-me', '#another')

    await expect(async () => {
      expect(await text(browser, '#another')).toBe('another page')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#index')

    await browser.locator('#to-index-as-rewrite').click()

    await expect(async () => {
      expect(await pathname(browser)).toBe('/rewrite-me')
      expect(await text(browser, '#index')).toBe('index page')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)
  })

  test('should allow manual href/as on dynamic page', async ({ browser }) => {
    await openPage(browser, next, '/preview/123')

    await expect(browser.locator('#preview')).toHaveText('preview page')
    await browser.evaluate('window.beforeNav = 1')

    await clickAndWaitFor(browser, '#to-modal', '#index')

    await expect(async () => {
      expect(await text(browser, '#index')).toBe('index page')
      expect(await hasModal(browser)).toBeTruthy()
      expect(await query(browser)).toEqual({ imageId: '123' })
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await clickAndWaitFor(browser, '#to-preview', '#preview')

    await expect(async () => {
      expect(await text(browser, '#preview')).toBe('preview page')
      expect(await query(browser)).toEqual({ slug: '123' })
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await browser.locator('#to-preview').click()

    await expect(browser.locator('#preview')).toHaveText('preview page')
    await expectNoReload(browser)
    await expect
      .poll(
        async () => {
          const html = await browser.evaluate<string>('document.querySelector("#query").innerHTML')
          return JSON.parse(html).slug
        },
        { timeout: 3000 }
      )
      .toBe('321')

    await clickAndWaitFor(browser, '#to-another', '#another')

    await expect(async () => {
      expect(await text(browser, '#another')).toBe('another page')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#preview')
    await clickAndWaitFor(browser, '#to-rewrite-me', '#another')

    await expect(async () => {
      expect(await text(browser, '#another')).toBe('another page')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#preview')

    await browser.locator('#to-preview-as-rewrite').click()

    await expect(async () => {
      expect(await pathname(browser)).toBe('/rewrite-me')
      expect(await text(browser, '#preview')).toBe('preview page')
      expect(await query(browser)).toEqual({ slug: '321' })
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)

    await backTo(browser, '#preview')

    await clickAndWaitFor(browser, '#to-news-as-blog', '#news')

    await expect(async () => {
      expect(await text(browser, '#news')).toBe('news page')
      expect(await text(browser, '#asPath')).toBe('/blog')
      expect(await query(browser)).toEqual({})
    }).toPass({ timeout: 3000 })
    await expectNoReload(browser)
  })
})
