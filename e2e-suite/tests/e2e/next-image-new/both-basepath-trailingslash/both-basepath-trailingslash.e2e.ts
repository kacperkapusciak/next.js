// Ported from test/e2e/next-image-new/both-basepath-trailingslash/both-basepath-trailingslash.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { deploymentQueries, element } from '../image.util.ts'

// Deploy mode exclusion: This suite reads local build artifacts that deployments do not expose.
// Image URL assertions construct expected URLs via
// `getDeploymentId(next.testDir, ...)`, which reads the local
// `.next/required-server-files.json`. In deploy mode that file lives on
// Vercel's infrastructure (not on disk locally), so the constructed
// expected URL omits the `&dpl=...` query that Vercel injects at
// runtime. The assertions are about local-build URL shape, not deploy
// CDN URLs, so skip in deploy.
test.describe(
  'Image Component basePath + trailingSlash Tests',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/next-image-new/both-basepath-trailingslash/both-basepath-trailingslash.test.ts',
      setup: { disableAutoSkewProtection: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    let dpl: string
    let assetDpl: string
    test.beforeAll(() => {
      ;({ dpl, assetDpl } = deploymentQueries(next))
    })

    test('should correctly load image src from import', async ({ browser }) => {
      await openPage(browser, next, '/prefix/')
      const img = await element(browser, '#import-img')
      const src = await img.getAttribute('src')
      expect(normalizeURL(src!)).toBe(
        `/prefix/_next/image/?url=%2Fprefix%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetDpl}`
      )
      const res = await fetch(next.url + src)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/jpeg')
    })

    test('should correctly load image src from string', async ({ browser }) => {
      await openPage(browser, next, '/prefix/')
      const img = await element(browser, '#string-img')
      const src = await img.getAttribute('src')
      expect(src).toBe(`/prefix/_next/image/?url=%2Fprefix%2Ftest.jpg&w=640&q=75${dpl}`)
      const res = await fetch(next.url + src)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('image/jpeg')
    })
  }
)

function normalizeURL(text: string) {
  return text
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
