import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import escapeRegex from 'escape-string-regexp'
import type { NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import { evaluate, pageHTML } from '../browser-wrapper.util.ts'
import { retry } from '../element-reads.util.ts'

const { fetchViaRawHttp, startStaticServer, stopApp } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

export { startStaticServer, stopApp }

export function runTests({
  next,
  isDev = false,
  isExport = false,
  isPages404 = false,
  getPort,
}: {
  next: NextApp
  isDev?: boolean
  isExport?: boolean
  isPages404?: boolean
  getPort?: () => number
}) {
  let notFoundContent = 'custom error'

  if (isPages404) {
    notFoundContent = 'custom 404'
  }
  if (isExport && isPages404) {
    notFoundContent = 'custom 404'
  }

  const didNotReload = async (browser: Browser) => {
    for (let i = 0; i < 4; i++) {
      await waitFor(500)

      const result = await evaluate(browser, 'window.errorLoad')

      if (result !== true) {
        throw new Error(`did not find window.errorLoad, current url: ${await browser.url()}`)
      }

      if (isDev) break
    }
  }

  // The path is appended to the origin verbatim, to keep the repeated slashes
  // and backslashes under test. `new URL(path, origin)` would read `//google.com`
  // as another host.
  const resolvePort = async () => (getPort ? getPort() : Number(await next.get('appPort')))
  const openBrowser = async (browser: Browser, url: string, port?: number) =>
    openPage(browser, next, url, { baseUrl: `http://localhost:${port ?? (await resolvePort())}` })

  if (!isExport) {
    test('should normalize repeated slashes in redirects correctly', async () => {
      const res = await fetch(`http://localhost:${await resolvePort()}/redirect-forward-slashes`, {
        redirect: 'manual',
      })

      expect(res.status).toBe(307)
      const parsedUrl = new URL(res.headers.get('location')!, res.url)

      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(parsedUrl.pathname).toBe('/test/google.com')
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
      expect(await res.text()).toBe('/test/google.com')

      const res2 = await fetch(`http://localhost:${await resolvePort()}/redirect-back-slashes`, {
        redirect: 'manual',
      })

      expect(res2.status).toBe(307)
      const parsedUrl2 = new URL(res2.headers.get('location')!, res2.url)

      expect(['localhost', '127.0.0.1']).toContain(parsedUrl2.hostname)
      expect(parsedUrl2.pathname).toBe('/test/google.com')
      expect(Object.fromEntries(parsedUrl2.searchParams.entries())).toEqual({})
      expect(await res2.text()).toBe('/test/google.com')
    })
  }

  test('should handle double slashes correctly', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}//google.com`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(308)

      const parsedUrl = new URL(res.headers.get('location')!, res.url)
      expect(parsedUrl.pathname).toBe('/google.com')
      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    }

    await openBrowser(browser, '//google.com', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe(
      isExport ? '//google.com' : '/google.com'
    )
    expect(await browser.evaluate('window.location.search')).toBe('')
    expect(await browser.evaluate('window.location.hash')).toBe('')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle double slashes correctly with query', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}//google.com?h=1`, { redirect: 'manual' })
      expect(res.status).toBe(308)
      const parsedUrl = new URL(res.headers.get('location')!, res.url)
      expect(parsedUrl.pathname).toBe('/google.com')
      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({
        h: '1',
      })
    }

    await openBrowser(browser, '//google.com?h=1', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe(
      isExport ? '//google.com' : '/google.com'
    )
    expect(await browser.evaluate('window.location.search')).toBe('?h=1')
    expect(await browser.evaluate('window.location.hash')).toBe('')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle double slashes correctly with hash', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}//google.com`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(308)
      const parsedUrl = new URL(res.headers.get('location')!, res.url)
      expect(parsedUrl.pathname).toBe('/google.com')
      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
    }

    await openBrowser(browser, '//google.com#hello', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe(
      isExport ? '//google.com' : '/google.com'
    )
    expect(await browser.evaluate('window.location.hash')).toBe('#hello')
    expect(await browser.evaluate('window.location.search')).toBe('')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle double slashes correctly with encoded', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}/%2Fgoogle.com`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(404)
      expect(await res.text()).toContain(notFoundContent)
    }

    await openBrowser(browser, '/%2Fgoogle.com', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe('/%2Fgoogle.com')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle double slashes correctly with encoded and query', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}/%2Fgoogle.com?hello=1`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(404)
      expect(await res.text()).toContain(notFoundContent)
    }

    await openBrowser(browser, '/%2Fgoogle.com?hello=1', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe('/%2Fgoogle.com')
    expect(await browser.evaluate('window.location.search')).toBe('?hello=1')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle double slashes correctly with encoded and hash', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetch(`http://localhost:${port}/%2Fgoogle.com`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(404)
      expect(await res.text()).toContain(notFoundContent)
    }

    await openBrowser(browser, '/%2Fgoogle.com#hello', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe('/%2Fgoogle.com')
    expect(await browser.evaluate('window.location.hash')).toBe('#hello')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle backslashes correctly', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetchViaRawHttp(port, '/\\google.com')
      expect(res.status).toBe(308)
      const parsedUrl = new URL(res.headers.get('location')!, `http://localhost:${port}`)
      expect(parsedUrl.pathname).toBe('/google.com')
      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
      expect(await res.text()).toBe('/google.com')
    }

    await openBrowser(browser, '/\\google.com', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe(
      isExport ? '//google.com' : '/google.com'
    )
    expect(await browser.evaluate('window.location.hash')).toBe('')
    expect(await browser.evaluate('window.location.search')).toBe('')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle mixed backslashes/forward slashes correctly', async ({ browser }) => {
    const port = await resolvePort()
    if (!isExport) {
      const res = await fetchViaRawHttp(port, '/\\/google.com')
      expect(res.status).toBe(308)
      const parsedUrl = new URL(res.headers.get('location')!, `http://localhost:${port}`)
      expect(parsedUrl.pathname).toBe(isExport ? '//google.com' : '/google.com')
      expect(['localhost', '127.0.0.1']).toContain(parsedUrl.hostname)
      expect(Object.fromEntries(parsedUrl.searchParams.entries())).toEqual({})
      expect(await res.text()).toBe('/google.com')
    }

    await openBrowser(browser, '/\\/google.com#hello', port)
    await didNotReload(browser)
    expect(await browser.evaluate('window.location.pathname')).toBe(
      isExport ? '///google.com' : '/google.com'
    )
    expect(await browser.evaluate('window.location.hash')).toBe('#hello')
    expect(await browser.evaluate('window.location.search')).toBe('')
    expect(await pageHTML(browser)).toContain(notFoundContent)
  })

  test('should handle slashes in next/link correctly', async ({ browser }) => {
    const port = await resolvePort()
    await openBrowser(browser, `/invalid${isExport ? '.html' : ''}`, port)
    const invalidHrefs = [
      '//google.com',
      '//google.com?hello=1',
      '//google.com#hello',
      '\\/\\/google.com',
      '\\/\\/google.com?hello=1',
      '\\/\\/google.com#hello',
    ]

    for (const href of invalidHrefs) {
      await retry(async () => {
        const errors = await browser.evaluate(
          'window.caughtErrors.map(err => typeof err !== "string" ? err.message : err).join(", ")'
        )
        expect(errors).toMatch(new RegExp(escapeRegex(`Invalid href '${href}'`)))
      })
    }
  })

  test('should handle slashes in router push correctly', async ({ browser }) => {
    for (const item of [
      {
        page: '/another',
        href: '/another',
        as: '//google.com',
        pathname: '/google.com',
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '//google.com',
        pathname: '/google.com',
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '//google.com?hello=1',
        pathname: '/google.com',
        search: '?hello=1',
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '//google.com#hello',
        pathname: '/google.com',
        hash: '#hello',
      },
    ]) {
      await openBrowser(browser, '/')
      await evaluate(
        browser,
        `window.next.router.push("${item.href}"${item.as ? `, "${item.as}"` : ''})`
      )
      // Pushing to a missing page triggers a hard navigation, so the
      // document may still be the old page (or mid-navigation) here. Wait for
      // the navigation's end state instead of a one-shot read.
      await retry(async () => {
        expect(await browser.evaluate('window.location.pathname')).toBe(item.pathname)
        expect(await browser.evaluate('window.location.search')).toBe(item.search || '')
        expect(await browser.evaluate('window.location.hash')).toBe(item.hash || '')
        expect(await browser.evaluate('window.next?.router?.pathname ?? null')).toBe(item.page)
      })
    }
  })

  test('should have no error from encoded slashes in router push', async ({ browser }) => {
    for (const item of [
      {
        page: '/another',
        href: '/another',
        as: '/%2Fgoogle.com',
        shouldHardNav: false,
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '/%2Fgoogle.com',
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '/%2F%2Fgoogle.com?hello=1',
        pathname: '/%2F%2Fgoogle.com',
        search: '?hello=1',
      },
      {
        page: isPages404 ? '/404' : '/_error',
        href: '/%5C%5C%2Fgoogle.com#hello',
        pathname: '/%5C%5C%2Fgoogle.com',
        hash: '#hello',
      },
    ]) {
      await openBrowser(browser, '/')
      await evaluate(
        browser,
        `(function() {
        window.beforeNav = 1
        window.next.router.push("${item.href}"${item.as ? `, "${item.as}"` : ''})
      })()`
      )

      await retry(async () => {
        const pathname = await evaluate(browser, 'window.location.pathname')
        expect(pathname).toBe(item.pathname || item.as || item.href)
      })

      expect(await evaluate(browser, 'window.location.search')).toBe(item.search || '')
      expect(await evaluate(browser, 'window.location.hash')).toBe(item.hash || '')
      expect(await evaluate(browser, 'window.next.router.pathname')).toBe(item.page)
      expect(await evaluate(browser, 'window.next.router.asPath')).toBe(item.as || item.href)
      if (item.shouldHardNav !== false) {
        expect(await evaluate(browser, 'window.beforeNav')).toBeFalsy()
      } else {
        expect(await evaluate(browser, 'window.beforeNav')).toBe(1)
      }
    }
  })
}
