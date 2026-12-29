// Ported from test/e2e/app-dir/app-client-cache/test-utils.ts
import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import type { NextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

// These replace `Date` in the page, so they are used as they are.
const { browserConfigWithFixedTime, fastForwardTo, getPathname } = await loadRepoHelper<{
  browserConfigWithFixedTime: { beforePageLoad(page: LivePage): void }
  fastForwardTo: (ms: number) => void
  getPathname: (url: string) => string
}>('test/e2e/app-dir/app-client-cache/test-utils.ts')

export { browserConfigWithFixedTime, getPathname }

export async function fastForward(browser: Browser, ms: number) {
  await overlayBrowser(browser).eval(fastForwardTo, ms)
}

export async function waitForElement(browser: Browser, selector: string, timeout = 10_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return element
}

export async function click(browser: Browser, selector: string) {
  const element = await waitForElement(browser, selector, 5_000)
  await element.click()
}

export async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = await waitForElement(browser, selector, timeout)
  return element.textContent()
}

export async function clickAndRead(browser: Browser, link: string, target: string) {
  await click(browser, link)
  return readText(browser, target, 10_000)
}

export function hasElement(browser: Browser, selector: string) {
  return browser.evaluate((target: string) => !!document.querySelector(target), selector)
}

export async function expectFullPagePrefetch(browser: Browser, next: NextApp) {
  let page!: LivePage
  await openPage(browser, next, '/prefetch', {
    beforePageLoad(p) {
      page = p
    },
  })
  const act = createRouterAct(page)

  // The home page prefetches two URLs with the same pathname. Reveal just
  // the link we're testing and wait for its page data before navigating.
  await act(
    async () => {
      await click(browser, '#show-link')
    },
    { includes: 'random-number' }
  )

  // The destination may prefetch its back link to /. Only a new request
  // for /0 would mean the prefetched page wasn't reused.
  const requests: string[] = []
  page.on('request', (request) => requests.push(getPathname(request.url())))
  await click(browser, '[href="/0?timeout=0"]')
  await waitForElement(browser, '#random-number')
  expect(requests).not.toContain('/0')
}

export async function createRequestsListener(browser: Browser) {
  // wait for network idle
  await waitForIdleNetwork()

  let requests: Array<[url: string, didPartialPrefetch: boolean]> = []

  livePage().on('request', (req) => {
    requests.push([req.url(), !!req.headers()['next-router-prefetch']])
  })

  await browser.reload()

  return {
    getRequests: () => requests,
    clearRequests: () => {
      requests = []
    },
  }
}
