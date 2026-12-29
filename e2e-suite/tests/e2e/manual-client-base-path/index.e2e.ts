// Ported from test/e2e/manual-client-base-path/index.test.ts
import assert from 'node:assert'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import httpProxy from 'http-proxy'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

/** `elementByCss().text()`: waits for the first match, then reads it once. */
async function text(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent()) ?? ''
}

// Deploy mode exclusion: This suite runs an in-test HTTP proxy in front of the local Next.js server.
test.describe('manual-client-base-path', { skip: forceGate('!deploy') }, () => {
  let server: http.Server
  let proxyUrl: string
  const basePath = '/docs-proxy'
  const responses = new Set<any>()

  const next = createNextApp({
    source: 'test/e2e/manual-client-base-path/index.test.ts',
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

  test.beforeAll(async () => {
    const getProxyTarget = (req: http.IncomingMessage) => {
      const destination = new URL(next.url)
      const reqUrl = new URL(req.url!, 'http://localhost')
      // force IPv4 for testing in node 17+ as the default
      // switched to favor IPv6 over IPv4
      destination.hostname = '127.0.0.1'

      if (req.url!.startsWith(basePath)) {
        destination.pathname = reqUrl.pathname || '/'
      } else {
        destination.pathname = `${basePath}${reqUrl.pathname === '/' ? '' : reqUrl.pathname}`
      }
      reqUrl.searchParams.forEach((value, key) => {
        destination.searchParams.set(key, value)
      })

      console.log('proxying', req.url, 'to:', destination.toString())
      return destination
    }

    server = http
      .createServer((req, res) => {
        responses.add(res)
        res.on('close', () => responses.delete(res))

        const destination = getProxyTarget(req)
        const proxy = httpProxy.createProxy({
          changeOrigin: true,
          ignorePath: true,
          xfwd: true,
          proxyTimeout: 30_000,
          target: destination.toString(),
        })

        proxy.on('error', (err) => console.error(err))
        proxy.web(req, res)
      })
      .listen(0)

    server.on('upgrade', (req, socket, head) => {
      responses.add(socket)
      socket.on('close', () => responses.delete(socket))

      const destination = getProxyTarget(req)
      const proxy = httpProxy.createProxy({
        changeOrigin: true,
        ignorePath: true,
        xfwd: true,
        proxyTimeout: 30_000,
        target: destination.toString(),
      })

      proxy.on('error', (err) => console.error(err))
      proxy.ws(req, socket, head)
    })

    proxyUrl = `http://localhost:${(server.address() as AddressInfo).port}`
  })
  test.afterAll(async () => {
    try {
      server.close()
      responses.forEach((res) => res.end?.() || res.close?.())
    } catch (err) {
      console.error(err)
    }
  })

  test('should not warn for flag in output', async () => {
    await (await fetch(next.url + '/')).text()
    expect(await next.get<string>('cliOutput')).not.toContain('exist in this version of Next.js')
  })

  for (const [asPath, pathname, query] of [
    ['/'],
    ['/another'],
    ['/dynamic/first', '/dynamic/[slug]', { slug: 'first' }],
    ['/dynamic/second', '/dynamic/[slug]', { slug: 'second' }],
  ] as Array<[string, string?, Record<string, string>?]>) {
    test(`should not update with basePath on mount ${asPath}`, async ({ browser }) => {
      const fullAsPath = asPath + '?update=1'
      await openPage(browser, next, fullAsPath, { baseUrl: proxyUrl })
      await browser.evaluate('window.beforeNav = 1')

      expect(await browser.evaluate('window.location.pathname')).toBe(asPath)
      expect(await browser.evaluate('window.location.search')).toBe('?update=1')

      await expect(async () => {
        assert.deepEqual(JSON.parse(await text(browser, '#router')), {
          asPath: fullAsPath,
          pathname: pathname || asPath,
          query: {
            update: '1',
            ...query,
          },
          basePath,
        })
      }).toPass({ timeout: 30_000 })

      await wait(5 * 1000)
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    })
  }

  test('should navigate correctly from index', async ({ browser }) => {
    await openPage(browser, next, '/', { baseUrl: proxyUrl })
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-another').click()
    await expect(browser.locator('#page')).toHaveText('another page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/another')

    await browser.back()
    await expect(browser.locator('#page')).toHaveText('index page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/')

    await browser.forward()
    await expect(browser.locator('#page')).toHaveText('another page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/another')

    await browser.back()
    await expect(browser.locator('#page')).toHaveText('index page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/')

    await browser.locator('#to-another-slash').click()
    await expect(browser.locator('#page')).toHaveText('another page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/another')

    await browser.back()
    await expect(browser.locator('#page')).toHaveText('index page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/')

    await browser.locator('#to-dynamic').click()
    await expect(browser.locator('#page')).toHaveText('dynamic page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/dynamic/first')

    await browser.back()
    await expect(browser.locator('#page')).toHaveText('index page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/')

    await browser.forward()
    await expect(browser.locator('#page')).toHaveText('dynamic page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/dynamic/first')

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })

  test('should navigate correctly from another', async ({ browser }) => {
    await openPage(browser, next, '/another', { baseUrl: proxyUrl })
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-index').click()
    await expect(browser.locator('#page')).toHaveText('index page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/')

    await browser.locator('#to-dynamic').click()
    await expect(browser.locator('#page')).toHaveText('dynamic page', { timeout: 30_000 })
    expect(await browser.evaluate('window.location.pathname')).toBe('/dynamic/first')

    await browser.locator('#to-dynamic').click()
    await expect
      .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
      .toBe('/dynamic/second')

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
  })
})
