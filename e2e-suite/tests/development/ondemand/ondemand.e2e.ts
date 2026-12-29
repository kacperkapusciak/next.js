// Ported from test/development/ondemand/ondemand.test.ts
// Sandbox: webpack
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack, regExp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'On Demand Entries',
  { skip: isTurbopack && 'the source skips this suite with Turbopack' },
  () => {
    const next = createNextApp({
      source: 'test/development/ondemand/ondemand.test.ts',
      setup: {
        startCommand: 'node server.js',
        serverReadyPattern: regExp(/- Local:/),
        dependencies: {
          'get-port': '5.1.1',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (pathname: string) => (await fetch(next.url + pathname)).text()

    const readBuildManifest = async (): Promise<{ pages: Record<string, string[]> }> =>
      JSON.parse(await next.call<string>('readFile', '.next/dev/build-manifest.json'))

    test('should compile pages for SSR', async () => {
      const pageContent = await render('/')
      expect(pageContent).toContain('Index Page')
    })

    test('should compile pages for JSON page requests', async () => {
      await render('/about')
      const manifest = await readBuildManifest()
      const pageFiles = manifest.pages['/about']
      expect(pageFiles).toBeDefined()
      const pageFile = pageFiles[pageFiles.length - 1]
      expect(pageFile).toMatch(/\.js$/)
      expect(pageFile).toContain('pages/about')
      const pageContent = await render(`/_next/${pageFile}`)
      expect(pageContent).toContain('About Page')
    })

    test('should dispose inactive pages', async () => {
      await render('/')

      await render('/about')

      await render('/third')

      for (let i = 0; i < 30; ++i) {
        await setTimeout(1000)
        try {
          const manifest = await readBuildManifest()
          expect(manifest.pages['/']).toBeUndefined()
          expect(manifest.pages['/about']).toBeDefined()
          expect(manifest.pages['/third']).toBeDefined()
          return
        } catch {
          continue
        }
      }
    })

    test('should navigate to pages with dynamic imports', async ({ browser }) => {
      await openPage(browser, next, '/nav')
      await browser.evaluate(() => {
        document.getElementById('to-dynamic')!.click()
        return null
      })
      await expect(browser.locator('body')).toHaveText(/Hello/, { timeout: 3_000 })
    })
  }
)
