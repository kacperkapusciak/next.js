// Ported from test/e2e/app-dir/dynamic-params-request-modes/dynamic-params-request-modes.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('dynamicParams: false request modes', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/dynamic-params-request-modes/dynamic-params-request-modes.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test.each(['document', 'head', 'navigation', 'prefetch', 'bot'])(
    'admits only generated paths for a %s request',
    async (kind) => {
      const headers: Record<string, string> = {}
      if (kind === 'navigation' || kind === 'prefetch') headers.RSC = '1'
      if (kind === 'prefetch') headers['Next-Router-Prefetch'] = '1'
      if (kind === 'bot') headers['user-agent'] = 'Googlebot'
      const options = { headers, method: kind === 'head' ? 'HEAD' : 'GET' }

      const known = await fetch(next.url + '/products/known', options)
      expect(known.status).toBe(200)
      const unlisted = await fetch(next.url + '/products/unlisted', options)
      expect(unlisted.status).toBe(404)
      if (kind === 'head') {
        expect(await known.text()).toBe('')
        expect(await unlisted.text()).toBe('')
      }
    }
  )

  test('checks the rewritten destination against the generated paths', async () => {
    const known = await fetch(next.url + '/alias/known')
    expect(known.status).toBe(200)
    expect(
      cheerio
        .load(await known.text())('#slug')
        .text()
    ).toBe('known')
    expect((await fetch(next.url + '/alias/unlisted')).status).toBe(404)
  })

  test('can try a less specific route after rejecting a closed matcher', async () => {
    const known = await fetch(next.url + '/overlap/known')
    expect(known.status).toBe(200)
    expect(
      cheerio
        .load(await known.text())('#specific')
        .text()
    ).toBe('Specific route')

    const unlisted = await fetch(next.url + '/overlap/unlisted')
    expect(unlisted.status).toBe(200)
    expect(
      cheerio
        .load(await unlisted.text())('#catch-all')
        .text()
    ).toBe('unlisted')
  })

  async function enableDraftMode() {
    const response = await fetch(next.url + '/draft')
    expect(response.status).toBe(204)
    const cookie = response.headers.get('set-cookie')!.split(';')[0]
    expect(cookie).toMatch(/^__prerender_bypass=/)
    return cookie
  }

  // This test covers Draft Mode only with the adapter on deploy. The legacy
  // builder still requires both preview cookies for unlisted closed paths.
  test(
    'previews an unlisted path without admitting it for ordinary requests',
    { skip: forceGate('!deploy || adapter') },
    async () => {
      expect((await fetch(next.url + '/products/unpublished')).status).toBe(404)
      const cookie = await enableDraftMode()
      const draft = await fetch(next.url + '/products/unpublished', {
        headers: { cookie },
      })
      expect(draft.status).toBe(200)
      expect(draft.headers.get('cache-control')).toContain('no-store')
      const $ = cheerio.load(await draft.text())
      expect($('#slug').text()).toBe('unpublished')
      expect($('#draft').text()).toBe('draft')
      expect((await fetch(next.url + '/products/unpublished')).status).toBe(404)
    }
  )

  // Dev deliberately does not reuse the Full Route Cache.
  test(
    'does not read or replace the public cache when previewing a known path',
    { skip: forceGate('prod') },
    async () => {
      const before = await render$('/products/known')
      const generation = before('#generation').text()
      expect(generation).not.toBe('')
      const cookie = await enableDraftMode()
      const draft = await fetch(next.url + '/products/known', { headers: { cookie } })
      expect(draft.status).toBe(200)
      const $ = cheerio.load(await draft.text())
      expect($('#draft').text()).toBe('draft')
      expect($('#generation').text()).not.toBe(generation)
      const after = await render$('/products/known')
      expect(after('#generation').text()).toBe(generation)
      expect(after('#draft').text()).toBe('published')
    }
  )

  test('runs a Server Action and revalidates the currently rendered closed path', async ({
    browser,
  }) => {
    await openPage(browser, next, '/products/known')
    const generation = await browser.locator('#generation').first().textContent()
    await browser.locator('#call-action').first().click()
    await browser.locator('#action-result').first().waitFor({ timeout: 5_000 })
    await expect(async () => {
      await expect(browser.locator('#action-result').first()).toHaveText('action completed')
      expect(await browser.locator('#generation').first().textContent()).not.toBe(generation)
    }).toPass({ timeout: 3_000 })
    await expect(browser.locator('#slug').first()).toHaveText('known')
  })

  test('forwards a retained Server Action to its closed route after navigating away', async ({
    browser,
  }) => {
    await openPage(browser, next, '/products/forwarded')
    await browser.locator('#action-ready').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#action-ready').first()).toHaveText('ready', { timeout: 3_000 })
    await browser.locator('#navigate-home').first().click()
    await browser.locator('#home').first().waitFor({ timeout: 10_000 })
    await browser.locator('#call-retained-action').first().click()
    await browser.locator('#action-result').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#action-result').first()).toHaveText('action completed', {
      timeout: 3_000,
    })
    expect(await browser.evaluate("!!document.querySelector('#home')")).toBe(true)
    expect(await browser.evaluate("!!document.querySelector('#product')")).toBe(false)
  })
})
