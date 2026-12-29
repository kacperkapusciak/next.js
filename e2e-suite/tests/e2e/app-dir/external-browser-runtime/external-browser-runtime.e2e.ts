// Ported from test/e2e/app-dir/external-browser-runtime/external-browser-runtime.test.ts
import { test } from '@e2e-dev/web'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import httpProxy from 'http-proxy'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

test.describe('external-browser-runtime', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/external-browser-runtime/external-browser-runtime.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string, init?: RequestInit) =>
    cheerio.load(await (await fetch(next.url + pathname, init)).text())

  test('emits no inline scripts', async () => {
    const response = await fetch(next.url + '/')
    expect(response.status).toBe(200)
    const $ = cheerio.load(await response.text())
    const inlineScripts = $('script:not([src])')
    if (isNextDev) {
      expect(inlineScripts.length).toBeGreaterThan(0)
      expect(response.headers.get('content-security-policy')).toBeNull()
    } else {
      expect(inlineScripts).toHaveLength(0)
      expect(response.headers.get('content-security-policy')).toBe("script-src 'self'")
    }
  })

  test('carries the Flight payload as data instead of inline scripts', async () => {
    const html = await (await fetch(next.url + '/')).text()

    expect(html).toContain('<template data-next-flight="')
    // The inline `self.__next_f.push(...)` scripts are what the templates
    // replace, so none should remain.
    expect(html).not.toContain('self.__next_f')
  })

  test.each(['/', '/static', '/missing'])(
    'carries the Turbopack bootstrap as data for %s',
    async (pathname) => {
      const response = await fetch(next.url + pathname)
      expect(response.status).toBe(pathname === '/missing' ? 404 : 200)
      const $ = cheerio.load(await response.text())
      const templates = $('template[data-next-turbopack]')

      if (await gate(next, '!dev && turbopack')) {
        expect(templates).toHaveLength(1)
        const params = JSON.parse(templates.attr('data-next-turbopack')!)
        expect(params).toEqual([
          {
            otherChunks: expect.any(Array),
            runtimeModuleIds: expect.any(Array),
          },
        ])
        expect(params[0].otherChunks.length).toBeGreaterThan(0)
        expect(params[0].runtimeModuleIds.length).toBeGreaterThan(0)
      } else {
        expect(templates).toHaveLength(0)
      }

      if (!isNextDev) {
        expect($('script:not([src])')).toHaveLength(0)
        expect(response.headers.get('content-security-policy')).toBe("script-src 'self'")
      }
    }
  )

  test.each([
    ['/', 'before'],
    ['/', 'after'],
    ['/static', 'before'],
    ['/static', 'after'],
    ['/missing', 'before'],
    ['/missing', 'after'],
  ])('hydrates %s with bootstrap data %s the loader', async (pathname, order, { browser }) => {
    const usesBootstrapData = await gate(next, '!dev && turbopack')
    let release!: () => void
    const ready = new Promise<void>((resolve) => {
      release = resolve
    })
    let server: Server | undefined
    let proxy: ReturnType<typeof httpProxy.createProxyServer> | undefined
    let loaderBlocked = false
    let page!: LivePage

    try {
      let baseUrl: string | undefined
      if (usesBootstrapData && order === 'after') {
        const response = await fetch(next.url + pathname)
        const html = await response.text()
        const metadataOffset = html.indexOf('<template data-next-turbopack=')
        expect(metadataOffset).toBeGreaterThan(0)
        const headers = Object.fromEntries(response.headers)
        delete headers['content-encoding']
        delete headers['content-length']
        delete headers['transfer-encoding']

        const target = httpProxy.createProxyServer({
          target: next.url,
          changeOrigin: true,
        })
        proxy = target
        const listener = createServer((req, res) => {
          if (req.url === pathname) {
            res.writeHead(response.status, headers)
            // Preserve the document bytes and order, but pause delivery before
            // the metadata so the async loader can execute during parsing.
            res.write(html.slice(0, metadataOffset))
            void ready.then(() => res.end(html.slice(metadataOffset)))
          } else {
            target.web(req, res)
          }
        })
        server = listener
        await new Promise<void>((resolve) => listener.listen(0, resolve))
        baseUrl = `http://localhost:${(listener.address() as AddressInfo).port}`
      }

      await openPage(browser, next, pathname, {
        baseUrl,
        waitUntil: 'commit',
        waitHydration: false,
        async beforePageLoad(value) {
          page = value
          if (!usesBootstrapData || order !== 'before') return

          await page.route('**/*.js*', async (route) => {
            const response = await route.fetch()
            if ((await response.text()).includes('data-next-turbopack')) {
              loaderBlocked = true
              await ready
            }
            await route.fulfill({ response })
          })
        },
      })

      if (usesBootstrapData) {
        await expect(async () => {
          const loaderExecuted = await page.evaluate(
            '!!self.TURBOPACK && !Array.isArray(self.TURBOPACK)'
          )
          expect(loaderExecuted).toBe(order === 'after')
          expect(
            await page.evaluate(
              () => document.querySelectorAll('template[data-next-turbopack]').length
            )
          ).toBe(order === 'before' ? 1 : 0)
          if (order === 'before') {
            expect(loaderBlocked).toBe(true)
          } else {
            expect(await page.evaluate(() => document.readyState)).toBe('loading')
          }
        }).toPass({ timeout: 3_000 })
      }
      release()

      // Wait on the raw page for the hydration marker, like the default
      // `next.browser()` hydration wait does. `browser.evaluate()` reads the flag
      // and only then waits for the `load` event. In dev, that can take most
      // of the `retry()` budget, so the only read happens right after
      // `commit`, before hydration, and the retry gives up. The predicate is a
      // function because production responses here forbid string evaluation
      // through `Content-Security-Policy: script-src 'self'`.
      await page.waitForFunction(
        () => '__NEXT_HYDRATED' in window && window.__NEXT_HYDRATED === true,
        null,
        { timeout: 10_000 }
      )

      await expect(async () => {
        expect(await browser.evaluate('!!window.__NEXT_HYDRATED')).toBe(true)
      }).toPass({ timeout: 3_000 })
      await browser.locator('#counter').first().click()
      await browser.locator('#counter').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#counter').first()).toHaveText('count: 1', { timeout: 3_000 })
      expect(
        await browser.evaluate(
          () => document.querySelectorAll('template[data-next-turbopack]').length
        )
      ).toBe(0)
    } finally {
      release()
      const listener = server
      if (listener) {
        listener.closeAllConnections()
        await new Promise<void>((resolve, reject) => {
          listener.close((error) => (error ? reject(error) : resolve()))
        })
        proxy?.close()
      }
    }
  })

  test('loads the runtime as a static asset', async () => {
    const $ = await render$('/')

    // React emits the runtime as an async script in the head. The filename is
    // not asserted on: webpack names it readably while Turbopack uses an opaque
    // content hash, so the asset is identified by what it contains instead.
    const srcs = $('head script[src]')
      .map((_, el) => $(el).attr('src'))
      .get()
    expect(srcs.length).toBeGreaterThan(0)

    const responses = await Promise.all(
      srcs.map(async (src) => {
        const res = await fetch(next.url + new URL(src, 'http://n').pathname)
        return { src, status: res.status, body: await res.text() }
      })
    )

    // `installFizzInstrObserver` is the runtime's entry point: it attaches the
    // MutationObserver that picks up React's `<template data-r*i>` elements.
    const runtimes = responses.filter((r) => r.body.includes('installFizzInstrObserver'))
    expect(runtimes).toHaveLength(1)
    expect(runtimes[0].status).toBe(200)
    expect($(`script[src="${runtimes[0].src}"]`).attr('crossorigin')).toBe('use-credentials')
    expect(runtimes[0].body).not.toContain('data-next-turbopack')

    const bootstrapConsumers = responses.filter((r) => r.body.includes('data-next-turbopack'))
    if (await gate(next, '!dev && turbopack')) {
      expect(bootstrapConsumers).toHaveLength(1)
      expect(bootstrapConsumers[0].status).toBe(200)
      expect(bootstrapConsumers[0].src).not.toBe(runtimes[0].src)
    } else {
      expect(bootstrapConsumers).toHaveLength(0)
    }
  })

  test('reveals suspended content and hydrates', async ({ browser }) => {
    await openPage(browser, next, '/')

    // The boundary content only appears if the external runtime picked up the
    // `data-rci` template and ran the instruction.
    await browser.locator('#slow').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#slow').first()).toHaveText('slow content', { timeout: 3_000 })

    await expect(browser.locator('#shell').first()).toHaveText('hello world')

    // Proves hydration attached handlers.
    await browser.locator('#counter').first().click()
    await browser.locator('#counter').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#counter').first()).toHaveText('count: 1', { timeout: 3_000 })
  })
})
