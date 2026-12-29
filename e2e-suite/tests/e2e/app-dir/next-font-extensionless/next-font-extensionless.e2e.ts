// Ported from test/e2e/app-dir/next-font-extensionless/next-font-extensionless.test.ts
// Sandbox: webpack
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const fixture = path.resolve(
  import.meta.dirname,
  '../../../../../test/e2e/app-dir/next-font-extensionless'
)

// This fixture fetches fonts from a local server, which cannot be reached in deploy mode.
test.describe('next/font/google with an extensionless URL', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-font-extensionless/next-font-extensionless.test.ts',
    setup: {
      skipStart: true,
      env: {
        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: path.join(fixture, 'google-font-mocked-responses.js'),
      },
    },
  })

  const font = readFileSync(path.resolve(fixture, '../../next-font/app/fonts/my-font.woff2'))
  const requests: string[] = []
  let server: Server
  let fontServerUrl: string

  test.beforeAll(async () => {
    server = createServer((req, res) => {
      requests.push(req.url!)
      res.setHeader('Content-Type', 'font/woff2')
      res.end(font)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    fontServerUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    await next.start()
    await next.call('start', { env: { NEXT_TEST_FONT_SERVER_URL: fontServerUrl } })
  })

  test.afterAll(async () => {
    await next.stop()
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()))
    })
  })

  test('self-hosts the font as WOFF2 with size-adjust and production preloads', async ({
    browser,
  }) => {
    let href: string
    let css: string
    if (isNextDev) {
      // Dev injects styles in the browser rather than emitting production preloads.
      await openPage(browser, next, '/')
      const stylesheets = await browser.evaluate<{ href: string | null; css: string }[]>(`
        Array.from(document.styleSheets).map(sheet => ({
          href: sheet.href,
          css: Array.from(sheet.cssRules).map(rule => rule.cssText).join('\\n')
        }))
      `)
      css = stylesheets.map((sheet) => sheet.css).join('\n')
      const stylesheet = stylesheets.find((sheet) => sheet.css.includes('.woff2'))!
      const source = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(stylesheet.css)![1]
      // Turbopack's font URLs are relative to the stylesheet, not the page.
      href = new URL(source, stylesheet.href || next.url).pathname
    } else {
      const res = await fetch(next.url + '/')
      const $ = cheerio.load(await res.text())
      const preloadLink = $('link[rel="preload"][as="font"]')
      let type: string | undefined
      if (preloadLink.length) {
        href = preloadLink.attr('href')!
        type = preloadLink.attr('type')
      } else {
        // Prerenders (e.g. with Cache Components) can hoist preloads from the
        // HTML into the `Link` response header instead.
        const preloadHeader = (res.headers.get('link') ?? '')
          .split(/,\s*(?=<)/)
          .find((link) => /;\s*as="?font"?/.test(link))
        href = /^<([^>]+)>/.exec(preloadHeader ?? '')![1]
        type = /;\s*type="?([^";]+)"?/.exec(preloadHeader ?? '')?.[1]
      }
      expect(type).toBe('font/woff2')
      const stylesheets = await Promise.all(
        $('link[rel="stylesheet"]')
          .toArray()
          .map(async (link) =>
            (await fetch(new URL($(link).attr('href')!, next.url))).text()
          )
      )
      css = stylesheets.join('\n')
    }
    expect(href).toMatch(/\/media\/.*-s\.p\.(?:.*\.)?woff2$/)
    expect(css).toContain(href.split('/').pop()!)
    expect(css).toMatch(/format\(['"]woff2['"]\)/)
    expect(css).not.toContain('/l/font?')

    const response = await fetch(new URL(href, next.url))
    expect(response.status).toBe(200)
    const body = Buffer.from(await response.arrayBuffer())
    if (process.env.IS_TURBOPACK_TEST) {
      expect(requests).toContain('/l/font?kit=a%2Bb%25c=d&skey=test&v=v20')
      expect(Buffer.compare(body, font)).toBe(0)
    } else {
      // The Webpack font-fetch mock returns the URL as the file contents.
      expect(body.toString()).toBe(`${fontServerUrl}/l/font?kit=a%2Bb%25c=d&skey=test&v=v20`)
    }
    expect(await next.get<string>('cliOutput')).not.toContain('Using fallback font instead')
  })
})
