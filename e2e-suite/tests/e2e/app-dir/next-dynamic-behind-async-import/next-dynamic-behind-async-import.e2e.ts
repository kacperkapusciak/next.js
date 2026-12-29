// Ported from test/e2e/app-dir/next-dynamic-behind-async-import/next-dynamic-behind-async-import.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('next/dynamic in a module loaded with a plain import()', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/next-dynamic-behind-async-import/next-dynamic-behind-async-import.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Pages Router SSR renders the Suspense fallback of `React.lazy`, so only App Router SSR renders
  // (and preloads) the next/dynamic components. `targets` is how many times the module with the
  // next/dynamic imports is rendered.
  const rows = [
    ['App Router', '/', 'app/page', true, 1],
    ['App Router, two plain import()s', '/two-hops', 'app/two-hops/page', true, 1],
    [
      'App Router, loader reused from an outer chunk group',
      '/reused-loader',
      'app/reused-loader/page',
      true,
      2,
    ],
    [
      'App Router, plain import() of a module the layout already loads',
      '/available-outer',
      'app/available-outer/page',
      true,
      2,
    ],
    ['Pages Router', '/legacy', 'pages/legacy', false, 1],
  ] as const

  for (const [title, pathname, manifestDir, rendersOnServer, targets] of rows) {
    test.describe(title, () => {
      test('should only reference script chunks that exist', async () => {
        const $ = cheerio.load(await (await fetch(next.url + pathname)).text())
        if (rendersOnServer) {
          expect($('.ssr-target').length).toBe(targets)
        }

        const preloadUrls = new Set<string>()
        const urls = new Set<string>()
        $('link[rel="preload"][as="script"], script[src]').each((_, el) => {
          const url = $(el).attr('href') ?? $(el).attr('src')
          if (url?.includes('/_next/static/')) {
            urls.add(url)
            if (el.tagName === 'link') {
              preloadUrls.add(url)
            }
          }
        })
        if (rendersOnServer) {
          expect(preloadUrls.size).toBeGreaterThan(0)
        }
        expect(urls.size).toBeGreaterThan(0)

        const failed: string[] = []
        for (const url of urls) {
          const res = await fetch(new URL(url, next.url))
          if (res.status !== 200) {
            failed.push(`${res.status} ${url}`)
          }
        }
        expect(failed).toEqual([])
      })

      // The route's loadable manifest is a local Turbopack build output.
      test(
        'should only list emitted files in the loadable manifest',
        { skip: forceGate('start && turbopack') },
        async () => {
          const manifest: Record<string, { files: string[] }> = JSON.parse(
            await next.call<string>(
              'readFile',
              `.next/server/${manifestDir}/react-loadable-manifest.json`
            )
          )
          const entries = Object.values(manifest)
          // One entry for each next/dynamic import in the lazily loaded module.
          expect(entries).toHaveLength(2)

          const missing: string[] = []
          for (const { files } of entries) {
            expect(files.length).toBeGreaterThan(0)
            for (const file of files) {
              if (!(await next.call<boolean>('hasFile', `.next/${file}`))) {
                missing.push(file)
              }
            }
          }
          expect(missing).toEqual([])
        }
      )

      test('should render and hydrate the dynamic components', async ({ browser }) => {
        await openPage(browser, next, pathname)
        await expect(async () => {
          expect(await browser.locator('.ssr-target').allTextContents()).toEqual(
            Array(targets).fill('ssr target')
          )
          expect(await browser.locator('.client-target').allTextContents()).toEqual(
            Array(targets).fill('client target')
          )
        }).toPass({ timeout: 3_000 })
      })
    })
  }
})
