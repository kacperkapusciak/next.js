// Ported from test/e2e/app-dir/next-dynamic-shared-client-reference/next-dynamic-shared-client-reference.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('next/dynamic in a client component shared by layout and page', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/next-dynamic-shared-client-reference/next-dynamic-shared-client-reference.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function getScriptUrls(pathname: string) {
    const $ = cheerio.load(await (await fetch(next.url + pathname)).text())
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
    return { preloadUrls: [...preloadUrls], urls: [...urls] }
  }

  test.each(['/', '/other'])(
    'should only reference script chunks that exist on %s',
    async (pathname) => {
      const { preloadUrls, urls } = await getScriptUrls(pathname)
      expect(preloadUrls.length).toBeGreaterThan(0)

      const failed: string[] = []
      for (const url of urls) {
        const res = await fetch(new URL(url, next.url))
        if (res.status !== 200) {
          failed.push(`${res.status} ${url}`)
        }
      }
      expect(failed).toEqual([])
    }
  )

  // The route's loadable manifest is a local Turbopack build output.
  test(
    'should only list emitted files in the loadable manifest',
    { skip: forceGate('start && turbopack') },
    async () => {
      const manifest: Record<string, { files: string[] }> = JSON.parse(
        await next.call<string>(
          'readFile',
          '.next/server/app/page/react-loadable-manifest.json'
        )
      )
      const entries = Object.values(manifest)
      // One entry for each next/dynamic import in the shared client component.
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
    await openPage(browser, next, '/')
    await expect(async () => {
      // Rendered by the layout's dynamic components, the page's static import,
      // and the page's dynamic components.
      expect(await browser.locator('.ssr-target').allTextContents()).toEqual(
        Array(3).fill('ssr target: apple')
      )
      expect(await browser.locator('.client-target').allTextContents()).toEqual(
        Array(3).fill('client target: banana')
      )
    }).toPass({ timeout: 3_000 })
  })
})
