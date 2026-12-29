// Ported from test/e2e/app-dir/cached-navigations-cache-warming/cached-navigations-cache-warming.test.ts
import { randomUUID } from 'node:crypto'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const { UNEXPECTED_CACHE_MISS_MESSAGE } = await loadRepoHelper<
  typeof import('../../../../../packages/next/dist/server/use-cache/use-cache-errors.js')
>('packages/next/dist/server/use-cache/use-cache-errors.js')

/** `elementByCss(selector).text()`: waits for the element to be visible, then reads once. */
async function visibleText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

test.describe('cached-navigations-cache-warming', { skip: forceGate('prod') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/cached-navigations-cache-warming/cached-navigations-cache-warming.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // This assertion needs next start and its local server logs.
  test(
    'does not report cache misses for children deferred by a large render',
    { skip: forceGate('start') },
    async () => {
      const cacheKey = `server-render-${randomUUID()}`
      const outputIndex = (await next.get<string>('cliOutput')).length

      const $ = cheerio.load(await (await fetch(`${next.url}/?cacheKey=${cacheKey}`)).text())
      expect($('#content').text()).toBe(`${cacheKey}:content`)
      expect($('#dynamic-content').text()).toBe(`${cacheKey}:dynamic`)

      expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toContain(
        UNEXPECTED_CACHE_MISS_MESSAGE
      )
    }
  )

  test('caches outlined elements but not content behind dynamic I/O', async ({ browser }) => {
    const cacheKey = `client-navigation-${randomUUID()}`
    let page: LivePage | undefined
    await openPage(browser, next, `/?cacheKey=${cacheKey}`, {
      beforePageLoad(browserPage) {
        page = browserPage
      },
    })
    if (!page) {
      throw new Error('The browser page was not initialized')
    }
    expect(await visibleText(browser, '#content:visible')).toBe(`${cacheKey}:content`)
    expect(await visibleText(browser, '#dynamic-content:visible')).toBe(`${cacheKey}:dynamic`)

    await browser.locator(`a[href="/hub?cacheKey=${cacheKey}"]:visible`).first().click()
    expect(await visibleText(browser, 'h1:visible')).toBe('Hub')
    const homeLink = browser.locator(`a[href="/?cacheKey=${cacheKey}"]:visible`).first()
    await homeLink.waitFor({ timeout: 5_000 })

    const act = createRouterAct(page)
    await act(async () => {
      await act(() => homeLink.click(), {
        includes: 'dynamic-content',
        block: true,
      })

      expect(await browser.locator('#content:visible').first().isVisible()).toBe(true)
      expect(await visibleText(browser, '#content:visible')).toBe(`${cacheKey}:content`)
      expect(await visibleText(browser, '#dynamic-fallback:visible')).toBe('Loading dynamic...')
      expect(await browser.locator('#dynamic-content:visible').count()).toBe(0)
    })

    expect(await visibleText(browser, '#dynamic-content:visible')).toBe(`${cacheKey}:dynamic`)
  })
})
