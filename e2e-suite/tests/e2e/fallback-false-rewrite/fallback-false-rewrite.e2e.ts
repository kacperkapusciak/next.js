// Ported from test/e2e/fallback-false-rewrite/fallback-false-rewrite.test.ts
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

test.describe('fallback: false rewrite', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/fallback-false-rewrite/fallback-false-rewrite.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should rewrite correctly for path at same level as fallback: false SSR', async () => {
    const res = await fetch(next.url + '/hello', { redirect: 'manual' })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#another').text()).toBe('another')
    expect(JSON.parse($('#query').text())).toEqual({
      path: ['hello'],
    })
  })

  test('should rewrite correctly for path above fallback: false SSR', async () => {
    const res = await fetch(next.url + '/hello/world', { redirect: 'manual' })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#another').text()).toBe('another')
    expect(JSON.parse($('#query').text())).toEqual({
      path: ['hello', 'world'],
    })
  })

  test('should rewrite correctly for path at same level as fallback: false client', async ({
    browser,
  }) => {
    await openPage(browser, next, '/hello')

    await expect(browser.locator('#another')).toHaveText('another')
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      path: ['hello'],
    })
  })

  test('should rewrite correctly for path above fallback: false client', async ({ browser }) => {
    await openPage(browser, next, '/hello/world')

    await expect(browser.locator('#another')).toHaveText('another')
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      path: ['hello', 'world'],
    })
  })

  test('should not rewrite for path from fallback: false SSR', async () => {
    const res = await fetch(next.url + '/first', { redirect: 'manual' })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#slug').text()).toContain('hello')
    expect(JSON.parse($('#query').text())).toEqual({
      slug: 'first',
    })
  })

  test('should not rewrite for path from fallback: false client', async ({ browser }) => {
    await openPage(browser, next, '/second')

    expect(await readText(browser, '#slug')).toContain('hello')
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      slug: 'second',
    })
  })

  test('should behave properly when accessing the dynamic param directly', async () => {
    const res = await fetch(next.url + '/[slug]', { redirect: 'manual' })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect($('#another').text()).toBe('another')
    expect(JSON.parse($('#query').text())).toEqual({
      path: ['[slug]'],
    })
  })
})
