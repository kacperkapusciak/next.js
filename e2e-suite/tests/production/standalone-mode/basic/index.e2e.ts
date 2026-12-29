// Ported from test/production/standalone-mode/basic/index.test.ts
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('standalone mode - metadata routes', () => {
  const next = createNextApp({
    source: 'test/production/standalone-mode/basic/index.test.ts',
    setup: {
      dependencies: {
        swr: 'latest',
      },
    },
  })
  test.beforeAll(async () => {
    await next.start()
    // Hide source files to make sure route.js can read files from source
    // in order to hit the prerender cache
    await next.call('renameFolder', 'app', 'app_hidden')
  })
  test.afterAll(() => next.stop())

  test('should handle metadata icons correctly', async () => {
    const faviconRes = await fetch(next.url + '/favicon.ico')
    const iconRes = await fetch(next.url + '/icon.svg')
    expect(faviconRes.status).toBe(200)
    expect(iconRes.status).toBe(200)
  })

  test('should handle correctly not-found.js', async () => {
    const res = await fetch(next.url + '/not-found/does-not-exist')
    expect(res.status).toBe(404)
    const html = await res.text()
    expect(html).toContain('app-not-found')
  })

  test('should handle private _next unmatched route correctly', async () => {
    const res = await fetch(next.url + '/_next/does-not-exist')
    expect(res.status).toBe(404)
    const html = await res.text()
    expect(html).toContain('app-not-found')
  })

  test('should handle pages rendering correctly', async ({ browser }) => {
    await openPage(browser, next, '/hello')
    await expect(browser.locator('#content')).toHaveText('hello-bar')
  })

  test('should not copy *.nft.json trace files into standalone output', async () => {
    const serverTraceFiles = findTraceFiles(path.join(next.testDir, '.next/server'))
    expect(serverTraceFiles.length).toBeGreaterThan(0)

    const standaloneTraceFiles = findTraceFiles(path.join(next.testDir, '.next/standalone'))
    expect(standaloneTraceFiles).toEqual([])
  })
})

function findTraceFiles(dir: string) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.nft.json')
  )
}
