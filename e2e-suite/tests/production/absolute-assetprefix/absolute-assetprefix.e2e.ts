// Ported from test/production/absolute-assetprefix/absolute-assetprefix.test.ts
import * as http from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('absolute assetPrefix with path prefix', () => {
  let cdnPort: number
  let cdn: http.Server
  let cdnAccessLog: string[] = []

  const next = createNextApp({
    source: 'test/production/absolute-assetprefix/absolute-assetprefix.test.ts',
    setup: { skipStart: true, dependencies: {} },
  })

  test.beforeAll(async () => {
    await next.start()
    cdnPort = 0
    cdn = http.createServer((clientReq, clientRes) => {
      const proxyPath = clientReq.url!.slice('/path-prefix'.length)
      const appPort = new URL(next.url).port
      cdnAccessLog.push(proxyPath)
      const proxyReq = http.request(
        {
          hostname: 'localhost',
          port: appPort,
          path: proxyPath,
          method: clientReq.method,
          headers: clientReq.headers,
        },
        (proxyRes) => {
          proxyRes.headers['Access-Control-Allow-Origin'] = `http://localhost:${appPort}`
          clientRes.writeHead(proxyRes.statusCode!, proxyRes.headers)
          proxyRes.on('error', (e) => {
            console.error(e)
          })
          clientRes.on('error', (e) => {
            console.error(e)
          })
          proxyRes.pipe(clientRes, { end: true })
        }
      )
      proxyReq.on('error', (e) => {
        console.error(e)
      })
      clientReq.on('error', (e) => {
        console.error(e)
      })
      clientReq.pipe(proxyReq, { end: true })
    })

    await new Promise<void>((resolve) => cdn.listen(0, resolve))
    cdnPort = (cdn.address() as AddressInfo).port

    const config = await next.call<string>('readFile', 'next.config.js')
    await next.patchFile('next.config.js', config.replace('__CDN_PORT__', String(cdnPort)))

    await next.call('start')
  })

  test.afterEach(() => {
    cdnAccessLog = []
  })

  test.afterAll(async () => {
    cdn?.close()
    await next.stop()
  })

  test('should not fetch static data from a CDN', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#about-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#prop')).toHaveText('hello')
    const buildId = await next.get<string>('buildId')
    expect(cdnAccessLog).not.toContain(`/_next/data/${buildId}/about.json`)
  })

  test('should fetch from cache correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(() => {
      Object.assign(window, { clientSideNavigated: true })
      return null
    })
    await browser.locator('#about-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await browser.back()
    await browser.locator('#about-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#prop')).toHaveText('hello')
    expect(
      await browser.evaluate(
        () => (window as unknown as { clientSideNavigated?: boolean }).clientSideNavigated === true
      )
    ).toBe(true)
    const buildId = await next.get<string>('buildId')
    expect(
      cdnAccessLog.filter((path) => path === `/_next/data/${buildId}/about.json`)
    ).toHaveLength(0)
  })

  test('should work with getStaticPaths prerendered', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#gsp-prerender-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#prop')).toHaveText('prerendered')
    const buildId = await next.get<string>('buildId')
    expect(cdnAccessLog).not.toContain(`/_next/data/${buildId}/gsp-fallback/prerendered.json`)
  })

  test('should work with getStaticPaths fallback', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#gsp-fallback-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#prop')).toHaveText('fallback')
    const buildId = await next.get<string>('buildId')
    expect(cdnAccessLog).not.toContain(`/_next/data/${buildId}/gsp-fallback/fallback.json`)
  })

  test('should work with getServerSideProps', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#gssp-link').click()
    await browser.locator('#prop').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#prop')).toHaveText('foo')
    const buildId = await next.get<string>('buildId')
    expect(cdnAccessLog).not.toContain(`/_next/data/${buildId}/gssp.json?prop=foo`)
  })
})
