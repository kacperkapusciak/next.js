// Ported from test/e2e/app-dir/metadata-static-file/metadata-static-file-parallel-route.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import {
  compareBody,
  getCommonMetadataHeadTags,
  readFixtureBuffer,
  readFixtureText,
} from './metadata-static-file-tags.util.ts'

// Cache Components build fails when metadata files are inside a dynamic route.
//
// Route "/dynamic/[id]": Next.js encountered uncached or runtime data in `generateMetadata()`.
//
// This prevents the page from being prerendered, leading to a slower user experience.
//
// Ways to fix this:
//   - [static] Use a static metadata export instead of `generateMetadata()`
//   - [cache] Cache the metadata with `"use cache"` in `generateMetadata()`
//   - [dynamic] Render a marker component that calls `await connection()` inside `<Suspense>` on the page
//   - [block] Set `export const instant = false` to allow a blocking route
//
// Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-dynamic
// Error occurred prerendering page "/dynamic/[id]". Read more: https://nextjs.org/docs/messages/prerender-error
// Export encountered an error on /dynamic/[id]/page: /dynamic/[id], exiting the build.
//
// TODO: Remove this skip when metadata files are supported in dynamic routes for Cache Components.
const skip =
  Boolean(process.env.__NEXT_CACHE_COMPONENTS) &&
  'metadata files in dynamic routes are not supported with Cache Components'

test.describe('metadata-files-static-output-parallel-route', { skip }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-static-file/metadata-static-file-parallel-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct link tags for parallel slot page', async ({ browser }) => {
    await openPage(browser, next, '/parallel')

    await expectInlineSnapshot(await getCommonMetadataHeadTags(browser), `
     {
       "links": [
         {
           "href": "/favicon.ico",
           "rel": "icon",
           "type": "image/x-icon",
         },
         {
           "href": "/manifest.json",
           "rel": "manifest",
         },
         {
           "href": "/parallel/apple-icon-kzjltp.png",
           "rel": "apple-touch-icon",
           "type": "image/png",
         },
         {
           "href": "/parallel/icon-kzjltp.png",
           "rel": "icon",
           "type": "image/png",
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
    `)
  })

  test('should serve static files when requested to its route for parallel slot page', async () => {
    const [
      appleIconRes,
      iconRes,
      opengraphImageRes,
      twitterImageRes,
      sitemapRes,
    ] = await Promise.all([
      fetch(next.url + '/parallel/apple-icon-kzjltp.png'),
      fetch(next.url + '/parallel/icon-kzjltp.png'),
      fetch(next.url + '/parallel/opengraph-image-kzjltp.png'),
      fetch(next.url + '/parallel/twitter-image-kzjltp.png'),
      fetch(next.url + '/parallel/sitemap.xml'),
    ])

    // Compare response content with actual files
    const [
      actualAppleIcon,
      actualIcon,
      actualOpengraphImage,
      actualTwitterImage,
      actualSitemap,
    ] = await Promise.all([
      readFixtureBuffer('app/parallel/@parallel/apple-icon.png'),
      readFixtureBuffer('app/parallel/@parallel/icon.png'),
      readFixtureBuffer('app/parallel/@parallel/opengraph-image.png'),
      readFixtureBuffer('app/parallel/@parallel/twitter-image.png'),
      readFixtureText('app/parallel/@parallel/sitemap.xml'),
    ])

    expect({
      appleIcon: await compareBody(appleIconRes, actualAppleIcon),
      icon: await compareBody(iconRes, actualIcon),
      opengraphImage: await compareBody(opengraphImageRes, actualOpengraphImage),
      twitterImage: await compareBody(twitterImageRes, actualTwitterImage),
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
})
