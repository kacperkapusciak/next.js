// Ported from test/e2e/app-dir/metadata-static-file/metadata-static-file-dynamic-route.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { getCommonMetadataHeadTags, readFixtureBuffer, readFixtureText } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/metadata-static-file/utils.ts')
>('test/e2e/app-dir/metadata-static-file/utils.ts')

test.describe('metadata-files-static-output-dynamic-route', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-static-file/metadata-static-file-dynamic-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct link tags for dynamic page with static placeholder', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dynamic/123')

    // Static metadata files under dynamic routes use "-" as placeholder
    // since the file content is the same regardless of params
    await expectInlineSnapshot(
      await getCommonMetadataHeadTags(overlayBrowser(browser)),
      `
     {
       "links": [
         {
           "href": "/dynamic/-/apple-icon.png",
           "rel": "apple-touch-icon",
           "type": "image/png",
         },
         {
           "href": "/dynamic/-/icon.png",
           "rel": "icon",
           "type": "image/png",
         },
         {
           "href": "/favicon.ico",
           "rel": "icon",
           "type": "image/x-icon",
         },
         {
           "href": "/manifest.json",
           "rel": "manifest",
         },
       ],
       "metas": [
         {
           "name": "twitter:card",
         },
         {
           "name": "twitter:image",
         },
         {
           "name": "twitter:image:height",
         },
         {
           "name": "twitter:image:type",
         },
         {
           "name": "twitter:image:width",
         },
         {
           "name": "viewport",
         },
         {
           "property": "og:image",
         },
         {
           "property": "og:image:height",
         },
         {
           "property": "og:image:type",
         },
         {
           "property": "og:image:width",
         },
       ],
     }
    `
    )
  })

  test('should serve static files when requested with placeholder for dynamic page', async () => {
    // Static metadata files use "-" as placeholder for dynamic segments
    const [appleIconRes, iconRes, opengraphImageRes, twitterImageRes, sitemapRes] =
      await Promise.all([
        fetch(next.url + '/dynamic/-/apple-icon.png'),
        fetch(next.url + '/dynamic/-/icon.png'),
        fetch(next.url + '/dynamic/-/opengraph-image.png'),
        fetch(next.url + '/dynamic/-/twitter-image.png'),
        fetch(next.url + '/dynamic/-/sitemap.xml'),
      ])

    // Compare response content with actual files
    const [actualAppleIcon, actualIcon, actualOpengraphImage, actualTwitterImage, actualSitemap] =
      await Promise.all([
        readFixtureBuffer('app/dynamic/[id]/apple-icon.png'),
        readFixtureBuffer('app/dynamic/[id]/icon.png'),
        readFixtureBuffer('app/dynamic/[id]/opengraph-image.png'),
        readFixtureBuffer('app/dynamic/[id]/twitter-image.png'),
        readFixtureText('app/dynamic/[id]/sitemap.xml'),
      ])

    expect({
      appleIcon: Buffer.compare(Buffer.from(await appleIconRes.arrayBuffer()), actualAppleIcon),
      icon: Buffer.compare(Buffer.from(await iconRes.arrayBuffer()), actualIcon),
      opengraphImage: Buffer.compare(
        Buffer.from(await opengraphImageRes.arrayBuffer()),
        actualOpengraphImage
      ),
      twitterImage: Buffer.compare(
        Buffer.from(await twitterImageRes.arrayBuffer()),
        actualTwitterImage
      ),
      sitemap: await sitemapRes.text(),
    }).toEqual({
      // Buffer comparison returns 0 for equal
      appleIcon: 0,
      icon: 0,
      opengraphImage: 0,
      twitterImage: 0,
      sitemap: actualSitemap,
    })
  })

  if (!isNextDev) {
    test('should display static metadata files with "-" placeholder in build output', async () => {
      const cliOutput = await next.get<string>('cliOutput')
      // Build output should show normalized paths with "-" for dynamic segments
      expect(cliOutput).toContain('/dynamic/-/apple-icon.png')
      expect(cliOutput).toContain('/dynamic/-/icon.png')
      expect(cliOutput).toContain('/dynamic/-/opengraph-image.png')
      expect(cliOutput).toContain('/dynamic/-/twitter-image.png')

      // Should NOT show the dynamic segment pattern in output for static files
      expect(cliOutput).not.toMatch(/\/dynamic\/\[id\]\/icon\.png/)
      expect(cliOutput).not.toMatch(/\/dynamic\/\[id\]\/apple-icon\.png/)
    })
  }
})
