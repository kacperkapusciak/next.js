// Ported from test/e2e/next-image-new/base-path/base-path.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import {
  deploymentQueries,
  getComputed,
  getImageUrls,
  getRatio,
  logMessages,
} from '../image.util.ts'

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions construct expected URLs via
// `getDeploymentId(next.testDir, ...)`, which reads the local
// `.next/required-server-files.json`. In deploy mode that file lives on
// Vercel's infrastructure (not on disk locally), so the constructed
// expected URL omits the `&dpl=...` query that Vercel injects at
// runtime. The assertions are about local-build URL shape, not deploy
// CDN URLs, so skip in deploy.
test.describe('Image Component basePath Tests', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/base-path/base-path.test.ts',
    setup: { disableAutoSkewProtection: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let dpl: string
  test.beforeAll(() => {
    ;({ dpl } = deploymentQueries(next))
  })

  test('should load the images', async ({ browser }) => {
    await openPage(browser, next, '/docs')

    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').naturalWidth`), {
        timeout: 3_000,
      })
      .not.toBe(0)

    await expect
      .poll(() => getImageUrls(browser, next))
      .toContain(`${next.url}/docs/_next/image?url=%2Fdocs%2Ftest.jpg&w=828&q=75${dpl}`)
  })

  test('should update the image on src change', async ({ browser }) => {
    await openPage(browser, next, '/docs/update')

    await expect
      .poll(() => browser.evaluate(`document.getElementById("update-image").src`), {
        timeout: 3_000,
      })
      .toMatch(/test\.jpg/)

    await browser.evaluate(`document.getElementById("toggle").click()`)

    await expect
      .poll(() => browser.evaluate(`document.getElementById("update-image").src`), {
        timeout: 3_000,
      })
      .toMatch(/test\.png/)
  })

  test('should work when using flexbox', async ({ browser }) => {
    await openPage(browser, next, '/docs/flex')
    await expect
      .poll(() => browser.evaluate(`document.getElementById('basic-image').width`), {
        timeout: 3_000,
      })
      .not.toBe(0)
  })

  // Image validation errors are development diagnostics.
  test('should show missing src error', { skip: forceGate('dev') }, async ({ browser }) => {
    await openPage(browser, next, '/docs/missing-src', { recordLogs: true })

    await overlay(browser).waitForNoRedbox()

    await expect(async () => {
      const logs = (await logMessages(browser)).join('\n')
      expect(logs).toMatch(/Image is missing required "src" property/gm)
    }).toPass({ timeout: 3_000 })
  })

  test('should show invalid src error', { skip: forceGate('dev') }, async ({ browser }) => {
    await openPage(browser, next, '/docs/invalid-src')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxHeader()).toContain(
      'Invalid src prop (https://google.com/test.png) on `next/image`, hostname "google.com" is not configured under images in your `next.config.js`'
    )
  })

  test(
    'should show invalid src error when protocol-relative',
    { skip: forceGate('dev') },
    async ({ browser }) => {
      await openPage(browser, next, '/docs/invalid-src-proto-relative')

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'Failed to parse src "//assets.example.com/img.jpg" on `next/image`, protocol-relative URL (//) must be changed to an absolute URL (http:// or https://)'
      )
    }
  )

  test('should correctly ignore prose styles', async ({ browser }) => {
    await openPage(browser, next, '/docs/prose')

    const id = 'prose-image'

    await expect
      .poll(() => browser.evaluate(`document.getElementById(${JSON.stringify(id)}).naturalWidth`), {
        timeout: 3_000,
      })
      .toBeGreaterThan(0)

    await wait(1000)

    const computedWidth = await getComputed(browser, id, 'width')
    const computedHeight = await getComputed(browser, id, 'height')
    expect(getRatio(computedWidth, computedHeight)).toBeCloseTo(1, 1)
  })
})
