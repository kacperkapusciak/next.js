// Ported from test/production/export-dynamic-pages/export-dynamic-pages.test.ts
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Export Dynamic Pages', () => {
  const next = createNextApp({
    source: 'test/production/export-dynamic-pages/export-dynamic-pages.test.ts',
    setup: { skipStart: true },
  })

  let server: http.Server | undefined
  let port: number
  test.beforeAll(async () => {
    await next.start()
    await next.call('build')

    const outDir = path.join(next.testDir, 'out')
    const listening = http.createServer((req, res) => {
      let urlPath = (req.url || '/').split('?')[0]
      try {
        urlPath = decodeURIComponent(urlPath)
      } catch {}
      let filePath = path.join(outDir, urlPath)

      if (!path.extname(filePath)) {
        filePath += '.html'
      }

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404)
          res.end('Not Found')
          return
        }
        const ext = path.extname(filePath)
        const contentTypes: Record<string, string> = {
          '.html': 'text/html',
          '.js': 'application/javascript',
          '.css': 'text/css',
          '.json': 'application/json',
        }
        res.writeHead(200, { 'Content-Type': contentTypes[ext] || 'application/octet-stream' })
        res.end(data)
      })
    })
    server = listening

    await new Promise<void>((resolve) => {
      listening.listen(0, () => resolve())
    })
    port = (listening.address() as AddressInfo).port
  })

  test.afterAll(async () => {
    if (server) {
      server.closeAllConnections()
      await new Promise<void>((resolve) => server!.close(() => resolve()))
    }
    await next.stop()
  })

  test('should of exported with correct asPath', async () => {
    const html = await next.call<string>('readFile', 'out/regression/jeff-is-cool.html')
    const $ = cheerio.load(html)
    expect($('#asPath').text()).toBe('/regression/jeff-is-cool')
  })

  test('should hydrate with correct asPath', async ({ browser }) => {
    await openPage(browser, next, '/regression/jeff-is-cool', {
      baseUrl: `http://localhost:${port}`,
    })
    expect(await browser.evaluate(`window.__AS_PATHS`)).toEqual(['/regression/jeff-is-cool'])
  })
})
