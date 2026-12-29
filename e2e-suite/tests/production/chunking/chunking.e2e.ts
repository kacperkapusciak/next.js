// Ported from test/production/chunking/chunking.test.ts
// Sandbox: webpack
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

interface Stats {
  chunks: Array<{ names: string[]; modules: Array<{ name: string }> }>
}

// Uses webpack internals (stats.json via webpack-bundle-analyzer).
test.describe('Chunking', { skip: isTurbopack && 'webpack only' }, () => {
  const next = createNextApp({
    source: 'test/production/chunking/chunking.test.ts',
    setup: {
      dependencies: {
        lodash: '4.18.1',
        'webpack-bundle-analyzer': 'latest',
      },
    },
  })

  let chunks: string[]
  let stats: Stats

  test.beforeAll(async () => {
    await next.start()
    const statsRaw = (await next.call<string>('readFile', '.next/stats.json')).replace(
      /"static\\(.*?":?)/g,
      (match) => match.replace(/\\/g, '\\\\')
    )
    stats = JSON.parse(statsRaw)
    chunks = readdirSync(join(next.testDir, '.next', 'static', 'chunks'))
  })
  test.afterAll(() => next.stop())

  const existsChunkNamed = (name: string) => chunks.some((chunk) => new RegExp(name).test(chunk))
  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should use all url friendly names', () => {
    expect(chunks).toEqual(chunks.map((name) => encodeURIComponent(name)))
  })

  test('should create a framework chunk', () => {
    expect(existsChunkNamed('framework')).toBe(true)
  })

  test('should not create a commons chunk', () => {
    expect(existsChunkNamed('commons')).toBe(false)
  })

  test('should not create a lib chunk for react or react-dom', () => {
    expect(existsChunkNamed('react|react-dom')).toBe(false)
  })

  test('should not preload the build manifest', async () => {
    const $ = await render$('/')
    expect(
      $('link[rel="preload"][as="script"]')
        .toArray()
        .map((e) => e.attribs.href)
        .some((entry) => entry.includes('_buildManifest'))
    ).toBe(false)
  })

  test('should execute the build manifest', async () => {
    const $ = await render$('/')
    expect(
      $('script')
        .toArray()
        .map((e) => e.attribs.src)
        .some((entry) => entry && entry.includes('_buildManifest'))
    ).toBe(true)
  })

  test('should not include more than one instance of react-dom', () => {
    // Match react-dom only when it appears as a directory segment, so pnpm
    // peer-dep path suffixes like ".pnpm/next@x.y.z_react-dom@..." (which
    // appear in CI installs) are not treated as react-dom modules.
    const reactDomModuleRegex = /[\\/]react-dom[\\/]/
    const misplacedReactDom = stats.chunks.some((chunk) => {
      if (chunk.names.includes('framework')) {
        return false
      }
      return chunk.modules.some((module) => reactDomModuleRegex.test(module.name))
    })
    expect(misplacedReactDom).toBe(false)
  })

  test.describe('Serving', () => {
    test('should hydrate with aggressive chunking', async ({ browser }) => {
      await openPage(browser, next, '/page2')
      const text = browser.locator('#padded-str')
      await text.waitFor({ timeout: 5_000 })
      await expect(text).toHaveText('__rad__')
    })

    test('should load chunks when navigating', async ({ browser }) => {
      await openPage(browser, next, '/page3')
      await browser.locator('#page2-link').click()
      const text = browser.locator('#padded-str')
      await text.waitFor({ timeout: 10_000 })
      await expect(text).toHaveText('__rad__')
    })
  })
})
