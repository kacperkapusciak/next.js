import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import type { NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { waitForElement } from '../browser-wrapper.util.ts'
import { readText, render$ } from '../element-reads.util.ts'

export function testShouldRedirect(next: NextApp, expectations: [string, string][]) {
  test.each(expectations)('%s should redirect to %s', async (route, expectedLocation) => {
    const res = await fetch(next.url + route, { redirect: 'manual' })
    expect(res.status).toBe(308)
    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe(expectedLocation)
  })
}

export function testShouldResolve(next: NextApp, expectations: [string, string, string][]) {
  test.each(expectations)(
    '%s should resolve to %s, with router path %s',
    async (route, expectedPage, expectedRouterPath) => {
      const res = await fetch(next.url + route, { redirect: 'error' })
      expect(res.status).toBe(200)
      const $ = cheerio.load(await res.text())
      expect($('#page-marker').text()).toBe(expectedPage)
      expect($('#router-pathname').text()).toBe(expectedRouterPath)
    }
  )

  test.each(expectations)(
    '%s should client side render %s, with router path %s',
    async (route, expectedPage, expectedRouterPath, { browser }) => {
      await openPage(browser, next, route)

      await waitForElement(browser, '#hydration-marker', { state: 'attached' })
      const text = await readText(browser, '#page-marker')
      expect(text).toBe(expectedPage)
      const routerPathname = await readText(browser, '#router-pathname')
      expect(routerPathname).toBe(expectedRouterPath)
    }
  )
}

export function testExternalLinkShouldRewriteTo(next: NextApp, expectations: [string, string][]) {
  test.each(expectations)('%s should have href %s', async (linkPage, expectedHref) => {
    const $ = await render$(next, linkPage)
    expect($('#link').attr('href')).toBe(expectedHref)
  })
}

export function testLinkShouldRewriteTo(next: NextApp, expectations: [string, string][]) {
  test.each(expectations)('%s should have href %s', async (linkPage, expectedHref) => {
    const $ = await render$(next, linkPage)
    expect($('#link').attr('href')).toBe(expectedHref)
  })

  test.each(expectations)(
    '%s should navigate to %s',
    async (linkPage, expectedHref, { browser }) => {
      await openPage(browser, next, linkPage)
      await browser.locator('#link').click()

      await waitForElement(browser, '#hydration-marker', { state: 'attached' })
      const url = new URL(await browser.evaluate<string>('window.location.href'))
      const pathname = url.href.slice(url.origin.length)
      expect(pathname).toBe(expectedHref)
    }
  )

  test.each(expectations)(
    '%s should push route to %s',
    async (linkPage, expectedHref, { browser }) => {
      await openPage(browser, next, linkPage)
      await browser.locator('#route-pusher').click()

      await waitForElement(browser, '#hydration-marker', { state: 'attached' })
      const url = new URL(await browser.evaluate<string>('window.location.href'))
      const pathname = url.href.slice(url.origin.length)
      expect(pathname).toBe(expectedHref)
    }
  )
}
