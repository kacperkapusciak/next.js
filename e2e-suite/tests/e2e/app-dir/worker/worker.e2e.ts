// Ported from test/e2e/app-dir/worker/worker.test.ts
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

test.describe('app dir - workers', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/worker/worker.test.ts',
    setup: {
      files: {
        app: fileRef('app'),
        public: fileRef('public'),
        'next.config.js': fileRef('next.config.js'),
        'public/wasms/resvg.wasm': fileRef(
          '../../../../packages/next/dist/compiled/@vercel/og/resvg.wasm'
        ),
      },
      dependencies: {
        '@resvg/resvg-wasm': '2.4.0',
      },
      env: {
        NEXT_DEPLOYMENT_ID: isNextStart ? 'test-deployment-id' : undefined,
      },
      disableAutoSkewProtection: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const wrongDeploymentIds: string[] = []
  let assetToken: string | undefined

  test.beforeAll(async () => {
    assetToken = await next.get<string | undefined>('assetToken')
  })
  test.beforeEach(() => {
    wrongDeploymentIds.length = 0
  })
  test.afterEach(() => {
    expect(wrongDeploymentIds).toEqual([])
  })

  function beforePageLoad(page: LivePage) {
    // TODO Webpack doesn't pass the ?dpl query param for the worker chunk request.
    if (isTurbopack && (isNextDeploy || isNextStart)) {
      page.on('request', (request) => {
        const url = request.url()
        if (url.includes('/_next/')) {
          const parsed = new URL(url, next.url)
          if ((parsed.searchParams.get('dpl') ?? undefined) !== assetToken) {
            wrongDeploymentIds.push(url)
          }
        }
      })
    }
  }

  test('should support web workers with dynamic imports', async ({ browser }) => {
    await openPage(browser, next, '/classic', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    await expect(browser.locator('#worker-state')).toHaveText('worker.ts:worker-dep', {
      timeout: 3_000,
    })
  })

  test('should support module web workers with dynamic imports', async ({ browser }) => {
    await openPage(browser, next, '/module', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    await expect(browser.locator('#worker-state')).toHaveText('worker.ts:worker-dep', {
      timeout: 3_000,
    })
  })

  test('should not bundle web workers with string specifiers', async ({ browser }) => {
    await openPage(browser, next, '/string', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    await expect(browser.locator('#worker-state')).toHaveText('unbundled-worker', {
      timeout: 3_000,
    })
  })

  if (isNextDeploy || isNextStart) {
    test('should have access to NEXT_DEPLOYMENT_ID in web worker', async ({ browser }) => {
      await openPage(browser, next, '/deployment-id', {
        beforePageLoad,
      })

      // Verify main thread has deployment ID and it's not empty
      const deploymentId = await next.get<string>('deploymentId')
      const mainDeploymentId = await browser.locator('#main-deployment-id').textContent()
      expect(deploymentId).toBeTruthy()
      expect(mainDeploymentId).toBe(deploymentId)

      // Initial worker state should be default
      await expect(browser.locator('#worker-deployment-id')).toHaveText('default')

      // Trigger worker to get deployment ID
      await browser.locator('button').first().click()

      // Wait for worker to respond and verify it matches main thread
      await expect(browser.locator('#worker-deployment-id')).toHaveText(deploymentId, {
        timeout: 3_000,
      })
    })
  }

  test('should support loading WASM files in workers', async ({ browser }) => {
    await openPage(browser, next, '/wasm', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    // The WASM add_one(41) should return 42
    await expect(browser.locator('#worker-state')).toHaveText('result:42', { timeout: 3_000 })
  })

  test('should support rendering an SVG with a WASM package in a worker', async ({ browser }) => {
    await openPage(browser, next, '/resvg', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    await expect(browser.locator('#worker-state')).toHaveText('success', { timeout: 3_000 })
    await expect(browser.locator('#png-type')).toHaveText('image/png')
    await expect(browser.locator('#png-dimensions')).toHaveText('16x8')
    expect(Number(await browser.locator('#png-size').textContent())).toBeGreaterThan(0)
  })

  test('should support shared workers', async ({ browser }) => {
    if (!isTurbopack) {
      // webpack requires a magic attribute for shared workers to function
      return
    }
    await openPage(browser, next, '/shared', {
      beforePageLoad,
    })
    await expect(browser.locator('#worker-state')).toHaveText('default')

    await browser.locator('button').first().click()

    await expect(browser.locator('#worker-state')).toHaveText('shared-worker.ts:worker-dep:2', {
      timeout: 3_000,
    })
  })

  test('should support loading PNG files in web workers', async ({ browser }) => {
    await openPage(browser, next, '/png', {
      beforePageLoad,
    })
    // Initial state should be default
    await expect(browser.locator('#png-url')).toHaveText('default')

    // Trigger worker to get PNG info
    await browser.locator('button').first().click()

    // Wait for worker to respond and verify PNG info
    await expect(async () => {
      const pngUrl = await browser.locator('#png-url').textContent()
      expect(pngUrl).toContain('test-image')
      expect(pngUrl).toContain('.png')
    }).toPass({ timeout: 3_000 })

    await expect(browser.locator('#png-width')).toHaveText('1', { timeout: 3_000 })

    await expect(browser.locator('#png-height')).toHaveText('1', { timeout: 3_000 })

    // Verify the worker actually fetched the PNG (proves asset URL works in worker)
    await expect(browser.locator('#fetch-status')).toHaveText('200', { timeout: 3_000 })

    await expect(browser.locator('#content-type')).toHaveText('image/png', { timeout: 3_000 })

    // Log the full verification info for visual inspection
    const fetchedFrom = await browser.locator('#fetched-from').textContent()
    console.log('Web Worker PNG verification:', {
      fetchedFrom,
      contentType: await browser.locator('#content-type').textContent(),
      status: await browser.locator('#fetch-status').textContent(),
    })
  })

  if (isNextStart && isTurbopack) {
    test('should not emit raw worker source files to static output', () => {
      const staticDir = join(next.testDir, next.distDir, 'static')
      const staticFiles = readdirSync(staticDir, {
        recursive: true,
        encoding: 'utf8',
      })
      expect(staticFiles.filter((file) => file.endsWith('.ts'))).toEqual([])

      const mediaDir = join(staticDir, 'media')
      if (existsSync(mediaDir)) {
        const mediaFiles = readdirSync(mediaDir, {
          recursive: true,
          encoding: 'utf8',
        })
        expect(mediaFiles.filter((file) => /\.(?:[cm]?[jt]s|[jt]sx)$/.test(file))).toEqual([])
      }
    })
  }
})
