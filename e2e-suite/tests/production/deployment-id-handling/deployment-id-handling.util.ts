// Ported from test/production/deployment-id-handling/deployment-id-handling.util.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextAdapter } from 'next'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { render$ } from './assets.util.ts'

const immutableAssetsFilter = (p: string) =>
  p.includes('/_next/static/') &&
  !(
    p.includes('/_buildManifest.js') ||
    p.includes('/_clientMiddlewareManifest.js') ||
    p.includes('/_ssgManifest.js')
  )

export function runDeploymentIdTests(
  source: string,
  envKey: 'NEXT_DEPLOYMENT_ID' | 'CUSTOM_DEPLOYMENT_ID' | 'NEXT_DEPLOYMENT_ID_IMMUTABLE',
  runtimeServerDeploymentId = false
) {
  test.describe(`deployment-id-handling enabled with ${envKey}${
    runtimeServerDeploymentId ? ' and runtimeServerDeploymentId' : ''
  }`, () => {
    const usesImmutableAssets = envKey === 'NEXT_DEPLOYMENT_ID_IMMUTABLE'

    if (usesImmutableAssets && !isTurbopack) {
      test.skip('skip for webpack', () => {})
      return
    }

    const deploymentId = Date.now() + ''
    const immutableAssetToken = usesImmutableAssets ? '' : deploymentId

    const next = createNextApp({
      source,
      setup: {
        files: fileRef('app'),
        env: {
          [envKey]: deploymentId,
          RUNTIME_SERVER_DEPLOYMENT_ID: runtimeServerDeploymentId ? '1' : undefined,
        },
        disableAutoSkewProtection: true,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const validateTokenForRequest = (url: string) => {
      const token =
        usesImmutableAssets && immutableAssetsFilter(url)
          ? // Turbopack-emitted chunks
            immutableAssetToken
          : // e.g. /_next/static/build-id/_ssgManifest.js
            deploymentId
      if (token) {
        expect(url).toContain('dpl=' + token)
      } else {
        expect(url).not.toContain('dpl=')
      }
    }

    test('uses the constant build ID when generateBuildId is not configured', async () => {
      const $ = await render$(next, '/')
      expect(JSON.parse($('script#__NEXT_DATA__').html()!).buildId).toBe('build-TfctsWXpff2fKS')
    })

    for (const urlPath of ['/', '/pages-edge', '/from-app', '/from-app/edge']) {
      test(`should append dpl query to all assets correctly for ${urlPath}`, async ({
        browser,
      }) => {
        // Validate SSR response
        const $ = await render$(next, urlPath)

        expect($('#deploymentId').text()).toBe(deploymentId)

        const scripts = $('script').toArray()
        expect(scripts.length).toBeGreaterThan(0)

        for (const script of scripts) {
          if (script.attribs.src) {
            validateTokenForRequest(script.attribs.src)
          }
        }

        const links = $('link').toArray()
        expect(links.length).toBeGreaterThan(0)

        for (const link of links) {
          if (link.attribs.href && link.attribs.rel !== 'expect') {
            validateTokenForRequest(link.attribs.href)
          }
        }

        // Validate all requests ever performed by a browser

        const clientRequests: string[] = []

        await openPage(browser, next, urlPath, {
          beforePageLoad(page) {
            page.on('request', (req) => {
              // TODO this currently exclude _next/image
              if (req.url().includes('/_next/static')) {
                clientRequests.push(req.url())
              }
            })
          },
        })

        const dynamicImportRequests: string[] = []
        livePage().on('request', (req) => {
          if (req.url().includes('/_next/static')) {
            dynamicImportRequests.push(req.url())
          }
        })
        await browser.locator('#dynamic-import').first().click()
        await expect.poll(() => dynamicImportRequests.length, { timeout: 3_000 }).toBeGreaterThan(0)

        dynamicImportRequests.forEach((item) => validateTokenForRequest(item))
        clientRequests.forEach((item) => validateTokenForRequest(item))
      })
    }

    // Jest gives both rows the same title.
    for (const pathname of ['/api/hello', '/api/hello-app']) {
      test(`should have deployment id env available (${pathname})`, async () => {
        const res = await fetch(next.url + pathname)

        expect(await res.json()).toEqual({
          deploymentId,
        })
      })
    }

    test('should contain deployment id in prefetch request', async ({ browser }) => {
      const dataHeaders: Record<string, string>[] = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('request', (req) => {
            const headers = req.headers()
            if (headers['x-nextjs-data']) {
              dataHeaders.push(headers)
            }
          })
        },
      })

      await browser.locator('#edge-link').first().click()

      await browser.locator('h1').first().waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await browser.locator('h1').first().textContent()).toBe('hello pages edge')
        expect(await browser.url()).toContain('/pages-edge')
        expect(dataHeaders.length).toBeGreaterThan(0)
      }).toPass({ timeout: 3_000 })

      expect(dataHeaders.every((headers) => headers['x-deployment-id'] === deploymentId)).toBe(true)
    })

    test('should contain deployment id in RSC payload request headers', async ({ browser }) => {
      const rscHeaders: Record<string, string>[] = []
      await openPage(browser, next, '/from-app', {
        beforePageLoad(page) {
          page.on('request', (req) => {
            const headers = req.headers()
            if (headers['rsc']) {
              rscHeaders.push(headers)
            }
          })
        },
      })

      await browser.locator('#other-app').first().click()

      await browser.locator('h1').first().waitFor({ timeout: 5_000 })
      await expect(async () => {
        expect(await browser.locator('h1').first().textContent()).toBe('other app')
        expect(await browser.url()).toContain('/other-app')
        expect(rscHeaders.length).toBeGreaterThan(0)
      }).toPass({ timeout: 3_000 })

      expect(rscHeaders.filter((headers) => headers['x-deployment-id'] !== deploymentId)).toEqual(
        []
      )
    })

    if (usesImmutableAssets) {
      test('should emit hashes to adapter', async () => {
        const { outputs } = JSON.parse(
          await next.call<string>('readFile', 'build-complete.json')
        ) as Parameters<NonNullable<NextAdapter['onBuildComplete']>>[0]

        const immutableAssets = outputs.staticFiles.filter((p) => immutableAssetsFilter(p.pathname))
        expect(immutableAssets.length).toBeGreaterThan(0)
        // Should be same hash as in the filename, for better build performance.
        // This check also ensure that we don't accidentally forget to content hash sourcemap
        // files (i.e. 0cz1d0mv5g_q7.js is content hashed, but 0cz1d0mv5g_q7.js.map is not a
        // content hash of itself)..
        expect(
          immutableAssets.filter(
            (f) =>
              !(
                f.immutableHash &&
                f.pathname.includes(f.immutableHash.slice(0, 13)) &&
                f.pathname.startsWith('/_next/static/immutable')
              )
          )
        ).toEqual([])
      })
    }
  })
}
