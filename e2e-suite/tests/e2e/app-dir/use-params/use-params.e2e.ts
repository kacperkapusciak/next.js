// Ported from test/e2e/app-dir/use-params/use-params.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('use-params', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/use-params/use-params.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should work for single dynamic param', async () => {
    const $ = await render$('/a/b')
    expect($('#param-id').text()).toBe('a')
  })
  test('should work for nested dynamic params', async () => {
    const $ = await render$('/a/b')
    expect($('#param-id').text()).toBe('a')
    expect($('#param-id2').text()).toBe('b')
  })

  test('should work for catch all params', async () => {
    const $ = await render$('/a/b/c/d/e/f/g')
    expect($('#params').text()).toBe('["a","b","c","d","e","f","g"]')
  })

  test('should work for single dynamic param client navigating', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-a').click()
    await expect(browser.locator('#param-id')).toHaveText('a', { timeout: 10_000 })
  })

  test('should work for nested dynamic params client navigating', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-a-b').click()
    await browser.locator('#param-id').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#param-id')).toHaveText('a')
    await expect(browser.locator('#param-id2')).toHaveText('b')
  })

  test('should work on pages router', async ({ browser }) => {
    await openPage(browser, next, '/pages-dir/foobar')
    await expect(browser.locator('#params')).toHaveText('"foobar"')
  })

  test("shouldn't rerender host component when prefetching", async ({ browser }) => {
    await openPage(browser, next, '/rerenders/foobar')
    const initialRandom = await browser.locator('#random').textContent()
    await browser.locator('a').first().hover()
    const newRandom = await browser.locator('#random').textContent()
    expect(initialRandom).toBe(newRandom)
  })
})
