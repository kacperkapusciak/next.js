// Ported from test/e2e/prerender-fallback-encoding/prerender-fallback-encoding.test.ts
// Sandbox: fresh
import fs from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText, render$, retry } from '../element-reads.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// Assertions don't apply to deploy mode (output differs vs. local Next.js server).
test.describe('Fallback path encoding', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/prerender-fallback-encoding/prerender-fallback-encoding.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const urlPaths = [
    '%2Fmy-post%2F',
    '%252Fmy-post%252F',
    '%2Bmy-post%2B',
    '%3Fmy-post%3F',
    '%26my-post%26',
    encodeURIComponent('商業日語'),
    encodeURIComponent(encodeURIComponent('商業日語')),
    '%20my-post%20',
    '%2Fsecond-post%2F',
    '%2Bsecond-post%2B',
    '%26second-post%26',
    `mixed-${encodeURIComponent('商業日語')}`,
  ]

  const prerenderedPaths = [
    '%2Fmy-post%2F',
    '%252Fmy-post%252F',
    '+my-post+',
    '%3Fmy-post%3F',
    '&my-post&',
    '商業日語',
    encodeURIComponent('商業日語'),
    ' my-post ',
    '%2Fsecond-post%2F',
    '+second-post+',
    '&second-post&',
    'mixed-商業日語',
  ]

  const modePaths = ['fallback-blocking', 'fallback-false', 'fallback-true']

  // Inspects files produced by the local production build.
  test('should output paths correctly', { skip: forceGate('start') }, async () => {
    const pagesDir = join(next.testDir, '.next/server/pages')
    for (const path of prerenderedPaths) {
      for (const mode of modePaths) {
        expect(fs.existsSync(join(pagesDir, mode, path + '.html'))).toBe(true)
        expect(fs.existsSync(join(pagesDir, mode, path + '.json'))).toBe(true)
      }
    }
  })

  // Checks the local ISR artifacts written for fallback requests.
  test(
    'should handle non-prerendered paths correctly',
    { skip: forceGate('start') },
    async ({ browser }) => {
      const newUrlPaths = [
        '%2Fanother-post%2F',
        '%2Banother-post%2B',
        '%3Fanother-post%3F',
        '%26another-post%26',
        encodeURIComponent('商業日語商業日語'),
      ]

      const newPrerenderedPaths = [
        '%2Fanother-post%2F',
        '+another-post+',
        '%3Fanother-post%3F',
        '&another-post&',
        '商業日語商業日語',
      ]

      const buildId = await next.get<string>('buildId')

      for (const mode of modePaths) {
        for (let i = 0; i < newUrlPaths.length; i++) {
          const testSlug = newUrlPaths[i]

          const res = await fetch(next.url + `/_next/data/${buildId}/${mode}/${testSlug}.json`)

          if (mode === 'fallback-false') {
            expect(res.status).toBe(404)
          } else {
            expect(res.status).toBe(200)

            const { pageProps: props } = await res.json()

            expect(props.params).toEqual({
              slug: decodeURIComponent(testSlug),
            })

            const prerenderedPath = newPrerenderedPaths[i]
            await retry(async () => {
              expect(
                fs.existsSync(
                  join(
                    next.testDir,
                    await next.call<string>(
                      'getPrerenderFilePath',
                      `/${mode}/${prerenderedPath}`,
                      '.html',
                      { router: 'pages', route: { kind: 'PAGES', sourceRoute: `/${mode}/[slug]` } }
                    )
                  )
                )
              ).toBe(true)
            })
            await retry(async () => {
              expect(
                fs.existsSync(
                  join(
                    next.testDir,
                    await next.call<string>(
                      'getPrerenderFilePath',
                      `/${mode}/${prerenderedPath}`,
                      '.json',
                      { router: 'pages', route: { kind: 'PAGES', sourceRoute: `/${mode}/[slug]` } }
                    )
                  )
                )
              ).toBe(true)
            })

            await openPage(browser, next, `/${mode}/${testSlug}`)

            expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
              slug: decodeURIComponent(testSlug),
            })

            const browserRouter = JSON.parse(await readText(browser, '#router'))

            expect(browserRouter.pathname).toBe(`/${mode}/[slug]`)
            expect(browserRouter.asPath).toBe(`/${mode}/${testSlug}`)
            expect(browserRouter.query).toEqual({
              slug: decodeURIComponent(testSlug),
            })
          }
        }
      }
    }
  )

  test('should respond with the prerendered pages correctly', async () => {
    for (let i = 0; i < urlPaths.length; i++) {
      const testSlug = urlPaths[i]

      for (const mode of modePaths) {
        const res = await fetch(next.url + `/${mode}/${testSlug}`, {
          redirect: 'manual',
        })

        expect(res.status).toBe(200)

        const $ = await render$(next, `/${mode}/${testSlug}`)

        expect(JSON.parse($('#props').text()).params).toEqual({
          slug: decodeURIComponent(testSlug),
        })
        const router = JSON.parse($('#router').text())

        expect(router.pathname).toBe(`/${mode}/[slug]`)
        expect(router.asPath).toBe(`/${mode}/${testSlug}`)
        expect(router.query).toEqual({
          slug: decodeURIComponent(testSlug),
        })
      }
    }
  })

  test('should respond with the prerendered data correctly', async () => {
    const buildId = isNextDev ? 'development' : await next.get<string>('buildId')

    for (const path of urlPaths) {
      for (const mode of modePaths) {
        const res = await fetch(next.url + `/_next/data/${buildId}/${mode}/${path}.json`, {
          redirect: 'manual',
        })
        expect(res.status).toBe(200)

        const { pageProps: props } = await res.json()

        expect(props.params).toEqual({
          slug: decodeURIComponent(path),
        })
      }
    }
  })

  test('should render correctly in the browser for prerender paths', async ({ browser }) => {
    for (let i = 0; i < urlPaths.length; i++) {
      const testSlug = urlPaths[i]

      for (const mode of modePaths) {
        await openPage(browser, next, `/${mode}/${testSlug}`)

        expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
          slug: decodeURIComponent(testSlug),
        })

        const browserRouter = JSON.parse(await readText(browser, '#router'))

        expect(browserRouter.pathname).toBe(`/${mode}/[slug]`)
        expect(browserRouter.asPath).toBe(`/${mode}/${testSlug}`)
        expect(browserRouter.query).toEqual({
          slug: decodeURIComponent(testSlug),
        })
      }
    }
  })

  test('should navigate client-side correctly with interpolating', async ({ browser }) => {
    for (const mode of modePaths) {
      const testSlug = urlPaths[0]
      await openPage(browser, next, `/${mode}/${testSlug}`)

      expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
        slug: decodeURIComponent(testSlug),
      })

      const browserRouter = JSON.parse(await readText(browser, '#router'))

      expect(browserRouter.pathname).toBe(`/${mode}/[slug]`)
      expect(browserRouter.asPath).toBe(`/${mode}/${testSlug}`)
      expect(browserRouter.query).toEqual({
        slug: decodeURIComponent(testSlug),
      })

      await browser.evaluate('window.beforeNav = 1')

      for (const nextSlug of urlPaths) {
        if (nextSlug === testSlug) continue

        await browser.evaluate(`(function() {
          window.next.router.push({
            pathname: '/${mode}/[slug]',
            query: { slug: '${decodeURIComponent(nextSlug)}' }
          })
        })()`)

        await browser.locator('#router').waitFor({ timeout: 5_000 })
        await retry(async () => {
          const routerData = JSON.parse(await readText(browser, '#router'))
          expect(routerData.asPath).toBe(`/${mode}/${nextSlug}`)
        })

        expect(await browser.evaluate('window.beforeNav')).toBe(1)
      }
    }
  })

  test('should navigate client-side correctly with string href', async ({ browser }) => {
    for (const mode of modePaths) {
      const testSlug = urlPaths[0]
      await openPage(browser, next, `/${mode}/${testSlug}`)

      expect(JSON.parse(await readText(browser, '#props')).params).toEqual({
        slug: decodeURIComponent(testSlug),
      })

      const browserRouter = JSON.parse(await readText(browser, '#router'))

      expect(browserRouter.pathname).toBe(`/${mode}/[slug]`)
      expect(browserRouter.asPath).toBe(`/${mode}/${testSlug}`)
      expect(browserRouter.query).toEqual({
        slug: decodeURIComponent(testSlug),
      })

      await browser.evaluate('window.beforeNav = 1')

      for (const nextSlug of urlPaths) {
        if (nextSlug === testSlug) continue

        await browser.evaluate(`(function() {
          window.next.router.push('/${mode}/${nextSlug}')
        })()`)

        await browser.locator('#router').waitFor({ timeout: 5_000 })
        await retry(async () => {
          const routerData = JSON.parse(await readText(browser, '#router'))
          expect(routerData.asPath).toBe(`/${mode}/${nextSlug}`)
        })

        expect(await browser.evaluate('window.beforeNav')).toBe(1)
      }
    }
  })
})
